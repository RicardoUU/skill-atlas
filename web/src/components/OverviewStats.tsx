import type { ScanStats } from '@shared/types';
import { AlertTriangle, CheckCircle2, Layers, Link2 } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

interface OverviewStatsProps {
  stats: ScanStats;
  onJumpDiagnostics: () => void;
}

export function OverviewStats({ stats, onJumpDiagnostics }: OverviewStatsProps) {
  const { t } = useI18n();

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div
        className="rounded-xl p-5"
        style={{ backgroundColor: 'var(--color-surface-card)' }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[12.5px] font-medium" style={{ color: 'var(--color-muted)' }}>
            {t.statUniqueTitle}
          </span>
          <Layers size={15} style={{ color: 'var(--color-muted)' }} />
        </div>
        <div className="font-display mt-2 text-[38px] leading-none">
          {stats.uniqueSkillCount}
        </div>
        <div className="mt-2 text-[12px]" style={{ color: 'var(--color-muted)' }}>
          {t.statUniqueDesc}
        </div>
      </div>

      <div
        className="rounded-xl p-5"
        style={{ backgroundColor: 'var(--color-surface-card)' }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[12.5px] font-medium" style={{ color: 'var(--color-muted)' }}>
            {t.statActiveTitle}
          </span>
          <CheckCircle2 size={15} style={{ color: 'var(--color-success)' }} />
        </div>
        <div className="font-display mt-2 text-[38px] leading-none">
          {stats.activeInstallations}
        </div>
        <div className="mt-2 text-[12px]" style={{ color: 'var(--color-muted)' }}>
          {stats.disabledInstallations > 0
            ? t.statActiveWithDisabled(stats.disabledInstallations)
            : t.statActiveAllOn}
        </div>
      </div>

      <div
        className="rounded-xl p-5"
        style={{ backgroundColor: 'var(--color-surface-card)' }}
      >
        <div className="flex items-center justify-between">
          <span className="text-[12.5px] font-medium" style={{ color: 'var(--color-muted)' }}>
            {t.statSymlinkTitle}
          </span>
          <Link2 size={15} style={{ color: 'var(--color-accent-teal)' }} />
        </div>
        <div className="font-display mt-2 text-[38px] leading-none">
          {stats.symlinkCount}
        </div>
        <div className="mt-2 text-[12px]" style={{ color: 'var(--color-muted)' }}>
          {t.statSymlinkDesc}
        </div>
      </div>

      <button
        type="button"
        onClick={onJumpDiagnostics}
        className="rounded-xl p-5 text-left transition-opacity hover:opacity-95 cursor-pointer"
        style={{
          backgroundColor:
            stats.issueCount > 0 ? 'var(--color-surface-dark)' : 'var(--color-surface-card)',
          color: stats.issueCount > 0 ? 'var(--color-on-dark)' : 'var(--color-ink)',
        }}
      >
        <div className="flex items-center justify-between">
          <span
            className="text-[12.5px] font-medium"
            style={{
              color: stats.issueCount > 0 ? 'var(--color-on-dark-soft)' : 'var(--color-muted)',
            }}
          >
            {t.statIssuesTitle}
          </span>
          <AlertTriangle
            size={15}
            style={{
              color: stats.issueCount > 0 ? 'var(--color-primary)' : 'var(--color-success)',
            }}
          />
        </div>
        <div
          className="font-display mt-2 text-[38px] leading-none"
          style={{
            color: stats.issueCount > 0 ? 'var(--color-on-dark)' : 'var(--color-ink)',
          }}
        >
          {stats.issueCount}
        </div>
        <div
          className="mt-2 text-[12px]"
          style={{
            color: stats.issueCount > 0 ? 'var(--color-on-dark-soft)' : 'var(--color-muted)',
          }}
        >
          {t.statIssuesBreakdown(stats.conflictGroupCount, stats.duplicateGroupCount)}
        </div>
      </button>
    </div>
  );
}
