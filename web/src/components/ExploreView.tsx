import type {
  ExploreSkillsResponse,
  RemoteCatalogResult,
  RemoteSkillSummary,
  ScanResult,
  VendorId,
} from '@shared/types';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { formatBytes } from './BrandMark';

interface ExploreViewProps {
  scan: ScanResult | null;
  selectedSkillId: string | null;
  refreshToken: number;
  onSelectSkill: (skill: RemoteSkillSummary) => void;
  onOpenInstall: (skill: RemoteSkillSummary) => void;
  onOpenAddRepo: () => void;
  onRemoveCustomRepo: (catalogId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

type VendorFilter = 'all' | VendorId;
type InstallStateFilter = 'all' | 'uninstalled' | 'installed';

const PAGE_SIZE = 60;
const TENCENT_SKILLHUB_URL = 'https://skillhub.tencent.com';

const BUILTIN_VENDORS: VendorId[] = ['github', 'anthropic', 'openai', 'google'];

export function ExploreView({
  scan,
  selectedSkillId,
  refreshToken,
  onSelectSkill,
  onOpenInstall,
  onOpenAddRepo,
  onRemoveCustomRepo,
  onNotify,
}: ExploreViewProps) {
  const { lang, t, locale } = useI18n();
  const [data, setData] = useState<ExploreSkillsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [vendorTab, setVendorTab] = useState<VendorFilter>('all');
  const [subCatalogId, setSubCatalogId] = useState<string>('all');
  const [installFilter, setInstallFilter] = useState<InstallStateFilter>('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [removingCatalogId, setRemovingCatalogId] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const fetchExplore = useCallback(
    async (forceRefresh = false, toastMessage?: string) => {
      if (forceRefresh) {
        setRefreshing(true);
      } else if (!hasLoadedRef.current) {
        setLoading(true);
      }
      setLoadError(null);
      try {
        const res = await api.exploreSkills({ refresh: forceRefresh });
        hasLoadedRef.current = true;
        setData(res);
        if (forceRefresh && toastMessage) {
          onNotify(toastMessage);
        }
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    fetchExplore(false);
  }, [fetchExplore, refreshToken]);

  // Reset pagination whenever filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [vendorTab, subCatalogId, installFilter, query]);

  // Build local installed lookup from live scan so badges update immediately
  const localInstalledMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    if (!scan) return map;
    for (const inst of scan.installations) {
      if (inst.disabled || inst.brokenSymlink) continue;
      const key = inst.folderName.toLowerCase();
      let set = map.get(key);
      if (!set) {
        set = new Set<string>();
        map.set(key, set);
      }
      set.add(inst.agentGroup);
    }
    return map;
  }, [scan]);

  // Merge live scan installation status into remote skill summaries
  const enrichedResults: RemoteCatalogResult[] = useMemo(() => {
    if (!data) return [];
    return data.results.map((res) => ({
      ...res,
      skills: res.skills.map((skill) => {
        const liveAgents = localInstalledMap.get(skill.folderName.toLowerCase());
        if (!liveAgents) return skill;
        const mergedAgents = Array.from(new Set([...skill.installedAgents, ...liveAgents]));
        return {
          ...skill,
          installedLocally: true,
          installedAgents: mergedAgents,
        };
      }),
    }));
  }, [data, localInstalledMap]);

  const customResults = useMemo(
    () => enrichedResults.filter((r) => r.catalog.vendor === 'custom' || r.catalog.isCustom),
    [enrichedResults]
  );

  // If custom tab is selected and all custom repos are removed, fall back to 'all'
  useEffect(() => {
    if (vendorTab === 'custom' && customResults.length === 0) {
      setVendorTab('all');
      setSubCatalogId('all');
    }
  }, [vendorTab, customResults.length]);

  const vendorCounts = useMemo(() => {
    const counts: Record<VendorFilter, number> = {
      all: 0,
      github: 0,
      anthropic: 0,
      openai: 0,
      google: 0,
      custom: 0,
    };
    for (const res of enrichedResults) {
      const count = res.skills.length;
      counts.all += count;
      const key: VendorId = res.catalog.isCustom ? 'custom' : res.catalog.vendor;
      counts[key] = (counts[key] ?? 0) + count;
    }
    return counts;
  }, [enrichedResults]);

  // Sub-catalogs for the active vendor (e.g. OpenAI has openai-plugins & openai-skills, or Custom Repos)
  const activeVendorResults = useMemo(() => {
    if (vendorTab === 'all') return enrichedResults;
    return enrichedResults.filter((r) =>
      vendorTab === 'custom'
        ? r.catalog.vendor === 'custom' || r.catalog.isCustom
        : r.catalog.vendor === vendorTab && !r.catalog.isCustom
    );
  }, [enrichedResults, vendorTab]);

  // Reset subCatalogId when switching vendor tabs
  const handleSelectVendor = (nextVendor: VendorFilter) => {
    setVendorTab(nextVendor);
    setSubCatalogId('all');
  };

  const catalogById = useMemo(() => {
    const map = new Map<string, RemoteCatalogResult>();
    for (const r of enrichedResults) {
      map.set(r.catalog.id, r);
    }
    return map;
  }, [enrichedResults]);

  const filteredSkills = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: RemoteSkillSummary[] = [];

    for (const res of activeVendorResults) {
      if (subCatalogId !== 'all' && res.catalog.id !== subCatalogId) continue;

      for (const skill of res.skills) {
        if (installFilter === 'installed' && !skill.installedLocally) continue;
        if (installFilter === 'uninstalled' && skill.installedLocally) continue;

        if (q) {
          const matches =
            skill.name.toLowerCase().includes(q) ||
            skill.folderName.toLowerCase().includes(q) ||
            skill.description.toLowerCase().includes(q) ||
            skill.vendorName.toLowerCase().includes(q) ||
            skill.catalogName.toLowerCase().includes(q) ||
            `${skill.owner}/${skill.repo}`.toLowerCase().includes(q) ||
            (skill.category?.toLowerCase().includes(q) ?? false);
          if (!matches) continue;
        }
        list.push(skill);
      }
    }

    return list;
  }, [activeVendorResults, subCatalogId, installFilter, query]);

  const visibleSkills = useMemo(
    () => filteredSkills.slice(0, visibleCount),
    [filteredSkills, visibleCount]
  );

  const failedCatalogs = useMemo(
    () => activeVendorResults.filter((r) => Boolean(r.error)),
    [activeVendorResults]
  );

  const vendorLabel = (vendor: VendorId): string => {
    switch (vendor) {
      case 'github':
        return t.exploreVendorGithub;
      case 'anthropic':
        return t.exploreVendorAnthropic;
      case 'openai':
        return t.exploreVendorOpenai;
      case 'google':
        return t.exploreVendorGoogle;
      case 'custom':
        return t.exploreVendorCustom;
    }
  };

  const handleRemoveCustom = async (catalogId: string) => {
    setRemovingCatalogId(catalogId);
    try {
      await onRemoveCustomRepo(catalogId);
      if (subCatalogId === catalogId) {
        setSubCatalogId('all');
      }
    } finally {
      setRemovingCatalogId(null);
    }
  };

  const activeCatalogMeta = useMemo(() => {
    if (subCatalogId !== 'all') {
      return catalogById.get(subCatalogId) ?? null;
    }
    if (vendorTab !== 'all' && activeVendorResults.length === 1) {
      return activeVendorResults[0];
    }
    return null;
  }, [subCatalogId, catalogById, vendorTab, activeVendorResults]);

  const showSubRepoPills =
    vendorTab !== 'all' && (activeVendorResults.length > 1 || vendorTab === 'custom');

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 pb-12">
      {/* Editorial Header + Top Right Actions */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-[280px] flex-1 flex-col gap-1">
          <div
            className="text-[12px] font-medium uppercase tracking-[1.4px]"
            style={{ color: 'var(--color-muted)' }}
          >
            {t.exploreEyebrow}
          </div>
          <h1 className="font-display text-[36px] leading-[1.12]">{t.exploreTitle}</h1>
          <p className="max-w-2xl text-[14.5px]" style={{ color: 'var(--color-muted)' }}>
            {t.exploreSubtitle}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {/* Prominent Tencent SkillHub External Link */}
          <a
            href={TENCENT_SKILLHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            title={t.exploreTencentTooltip}
            className="btn-secondary whitespace-nowrap no-underline"
            style={{
              backgroundColor: 'var(--color-surface-card)',
              borderColor: 'var(--color-hairline)',
              color: 'var(--color-ink)',
            }}
          >
            <ExternalLink size={14} style={{ color: 'var(--color-primary)' }} />
            <span>{t.exploreTencentLink}</span>
          </a>

          <button
            type="button"
            onClick={() => fetchExplore(true, t.toastRemoteRefreshed)}
            disabled={refreshing || loading}
            className="btn-secondary whitespace-nowrap"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? t.exploreRefreshingBtn : t.exploreRefreshBtn}</span>
          </button>

          <button type="button" onClick={onOpenAddRepo} className="btn-primary whitespace-nowrap">
            <Plus size={15} />
            <span>{t.exploreAddRepoBtn}</span>
          </button>
        </div>
      </header>

      {/* Vendor Filter Tabs */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleSelectVendor('all')}
            className="rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: vendorTab === 'all' ? 'var(--color-surface-card)' : 'transparent',
              color: vendorTab === 'all' ? 'var(--color-ink)' : 'var(--color-muted)',
            }}
          >
            {t.exploreVendorAll(vendorCounts.all)}
          </button>

          {BUILTIN_VENDORS.map((vendor) => {
            const active = vendorTab === vendor;
            const count = vendorCounts[vendor] ?? 0;
            return (
              <button
                key={vendor}
                type="button"
                onClick={() => handleSelectVendor(vendor)}
                className="rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--color-surface-card)' : 'transparent',
                  color: active ? 'var(--color-ink)' : 'var(--color-muted)',
                }}
              >
                {vendorLabel(vendor)} ({count})
              </button>
            );
          })}

          {customResults.length > 0 && (
            <button
              type="button"
              onClick={() => handleSelectVendor('custom')}
              className="rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor: vendorTab === 'custom' ? 'var(--color-surface-card)' : 'transparent',
                color: vendorTab === 'custom' ? 'var(--color-ink)' : 'var(--color-muted)',
              }}
            >
              {t.exploreVendorCustom} ({vendorCounts.custom})
            </button>
          )}
        </div>

        {/* Sub-repo pills (e.g. OpenAI Plugins vs OpenAI Skills, or Custom Repos with remove button) */}
        {showSubRepoPills && (
          <div className="flex flex-wrap items-center gap-2">
            {activeVendorResults.length > 1 && (
              <button
                type="button"
                onClick={() => setSubCatalogId('all')}
                className="rounded-full border px-3 py-1 text-[12px] font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    subCatalogId === 'all' ? 'var(--color-surface-dark)' : 'var(--color-canvas)',
                  borderColor:
                    subCatalogId === 'all' ? 'var(--color-surface-dark)' : 'var(--color-hairline)',
                  color: subCatalogId === 'all' ? 'var(--color-on-dark)' : 'var(--color-body)',
                }}
              >
                {t.exploreAllSubRepos(
                  activeVendorResults.reduce((acc, r) => acc + r.skills.length, 0)
                )}
              </button>
            )}

            {activeVendorResults.map((res) => {
              const active = subCatalogId === res.catalog.id;
              return (
                <div
                  key={res.catalog.id}
                  className="inline-flex items-center rounded-full border transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--color-surface-dark)' : 'var(--color-canvas)',
                    borderColor: active ? 'var(--color-surface-dark)' : 'var(--color-hairline)',
                    color: active ? 'var(--color-on-dark)' : 'var(--color-body)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setSubCatalogId(active ? 'all' : res.catalog.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-[12px] font-medium cursor-pointer"
                    style={{ color: 'inherit' }}
                  >
                    <span className="font-mono-code">
                      {res.catalog.owner}/{res.catalog.repo}
                    </span>
                    <span className="opacity-75">({res.skills.length})</span>
                    {res.catalog.archived && (
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[10px]"
                        style={{
                          backgroundColor: active ? 'var(--color-surface-dark-elevated)' : 'var(--color-surface-card)',
                          color: active ? 'var(--color-on-dark-soft)' : 'var(--color-muted)',
                        }}
                      >
                        {t.exploreArchivedBadge}
                      </span>
                    )}
                  </button>
                  {res.catalog.isCustom && (
                    <button
                      type="button"
                      disabled={removingCatalogId === res.catalog.id}
                      onClick={() => handleRemoveCustom(res.catalog.id)}
                      title={t.exploreRemoveCustomRepo}
                      aria-label={t.exploreRemoveCustomRepo}
                      className="mr-1.5 flex h-5 w-5 items-center justify-center rounded-full transition-colors cursor-pointer hover:opacity-100 opacity-75"
                      style={{
                        color: active ? 'var(--color-on-dark)' : 'var(--color-error)',
                      }}
                    >
                      <Trash2 size={11.5} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Search + Installed Filter + Meta Info */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-[380px]">
          <Search
            size={15}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
            style={{ color: 'var(--color-muted-soft)' }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.exploreSearchPlaceholder}
            className="input-warm w-full pl-9"
          />
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {/* Installed / Uninstalled segmented filter */}
          <div
            className="inline-flex shrink-0 items-center rounded-lg border p-0.5"
            style={{
              backgroundColor: 'var(--color-surface-soft)',
              borderColor: 'var(--color-hairline)',
            }}
          >
            {(
              [
                ['all', t.exploreFilterAll],
                ['uninstalled', t.exploreFilterUninstalled],
                ['installed', t.exploreFilterInstalled],
              ] as Array<[InstallStateFilter, string]>
            ).map(([id, label]) => {
              const active = installFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInstallFilter(id)}
                  className="whitespace-nowrap rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--color-canvas)' : 'transparent',
                    color: active ? 'var(--color-ink)' : 'var(--color-muted)',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Status & Cache Info Bar */}
      {data && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-[12px]"
          style={{
            backgroundColor: 'var(--color-surface-soft)',
            borderColor: 'var(--color-hairline-soft)',
            color: 'var(--color-muted)',
          }}
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-medium" style={{ color: 'var(--color-body-strong)' }}>
              {t.exploreShowingCount(visibleSkills.length, filteredSkills.length)}
            </span>

            {activeCatalogMeta && (
              <>
                <a
                  href={activeCatalogMeta.catalog.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono-code inline-flex items-center gap-1 hover:underline"
                  style={{ color: 'var(--color-primary)' }}
                >
                  {activeCatalogMeta.catalog.owner}/{activeCatalogMeta.catalog.repo}
                  <ExternalLink size={11} />
                </a>
                {activeCatalogMeta.fetchedAt && (
                  <span>
                    {t.exploreCatalogUpdated(
                      new Date(activeCatalogMeta.fetchedAt).toLocaleTimeString(locale)
                    )}
                  </span>
                )}
                <span
                  className="rounded-full px-2 py-0.5 text-[11px]"
                  style={{
                    backgroundColor: activeCatalogMeta.fromCache
                      ? 'var(--color-surface-card)'
                      : '#e6f4f1',
                    color: activeCatalogMeta.fromCache ? 'var(--color-body)' : '#266d60',
                  }}
                >
                  {activeCatalogMeta.fromCache ? t.exploreCachedBadge : t.exploreLiveBadge}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11.5px]">
            <Database size={12} style={{ color: 'var(--color-accent-teal)' }} />
            <span>
              {data.hasGitHubToken ? t.exploreTokenHintAuth : t.exploreTokenHintAnon}
            </span>
          </div>
        </div>
      )}

      {/* Custom Repos Management Strip when viewing All and custom repos exist */}
      {vendorTab === 'all' && customResults.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="font-medium" style={{ color: 'var(--color-muted)' }}>
            {t.exploreVendorCustom}:
          </span>
          {customResults.map((res) => (
            <span
              key={res.catalog.id}
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5"
              style={{
                backgroundColor: 'var(--color-surface-card)',
                borderColor: 'var(--color-hairline)',
                color: 'var(--color-ink)',
              }}
            >
              <span className="font-mono-code text-[11.5px]">
                {res.catalog.owner}/{res.catalog.repo}
              </span>
              <span style={{ color: 'var(--color-muted)' }}>({res.skills.length})</span>
              <button
                type="button"
                disabled={removingCatalogId === res.catalog.id}
                onClick={() => handleRemoveCustom(res.catalog.id)}
                title={t.exploreRemoveCustomRepo}
                aria-label={t.exploreRemoveCustomRepo}
                className="ml-0.5 cursor-pointer opacity-70 hover:opacity-100"
                style={{ color: 'var(--color-error)' }}
              >
                <Trash2 size={11.5} />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Partial Errors Banner */}
      {failedCatalogs.length > 0 && (
        <div
          className="rounded-xl border p-4 text-[13px]"
          style={{
            backgroundColor: '#f7ecd6',
            borderColor: 'rgba(212, 160, 23, 0.35)',
            color: '#6b4c09',
          }}
        >
          <div className="flex items-center gap-1.5 font-medium" style={{ color: '#8f640d' }}>
            <AlertTriangle size={14} />
            {t.explorePartialErrorTitle}
          </div>
          <ul className="mt-1.5 space-y-1 text-[12.5px]">
            {failedCatalogs.map((r) => (
              <li key={r.catalog.id}>
                <span className="font-mono-code font-medium">
                  {r.catalog.owner}/{r.catalog.repo}
                </span>
                : {r.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Fatal Load Error */}
      {loadError && !data && (
        <div
          className="rounded-xl border p-6"
          style={{
            backgroundColor: '#fae8e6',
            borderColor: 'rgba(198,69,69,0.35)',
            color: '#a83333',
          }}
        >
          <div className="font-display text-[22px]">{t.explorePartialErrorTitle}</div>
          <p className="mt-1 text-[13.5px]">{loadError}</p>
          <button
            type="button"
            onClick={() => fetchExplore(false)}
            className="btn-secondary btn-sm mt-3"
          >
            {t.appRetry}
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && !data && (
        <div
          className="rounded-xl border py-16 text-center"
          style={{
            backgroundColor: 'var(--color-surface-soft)',
            borderColor: 'var(--color-hairline)',
          }}
        >
          <div className="font-display text-[24px]">{t.exploreLoadingTitle}</div>
          <p className="mt-1 text-[13.5px]" style={{ color: 'var(--color-muted)' }}>
            {t.exploreLoadingDesc}
          </p>
        </div>
      )}

      {/* Empty State */}
      {!loading && data && filteredSkills.length === 0 && (
        <div
          className="rounded-xl border py-14 text-center"
          style={{
            backgroundColor: 'var(--color-surface-soft)',
            borderColor: 'var(--color-hairline)',
          }}
        >
          <div className="font-display text-[22px]">{t.exploreEmptyTitle}</div>
          <p className="mt-1 text-[13.5px]" style={{ color: 'var(--color-muted)' }}>
            {t.exploreEmptyDesc}
          </p>
        </div>
      )}

      {/* Skill List Rows */}
      {visibleSkills.length > 0 && (
        <div
          className="divide-y overflow-hidden rounded-xl border"
          style={{
            backgroundColor: 'var(--color-canvas)',
            borderColor: 'var(--color-hairline)',
          }}
        >
          {visibleSkills.map((skill) => {
            const isSelected = skill.id === selectedSkillId;
            const catalogMeta = catalogById.get(skill.catalogId)?.catalog;
            const agentListText = skill.installedAgents.join(lang === 'zh' ? '、' : ', ');

            return (
              <div
                key={skill.id}
                onClick={() => onSelectSkill(skill)}
                className="group flex cursor-pointer flex-col gap-3 px-5 py-4 transition-colors md:flex-row md:items-start md:justify-between"
                style={{
                  backgroundColor: isSelected ? 'var(--color-surface-soft)' : 'var(--color-canvas)',
                  borderColor: 'var(--color-hairline-soft)',
                }}
              >
                {/* Left Info */}
                <div className="min-w-0 flex-1 pr-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="font-mono-code text-[14.5px] font-medium"
                      style={{ color: 'var(--color-ink)' }}
                    >
                      {skill.name || skill.folderName}
                    </span>

                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11.5px] font-medium"
                      style={{
                        backgroundColor: 'var(--color-surface-card)',
                        color: 'var(--color-body-strong)',
                      }}
                    >
                      {skill.vendorName}
                    </span>

                    {skill.category && (
                      <span
                        className="font-mono-code rounded-full px-2 py-0.5 text-[11px]"
                        style={{
                          backgroundColor: 'var(--color-surface-soft)',
                          color: 'var(--color-muted)',
                        }}
                      >
                        {skill.category}
                      </span>
                    )}

                    {catalogMeta?.archived && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10.5px]"
                        style={{
                          backgroundColor: 'var(--color-hairline-soft)',
                          color: 'var(--color-muted)',
                        }}
                      >
                        {t.exploreArchivedBadge}
                      </span>
                    )}

                    {skill.installedLocally && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium"
                        style={{ backgroundColor: '#e9f3ec', color: '#2f6d40' }}
                      >
                        <CheckCircle2 size={11.5} style={{ color: 'var(--color-success)' }} />
                        {agentListText
                          ? t.exploreInstalledWithAgents(agentListText)
                          : t.exploreInstalledBadge}
                      </span>
                    )}
                  </div>

                  <p
                    className="mt-1.5 line-clamp-2 text-[13.5px] leading-[1.55]"
                    style={{ color: 'var(--color-muted)' }}
                  >
                    {skill.description || t.exploreNoDescription}
                  </p>

                  <div
                    className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px]"
                    style={{ color: 'var(--color-muted-soft)' }}
                  >
                    <span className="font-mono-code">
                      {skill.owner}/{skill.repo}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileCode2 size={11.5} />
                      {t.filesCount(skill.fileCount)} · {formatBytes(skill.totalSizeBytes)}
                    </span>
                  </div>
                </div>

                {/* Right Quick Action */}
                <div className="flex shrink-0 items-center gap-2 self-start pt-0.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenInstall(skill);
                    }}
                    className="btn-secondary btn-sm opacity-90 group-hover:opacity-100"
                  >
                    <Download size={13} />
                    {skill.installedLocally ? t.exploreReinstallBtn : t.exploreInstallBtn}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Load More Button */}
      {filteredSkills.length > visibleCount && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
            className="btn-secondary"
          >
            {t.exploreShowMore(filteredSkills.length - visibleCount)}
          </button>
        </div>
      )}
    </div>
  );
}
