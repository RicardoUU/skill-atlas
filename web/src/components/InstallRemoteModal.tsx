import type {
  AgentSource,
  InstallRemoteSkillRequest,
  RemoteSkillSummary,
  SkillInstallation,
} from '@shared/types';
import { Download, Link2, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

interface InstallRemoteModalProps {
  skill: RemoteSkillSummary;
  sources: AgentSource[];
  allInstallations: SkillInstallation[];
  onClose: () => void;
  onInstall: (payload: InstallRemoteSkillRequest) => Promise<void>;
}

export function InstallRemoteModal({
  skill,
  sources,
  allInstallations,
  onClose,
  onInstall,
}: InstallRemoteModalProps) {
  const { t } = useI18n();

  const writableSources = useMemo(
    () => sources.filter((s) => s.enabled && !s.readonly),
    [sources]
  );

  const defaultDestId = useMemo(() => {
    const universal = writableSources.find((s) => s.id === 'universal-agents');
    if (universal) return universal.id;
    const anyHub = writableSources.find((s) => s.kind === 'hub');
    if (anyHub) return anyHub.id;
    return writableSources[0]?.id ?? 'universal-agents';
  }, [writableSources]);

  const [destSourceId, setDestSourceId] = useState<string>(defaultDestId);
  const [linkSourceIds, setLinkSourceIds] = useState<string[]>([]);
  const [overwrite, setOverwrite] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const linkCandidates = useMemo(
    () => writableSources.filter((s) => s.id !== destSourceId),
    [writableSources, destSourceId]
  );

  const handleDestChange = (nextDest: string) => {
    setDestSourceId(nextDest);
    setLinkSourceIds((prev) => prev.filter((id) => id !== nextDest));
  };

  const toggleLinkId = (id: string) => {
    setLinkSourceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const hasExistingInSource = (sourceId: string) =>
    allInstallations.some(
      (i) => i.sourceId === sourceId && !i.disabled && i.folderName === skill.folderName
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onInstall({
        catalogId: skill.catalogId,
        skillPath: skill.skillPath,
        destSourceId,
        linkSourceIds,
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
        className="w-full max-w-[560px] overflow-hidden rounded-2xl border"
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
          <div className="min-w-0 pr-2">
            <h2 className="font-display text-[24px] leading-tight">{t.installModalTitle}</h2>
            <p className="font-mono-code mt-0.5 truncate text-[12px]" style={{ color: 'var(--color-muted)' }}>
              {t.installModalSubtitle(`${skill.owner}/${skill.repo}`, skill.folderName)}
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

          {/* Destination selector */}
          <div className="space-y-2">
            <label
              htmlFor="install-dest-select"
              className="flex items-center gap-1.5 text-[12.5px] font-medium"
              style={{ color: 'var(--color-ink)' }}
            >
              <Sparkles size={13.5} style={{ color: 'var(--color-primary)' }} />
              {t.installModalDestLabel}
            </label>
            <div className="relative">
              <select
                id="install-dest-select"
                value={destSourceId}
                onChange={(e) => handleDestChange(e.target.value)}
                className="input-warm w-full cursor-pointer"
              >
                {writableSources.map((src) => (
                  <option key={src.id} value={src.id}>
                    {src.name} ({src.displayPath})
                    {src.kind === 'hub' ? ` — ${t.installModalDestHubTag}` : ''}
                  </option>
                ))}
              </select>
            </div>
            {hasExistingInSource(destSourceId) && (
              <div
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px]"
                style={{ backgroundColor: '#f7ecd6', color: '#8f640d' }}
              >
                {t.installModalAlreadyExists}
              </div>
            )}
          </div>

          {/* Symlink target checkboxes */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[12.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
                <Link2 size={13.5} style={{ color: 'var(--color-accent-teal)' }} />
                {t.installModalLinksLabel}
              </div>
              {linkCandidates.length > 0 && (
                <div className="flex items-center gap-2 text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => setLinkSourceIds(linkCandidates.map((s) => s.id))}
                    className="cursor-pointer hover:underline"
                    style={{ color: 'var(--color-primary)' }}
                  >
                    {t.installModalSelectAll}
                  </button>
                  <span style={{ color: 'var(--color-hairline)' }}>|</span>
                  <button
                    type="button"
                    onClick={() => setLinkSourceIds([])}
                    className="cursor-pointer hover:underline"
                    style={{ color: 'var(--color-muted)' }}
                  >
                    {t.installModalClearAll}
                  </button>
                </div>
              )}
            </div>
            <p className="text-[12px]" style={{ color: 'var(--color-muted)' }}>
              {t.installModalLinksHint}
            </p>

            {linkCandidates.length === 0 ? (
              <div
                className="rounded-lg border px-3.5 py-3 text-[12.5px]"
                style={{
                  backgroundColor: 'var(--color-surface-soft)',
                  borderColor: 'var(--color-hairline)',
                  color: 'var(--color-muted)',
                }}
              >
                {t.installModalNoAgents}
              </div>
            ) : (
              <div className="max-h-[220px] space-y-1.5 overflow-y-auto pr-1">
                {linkCandidates.map((src) => {
                  const checked = linkSourceIds.includes(src.id);
                  const exists = hasExistingInSource(src.id);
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
                      <div className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleLinkId(src.id)}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-[13.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
                            {src.name}
                          </div>
                          <div className="font-mono-code truncate text-[11.5px]" style={{ color: 'var(--color-muted)' }}>
                            {src.displayPath}
                          </div>
                        </div>
                      </div>
                      {exists && (
                        <span
                          className="ml-2 shrink-0 rounded-full px-2 py-0.5 text-[11px]"
                          style={{ backgroundColor: '#f7ecd6', color: '#8f640d' }}
                        >
                          {t.installModalAlreadyExists}
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Overwrite toggle */}
          <label
            className="flex cursor-pointer items-start gap-2 text-[12.5px] leading-[1.45]"
            style={{ color: 'var(--color-body)' }}
          >
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(e) => setOverwrite(e.target.checked)}
              className="mt-0.5"
            />
            <span>{t.installModalOverwriteLabel}</span>
          </label>

          {/* Footer actions */}
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              {t.btnCancel}
            </button>
            <button type="submit" disabled={busy} className="btn-primary">
              <Download size={14} />
              {busy ? t.installModalSubmitting : t.installModalSubmit(linkSourceIds.length)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
