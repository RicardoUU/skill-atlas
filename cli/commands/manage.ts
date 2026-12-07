import pc from 'picocolors';
import {
  addCustomSource,
  getAllSources,
  removeCustomSource,
  setSourceEnabled,
} from '../../server/config/store.js';
import {
  createSkill,
  dedupeSkillToHub,
  deleteSkill,
  syncSkill,
  toggleSkill,
} from '../../server/services/manager.js';
import { scanAllSkills } from '../../server/services/scanner.js';
import type { SkillInstallation } from '../../shared/types.js';
import { fail, printJson, renderTable } from '../format.js';

async function resolveInstallation(
  skillName: string,
  agentFilter?: string
): Promise<SkillInstallation> {
  const scan = await scanAllSkills();
  const group = scan.groups.find(
    (g) => g.key === skillName || g.installations.some((i) => i.folderName === skillName)
  );
  if (!group) {
    fail(`Skill "${skillName}" not found.`);
  }

  if (agentFilter) {
    const needle = agentFilter.toLowerCase();
    const matched = group.installations.find(
      (i) =>
        i.sourceId.toLowerCase() === needle ||
        i.agentGroup.toLowerCase() === needle ||
        i.sourceName.toLowerCase().includes(needle)
    );
    if (!matched) {
      fail(
        `Skill "${skillName}" not found in source "${agentFilter}". Available: ${group.installations
          .map((i) => i.sourceId)
          .join(', ')}`
      );
    }
    return matched;
  }

  const preferred =
    group.installations.find((i) => i.sourceKind === 'hub' && !i.disabled) ??
    group.installations.find((i) => !i.disabled && !i.readonly) ??
    group.installations[0];
  return preferred;
}

export async function runSyncCommand(
  skillName: string,
  options: {
    to: string;
    from?: string;
    mode?: string;
    overwrite?: boolean;
    json?: boolean;
  }
): Promise<void> {
  const sourceInst = await resolveInstallation(skillName, options.from);
  const targetSourceIds = options.to
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (targetSourceIds.length === 0) {
    fail('Provide at least one target source ID via --to <id1,id2>.');
  }
  const mode = options.mode === 'copy' ? 'copy' : 'symlink';
  const result = await syncSkill({
    installId: sourceInst.id,
    targetSourceIds,
    mode,
    overwrite: Boolean(options.overwrite),
  });

  if (options.json) {
    printJson(result);
    return;
  }

  for (const item of result.applied) {
    if (item.action === 'skipped') {
      console.log(`${pc.yellow('↷')} ${item.sourceName}: skipped (${item.reason})`);
    } else {
      console.log(`${pc.green('✓')} ${item.sourceName}: ${item.action} (${mode})`);
    }
  }
}

export async function runDedupeCommand(
  skillName: string,
  options: { canonical?: string; dryRun?: boolean; json?: boolean }
): Promise<void> {
  const scan = await scanAllSkills();
  const group = scan.groups.find(
    (g) => g.key === skillName || g.installations.some((i) => i.folderName === skillName)
  );
  if (!group) {
    fail(`Skill "${skillName}" not found.`);
  }

  const physicalCopies = group.installations.filter(
    (i) => !i.disabled && !i.isSymlink && i.sourceKind !== 'builtin' && i.resolvedPath
  );
  if (physicalCopies.length < 2) {
    console.log(pc.green(`✓ "${skillName}" already has ${physicalCopies.length} physical copy — nothing to dedupe.`));
    return;
  }

  let canonical = physicalCopies.find((i) => i.sourceKind === 'hub') ?? physicalCopies[0];
  if (options.canonical) {
    const needle = options.canonical.toLowerCase();
    const matched = physicalCopies.find(
      (i) =>
        i.sourceId.toLowerCase() === needle || i.agentGroup.toLowerCase() === needle
    );
    if (!matched) {
      fail(
        `Canonical source "${options.canonical}" not among physical copies: ${physicalCopies
          .map((i) => i.sourceId)
          .join(', ')}`
      );
    }
    canonical = matched;
  }

  const targets = physicalCopies.filter((i) => i.id !== canonical.id);

  if (options.dryRun) {
    const preview = {
      dryRun: true,
      canonical: { sourceId: canonical.sourceId, entryPath: canonical.entryPath },
      willConvertToSymlink: targets.map((t) => ({
        sourceId: t.sourceId,
        entryPath: t.entryPath,
      })),
    };
    if (options.json) {
      printJson(preview);
    } else {
      console.log(pc.bold('Dry run — no changes made:'));
      console.log(`  Canonical source: ${canonical.sourceName} (${canonical.entryPath})`);
      for (const t of targets) {
        console.log(`  Would backup & replace with symlink: ${t.sourceName} (${t.entryPath})`);
      }
    }
    return;
  }

  const res = await dedupeSkillToHub({
    canonicalInstallId: canonical.id,
    targetInstallIds: targets.map((t) => t.id),
  });

  if (options.json) {
    printJson(res);
    return;
  }

  console.log(`${pc.green('✓')} Consolidated "${skillName}" into ${res.hubPath}`);
  console.log(`  Replaced ${res.replacedCount} copy/copies with relative symlinks.`);
  if (res.trashedBackups.length > 0) {
    console.log(pc.dim(`  Backups saved in ~/.skill-manager/trash/`));
  }
}

