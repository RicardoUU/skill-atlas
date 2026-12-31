import type { SkillInstallation, SkillUsageInfo, UnifiedSkillGroup } from './types.js';

export const UNUSED_DAY_PRESETS = [7, 14, 30, 60, 90] as const;

export type UnusedThresholdOption = '7' | '14' | '30' | '60' | '90' | 'never';

export type ParsedUnusedFilter = { mode: 'days'; days: number } | { mode: 'never' };

const MS_PER_DAY = 86_400_000;

export function pickLatestIso(a: string | null, b: string | null): string | null {
  const ta = a ? Date.parse(a) : Number.NaN;
  const tb = b ? Date.parse(b) : Number.NaN;
  const validA = Number.isFinite(ta) && ta > 0;
  const validB = Number.isFinite(tb) && tb > 0;
  if (validA && validB) return ta >= tb ? a : b;
  if (validA) return a;
  if (validB) return b;
  return null;
}

export function computeIdleDays(isoTimestamp: string | null, nowMs = Date.now()): number | null {
  if (!isoTimestamp) return null;
  const ts = Date.parse(isoTimestamp);
  if (!Number.isFinite(ts) || ts <= 0) return null;
  return Math.max(0, Math.floor((nowMs - ts) / MS_PER_DAY));
}

export function createEmptyUsageInfo(
  installedAt: string | null = null,
  updatedAt: string | null = null,
  nowMs = Date.now()
): SkillUsageInfo {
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

export function isBuiltinOnlyGroup(group: UnifiedSkillGroup): boolean {
  return (
    group.installations.length > 0 &&
    group.installations.every((i) => i.sourceKind === 'builtin')
  );
}

export function isPluginOrBuiltinOnlyGroup(group: UnifiedSkillGroup): boolean {
  return (
    group.installations.length > 0 &&
    group.installations.every((i) => i.sourceKind === 'builtin' || i.sourceKind === 'plugin')
  );
}

function normalizeThreshold(
  threshold: UnusedThresholdOption | ParsedUnusedFilter | number
): ParsedUnusedFilter {
  if (typeof threshold === 'object') return threshold;
  if (typeof threshold === 'number') return { mode: 'days', days: threshold };
  if (threshold === 'never') return { mode: 'never' };
  const parsed = Number.parseInt(threshold, 10);
  return { mode: 'days', days: Number.isFinite(parsed) && parsed > 0 ? parsed : 30 };
}

export function matchesUnusedUsage(
  usage: SkillUsageInfo,
  filter: ParsedUnusedFilter,
  nowMs?: number
): boolean {
  if (filter.mode === 'never') {
    return usage.usageCount === 0;
  }
  const ref = usage.lastUsedAt ?? usage.effectiveLastActivityAt;
  const days = nowMs !== undefined ? computeIdleDays(ref, nowMs) : usage.idleDays;
  return days !== null && days >= filter.days;
}

export function matchesUnusedGroup(
  group: UnifiedSkillGroup,
  opts: {
    threshold: UnusedThresholdOption | ParsedUnusedFilter | number;
    includePlugins?: boolean;
    nowMs?: number;
  }
): boolean {
  if (isBuiltinOnlyGroup(group)) return false;
  if (!opts.includePlugins && isPluginOrBuiltinOnlyGroup(group)) return false;
  return matchesUnusedUsage(group.usage, normalizeThreshold(opts.threshold), opts.nowMs);
}

export function matchesUnusedInstallation(
  inst: SkillInstallation,
  opts: {
    filter: ParsedUnusedFilter;
    includePlugins?: boolean;
    nowMs?: number;
  }
): boolean {
  if (inst.sourceKind === 'builtin') return false;
  if (!opts.includePlugins && inst.sourceKind === 'plugin') return false;
  return matchesUnusedUsage(inst.usage, opts.filter, opts.nowMs);
}

export function compareGroupsByStaleness(a: UnifiedSkillGroup, b: UnifiedSkillGroup): number {
  const idleDiff = (b.usage.idleDays ?? -1) - (a.usage.idleDays ?? -1);
  if (idleDiff !== 0) return idleDiff;

  const aNever = a.usage.usageCount === 0;
  const bNever = b.usage.usageCount === 0;
  if (aNever !== bNever) return aNever ? -1 : 1;

  if (a.usage.usageCount !== b.usage.usageCount) {
    return a.usage.usageCount - b.usage.usageCount;
  }

  return a.displayName.localeCompare(b.displayName);
}

export function parseUnusedDurationArg(input: string | boolean): ParsedUnusedFilter {
  if (input === true) {
    return { mode: 'days', days: 30 };
  }
  const raw = String(input).trim().toLowerCase();
  if (raw === 'never') {
    return { mode: 'never' };
  }
  const match = raw.match(/^(\d+)\s*(d|day|days|w|week|weeks|m|mo|month|months)?$/i);
  if (!match) {
    throw new Error(
      `Invalid --unused duration "${input}". Expected e.g. 7d, 14d, 30d, 60d, 90d, 2w, 3m, or never.`
    );
  }
  const amount = Number.parseInt(match[1], 10);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(
      `Invalid --unused duration "${input}". Expected e.g. 7d, 14d, 30d, 60d, 90d, 2w, 3m, or never.`
    );
  }
  const unit = (match[2] ?? 'd').toLowerCase();
  if (unit === 'w' || unit === 'week' || unit === 'weeks') {
    return { mode: 'days', days: amount * 7 };
  }
  if (unit === 'm' || unit === 'mo' || unit === 'month' || unit === 'months') {
    return { mode: 'days', days: amount * 30 };
  }
  return { mode: 'days', days: amount };
}
