import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AddRemoteCatalogInput,
  AgentSource,
  CustomSourceInput,
  RemoteCatalog,
} from '../../shared/types.js';
import {
  PRESET_SOURCES,
  expandTilde,
  getHomeDir,
  getManagerStateDir,
  toDisplayPath,
} from './registry.js';
import { PRESET_REMOTE_CATALOGS, buildAdHocCatalog } from './remoteCatalogs.js';

export interface CustomSourceRecord {
  id: string;
  name: string;
  agentGroup: string;
  path: string;
  kind: AgentSource['kind'];
  readonly: boolean;
  enabled: boolean;
}

export interface ManagerConfig {
  sourceOverrides: Record<string, { enabled: boolean }>;
  customSources: CustomSourceRecord[];
  customRemoteCatalogs: RemoteCatalog[];
}

const DEFAULT_CONFIG: ManagerConfig = {
  sourceOverrides: {},
  customSources: [],
  customRemoteCatalogs: [],
};

function getConfigPath(): string {
  return path.join(getManagerStateDir(), 'config.json');
}

async function pathExists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

export async function loadConfig(): Promise<ManagerConfig> {
  const cfgPath = getConfigPath();
  try {
    const raw = await fs.readFile(cfgPath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<ManagerConfig>;
    return {
      sourceOverrides: parsed.sourceOverrides ?? {},
      customSources: Array.isArray(parsed.customSources) ? parsed.customSources : [],
      customRemoteCatalogs: Array.isArray(parsed.customRemoteCatalogs)
        ? parsed.customRemoteCatalogs
        : [],
    };
  } catch {
    return {
      sourceOverrides: { ...DEFAULT_CONFIG.sourceOverrides },
      customSources: [],
      customRemoteCatalogs: [],
    };
  }
}

export async function saveConfig(config: ManagerConfig): Promise<void> {
  const stateDir = getManagerStateDir();
  await fs.mkdir(stateDir, { recursive: true });
  await fs.writeFile(getConfigPath(), JSON.stringify(config, null, 2) + '\n', 'utf-8');
}

export async function getAllSources(): Promise<AgentSource[]> {
  const config = await loadConfig();
  const home = getHomeDir();

  const presetList: AgentSource[] = await Promise.all(
    PRESET_SOURCES.map(async (preset) => {
      const absPath = path.join(home, preset.relPath);
      const exists = await pathExists(absPath);
      const override = config.sourceOverrides[preset.id];
      const enabled = override ? override.enabled : preset.defaultEnabled;
      return {
        id: preset.id,
        name: preset.name,
        agentGroup: preset.agentGroup,
        path: absPath,
        displayPath: toDisplayPath(absPath),
        kind: preset.kind,
        readonly: preset.readonly,
        enabled,
        exists,
        isCustom: false,
        defaultEnabled: preset.defaultEnabled,
        scanPattern: preset.scanPattern ?? 'direct',
      };
    })
  );

  const customList: AgentSource[] = await Promise.all(
    config.customSources.map(async (custom) => {
      const absPath = expandTilde(custom.path);
      const exists = await pathExists(absPath);
      return {
        id: custom.id,
        name: custom.name,
        agentGroup: custom.agentGroup || custom.name,
        path: absPath,
        displayPath: toDisplayPath(absPath),
        kind: custom.kind || 'agent',
        readonly: Boolean(custom.readonly),
        enabled: custom.enabled,
        exists,
        isCustom: true,
        scanPattern: 'direct',
      };
    })
  );

  return [...presetList, ...customList];
}

export async function setSourceEnabled(sourceId: string, enabled: boolean): Promise<AgentSource[]> {
  const config = await loadConfig();
  const customIdx = config.customSources.findIndex((s) => s.id === sourceId);
  if (customIdx >= 0) {
    config.customSources[customIdx].enabled = enabled;
  } else {
    const preset = PRESET_SOURCES.find((p) => p.id === sourceId);
    if (!preset) {
      throw new Error(`Unknown source id: ${sourceId}`);
    }
    config.sourceOverrides[sourceId] = { enabled };
  }
  await saveConfig(config);
  return getAllSources();
}

export async function addCustomSource(input: CustomSourceInput): Promise<AgentSource> {
  const trimmedName = input.name.trim();
  const trimmedPath = input.path.trim();
  if (!trimmedName) throw new Error('Source name is required');
  if (!trimmedPath) throw new Error('Source path is required');

  const absPath = expandTilde(trimmedPath);
  const config = await loadConfig();
  const existingAll = await getAllSources();
  if (existingAll.some((s) => path.resolve(s.path) === path.resolve(absPath))) {
    throw new Error(`Directory is already configured: ${toDisplayPath(absPath)}`);
  }

  const slug = trimmedName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
  const suffix = crypto.createHash('sha1').update(absPath).digest('hex').slice(0, 6);
  const record: CustomSourceRecord = {
    id: `custom-${slug || 'source'}-${suffix}`,
    name: trimmedName,
    agentGroup: (input.agentGroup || trimmedName).trim(),
    path: absPath,
    kind: input.kind ?? 'agent',
    readonly: Boolean(input.readonly),
    enabled: true,
  };

  config.customSources.push(record);
  await saveConfig(config);

  return {
    ...record,
    displayPath: toDisplayPath(absPath),
    exists: await pathExists(absPath),
    isCustom: true,
    scanPattern: 'direct',
  };
}

export async function removeCustomSource(sourceId: string): Promise<AgentSource[]> {
  const config = await loadConfig();
  const before = config.customSources.length;
  config.customSources = config.customSources.filter((s) => s.id !== sourceId);
  if (config.customSources.length === before) {
    throw new Error(`Custom source not found: ${sourceId}`);
  }
  await saveConfig(config);
  return getAllSources();
}

export async function getAllRemoteCatalogs(): Promise<RemoteCatalog[]> {
  const config = await loadConfig();
  const custom = config.customRemoteCatalogs.map((c) => ({
    ...c,
    vendor: 'custom' as const,
    isCustom: true,
  }));
  return [...PRESET_REMOTE_CATALOGS, ...custom];
}

export async function addCustomRemoteCatalog(
  input: AddRemoteCatalogInput
): Promise<RemoteCatalog> {
  if (!input || typeof input.repo !== 'string' || !input.repo.trim()) {
    throw new Error('GitHub repository URL or "owner/repo" is required.');
  }

  const candidate = buildAdHocCatalog(input.repo, {
    name: input.name,
    vendorName: input.vendorName,
    description: input.description,
    branch: input.branch,
    pathPrefix: input.pathPrefix,
  });

  const config = await loadConfig();
  const allExisting = [...PRESET_REMOTE_CATALOGS, ...config.customRemoteCatalogs];

  const isDuplicate = allExisting.some(
    (c) =>
      c.owner.toLowerCase() === candidate.owner.toLowerCase() &&
      c.repo.toLowerCase() === candidate.repo.toLowerCase() &&
      (c.pathPrefix ?? '').toLowerCase() === (candidate.pathPrefix ?? '').toLowerCase()
  );

  if (isDuplicate) {
    throw new Error(
      `Repository is already configured: ${candidate.owner}/${candidate.repo}${candidate.pathPrefix ? `/${candidate.pathPrefix}` : ''}`
    );
  }

  config.customRemoteCatalogs.push(candidate);
  await saveConfig(config);
  return candidate;
}

export async function removeCustomRemoteCatalog(catalogId: string): Promise<RemoteCatalog[]> {
  if (PRESET_REMOTE_CATALOGS.some((c) => c.id === catalogId)) {
    throw new Error(`Cannot remove built-in remote catalog: ${catalogId}`);
  }
  const config = await loadConfig();
  const before = config.customRemoteCatalogs.length;
  config.customRemoteCatalogs = config.customRemoteCatalogs.filter((c) => c.id !== catalogId);
  if (config.customRemoteCatalogs.length === before) {
    throw new Error(`Custom remote catalog not found: ${catalogId}`);
  }
  await saveConfig(config);
  return getAllRemoteCatalogs();
}
