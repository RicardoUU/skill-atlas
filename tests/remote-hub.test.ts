import fs from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RemoteCatalog } from '../shared/types.js';
import {
  PRESET_REMOTE_CATALOGS,
  buildAdHocCatalog,
  parseGitHubRepoInput,
} from '../server/config/remoteCatalogs.js';
import {
  addCustomRemoteCatalog,
  getAllRemoteCatalogs,
  removeCustomRemoteCatalog,
} from '../server/config/store.js';
import { createApp } from '../server/index.js';
import {
  clearGitHubTokenCache,
  fetchCatalogSkills,
  getExploreCacheDir,
  getRemoteSkillDetail,
  listRemoteSkills,
  readRemoteSkillFile,
} from '../server/services/remoteHub.js';
import {
  MAX_INSTALL_BYTES,
  MAX_INSTALL_FILES,
  installRemoteSkill,
  validateInstallFileList,
} from '../server/services/remoteInstaller.js';

let tempHome = '';

interface MockRouteMap {
  [url: string]: { status?: number; body: unknown; headers?: Record<string, string> };
}

function createMockFetch(routes: MockRouteMap) {
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];

  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const headerRecord: Record<string, string> = {};
    if (init?.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)) {
      for (const [k, v] of Object.entries(init.headers)) {
        if (typeof v === 'string') headerRecord[k] = v;
      }
    }
    calls.push({ url, headers: headerRecord });

    const matched = routes[url];
    if (!matched) {
      return new Response(JSON.stringify({ message: `Not Found: ${url}` }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      });
    }

    const status = matched.status ?? 200;
    const body =
      typeof matched.body === 'string' || matched.body instanceof Uint8Array
        ? matched.body
        : JSON.stringify(matched.body);
    const defaultType =
      typeof matched.body === 'string' ? 'text/plain; charset=utf-8' : 'application/json';
    return new Response(body as BodyInit, {
      status,
      headers: {
        'content-type': defaultType,
        ...(matched.headers ?? {}),
      },
    });
  }) as typeof fetch;

  return { fetchImpl, calls };
}

async function writeLocalSkill(dir: string, name: string, desc: string) {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(
    path.join(dir, 'SKILL.md'),
    `---\nname: ${name}\ndescription: ${desc}\n---\n\n# ${name}\n`,
    'utf-8'
  );
}

