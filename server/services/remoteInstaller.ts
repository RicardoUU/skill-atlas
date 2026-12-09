import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  InstallRemoteSkillLinkResult,
  InstallRemoteSkillRequest,
  InstallRemoteSkillResult,
  RemoteCatalog,
  RemoteSkillFileEntry,
} from '../../shared/types.js';
import { getManagerStateDir } from '../config/registry.js';
import { getAllRemoteCatalogs, getAllSources } from '../config/store.js';
import {
  type RemoteHubOptions,
  assertSafeRemoteRelPath,
  buildRawGitHubUrl,
  getRemoteSkillFileList,
} from './remoteHub.js';

export const MAX_INSTALL_FILES = 200;
export const MAX_INSTALL_BYTES = 20 * 1024 * 1024; // 20 MB
const DOWNLOAD_CONCURRENCY = 8;
const FILE_DOWNLOAD_TIMEOUT_MS = 20_000;
const SAFE_FOLDER_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/;

function assertSafeFolderName(folderName: string): void {
  if (!SAFE_FOLDER_RE.test(folderName) || folderName.includes('..')) {
    throw new Error(
      `Invalid folder name "${folderName}". Use letters, numbers, hyphens, underscores, or dots.`
    );
  }
}

function assertInsideRoot(rootDir: string, targetPath: string): void {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(targetPath);
  if (
    resolvedTarget === resolvedRoot ||
    !resolvedTarget.startsWith(resolvedRoot + path.sep)
  ) {
    throw new Error(`Path "${targetPath}" is outside allowed root "${rootDir}"`);
  }
}

async function entryExistsLstat(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
}

async function moveEntry(src: string, dest: string): Promise<void> {
  await fs.mkdir(path.dirname(dest), { recursive: true });
  try {
    await fs.rename(src, dest);
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'EXDEV') {
      await fs.cp(src, dest, { recursive: true, verbatimSymlinks: true });
      await fs.rm(src, { recursive: true, force: true });
    } else {
      throw err;
    }
  }
}

