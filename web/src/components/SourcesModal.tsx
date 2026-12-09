import type { AgentSource } from '@shared/types';
import { FolderPlus, Lock, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

interface SourcesModalProps {
  sources: AgentSource[];
  onClose: () => void;
  onToggleSource: (sourceId: string, enabled: boolean) => Promise<void>;
  onAddCustomSource: (input: { name: string; path: string }) => Promise<void>;
  onRemoveCustomSource: (sourceId: string) => Promise<void>;
}

export function SourcesModal({
  sources,
  onClose,
  onToggleSource,
  onAddCustomSource,
  onRemoveCustomSource,
}: SourcesModalProps) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [dirPath, setDirPath] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const corePresets = sources.filter((s) => !s.isCustom && s.defaultEnabled);
  const extraDetected = sources.filter((s) => !s.isCustom && !s.defaultEnabled && s.exists);
  const extraMissing = sources.filter((s) => !s.isCustom && !s.defaultEnabled && !s.exists);
  const customSources = sources.filter((s) => s.isCustom);

  const handleToggle = async (src: AgentSource) => {
    setBusyId(src.id);
    setError(null);
    try {
      await onToggleSource(src.id, !src.enabled);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !dirPath.trim()) return;
    setAdding(true);
    setError(null);
    try {
      await onAddCustomSource({ name: name.trim(), path: dirPath.trim() });
      setName('');
      setDirPath('');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setAdding(false);
    }
  };

  const renderSourceRow = (src: AgentSource) => (
    <div
      key={src.id}
      className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5"
      style={{
        backgroundColor: src.enabled ? 'var(--color-canvas)' : 'var(--color-surface-soft)',
        borderColor: 'var(--color-hairline)',
      }}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
            {src.name}
          </span>
          {src.exists ? (
            <span
              className="rounded-full px-2 py-0.5 text-[11px]"
              style={{ backgroundColor: '#e9f3ec', color: '#2f6d40' }}
            >
              {t.sourcesDetected}
            </span>
          ) : (
            <span
              className="rounded-full px-2 py-0.5 text-[11px]"
              style={{ backgroundColor: 'var(--color-hairline)', color: 'var(--color-muted)' }}
            >
              {t.sourcesMissing}
            </span>
          )}
          {src.readonly && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
              style={{ backgroundColor: 'var(--color-surface-card)', color: 'var(--color-muted)' }}
            >
              <Lock size={10} /> {t.detailReadonly}
            </span>
          )}
        </div>
        <div className="font-mono-code mt-0.5 truncate text-[11.5px]" style={{ color: 'var(--color-muted)' }}>
          {src.displayPath}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {src.isCustom && (
          <button
            type="button"
            disabled={busyId === src.id}
            onClick={async () => {
              setBusyId(src.id);
              try {
                await onRemoveCustomSource(src.id);
              } finally {
                setBusyId(null);
              }
            }}
            className="btn-danger btn-sm"
            title={t.sourcesRemoveTooltip}
          >
            <Trash2 size={12.5} />
          </button>
        )}
        <button
          type="button"
          disabled={busyId === src.id}
          onClick={() => handleToggle(src)}
          className={src.enabled ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}
        >
          {src.enabled ? t.sourcesEnabled : t.sourcesEnable}
        </button>
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(20, 20, 19, 0.48)' }}
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-[680px] flex-col overflow-hidden rounded-2xl border"
        style={{
          backgroundColor: 'var(--color-canvas)',
          borderColor: 'var(--color-hairline)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-6 py-4"
          style={{
            backgroundColor: 'var(--color-surface-soft)',
            borderColor: 'var(--color-hairline)',
          }}
        >
          <div>
            <h2 className="font-display text-[25px] leading-tight">{t.sourcesTitle}</h2>
            <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--color-muted)' }}>
              {t.sourcesSubtitlePrefix}
              <code className="font-mono-code">~/.skill-manager/config.json</code>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border cursor-pointer"
            style={{
              backgroundColor: 'var(--color-canvas)',
              borderColor: 'var(--color-hairline)',
              color: 'var(--color-ink)',
            }}
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {error && (
            <div
              className="rounded-lg border px-3.5 py-2.5 text-[13px]"
              style={{
                backgroundColor: '#fae8e6',
                borderColor: 'rgba(198,69,69,0.35)',
                color: '#a83333',
              }}
            >
              {error}
            </div>
          )}

          {/* Add Custom Source */}
          <form
            onSubmit={handleAdd}
            className="rounded-xl p-4"
            style={{ backgroundColor: 'var(--color-surface-card)' }}
          >
            <div className="flex items-center gap-2 text-[13.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
              <FolderPlus size={15} style={{ color: 'var(--color-primary)' }} />
              {t.sourcesAddTitle}
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-[160px_1fr_auto]">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.sourcesNamePlaceholder}
                className="input-warm"
              />
              <input
                type="text"
                value={dirPath}
                onChange={(e) => setDirPath(e.target.value)}
                placeholder={t.sourcesPathPlaceholder}
                className="input-warm font-mono-code"
              />
              <button
                type="submit"
                disabled={adding || !name.trim() || !dirPath.trim()}
                className="btn-primary"
              >
                {adding ? t.sourcesAdding : t.sourcesAddBtn}
              </button>
            </div>
          </form>

          {customSources.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[13px] font-medium" style={{ color: 'var(--color-muted)' }}>
                {t.sourcesGroupCustom(customSources.length)}
              </h3>
              <div className="space-y-2">{customSources.map(renderSourceRow)}</div>
            </section>
          )}

          {extraDetected.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[13px] font-medium" style={{ color: 'var(--color-primary)' }}>
                {t.sourcesGroupExtraDetected(extraDetected.length)}
              </h3>
              <div className="space-y-2">{extraDetected.map(renderSourceRow)}</div>
            </section>
          )}

          <section className="space-y-2">
            <h3 className="text-[13px] font-medium" style={{ color: 'var(--color-muted)' }}>
              {t.sourcesGroupCore(corePresets.length)}
            </h3>
            <div className="space-y-2">{corePresets.map(renderSourceRow)}</div>
          </section>

          {extraMissing.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[13px] font-medium" style={{ color: 'var(--color-muted-soft)' }}>
                {t.sourcesGroupMissing(extraMissing.length)}
              </h3>
              <div className="space-y-2">{extraMissing.map(renderSourceRow)}</div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
