import type { Dirent } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { SkillUsageInfo, UsageCoverageSummary } from '../../shared/types.js';
import { computeIdleDays, pickLatestIso } from '../../shared/usage.js';
import { getHomeDir, getManagerStateDir } from '../config/registry.js';

const CACHE_VERSION = 1;
const MAX_LOG_FILE_BYTES = 20 * 1024 * 1024;
const CONCURRENCY = 16;

const IGNORED_SLASH_COMMANDS = new Set([
  'plan',
  'compact',
  'help',
  'clear',
  'model',
  'resume',
  'exit',
  'quit',
  'init',
  'status',
  'cost',
  'login',
  'logout',
  'config',
  'doctor',
  'bug',
  'permissions',
  'vim',
  'list-agents',
  'goal',
  'schedule',
  'browser',
  'grill-me',
  'teamwork',
  'learn',
  'boost',
]);

const READ_TOOL_NAMES = new Set(['read_file', 'view_file', 'read', 'readfile']);

interface SkillHitStat {
  count: number;
  lastMs: number;
}

interface CachedLogEntry {
  agent: string;
  mtimeMs: number;
  size: number;
  exact: Record<string, SkillHitStat>;
  mentions: Record<string, SkillHitStat>;
}

interface UsageCacheFile {
  version: number;
  files: Record<string, CachedLogEntry>;
}

type LogKind =
  | 'antigravity'
  | 'cursor'
  | 'claude-session'
  | 'claude-history'
  | 'codex-session'
  | 'codex-history'
  | 'copilot'
  | 'gemini-cli';

interface DiscoveredLogFile {
  filePath: string;
  agent: string;
  kind: LogKind;
}

export interface LocalUsageIndex {
  entries: CachedLogEntry[];
  coverage: UsageCoverageSummary;
}

function getCacheFilePath(): string {
  return path.join(getManagerStateDir(), 'cache', 'usage-index.json');
}

function parseTimestampMs(val: unknown, fallbackMs: number): number {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return val < 1e12 ? val * 1000 : val;
  }
  if (typeof val === 'string' && val.trim()) {
    const parsed = Date.parse(val);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return fallbackMs;
}

function extractSkillFolderFromPath(rawPath: unknown): string | null {
  if (typeof rawPath !== 'string') return null;
  let cleaned = rawPath.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  cleaned = cleaned.replace(/\\+/g, '/');
  const match = cleaned.match(/(?:^|\/)([^/]+)\/SKILL\.md$/i);
  if (!match) return null;
  const folder = match[1].trim();
  if (
    !folder ||
    folder === '.' ||
    folder === '..' ||
    /[<>*$\s]/.test(folder)
  ) {
    return null;
  }
  return folder.toLowerCase();
}

