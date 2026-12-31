import crypto from 'node:crypto';
import type { Dirent } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AgentSource,
  DiagnosticIssue,
  ScanResult,
  SkillDetailResponse,
  SkillFileNode,
  SkillInstallation,
} from '../../shared/types.js';
import {
  createEmptyUsageInfo,
  pickLatestIso,
} from '../../shared/usage.js';
import { getManagerStateDir } from '../config/registry.js';
import { getAllSources } from '../config/store.js';
import { buildDiagnosticsAndGroups, buildReverseSymlinkIndex } from './diagnostics.js';
import { parseSkillMarkdown, validateFrontmatter } from './frontmatter.js';
import { collectLocalUsageIndex, resolveSkillUsage } from './usageTracker.js';

export interface DisabledMeta {
  sourceId: string;
  folderName: string;
  originalEntryPath: string;
  wasSymlink: boolean;
  symlinkTarget: string | null;
  disabledAt: string;
}

const IGNORED_NAMES = new Set(['.DS_Store', 'Thumbs.db', '.git', 'node_modules']);
const MAX_HASH_FILES = 300;
const MAX_TREE_DEPTH = 4;

export function makeInstallId(sourceId: string, entryPath: string, disabled = false): string {
  return crypto
    .createHash('sha1')
    .update(`${sourceId}::${entryPath}::${disabled ? 'disabled' : 'active'}`)
    .digest('hex')
    .slice(0, 16);
}

export function getDisabledRootDir(): string {
  return path.join(getManagerStateDir(), 'disabled');
}

export function getDisabledEntryDir(sourceId: string, folderName: string): string {
  return path.join(getDisabledRootDir(), sourceId, folderName);
}

export function getDisabledMetaPath(sourceId: string, folderName: string): string {
  return path.join(getDisabledRootDir(), sourceId, `${folderName}.meta.json`);
}

async function computeDirMetricsAndHash(rootDir: string): Promise<{
  contentHash: string;
  fileCount: number;
  totalSizeBytes: number;
  latestMtimeMs: number;
  installedAtMs: number;
}> {
  const hash = crypto.createHash('sha256');
  let fileCount = 0;
  let totalSizeBytes = 0;
  let latestMtimeMs = 0;
  let earliestMtimeMs = 0;
  let skillMdBirthtimeMs = 0;

  async function walk(currentDir: string, relBase: string): Promise<void> {
    if (fileCount >= MAX_HASH_FILES) return;
    let entries;
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (IGNORED_NAMES.has(entry.name)) continue;
      if (fileCount >= MAX_HASH_FILES) break;

      const abs = path.join(currentDir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        hash.update(`D:${rel}\n`);
        await walk(abs, rel);
      } else if (entry.isFile()) {
        fileCount += 1;
        try {
          const stat = await fs.stat(abs);
          totalSizeBytes += stat.size;
          if (stat.mtimeMs > latestMtimeMs) latestMtimeMs = stat.mtimeMs;
          if (stat.mtimeMs > 0 && (earliestMtimeMs === 0 || stat.mtimeMs < earliestMtimeMs)) {
            earliestMtimeMs = stat.mtimeMs;
          }
          if (rel === 'SKILL.md') {
            skillMdBirthtimeMs =
              stat.birthtimeMs > 0
                ? Math.min(stat.birthtimeMs, stat.mtimeMs)
                : stat.mtimeMs;
          }
          hash.update(`F:${rel}:${stat.size}\n`);
          // Hash file content up to 512KB per file for fast deterministic digest
          if (stat.size <= 512 * 1024) {
            const buf = await fs.readFile(abs);
            hash.update(buf);
          }
        } catch {
          // ignore unreadable file
        }
      }
    }
  }

  await walk(rootDir, '');
  return {
    contentHash: hash.digest('hex').slice(0, 16),
    fileCount,
    totalSizeBytes,
    latestMtimeMs,
    installedAtMs: skillMdBirthtimeMs > 0 ? skillMdBirthtimeMs : earliestMtimeMs,
  };
}

