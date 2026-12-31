import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { scanAllSkills } from '../server/services/scanner.js';
import {
  compareGroupsByStaleness,
  matchesUnusedGroup,
  parseUnusedDurationArg,
} from '../shared/usage.js';

const MS_PER_DAY = 86_400_000;

let tempHome = '';

async function writeSkill(
  dir: string,
  name: string,
  desc = 'Test skill',
  mtimeMs?: number
): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  const mdPath = path.join(dir, 'SKILL.md');
  await fs.writeFile(
    mdPath,
    `---\nname: ${name}\ndescription: ${desc}\n---\n\n# ${name}\n`,
    'utf-8'
  );
  if (mtimeMs !== undefined) {
    const dt = new Date(mtimeMs);
    await fs.utimes(mdPath, dt, dt);
    await fs.utimes(dir, dt, dt);
  }
}

async function writeJsonl(filePath: string, lines: unknown[], mtimeMs?: number): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(
    filePath,
    lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n',
    'utf-8'
  );
  if (mtimeMs !== undefined) {
    const dt = new Date(mtimeMs);
    await fs.utimes(filePath, dt, dt);
  }
}

describe('usage tracker & unused skill filtering', () => {
  beforeEach(async () => {
    tempHome = await fs.mkdtemp(path.join(os.tmpdir(), 'skill-mgr-usage-'));
    process.env.SKILL_MANAGER_TEST_HOME = tempHome;
    process.env.SKILL_MANAGER_HOME = path.join(tempHome, '.skill-manager');
  });

  afterEach(async () => {
    delete process.env.SKILL_MANAGER_TEST_HOME;
    delete process.env.SKILL_MANAGER_HOME;
    await fs.rm(tempHome, { recursive: true, force: true });
  });

  it('parses multi-agent logs accurately, deduplicates symlinks, and ignores prose/commands', async () => {
    const nowMs = Date.now();
    const isoDaysAgo = (d: number) => new Date(nowMs - d * MS_PER_DAY).toISOString();
    const msDaysAgo = (d: number) => nowMs - d * MS_PER_DAY;

    // Seed skills
    const hub = path.join(tempHome, '.agents/skills');
    const agyUser = path.join(tempHome, '.gemini/config/skills');
    const claudeDir = path.join(tempHome, '.claude/skills');
    const cursorDir = path.join(tempHome, '.cursor/skills');
    const codexDir = path.join(tempHome, '.codex/skills');
    const copilotDir = path.join(tempHome, '.copilot/skills');
    const agyPlugins = path.join(tempHome, '.gemini/config/plugins');
    const agyBuiltin = path.join(tempHome, '.gemini/antigravity/builtin/skills');

    await writeSkill(path.join(hub, 'shared-agy'), 'shared-agy', 'Shared with Antigravity');
    await fs.mkdir(agyUser, { recursive: true });
    await fs.symlink('../../.agents/skills/shared-agy', path.join(agyUser, 'shared-agy'));

    await writeSkill(path.join(claudeDir, 'claude-only'), 'claude-only');
    await writeSkill(path.join(claudeDir, 'slash-skill'), 'slash-skill');
    await writeSkill(path.join(cursorDir, 'cursor-skill'), 'cursor-skill');
    await writeSkill(path.join(codexDir, 'codex-skill'), 'codex-skill');
    await writeSkill(path.join(copilotDir, 'copilot-skill'), 'copilot-skill');
    await writeSkill(path.join(hub, 'never-touched'), 'never-touched', 'Never used', msDaysAgo(50));
    await writeSkill(
      path.join(agyPlugins, 'demo', 'skills', 'plug-skill'),
      'plug-skill',
      'Plugin skill',
      msDaysAgo(60)
    );
    await writeSkill(
      path.join(agyBuiltin, 'builtin-skill'),
      'builtin-skill',
      'Built-in skill',
      msDaysAgo(120)
    );

    // 1. Antigravity transcript (quoted Path in args + prose mention of never-touched that must NOT match)
    const agyTranscript = path.join(
      tempHome,
      '.gemini/antigravity/brain/conv-1/.system_generated/logs/transcript.jsonl'
    );
    await writeJsonl(agyTranscript, [
      {
        type: 'PLANNER_RESPONSE',
        created_at: isoDaysAgo(5),
        tool_calls: [
          {
            name: 'read_file',
            args: { Path: `"${path.join(hub, 'shared-agy', 'SKILL.md')}"` },
          },
        ],
      },
      {
        type: 'PLANNER_RESPONSE',
        created_at: isoDaysAgo(2),
        tool_calls: [
          {
            name: 'view_file',
            args: { AbsolutePath: `"${path.join(agyUser, 'shared-agy', 'SKILL.md')}"` },
          },
        ],
      },
      {
        type: 'GENERIC',
        created_at: isoDaysAgo(1),
        content: `PRIVATE_CHAT_SECRET just talking about ${path.join(hub, 'never-touched', 'SKILL.md')} in prose`,
      },
    ]);

    // 2. Cursor agent transcript (backdated mtime, no line timestamp)
    const cursorLog = path.join(
      tempHome,
      '.cursor/projects/my-proj/agent-transcripts/chat-1.jsonl'
    );
    await writeJsonl(
      cursorLog,
      [
        {
          role: 'assistant',
          message: {
            content: [
              {
                type: 'tool_use',
                name: 'Read',
                input: { path: path.join(cursorDir, 'cursor-skill', 'SKILL.md') },
              },
            ],
          },
        },
      ],
      msDaysAgo(12)
    );

    // 3. Claude Code session tool_use + history slash command + ignored /model
    const claudeSession = path.join(tempHome, '.claude/projects/proj1/session-1.jsonl');
    await writeJsonl(claudeSession, [
      {
        timestamp: isoDaysAgo(3),
        message: {
          content: [
            {
              type: 'tool_use',
              name: 'Skill',
              input: { skill: 'my-plugin:claude-only' },
            },
          ],
        },
      },
    ]);
    await writeJsonl(path.join(tempHome, '.claude/history.jsonl'), [
      { display: '/model', timestamp: msDaysAgo(1) },
      { display: '/slash-skill run check', timestamp: msDaysAgo(8) },
    ]);

    // 4. Codex history with epoch SECONDS
    await writeJsonl(path.join(tempHome, '.codex/history.jsonl'), [
      { text: 'please use $codex-skill now', ts: Math.floor(msDaysAgo(4) / 1000) },
    ]);

    // 5. Copilot session-state event
    const copilotEvents = path.join(tempHome, '.copilot/session-state/s1/events.jsonl');
    await writeJsonl(copilotEvents, [
      {
        type: 'tool.execution_start',
        timestamp: isoDaysAgo(6),
        data: {
          toolName: 'view',
          arguments: { path: path.join(copilotDir, 'copilot-skill', 'SKILL.md') },
        },
      },
    ]);

    const scan = await scanAllSkills();

    const sharedGroup = scan.groups.find((g) => g.key === 'shared-agy')!;
    expect(sharedGroup.installations).toHaveLength(2);
    expect(sharedGroup.usage.source).toBe('log');
    // Two reads total (NOT doubled to 4 across hub + symlink!)
    expect(sharedGroup.usage.usageCount).toBe(2);
    expect(sharedGroup.usage.usedByAgents).toEqual(['Antigravity']);
    expect(sharedGroup.usage.idleDays).toBeGreaterThanOrEqual(1);
    expect(sharedGroup.usage.idleDays).toBeLessThanOrEqual(3);

    const claudeGroup = scan.groups.find((g) => g.key === 'claude-only')!;
    expect(claudeGroup.usage.source).toBe('log');
    expect(claudeGroup.usage.usageCount).toBe(1);
    expect(claudeGroup.usage.usedByAgents).toEqual(['Claude Code']);

    const slashGroup = scan.groups.find((g) => g.key === 'slash-skill')!;
    expect(slashGroup.usage.source).toBe('log');
    expect(slashGroup.usage.usageCount).toBe(1);
    expect(slashGroup.usage.usedByAgents).toEqual(['Claude Code']);

    const cursorGroup = scan.groups.find((g) => g.key === 'cursor-skill')!;
    expect(cursorGroup.usage.source).toBe('log');
    expect(cursorGroup.usage.usageCount).toBe(1);
    expect(cursorGroup.usage.usedByAgents).toEqual(['Cursor']);
    expect(cursorGroup.usage.idleDays).toBeGreaterThanOrEqual(11);
    expect(cursorGroup.usage.idleDays).toBeLessThanOrEqual(13);

    const codexGroup = scan.groups.find((g) => g.key === 'codex-skill')!;
    expect(codexGroup.usage.source).toBe('log');
    expect(codexGroup.usage.usageCount).toBe(1);
    expect(codexGroup.usage.usedByAgents).toEqual(['Codex']);
    expect(codexGroup.usage.idleDays).toBeGreaterThanOrEqual(3);
    expect(codexGroup.usage.idleDays).toBeLessThanOrEqual(5);

    const neverGroup = scan.groups.find((g) => g.key === 'never-touched')!;
    expect(neverGroup.usage.source).toBe('fallback_mtime');
    expect(neverGroup.usage.usageCount).toBe(0);
    expect(neverGroup.usage.lastUsedAt).toBeNull();
    expect(neverGroup.usage.idleDays).toBeGreaterThanOrEqual(49);

    // Ensure /model was never turned into a skill
    expect(scan.groups.some((g) => g.key === 'model')).toBe(false);

    // Ensure disk cache NEVER stores conversation prose
    const cacheRaw = await fs.readFile(
      path.join(tempHome, '.skill-manager/cache/usage-index.json'),
      'utf-8'
    );
    expect(cacheRaw).not.toContain('PRIVATE_CHAT_SECRET');
    expect(cacheRaw).not.toContain('just talking about');

    // Note: copilot source is disabled by default; verify we still parsed Copilot log without crashing
    expect(scan.usageCoverage?.scannedAgents).toContain('Antigravity');
    expect(scan.usageCoverage?.scannedAgents).toContain('Cursor');
    expect(scan.usageCoverage?.scannedAgents).toContain('Claude Code');
    expect(scan.usageCoverage?.scannedAgents).toContain('Codex');
    expect(scan.usageCoverage?.scannedAgents).toContain('GitHub Copilot');
  });

  it('uses incremental disk cache, updates on file change, and prunes deleted logs', async () => {
    const nowMs = Date.now();
    const hub = path.join(tempHome, '.agents/skills');
    await writeSkill(path.join(hub, 'cached-skill'), 'cached-skill');

    const agyTranscript = path.join(
      tempHome,
      '.gemini/antigravity/brain/conv-cache/.system_generated/logs/transcript.jsonl'
    );
    const readEntry = {
      type: 'PLANNER_RESPONSE',
      created_at: new Date(nowMs - 2 * MS_PER_DAY).toISOString(),
      tool_calls: [
        {
          name: 'read_file',
          args: { Path: `"${path.join(hub, 'cached-skill', 'SKILL.md')}"` },
        },
      ],
    };
    await writeJsonl(agyTranscript, [readEntry]);

    const scan1 = await scanAllSkills();
    expect(scan1.usageCoverage?.cacheHits).toBe(0);
    expect(scan1.groups.find((g) => g.key === 'cached-skill')?.usage.usageCount).toBe(1);

    // Second scan hits cache
    const scan2 = await scanAllSkills();
    expect(scan2.usageCoverage?.cacheHits).toBe(1);
    expect(scan2.groups.find((g) => g.key === 'cached-skill')?.usage.usageCount).toBe(1);

    // Modify file -> cache invalidates for that file and count increments
    const newerEntry = {
      type: 'PLANNER_RESPONSE',
      created_at: new Date(nowMs).toISOString(),
      tool_calls: [
        {
          name: 'read_file',
          args: { Path: `"${path.join(hub, 'cached-skill', 'SKILL.md')}"` },
        },
      ],
    };
    await writeJsonl(agyTranscript, [readEntry, newerEntry], nowMs + 2000);

    const scan3 = await scanAllSkills();
    expect(scan3.usageCoverage?.cacheHits).toBe(0);
    expect(scan3.groups.find((g) => g.key === 'cached-skill')?.usage.usageCount).toBe(2);

    // Delete log -> pruned cleanly
    await fs.rm(agyTranscript);
    const scan4 = await scanAllSkills();
    expect(scan4.usageCoverage?.scannedLogFiles).toBe(0);
    expect(scan4.groups.find((g) => g.key === 'cached-skill')?.usage.usageCount).toBe(0);
  });

  it('enforces hybrid staleness, built-in exclusion, plugin toggle, and duration parsing', async () => {
    const nowMs = Date.now();
    const msDaysAgo = (d: number) => nowMs - d * MS_PER_DAY;
    const isoDaysAgo = (d: number) => new Date(msDaysAgo(d)).toISOString();

    const hub = path.join(tempHome, '.agents/skills');
    const agyPlugins = path.join(tempHome, '.gemini/config/plugins');
    const agyBuiltin = path.join(tempHome, '.gemini/antigravity/builtin/skills');

    await writeSkill(path.join(hub, 'brand-new'), 'brand-new', 'Installed today', nowMs);
    await writeSkill(path.join(hub, 'old-unused'), 'old-unused', 'Old untouched', msDaysAgo(45));
    // Edited today, BUT last log use was 40 days ago -> must still match 30d!
    await writeSkill(path.join(hub, 'edited-but-stale'), 'edited-but-stale', 'Edited today', nowMs);
    await writeSkill(path.join(hub, 'recent-used'), 'recent-used', 'Used 5d ago', msDaysAgo(80));
    await writeSkill(
      path.join(agyPlugins, 'demo', 'skills', 'old-plugin'),
      'old-plugin',
      'Stale plugin',
      msDaysAgo(60)
    );
    await writeSkill(
      path.join(agyBuiltin, 'old-builtin'),
      'old-builtin',
      'Stale builtin',
      msDaysAgo(120)
    );

    const agyTranscript = path.join(
      tempHome,
      '.gemini/antigravity/brain/conv-stale/.system_generated/logs/transcript.jsonl'
    );
    await writeJsonl(agyTranscript, [
      {
        type: 'PLANNER_RESPONSE',
        created_at: isoDaysAgo(40),
        tool_calls: [
          {
            name: 'read_file',
            args: { Path: `"${path.join(hub, 'edited-but-stale', 'SKILL.md')}"` },
          },
        ],
      },
      {
        type: 'PLANNER_RESPONSE',
        created_at: isoDaysAgo(5),
        tool_calls: [
          {
            name: 'read_file',
            args: { Path: `"${path.join(hub, 'recent-used', 'SKILL.md')}"` },
          },
        ],
      },
    ]);

    const scan = await scanAllSkills();
    const byKey = new Map(scan.groups.map((g) => [g.key, g]));

    // Built-in is NEVER matched, even with includePlugins: true
    expect(
      matchesUnusedGroup(byKey.get('old-builtin')!, { threshold: '30', includePlugins: true })
    ).toBe(false);
    expect(
      matchesUnusedGroup(byKey.get('old-builtin')!, { threshold: 'never', includePlugins: true })
    ).toBe(false);

    // Plugin is excluded by default, included with includePlugins: true
    expect(
      matchesUnusedGroup(byKey.get('old-plugin')!, { threshold: '30', includePlugins: false })
    ).toBe(false);
    expect(
      matchesUnusedGroup(byKey.get('old-plugin')!, { threshold: '30', includePlugins: true })
    ).toBe(true);

    // Brand new skill: NOT stale at 30d, YES in never-used
    expect(matchesUnusedGroup(byKey.get('brand-new')!, { threshold: '30' })).toBe(false);
    expect(matchesUnusedGroup(byKey.get('brand-new')!, { threshold: 'never' })).toBe(true);

    // Old unused skill: YES at 30d and YES in never-used
    expect(matchesUnusedGroup(byKey.get('old-unused')!, { threshold: '30' })).toBe(true);
    expect(matchesUnusedGroup(byKey.get('old-unused')!, { threshold: 'never' })).toBe(true);

    // Edited today, last log 40d ago: YES at 30d (log wins over mtime!), NO in never-used
    const editedStale = byKey.get('edited-but-stale')!;
    expect(editedStale.usage.source).toBe('log');
    expect(editedStale.usage.idleDays).toBeGreaterThanOrEqual(39);
    expect(matchesUnusedGroup(editedStale, { threshold: '30' })).toBe(true);
    expect(matchesUnusedGroup(editedStale, { threshold: 'never' })).toBe(false);

    // Used 5d ago: NO at 7d and 30d
    expect(matchesUnusedGroup(byKey.get('recent-used')!, { threshold: '7' })).toBe(false);
    expect(matchesUnusedGroup(byKey.get('recent-used')!, { threshold: '30' })).toBe(false);

    // Sorting puts oldest idle first
    const sorted = [editedStale, byKey.get('old-unused')!, byKey.get('brand-new')!].sort(
      compareGroupsByStaleness
    );
    expect(sorted.map((g) => g.key)).toEqual(['old-unused', 'edited-but-stale', 'brand-new']);

    // Duration parser checks
    expect(parseUnusedDurationArg(true)).toEqual({ mode: 'days', days: 30 });
    expect(parseUnusedDurationArg('7d')).toEqual({ mode: 'days', days: 7 });
    expect(parseUnusedDurationArg('14')).toEqual({ mode: 'days', days: 14 });
    expect(parseUnusedDurationArg('2w')).toEqual({ mode: 'days', days: 14 });
    expect(parseUnusedDurationArg('3m')).toEqual({ mode: 'days', days: 90 });
    expect(parseUnusedDurationArg('never')).toEqual({ mode: 'never' });
    expect(() => parseUnusedDurationArg('0d')).toThrow();
    expect(() => parseUnusedDurationArg('-5d')).toThrow();
    expect(() => parseUnusedDurationArg('bogus')).toThrow();
  });
});
