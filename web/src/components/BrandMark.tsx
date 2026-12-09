import type { GroupStatus } from '@shared/types';
import { useI18n } from '../i18n/I18nContext';

/**
 * 4-spoke radial spike glyph inspired by DESIGN.md's Anthropic editorial mark.
 * Always stays warm ink (#141413) on cream surfaces.
 */
export function SpikeMark({ size = 20, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 2.5V21.5M2.5 12H21.5M5.3 5.3L18.7 18.7M18.7 5.3L5.3 18.7"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function StatusPill({ status }: { status: GroupStatus }) {
  const { t } = useI18n();
  switch (status) {
    case 'conflict':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium"
          style={{ backgroundColor: '#fae8e6', color: '#a83333' }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: '#c64545' }} />
          {t.statusConflict}
        </span>
      );
    case 'error':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium"
          style={{ backgroundColor: '#fae8e6', color: '#a83333' }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: '#c64545' }} />
          {t.statusError}
        </span>
      );
    case 'duplicate':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium"
          style={{ backgroundColor: '#f7ecd6', color: '#8f640d' }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: '#d4a017' }} />
          {t.statusDuplicate}
        </span>
      );
    case 'warning':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium"
          style={{ backgroundColor: '#f7ecd6', color: '#8f640d' }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: '#e8a55a' }} />
          {t.statusWarning}
        </span>
      );
    case 'healthy':
    default:
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium"
          style={{ backgroundColor: '#e9f3ec', color: '#2f6d40' }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: '#5db872' }} />
          {t.statusHealthy}
        </span>
      );
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeDate(iso: string | null, locale = 'zh-CN'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}