async function inspectSkillEntry(params: {
  source: AgentSource;
  folderName: string;
  entryPath: string;
  fsInspectPath: string;
  disabled: boolean;
  pluginName?: string;
  recordedSymlink?: { isSymlink: boolean; symlinkTarget: string | null };
}): Promise<SkillInstallation | null> {
  const { source, folderName, entryPath, fsInspectPath, disabled, pluginName, recordedSymlink } =
    params;

  let isSymlink = recordedSymlink?.isSymlink ?? false;
  let symlinkTarget: string | null = recordedSymlink?.symlinkTarget ?? null;
  let resolvedPath: string | null = null;
  let brokenSymlink = false;

  if (disabled && recordedSymlink?.isSymlink) {
    // Re-resolve stored relative symlink relative to originalEntryPath directory
    const baseDir = path.dirname(entryPath);
    const candidate = symlinkTarget
      ? path.isAbsolute(symlinkTarget)
        ? symlinkTarget
        : path.resolve(baseDir, symlinkTarget)
      : null;
    if (candidate) {
      try {
        const st = await fs.stat(candidate);
        if (st.isDirectory()) {
          resolvedPath = await fs.realpath(candidate);
        } else {
          brokenSymlink = true;
        }
      } catch {
        brokenSymlink = true;
      }
    } else {
      brokenSymlink = true;
    }
  } else {
    let lstat;
    try {
      lstat = await fs.lstat(fsInspectPath);
    } catch {
      return null;
    }

    if (lstat.isSymbolicLink()) {
      isSymlink = true;
      try {
        symlinkTarget = await fs.readlink(fsInspectPath);
      } catch {
        symlinkTarget = null;
      }
      try {
        const real = await fs.realpath(fsInspectPath);
        const targetStat = await fs.stat(real);
        if (!targetStat.isDirectory()) {
          return null;
        }
        resolvedPath = real;
      } catch {
        brokenSymlink = true;
        resolvedPath = null;
      }
    } else if (lstat.isDirectory()) {
      try {
        resolvedPath = await fs.realpath(fsInspectPath);
      } catch {
        resolvedPath = fsInspectPath;
      }
    } else {
      return null;
    }
  }

  const installId = makeInstallId(source.id, entryPath, disabled);
  const issues: DiagnosticIssue[] = [];

  if (brokenSymlink || !resolvedPath) {
    issues.push({
      code: 'broken_symlink',
      severity: 'error',
      message: `失效的软链接（目标不存在：${symlinkTarget ?? '未知'}）`,
      skillKey: folderName,
      installId,
      sourceId: source.id,
    });

    return {
      id: installId,
      sourceId: source.id,
      agentGroup: source.agentGroup,
      sourceName: source.name,
      sourceKind: source.kind,
      readonly: source.readonly,
      disabled,
      pluginName,
      folderName,
      entryPath,
      resolvedPath: null,
      isSymlink,
      symlinkTarget,
      brokenSymlink: true,
      hasSkillMd: false,
      frontmatter: {},
      contentHash: null,
      fileCount: 0,
      totalSizeBytes: 0,
      installedAt: null,
      updatedAt: null,
      usage: createEmptyUsageInfo(null, null),
      issues,
    };
  }

  const skillMdPath = path.join(resolvedPath, 'SKILL.md');
  let hasSkillMd = false;
  let frontmatter = {};
  let skillKey = folderName;

  try {
    const raw = await fs.readFile(skillMdPath, 'utf-8');
    hasSkillMd = true;
    const parsed = parseSkillMarkdown(raw);
    frontmatter = parsed.frontmatter;
    if (typeof parsed.frontmatter.name === 'string' && parsed.frontmatter.name.trim()) {
      skillKey = parsed.frontmatter.name.trim();
    }
    // Built-in skills are mounted explicitly by the host agent (not by user-folder discovery)
    // and are read-only, so skip user-directory frontmatter lint warnings for them.
    if (source.kind !== 'builtin') {
      issues.push(
        ...validateFrontmatter({
          parsed,
          folderName,
          skillKey,
          installId,
          sourceId: source.id,
        })
      );
    }
  } catch {
    hasSkillMd = false;
    issues.push({
      code: 'missing_skill_md',
      severity: 'error',
      message: '目录中缺少 SKILL.md 文件',
      skillKey: folderName,
      installId,
      sourceId: source.id,
    });
  }

  const metrics = await computeDirMetricsAndHash(resolvedPath);
  const installedAt =
    metrics.installedAtMs > 0 ? new Date(metrics.installedAtMs).toISOString() : null;
  const updatedAt =
    metrics.latestMtimeMs > 0 ? new Date(metrics.latestMtimeMs).toISOString() : null;

  return {
    id: installId,
    sourceId: source.id,
    agentGroup: source.agentGroup,
    sourceName: source.name,
    sourceKind: source.kind,
    readonly: source.readonly,
    disabled,
    pluginName,
    folderName,
    entryPath,
    resolvedPath,
    isSymlink,
    symlinkTarget,
    brokenSymlink: false,
    hasSkillMd,
    frontmatter,
    contentHash: hasSkillMd ? metrics.contentHash : null,
    fileCount: metrics.fileCount,
    totalSizeBytes: metrics.totalSizeBytes,
    installedAt,
    updatedAt: pickLatestIso(updatedAt, null),
    usage: createEmptyUsageInfo(installedAt, updatedAt),
    issues,
  };
}

