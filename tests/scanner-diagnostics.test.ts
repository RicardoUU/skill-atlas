import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getSkillDetail, readSkillFile, scanAllSkills } from '../server/services/scanner.js';

let tempHome = '';

async function writeSkill(dir: string, name: string, desc: string, body = '# Hello\n') {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(
    path.join(dir, 'SKILL.md'),
    `---\nname: ${name}\ndescription: ${desc}\n---\n\n${body}`,
    'utf-8'
  );
}

describe('scanner & diagnostics', () => {
  beforeEach(async () => {
    tempHome = await fs.mkdtemp(path.join(os.tmpdir(), 'skill-mgr-scan-'));
    process.env.SKILL_MANAGER_TEST_HOME = tempHome;
    process.env.SKILL_MANAGER_HOME = path.join(tempHome, '.skill-manager');
  });

  afterEach(async () => {
    delete process.env.SKILL_MANAGER_TEST_HOME;
    delete process.env.SKILL_MANAGER_HOME;
    await fs.rm(tempHome, { recursive: true, force: true });
  });

  it('detects healthy symlinks, identical duplicates, diverged conflicts, broken links, empty dirs, and nested plugins', async () => {
    const hub = path.join(tempHome, '.agents/skills');
    const claude = path.join(tempHome, '.claude/skills');
    const codex = path.join(tempHome, '.codex/skills');
    const cursor = path.join(tempHome, '.cursor/skills');
    const agyPlugins = path.join(tempHome, '.gemini/config/plugins');

    await fs.mkdir(hub, { recursive: true });
    await fs.mkdir(claude, { recursive: true });
    await fs.mkdir(codex, { recursive: true });
    await fs.mkdir(cursor, { recursive: true });

    // 1. Healthy symlinked skill
    await writeSkill(path.join(hub, 'shared-ok'), 'shared-ok', 'Shared skill');
    await fs.mkdir(path.join(hub, 'shared-ok', 'scripts'), { recursive: true });
    await fs.writeFile(path.join(hub, 'shared-ok', 'scripts', 'run.sh'), 'echo hi\n');
    await fs.symlink('../../.agents/skills/shared-ok', path.join(claude, 'shared-ok'));

    // 2. Identical physical duplicate
    await writeSkill(path.join(codex, 'dup-skill'), 'dup-skill', 'Same content');
    await writeSkill(path.join(cursor, 'dup-skill'), 'dup-skill', 'Same content');

    // 3. Diverged conflict
    await writeSkill(path.join(hub, 'drift-skill'), 'drift-skill', 'Version A', '# V1\n');
    await writeSkill(path.join(codex, 'drift-skill'), 'drift-skill', 'Version B', '# V2\n');

    // 4. Broken symlink
    await fs.symlink('../../.agents/skills/does-not-exist', path.join(claude, 'broken-one'));

    // 5. Empty dir (missing SKILL.md)
    await fs.mkdir(path.join(codex, 'empty-dir'), { recursive: true });

    // 6. Nested Antigravity plugin skill
    await writeSkill(
      path.join(agyPlugins, 'gmail', 'skills', 'gmail'),
      'gmail',
      'Gmail plugin skill'
    );

    // 7. Read-only built-in skill with folder/name mismatch (should NOT emit lint warning)
    const agyBuiltin = path.join(tempHome, '.gemini/antigravity/builtin/skills');
    await writeSkill(
      path.join(agyBuiltin, 'antigravity_guide'),
      'antigravity-guide',
      'Built-in guide skill'
    );

    const scan = await scanAllSkills();

    const sharedGroup = scan.groups.find((g) => g.key === 'shared-ok');
    expect(sharedGroup?.status).toBe('healthy');
    expect(sharedGroup?.installations).toHaveLength(2);
    expect(sharedGroup?.uniqueRealPaths).toHaveLength(1);

    const dupGroup = scan.groups.find((g) => g.key === 'dup-skill');
    expect(dupGroup?.status).toBe('duplicate');
    expect(dupGroup?.uniqueRealPaths).toHaveLength(2);
    expect(dupGroup?.uniqueContentHashes).toHaveLength(1);

    const driftGroup = scan.groups.find((g) => g.key === 'drift-skill');
    expect(driftGroup?.status).toBe('conflict');
    expect(driftGroup?.uniqueContentHashes).toHaveLength(2);

    const brokenInst = scan.installations.find((i) => i.folderName === 'broken-one');
    expect(brokenInst?.brokenSymlink).toBe(true);
    expect(brokenInst?.issues[0]?.code).toBe('broken_symlink');

    const emptyInst = scan.installations.find((i) => i.folderName === 'empty-dir');
    expect(emptyInst?.hasSkillMd).toBe(false);
    expect(emptyInst?.issues[0]?.code).toBe('missing_skill_md');

    const pluginInst = scan.installations.find((i) => i.folderName === 'gmail');
    expect(pluginInst?.readonly).toBe(true);
    expect(pluginInst?.pluginName).toBe('gmail');

    const builtinInst = scan.installations.find((i) => i.folderName === 'antigravity_guide');
    expect(builtinInst?.readonly).toBe(true);
    expect(builtinInst?.issues).toHaveLength(0);

    // Detail + file tree + reverse symlink refs
    const hubShared = scan.installations.find(
      (i) => i.folderName === 'shared-ok' && i.sourceId === 'universal-agents'
    )!;
    const detail = await getSkillDetail(hubShared.id);
    expect(detail.reverseSymlinkRefs).toHaveLength(1);
    expect(detail.reverseSymlinkRefs[0].sourceId).toBe('claude-code');
    expect(detail.files.some((f) => f.name === 'scripts')).toBe(true);

    const scriptFile = await readSkillFile(hubShared.id, 'scripts/run.sh');
    expect(scriptFile.content).toContain('echo hi');
  });
});