function extractSkillFoldersFromText(value: unknown): string[] {
  if (typeof value !== 'string' || !value.includes('SKILL.md')) return [];
  const found: string[] = [];
  const normalized = value.replace(/\\\\/g, '/').replace(/\\/g, '/');
  const re = /([^/"'\s]+)\/SKILL\.md\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(normalized)) !== null) {
    const folder = m[1].trim();
    if (
      folder &&
      folder !== '.' &&
      folder !== '..' &&
      !/[<>*$\s]/.test(folder)
    ) {
      found.push(folder.toLowerCase());
    }
  }
  return found;
}

function recordHit(map: Record<string, SkillHitStat>, key: string, tsMs: number): void {
  const k = key.trim().toLowerCase();
  if (!k || k === '.' || k === '..' || /[<>*$\s]/.test(k)) return;
  const prev = map[k];
  if (prev) {
    prev.count += 1;
    if (tsMs > prev.lastMs) prev.lastMs = tsMs;
  } else {
    map[k] = { count: 1, lastMs: tsMs };
  }
}

function parseAntigravityLog(
  text: string,
  fileMtimeMs: number,
  exact: Record<string, SkillHitStat>,
  mentions: Record<string, SkillHitStat>
): void {
  if (!text.includes('SKILL.md') && !text.includes('"USER_INPUT"')) return;
  const lines = text.split('\n');
  for (const line of lines) {
    if (!line) continue;
    const hasSkillTool = line.includes('SKILL.md') && line.includes('"tool_calls"');
    const hasUserInput = line.includes('"USER_INPUT"') && line.includes('/');
    if (!hasSkillTool && !hasUserInput) continue;

    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    const ts = parseTimestampMs(obj.created_at ?? obj.timestamp, fileMtimeMs);

    if (hasSkillTool && Array.isArray(obj.tool_calls)) {
      for (const tc of obj.tool_calls) {
        if (!tc || typeof tc !== 'object') continue;
        const call = tc as Record<string, unknown>;
        const name = typeof call.name === 'string' ? call.name.toLowerCase() : '';
        if (!READ_TOOL_NAMES.has(name)) continue;
        const args = (call.args ?? call.arguments ?? call.input) as
          | Record<string, unknown>
          | string
          | undefined;
        let argsObj: Record<string, unknown> | null = null;
        if (typeof args === 'string') {
          try {
            const parsed = JSON.parse(args);
            if (parsed && typeof parsed === 'object') {
              argsObj = parsed as Record<string, unknown>;
            }
          } catch {
            argsObj = null;
          }
        } else if (args && typeof args === 'object') {
          argsObj = args;
        }
        if (!argsObj) continue;
        const folder = extractSkillFolderFromPath(
          argsObj.Path ?? argsObj.AbsolutePath ?? argsObj.path ?? argsObj.file_path
        );
        if (folder) recordHit(exact, folder, ts);
      }
    } else if (obj.type === 'USER_INPUT') {
      const content =
        typeof obj.content === 'string'
          ? obj.content
          : typeof obj.text === 'string'
            ? obj.text
            : '';
      if (!content) continue;
      const re = /(?:^|\s)\/([a-zA-Z0-9][a-zA-Z0-9_-]{1,63})(?=\s|$|[,.!?;:])/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(content)) !== null) {
        const token = m[1].toLowerCase();
        if (!IGNORED_SLASH_COMMANDS.has(token)) {
          recordHit(mentions, token, ts);
        }
      }
    }
  }
}

function parseCursorLog(
  text: string,
  fileMtimeMs: number,
  exact: Record<string, SkillHitStat>
): void {
  if (!text.includes('SKILL.md')) return;
  const lines = text.split('\n');
  for (const line of lines) {
    if (!line || !line.includes('SKILL.md')) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    const ts = parseTimestampMs(
      obj.timestamp ?? obj.createdAt ?? obj.created_at,
      fileMtimeMs
    );
    const message = obj.message as Record<string, unknown> | undefined;
    const contentArr = Array.isArray(message?.content)
      ? message.content
      : Array.isArray(obj.content)
        ? obj.content
        : [];
    for (const item of contentArr) {
      if (!item || typeof item !== 'object') continue;
      const block = item as Record<string, unknown>;
      if (block.type !== 'tool_use') continue;
      const name = typeof block.name === 'string' ? block.name.toLowerCase() : '';
      if (!READ_TOOL_NAMES.has(name)) continue;
      const input = block.input as Record<string, unknown> | undefined;
      if (!input || typeof input !== 'object') continue;
      const folder = extractSkillFolderFromPath(
        input.path ?? input.file_path ?? input.target_file ?? input.Path
      );
      if (folder) recordHit(exact, folder, ts);
    }
  }
}

function parseClaudeSessionLog(
  text: string,
  fileMtimeMs: number,
  exact: Record<string, SkillHitStat>
): void {
  if (!text.includes('SKILL.md') && !text.includes('"Skill"')) return;
  const lines = text.split('\n');
  for (const line of lines) {
    if (!line || (!line.includes('SKILL.md') && !line.includes('"Skill"'))) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    const ts = parseTimestampMs(obj.timestamp ?? obj.createdAt ?? obj.created_at, fileMtimeMs);
    const message = obj.message as Record<string, unknown> | undefined;
    const contentArr = Array.isArray(message?.content)
      ? message.content
      : Array.isArray(obj.content)
        ? obj.content
        : [obj];

    for (const item of contentArr) {
      if (!item || typeof item !== 'object') continue;
      const block = item as Record<string, unknown>;
      if (block.type !== 'tool_use') continue;
      const rawName = typeof block.name === 'string' ? block.name : '';
      const input = block.input as Record<string, unknown> | undefined;
      if (!input || typeof input !== 'object') continue;

      if (rawName === 'Skill') {
        const rawSkill = input.skill ?? input.name;
        if (typeof rawSkill === 'string' && rawSkill.trim()) {
          const stripped = rawSkill.includes(':')
            ? rawSkill.slice(rawSkill.lastIndexOf(':') + 1)
            : rawSkill;
          recordHit(exact, stripped, ts);
        }
      } else if (READ_TOOL_NAMES.has(rawName.toLowerCase())) {
        const folder = extractSkillFolderFromPath(
          input.file_path ?? input.path ?? input.Path
        );
        if (folder) recordHit(exact, folder, ts);
      }
    }
  }
}