async function moveToTrash(absPath: string, sourceId: string, folderName: string): Promise<string> {
  const trashDir = path.join(getManagerStateDir(), 'trash');
  await fs.mkdir(trashDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const suffix = crypto.randomBytes(3).toString('hex');
  const dest = path.join(trashDir, `${stamp}_${sourceId}_${folderName}_${suffix}`);
  await moveEntry(absPath, dest);
  return dest;
}

async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      headers: { 'User-Agent': 'skill-atlas' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  const limit = Math.max(1, concurrency);
  let cursor = 0;
  let firstError: unknown = null;

  async function next(): Promise<void> {
    while (!firstError) {
      const idx = cursor++;
      if (idx >= items.length) return;
      try {
        await worker(items[idx]);
      } catch (err) {
        if (!firstError) firstError = err;
        return;
      }
    }
  }

  const runners = Array.from({ length: Math.min(limit, items.length) }, () => next());
  await Promise.all(runners);
  if (firstError) throw firstError;
}

export function validateInstallFileList(
  files: RemoteSkillFileEntry[]
): RemoteSkillFileEntry[] {
  if (!Array.isArray(files) || files.length === 0) {
    throw new Error('Remote skill contains no downloadable files.');
  }
  if (files.length > MAX_INSTALL_FILES) {
    throw new Error(
      `Remote skill exceeds the maximum file limit (${files.length} > ${MAX_INSTALL_FILES} files).`
    );
  }

  let estimatedBytes = 0;
  let hasSkillMd = false;
  const validated: RemoteSkillFileEntry[] = [];

  for (const file of files) {
    const safeRel = assertSafeRemoteRelPath(file.relPath, 'file path');
    if (!safeRel) {
      throw new Error(`Invalid empty file path in remote skill.`);
    }
    if (safeRel === 'SKILL.md') {
      hasSkillMd = true;
    }
    const size = typeof file.size === 'number' && file.size > 0 ? file.size : 0;
    estimatedBytes += size;
    if (estimatedBytes > MAX_INSTALL_BYTES) {
      throw new Error(
        `Remote skill exceeds the maximum download size limit (${Math.round(MAX_INSTALL_BYTES / (1024 * 1024))} MB).`
      );
    }
    validated.push({
      name: safeRel.split('/').pop() || safeRel,
      relPath: safeRel,
      size,
    });
  }

  if (!hasSkillMd) {
    throw new Error('Remote skill is missing required SKILL.md file.');
  }

  return validated;
}

export async function installRemoteSkill(
  req: InstallRemoteSkillRequest,
  options: RemoteHubOptions & { catalog?: RemoteCatalog } = {}
): Promise<InstallRemoteSkillResult> {
  if (!req || typeof req.skillPath !== 'string') {
    throw new Error('"skillPath" is required.');
  }

  const safeSkillPath = req.skillPath.trim()
    ? assertSafeRemoteRelPath(req.skillPath, 'skillPath')
    : '';

  // Resolve catalog
  let catalog = options.catalog;
  if (!catalog) {
    if (!req.catalogId || typeof req.catalogId !== 'string') {
      throw new Error('"catalogId" is required.');
    }
    const allCatalogs = await getAllRemoteCatalogs();
    catalog = allCatalogs.find((c) => c.id === req.catalogId);
    if (!catalog) {
      throw new Error(`Remote catalog not found: ${req.catalogId}`);
    }
  }

  // Resolve destination source
  const destSourceId = req.destSourceId?.trim() || 'universal-agents';
  const allSources = await getAllSources();
  const destSource = allSources.find((s) => s.id === destSourceId);
  if (!destSource) {
    throw new Error(`Unknown destination source: ${destSourceId}`);
  }
  if (destSource.readonly) {
    throw new Error(`Destination source "${destSource.name}" is read-only and cannot be modified.`);
  }

  const folderName = safeSkillPath ? safeSkillPath.split('/').pop()! : catalog.repo;
  assertSafeFolderName(folderName);

  const destPath = path.join(destSource.path, folderName);
  assertInsideRoot(destSource.path, destPath);

  // Check overwrite constraint early before downloading
  const destAlreadyExists = await entryExistsLstat(destPath);
  if (destAlreadyExists && !req.overwrite) {
    throw new Error(
      `Skill "${folderName}" already exists in ${destSource.displayPath}. Enable overwrite to replace it.`
    );
  }

  // Obtain and validate full file list
  const { branch, files: rawFiles } = await getRemoteSkillFileList(
    catalog,
    safeSkillPath,
    options
  );
  const files = validateInstallFileList(rawFiles);

  // Stage downloads into an isolated directory under stateDir/staging
  const stagingRoot = path.join(getManagerStateDir(), 'staging');
  await fs.mkdir(stagingRoot, { recursive: true });
  const stagingDir = path.join(
    stagingRoot,
    `${folderName}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`
  );
  await fs.mkdir(stagingDir, { recursive: true });

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  let downloadedBytes = 0;

  try {
    await runWithConcurrency(files, DOWNLOAD_CONCURRENCY, async (file) => {
      const targetFile = path.resolve(stagingDir, file.relPath);
      assertInsideRoot(stagingDir, targetFile);

      const repoRelPath = safeSkillPath ? `${safeSkillPath}/${file.relPath}` : file.relPath;
      const rawUrl = buildRawGitHubUrl(catalog.owner, catalog.repo, branch, repoRelPath);
      const res = await fetchWithTimeout(fetchImpl, rawUrl, FILE_DOWNLOAD_TIMEOUT_MS);
      if (!res.ok) {
        throw new Error(`Failed to download "${file.relPath}" (HTTP ${res.status}).`);
      }

      const buf = Buffer.from(await res.arrayBuffer());
      downloadedBytes += buf.length;
      if (downloadedBytes > MAX_INSTALL_BYTES) {
        throw new Error(
          `Downloaded skill exceeded the ${Math.round(MAX_INSTALL_BYTES / (1024 * 1024))} MB size limit.`
        );
      }

      await fs.mkdir(path.dirname(targetFile), { recursive: true });
      await fs.writeFile(targetFile, buf);
    });

    // Verify SKILL.md landed intact in staging directory
    const stagedSkillMd = path.join(stagingDir, 'SKILL.md');
    const skillMdStat = await fs.stat(stagedSkillMd).catch(() => null);
    if (!skillMdStat || !skillMdStat.isFile()) {
      throw new Error('Staged installation verification failed: SKILL.md is missing.');
    }

    // Move old destination to trash if overwriting
    await fs.mkdir(destSource.path, { recursive: true });
    let overwritten = false;
    let trashPath: string | undefined;

    if (await entryExistsLstat(destPath)) {
      if (!req.overwrite) {
        throw new Error(
          `Skill "${folderName}" already exists in ${destSource.displayPath}. Enable overwrite to replace it.`
        );
      }
      overwritten = true;
      const st = await fs.lstat(destPath);
      if (st.isSymbolicLink()) {
        await fs.unlink(destPath);
      } else {
        trashPath = await moveToTrash(destPath, destSource.id, folderName);
      }
    }

    await moveEntry(stagingDir, destPath);

    // Create relative symlinks in requested target Agent sources
    const links: InstallRemoteSkillLinkResult[] = [];
    const requestedLinks = Array.isArray(req.linkSourceIds)
      ? Array.from(new Set(req.linkSourceIds.filter((id) => typeof id === 'string' && id.trim())))
      : [];

    const realDest = await fs.realpath(destPath);

    for (const targetSourceId of requestedLinks) {
      if (targetSourceId === destSource.id) {
        links.push({
          sourceId: destSource.id,
          sourceName: destSource.name,
          action: 'skipped',
          reason: 'Already the primary installation directory',
        });
        continue;
      }

      const targetSource = allSources.find((s) => s.id === targetSourceId);
      if (!targetSource) {
        links.push({
          sourceId: targetSourceId,
          sourceName: targetSourceId,
          action: 'skipped',
          reason: 'Unknown source',
        });
        continue;
      }

      if (targetSource.readonly) {
        links.push({
          sourceId: targetSource.id,
          sourceName: targetSource.name,
          action: 'skipped',
          reason: 'Target source is read-only',
        });
        continue;
      }

      const linkPath = path.join(targetSource.path, folderName);
      assertInsideRoot(targetSource.path, linkPath);
      await fs.mkdir(targetSource.path, { recursive: true });

      const linkExists = await entryExistsLstat(linkPath);
      let linkOverwritten = false;

      if (linkExists) {
        const st = await fs.lstat(linkPath);
        if (st.isSymbolicLink()) {
          const existingReal = await fs.realpath(linkPath).catch(() => null);
          if (existingReal && path.resolve(existingReal) === path.resolve(realDest)) {
            links.push({
              sourceId: targetSource.id,
              sourceName: targetSource.name,
              action: 'skipped',
              reason: 'Already linked to this skill',
            });
            continue;
          }
        }

        if (!req.overwrite) {
          links.push({
            sourceId: targetSource.id,
            sourceName: targetSource.name,
            action: 'skipped',
            reason: 'Already exists (overwrite not enabled)',
          });
          continue;
        }

        linkOverwritten = true;
        if (st.isSymbolicLink()) {
          await fs.unlink(linkPath);
        } else {
          await moveToTrash(linkPath, targetSource.id, folderName);
        }
      }

      const realTargetDir = await fs.realpath(targetSource.path);
      const relTarget = path.relative(realTargetDir, realDest);
      await fs.symlink(relTarget, linkPath);

      links.push({
        sourceId: targetSource.id,
        sourceName: targetSource.name,
        action: linkOverwritten ? 'overwritten' : 'created',
      });
    }

    return {
      catalogId: catalog.id,
      skillPath: safeSkillPath,
      folderName,
      destSourceId: destSource.id,
      destPath: realDest,
      fileCount: files.length,
      totalSizeBytes: downloadedBytes,
      overwritten,
      trashPath,
      links,
    };
  } finally {
    await fs.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
  }
}