export async function runToggleCommand(
  skillName: string,
  enable: boolean,
  options: { agent: string; json?: boolean }
): Promise<void> {
  const inst = await resolveInstallation(skillName, options.agent);
  const res = await toggleSkill(inst.id, enable);
  if (options.json) {
    printJson(res);
    return;
  }
  console.log(
    `${pc.green('✓')} ${enable ? 'Enabled' : 'Disabled'} "${res.folderName}" in ${inst.sourceName}`
  );
}

export async function runCreateCommand(
  folderName: string,
  options: {
    description: string;
    source?: string;
    link?: string;
    body?: string;
    json?: boolean;
  }
): Promise<void> {
  const sourceId = options.source || 'universal-agents';
  const alsoLinkSourceIds = options.link
    ? options.link
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const res = await createSkill({
    sourceId,
    folderName,
    name: folderName,
    description: options.description,
    body: options.body || `# ${folderName}\n\n## Instructions\n\nDescribe workflow steps here.\n`,
    alsoLinkSourceIds,
  });

  if (options.json) {
    printJson(res);
    return;
  }

  console.log(`${pc.green('✓')} Created skill at ${res.entryPath}`);
  if (res.linkedCount > 0) {
    console.log(`  Linked to ${res.linkedCount} additional agent(s).`);
  }
}

export async function runDeleteCommand(
  skillName: string,
  options: { agent: string; yes?: boolean; json?: boolean }
): Promise<void> {
  const inst = await resolveInstallation(skillName, options.agent);
  if (!options.yes) {
    fail(
      `Refusing to delete "${inst.folderName}" from ${inst.sourceName} without --yes flag.\n` +
        `  Target: ${inst.entryPath} (${inst.isSymlink ? 'symlink only' : 'physical dir → moved to ~/.skill-manager/trash'})\n` +
        `  Re-run with: skill-atlas delete ${skillName} --agent ${inst.sourceId} --yes`
    );
  }

  const res = await deleteSkill(inst.id);
  if (options.json) {
    printJson(res);
    return;
  }

  if (res.mode === 'unlinked') {
    console.log(`${pc.green('✓')} Removed symlink ${inst.entryPath} (source untouched).`);
  } else {
    console.log(`${pc.green('✓')} Moved ${inst.entryPath} to trash backup: ${res.trashPath}`);
    if (res.brokenRefsWarned > 0) {
      console.log(
        pc.yellow(
          `  Warning: ${res.brokenRefsWarned} symlink(s) in other agents pointed to this directory.`
        )
      );
    }
  }
}

export async function runSourcesList(options: { json?: boolean }): Promise<void> {
  const sources = await getAllSources();
  if (options.json) {
    printJson(sources);
    return;
  }

  const rows = sources.map((s) => [
    s.enabled ? pc.green('on') : pc.dim('off'),
    pc.bold(s.id),
    s.name,
    s.exists ? pc.cyan('exists') : pc.dim('missing'),
    s.readonly ? pc.dim('readonly') : 'writable',
    s.displayPath,
  ]);
  console.log(renderTable(['STATE', 'ID', 'NAME', 'DISK', 'ACCESS', 'PATH'], rows));
}

export async function runSourcesToggle(sourceId: string, enabled: boolean): Promise<void> {
  await setSourceEnabled(sourceId, enabled);
  console.log(`${pc.green('✓')} Source "${sourceId}" ${enabled ? 'enabled' : 'disabled'}.`);
}

export async function runSourcesAdd(name: string, dirPath: string): Promise<void> {
  const created = await addCustomSource({ name, path: dirPath });
  console.log(`${pc.green('✓')} Added custom source "${created.id}" → ${created.displayPath}`);
}

export async function runSourcesRemove(sourceId: string): Promise<void> {
  await removeCustomSource(sourceId);
  console.log(`${pc.green('✓')} Removed custom source "${sourceId}".`);
}