function parseClaudeHistory(
  text: string,
  fileMtimeMs: number,
  mentions: Record<string, SkillHitStat>
): void {
  const lines = text.split('\n');
  for (const line of lines) {
    if (!line || !line.includes('/')) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    const disp = typeof obj.display === 'string' ? obj.display.trim() : '';
    const match = disp.match(/^\/([a-zA-Z0-9][a-zA-Z0-9_:-]{1,63})(?:\s|$)/);
    if (!match) continue;
    const rawSlug = match[1];
    const slug = (rawSlug.includes(':') ? rawSlug.slice(rawSlug.lastIndexOf(':') + 1) : rawSlug).toLowerCase();
    if (IGNORED_SLASH_COMMANDS.has(slug)) continue;
    const ts = parseTimestampMs(obj.timestamp, fileMtimeMs);
    recordHit(mentions, slug, ts);
  }
}

function parseCodexSessionLog(
  text: string,
  fileMtimeMs: number,
  exact: Record<string, SkillHitStat>
): void {
  if (!text.includes('SKILL.md')) return;
  const lines = text.split('\n');
  for (const line of lines) {
    if (!line || !line.includes('SKILL.md')) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    const ts = parseTimestampMs(obj.timestamp ?? obj.ts ?? obj.created_at, fileMtimeMs);
    const payload =
      obj.payload && typeof obj.payload === 'object'
        ? (obj.payload as Record<string, unknown>)
        : null;

    let argValue: unknown = null;
    if (
      payload &&
      (payload.type === 'function_call' ||
        payload.type === 'custom_tool_call' ||
        typeof payload.arguments === 'string' ||
        (payload.arguments && typeof payload.arguments === 'object'))
    ) {
      argValue = payload.arguments ?? payload.input;
    } else if (
      obj.type === 'function_call' ||
      obj.type === 'custom_tool_call' ||
      obj.arguments !== undefined ||
      obj.input !== undefined
    ) {
      argValue = obj.arguments ?? obj.input;
    }

    if (argValue === null || argValue === undefined) continue;
    const serialized = typeof argValue === 'string' ? argValue : JSON.stringify(argValue);
    for (const folder of extractSkillFoldersFromText(serialized)) {
      recordHit(exact, folder, ts);
    }
  }
}

function parseCodexHistory(
  text: string,
  fileMtimeMs: number,
  mentions: Record<string, SkillHitStat>
): void {
  const lines = text.split('\n');
  for (const line of lines) {
    if (!line || (!line.includes('$') && !line.includes('/'))) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    const txt = typeof obj.text === 'string' ? obj.text : '';
    if (!txt) continue;
    const ts = parseTimestampMs(obj.ts ?? obj.timestamp, fileMtimeMs);
    const re = /(?:^|\s)[$/]([a-zA-Z0-9][a-zA-Z0-9_-]{1,63})(?=\s|$|[,.!?;:])/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(txt)) !== null) {
      const slug = m[1].toLowerCase();
      if (!IGNORED_SLASH_COMMANDS.has(slug)) {
        recordHit(mentions, slug, ts);
      }
    }
  }
}

function parseCopilotLog(
  text: string,
  fileMtimeMs: number,
  exact: Record<string, SkillHitStat>
): void {
  if (!text.includes('SKILL.md')) return;
  const lines = text.split('\n');
  for (const line of lines) {
    if (!line || !line.includes('SKILL.md')) continue;
    let obj: Record<string, unknown>;
    try {
      obj = JSON.parse(line) as Record<string, unknown>;
    } catch {
      continue;
    }
    const data =
      obj.data && typeof obj.data === 'object' ? (obj.data as Record<string, unknown>) : null;
    const typeStr = typeof obj.type === 'string' ? obj.type.toLowerCase() : '';
    const isToolEvent =
      typeStr.includes('tool') ||
      Boolean(data?.toolName) ||
      Boolean(obj.toolName);
    if (!isToolEvent) continue;

    const payload = data?.arguments ?? data?.input ?? obj.arguments ?? obj.input;
    if (payload === undefined || payload === null) continue;
    const ts = parseTimestampMs(obj.timestamp ?? obj.createdAt, fileMtimeMs);
    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
    for (const folder of extractSkillFoldersFromText(serialized)) {
      recordHit(exact, folder, ts);
    }
  }
}

