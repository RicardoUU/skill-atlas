import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  ExploreSkillsResponse,
  RemoteCatalog,
  RemoteCatalogResult,
  RemoteSkillDetail,
  RemoteSkillFileContent,
  RemoteSkillFileEntry,
  RemoteSkillSummary,
  SkillInstallation,
  VendorId,
} from '../../shared/types.js';
import { getManagerStateDir } from '../config/registry.js';
import { getAllRemoteCatalogs } from '../config/store.js';
import { parseSkillMarkdown } from './frontmatter.js';
import { scanAllSkills } from './scanner.js';

const execFileAsync = promisify(execFile);

const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const DEFAULT_CONCURRENCY = 12;
const MAX_PREVIEW_BYTES = 200 * 1024;
const RAW_FETCH_TIMEOUT_MS = 12_000;
const API_FETCH_TIMEOUT_MS = 20_000;

export interface RemoteHubOptions {
  fetchImpl?: typeof fetch;
  refresh?: boolean;
  concurrency?: number;
  cacheTtlMs?: number;
  skipGitHubToken?: boolean;
}

interface GitHubTreeEntry {
  path?: string;
  type?: string;
  size?: number;
}

interface GitHubTreeResponse {
  sha?: string;
  truncated?: boolean;
  tree?: GitHubTreeEntry[];
}

interface CachedSkillRecord {
  folderName: string;
  skillPath: string;
  category?: string;
  name: string;
  description: string;
  fileCount: number;
  totalSizeBytes: number;
  githubUrl: string;
  files: RemoteSkillFileEntry[];
}

interface CachedCatalogIndex {
  version: 1;
  catalogId: string;
  owner: string;
  repo: string;
  branch: string;
  pathPrefix?: string;
  fetchedAt: string;
  skills: CachedSkillRecord[];
}

// Cached result of `gh auth token` subprocess probe (undefined = not probed yet)
let cachedGhCliToken: string | null | undefined = undefined;
let ghTokenProbePromise: Promise<string | null> | null = null;

export function clearGitHubTokenCache(): void {
  cachedGhCliToken = undefined;
  ghTokenProbePromise = null;
}

async function resolveGitHubToken(skipGitHubToken = false): Promise<string | null> {
  if (skipGitHubToken) return null;

  const envToken = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim();
  if (envToken) return envToken;

  if (cachedGhCliToken !== undefined) {
    return cachedGhCliToken;
  }

  if (!ghTokenProbePromise) {
    ghTokenProbePromise = (async () => {
      try {
        const { stdout } = await execFileAsync('gh', ['auth', 'token'], {
          timeout: 2000,
          maxBuffer: 16 * 1024,
        });
        const tok = stdout.trim();
        cachedGhCliToken = tok || null;
        return cachedGhCliToken;
      } catch {
        cachedGhCliToken = null;
        return null;
      } finally {
        ghTokenProbePromise = null;
      }
    })();
  }

  return ghTokenProbePromise;
}

export async function hasGitHubAuthToken(skipGitHubToken = false): Promise<boolean> {
  const token = await resolveGitHubToken(skipGitHubToken);
  return Boolean(token);
}

export function getExploreCacheDir(): string {
  return path.join(getManagerStateDir(), 'cache', 'explore');
}

function getCatalogCachePath(catalogId: string): string {
  const safeId = catalogId.replace(/[^a-zA-Z0-9._-]/g, '_');
  return path.join(getExploreCacheDir(), `${safeId}.json`);
}

