import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);
const CLI_ENTRY = path.resolve(process.cwd(), 'dist/server/cli/index.js');

let tempHome = '';

async function runCli(args: string[]) {
  return execFileAsync('node', [CLI_ENTRY, ...args], {
    env: {
      ...process.env,
      NO_COLOR: '1',
      SKILL_MANAGER_TEST_HOME: tempHome,
      SKILL_MANAGER_HOME: path.join(tempHome, '.skill-manager'),
    },
  });
}

describe('skill-atlas CLI end-to-end', () => {
  beforeEach(async () => {
    tempHome = await fs.mkdtemp(path.join(os.tmpdir(), 'skill-atlas-cli-'));
  });

  afterEach(async () => {
    await fs.rm(tempHome, { recursive: true, force: true });
  });

  it('shows version, help, and overview summary', async () => {
    const ver = await runCli(['--version']);
    expect(ver.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);

    const help = await runCli(['--help']);
    expect(help.stdout).toContain('skill-atlas');
    expect(help.stdout).toContain('doctor');
    expect(help.stdout).toContain('ui');
    expect(help.stdout).toContain('explore');
    expect(help.stdout).toContain('install');

    const overview = await runCli([]);
    expect(overview.stdout).toContain('Skill Atlas');
    expect(overview.stdout).toContain('Unique skills:');
  });

  it('shows explore and install command help and manages remote repos offline', async () => {
    const exploreHelp = await runCli(['explore', '--help']);
    expect(exploreHelp.stdout).toContain('--catalog');
    expect(exploreHelp.stdout).toContain('--query');
    expect(exploreHelp.stdout).toContain('--refresh');
    expect(exploreHelp.stdout).toContain('repos');

    const installHelp = await runCli(['install', '--help']);
    expect(installHelp.stdout).toContain('<catalog-or-repo>');
    expect(installHelp.stdout).toContain('<skill-name>');
    expect(installHelp.stdout).toContain('--dest');
    expect(installHelp.stdout).toContain('--to');
    expect(installHelp.stdout).toContain('--overwrite');

    // Default `explore repos` renders table with preset official repos
    const reposTable = await runCli(['explore', 'repos']);
    expect(reposTable.stdout).toContain('github-copilot');
    expect(reposTable.stdout).toContain('anthropic');
    expect(reposTable.stdout).toContain('openai-plugins');
    expect(reposTable.stdout).toContain('openai-skills');
    expect(reposTable.stdout).toContain('google-stitch');

    // Both `explore repos --json` and `explore repos ls --json` work cleanly
    const reposJsonDefault = await runCli(['explore', 'repos', '--json']);
    const presetCatalogs = JSON.parse(reposJsonDefault.stdout) as Array<{
      id: string;
      isCustom?: boolean;
      owner: string;
      repo: string;
      branch: string;
      pathPrefix?: string;
    }>;
    expect(presetCatalogs.map((c) => c.id)).toEqual(
      expect.arrayContaining([
        'github-copilot',
        'anthropic',
        'openai-plugins',
        'openai-skills',
        'google-stitch',
      ])
    );

    const reposJsonExplicit = await runCli(['explore', 'repos', 'ls', '--json']);
    expect(JSON.parse(reposJsonExplicit.stdout)).toHaveLength(presetCatalogs.length);

    // Add a custom GitHub repo with URL + subpath + custom display name
    const addRes = await runCli([
      'explore',
      'repos',
      'add',
      'https://github.com/acme-org/team-skills/tree/dev/custom-skills',
      '--name',
      'Acme Team Skills',
      '--json',
    ]);
    const added = JSON.parse(addRes.stdout) as {
      id: string;
      name: string;
      owner: string;
      repo: string;
      branch: string;
      pathPrefix?: string;
      isCustom?: boolean;
    };
    expect(added.isCustom).toBe(true);
    expect(added.name).toBe('Acme Team Skills');
    expect(added.owner).toBe('acme-org');
    expect(added.repo).toBe('team-skills');
    expect(added.branch).toBe('dev');
    expect(added.pathPrefix).toBe('custom-skills');

    // Duplicate add should fail cleanly
    await expect(
      runCli([
        'explore',
        'repos',
        'add',
        'https://github.com/acme-org/team-skills/tree/dev/custom-skills',
      ])
    ).rejects.toThrow();

    // Verify custom repo appears in list
    const afterAdd = await runCli(['explore', 'repos', 'ls', '--json']);
    const catalogsAfterAdd = JSON.parse(afterAdd.stdout) as Array<{ id: string }>;
    expect(catalogsAfterAdd.some((c) => c.id === added.id)).toBe(true);

    // Removing built-in preset should fail
    await expect(runCli(['explore', 'repos', 'remove', 'anthropic'])).rejects.toThrow();

    // Remove custom repo cleanly
    const remRes = await runCli(['explore', 'repos', 'remove', added.id, '--json']);
    const remParsed = JSON.parse(remRes.stdout) as {
      removedId: string;
      catalogs: Array<{ id: string }>;
    };
    expect(remParsed.removedId).toBe(added.id);
    expect(remParsed.catalogs.some((c) => c.id === added.id)).toBe(false);
  });

  it('filters cached remote skills offline via explore --catalog --query', async () => {
    const cacheDir = path.join(tempHome, '.skill-manager', 'cache', 'explore');
    await fs.mkdir(cacheDir, { recursive: true });
    await fs.writeFile(
      path.join(cacheDir, 'anthropic.json'),
      JSON.stringify(
        {
          version: 1,
          catalogId: 'anthropic',
          owner: 'anthropics',
          repo: 'skills',
          branch: 'main',
          pathPrefix: 'skills',
          fetchedAt: new Date().toISOString(),
          skills: [
            {
              folderName: 'pdf',
              skillPath: 'skills/pdf',
              name: 'pdf',
              description: 'Comprehensive PDF extraction and generation toolkit',
              fileCount: 3,
              totalSizeBytes: 4096,
              githubUrl: 'https://github.com/anthropics/skills/tree/main/skills/pdf',
              files: [{ name: 'SKILL.md', relPath: 'SKILL.md', size: 1024 }],
            },
            {
              folderName: 'xlsx',
              skillPath: 'skills/xlsx',
              name: 'xlsx',
              description: 'Spreadsheet analysis and editing',
              fileCount: 2,
              totalSizeBytes: 2048,
              githubUrl: 'https://github.com/anthropics/skills/tree/main/skills/xlsx',
              files: [{ name: 'SKILL.md', relPath: 'SKILL.md', size: 1024 }],
            },
          ],
        },
        null,
        2
      ),
      'utf-8'
    );

    const res = await runCli(['explore', '--catalog', 'anthropic', '--query', 'pdf', '--json']);
    const parsed = JSON.parse(res.stdout) as {
      totalSkills: number;
      results: Array<{ skills: Array<{ folderName: string }> }>;
    };
    expect(parsed.totalSkills).toBe(1);
    expect(parsed.results[0].skills[0].folderName).toBe('pdf');
  });

  it('runs ls -> show -> sync -> disable -> enable -> dedupe -> delete lifecycle', async () => {
    // 1. Seed a skill in hub and sync via symlink to claude-code
    const hubSkillDir = path.join(tempHome, '.agents/skills/demo-cli-skill');
    await fs.mkdir(hubSkillDir, { recursive: true });
    await fs.writeFile(
      path.join(hubSkillDir, 'SKILL.md'),
      `---\nname: demo-cli-skill\ndescription: End-to-end CLI skill test\n---\n\n# Demo\n`,
      'utf-8'
    );
    await runCli(['sync', 'demo-cli-skill', '--to', 'claude-code']);

    // 2. List as JSON
    const lsRes = await runCli(['ls', '--json']);
    const groups = JSON.parse(lsRes.stdout);
    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe('demo-cli-skill');
    expect(groups[0].status).toBe('healthy');

    // 3. Show detail
    const showRes = await runCli(['show', 'demo-cli-skill', '--json']);
    const detail = JSON.parse(showRes.stdout);
    expect(detail.relatedInstallations).toHaveLength(2);

    // 4. Sync as independent copy to cursor (creates identical duplicate)
    await runCli(['sync', 'demo-cli-skill', '--to', 'cursor', '--mode', 'copy']);
    const docDup = await runCli(['doctor', '--json']);
    const docParsed = JSON.parse(docDup.stdout);
    expect(docParsed.duplicates).toHaveLength(1);

    // 5. Dedupe back to hub
    await runCli(['dedupe', 'demo-cli-skill']);
    const docAfter = await runCli(['doctor', '--json']);
    expect(JSON.parse(docAfter.stdout).duplicates).toHaveLength(0);

    // 6. Disable & re-enable in claude-code
    await runCli(['disable', 'demo-cli-skill', '--agent', 'claude-code']);
    const lsDisabled = await runCli(['ls', '--agent', 'claude-code', '--disabled', '--json']);
    expect(JSON.parse(lsDisabled.stdout)).toHaveLength(1);

    await runCli(['enable', 'demo-cli-skill', '--agent', 'claude-code']);
    const lsAfterEnable = await runCli(['ls', '--agent', 'claude-code', '--disabled', '--json']);
    expect(JSON.parse(lsAfterEnable.stdout)).toHaveLength(0);

    // 7. Delete requires --yes; succeeds with --yes
    await expect(
      runCli(['delete', 'demo-cli-skill', '--agent', 'claude-code'])
    ).rejects.toThrow();

    const delRes = await runCli([
      'delete',
      'demo-cli-skill',
      '--agent',
      'claude-code',
      '--yes',
      '--json',
    ]);
    expect(JSON.parse(delRes.stdout).mode).toBe('unlinked');
  });

  it('manages custom sources and enforces doctor --strict exit code on errors', async () => {
    // Create a broken skill (empty dir) in codex
    await fs.mkdir(path.join(tempHome, '.codex/skills/empty-broken'), { recursive: true });
    await expect(runCli(['doctor', '--strict'])).rejects.toThrow();

    // Add & remove custom source
    const customDir = path.join(tempHome, 'workspace-skills');
    await fs.mkdir(customDir, { recursive: true });
    await runCli(['sources', 'add', 'My Project', customDir]);

    const listRes = await runCli(['sources', 'ls', '--json']);
    const sources = JSON.parse(listRes.stdout) as Array<{ id: string; isCustom?: boolean }>;
    const added = sources.find((s) => s.isCustom);
    expect(added).toBeTruthy();

    await runCli(['sources', 'remove', added!.id]);
  });

  it('filters unused skills via ls --unused and shows usage info', async () => {
    const nowMs = Date.now();
    const msDaysAgo = (d: number) => nowMs - d * 86_400_000;
    const seed = async (dir: string, name: string, ageDays?: number) => {
      await fs.mkdir(dir, { recursive: true });
      const md = path.join(dir, 'SKILL.md');
      await fs.writeFile(
        md,
        `---\nname: ${name}\ndescription: Test ${name}\n---\n\n# ${name}\n`,
        'utf-8'
      );
      if (ageDays !== undefined) {
        const dt = new Date(msDaysAgo(ageDays));
        await fs.utimes(md, dt, dt);
        await fs.utimes(dir, dt, dt);
      }
    };

    const hub = path.join(tempHome, '.agents/skills');
    await seed(path.join(hub, 'stale-user'), 'stale-user', 45);
    await seed(path.join(hub, 'fresh-unused'), 'fresh-unused', 0);
    await seed(
      path.join(tempHome, '.gemini/config/plugins/p1/skills/stale-plugin'),
      'stale-plugin',
      60
    );
    await seed(
      path.join(tempHome, '.gemini/antigravity/builtin/skills/stale-builtin'),
      'stale-builtin',
      120
    );

    // Default 30d excludes built-in and plugin skills
    const unused30 = await runCli(['ls', '--unused', '30d', '--json']);
    const list30 = JSON.parse(unused30.stdout) as Array<{ key: string }>;
    expect(list30.map((g) => g.key)).toEqual(['stale-user']);

    // `never` includes fresh-unused and stale-user, still excludes built-in and plugin
    const unusedNever = await runCli(['ls', '--unused', 'never', '--json']);
    const listNever = JSON.parse(unusedNever.stdout) as Array<{ key: string }>;
    expect(listNever.map((g) => g.key)).toEqual(['stale-user', 'fresh-unused']);

    // `--include-plugins` includes stale-plugin, STILL excludes stale-builtin
    const withPlugins = await runCli(['ls', '--unused', '30d', '--include-plugins', '--json']);
    const listWithPlugins = JSON.parse(withPlugins.stdout) as Array<{ key: string }>;
    expect(listWithPlugins.map((g) => g.key)).toEqual(['stale-plugin', 'stale-user']);

    // Invalid duration fails cleanly
    await expect(runCli(['ls', '--unused', 'bogus'])).rejects.toThrow();

    // `show` outputs Usage: metadata line
    const showOut = await runCli(['show', 'stale-user']);
    expect(showOut.stdout).toContain('Usage:');
  });
});