function parseGeminiCliLog(
  text: string,
  fileMtimeMs: number,
  exact: Record<string, SkillHitStat>
): void {
  if (!text.includes('SKILL.md')) return;
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    return;
  }

  const visit = (node: unknown, inheritedTs: number): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item, inheritedTs);
      return;
    }
    const rec = node as Record<string, unknown>;
    const ts = parseTimestampMs(rec.timestamp ?? rec.createdAt ?? rec.created_at, inheritedTs);

    const toolCalls = Array.isArray(rec.toolCalls)
      ? rec.toolCalls
      : Array.isArray(rec.tool_calls)
        ? rec.tool_calls
        : null;
    if (toolCalls) {
      for (const tc of toolCalls) {
        if (!tc || typeof tc !== 'object') continue;
        const call = tc as Record<string, unknown>;
        const name = typeof call.name === 'string' ? call.name.toLowerCase() : '';
        if (!READ_TOOL_NAMES.has(name)) continue;
        const args = call.args ?? call.arguments ?? call.input;
        if (!args || typeof args !== 'object') continue;
        const argsObj = args as Record<string, unknown>;
        const folder = extractSkillFolderFromPath(
          argsObj.absolute_path ?? argsObj.file_path ?? argsObj.path ?? argsObj.Path
        );
        if (folder) recordHit(exact, folder, ts);
      }
    }

    if (Array.isArray(rec.messages)) {
      visit(rec.messages, ts);
    }
  };

  visit(root, fileMtimeMs);
}

async function parseSingleLogFile(
  file: DiscoveredLogFile,
  mtimeMs: number,
  size: number
): Promise<CachedLogEntry> {
  const exact: Record<string, SkillHitStat> = {};
  const mentions: Record<string, SkillHitStat> = {};

  if (size <= MAX_LOG_FILE_BYTES) {
    let text = '';
    try {
      text = await fs.readFile(file.filePath, 'utf-8');
    } catch {
      return { agent: file.agent, mtimeMs, size, exact, mentions };
    }

    switch (file.kind) {
      case 'antigravity':
        parseAntigravityLog(text, mtimeMs, exact, mentions);
        break;
      case 'cursor':
        parseCursorLog(text, mtimeMs, exact);
        break;
      case 'claude-session':
        parseClaudeSessionLog(text, mtimeMs, exact);
        break;
      case 'claude-history':
        parseClaudeHistory(text, mtimeMs, mentions);
        break;
      case 'codex-session':
        parseCodexSessionLog(text, mtimeMs, exact);
        break;
      case 'codex-history':
        parseCodexHistory(text, mtimeMs, mentions);
        break;
      case 'copilot':
        parseCopilotLog(text, mtimeMs, exact);
        break;
      case 'gemini-cli':
        parseGeminiCliLog(text, mtimeMs, exact);
        break;
    }
  }

  return { agent: file.agent, mtimeMs, size, exact, mentions };
}

async function walkFiles(
  rootDir: string,
  maxDepth: number,
  predicate: (fullPath: string, entryName: string) => boolean
): Promise<string[]> {
  const out: string[] = [];

  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > maxDepth) return;
    let entries: Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath, depth + 1);
      } else if (entry.isFile() && predicate(fullPath, entry.name)) {
        out.push(fullPath);
      }
    }
  }

  await walk(rootDir, 0);
  return out;
}

