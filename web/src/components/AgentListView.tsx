import type { ScanResult, SkillInstallation } from '@shared/types';
import {
  AlertCircle,
  Clock,
  Eye,
  EyeOff,
  FolderOpen,
  Link2,
  Lock,
  Search,
  Share2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { formatBytes, formatRelativeDate } from './BrandMark';

interface AgentListViewProps {
  scan: ScanResult;
  agentGroup: string;
  selectedInstallId: string | null;
  onSelectInstallation: (inst: SkillInstallation) => void;
  onToggleSkill: (inst: SkillInstallation, enable: boolean) => Promise<void>;
  onOpenSync: (inst: SkillInstallation) => void;
}

export function AgentListView({
  scan,
  agentGroup,
  selectedInstallId,
  onSelectInstallation,
  onToggleSkill,
  onOpenSync,
}: AgentListViewProps) {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const groupSources = useMemo(
    () => scan.sources.filter((s) => s.enabled && s.agentGroup === agentGroup),
    [scan.sources, agentGroup]
  );

  const allInstallations = useMemo(() => {
    const sourceIds = new Set(groupSources.map((s) => s.id));
    const q = query.trim().toLowerCase();
    return scan.installations
      .filter((i) => sourceIds.has(i.sourceId))
      .filter((i) => {
        if (!q) return true;
        const name = (i.frontmatter.name || i.folderName).toLowerCase();
        const desc = (i.frontmatter.description || '').toLowerCase();
        return name.includes(q) || desc.includes(q) || i.folderName.toLowerCase().includes(q);
      });
  }, [scan.installations, groupSources, query]);

  const userActive = allInstallations.filter((i) => !i.readonly && !i.disabled);
  const userDisabled = allInstallations.filter((i) => !i.readonly && i.disabled);
  const readonlyItems = allInstallations.filter((i) => i.readonly);

  const handleToggle = async (inst: SkillInstallation, enable: boolean) => {
    setBusyId(inst.id);
    try {
      await onToggleSkill(inst, enable);
    } finally {
      setBusyId(null);
    }
  };

  const renderRows = (items: SkillInstallation[], emptyText: string) => {
    if (items.length === 0) {
      return (
        <div
          className="rounded-xl border px-5 py-8 text-center text-[13.5px]"
          style={{
            backgroundColor: 'var(--color-surface-soft)',
            borderColor: 'var(--color-hairline-soft)',
            color: 'var(--color-muted)',
          }}
        >
          {emptyText}
        </div>
      );
    }

    return (
      <div
        className="divide-y overflow-hidden rounded-xl border"
        style={{
          backgroundColor: 'var(--color-canvas)',
          borderColor: 'var(--color-hairline)',
        }}
      >
        {items.map((inst) => {
          const isSelected = inst.id === selectedInstallId;
          const displayName =
            (typeof inst.frontmatter.name === 'string' && inst.frontmatter.name.trim()) ||
            inst.folderName;
          const hasIssues = inst.issues.length > 0;

          return (
            <div
              key={inst.id}
              onClick={() => onSelectInstallation(inst)}
              className="flex cursor-pointer flex-col gap-3 px-5 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between"
              style={{
                backgroundColor: isSelected ? 'var(--color-surface-soft)' : 'var(--color-canvas)',
                borderColor: 'var(--color-hairline-soft)',
                opacity: inst.disabled ? 0.72 : 1,
              }}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="font-mono-code text-[14px] font-medium"
                    style={{ color: 'var(--color-ink)' }}
                  >
                    {displayName}
                  </span>

                  {inst.isSymlink ? (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px]"
                      style={{
                        backgroundColor: inst.brokenSymlink ? '#fae8e6' : '#e6f4f1',
                        color: inst.brokenSymlink ? '#a83333' : '#266d60',
                      }}
                    >
                      <Link2 size={11} />
                      {inst.brokenSymlink ? t.badgeBrokenLink : t.badgeSymlink}
                    </span>
                  ) : inst.readonly ? (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px]"
                      style={{
                        backgroundColor: 'var(--color-surface-card)',
                        color: 'var(--color-muted)',
                      }}
                    >
                      <Lock size={11} />
                      {inst.pluginName ? t.badgePlugin(inst.pluginName) : t.badgeBuiltin}
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px]"
                      style={{
                        backgroundColor: 'var(--color-surface-card)',
                        color: 'var(--color-body-strong)',
                      }}
                    >
                      <FolderOpen size={11} />
                      {t.badgeDirectory}
                    </span>
                  )}

                  {hasIssues && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px]"
                      style={{ backgroundColor: '#f7ecd6', color: '#8f640d' }}
                    >
                      <AlertCircle size={11} />
                      {t.badgeIssuesCount(inst.issues.length)}
                    </span>
                  )}
                </div>

                <p
                  className="mt-1 line-clamp-1 text-[13px]"
                  style={{ color: 'var(--color-muted)' }}
                >
                  {typeof inst.frontmatter.description === 'string' && inst.frontmatter.description
                    ? inst.frontmatter.description
                    : inst.brokenSymlink
                      ? t.brokenTargetDesc(inst.symlinkTarget)
                      : t.noDescription}
                </p>

                <div
                  className="mt-1.5 flex flex-wrap items-center gap-3 text-[11.5px]"
                  style={{ color: 'var(--color-muted-soft)' }}
                >
                  {inst.isSymlink && inst.symlinkTarget && (
                    <span className="font-mono-code truncate max-w-[360px]">
                      → {inst.symlinkTarget}
                    </span>
                  )}
                  <span>{t.filesCount(inst.fileCount)}</span>
                  <span>{formatBytes(inst.totalSizeBytes)}</span>
                  <span>{t.updatedAt(formatRelativeDate(inst.updatedAt, locale))}</span>
                  {inst.sourceKind !== 'builtin' && (
                    <span className="inline-flex items-center gap-1">
                      <Clock size={11} />
                      {inst.usage.source === 'log'
                        ? inst.usage.idleDays === 0
                          ? t.usageToday(inst.usage.usageCount)
                          : t.usageDaysAgo(inst.usage.idleDays ?? 0, inst.usage.usageCount)
                        : t.usageNeverShort}
                    </span>
                  )}
                </div>
              </div>

              <div
                className="flex shrink-0 items-center gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                {!inst.disabled && !inst.brokenSymlink && inst.hasSkillMd && (
                  <button
                    type="button"
                    onClick={() => onOpenSync(inst)}
                    className="btn-secondary btn-sm"
                  >
                    <Share2 size={12.5} />
                    {t.actionSync}
                  </button>
                )}

                {!inst.readonly && (
                  <button
                    type="button"
                    disabled={busyId === inst.id}
                    onClick={() => handleToggle(inst, inst.disabled)}
                    className="btn-secondary btn-sm"
                  >
                    {inst.disabled ? (
                      <>
                        <Eye size={12.5} style={{ color: 'var(--color-success)' }} />
                        {t.actionEnable}
                      </>
                    ) : (
                      <>
                        <EyeOff size={12.5} style={{ color: 'var(--color-muted)' }} />
                        {t.actionDisable}
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div
            className="text-[12px] font-medium uppercase tracking-[1.4px]"
            style={{ color: 'var(--color-muted)' }}
          >
            {t.agentEyebrow}
          </div>
          <h1 className="font-display text-[36px] leading-[1.12]">{agentGroup}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            {groupSources.map((src) => (
              <span
                key={src.id}
                className="font-mono-code inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px]"
                style={{
                  backgroundColor: 'var(--color-surface-dark)',
                  color: 'var(--color-on-dark)',
                }}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: src.exists
                      ? 'var(--color-accent-teal)'
                      : 'var(--color-muted-soft)',
                  }}
                />
                {src.displayPath}
                {src.readonly && (
                  <span style={{ color: 'var(--color-on-dark-soft)' }}>{t.readonlyTag}</span>
                )}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative w-[240px]">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
              style={{ color: 'var(--color-muted-soft)' }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.filterAgentPlaceholder}
              className="input-warm w-full pl-9"
            />
          </div>
        </div>
      </div>

      {/* Section 1: Active User Skills */}
      <section className="space-y-2.5">
        <h2 className="text-[15px] font-medium" style={{ color: 'var(--color-ink)' }}>
          {t.sectionActive(userActive.length)}
        </h2>
        {renderRows(userActive, t.sectionActiveEmpty)}
      </section>

      {/* Section 2: Disabled Skills */}
      {userDisabled.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-[15px] font-medium" style={{ color: 'var(--color-muted)' }}>
            {t.sectionDisabled(userDisabled.length)}
          </h2>
          {renderRows(userDisabled, '')}
        </section>
      )}

      {/* Section 3: Builtin & Plugin Readonly Skills */}
      {readonlyItems.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-medium" style={{ color: 'var(--color-ink)' }}>
              {t.sectionReadonly(readonlyItems.length)}
            </h2>
            <span
              className="rounded-full px-2 py-0.5 text-[11px]"
              style={{
                backgroundColor: 'var(--color-surface-card)',
                color: 'var(--color-muted)',
              }}
            >
              {t.readonlyProtection}
            </span>
          </div>
          {renderRows(readonlyItems, '')}
        </section>
      )}
    </div>
  );
}
