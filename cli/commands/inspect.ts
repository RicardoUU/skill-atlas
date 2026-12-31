import pc from 'picocolors';
import { getSkillDetail, scanAllSkills } from '../../server/services/scanner.js';
import type { GroupStatus, SkillUsageInfo } from '../../shared/types.js';
import {
  compareGroupsByStaleness,
  matchesUnusedGroup,
  matchesUnusedInstallation,
  parseUnusedDurationArg,
} from '../../shared/usage.js';
import {
  fail,
  formatInstallBadge,
  formatStatusBadge,
  printJson,
  renderTable,
  truncateDisplay,
} from '../format.js';

function formatShortDate(iso: string | null): string {
  if (!iso) return 'never';
  return iso.slice(0, 10);
}

function formatIdleCell(usage: SkillUsageInfo): string {
  if (usage.idleDays === null) return pc.dim('—');
  if (usage.idleDays === 0) return pc.green('today');
  const label = `${usage.idleDays}d`;
  return usage.idleDays >= 30 ? pc.yellow(label) : label;
}

function formatBasisCell(usage: SkillUsageInfo): string {
  if (usage.source === 'log') return pc.cyan('log');
  if (usage.source === 'fallback_mtime') return pc.dim('mtime');
  return pc.dim('—');
}

export async function runOverview(): Promise<void> {
  const scan = await scanAllSkills();
  const { stats } = scan;
  const activeAgents = new Set(
    scan.sources.filter((s) => s.enabled && s.exists).map((s) => s.agentGroup)
  );

  console.log('');
  console.log(`${pc.bold('✳ Skill Atlas')} ${pc.dim('— Local Agent Skill Manager')}`);
  console.log(pc.dim('─'.repeat(56)));
  console.log(
    `  Unique skills:  ${pc.bold(String(stats.uniqueSkillCount))}   ` +
      `Installations: ${pc.bold(String(stats.activeInstallations))} active` +
      (stats.disabledInstallations > 0 ? pc.dim(` (${stats.disabledInstallations} disabled)`) : '')
  );
  console.log(
    `  Symlinked:      ${pc.cyan(String(stats.symlinkCount))}   ` +
      `Agents detected: ${pc.bold(String(activeAgents.size))}   ` +
      `Issues: ${stats.issueCount > 0 ? pc.yellow(String(stats.issueCount)) : pc.green('0')}`
  );
  if (stats.conflictGroupCount > 0 || stats.duplicateGroupCount > 0) {
    console.log(
      `  ${pc.yellow('!')} ${stats.conflictGroupCount} conflict(s), ${stats.duplicateGroupCount} identical duplicate(s) — run ${pc.bold('skill-atlas doctor')}`
    );
  }
  if (stats.stale30dCount > 0) {
    console.log(
      `  ${pc.dim('•')} ${stats.stale30dCount} user skill(s) unused for 30+ days — run ${pc.bold('skill-atlas ls --unused 30d')}`
    );
  }
  console.log(pc.dim('─'.repeat(56)));
  console.log(`  ${pc.bold('skill-atlas ui')}          Open the local web console in browser`);
  console.log(`  ${pc.bold('skill-atlas ls')}          List all local skills across agents`);
  console.log(`  ${pc.bold('skill-atlas doctor')}      Inspect conflicts, duplicates & warnings`);
  console.log(`  ${pc.bold('skill-atlas show <name>')} Inspect metadata, topology & SKILL.md`);
  console.log(`  ${pc.bold('skill-atlas --help')}      See all management commands`);
  console.log('');
}