function encodePathSegments(repoPath: string): string {
  return repoPath
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

export function assertSafeRemoteRelPath(relPath: string, label = 'path'): string {
  if (typeof relPath !== 'string') {
    throw new Error(`Invalid ${label}: expected string.`);
  }
  if (relPath.includes('\0') || relPath.includes('\\')) {
    throw new Error(`Invalid ${label} "${relPath}": illegal characters.`);
  }
  const trimmed = relPath.trim();
  if (trimmed.startsWith('/')) {
    throw new Error(`Invalid ${label} "${relPath}": absolute paths are not allowed.`);
  }
  const segments = trimmed.split('/').filter((s) => s.length > 0);
  if (segments.some((s) => s === '.' || s === '..')) {
    throw new Error(`Invalid ${label} "${relPath}": path traversal is not allowed.`);
  }
  return segments.join('/');
}

function assertSafeSkillPath(skillPath: string): string {
  if (!skillPath || !skillPath.trim()) return '';
  return assertSafeRemoteRelPath(skillPath, 'skillPath');
}

export function buildRawGitHubUrl(
  owner: string,
  repo: string,
  branch: string,
  repoRelPath: string
): string {
  const encodedPath = encodePathSegments(repoRelPath);
  return `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${encodedPath}`;
}

export function buildGitHubTreeUrl(
  owner: string,
  repo: string,
  branch: string,
  skillPath: string
): string {
  const base = `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/tree/${encodeURIComponent(branch)}`;
  return skillPath ? `${base}/${encodePathSegments(skillPath)}` : base;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const limit = Math.max(1, concurrency);
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function runNext(): Promise<void> {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const runners = Array.from({ length: Math.min(limit, items.length) }, () => runNext());
  await Promise.all(runners);
  return results;
}

function buildApiHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'skill-atlas',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function formatGitHubApiError(res: Response, owner: string, repo: string): Promise<string> {
  const remaining = res.headers.get('x-ratelimit-remaining');
  let detail = '';
  try {
    const body = (await res.json()) as { message?: string };
    if (body?.message) detail = body.message;
  } catch {
    // ignore non-json error body
  }

  if (
    res.status === 403 &&
    (remaining === '0' || /rate limit/i.test(detail))
  ) {
    return 'GitHub API rate limit exceeded. Set GITHUB_TOKEN or run `gh auth login` to raise the limit to 5,000 req/hr.';
  }
  if (res.status === 404) {
    return `GitHub repository or branch not found: ${owner}/${repo}${detail ? ` (${detail})` : ''}`;
  }
  return `GitHub API error (${res.status}) for ${owner}/${repo}${detail ? `: ${detail}` : ''}`;
}

async function fetchRepoTree(
  catalog: RemoteCatalog,
  fetchImpl: typeof fetch,
  token: string | null
): Promise<{ branch: string; tree: GitHubTreeEntry[] }> {
  const headers = buildApiHeaders(token);
  const tryBranch = async (branchName: string): Promise<Response> => {
    const url = `https://api.github.com/repos/${encodeURIComponent(catalog.owner)}/${encodeURIComponent(catalog.repo)}/git/trees/${encodeURIComponent(branchName)}?recursive=1`;
    return fetchWithTimeout(fetchImpl, url, { headers }, API_FETCH_TIMEOUT_MS);
  };

  let resolvedBranch = catalog.branch || 'main';
  let res = await tryBranch(resolvedBranch);

  if (res.status === 404 || res.status === 422) {
    // Probe repo metadata for actual default_branch
    const repoUrl = `https://api.github.com/repos/${encodeURIComponent(catalog.owner)}/${encodeURIComponent(catalog.repo)}`;
    const repoRes = await fetchWithTimeout(fetchImpl, repoUrl, { headers }, API_FETCH_TIMEOUT_MS);
    if (repoRes.ok) {
      const repoJson = (await repoRes.json()) as { default_branch?: string };
      if (repoJson.default_branch && repoJson.default_branch !== resolvedBranch) {
        resolvedBranch = repoJson.default_branch;
        res = await tryBranch(resolvedBranch);
      }
    }
  }

  if (!res.ok) {
    throw new Error(await formatGitHubApiError(res, catalog.owner, catalog.repo));
  }

  const data = (await res.json()) as GitHubTreeResponse;
  if (!Array.isArray(data.tree)) {
    throw new Error(`Invalid GitHub tree response for ${catalog.owner}/${catalog.repo}`);
  }
  return { branch: resolvedBranch, tree: data.tree };
}

function extractCategory(skillPath: string, pathPrefix?: string): string | undefined {
  if (!skillPath) return undefined;
  let rel = skillPath;
  if (pathPrefix) {
    const normPrefix = pathPrefix.replace(/^\/+|\/+$/g, '');
    if (rel === normPrefix) return undefined;
    if (rel.startsWith(normPrefix + '/')) {
      rel = rel.slice(normPrefix.length + 1);
    }
  }

  const segments = rel.split('/').filter(Boolean);
  if (segments.length <= 1) return undefined;
  // Pattern: <pluginName>/skills/<skillName> (openai/plugins, google-labs-code/stitch-skills)
  if (segments.length === 3 && segments[1] === 'skills') {
    return segments[0];
  }
  // Pattern: .curated/<skillName> or nested category/<skillName>
  return segments.slice(0, -1).join('/');
}

interface DiscoveredTreeSkill {
  skillPath: string;
  folderName: string;
  category?: string;
  files: RemoteSkillFileEntry[];
  totalSizeBytes: number;
}

export function extractSkillsFromTree(
  catalog: RemoteCatalog,
  tree: GitHubTreeEntry[]
): DiscoveredTreeSkill[] {
  const normPrefix = catalog.pathPrefix?.replace(/^\/+|\/+$/g, '') || '';
  const safeBlobs: Array<{ path: string; size: number }> = [];

  for (const entry of tree) {
    if (entry.type !== 'blob' || typeof entry.path !== 'string') continue;
    const p = entry.path;
    if (!p || p.startsWith('/') || p.includes('\\') || p.includes('\0')) continue;
    const segs = p.split('/');
    if (segs.some((s) => s === '.' || s === '..' || s === '')) continue;

    if (normPrefix && !p.startsWith(normPrefix + '/')) {
      continue;
    }

    safeBlobs.push({
      path: p,
      size: typeof entry.size === 'number' && entry.size >= 0 ? entry.size : 0,
    });
  }

  // Locate every SKILL.md blob
  const skillPaths = new Set<string>();
  for (const blob of safeBlobs) {
    if (blob.path === 'SKILL.md') {
      skillPaths.add('');
    } else if (blob.path.endsWith('/SKILL.md')) {
      skillPaths.add(blob.path.slice(0, -'/SKILL.md'.length));
    }
  }

  const sortedSkillPaths = Array.from(skillPaths).sort((a, b) => a.localeCompare(b));
  const discovered: DiscoveredTreeSkill[] = [];

  for (const skillPath of sortedSkillPaths) {
    const prefixCheck = skillPath ? `${skillPath}/` : '';
    const files: RemoteSkillFileEntry[] = [];
    let totalSizeBytes = 0;

    for (const blob of safeBlobs) {
      let relPath: string | null = null;
      if (!skillPath) {
        relPath = blob.path;
      } else if (blob.path.startsWith(prefixCheck)) {
        relPath = blob.path.slice(prefixCheck.length);
      }
      if (!relPath) continue;

      const name = relPath.split('/').pop() || relPath;
      files.push({ name, relPath, size: blob.size });
      totalSizeBytes += blob.size;
    }

    files.sort((a, b) => {
      if (a.relPath === 'SKILL.md') return -1;
      if (b.relPath === 'SKILL.md') return 1;
      return a.relPath.localeCompare(b.relPath);
    });

    const folderName = skillPath ? skillPath.split('/').pop()! : catalog.repo;
    discovered.push({
      skillPath,
      folderName,
      category: extractCategory(skillPath, catalog.pathPrefix),
      files,
      totalSizeBytes,
    });
  }

  return discovered;
}

async function readCatalogCache(
  catalog: RemoteCatalog,
  cacheTtlMs: number
): Promise<CachedCatalogIndex | null> {
  const cachePath = getCatalogCachePath(catalog.id);
  try {
    const raw = await fs.readFile(cachePath, 'utf-8');
    const parsed = JSON.parse(raw) as CachedCatalogIndex;
    if (
      parsed.version !== 1 ||
      parsed.owner.toLowerCase() !== catalog.owner.toLowerCase() ||
      parsed.repo.toLowerCase() !== catalog.repo.toLowerCase() ||
      (parsed.pathPrefix ?? '') !== (catalog.pathPrefix ?? '') ||
      !Array.isArray(parsed.skills)
    ) {
      return null;
    }
    const fetchedMs = Date.parse(parsed.fetchedAt);
    if (!Number.isFinite(fetchedMs) || Date.now() - fetchedMs > cacheTtlMs) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function writeCatalogCache(index: CachedCatalogIndex): Promise<void> {
  const dir = getExploreCacheDir();
  await fs.mkdir(dir, { recursive: true });
  const cachePath = getCatalogCachePath(index.catalogId);
  await fs.writeFile(cachePath, JSON.stringify(index, null, 2) + '\n', 'utf-8');
}

function buildLocalInstalledLookup(
  installations: SkillInstallation[]
): Map<string, Set<string>> {
  const lookup = new Map<string, Set<string>>();

  const add = (key: string, agentGroup: string) => {
    const norm = key.trim().toLowerCase();
    if (!norm) return;
    let set = lookup.get(norm);
    if (!set) {
      set = new Set<string>();
      lookup.set(norm, set);
    }
    set.add(agentGroup);
  };

  for (const inst of installations) {
    if (inst.disabled || inst.brokenSymlink) continue;
    add(inst.folderName, inst.agentGroup);
    if (typeof inst.frontmatter?.name === 'string' && inst.frontmatter.name.trim()) {
      add(inst.frontmatter.name, inst.agentGroup);
    }
  }

  return lookup;
}

function annotateWithLocalStatus(
  catalog: RemoteCatalog,
  branch: string,
  records: CachedSkillRecord[],
  localLookup: Map<string, Set<string>>
): RemoteSkillSummary[] {
  return records.map((rec) => {
    const matched = new Set<string>();
    const byFolder = localLookup.get(rec.folderName.toLowerCase());
    if (byFolder) {
      for (const a of byFolder) matched.add(a);
    }
    const byName = localLookup.get(rec.name.toLowerCase());
    if (byName) {
      for (const a of byName) matched.add(a);
    }
    const installedAgents = Array.from(matched).sort((a, b) => a.localeCompare(b));
    return {
      id: `${catalog.id}::${rec.skillPath}`,
      catalogId: catalog.id,
      vendor: catalog.vendor,
      vendorName: catalog.vendorName,
      catalogName: catalog.name,
      owner: catalog.owner,
      repo: catalog.repo,
      branch,
      folderName: rec.folderName,
      skillPath: rec.skillPath,
      category: rec.category,
      name: rec.name,
      description: rec.description,
      fileCount: rec.fileCount,
      totalSizeBytes: rec.totalSizeBytes,
      githubUrl: rec.githubUrl,
      installedLocally: installedAgents.length > 0,
      installedAgents,
    };
  });
}

async function fetchCatalogIndex(
  catalog: RemoteCatalog,
  options: RemoteHubOptions = {}
): Promise<{ index: CachedCatalogIndex; fromCache: boolean }> {
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  if (!options.refresh) {
    const cached = await readCatalogCache(catalog, cacheTtlMs);
    if (cached) {
      return { index: cached, fromCache: true };
    }
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const token = await resolveGitHubToken(options.skipGitHubToken);
  const { branch, tree } = await fetchRepoTree(catalog, fetchImpl, token);
  const discovered = extractSkillsFromTree(catalog, tree);

  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  const records = await mapWithConcurrency(discovered, concurrency, async (item): Promise<CachedSkillRecord> => {
    const skillMdRelPath = item.skillPath ? `${item.skillPath}/SKILL.md` : 'SKILL.md';
    const rawUrl = buildRawGitHubUrl(catalog.owner, catalog.repo, branch, skillMdRelPath);
    let name = item.folderName;
    let description = '';

    try {
      const res = await fetchWithTimeout(
        fetchImpl,
        rawUrl,
        { headers: { 'User-Agent': 'skill-atlas' } },
        RAW_FETCH_TIMEOUT_MS
      );
      if (res.ok) {
        const text = await res.text();
        const parsed = parseSkillMarkdown(text);
        if (typeof parsed.frontmatter.name === 'string' && parsed.frontmatter.name.trim()) {
          name = parsed.frontmatter.name.trim();
        }
        if (
          typeof parsed.frontmatter.description === 'string' &&
          parsed.frontmatter.description.trim()
        ) {
          description = parsed.frontmatter.description.trim();
        }
      }
    } catch {
      // Fall back to folderName & empty description if a single raw fetch fails
    }

    return {
      folderName: item.folderName,
      skillPath: item.skillPath,
      category: item.category,
      name,
      description,
      fileCount: item.files.length,
      totalSizeBytes: item.totalSizeBytes,
      githubUrl: buildGitHubTreeUrl(catalog.owner, catalog.repo, branch, item.skillPath),
      files: item.files,
    };
  });

  const index: CachedCatalogIndex = {
    version: 1,
    catalogId: catalog.id,
    owner: catalog.owner,
    repo: catalog.repo,
    branch,
    pathPrefix: catalog.pathPrefix,
    fetchedAt: new Date().toISOString(),
    skills: records,
  };

  try {
    await writeCatalogCache(index);
  } catch {
    // Non-fatal if cache dir cannot be written
  }

  return { index, fromCache: false };
}

export async function fetchCatalogSkills(
  catalog: RemoteCatalog,
  options: RemoteHubOptions & { localLookup?: Map<string, Set<string>> } = {}
): Promise<RemoteCatalogResult> {
  try {
    const { index, fromCache } = await fetchCatalogIndex(catalog, options);
    const localLookup =
      options.localLookup ?? buildLocalInstalledLookup((await scanAllSkills()).installations);
    const skills = annotateWithLocalStatus(catalog, index.branch, index.skills, localLookup);
    return {
      catalog: { ...catalog, branch: index.branch },
      skills,
      fetchedAt: index.fetchedAt,
      fromCache,
    };
  } catch (err) {
    return {
      catalog,
      skills: [],
      fetchedAt: null,
      fromCache: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function listRemoteSkills(
  options: RemoteHubOptions & { catalogId?: string; vendor?: VendorId } = {}
): Promise<ExploreSkillsResponse> {
  const allCatalogs = await getAllRemoteCatalogs();
  let selected = allCatalogs;

  if (options.catalogId && options.catalogId !== 'all') {
    const found = allCatalogs.find((c) => c.id === options.catalogId);
    if (!found) {
      throw new Error(`Remote catalog not found: ${options.catalogId}`);
    }
    selected = [found];
  } else if (options.vendor) {
    selected = allCatalogs.filter((c) => c.vendor === options.vendor);
  }

  const [scan, hasToken] = await Promise.all([
    scanAllSkills(),
    hasGitHubAuthToken(options.skipGitHubToken),
  ]);
  const localLookup = buildLocalInstalledLookup(scan.installations);

  const results = await Promise.all(
    selected.map((catalog) =>
      fetchCatalogSkills(catalog, {
        ...options,
        localLookup,
      })
    )
  );

  const totalSkills = results.reduce((sum, r) => sum + r.skills.length, 0);
  return {
    results,
    totalSkills,
    hasGitHubToken: hasToken,
  };
}

async function resolveCatalog(
  catalogId: string,
  overrideCatalog?: RemoteCatalog
): Promise<RemoteCatalog> {
  if (overrideCatalog) return overrideCatalog;
  const all = await getAllRemoteCatalogs();
  const found = all.find((c) => c.id === catalogId);
  if (!found) {
    throw new Error(`Remote catalog not found: ${catalogId}`);
  }
  return found;
}

export async function getRemoteSkillFileList(
  catalog: RemoteCatalog,
  skillPath: string,
  options: RemoteHubOptions = {}
): Promise<{ branch: string; files: RemoteSkillFileEntry[]; cachedRecord?: CachedSkillRecord }> {
  const safeSkillPath = assertSafeSkillPath(skillPath);
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;

  if (!options.refresh) {
    const cached = await readCatalogCache(catalog, cacheTtlMs);
    if (cached) {
      const hit = cached.skills.find((s) => s.skillPath === safeSkillPath);
      if (hit) {
        return { branch: cached.branch, files: hit.files, cachedRecord: hit };
      }
    }
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const token = await resolveGitHubToken(options.skipGitHubToken);
  const { branch, tree } = await fetchRepoTree(catalog, fetchImpl, token);
  const discovered = extractSkillsFromTree(catalog, tree);
  const found = discovered.find((d) => d.skillPath === safeSkillPath);
  if (!found) {
    throw new Error(
      `Remote skill not found: "${safeSkillPath}" in ${catalog.owner}/${catalog.repo}`
    );
  }

  return { branch, files: found.files };
}

export async function getRemoteSkillDetail(
  catalogId: string,
  skillPath: string,
  options: RemoteHubOptions & { catalog?: RemoteCatalog } = {}
): Promise<RemoteSkillDetail> {
  const catalog = await resolveCatalog(catalogId, options.catalog);
  const safeSkillPath = assertSafeSkillPath(skillPath);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  const { branch, files, cachedRecord } = await getRemoteSkillFileList(
    catalog,
    safeSkillPath,
    options
  );

  const skillMdRepoPath = safeSkillPath ? `${safeSkillPath}/SKILL.md` : 'SKILL.md';
  const rawUrl = buildRawGitHubUrl(catalog.owner, catalog.repo, branch, skillMdRepoPath);
  const res = await fetchWithTimeout(
    fetchImpl,
    rawUrl,
    { headers: { 'User-Agent': 'skill-atlas' } },
    RAW_FETCH_TIMEOUT_MS
  );
  if (!res.ok) {
    throw new Error(
      `Failed to fetch SKILL.md (${res.status}) for ${catalog.owner}/${catalog.repo}/${skillMdRepoPath}`
    );
  }

  const rawContent = await res.text();
  const parsed = parseSkillMarkdown(rawContent);
  const folderName = safeSkillPath ? safeSkillPath.split('/').pop()! : catalog.repo;
  const name =
    (typeof parsed.frontmatter.name === 'string' && parsed.frontmatter.name.trim()) ||
    cachedRecord?.name ||
    folderName;
  const description =
    (typeof parsed.frontmatter.description === 'string' && parsed.frontmatter.description.trim()) ||
    cachedRecord?.description ||
    '';

  const totalSizeBytes = files.reduce((sum, f) => sum + f.size, 0);
  const scan = await scanAllSkills();
  const localLookup = buildLocalInstalledLookup(scan.installations);

  const [summary] = annotateWithLocalStatus(
    catalog,
    branch,
    [
      {
        folderName,
        skillPath: safeSkillPath,
        category: cachedRecord?.category ?? extractCategory(safeSkillPath, catalog.pathPrefix),
        name,
        description,
        fileCount: files.length,
        totalSizeBytes,
        githubUrl: buildGitHubTreeUrl(catalog.owner, catalog.repo, branch, safeSkillPath),
        files,
      },
    ],
    localLookup
  );

  return {
    skill: summary,
    rawContent,
    markdownBody: parsed.body,
    frontmatter: parsed.frontmatter,
    files,
  };
}

export async function readRemoteSkillFile(
  catalogId: string,
  skillPath: string,
  relPath: string,
  options: RemoteHubOptions & { catalog?: RemoteCatalog } = {}
): Promise<RemoteSkillFileContent> {
  const catalog = await resolveCatalog(catalogId, options.catalog);
  const safeSkillPath = assertSafeSkillPath(skillPath);
  const safeRelPath = assertSafeRemoteRelPath(relPath, 'relPath');
  if (!safeRelPath) {
    throw new Error('Invalid relPath: file path is required.');
  }

  // Prefer resolved branch from cache if available
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const cached = await readCatalogCache(catalog, cacheTtlMs);
  const branch = cached?.branch || catalog.branch || 'main';

  const repoRelPath = safeSkillPath ? `${safeSkillPath}/${safeRelPath}` : safeRelPath;
  const rawUrl = buildRawGitHubUrl(catalog.owner, catalog.repo, branch, repoRelPath);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  const res = await fetchWithTimeout(
    fetchImpl,
    rawUrl,
    { headers: { 'User-Agent': 'skill-atlas' } },
    RAW_FETCH_TIMEOUT_MS
  );
  if (!res.ok) {
    throw new Error(`Remote file not found (${res.status}): ${safeRelPath}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const truncated = buf.length > MAX_PREVIEW_BYTES;
  const slice = truncated ? buf.subarray(0, MAX_PREVIEW_BYTES) : buf;

  return {
    relPath: safeRelPath,
    content: slice.toString('utf-8'),
    truncated,
  };
}
