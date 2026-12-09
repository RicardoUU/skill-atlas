import type { AgentSource, SkillInstallation } from '@shared/types';
import { Copy, Link2, Share2, X } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

interface SyncModalProps {
  installation: SkillInstallation;
  sources: AgentSource[];
  allInstallations: SkillInstallation[];
  onClose: () => void;
  onSync: (payload: {
    installId: string;
    targetSourceIds: string[];
    mode: 'symlink' | 'copy';
    overwrite: boolean;
  }) => Promise<void>;
}

export function SyncModal({
  installation,
  sources,
  allInstallations,
  onClose,
  onSync,
}: SyncModalProps) {
  const { t } = useI18n();
  const candidates = sources.filter(
    (s) => s.enabled && !s.readonly && s.id !== installation.sourceId
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mode, setMode] = useState<'symlink' | 'copy'>('symlink');
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const hasExisting = (sourceId: string) =>
    allInstallations.some(
      (i) => i.sourceId === sourceId && !i.disabled && i.folderName === installation.folderName
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await onSync({
        installId: installation.id,
        targetSourceIds: selectedIds,
        mode,
        overwrite,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(20, 20, 19, 0.48)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] overflow-hidden rounded-2xl border"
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
            <h2 className="font-display text-[24px] leading-tight">{t.syncTitle}</h2>
            <p className="font-mono-code mt-0.5 text-[12px]" style={{ color: 'var(--color-muted)' }}>
              {t.syncSubtitle(installation.folderName, installation.sourceName)}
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

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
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

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('symlink')}
              className="rounded-xl border p-3.5 text-left transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  mode === 'symlink' ? 'var(--color-surface-card)' : 'var(--color-canvas)',
                borderColor:
                  mode === 'symlink' ? 'var(--color-primary)' : 'var(--color-hairline)',
              }}
            >
              <div className="flex items-center gap-2 text-[13.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
                <Link2 size={15} style={{ color: 'var(--color-accent-teal)' }} />
                {t.syncModeSymlinkTitle}
              </div>
              <p className="mt-1 text-[12px]" style={{ color: 'var(--color-muted)' }}>
                {t.syncModeSymlinkDesc}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('copy')}
              className="rounded-xl border p-3.5 text-left transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  mode === 'copy' ? 'var(--color-surface-card)' : 'var(--color-canvas)',
                borderColor:
                  mode === 'copy' ? 'var(--color-primary)' : 'var(--color-hairline)',
              }}
            >
              <div className="flex items-center gap-2 text-[13.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
                <Copy size={15} style={{ color: 'var(--color-ink)' }} />
                {t.syncModeCopyTitle}
              </div>
              <p className="mt-1 text-[12px]" style={{ color: 'var(--color-muted)' }}>
                {t.syncModeCopyDesc}
              </p>
            </button>
          </div>

          {/* Target Sources */}
          <div className="space-y-2">
            <div className="text-[12.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
              {t.syncTargetLabel}
            </div>
            <div className="max-h-[240px] space-y-1.5 overflow-y-auto pr-1">
              {candidates.map((src) => {
                const checked = selectedIds.includes(src.id);
                const exists = hasExisting(src.id);
                return (
                  <label
                    key={src.id}
                    className="flex cursor-pointer items-center justify-between rounded-lg border px-3.5 py-2.5 transition-colors"
                    style={{
                      backgroundColor: checked
                        ? 'var(--color-surface-soft)'
                        : 'var(--color-canvas)',
                      borderColor: checked ? 'var(--color-primary)' : 'var(--color-hairline)',
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleId(src.id)}
                      />
                      <div>
                        <div className="text-[13.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
                          {src.name}
                        </div>
                        <div className="font-mono-code text-[11.5px]" style={{ color: 'var(--color-muted)' }}>
                          {src.displayPath}
                        </div>
                      </div>
                    </div>
                    {exists && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px]"
                        style={{ backgroundColor: '#f7ecd6', color: '#8f640d' }}
                      >
                        {t.syncAlreadyExists}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>

          <label className="flex items-center gap-2 text-[13px]" style={{ color: 'var(--color-body)' }}>
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(e) => setOverwrite(e.target.checked)}
            />
            {t.syncOverwriteLabel}
          </label>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              {t.btnCancel}
            </button>
            <button
              type="submit"
              disabled={busy || selectedIds.length === 0}
              className="btn-primary"
            >
              <Share2 size={14} />
              {busy ? t.syncSubmitting : t.syncSubmit(selectedIds.length)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