export async function runListCommand(options: {
  agent?: string;
  status?: string;
  disabled?: boolean;
  unused?: string | boolean;
  includePlugins?: boolean;
  json?: boolean;
}): Promise<void> {
  const unusedFilter =
    options.unused !== undefined ? parseUnusedDurationArg(options.unused) : null;
  const includePlugins = Boolean(options.includePlugins);
  const scan = await scanAllSkills();

  if (options.agent) {
    const needle = options.agent.toLowerCase();
    const matchingSources = scan.sources.filter(
      (s) =>
        s.enabled &&
        (s.id.toLowerCase() === needle ||
          s.agentGroup.toLowerCase() === needle ||
          s.name.toLowerCase().includes(needle))
    );
    if (matchingSources.length === 0) {
      fail(`No enabled agent source matched "${options.agent}". Run "skill-atlas sources" to see IDs.`);
    }
    const sourceIds = new Set(matchingSources.map((s) => s.id));
    let items = scan.installations.filter((i) => sourceIds.has(i.sourceId));
    if (options.disabled) {
      items = items.filter((i) => i.disabled);
    }
    if (unusedFilter) {
      items = items
        .filter((i) =>
          matchesUnusedInstallation(i, {
            filter: unusedFilter,
            includePlugins,
          })
        )
        .sort((a, b) => (b.usage.idleDays ?? -1) - (a.usage.idleDays ?? -1));
    }

    if (options.json) {
      printJson(items);
      return;
    }

    if (items.length === 0) {
      console.log(pc.dim('No matching skill installations found.'));
      return;
    }

    if (unusedFilter) {
      const rows = items.map((inst) => [
        pc.bold(inst.folderName),
        inst.sourceName,
        formatShortDate(inst.usage.lastUsedAt),
        formatIdleCell(inst.usage),
        String(inst.usage.usageCount),
        formatBasisCell(inst.usage),
      ]);
      console.log(renderTable(['SKILL', 'SOURCE', 'LAST USED', 'IDLE', 'USES', 'BASIS'], rows));
      console.log(
        pc.dim(
          `\nShowing ${items.length} skill(s). Built-in skills excluded` +
            (includePlugins ? ' (plugins included).' : ' (plugins excluded; pass --include-plugins to include).')
        )
      );
      return;
    }

    const rows = items.map((inst) => {
      const typeLabel = inst.disabled
        ? pc.dim('disabled')
        : inst.brokenSymlink
          ? pc.red('broken-link')
          : inst.isSymlink
            ? pc.cyan('symlink')
            : inst.readonly
              ? pc.dim(inst.sourceKind)
              : 'directory';
      return [
        pc.bold(inst.folderName),
        inst.sourceName,
        typeLabel,
        inst.contentHash ?? pc.dim('—'),
        truncateDisplay(
          typeof inst.frontmatter.description === 'string' ? inst.frontmatter.description : '',
          48
        ),
      ];
    });
    console.log(renderTable(['SKILL', 'SOURCE', 'TYPE', 'HASH', 'DESCRIPTION'], rows));
    return;
  }

  let groups = scan.groups;
  if (options.status) {
    const valid: GroupStatus[] = ['healthy', 'duplicate', 'conflict', 'warning', 'error'];
    if (!valid.includes(options.status as GroupStatus)) {
      fail(`Invalid status "${options.status}". Expected one of: ${valid.join(', ')}`);
    }
    groups = groups.filter((g) => g.status === options.status);
  }
  if (options.disabled) {
    groups = groups.filter((g) => g.installations.some((i) => i.disabled));
  }
  if (unusedFilter) {
    groups = groups
      .filter((g) =>
        matchesUnusedGroup(g, {
          threshold: unusedFilter,
          includePlugins,
        })
      )
      .sort(compareGroupsByStaleness);
  }

  if (options.json) {
    printJson(groups);
    return;
  }

  if (groups.length === 0) {
    console.log(pc.dim('No matching skills found.'));
    return;
  }

  if (unusedFilter) {
    const rows = groups.map((g) => [
      pc.bold(g.displayName),
      formatShortDate(g.usage.lastUsedAt),
      formatIdleCell(g.usage),
      String(g.usage.usageCount),
      formatBasisCell(g.usage),
      g.installations.map(formatInstallBadge).join(' '),
    ]);
    console.log(
      renderTable(['SKILL', 'LAST USED', 'IDLE', 'USES', 'BASIS', 'INSTALLATIONS'], rows)
    );
    const agentsText =
      scan.usageCoverage && scan.usageCoverage.scannedAgents.length > 0
        ? ` Logs: ${scan.usageCoverage.scannedAgents.join(', ')} (${scan.usageCoverage.scannedLogFiles}).`
        : ' No local agent logs found (using file times).';
    console.log(
      pc.dim(
        `\nShowing ${groups.length} skill(s). Built-in skills excluded` +
          (includePlugins ? ' (plugins included).' : ' (plugins excluded; pass --include-plugins to include).') +
          agentsText
      )
    );
    return;
  }

  const rows = groups.map((g) => [
    pc.bold(g.displayName),
    formatStatusBadge(g.status),
    g.installations.map(formatInstallBadge).join(' '),
  ]);
  console.log(renderTable(['SKILL', 'STATUS', 'INSTALLATIONS'], rows));
  console.log(
    pc.dim(`\nShowing ${groups.length} skill(s). Legend: ★=hub  →=symlink  [off]=disabled`)
  );
}

