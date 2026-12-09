import type { AgentSource, ScanResult } from '@shared/types';
import {
  Activity,
  Compass,
  FolderCog,
  Languages,
  Layers,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { SpikeMark } from './BrandMark';

export type NavView =
  | { type: 'matrix' }
  | { type: 'diagnostics' }
  | { type: 'explore' }
  | { type: 'agent'; agentGroup: string };

interface SidebarProps {
  scan: ScanResult | null;
  activeView: NavView;
  loading: boolean;
  onSelectView: (view: NavView) => void;
  onRefresh: () => void;
  onOpenSources: () => void;
}

export function Sidebar({
  scan,
  activeView,
  loading,
  onSelectView,
  onRefresh,
  onOpenSources,
}: SidebarProps) {
  const { lang, setLang, t, locale } = useI18n();
  const enabledSources = scan?.sources.filter((s) => s.enabled) ?? [];

  // Aggregate enabled sources by agentGroup
  const groupMap = new Map<
    string,
    {
      agentGroup: string;
      sources: AgentSource[];
      activeCount: number;
      disabledCount: number;
      isHub: boolean;
      exists: boolean;
    }
  >();

  for (const source of enabledSources) {
    const existing = groupMap.get(source.agentGroup);
    const insts = scan?.installations.filter((i) => i.sourceId === source.id) ?? [];
    const active = insts.filter((i) => !i.disabled).length;
    const disabled = insts.filter((i) => i.disabled).length;

    if (existing) {
      existing.sources.push(source);
      existing.activeCount += active;
      existing.disabledCount += disabled;
      existing.exists = existing.exists || source.exists;
    } else {
      groupMap.set(source.agentGroup, {
        agentGroup: source.agentGroup,
        sources: [source],
        activeCount: active,
        disabledCount: disabled,
        isHub: source.kind === 'hub',
        exists: source.exists,
      });
    }
  }

  const agentGroups = Array.from(groupMap.values());
  const issueCount = scan?.stats.issueCount ?? 0;

  return (
    <aside
      className="flex h-full w-[264px] shrink-0 flex-col border-r"
      style={{
        backgroundColor: 'var(--color-surface-soft)',
        borderColor: 'var(--color-hairline)',
      }}
    >
      {/* Brand Wordmark */}
      <div
        className="flex items-center justify-between border-b px-4 py-4"
        style={{ borderColor: 'var(--color-hairline)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: 'var(--color-surface-card)', color: 'var(--color-ink)' }}
          >
            <SpikeMark size={17} />
          </span>
          <div className="min-w-0">
            <div className="font-display text-[21px] leading-none tracking-[-0.02em]">
              Skill Atlas
            </div>
            <div className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--color-muted)' }}>
              {t.brandSubtitle}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
            title={t.langSwitchTooltip}
            aria-label={t.langSwitchTooltip}
            className="inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11.5px] font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--color-canvas)',
              borderColor: 'var(--color-hairline)',
              color: 'var(--color-ink)',
            }}
          >
            <Languages size={12.5} style={{ color: 'var(--color-primary)' }} />
            <span>{lang === 'zh' ? 'EN' : '中'}</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            title={t.refreshTooltip}
            aria-label={t.refreshTooltip}
            className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--color-canvas)',
              borderColor: 'var(--color-hairline)',
              color: 'var(--color-ink)',
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <div
          className="mb-1.5 px-2.5 text-[11px] font-medium uppercase tracking-[1.2px]"
          style={{ color: 'var(--color-muted-soft)' }}
        >
          {t.navGlobal}
        </div>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onSelectView({ type: 'matrix' })}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13.5px] font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor:
                activeView.type === 'matrix' ? 'var(--color-surface-card)' : 'transparent',
              color: activeView.type === 'matrix' ? 'var(--color-ink)' : 'var(--color-body)',
            }}
          >
            <span className="flex items-center gap-2.5">
              <Layers
                size={15}
                style={{
                  color:
                    activeView.type === 'matrix' ? 'var(--color-primary)' : 'var(--color-muted)',
                }}
              />
              {t.navCatalog}
            </span>
            <span
              className="rounded-full px-2 py-0.5 text-[11.5px]"
              style={{
                backgroundColor:
                  activeView.type === 'matrix'
                    ? 'var(--color-surface-cream-strong)'
                    : 'var(--color-surface-card)',
                color: 'var(--color-body-strong)',
              }}
            >
              {scan?.stats.uniqueSkillCount ?? 0}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectView({ type: 'diagnostics' })}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13.5px] font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor:
                activeView.type === 'diagnostics' ? 'var(--color-surface-card)' : 'transparent',
              color: activeView.type === 'diagnostics' ? 'var(--color-ink)' : 'var(--color-body)',
            }}
          >
            <span className="flex items-center gap-2.5">
              <ShieldAlert
                size={15}
                style={{
                  color:
                    issueCount > 0
                      ? 'var(--color-primary)'
                      : activeView.type === 'diagnostics'
                        ? 'var(--color-primary)'
                        : 'var(--color-muted)',
                }}
              />
              {t.navDiagnostics}
            </span>
            {issueCount > 0 ? (
              <span
                className="rounded-full px-2 py-0.5 text-[11.5px] font-medium"
                style={{
                  backgroundColor: 'var(--color-primary)',
                  color: 'var(--color-on-primary)',
                }}
              >
                {issueCount}
              </span>
            ) : (
              <span
                className="rounded-full px-2 py-0.5 text-[11.5px]"
                style={{ backgroundColor: '#e9f3ec', color: '#2f6d40' }}
              >
                {t.navHealthyBadge}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectView({ type: 'explore' })}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13.5px] font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor:
                activeView.type === 'explore' ? 'var(--color-surface-card)' : 'transparent',
              color: activeView.type === 'explore' ? 'var(--color-ink)' : 'var(--color-body)',
            }}
          >
            <span className="flex items-center gap-2.5">
              <Compass
                size={15}
                style={{
                  color:
                    activeView.type === 'explore' ? 'var(--color-primary)' : 'var(--color-muted)',
                }}
              />
              {t.navExplore}
            </span>
          </button>
        </div>

        {/* Agent Tools List */}
        <div
          className="mt-6 mb-1.5 flex items-center justify-between px-2.5 text-[11px] font-medium uppercase tracking-[1.2px]"
          style={{ color: 'var(--color-muted-soft)' }}
        >
          <span>{t.navAgents}</span>
          <span>{agentGroups.length}</span>
        </div>

        <div className="space-y-1">
          {agentGroups.map((item) => {
            const isActive =
              activeView.type === 'agent' && activeView.agentGroup === item.agentGroup;
            return (
              <button
                key={item.agentGroup}
                type="button"
                onClick={() => onSelectView({ type: 'agent', agentGroup: item.agentGroup })}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-[13.5px] font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: isActive ? 'var(--color-surface-card)' : 'transparent',
                  color: isActive ? 'var(--color-ink)' : 'var(--color-body)',
                  opacity: item.exists || item.activeCount > 0 || item.disabledCount > 0 ? 1 : 0.65,
                }}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {item.isHub ? (
                    <Sparkles
                      size={14}
                      className="shrink-0"
                      style={{ color: 'var(--color-primary)' }}
                    />
                  ) : (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: item.exists
                          ? 'var(--color-accent-teal)'
                          : 'var(--color-hairline)',
                      }}
                    />
                  )}
                  <span className="truncate">{item.agentGroup}</span>
                </span>
                <span className="ml-2 flex shrink-0 items-center gap-1">
                  {item.disabledCount > 0 && (
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[10.5px]"
                      style={{
                        backgroundColor: 'var(--color-hairline)',
                        color: 'var(--color-muted)',
                      }}
                      title={t.navDisabledCount(item.disabledCount)}
                    >
                      -{item.disabledCount}
                    </span>
                  )}
                  <span
                    className="rounded-full px-2 py-0.5 text-[11.5px]"
                    style={{
                      backgroundColor: isActive
                        ? 'var(--color-surface-cream-strong)'
                        : 'var(--color-surface-card)',
                      color: 'var(--color-body-strong)',
                    }}
                  >
                    {item.activeCount}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Footer / Sources Manager */}
      <div
        className="border-t p-3"
        style={{ borderColor: 'var(--color-hairline)' }}
      >
        <button
          type="button"
          onClick={onOpenSources}
          className="btn-secondary w-full justify-between"
        >
          <span className="flex items-center gap-2">
            <FolderCog size={14} style={{ color: 'var(--color-muted)' }} />
            {t.navSources}
          </span>
          <span className="text-[11.5px]" style={{ color: 'var(--color-muted)' }}>
            {enabledSources.length}/{scan?.sources.length ?? 0}
          </span>
        </button>
        {scan?.scannedAt && (
          <div
            className="mt-2 flex items-center justify-center gap-1.5 text-[11px]"
            style={{ color: 'var(--color-muted-soft)' }}
          >
            <Activity size={11} />
            {t.lastScan(new Date(scan.scannedAt).toLocaleTimeString(locale))}
          </div>
        )}
      </div>
    </aside>
  );
}
