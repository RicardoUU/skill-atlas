#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Command } from 'commander';
import {
  runExploreCommand,
  runExploreReposAdd,
  runExploreReposList,
  runExploreReposRemove,
  runInstallCommand,
} from './commands/explore.js';
import {
  runDoctorCommand,
  runListCommand,
  runOverview,
  runShowCommand,
} from './commands/inspect.js';
import {
  runDedupeCommand,
  runDeleteCommand,
  runSourcesAdd,
  runSourcesList,
  runSourcesRemove,
  runSourcesToggle,
  runSyncCommand,
  runToggleCommand,
} from './commands/manage.js';
import { runUiCommand } from './commands/ui.js';
import { fail } from './format.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readPackageVersion(): string {
  const candidates = [
    path.resolve(__dirname, '../../../package.json'),
    path.resolve(__dirname, '../../package.json'),
    path.resolve(process.cwd(), 'package.json'),
  ];
  for (const p of candidates) {
    try {
      const raw = fs.readFileSync(p, 'utf-8');
      const pkg = JSON.parse(raw) as { version?: string };
      if (pkg.version) return pkg.version;
    } catch {
      // try next
    }
  }
  return '0.1.0';
}

function wrapAction<T extends unknown[]>(fn: (...args: T) => Promise<void>) {
  return async (...args: T) => {
    try {
      await fn(...args);
    } catch (err) {
      fail(err instanceof Error ? err.message : String(err));
    }
  };
}

const program = new Command();

program
  .name('skill-atlas')
  .enablePositionalOptions()
  .description(
    'Local AI Agent Skill Manager — inspect, diagnose, and safely manage skills across Antigravity, Claude Code, Codex, Cursor, Trae, and ~/.agents.'
  )
  .version(readPackageVersion(), '-v, --version', 'Show CLI version')
  .action(wrapAction(runOverview));

program
  .command('ui')
  .description('Start the local web dashboard and open it in your browser')
  .option('-p, --port <port>', 'Port to listen on', '3847')
  .option('--host <host>', 'Host to bind (defaults to 127.0.0.1)', '127.0.0.1')
  .option('--no-open', 'Do not automatically open the browser')
  .action(wrapAction(runUiCommand));

program
  .command('ls')
  .alias('list')
  .description('List installed skills across local agents')
  .option('-a, --agent <agent>', 'Filter by agent group or source ID (e.g. claude-code, Codex)')
  .option('-s, --status <status>', 'Filter by status (healthy|duplicate|conflict|warning|error)')
  .option('--disabled', 'Only show disabled skills')
  .option(
    '--unused [duration]',
    'Filter skills unused for at least <duration> (e.g. 7d, 30d, 90d, never; default 30d; excludes built-in)'
  )
  .option('--include-plugins', 'Include read-only plugin skills when filtering with --unused')
  .option('--json', 'Output machine-readable JSON')
  .action(wrapAction(runListCommand));

program
  .command('doctor')
  .description('Diagnose cross-agent conflicts, duplicate copies, broken symlinks & frontmatter issues')
  .option('--strict', 'Exit with code 1 if any error-level issue is detected')
  .option('--json', 'Output machine-readable JSON')
  .action(wrapAction(runDoctorCommand));

program
  .command('show <skill>')
  .description('Show metadata, cross-agent topology, and files for a skill')
  .option('-a, --agent <agent>', 'Inspect a specific agent installation')
  .option('--raw', 'Print raw SKILL.md contents')
  .option('--json', 'Output machine-readable JSON')
  .action(wrapAction(runShowCommand));

program
  .command('sync <skill>')
  .description('Distribute a skill to target agents via symlink or copy')
  .requiredOption('--to <sources>', 'Comma-separated target source IDs (e.g. claude-code,cursor)')
  .option('--from <source>', 'Source installation ID or agent group to sync from')
  .option('--mode <mode>', 'Distribution mode: symlink (default) or copy', 'symlink')
  .option('--overwrite', 'Backup and overwrite existing destination if present')
  .option('--json', 'Output machine-readable JSON')
  .action(wrapAction(runSyncCommand));

program
  .command('dedupe <skill>')
  .description('Consolidate duplicate physical copies into ~/.agents/skills and replace with symlinks')
  .option('--canonical <source>', 'Source ID of the canonical copy to keep')
  .option('--dry-run', 'Preview changes without modifying files')
  .option('--json', 'Output machine-readable JSON')
  .action(wrapAction(runDedupeCommand));