async function discoverLogFiles(homeDir: string): Promise<DiscoveredLogFile[]> {
  const discovered: DiscoveredLogFile[] = [];

  // 1. Antigravity transcripts
  const agyBrainDir = path.join(homeDir, '.gemini', 'antigravity', 'brain');
  try {
    const convDirs = await fs.readdir(agyBrainDir, { withFileTypes: true });
    for (const d of convDirs) {
      if (!d.isDirectory()) continue;
      discovered.push({
        filePath: path.join(agyBrainDir, d.name, '.system_generated', 'logs', 'transcript.jsonl'),
        agent: 'Antigravity',
        kind: 'antigravity',
      });
    }
  } catch {
    // missing dir
  }

  // 2. Cursor agent-transcripts
  const cursorFiles = await walkFiles(
    path.join(homeDir, '.cursor', 'projects'),
    5,
    (fullPath, name) =>
      name.endsWith('.jsonl') &&
      fullPath.split(path.sep).includes('agent-transcripts')
  );
  for (const filePath of cursorFiles) {
    discovered.push({ filePath, agent: 'Cursor', kind: 'cursor' });
  }

  // 3. Claude Code sessions + history
  const claudeSessionFiles = await walkFiles(
    path.join(homeDir, '.claude', 'projects'),
    4,
    (_fullPath, name) => name.endsWith('.jsonl')
  );
  for (const filePath of claudeSessionFiles) {
    discovered.push({ filePath, agent: 'Claude Code', kind: 'claude-session' });
  }
  discovered.push({
    filePath: path.join(homeDir, '.claude', 'history.jsonl'),
    agent: 'Claude Code',
    kind: 'claude-history',
  });

  // 4. Codex sessions + archived sessions + history
  const codexSessions = await walkFiles(
    path.join(homeDir, '.codex', 'sessions'),
    5,
    (_fullPath, name) => name.endsWith('.jsonl')
  );
  for (const filePath of codexSessions) {
    discovered.push({ filePath, agent: 'Codex', kind: 'codex-session' });
  }
  const codexArchived = await walkFiles(
    path.join(homeDir, '.codex', 'archived_sessions'),
    5,
    (_fullPath, name) => name.endsWith('.jsonl')
  );
  for (const filePath of codexArchived) {
    discovered.push({ filePath, agent: 'Codex', kind: 'codex-session' });
  }
  discovered.push({
    filePath: path.join(homeDir, '.codex', 'history.jsonl'),
    agent: 'Codex',
    kind: 'codex-history',
  });

  // 5. GitHub Copilot session-state
  const copilotFiles = await walkFiles(
    path.join(homeDir, '.copilot', 'session-state'),
    3,
    (_fullPath, name) => name.endsWith('.jsonl')
  );
  for (const filePath of copilotFiles) {
    discovered.push({ filePath, agent: 'GitHub Copilot', kind: 'copilot' });
  }

  // 6. Gemini CLI chats
  const geminiFiles = await walkFiles(
    path.join(homeDir, '.gemini', 'tmp'),
    4,
    (fullPath, name) =>
      name.endsWith('.json') && fullPath.split(path.sep).includes('chats')
  );
  for (const filePath of geminiFiles) {
    discovered.push({ filePath, agent: 'Gemini CLI', kind: 'gemini-cli' });
  }

  return discovered;
}

async function readCacheFile(cachePath: string): Promise<Record<string, CachedLogEntry>> {
  try {
    const raw = await fs.readFile(cachePath, 'utf-8');
    const parsed = JSON.parse(raw) as UsageCacheFile;
    if (parsed && parsed.version === CACHE_VERSION && parsed.files && typeof parsed.files === 'object') {
      return parsed.files;
    }
  } catch {
    // ignore missing or corrupt cache
  }
  return {};
}

async function writeCacheFileAtomic(cachePath: string, files: Record<string, CachedLogEntry>): Promise<void> {
  try {
    await fs.mkdir(path.dirname(cachePath), { recursive: true });
    const tmpPath = `${cachePath}.${process.pid}.${Date.now()}.tmp`;
    const payload: UsageCacheFile = { version: CACHE_VERSION, files };
    await fs.writeFile(tmpPath, JSON.stringify(payload), 'utf-8');
    await fs.rename(tmpPath, cachePath);
  } catch {
    // read-only environment or transient fs error: never fail scan
  }
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let index = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++];
      await worker(current);
    }
  });
  await Promise.all(runners);
}