describe('Official Skill Hub backend', () => {
  beforeEach(async () => {
    tempHome = await fs.mkdtemp(path.join(os.tmpdir(), 'skill-mgr-hub-'));
    process.env.SKILL_MANAGER_TEST_HOME = tempHome;
    process.env.SKILL_MANAGER_HOME = path.join(tempHome, '.skill-manager');
    delete process.env.GITHUB_TOKEN;
    delete process.env.GH_TOKEN;
    clearGitHubTokenCache();
  });

  afterEach(async () => {
    delete process.env.SKILL_MANAGER_TEST_HOME;
    delete process.env.SKILL_MANAGER_HOME;
    delete process.env.GITHUB_TOKEN;
    delete process.env.GH_TOKEN;
    clearGitHubTokenCache();
    await fs.rm(tempHome, { recursive: true, force: true });
  });

  describe('parseGitHubRepoInput', () => {
    it('parses shorthand owner/repo and .git suffix', () => {
      expect(parseGitHubRepoInput('anthropics/skills')).toEqual({
        owner: 'anthropics',
        repo: 'skills',
        repoUrl: 'https://github.com/anthropics/skills',
      });
      expect(parseGitHubRepoInput('google-labs-code/stitch-skills.git')).toEqual({
        owner: 'google-labs-code',
        repo: 'stitch-skills',
        repoUrl: 'https://github.com/google-labs-code/stitch-skills',
      });
    });

    it('parses full GitHub URLs and /tree/<branch>/<prefix> subpaths', () => {
      expect(parseGitHubRepoInput('https://github.com/openai/plugins/')).toEqual({
        owner: 'openai',
        repo: 'plugins',
        branch: undefined,
        pathPrefix: undefined,
        repoUrl: 'https://github.com/openai/plugins',
      });

      expect(
        parseGitHubRepoInput('https://github.com/acme/agent-skills/tree/develop/packages/skills')
      ).toEqual({
        owner: 'acme',
        repo: 'agent-skills',
        branch: 'develop',
        pathPrefix: 'packages/skills',
        repoUrl: 'https://github.com/acme/agent-skills',
      });

      expect(parseGitHubRepoInput('github.com/foo/bar/tree/main')).toEqual({
        owner: 'foo',
        repo: 'bar',
        branch: 'main',
        pathPrefix: undefined,
        repoUrl: 'https://github.com/foo/bar',
      });
    });

    it('rejects non-GitHub hosts, invalid specs, and path traversal', () => {
      expect(() => parseGitHubRepoInput('')).toThrow(/required/i);
      expect(() => parseGitHubRepoInput('https://gitlab.com/a/b')).toThrow(/only github\.com/i);
      expect(() => parseGitHubRepoInput('just-one-segment')).toThrow(/invalid/i);
      expect(() =>
        parseGitHubRepoInput('https://github.com/acme/repo/tree/main/skills/../../etc')
      ).toThrow(/traversal|invalid/i);
    });
  });

  describe('custom remote catalog persistence', () => {
    it('returns 5 official presets and supports adding/removing custom repos', async () => {
      const initial = await getAllRemoteCatalogs();
      expect(initial.map((c) => c.id)).toEqual([
        'github-copilot',
        'anthropic',
        'openai-plugins',
        'openai-skills',
        'google-stitch',
      ]);

      const added = await addCustomRemoteCatalog({
        repo: 'https://github.com/acme/my-skills/tree/main/skills',
        name: 'Acme Skills',
      });
      expect(added.isCustom).toBe(true);
      expect(added.vendor).toBe('custom');
      expect(added.owner).toBe('acme');
      expect(added.repo).toBe('my-skills');
      expect(added.pathPrefix).toBe('skills');

      // Duplicate custom repo is rejected
      await expect(
        addCustomRemoteCatalog({ repo: 'https://github.com/acme/my-skills/tree/main/skills' })
      ).rejects.toThrow(/already configured/i);

      // Duplicate of preset repo is rejected
      await expect(
        addCustomRemoteCatalog({ repo: 'https://github.com/anthropics/skills/tree/main/skills' })
      ).rejects.toThrow(/already configured/i);

      // Built-in preset cannot be removed
      await expect(removeCustomRemoteCatalog('anthropic')).rejects.toThrow(/cannot remove/i);

      // Custom catalog can be removed
      const afterRemove = await removeCustomRemoteCatalog(added.id);
      expect(afterRemove).toHaveLength(PRESET_REMOTE_CATALOGS.length);
    });
  });

  describe('tree scanning, disk cache, and local installed cross-check', () => {
    it('scans all 3 real repo tree shapes, caches to disk, and cross-checks local installs', async () => {
      const shape1Catalog: RemoteCatalog = {
        ...PRESET_REMOTE_CATALOGS.find((c) => c.id === 'github-copilot')!,
      };
      const shape2Catalog: RemoteCatalog = {
        ...PRESET_REMOTE_CATALOGS.find((c) => c.id === 'openai-skills')!,
      };
      const shape3Catalog: RemoteCatalog = {
        ...PRESET_REMOTE_CATALOGS.find((c) => c.id === 'google-stitch')!,
      };

      // Pre-install "git-commit" locally in Shared Hub + symlink into Claude Code & Cursor
      const hubDir = path.join(tempHome, '.agents/skills');
      const claudeDir = path.join(tempHome, '.claude/skills');
      const cursorDir = path.join(tempHome, '.cursor/skills');
      await writeLocalSkill(path.join(hubDir, 'git-commit'), 'git-commit', 'Local git commit');
      await fs.mkdir(claudeDir, { recursive: true });
      await fs.mkdir(cursorDir, { recursive: true });
      await fs.symlink('../../.agents/skills/git-commit', path.join(claudeDir, 'git-commit'));
      await fs.symlink('../../.agents/skills/git-commit', path.join(cursorDir, 'git-commit'));

      const { fetchImpl, calls } = createMockFetch({
        // Shape 1: skills/<name>/SKILL.md (also includes .github/skills/* which should be filtered out)
        'https://api.github.com/repos/github/awesome-copilot/git/trees/main?recursive=1': {
          body: {
            tree: [
              { path: '.github/skills/internal-ci/SKILL.md', type: 'blob', size: 100 },
              { path: 'skills/git-commit/SKILL.md', type: 'blob', size: 120 },
              { path: 'skills/git-commit/scripts/check.sh', type: 'blob', size: 80 },
              { path: 'skills/pr-review/SKILL.md', type: 'blob', size: 150 },
            ],
          },
        },
        'https://raw.githubusercontent.com/github/awesome-copilot/main/skills/git-commit/SKILL.md': {
          body: '---\nname: git-commit\ndescription: Craft clean conventional commits.\n---\n\n# Git Commit\n',
        },
        'https://raw.githubusercontent.com/github/awesome-copilot/main/skills/pr-review/SKILL.md': {
          body: '---\nname: pr-review\ndescription: Structured pull request reviewer.\n---\n\n# PR Review\n',
        },

        // Shape 2: skills/.curated/<name>/SKILL.md
        'https://api.github.com/repos/openai/skills/git/trees/main?recursive=1': {
          body: {
            tree: [
              { path: 'skills/.curated/cloudflare-deploy/SKILL.md', type: 'blob', size: 200 },
              { path: 'skills/.curated/cloudflare-deploy/references/wrangler.md', type: 'blob', size: 500 },
            ],
          },
        },
        'https://raw.githubusercontent.com/openai/skills/main/skills/.curated/cloudflare-deploy/SKILL.md': {
          body: '---\nname: cloudflare-deploy\ndescription: Deploy Workers and Pages.\n---\n\n# Cloudflare\n',
        },

        // Shape 3: plugins/<plugin>/skills/<name>/SKILL.md
        'https://api.github.com/repos/google-labs-code/stitch-skills/git/trees/main?recursive=1': {
          body: {
            tree: [
              { path: 'plugins/stitch-design/skills/extract-design-md/SKILL.md', type: 'blob', size: 180 },
              { path: 'plugins/stitch-build/skills/react-components/SKILL.md', type: 'blob', size: 220 },
            ],
          },
        },
        'https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/plugins/stitch-design/skills/extract-design-md/SKILL.md':
          {
            body: '---\nname: extract-design-md\ndescription: Extract DESIGN.md from Stitch screens.\n---\n',
          },
        'https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/plugins/stitch-build/skills/react-components/SKILL.md':
          {
            body: '---\nname: react-components\ndescription: Generate React components.\n---\n',
          },
      });

      // 1. Shape 1 + local cross-check
      const res1 = await fetchCatalogSkills(shape1Catalog, { fetchImpl, skipGitHubToken: true });
      expect(res1.error).toBeUndefined();
      expect(res1.fromCache).toBe(false);
      expect(res1.skills).toHaveLength(2);

      const gitCommit = res1.skills.find((s) => s.folderName === 'git-commit')!;
      expect(gitCommit.name).toBe('git-commit');
      expect(gitCommit.description).toBe('Craft clean conventional commits.');
      expect(gitCommit.fileCount).toBe(2);
      expect(gitCommit.totalSizeBytes).toBe(200);
      expect(gitCommit.category).toBeUndefined();
      expect(gitCommit.installedLocally).toBe(true);
      expect(gitCommit.installedAgents).toEqual(['Claude Code', 'Cursor', 'Shared Hub']);

      const prReview = res1.skills.find((s) => s.folderName === 'pr-review')!;
      expect(prReview.installedLocally).toBe(false);
      expect(prReview.installedAgents).toEqual([]);

      // 2. Verify cache file was written and second call hits disk cache with 0 fetches
      const cacheFile = path.join(getExploreCacheDir(), 'github-copilot.json');
      await expect(fs.stat(cacheFile)).resolves.toBeTruthy();
      const callsBeforeCacheHit = calls.length;

      const res1Cached = await fetchCatalogSkills(shape1Catalog, {
        fetchImpl,
        skipGitHubToken: true,
      });
      expect(res1Cached.fromCache).toBe(true);
      expect(calls.length).toBe(callsBeforeCacheHit);
      expect(res1Cached.skills).toHaveLength(2);

      // Force refresh bypasses cache
      const res1Refreshed = await fetchCatalogSkills(shape1Catalog, {
        fetchImpl,
        refresh: true,
        skipGitHubToken: true,
      });
      expect(res1Refreshed.fromCache).toBe(false);
      expect(calls.length).toBeGreaterThan(callsBeforeCacheHit);

      // 3. Shape 2 (.curated category)
      const res2 = await fetchCatalogSkills(shape2Catalog, { fetchImpl, skipGitHubToken: true });
      expect(res2.skills).toHaveLength(1);
      expect(res2.skills[0].category).toBe('.curated');
      expect(res2.skills[0].folderName).toBe('cloudflare-deploy');
      expect(res2.skills[0].fileCount).toBe(2);

      // 4. Shape 3 (plugins/<plugin>/skills/<name>)
      const res3 = await fetchCatalogSkills(shape3Catalog, { fetchImpl, skipGitHubToken: true });
      expect(res3.skills).toHaveLength(2);
      const designSkill = res3.skills.find((s) => s.folderName === 'extract-design-md')!;
      const buildSkill = res3.skills.find((s) => s.folderName === 'react-components')!;
      expect(designSkill.category).toBe('stitch-design');
      expect(buildSkill.category).toBe('stitch-build');
    });

    it('falls back to repo default_branch when main returns 404 and sends GITHUB_TOKEN header', async () => {
      process.env.GITHUB_TOKEN = 'ghp_test_token_123';
      const custom = buildAdHocCatalog('acme/legacy-repo', { pathPrefix: 'skills' });

      const { fetchImpl, calls } = createMockFetch({
        'https://api.github.com/repos/acme/legacy-repo/git/trees/main?recursive=1': {
          status: 404,
          body: { message: 'Not Found' },
        },
        'https://api.github.com/repos/acme/legacy-repo': {
          body: { default_branch: 'master' },
        },
        'https://api.github.com/repos/acme/legacy-repo/git/trees/master?recursive=1': {
          body: {
            tree: [{ path: 'skills/hello/SKILL.md', type: 'blob', size: 60 }],
          },
        },
        'https://raw.githubusercontent.com/acme/legacy-repo/master/skills/hello/SKILL.md': {
          body: '---\nname: hello\ndescription: Master branch skill.\n---\n',
        },
      });

      const res = await fetchCatalogSkills(custom, { fetchImpl });
      expect(res.error).toBeUndefined();
      expect(res.catalog.branch).toBe('master');
      expect(res.skills).toHaveLength(1);
      expect(res.skills[0].branch).toBe('master');

      const apiCall = calls.find((c) => c.url.startsWith('https://api.github.com/'));
      expect(apiCall?.headers.Authorization).toBe('Bearer ghp_test_token_123');
    });

    it('isolates per-catalog errors in listRemoteSkills without failing other catalogs', async () => {
      const { fetchImpl } = createMockFetch({
        'https://api.github.com/repos/anthropics/skills/git/trees/main?recursive=1': {
          body: {
            tree: [{ path: 'skills/docx/SKILL.md', type: 'blob', size: 100 }],
          },
        },
        'https://raw.githubusercontent.com/anthropics/skills/main/skills/docx/SKILL.md': {
          body: '---\nname: docx\ndescription: Work with Word docs.\n---\n',
        },
        'https://api.github.com/repos/github/awesome-copilot/git/trees/main?recursive=1': {
          status: 403,
          headers: { 'x-ratelimit-remaining': '0' },
          body: { message: 'API rate limit exceeded' },
        },
      });

      const response = await listRemoteSkills({ fetchImpl, skipGitHubToken: true });
      const anthropicRes = response.results.find((r) => r.catalog.id === 'anthropic')!;
      const copilotRes = response.results.find((r) => r.catalog.id === 'github-copilot')!;

      expect(anthropicRes.error).toBeUndefined();
      expect(anthropicRes.skills).toHaveLength(1);
      expect(copilotRes.error).toMatch(/rate limit/i);
      expect(copilotRes.skills).toEqual([]);
    });
  });

  describe('detail preview and file reading', () => {
    it('previews SKILL.md and attached files while rejecting path traversal', async () => {
      const { fetchImpl } = createMockFetch({
        'https://api.github.com/repos/anthropics/skills/git/trees/main?recursive=1': {
          body: {
            tree: [
              { path: 'skills/canvas/SKILL.md', type: 'blob', size: 95 },
              { path: 'skills/canvas/scripts/render.py', type: 'blob', size: 42 },
            ],
          },
        },
        'https://raw.githubusercontent.com/anthropics/skills/main/skills/canvas/SKILL.md': {
          body: '---\nname: canvas\ndescription: Create visual designs.\n---\n\n# Canvas Guide\n',
        },
        'https://raw.githubusercontent.com/anthropics/skills/main/skills/canvas/scripts/render.py': {
          body: 'print("rendered")\n',
        },
      });

      const detail = await getRemoteSkillDetail('anthropic', 'skills/canvas', {
        fetchImpl,
        skipGitHubToken: true,
      });
      expect(detail.skill.name).toBe('canvas');
      expect(detail.markdownBody).toContain('# Canvas Guide');
      expect(detail.files.map((f) => f.relPath)).toEqual(['SKILL.md', 'scripts/render.py']);

      const fileContent = await readRemoteSkillFile(
        'anthropic',
        'skills/canvas',
        'scripts/render.py',
        { fetchImpl, skipGitHubToken: true }
      );
      expect(fileContent.content).toBe('print("rendered")\n');
      expect(fileContent.truncated).toBe(false);

      // Path traversal must be rejected
      await expect(
        readRemoteSkillFile('anthropic', 'skills/canvas', '../../etc/passwd', {
          fetchImpl,
          skipGitHubToken: true,
        })
      ).rejects.toThrow(/traversal/i);
    });
  });

  describe('installRemoteSkill', () => {
    it('downloads multi-file skill to hub, creates relative symlinks, blocks overwrite, and trashes backup on overwrite', async () => {
      let versionTag = 'v1';

      const fetchImpl = (async (input: string | URL | Request) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (url === 'https://api.github.com/repos/anthropics/skills/git/trees/main?recursive=1') {
          return new Response(
            JSON.stringify({
              tree: [
                { path: 'skills/pdf-pro/SKILL.md', type: 'blob', size: 90 },
                { path: 'skills/pdf-pro/scripts/extract.py', type: 'blob', size: 40 },
                { path: 'skills/pdf-pro/references/spec.md', type: 'blob', size: 30 },
              ],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
        if (url === 'https://raw.githubusercontent.com/anthropics/skills/main/skills/pdf-pro/SKILL.md') {
          return new Response(
            `---\nname: pdf-pro\ndescription: PDF helper ${versionTag}\n---\n\n# PDF Pro ${versionTag}\n`,
            { status: 200 }
          );
        }
        if (
          url ===
          'https://raw.githubusercontent.com/anthropics/skills/main/skills/pdf-pro/scripts/extract.py'
        ) {
          return new Response(`print("${versionTag}")\n`, { status: 200 });
        }
        if (
          url ===
          'https://raw.githubusercontent.com/anthropics/skills/main/skills/pdf-pro/references/spec.md'
        ) {
          return new Response(`Spec ${versionTag}\n`, { status: 200 });
        }
        return new Response('Not Found', { status: 404 });
      }) as typeof fetch;

      // 1. Fresh install into Shared Hub + symlink into claude-code and antigravity-user
      const res1 = await installRemoteSkill(
        {
          catalogId: 'anthropic',
          skillPath: 'skills/pdf-pro',
          destSourceId: 'universal-agents',
          linkSourceIds: ['claude-code', 'antigravity-user'],
        },
        { fetchImpl, skipGitHubToken: true }
      );

      expect(res1.folderName).toBe('pdf-pro');
      expect(res1.fileCount).toBe(3);
      expect(res1.overwritten).toBe(false);
      expect(res1.trashPath).toBeUndefined();
      expect(res1.links).toEqual([
        { sourceId: 'claude-code', sourceName: 'Claude Code', action: 'created' },
        { sourceId: 'antigravity-user', sourceName: 'Antigravity User', action: 'created' },
      ]);

      // Verify all files landed in ~/.agents/skills/pdf-pro
      const hubSkillPath = path.join(tempHome, '.agents/skills/pdf-pro');
      expect(await fs.readFile(path.join(hubSkillPath, 'SKILL.md'), 'utf-8')).toContain('PDF Pro v1');
      expect(await fs.readFile(path.join(hubSkillPath, 'scripts/extract.py'), 'utf-8')).toBe(
        'print("v1")\n'
      );
      expect(await fs.readFile(path.join(hubSkillPath, 'references/spec.md'), 'utf-8')).toBe(
        'Spec v1\n'
      );

      // Verify symlinks are relative and resolve to the real hub path
      const claudeLink = path.join(tempHome, '.claude/skills/pdf-pro');
      const antiLink = path.join(tempHome, '.gemini/config/skills/pdf-pro');
      const claudeRawLink = await fs.readlink(claudeLink);
      const antiRawLink = await fs.readlink(antiLink);
      expect(path.isAbsolute(claudeRawLink)).toBe(false);
      expect(path.isAbsolute(antiRawLink)).toBe(false);
      expect(await fs.realpath(claudeLink)).toBe(await fs.realpath(hubSkillPath));
      expect(await fs.realpath(antiLink)).toBe(await fs.realpath(hubSkillPath));

      // 2. Re-install without overwrite must be rejected
      versionTag = 'v2';
      await expect(
        installRemoteSkill(
          {
            catalogId: 'anthropic',
            skillPath: 'skills/pdf-pro',
            destSourceId: 'universal-agents',
            overwrite: false,
          },
          { fetchImpl, skipGitHubToken: true }
        )
      ).rejects.toThrow(/already exists/i);

      // Verify v1 is still untouched
      expect(await fs.readFile(path.join(hubSkillPath, 'SKILL.md'), 'utf-8')).toContain('PDF Pro v1');

      // 3. Re-install WITH overwrite moves v1 to trash and installs v2
      const res2 = await installRemoteSkill(
        {
          catalogId: 'anthropic',
          skillPath: 'skills/pdf-pro',
          destSourceId: 'universal-agents',
          linkSourceIds: ['claude-code'],
          overwrite: true,
        },
        { fetchImpl, skipGitHubToken: true }
      );
      expect(res2.overwritten).toBe(true);
      expect(res2.trashPath).toBeTruthy();
      expect(await fs.readFile(path.join(res2.trashPath!, 'SKILL.md'), 'utf-8')).toContain(
        'PDF Pro v1'
      );
      expect(await fs.readFile(path.join(hubSkillPath, 'SKILL.md'), 'utf-8')).toContain('PDF Pro v2');
      // Existing symlink already pointing to the same hub path is kept cleanly
      expect(res2.links[0]?.action).toBe('skipped');
    });

    it('rejects path traversal, excessive file counts, and oversized payloads', async () => {
      await expect(
        installRemoteSkill(
          { catalogId: 'anthropic', skillPath: '../etc/passwd' },
          { skipGitHubToken: true }
        )
      ).rejects.toThrow(/traversal/i);

      // Direct validation of malicious file list containing ..
      expect(() =>
        validateInstallFileList([
          { name: 'SKILL.md', relPath: 'SKILL.md', size: 50 },
          { name: 'evil.sh', relPath: '../../evil.sh', size: 20 },
        ])
      ).toThrow(/traversal/i);

      // Too many files (> 200)
      const tooManyFiles = Array.from({ length: MAX_INSTALL_FILES + 1 }, (_, i) => ({
        name: i === 0 ? 'SKILL.md' : `f${i}.txt`,
        relPath: i === 0 ? 'SKILL.md' : `f${i}.txt`,
        size: 10,
      }));
      expect(() => validateInstallFileList(tooManyFiles)).toThrow(/maximum file limit/i);

      // Oversized (> 20MB)
      expect(() =>
        validateInstallFileList([
          { name: 'SKILL.md', relPath: 'SKILL.md', size: 100 },
          { name: 'huge.bin', relPath: 'huge.bin', size: MAX_INSTALL_BYTES + 1 },
        ])
      ).toThrow(/size limit/i);
    });

    it('supports installing directly from an ad-hoc GitHub catalog without saving to config', async () => {
      const adHoc = buildAdHocCatalog('someone/one-off-skills');
      const { fetchImpl } = createMockFetch({
        'https://api.github.com/repos/someone/one-off-skills/git/trees/main?recursive=1': {
          body: {
            tree: [{ path: 'skills/quick-tool/SKILL.md', type: 'blob', size: 70 }],
          },
        },
        'https://raw.githubusercontent.com/someone/one-off-skills/main/skills/quick-tool/SKILL.md': {
          body: '---\nname: quick-tool\ndescription: One-off tool\n---\n',
        },
      });

      const res = await installRemoteSkill(
        { catalogId: adHoc.id, skillPath: 'skills/quick-tool' },
        { catalog: adHoc, fetchImpl, skipGitHubToken: true }
      );
      expect(res.folderName).toBe('quick-tool');
      expect(
        await fs.readFile(path.join(tempHome, '.agents/skills/quick-tool/SKILL.md'), 'utf-8')
      ).toContain('One-off tool');
    });
  });

  describe('Express /api/explore routes', () => {
    it('serves catalogs CRUD and validates malformed requests', async () => {
      const app = createApp({ serveWeb: false });
      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      const { port } = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${port}`;

      try {
        const listRes = await fetch(`${base}/api/explore/catalogs`);
        expect(listRes.status).toBe(200);
        const listData = (await listRes.json()) as { catalogs: RemoteCatalog[] };
        expect(listData.catalogs).toHaveLength(5);

        const addRes = await fetch(`${base}/api/explore/catalogs`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ repo: 'https://github.com/demo/custom-hub/tree/main/skills' }),
        });
        expect(addRes.status).toBe(201);
        const addData = (await addRes.json()) as {
          catalog: RemoteCatalog;
          catalogs: RemoteCatalog[];
        };
        expect(addData.catalog.owner).toBe('demo');
        expect(addData.catalogs).toHaveLength(6);

        const badRes = await fetch(`${base}/api/explore/detail?catalogId=anthropic`);
        expect(badRes.status).toBe(400);

        const delRes = await fetch(`${base}/api/explore/catalogs/${addData.catalog.id}`, {
          method: 'DELETE',
        });
        expect(delRes.status).toBe(200);
        const delData = (await delRes.json()) as { catalogs: RemoteCatalog[] };
        expect(delData.catalogs).toHaveLength(5);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    });
  });
});
