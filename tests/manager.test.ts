import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  dedupeSkillToHub,
  deleteSkill,
  syncSkill,
  toggleSkill,
  updateSkillContent,
} from '../server/services/manager.js';
import { scanAllSkills } from '../server/services/scanner.js';

let tempHome = '';

async function writeSkill(dir: string, name: string, desc: string, body = '# Body\n') {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(
    path.join(dir, 'SKILL.md'),
    `---\nname: ${name}\ndescription: ${desc}\n---\n\n${body}`,
    'utf-8'
  );
}

describe('safe skill manager operations', () => {
  beforeEach(async () => {
    tempHome = await fs.mkdtemp(path.join(os.tmpdir(), 'skill-mgr-ops-'));
    process.env.SKILL_MANAGER_TEST_HOME = tempHome;
    process.env.SKILL_MANAGER_HOME = path.join(tempHome, '.skill-manager');
  });

  afterEach(async () => {
    delete process.env.SKILL_MANAGER_TEST_HOME;
    delete process.env.SKILL_MANAGER_HOME;
    await fs.rm(tempHome, { recursive: true, force: true });
  });

  it('updates SKILL.md content across a hub skill shared via symlinks', async () => {
    const hub = path.join(tempHome, '.agents/skills');
    const claude = path.join(tempHome, '.claude/skills');
    const cursor = path.join(tempHome, '.cursor/skills');
    await writeSkill(path.join(hub, 'my-helper'), 'my-helper', 'Helpful workflow skill');
    await fs.mkdir(claude, { recursive: true });
    await fs.mkdir(cursor, { recursive: true });
    await fs.symlink('../../.agents/skills/my-helper', path.join(claude, 'my-helper'));
    await fs.symlink('../../.agents/skills/my-helper', path.join(cursor, 'my-helper'));

    const scan1 = await scanAllSkills();
    const group = scan1.groups.find((g) => g.key === 'my-helper');
    expect(group?.status).toBe('healthy');
    expect(group?.installations).toHaveLength(3);

    const hubInst = group!.installations.find((i) => i.sourceId === 'universal-agents')!;
    await updateSkillContent(
      hubInst.id,
      `---\nname: my-helper\ndescription: Updated description\n---\n\n# Updated\n`
    );

    const scan2 = await scanAllSkills();
    const updatedGroup = scan2.groups.find((g) => g.key === 'my-helper');
    expect(updatedGroup?.description).toBe('Updated description');
  });

  it('disables and re-enables both a physical directory and a symlink losslessly', async () => {
    const hub = path.join(tempHome, '.agents/skills');
    const claude = path.join(tempHome, '.claude/skills');
    const cursor = path.join(tempHome, '.cursor/skills');
    await writeSkill(path.join(hub, 'alpha'), 'alpha', 'Alpha skill');
    await fs.mkdir(claude, { recursive: true });
    await fs.symlink('../../.agents/skills/alpha', path.join(claude, 'alpha'));
    await writeSkill(path.join(cursor, 'beta'), 'beta', 'Beta local skill');

    const scan1 = await scanAllSkills();
    const claudeAlpha = scan1.installations.find(
      (i) => i.sourceId === 'claude-code' && i.folderName === 'alpha'
    )!;
    const cursorBeta = scan1.installations.find(
      (i) => i.sourceId === 'cursor' && i.folderName === 'beta'
    )!;

    // Disable both
    await toggleSkill(claudeAlpha.id, false);
    await toggleSkill(cursorBeta.id, false);

    // Original paths should no longer exist in agent folders
    await expect(fs.lstat(path.join(claude, 'alpha'))).rejects.toThrow();
    await expect(fs.lstat(path.join(cursor, 'beta'))).rejects.toThrow();

    // Scanner should still show them as disabled
    const scan2 = await scanAllSkills();
    const disabledAlpha = scan2.installations.find(
      (i) => i.sourceId === 'claude-code' && i.folderName === 'alpha' && i.disabled
    )!;
    const disabledBeta = scan2.installations.find(
      (i) => i.sourceId === 'cursor' && i.folderName === 'beta' && i.disabled
    )!;
    expect(disabledAlpha.isSymlink).toBe(true);
    expect(disabledBeta.isSymlink).toBe(false);

    // Re-enable both and confirm symlink target is restored identically
    await toggleSkill(disabledAlpha.id, true);
    await toggleSkill(disabledBeta.id, true);

    const restoredLink = await fs.readlink(path.join(claude, 'alpha'));
    expect(restoredLink).toBe('../../.agents/skills/alpha');
    const betaStat = await fs.stat(path.join(cursor, 'beta', 'SKILL.md'));
    expect(betaStat.isFile()).toBe(true);
  });

  it('syncs a skill via symlink/copy and dedupes duplicate copies into ~/.agents/skills', async () => {
    const codex = path.join(tempHome, '.codex/skills');
    const cursor = path.join(tempHome, '.cursor/skills');
    await writeSkill(path.join(codex, 'wechat'), 'wechat', 'WeChat Miniapp', '# V1\n');
    await writeSkill(path.join(cursor, 'wechat'), 'wechat', 'WeChat Miniapp', '# V1\n');

    const scan1 = await scanAllSkills();
    expect(scan1.groups.find((g) => g.key === 'wechat')?.status).toBe('duplicate');

    const codexInst = scan1.installations.find((i) => i.sourceId === 'codex-user')!;
    const cursorInst = scan1.installations.find((i) => i.sourceId === 'cursor')!;

    // Dedupe to hub
    const deduped = await dedupeSkillToHub({
      canonicalInstallId: codexInst.id,
      targetInstallIds: [cursorInst.id],
    });
    expect(deduped.replacedCount).toBe(2);
    expect(deduped.trashedBackups.length).toBe(2);

    const scan2 = await scanAllSkills();
    const groupAfter = scan2.groups.find((g) => g.key === 'wechat')!;
    expect(groupAfter.status).toBe('healthy');
    expect(groupAfter.hasHubCopy).toBe(true);
    expect(groupAfter.uniqueRealPaths).toHaveLength(1);

    // Sync to claude via copy
    const hubInst = groupAfter.installations.find((i) => i.sourceId === 'universal-agents')!;
    const syncRes = await syncSkill({
      installId: hubInst.id,
      targetSourceIds: ['claude-code'],
      mode: 'copy',
    });
    expect(syncRes.applied[0]?.action).toBe('created');
  });

  it('safely deletes symlinks without harming targets, trashes physical dirs, and blocks readonly sources', async () => {
    const hub = path.join(tempHome, '.agents/skills');
    const claude = path.join(tempHome, '.claude/skills');
    const builtin = path.join(tempHome, '.gemini/antigravity/builtin/skills');

    await writeSkill(path.join(hub, 'safe-del'), 'safe-del', 'Safe delete test');
    await fs.mkdir(claude, { recursive: true });
    await fs.symlink('../../.agents/skills/safe-del', path.join(claude, 'safe-del'));
    await writeSkill(path.join(builtin, 'core-builtin'), 'core-builtin', 'Readonly builtin');

    const scan1 = await scanAllSkills();
    const linkInst = scan1.installations.find((i) => i.sourceId === 'claude-code')!;
    const hubInst = scan1.installations.find((i) => i.sourceId === 'universal-agents')!;
    const builtinInst = scan1.installations.find((i) => i.sourceId === 'antigravity-builtin')!;

    // Deleting readonly builtin must be rejected
    await expect(deleteSkill(builtinInst.id)).rejects.toThrow(/read-only/i);

    // Deleting symlink leaves hub untouched
    const unlinkRes = await deleteSkill(linkInst.id);
    expect(unlinkRes.mode).toBe('unlinked');
    await expect(fs.stat(path.join(hub, 'safe-del', 'SKILL.md'))).resolves.toBeTruthy();

    // Deleting physical dir moves it into trash
    const trashRes = await deleteSkill(hubInst.id);
    expect(trashRes.mode).toBe('trashed');
    expect(trashRes.trashPath).toBeTruthy();
    await expect(fs.stat(path.join(trashRes.trashPath!, 'SKILL.md'))).resolves.toBeTruthy();
  });
});