export async function runDoctorCommand(options: {
  strict?: boolean;
  json?: boolean;
}): Promise<void> {
  const scan = await scanAllSkills();
  const conflicts = scan.groups.filter((g) => g.status === 'conflict');
  const duplicates = scan.groups.filter((g) => g.status === 'duplicate');
  const instIssues = scan.installations.filter((i) => i.issues.length > 0);

  if (options.json) {
    printJson({
      stats: scan.stats,
      conflicts,
      duplicates,
      installationIssues: instIssues,
      diagnostics: scan.diagnostics,
    });
  } else {
    if (scan.diagnostics.length === 0) {
      console.log(pc.green('✓ All local agent skills look healthy — no conflicts or issues found.'));
      return;
    }

    if (conflicts.length > 0) {
      console.log(pc.red(pc.bold(`\n✖ Diverged Conflicts (${conflicts.length})`)));
      for (const g of conflicts) {
        console.log(`  ${pc.bold(g.displayName)} — ${g.uniqueRealPaths.length} physical copies, ${g.uniqueContentHashes.length} versions`);
        for (const inst of g.installations.filter((i) => !i.isSymlink && !i.disabled)) {
          console.log(
            `    • ${inst.sourceName} ${pc.dim(`(${inst.sourceId})`)}  hash=${pc.yellow(inst.contentHash ?? '—')}  ${pc.dim(inst.entryPath)}`
          );
        }
        console.log(
          pc.dim(`    Fix: skill-atlas dedupe ${g.displayName} --canonical <sourceId>`)
        );
      }
    }

    if (duplicates.length > 0) {
      console.log(pc.yellow(pc.bold(`\n▲ Identical Duplicate Copies (${duplicates.length})`)));
      for (const g of duplicates) {
        const names = g.installations
          .filter((i) => !i.isSymlink && !i.disabled)
          .map((i) => i.sourceName)
          .join(', ');
        console.log(`  ${pc.bold(g.displayName)} — identical copies in: ${names}`);
        console.log(pc.dim(`    Fix: skill-atlas dedupe ${g.displayName}`));
      }
    }

    if (instIssues.length > 0) {
      console.log(pc.yellow(pc.bold(`\n▲ Structural & Frontmatter Issues (${instIssues.length})`)));
      for (const inst of instIssues) {
        console.log(`  ${pc.bold(inst.folderName)} ${pc.dim(`[${inst.sourceName}]`)}`);
        for (const iss of inst.issues) {
          const color = iss.severity === 'error' ? pc.red : pc.yellow;
          console.log(`    ${color('•')} ${iss.message}`);
        }
      }
    }

    console.log('');
  }

  const hasErrors = scan.diagnostics.some((d) => d.severity === 'error');
  if (options.strict && hasErrors) {
    process.exit(1);
  }
}