async function scanSingleSource(source: AgentSource): Promise<SkillInstallation[]> {
  const results: SkillInstallation[] = [];

  if (source.exists) {
    if (source.scanPattern === 'plugins-nested') {
      let pluginEntries: Dirent[] = [];
      try {
        pluginEntries = await fs.readdir(source.path, { withFileTypes: true });
      } catch {
        pluginEntries = [];
      }
      for (const pluginDir of pluginEntries) {
        if (pluginDir.name.startsWith('.') || IGNORED_NAMES.has(pluginDir.name)) continue;
        const pluginSkillsDir = path.join(source.path, pluginDir.name, 'skills');
        let skillDirs: Dirent[] = [];
        try {
          skillDirs = await fs.readdir(pluginSkillsDir, { withFileTypes: true });
        } catch {
          continue;
        }
        for (const entry of skillDirs) {
          if (entry.name.startsWith('.') || IGNORED_NAMES.has(entry.name)) continue;
          const entryPath = path.join(pluginSkillsDir, entry.name);
          const item = await inspectSkillEntry({
            source,
            folderName: entry.name,
            entryPath,
            fsInspectPath: entryPath,
            disabled: false,
            pluginName: pluginDir.name,
          });
          if (item) results.push(item);
        }
      }
    } else {
      let entries: Dirent[] = [];
      try {
        entries = await fs.readdir(source.path, { withFileTypes: true });
      } catch {
        entries = [];
      }
      for (const entry of entries) {
        // Skip hidden folders such as .system (scanned by its own readonly source) and .DS_Store
        if (entry.name.startsWith('.') || IGNORED_NAMES.has(entry.name)) continue;
        const entryPath = path.join(source.path, entry.name);
        const item = await inspectSkillEntry({
          source,
          folderName: entry.name,
          entryPath,
          fsInspectPath: entryPath,
          disabled: false,
        });
        if (item) results.push(item);
      }
    }
  }

  // Also scan disabled stash for this source
  if (!source.readonly) {
    const disabledSourceDir = path.join(getDisabledRootDir(), source.id);
    let stashEntries: Dirent[] = [];
    try {
      stashEntries = await fs.readdir(disabledSourceDir, { withFileTypes: true });
    } catch {
      stashEntries = [];
    }

    for (const entry of stashEntries) {
      if (!entry.name.endsWith('.meta.json')) continue;
      const metaPath = path.join(disabledSourceDir, entry.name);
      try {
        const metaRaw = await fs.readFile(metaPath, 'utf-8');
        const meta = JSON.parse(metaRaw) as DisabledMeta;
        const stashedPath = getDisabledEntryDir(source.id, meta.folderName);
        const item = await inspectSkillEntry({
          source,
          folderName: meta.folderName,
          entryPath: meta.originalEntryPath,
          fsInspectPath: stashedPath,
          disabled: true,
          recordedSymlink: {
            isSymlink: meta.wasSymlink,
            symlinkTarget: meta.symlinkTarget,
          },
        });
        if (item) results.push(item);
      } catch {
        // skip corrupted meta
      }
    }
  }

  return results;
}

export async function scanAllSkills(): Promise<ScanResult> {
  const sources = await getAllSources();
  const enabledSources = sources.filter((s) => s.enabled);

  const [perSourceResults, usageIndex] = await Promise.all([
    Promise.all(enabledSources.map((s) => scanSingleSource(s))),
    collectLocalUsageIndex(),
  ]);
  const installations = perSourceResults.flat();
  const nowMs = Date.now();

  for (const inst of installations) {
    const fmName =
      typeof inst.frontmatter.name === 'string' && inst.frontmatter.name.trim()
        ? inst.frontmatter.name.trim()
        : '';
    inst.usage = resolveSkillUsage({
      candidateKeys: [inst.folderName, fmName],
      installedAt: inst.installedAt,
      updatedAt: inst.updatedAt,
      index: usageIndex,
      nowMs,
    });
  }

  const { groups, diagnostics, stats } = buildDiagnosticsAndGroups(
    installations,
    usageIndex,
    nowMs
  );

  return {
    scannedAt: new Date(nowMs).toISOString(),
    sources,
    installations,
    groups,
    diagnostics,
    stats,
    usageCoverage: usageIndex.coverage,
  };
}

