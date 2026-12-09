import type { SkillDetailResponse } from '@shared/types';
import { AlertCircle, Save, X } from 'lucide-react';
import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useI18n } from '../i18n/I18nContext';

interface SkillEditorModalProps {
  detail: SkillDetailResponse;
  onClose: () => void;
  onSaveEdit: (installId: string, rawContent: string) => Promise<void>;
}

export function SkillEditorModal({
  detail,
  onClose,
  onSaveEdit,
}: SkillEditorModalProps) {
  const { t } = useI18n();
  const [rawContent, setRawContent] = useState(
    detail.rawContent ??
      `---\nname: ${detail.installation.folderName}\ndescription: ""\n---\n\n`
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewMarkdown = rawContent.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSaveEdit(detail.installation.id, rawContent);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(20, 20, 19, 0.48)' }}
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-[1040px] flex-col overflow-hidden rounded-2xl border"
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
            <h2 className="font-display text-[26px] leading-tight">
              {t.editorTitle(detail.installation.folderName)}
            </h2>
            {detail.sharedConsumersCount > 1 && (
              <div className="mt-0.5 text-[12.5px]" style={{ color: 'var(--color-primary)' }}>
                {t.editorSharedWarning(detail.sharedConsumersCount)}
              </div>
            )}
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

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          {error && (
            <div
              className="mx-6 mt-4 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-[13px]"
              style={{
                backgroundColor: '#fae8e6',
                borderColor: 'rgba(198,69,69,0.35)',
                color: '#a83333',
              }}
            >
              <AlertCircle size={15} /> {error}
            </div>
          )}

          {/* Split Editor + Live Preview */}
          <div
            className="grid min-h-0 flex-1 grid-cols-1 divide-y md:grid-cols-2 md:divide-x md:divide-y-0"
            style={{ borderColor: 'var(--color-hairline)' }}
          >
            {/* Dark Code Editor Pane */}
            <div
              className="flex min-h-[380px] flex-col"
              style={{ backgroundColor: 'var(--color-surface-dark)' }}
            >
              <div
                className="flex items-center justify-between border-b px-4 py-2 text-[11.5px] uppercase tracking-[1.2px]"
                style={{
                  borderColor: 'var(--color-surface-dark-elevated)',
                  color: 'var(--color-on-dark-soft)',
                }}
              >
                <span>{t.editorPaneSource}</span>
                <span className="font-mono-code">UTF-8</span>
              </div>
              <textarea
                value={rawContent}
                onChange={(e) => setRawContent(e.target.value)}
                spellCheck={false}
                className="font-mono-code w-full flex-1 resize-none border-0 p-4 text-[13px] leading-[1.65] outline-none"
                style={{
                  backgroundColor: 'var(--color-surface-dark-soft)',
                  color: 'var(--color-on-dark)',
                }}
              />
            </div>

            {/* Warm Editorial Live Preview */}
            <div
              className="flex min-h-[380px] flex-col overflow-hidden"
              style={{ backgroundColor: 'var(--color-canvas)' }}
            >
              <div
                className="border-b px-5 py-2 text-[11.5px] font-medium uppercase tracking-[1.2px]"
                style={{
                  borderColor: 'var(--color-hairline-soft)',
                  color: 'var(--color-muted)',
                }}
              >
                {t.editorPanePreview}
              </div>
              <div className="skill-prose flex-1 overflow-y-auto px-6 py-4">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{previewMarkdown}</ReactMarkdown>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div
            className="flex items-center justify-end gap-2.5 border-t px-6 py-3.5"
            style={{
              backgroundColor: 'var(--color-surface-soft)',
              borderColor: 'var(--color-hairline)',
            }}
          >
            <button type="button" onClick={onClose} className="btn-secondary">
              {t.btnCancel}
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              <Save size={14} />
              {saving ? t.btnSaving : t.btnSave}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