export async function runShowCommand(
  skillName: string,
  options: { agent?: string; raw?: boolean; json?: boolean }
): Promise<void> {
  const scan = await scanAllSkills();
  const group = scan.groups.find(
    (g) => g.key === skillName || g.installations.some((i) => i.folderName === skillName)
  );
  if (!group) {
    fail(`Skill "${skillName}" not found across enabled sources.`);
  }

  let target =
    group.installations.find((i) => i.sourceKind === 'hub' && !i.disabled) ??
    group.installations.find((i) => !i.disabled) ??
    group.installations[0];

  if (options.agent) {
    const needle = options.agent.toLowerCase();
    const matched = group.installations.find(
      (i) =>
        i.sourceId.toLowerCase() === needle ||
        i.agentGroup.toLowerCase() === needle ||
        i.sourceName.toLowerCase().includes(needle)
    );
    if (!matched) {
      fail(`Skill "${skillName}" is not installed in "${options.agent}".`);
    }
    target = matched;
  }

  const detail = await getSkillDetail(target.id);

  if (options.json) {
    printJson(detail);
    return;
  }

  if (options.raw) {
    if (!detail.rawContent) {
      fail(`No readable SKILL.md for "${skillName}" in ${target.sourceName}.`);
    }
    process.stdout.write(detail.rawContent);
    return;
  }

  const inst = detail.installation;
  console.log('');
  console.log(`${pc.bold(group.displayName)}  ${formatStatusBadge(group.status)}`);
  if (group.description) {
    console.log(pc.dim(group.description));
  }
  console.log('');
  console.log(`${pc.bold('Source:')}      ${inst.sourceName} (${inst.sourceId})`);
  console.log(`${pc.bold('Entry Path:')}  ${inst.entryPath}`);
  if (inst.isSymlink && inst.resolvedPath) {
    console.log(`${pc.bold('Symlink →:')}   ${pc.cyan(inst.resolvedPath)}`);
  }
  console.log(
    `${pc.bold('Digest:')}      ${inst.contentHash ?? '—'}  (${inst.fileCount} files)`
  );
  const usage = detail.groupUsage ?? inst.usage;
  const builtinSuffix =
    inst.sourceKind === 'builtin' ? pc.dim(' (built-in; excluded from unused filter)') : '';
  if (usage.source === 'log' && usage.lastUsedAt) {
    const idleText = usage.idleDays === 0 ? 'today' : `${usage.idleDays}d ago`;
    const agentsPart = usage.usedByAgents.length > 0 ? ` · ${usage.usedByAgents.join(', ')}` : '';
    console.log(
      `${pc.bold('Usage:')}       ${formatShortDate(usage.lastUsedAt)} (${idleText}) · ${usage.usageCount} use${usage.usageCount === 1 ? '' : 's'}${agentsPart} ${pc.cyan('[log]')}${builtinSuffix}`
    );
  } else if (usage.source === 'fallback_mtime') {
    const ageText =
      usage.idleDays === null
        ? 'unknown age'
        : usage.idleDays === 0
          ? 'installed/updated today'
          : `installed/updated ${usage.idleDays}d ago`;
    console.log(
      `${pc.bold('Usage:')}       Never observed in logs · ${ageText} ${pc.dim('[file time]')}${builtinSuffix}`
    );
  } else {
    console.log(`${pc.bold('Usage:')}       Never observed in logs${builtinSuffix}`);
  }

  console.log(`\n${pc.bold(`Cross-Agent Installations (${detail.relatedInstallations.length}):`)}`);
  const topoRows = detail.relatedInstallations.map((rel) => [
    rel.sourceName,
    rel.sourceId,
    rel.disabled ? pc.dim('disabled') : rel.isSymlink ? pc.cyan('symlink') : 'directory',
    rel.contentHash ?? '—',
    rel.entryPath,
  ]);
  console.log(renderTable(['SOURCE', 'ID', 'TYPE', 'HASH', 'PATH'], topoRows));

  if (detail.files.length > 0) {
    console.log(`\n${pc.bold('Files:')} ${detail.files.map((f) => (f.type === 'directory' ? `${f.name}/` : f.name)).join(', ')}`);
  }
  console.log('');
}
