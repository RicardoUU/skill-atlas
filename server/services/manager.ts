import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  AgentSource,
  CreateSkillRequest,
  DedupeSkillRequest,
  SkillInstallation,
  SyncSkillRequest,
} from '../../shared/types.js';
import { getManagerStateDir } from '../config/registry.js';
import { getAllSources } from '../config/store.js';
import { buildReverseSymlinkIndex } from './diagnostics.js';
import { parseSkillMarkdown } from './frontmatter.js';
import {
  type DisabledMeta,
  getDisabledEntryDir,
  getDisabledMetaPath,
  scanAllSkills,
} from './scanner.js';

const execFileAsync = promisify(execFile);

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

function getTrashDir(): string {
  return path.join(getManagerStateDir(), 'trash');
}

async function moveToTrash(absPath: string, sourceId: string, folderName: string): Promise<string> {
  const trashDir = getTrashDir();
  await fs.mkdir(trashDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(trashDir, `${stamp}_${sourceId}_${folderName}`);
  await moveEntry(absPath, dest);
  return dest;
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

async function entryExistsLstat(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
}

async function findSourceOrThrow(sourceId: string): Promise<AgentSource> {
  const sources = await getAllSources();
  const found = sources.find((s) => s.id === sourceId);
  if (!found) throw new Error(`Unknown source: ${sourceId}`);
  return found;
}

async function findInstallationOrThrow(installId: string): Promise<{
  installation: SkillInstallation;
  source: AgentSource;
  allInstallations: SkillInstallation[];
}> {
  const scan = await scanAllSkills();
  const installation = scan.installations.find((i) => i.id === installId);
  if (!installation) {
    throw new Error(`Skill installation not found: ${installId}`);
  }
  const source = scan.sources.find((s) => s.id === installation.sourceId);
  if (!source) {
    throw new Error(`Source not found for installation: ${installation.sourceId}`);
  }
  return { installation, source, allInstallations: scan.installations };
}

export async function toggleSkill(installId: string, enable: boolean): Promise<{
  status: 'enabled' | 'disabled';
  folderName: string;
}> {
  const { installation, source } = await findInstallationOrThrow(installId);
  if (source.readonly) {
    throw new Error(`Source "${source.name}" is read-only and cannot be modified.`);
  }

  assertSafeFolderName(installation.folderName);
  assertInsideRoot(source.path, installation.entryPath);

  const stashedPath = getDisabledEntryDir(source.id, installation.folderName);
  const metaPath = getDisabledMetaPath(source.id, installation.folderName);

  if (!enable) {
    if (installation.disabled) {
      return { status: 'disabled', folderName: installation.folderName };
    }

    const lstat = await fs.lstat(installation.entryPath);
    const wasSymlink = lstat.isSymbolicLink();
    const symlinkTarget = wasSymlink ? await fs.readlink(installation.entryPath) : null;

    await fs.mkdir(path.dirname(metaPath), { recursive: true });

    if (wasSymlink) {
      // Remove the symlink cleanly and record its exact target in metadata
      await fs.unlink(installation.entryPath);
    } else {
      if (await entryExistsLstat(stashedPath)) {
        await moveToTrash(stashedPath, `${source.id}-old-stash`, installation.folderName);
      }
      await moveEntry(installation.entryPath, stashedPath);
    }

    const meta: DisabledMeta = {
      sourceId: source.id,
      folderName: installation.folderName,
      originalEntryPath: installation.entryPath,
      wasSymlink,
      symlinkTarget,
      disabledAt: new Date().toISOString(),
    };
    await fs.writeFile(metaPath, JSON.stringify(meta, null, 2) + '\n', 'utf-8');
    return { status: 'disabled', folderName: installation.folderName };
  } else {
    if (!installation.disabled) {
      return { status: 'enabled', folderName: installation.folderName };
    }

    const metaRaw = await fs.readFile(metaPath, 'utf-8');
    const meta = JSON.parse(metaRaw) as DisabledMeta;
    assertInsideRoot(source.path, meta.originalEntryPath);

    if (await entryExistsLstat(meta.originalEntryPath)) {
      throw new Error(
        `Cannot re-enable "${meta.folderName}": a skill with the same folder name already exists in ${source.displayPath}.`
      );
    }

    await fs.mkdir(path.dirname(meta.originalEntryPath), { recursive: true });

    if (meta.wasSymlink) {
      if (!meta.symlinkTarget) {
        throw new Error('Cannot restore symlink: missing recorded symlink target.');
      }
      await fs.symlink(meta.symlinkTarget, meta.originalEntryPath);
    } else {
      await moveEntry(stashedPath, meta.originalEntryPath);
    }

    await fs.rm(metaPath, { force: true });
    return { status: 'enabled', folderName: meta.folderName };
  }
}

export async function syncSkill(req: SyncSkillRequest): Promise<{
  applied: Array<{ sourceId: string; sourceName: string; action: 'created' | 'overwritten' | 'skipped'; reason?: string }>;
}> {
  const { installation } = await findInstallationOrThrow(req.installId);
  if (!installation.resolvedPath || installation.brokenSymlink) {
    throw new Error('Cannot sync a broken or unreadable skill installation.');
  }

  const allSources = await getAllSources();
  const applied: Array<{
    sourceId: string;
    sourceName: string;
    action: 'created' | 'overwritten' | 'skipped';
    reason?: string;
  }> = [];

  for (const targetSourceId of req.targetSourceIds) {
    const targetSource = allSources.find((s) => s.id === targetSourceId);
    if (!targetSource) {
      applied.push({
        sourceId: targetSourceId,
        sourceName: targetSourceId,
        action: 'skipped',
        reason: 'Unknown source',
      });
      continue;
    }
    if (targetSource.readonly) {
      applied.push({
        sourceId: targetSource.id,
        sourceName: targetSource.name,
        action: 'skipped',
        reason: 'Target source is read-only',
      });
      continue;
    }

    assertSafeFolderName(installation.folderName);
    const destPath = path.join(targetSource.path, installation.folderName);
    assertInsideRoot(targetSource.path, destPath);

    // Avoid linking onto self
    if (path.resolve(destPath) === path.resolve(installation.resolvedPath)) {
      applied.push({
        sourceId: targetSource.id,
        sourceName: targetSource.name,
        action: 'skipped',
        reason: 'Already the canonical source directory',
      });
      continue;
    }

    await fs.mkdir(targetSource.path, { recursive: true });
    const exists = await entryExistsLstat(destPath);
    if (exists && !req.overwrite) {
      applied.push({
        sourceId: targetSource.id,
        sourceName: targetSource.name,
        action: 'skipped',
        reason: 'Already exists (overwrite not enabled)',
      });
      continue;
    }

    let wasOverwrite = false;
    if (exists) {
      wasOverwrite = true;
      const st = await fs.lstat(destPath);
      if (st.isSymbolicLink()) {
        await fs.unlink(destPath);
      } else {
        await moveToTrash(destPath, targetSource.id, installation.folderName);
      }
    }

    if (req.mode === 'symlink') {
      const realTargetDir = await fs.realpath(targetSource.path);
      const realSourceDir = await fs.realpath(installation.resolvedPath);
      const relTarget = path.relative(realTargetDir, realSourceDir);
      await fs.symlink(relTarget, destPath);
    } else {
      await fs.cp(installation.resolvedPath, destPath, { recursive: true });
    }

    applied.push({
      sourceId: targetSource.id,
      sourceName: targetSource.name,
      action: wasOverwrite ? 'overwritten' : 'created',
    });
  }

  return { applied };
}

export async function dedupeSkillToHub(req: DedupeSkillRequest): Promise<{
  hubPath: string;
  replacedCount: number;
  trashedBackups: string[];
}> {
  const { installation: canonical } = await findInstallationOrThrow(req.canonicalInstallId);
  if (!canonical.resolvedPath || canonical.brokenSymlink) {
    throw new Error('Canonical installation is unreadable.');
  }

  const hubSource = await findSourceOrThrow('universal-agents');
  assertSafeFolderName(canonical.folderName);
  const hubEntryPath = path.join(hubSource.path, canonical.folderName);
  assertInsideRoot(hubSource.path, hubEntryPath);
  await fs.mkdir(hubSource.path, { recursive: true });

  const trashedBackups: string[] = [];

  // Ensure canonical copy exists inside ~/.agents/skills/<folderName>
  const canonicalReal = path.resolve(canonical.resolvedPath);
  const hubRealExists = await entryExistsLstat(hubEntryPath);
  if (hubRealExists) {
    const hubResolved = await fs.realpath(hubEntryPath).catch(() => hubEntryPath);
    if (path.resolve(hubResolved) !== canonicalReal) {
      const backup = await moveToTrash(hubEntryPath, hubSource.id, canonical.folderName);
      trashedBackups.push(backup);
      await fs.cp(canonicalReal, hubEntryPath, { recursive: true });
    }
  } else {
    await fs.cp(canonicalReal, hubEntryPath, { recursive: true });
  }

  const finalHubReal = await fs.realpath(hubEntryPath);
  const scan = await scanAllSkills();
  let replacedCount = 0;

  // Replace every target physical copy (plus canonical itself if it wasn't in hub) with relative symlink to hub
  const idsToConvert = new Set(req.targetInstallIds);
  if (canonical.sourceId !== hubSource.id) {
    idsToConvert.add(canonical.id);
  }

  for (const targetId of idsToConvert) {
    const inst = scan.installations.find((i) => i.id === targetId);
    if (!inst || inst.readonly || inst.disabled || inst.sourceId === hubSource.id) continue;
    const targetSource = scan.sources.find((s) => s.id === inst.sourceId);
    if (!targetSource || targetSource.readonly) continue;

    assertInsideRoot(targetSource.path, inst.entryPath);
    const st = await fs.lstat(inst.entryPath).catch(() => null);
    if (!st) continue;

    if (st.isSymbolicLink()) {
      const currentReal = await fs.realpath(inst.entryPath).catch(() => null);
      if (currentReal && path.resolve(currentReal) === path.resolve(finalHubReal)) {
        continue; // already linked to hub
      }
      await fs.unlink(inst.entryPath);
    } else {
      const backup = await moveToTrash(inst.entryPath, targetSource.id, inst.folderName);
      trashedBackups.push(backup);
    }

    const realParentDir = await fs.realpath(path.dirname(inst.entryPath));
    const relTarget = path.relative(realParentDir, finalHubReal);
    await fs.symlink(relTarget, inst.entryPath);
    replacedCount += 1;
  }

  return {
    hubPath: finalHubReal,
    replacedCount,
    trashedBackups,
  };
}

export async function createSkill(req: CreateSkillRequest): Promise<{
  entryPath: string;
  linkedCount: number;
}> {
  const source = await findSourceOrThrow(req.sourceId);
  if (source.readonly) {
    throw new Error(`Source "${source.name}" is read-only.`);
  }

  const folderName = req.folderName.trim();
  assertSafeFolderName(folderName);

  const skillName = (req.name || folderName).trim();
  const description = req.description.trim();
  if (!description) {
    throw new Error('Skill description is required.');
  }

  const destDir = path.join(source.path, folderName);
  assertInsideRoot(source.path, destDir);

  if (await entryExistsLstat(destDir)) {
    throw new Error(`A skill named "${folderName}" already exists in ${source.displayPath}.`);
  }

  await fs.mkdir(destDir, { recursive: true });
  const safeDesc = description.includes('\n') || description.includes(':')
    ? `>-\n  ${description.replace(/\n/g, '\n  ')}`
    : JSON.stringify(description);

  const bodyContent = req.body.trim() || `# ${skillName}\n\nDescribe step-by-step instructions here.\n`;
  const markdown = `---\nname: ${skillName}\ndescription: ${safeDesc}\n---\n\n${bodyContent}\n`;
  await fs.writeFile(path.join(destDir, 'SKILL.md'), markdown, 'utf-8');

  let linkedCount = 0;
  if (Array.isArray(req.alsoLinkSourceIds) && req.alsoLinkSourceIds.length > 0) {
    const allSources = await getAllSources();
    const realCreated = await fs.realpath(destDir);
    for (const targetId of req.alsoLinkSourceIds) {
      if (targetId === source.id) continue;
      const target = allSources.find((s) => s.id === targetId);
      if (!target || target.readonly) continue;
      const linkPath = path.join(target.path, folderName);
      assertInsideRoot(target.path, linkPath);
      if (await entryExistsLstat(linkPath)) continue;
      await fs.mkdir(target.path, { recursive: true });
      const realTargetDir = await fs.realpath(target.path);
      const rel = path.relative(realTargetDir, realCreated);
      await fs.symlink(rel, linkPath);
      linkedCount += 1;
    }
  }

  return { entryPath: destDir, linkedCount };
}

export async function updateSkillContent(installId: string, rawContent: string): Promise<{
  savedPath: string;
  parseError?: string;
}> {
  const { installation, source } = await findInstallationOrThrow(installId);
  if (source.readonly) {
    throw new Error(`Source "${source.name}" is read-only and cannot be edited.`);
  }
  if (!installation.resolvedPath || installation.brokenSymlink) {
    throw new Error('Cannot edit a broken symlink.');
  }

  const parsed = parseSkillMarkdown(rawContent);
  if (parsed.parseError) {
    throw new Error(`Invalid YAML frontmatter: ${parsed.parseError}`);
  }

  const skillMdPath = path.join(installation.resolvedPath, 'SKILL.md');
  await fs.writeFile(skillMdPath, rawContent, 'utf-8');
  return { savedPath: skillMdPath };
}

export async function deleteSkill(installId: string): Promise<{
  mode: 'unlinked' | 'trashed';
  trashPath?: string;
  brokenRefsWarned: number;
}> {
  const { installation, source, allInstallations } = await findInstallationOrThrow(installId);
  if (source.readonly) {
    throw new Error(`Source "${source.name}" is read-only and cannot be deleted.`);
  }

  assertSafeFolderName(installation.folderName);

  if (installation.disabled) {
    const stashedPath = getDisabledEntryDir(source.id, installation.folderName);
    const metaPath = getDisabledMetaPath(source.id, installation.folderName);
    let trashPath: string | undefined;
    if (await entryExistsLstat(stashedPath)) {
      trashPath = await moveToTrash(stashedPath, `${source.id}-disabled`, installation.folderName);
    }
    await fs.rm(metaPath, { force: true });
    return { mode: trashPath ? 'trashed' : 'unlinked', trashPath, brokenRefsWarned: 0 };
  }

  assertInsideRoot(source.path, installation.entryPath);
  const st = await fs.lstat(installation.entryPath);

  if (st.isSymbolicLink()) {
    await fs.unlink(installation.entryPath);
    return { mode: 'unlinked', brokenRefsWarned: 0 };
  }

  const reverseIndex = buildReverseSymlinkIndex(allInstallations);
  const refs = installation.resolvedPath ? (reverseIndex.get(installation.resolvedPath) ?? []) : [];
  const trashPath = await moveToTrash(installation.entryPath, source.id, installation.folderName);
  return { mode: 'trashed', trashPath, brokenRefsWarned: refs.length };
}

export async function revealInFinder(installId: string): Promise<{ revealedPath: string }> {
  const { installation, source } = await findInstallationOrThrow(installId);
  const target = installation.disabled
    ? getDisabledEntryDir(source.id, installation.folderName)
    : installation.entryPath;

  const exists = await entryExistsLstat(target);
  const pathToReveal = exists ? target : source.path;

  if (process.platform === 'darwin') {
    await execFileAsync('open', ['-R', pathToReveal]);
  }
  return { revealedPath: pathToReveal };
}
