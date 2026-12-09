import type { AddRemoteCatalogInput } from '@shared/types';
import { GitBranch, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

interface AddRemoteRepoModalProps {
  onClose: () => void;
  onAdd: (input: AddRemoteCatalogInput) => Promise<void>;
}

export function AddRemoteRepoModal({ onClose, onAdd }: AddRemoteRepoModalProps) {
  const { t } = useI18n();
  const [repo, setRepo] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedRepo = repo.trim();
    if (!trimmedRepo) return;

    setBusy(true);
    setError(null);
    try {
      await onAdd({
        repo: trimmedRepo,
        name: name.trim() || undefined,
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
        className="w-full max-w-[520px] overflow-hidden rounded-2xl border"
        style={{
          backgroundColor: 'var(--color-canvas)',
          borderColor: 'var(--color-hairline)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-6 py-4"
          style={{
            backgroundColor: 'var(--color-surface-soft)',
            borderColor: 'var(--color-hairline)',
          }}
        >
          <div>
            <h2 className="font-display text-[24px] leading-tight">{t.addRepoTitle}</h2>
            <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--color-muted)' }}>
              {t.addRepoSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.btnCancel}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border cursor-pointer"
            style={{
              backgroundColor: 'var(--color-canvas)',
              borderColor: 'var(--color-hairline)',
              color: 'var(--color-ink)',
            }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 p-6">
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

          <div className="space-y-1.5">
            <label
              htmlFor="remote-repo-url"
              className="flex items-center gap-1.5 text-[12.5px] font-medium"
              style={{ color: 'var(--color-ink)' }}
            >
              <GitBranch size={13} style={{ color: 'var(--color-primary)' }} />
              {t.addRepoInputLabel}
            </label>
            <input
              id="remote-repo-url"
              type="text"
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              placeholder={t.addRepoInputPlaceholder}
              className="input-warm font-mono-code w-full"
              autoFocus
              required
            />
            <p className="text-[11.5px]" style={{ color: 'var(--color-muted)' }}>
              {t.addRepoHint}
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="remote-repo-name"
              className="block text-[12.5px] font-medium"
              style={{ color: 'var(--color-ink)' }}
            >
              {t.addRepoNameLabel}
            </label>
            <input
              id="remote-repo-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.addRepoNamePlaceholder}
              className="input-warm w-full"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              {t.btnCancel}
            </button>
            <button
              type="submit"
              disabled={busy || !repo.trim()}
              className="btn-primary"
            >
              <Plus size={14} />
              {busy ? t.addRepoSubmitting : t.addRepoSubmit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