program
  .command('disable <skill>')
  .description('Losslessly disable a skill in a specific agent (stashed in ~/.skill-manager/disabled)')
  .requiredOption('-a, --agent <source>', 'Source ID or agent group (e.g. claude-code)')
  .option('--json', 'Output machine-readable JSON')
  .action(
    wrapAction(async (skill: string, opts: { agent: string; json?: boolean }) => {
      await runToggleCommand(skill, false, opts);
    })
  );

program
  .command('enable <skill>')
  .description('Re-enable a previously disabled skill')
  .requiredOption('-a, --agent <source>', 'Source ID or agent group (e.g. claude-code)')
  .option('--json', 'Output machine-readable JSON')
  .action(
    wrapAction(async (skill: string, opts: { agent: string; json?: boolean }) => {
      await runToggleCommand(skill, true, opts);
    })
  );

program
  .command('delete <skill>')
  .description('Safely unlink a symlink or move a physical skill directory to ~/.skill-manager/trash')
  .requiredOption('-a, --agent <source>', 'Source ID or agent group')
  .option('-y, --yes', 'Confirm deletion')
  .option('--json', 'Output machine-readable JSON')
  .action(wrapAction(runDeleteCommand));

const sourcesCmd = program
  .command('sources')
  .description('List and manage configured agent skill directories');

sourcesCmd
  .command('ls', { isDefault: true })
  .description('List all preset and custom scan sources')
  .option('--json', 'Output machine-readable JSON')
  .action(wrapAction(runSourcesList));

sourcesCmd
  .command('enable <sourceId>')
  .description('Enable a configured scan source')
  .action(wrapAction(async (id: string) => runSourcesToggle(id, true)));

sourcesCmd
  .command('disable <sourceId>')
  .description('Hide/disable a configured scan source')
  .action(wrapAction(async (id: string) => runSourcesToggle(id, false)));

sourcesCmd
  .command('add <name> <path>')
  .description('Add a custom skill directory to scan')
  .action(wrapAction(runSourcesAdd));

sourcesCmd
  .command('remove <sourceId>')
  .description('Remove a custom scan source')
  .action(wrapAction(runSourcesRemove));

const exploreCmd = program
  .command('explore')
  .description('Browse official & custom GitHub skill catalogs')
  .option(
    '-c, --catalog <id-or-vendor>',
    'Filter by catalog ID, vendor (github|anthropic|openai|google|custom), or owner/repo'
  )
  .option('-q, --query <text>', 'Filter remote skills by keyword')
  .option('--refresh', 'Bypass local 6h cache and re-fetch from GitHub')
  .option('--json', 'Output machine-readable JSON')
  .action(wrapAction(runExploreCommand));

const exploreReposCmd = exploreCmd
  .command('repos')
  .description('List and manage remote GitHub skill repositories');

exploreReposCmd
  .command('ls', { isDefault: true })
  .description('List built-in official and custom remote GitHub repositories')
  .option('--json', 'Output machine-readable JSON')
  .action(wrapAction(runExploreReposList));

exploreReposCmd
  .command('add <repo>')
  .description('Add a custom GitHub skill repository (owner/repo or https://github.com/...)')
  .option('-n, --name <label>', 'Optional display name for the repository')
  .option('-b, --branch <branch>', 'Optional branch override (defaults to main / repo default)')
  .option('--path <prefix>', 'Optional path prefix within the repository')
  .option('--json', 'Output machine-readable JSON')
  .action(wrapAction(runExploreReposAdd));

exploreReposCmd
  .command('remove <id>')
  .description('Remove a custom remote GitHub repository')
  .option('--json', 'Output machine-readable JSON')
  .action(wrapAction(runExploreReposRemove));

program
  .command('install <catalog-or-repo> <skill-name>')
  .description('Install a skill from an official catalog ID or GitHub repo (owner/repo)')
  .option(
    '--dest <sourceId>',
    'Destination source ID (defaults to universal-agents / ~/.agents/skills)'
  )
  .option(
    '--to <sourceIds>',
    'Comma-separated local agent source IDs to symlink into (e.g. claude-code,cursor)'
  )
  .option('--overwrite', 'Backup existing local copy to ~/.skill-manager/trash and overwrite')
  .option('--json', 'Output machine-readable JSON')
  .action(wrapAction(runInstallCommand));

program.parseAsync(process.argv);