export async function collectLocalUsageIndex(): Promise<LocalUsageIndex> {
  const homeDir = getHomeDir();
  const cachePath = getCacheFilePath();
  const [discovered, prevCache] = await Promise.all([
    discoverLogFiles(homeDir),
    readCacheFile(cachePath),
  ]);

  const nextCache: Record<string, CachedLogEntry> = {};
  const scannedAgentsSet = new Set<string>();
  const toParse: Array<{ file: DiscoveredLogFile; mtimeMs: number; size: number }> = [];
  let cacheHits = 0;
  let dirty = false;

  await runWithConcurrency(discovered, CONCURRENCY, async (file) => {
    let stat;
    try {
      stat = await fs.stat(file.filePath);
    } catch {
      return;
    }
    if (!stat.isFile()) return;
    scannedAgentsSet.add(file.agent);

    const cached = prevCache[file.filePath];
    if (
      cached &&
      cached.agent === file.agent &&
      cached.mtimeMs === stat.mtimeMs &&
      cached.size === stat.size
    ) {
      nextCache[file.filePath] = cached;
      cacheHits += 1;
    } else {
      toParse.push({ file, mtimeMs: stat.mtimeMs, size: stat.size });
    }
  });

  if (toParse.length > 0) {
    dirty = true;
    await runWithConcurrency(toParse, CONCURRENCY, async ({ file, mtimeMs, size }) => {
      const entry = await parseSingleLogFile(file, mtimeMs, size);
      nextCache[file.filePath] = entry;
    });
  }

  // Detect pruned entries (deleted log files)
  if (!dirty) {
    const prevCount = Object.keys(prevCache).length;
    const nextCount = Object.keys(nextCache).length;
    if (prevCount !== nextCount) {
      dirty = true;
    }
  }

  if (dirty) {
    await writeCacheFileAtomic(cachePath, nextCache);
  }

  const entries = Object.values(nextCache);
  return {
    entries,
    coverage: {
      scannedLogFiles: entries.length,
      cacheHits,
      scannedAgents: Array.from(scannedAgentsSet).sort(),
    },
  };
}

export function resolveSkillUsage(params: {
  candidateKeys: string[];
  installedAt: string | null;
  updatedAt: string | null;
  index: LocalUsageIndex;
  nowMs?: number;
}): SkillUsageInfo {
  const { candidateKeys, installedAt, updatedAt, index, nowMs = Date.now() } = params;
  const keys = Array.from(
    new Set(candidateKeys.map((k) => k.trim().toLowerCase()).filter(Boolean))
  );

  let totalCount = 0;
  let lastUsedMs = 0;
  const usedByAgents = new Set<string>();

  if (keys.length > 0) {
    for (const entry of index.entries) {
      let fileExactCount = 0;
      let fileExactLastMs = 0;
      let fileMentionCount = 0;
      let fileMentionLastMs = 0;

      for (const key of keys) {
        const exactHit = entry.exact[key];
        if (exactHit) {
          fileExactCount += exactHit.count;
          if (exactHit.lastMs > fileExactLastMs) fileExactLastMs = exactHit.lastMs;
        }
        const mentionHit = entry.mentions[key];
        if (mentionHit) {
          fileMentionCount += mentionHit.count;
          if (mentionHit.lastMs > fileMentionLastMs) fileMentionLastMs = mentionHit.lastMs;
        }
      }

      if (fileExactCount > 0) {
        totalCount += fileExactCount;
        const maxFileMs = Math.max(fileExactLastMs, fileMentionLastMs);
        if (maxFileMs > lastUsedMs) lastUsedMs = maxFileMs;
        usedByAgents.add(entry.agent);
      } else if (fileMentionCount > 0) {
        totalCount += fileMentionCount;
        if (fileMentionLastMs > lastUsedMs) lastUsedMs = fileMentionLastMs;
        usedByAgents.add(entry.agent);
      }
    }
  }

  if (totalCount > 0 && lastUsedMs > 0) {
    const lastUsedAt = new Date(lastUsedMs).toISOString();
    return {
      lastUsedAt,
      usageCount: totalCount,
      usedByAgents: Array.from(usedByAgents).sort(),
      installedAt,
      effectiveLastActivityAt: lastUsedAt,
      source: 'log',
      idleDays: computeIdleDays(lastUsedAt, nowMs),
    };
  }

  const fallbackRef = pickLatestIso(updatedAt, installedAt);
  return {
    lastUsedAt: null,
    usageCount: 0,
    usedByAgents: [],
    installedAt,
    effectiveLastActivityAt: fallbackRef,
    source: fallbackRef ? 'fallback_mtime' : 'none',
    idleDays: computeIdleDays(fallbackRef, nowMs),
  };
}
