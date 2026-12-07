import os from 'node:os';
import path from 'node:path';
import type { AgentSource } from '../../shared/types.js';

export interface PresetSourceDef {
  id: string;
  name: string;
  agentGroup: string;
  relPath: string; // relative to homeDir
  kind: AgentSource['kind'];
  readonly: boolean;
  defaultEnabled: boolean;
  scanPattern?: 'direct' | 'plugins-nested';
}

export const PRESET_SOURCES: PresetSourceDef[] = [
  // Core mainstream sources (enabled by default)
  {
    id: 'universal-agents',
    name: 'Shared Hub (~/.agents)',
    agentGroup: 'Shared Hub',
    relPath: '.agents/skills',
    kind: 'hub',
    readonly: false,
    defaultEnabled: true,
    scanPattern: 'direct',
  },
  {
    id: 'antigravity-user',
    name: 'Antigravity User',
    agentGroup: 'Antigravity',
    relPath: '.gemini/config/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: true,
    scanPattern: 'direct',
  },
  {
    id: 'antigravity-plugins',
    name: 'Antigravity Plugins',
    agentGroup: 'Antigravity',
    relPath: '.gemini/config/plugins',
    kind: 'plugin',
    readonly: true,
    defaultEnabled: true,
    scanPattern: 'plugins-nested',
  },
  {
    id: 'antigravity-builtin',
    name: 'Antigravity Built-in',
    agentGroup: 'Antigravity',
    relPath: '.gemini/antigravity/builtin/skills',
    kind: 'builtin',
    readonly: true,
    defaultEnabled: true,
    scanPattern: 'direct',
  },
  {
    id: 'gemini-cli',
    name: 'Gemini CLI',
    agentGroup: 'Gemini CLI',
    relPath: '.gemini/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: true,
    scanPattern: 'direct',
  },
  {
    id: 'claude-code',
    name: 'Claude Code',
    agentGroup: 'Claude Code',
    relPath: '.claude/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: true,
    scanPattern: 'direct',
  },
  {
    id: 'codex-user',
    name: 'Codex',
    agentGroup: 'Codex',
    relPath: '.codex/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: true,
    scanPattern: 'direct',
  },
  {
    id: 'codex-system',
    name: 'Codex System',
    agentGroup: 'Codex',
    relPath: '.codex/skills/.system',
    kind: 'builtin',
    readonly: true,
    defaultEnabled: true,
    scanPattern: 'direct',
  },
  {
    id: 'cursor',
    name: 'Cursor',
    agentGroup: 'Cursor',
    relPath: '.cursor/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: true,
    scanPattern: 'direct',
  },
  {
    id: 'trae',
    name: 'Trae',
    agentGroup: 'Trae',
    relPath: '.trae/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: true,
    scanPattern: 'direct',
  },

  // Extended auto-discoverable presets (toggleable in Sources modal)
  {
    id: 'trae-cn',
    name: 'Trae CN',
    agentGroup: 'Trae CN',
    relPath: '.trae-cn/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: false,
    scanPattern: 'direct',
  },
  {
    id: 'copilot',
    name: 'GitHub Copilot',
    agentGroup: 'GitHub Copilot',
    relPath: '.copilot/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: false,
    scanPattern: 'direct',
  },
  {
    id: 'windsurf',
    name: 'Windsurf',
    agentGroup: 'Windsurf',
    relPath: '.windsurf/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: false,
    scanPattern: 'direct',
  },
  {
    id: 'qoder',
    name: 'Qoder',
    agentGroup: 'Qoder',
    relPath: '.qoder/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: false,
    scanPattern: 'direct',
  },
  {
    id: 'qoder-cn',
    name: 'Qoder CN',
    agentGroup: 'Qoder CN',
    relPath: '.qoder-cn/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: false,
    scanPattern: 'direct',
  },
  {
    id: 'lingma',
    name: 'Lingma',
    agentGroup: 'Lingma',
    relPath: '.lingma/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: false,
    scanPattern: 'direct',
  },
  {
    id: 'codebuddy',
    name: 'CodeBuddy',
    agentGroup: 'CodeBuddy',
    relPath: '.codebuddy/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: false,
    scanPattern: 'direct',
  },
  {
    id: 'opencode',
    name: 'OpenCode',
    agentGroup: 'OpenCode',
    relPath: '.config/opencode/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: false,
    scanPattern: 'direct',
  },
  {
    id: 'cline',
    name: 'Cline',
    agentGroup: 'Cline',
    relPath: '.cline/skills',
    kind: 'agent',
    readonly: false,
    defaultEnabled: false,
    scanPattern: 'direct',
  },
];

export function getHomeDir(): string {
  return process.env.SKILL_MANAGER_TEST_HOME || os.homedir();
}

export function getManagerStateDir(): string {
  return process.env.SKILL_MANAGER_HOME || path.join(getHomeDir(), '.skill-manager');
}

export function expandTilde(inputPath: string): string {
  const home = getHomeDir();
  if (inputPath === '~') return home;
  if (inputPath.startsWith('~/')) {
    return path.join(home, inputPath.slice(2));
  }
  return path.resolve(inputPath);
}

export function toDisplayPath(absPath: string): string {
  const home = getHomeDir();
  if (absPath === home) return '~';
  if (absPath.startsWith(home + path.sep)) {
    return '~' + absPath.slice(home.length);
  }
  return absPath;
}