async function buildFileTree(
  rootDir: string,
  relBase = '',
  depth = 0
): Promise<SkillFileNode[]> {
  if (depth > MAX_TREE_DEPTH) return [];
  let entries;
  try {
    entries = await fs.readdir(rootDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const filtered = entries
    .filter((e) => !IGNORED_NAMES.has(e.name))
    .sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
      if (a.name === 'SKILL.md') return -1;
      if (b.name === 'SKILL.md') return 1;
      return a.name.localeCompare(b.name);
    });

  const nodes: SkillFileNode[] = [];
  for (const entry of filtered) {
    const abs = path.join(rootDir, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      const children = await buildFileTree(abs, rel, depth + 1);
      nodes.push({
        name: entry.name,
        relPath: rel,
        type: 'directory',
        children,
      });
    } else if (entry.isFile()) {
      let size = 0;
      try {
        const st = await fs.stat(abs);
        size = st.size;
      } catch {
        size = 0;
      }
      nodes.push({
        name: entry.name,
        relPath: rel,
        type: 'file',
        size,
      });
    }
  }
  return nodes;
}

export async function getSkillDetail(installId: string): Promise<SkillDetailResponse> {
  const scan = await scanAllSkills();
  const installation = scan.installations.find((i) => i.id === installId);
  if (!installation) {
    throw new Error(`Skill installation not found: ${installId}`);
  }

  let rawContent: string | null = null;
  let markdownBody: string | null = null;
  let files: SkillFileNode[] = [];

  if (installation.resolvedPath) {
    if (installation.hasSkillMd) {
      try {
        rawContent = await fs.readFile(path.join(installation.resolvedPath, 'SKILL.md'), 'utf-8');
        markdownBody = parseSkillMarkdown(rawContent).body;
      } catch {
        rawContent = null;
      }
    }
    files = await buildFileTree(installation.resolvedPath);
  }

  const canonicalKey =
    (typeof installation.frontmatter.name === 'string' && installation.frontmatter.name.trim()) ||
    installation.folderName;
  const group = scan.groups.find((g) => g.key === canonicalKey);
  const relatedInstallations = group ? group.installations : [installation];

  const reverseIndex = buildReverseSymlinkIndex(scan.installations);
  const reverseSymlinkRefs = installation.resolvedPath
    ? (reverseIndex.get(installation.resolvedPath) ?? []).filter((r) => r.installId !== installation.id)
    : [];

  const sharedConsumersCount = installation.resolvedPath
    ? scan.installations.filter(
        (i) => !i.disabled && i.resolvedPath && i.resolvedPath === installation.resolvedPath
      ).length
    : 1;

  return {
    installation,
    rawContent,
    markdownBody,
    files,
    relatedInstallations,
    reverseSymlinkRefs,
    sharedConsumersCount,
    groupUsage: group ? group.usage : installation.usage,
  };
}

export async function readSkillFile(installId: string, relPath: string): Promise<{
  relPath: string;
  content: string;
  truncated: boolean;
}> {
  const scan = await scanAllSkills();
  const installation = scan.installations.find((i) => i.id === installId);
  if (!installation || !installation.resolvedPath) {
    throw new Error(`Skill installation not found or unreadable: ${installId}`);
  }

  const normalized = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.resolve(installation.resolvedPath, normalized);
  const resolvedRoot = path.resolve(installation.resolvedPath);
  if (fullPath !== resolvedRoot && !fullPath.startsWith(resolvedRoot + path.sep)) {
    throw new Error('Invalid file path traversal');
  }

  const stat = await fs.stat(fullPath);
  if (!stat.isFile()) {
    throw new Error('Requested path is not a file');
  }

  const MAX_READ = 200 * 1024;
  const buf = await fs.readFile(fullPath);
  const truncated = buf.length > MAX_READ;
  const slice = truncated ? buf.subarray(0, MAX_READ) : buf;
  return {
    relPath: normalized,
    content: slice.toString('utf-8'),
    truncated,
  };
}
