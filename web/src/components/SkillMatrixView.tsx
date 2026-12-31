import type { GroupStatus, ScanResult, SkillInstallation, UnifiedSkillGroup } from '@shared/types';
import {
  UNUSED_DAY_PRESETS,
  type UnusedThresholdOption,
  compareGroupsByStaleness,
  isBuiltinOnlyGroup,
  matchesUnusedGroup,
} from '@shared/usage';
import {
  Clock,
  EyeOff,
  FolderOpen,
  Link2,
  Lock,
  Search,
  Share2,
  Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { StatusPill } from './BrandMark';
import { OverviewStats } from './OverviewStats';

interface SkillMatrixViewProps {
  scan: ScanResult;
  selectedInstallId: string | null;
  onSelectInstallation: (inst: SkillInstallation) => void;
  onOpenSync: (inst: SkillInstallation) => void;
  onToggleSkill: (inst: SkillInstallation, enable: boolean) => Promise<void>;
  onJumpDiagnostics: () => void;
}

type FilterTab = 'all' | 'issues' | 'unused' | 'hub' | 'agent-only' | 'builtin';

export function SkillMatrixView({
  scan,
  selectedInstallId,
  onSelectInstallation,
  onOpenSync,
  onToggleSkill,
  onJumpDiagnostics,
}: SkillMatrixViewProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<FilterTab>('all');
  const [unusedThreshold, setUnusedThreshold] = useState<UnusedThresholdOption>('30');
  const [includePluginsInUnused, setIncludePluginsInUnused] = useState(false);
  const [busyDisableId, setBusyDisableId] = useState<string | null>(null);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = scan.groups.filter((group) => {
      if (tab === 'issues') {
        if (group.status === 'healthy') return false;
      } else if (tab === 'unused') {
        if (
          !matchesUnusedGroup(group, {
            threshold: unusedThreshold,
            includePlugins: includePluginsInUnused,
          })
        ) {
          return false;
        }
      } else if (tab === 'hub') {
        if (!group.hasHubCopy) return false;
      } else if (tab === 'agent-only') {
        const hasNonBuiltin = group.installations.some((i) => i.sourceKind !== 'builtin');
        if (group.hasHubCopy || !hasNonBuiltin) return false;
      } else if (tab === 'builtin') {
        if (!group.installations.some((i) => i.sourceKind === 'builtin' || i.sourceKind === 'plugin')) {
          return false;
        }
      }

      if (!q) return true;
      if (group.displayName.toLowerCase().includes(q)) return true;
      if (group.description.toLowerCase().includes(q)) return true;
      return group.installations.some(
        (i) =>
          i.agentGroup.toLowerCase().includes(q) ||
          i.sourceName.toLowerCase().includes(q) ||
          i.folderName.toLowerCase().includes(q)
      );
    });

    if (tab === 'unused') {
      return [...list].sort(compareGroupsByStaleness);
    }
    return list;
  }, [scan.groups, query, tab, unusedThreshold, includePluginsInUnused]);

  const counts = useMemo(() => {
    let issues = 0;
    let unused = 0;
    let hub = 0;
    let agentOnly = 0;
    let builtin = 0;
    for (const g of scan.groups) {
      if (g.status !== 'healthy') issues++;
      if (
        matchesUnusedGroup(g, {
          threshold: unusedThreshold,
          includePlugins: includePluginsInUnused,
        })
      ) {
        unused++;
      }
      if (g.hasHubCopy) hub++;
      if (!g.hasHubCopy && g.installations.some((i) => i.sourceKind !== 'builtin')) agentOnly++;
      if (g.installations.some((i) => i.sourceKind === 'builtin' || i.sourceKind === 'plugin')) {
        builtin++;
      }
    }
    return { all: scan.groups.length, issues, unused, hub, agentOnly, builtin };
  }, [scan.groups, unusedThreshold, includePluginsInUnused]);

  const currentThresholdLabel =
    unusedThreshold === 'never'
      ? t.unusedPresetNever
      : t.unusedPresetDays(Number.parseInt(unusedThreshold, 10));

  const handleQuickDisable = async (inst: SkillInstallation) => {
    setBusyDisableId(inst.id);
    try {
      await onToggleSkill(inst, false);
    } finally {
      setBusyDisableId(null);
    }
  };

  const pickPrimaryInstallation = (group: UnifiedSkillGroup): SkillInstallation => {
    return (
      group.installations.find((i) => i.sourceKind === 'hub' && !i.disabled) ??
      group.installations.find((i) => !i.disabled && !i.readonly) ??
      group.installations[0]
    );
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 pb-12">
      {/* Header */}
      <header className="flex flex-col gap-1">
        <div
          className="text-[12px] font-medium uppercase tracking-[1.4px]"
          style={{ color: 'var(--color-muted)' }}
        >
          {t.catalogEyebrow}
        </div>
        <h1 className="font-display text-[36px] leading-[1.12]">{t.catalogTitle}</h1>
        <p className="max-w-2xl text-[14.5px]" style={{ color: 'var(--color-muted)' }}>
          {t.catalogSubtitle}
        </p>
      </header>

      {/* Stat Cards */}
      <OverviewStats stats={scan.stats} onJumpDiagnostics={onJumpDiagnostics} />

      {/* Search + Category Tabs */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', t.tabAll(counts.all)],
              ['issues', t.tabIssues(counts.issues)],
              ['unused', t.tabUnused(counts.unused)],
              ['hub', t.tabHub(counts.hub)],
              ['agent-only', t.tabAgentOnly(counts.agentOnly)],
              ['builtin', t.tabBuiltin(counts.builtin)],
            ] as Array<[FilterTab, string]>
          ).map(([id, label]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--color-surface-card)' : 'transparent',
                  color: active ? 'var(--color-ink)' : 'var(--color-muted)',
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-[300px]">
          <Search
            size={15}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
            style={{ color: 'var(--color-muted-soft)' }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchCatalogPlaceholder}
            className="input-warm w-full pl-9"
          />
        </div>
      </div>

      {/* Unused Filter Controls */}
      {tab === 'unused' && (
        <div
          className="space-y-2.5 rounded-xl border px-4 py-3 text-[12.5px]"
          style={{
            backgroundColor: 'var(--color-surface-soft)',
            borderColor: 'var(--color-hairline-soft)',
            color: 'var(--color-muted)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="mr-1 inline-flex items-center gap-1.5 font-medium"
                style={{ color: 'var(--color-body-strong)' }}
              >
                <Clock size={13} style={{ color: 'var(--color-primary)' }} />
                {t.unusedThresholdLabel}
              </span>
              {UNUSED_DAY_PRESETS.map((days) => {
                const value = String(days) as UnusedThresholdOption;
                const active = unusedThreshold === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setUnusedThreshold(value)}
                    className="rounded-full px-3 py-1 text-[12px] font-medium transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? 'var(--color-surface-dark)'
                        : 'var(--color-surface-card)',
                      color: active ? 'var(--color-on-dark)' : 'var(--color-body)',
                    }}
                  >
                    {t.unusedPresetDays(days)}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setUnusedThreshold('never')}
                className="rounded-full px-3 py-1 text-[12px] font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    unusedThreshold === 'never'
                      ? 'var(--color-surface-dark)'
                      : 'var(--color-surface-card)',
                  color:
                    unusedThreshold === 'never' ? 'var(--color-on-dark)' : 'var(--color-body)',
                }}
              >
                {t.unusedPresetNever}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includePluginsInUnused}
                  onChange={(e) => setIncludePluginsInUnused(e.target.checked)}
                  style={{ accentColor: 'var(--color-primary)' }}
                />
                <span className="font-medium" style={{ color: 'var(--color-ink)' }}>
                  {t.unusedIncludePlugins}
                </span>
              </label>
              <span className="text-[12px]" style={{ color: 'var(--color-muted-soft)' }}>
                {t.unusedExcludedNote}
              </span>
            </div>
          </div>

          <div className="text-[11.5px]" style={{ color: 'var(--color-muted-soft)' }}>
            {scan.usageCoverage && scan.usageCoverage.scannedLogFiles > 0
              ? t.unusedCoverageHint(
                  scan.usageCoverage.scannedAgents.join(', '),
                  scan.usageCoverage.scannedLogFiles
                )
              : t.unusedNoLogsHint}
          </div>
        </div>
      )}

      {/* Legend */}
      <div
        className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl border px-4 py-2.5 text-[12px]"
        style={{
          backgroundColor: 'var(--color-surface-soft)',
          borderColor: 'var(--color-hairline-soft)',
          color: 'var(--color-muted)',
        }}
      >
        <span className="font-medium" style={{ color: 'var(--color-body-strong)' }}>
          {t.legendLabel}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Sparkles size={12} style={{ color: 'var(--color-primary)' }} />
          {t.legendHub}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Link2 size={12} style={{ color: 'var(--color-accent-teal)' }} />
          {t.legendSymlink}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <FolderOpen size={12} style={{ color: 'var(--color-body-strong)' }} />
          {t.legendDirectory}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Lock size={12} style={{ color: 'var(--color-muted-soft)' }} />
          {t.legendReadonly}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <EyeOff size={12} style={{ color: 'var(--color-muted-soft)' }} />
          {t.legendDisabled}
        </span>
      </div>

      {/* Unified Skill Rows */}
      {filteredGroups.length === 0 ? (
        <div
          className="rounded-xl border py-14 text-center"
          style={{
            backgroundColor: 'var(--color-surface-soft)',
            borderColor: 'var(--color-hairline)',
          }}
        >
          <div className="font-display text-[22px]">
            {tab === 'unused' ? t.emptyUnusedTitle : t.emptyCatalogTitle}
          </div>
          <p className="mt-1 text-[13.5px]" style={{ color: 'var(--color-muted)' }}>
            {tab === 'unused'
              ? t.emptyUnusedDesc(currentThresholdLabel)
              : t.emptyCatalogDesc}
          </p>
        </div>
      ) : (
        <div
          className="divide-y overflow-hidden rounded-xl border"
          style={{
            backgroundColor: 'var(--color-canvas)',
            borderColor: 'var(--color-hairline)',
          }}
        >
          {filteredGroups.map((group) => {
            const primary = pickPrimaryInstallation(group);
            const isSelected = group.installations.some((i) => i.id === selectedInstallId);
            const builtinOnly = isBuiltinOnlyGroup(group);
            const isStaleMatch =
              !builtinOnly &&
              matchesUnusedGroup(group, {
                threshold: unusedThreshold,
                includePlugins: true,
              });
            const isFreshToday =
              group.usage.source === 'log' && group.usage.idleDays === 0;
            const usagePillText =
              group.usage.source === 'log'
                ? group.usage.idleDays === 0
                  ? t.usageToday(group.usage.usageCount)
                  : t.usageDaysAgo(group.usage.idleDays ?? 0, group.usage.usageCount)
                : group.usage.idleDays !== null
                  ? t.usageNeverWithAge(group.usage.idleDays)
                  : t.usageNeverShort;
            const activeWritable = group.installations.filter(
              (i) => !i.readonly && !i.disabled
            );
            const showQuickDisable = tab === 'unused' && activeWritable.length === 1;

            return (
              <div
                key={group.key}
                onClick={() => onSelectInstallation(primary)}
                className="group flex cursor-pointer flex-col gap-3 px-5 py-4 transition-colors md:flex-row md:items-start md:justify-between"
                style={{
                  backgroundColor: isSelected ? 'var(--color-surface-soft)' : 'var(--color-canvas)',
                  borderColor: 'var(--color-hairline-soft)',
                }}
              >
                {/* Left Info */}
                <div className="min-w-0 flex-1 pr-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className="font-mono-code text-[14.5px] font-medium"
                      style={{ color: 'var(--color-ink)' }}
                    >
                      {group.displayName}
                    </span>
                    <StatusPill status={group.status as GroupStatus} />
                    {!builtinOnly && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium"
                        style={{
                          backgroundColor:
                            isStaleMatch ||
                            (group.usage.idleDays !== null && group.usage.idleDays >= 30)
                              ? '#f7ecd6'
                              : isFreshToday
                                ? '#e9f3ec'
                                : 'var(--color-surface-card)',
                          color:
                            isStaleMatch ||
                            (group.usage.idleDays !== null && group.usage.idleDays >= 30)
                              ? '#8f640d'
                              : isFreshToday
                                ? '#2f6d40'
                                : 'var(--color-muted)',
                        }}
                      >
                        <Clock size={11} />
                        {usagePillText}
                      </span>
                    )}
                    {group.uniqueRealPaths.length > 1 && (
                      <span
                        className="text-[11.5px]"
                        style={{ color: 'var(--color-muted)' }}
                      >
                        {t.distinctDirs(group.uniqueRealPaths.length)}
                      </span>
                    )}
                  </div>

                  <p
                    className="mt-1.5 line-clamp-2 text-[13.5px] leading-[1.55]"
                    style={{ color: 'var(--color-muted)' }}
                  >
                    {group.description || t.noDescription}
                  </p>

                  {/* Agent Installation Capsules */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {group.installations.map((inst) => {
                      const activePill = inst.id === selectedInstallId;
                      return (
                        <button
                          key={inst.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectInstallation(inst);
                          }}
                          title={`${inst.sourceName} · ${inst.entryPath}`}
                          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium transition-colors cursor-pointer"
                          style={{
                            backgroundColor: activePill
                              ? 'var(--color-surface-dark)'
                              : inst.disabled
                                ? 'transparent'
                                : inst.sourceKind === 'hub'
                                  ? '#f7ebe6'
                                  : 'var(--color-surface-card)',
                            borderColor: activePill
                              ? 'var(--color-surface-dark)'
                              : inst.brokenSymlink
                                ? 'var(--color-error)'
                                : inst.disabled
                                  ? 'var(--color-hairline)'
                                  : 'transparent',
                            borderStyle: inst.disabled ? 'dashed' : 'solid',
                            color: activePill
                              ? 'var(--color-on-dark)'
                              : inst.disabled
                                ? 'var(--color-muted-soft)'
                                : 'var(--color-ink)',
                          }}
                        >
                          {inst.disabled ? (
                            <EyeOff size={11} />
                          ) : inst.sourceKind === 'hub' ? (
                            <Sparkles
                              size={11}
                              style={{ color: 'var(--color-primary)' }}
                            />
                          ) : inst.isSymlink ? (
                            <Link2
                              size={11}
                              style={{
                                color: inst.brokenSymlink
                                  ? 'var(--color-error)'
                                  : 'var(--color-accent-teal)',
                              }}
                            />
                          ) : inst.readonly ? (
                            <Lock size={11} style={{ color: 'var(--color-muted-soft)' }} />
                          ) : (
                            <FolderOpen size={11} />
                          )}
                          <span>
                            {inst.sourceKind === 'hub'
                              ? '~/.agents'
                              : inst.sourceKind === 'plugin'
                                ? `${inst.agentGroup} Plugin`
                                : inst.sourceKind === 'builtin'
                                  ? `${inst.agentGroup} Built-in`
                                  : inst.agentGroup}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right Quick Action */}
                <div className="flex shrink-0 items-center gap-2 self-start pt-0.5">
                  {showQuickDisable && (
                    <button
                      type="button"
                      disabled={busyDisableId === activeWritable[0].id}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleQuickDisable(activeWritable[0]);
                      }}
                      className="btn-secondary btn-sm opacity-90 group-hover:opacity-100"
                    >
                      <EyeOff size={13} />
                      {t.actionDisable}
                    </button>
                  )}
                  {!primary.brokenSymlink && primary.hasSkillMd && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenSync(primary);
                      }}
                      className="btn-secondary btn-sm opacity-90 group-hover:opacity-100"
                    >
                      <Share2 size={13} />
                      {t.actionSync}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
