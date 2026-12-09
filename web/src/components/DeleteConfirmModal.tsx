import type { SkillDetailResponse } from '@shared/types';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';

interface DeleteConfirmModalProps {
  detail: SkillDetailResponse;
  onClose: () => void;
  onConfirm: (installId: string) => Promise<void>;
}

export function DeleteConfirmModal({ detail, onClose, onConfirm }: DeleteConfirmModalProps) {
  const { lang, t } = useI18n();
  const [busy, setBusy] = useState(false);
  const inst = detail.installation;
  const refs = detail.reverseSymlinkRefs;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm(inst.id);
      onClose();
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
        className="w-full max-w-[460px] overflow-hidden rounded-2xl border"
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
          <h2 className="font-display text-[23px]">
            {inst.isSymlink ? t.deleteTitleLink : t.deleteTitleDir}
          </h2>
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

        <div className="space-y-4 p-6">
          <div className="text-[14px]" style={{ color: 'var(--color-body)' }}>
            {t.deleteIntro(inst.sourceName, inst.isSymlink)}
            <div
              className="font-mono-code mt-2 rounded-lg p-3 text-[12px] break-all"
              style={{
                backgroundColor: 'var(--color-surface-dark)',
                color: 'var(--color-on-dark)',
              }}
            >
              {inst.entryPath}
            </div>
          </div>

          {inst.isSymlink ? (
            <div
              className="rounded-xl p-3.5 text-[13px]"
              style={{ backgroundColor: '#e6f4f1', color: '#1f574d' }}
            >
              {t.deleteLinkHintPrefix}
              <code className="font-mono-code">{inst.resolvedPath ?? inst.symlinkTarget}</code>
              {t.deleteLinkHintSuffix}
            </div>
          ) : (
            <div
              className="rounded-xl p-3.5 text-[13px]"
              style={{ backgroundColor: 'var(--color-surface-card)', color: 'var(--color-body-strong)' }}
            >
              {t.deleteDirHintPrefix}
              <code className="font-mono-code">~/.skill-manager/trash/</code>
              {t.deleteDirHintSuffix}
            </div>
          )}

          {!inst.isSymlink && refs.length > 0 && (
            <div
              className="flex items-start gap-2.5 rounded-xl border p-3.5 text-[13px]"
              style={{
                backgroundColor: '#fae8e6',
                borderColor: 'rgba(198,69,69,0.35)',
                color: '#a83333',
              }}
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <div>
                <strong>{t.deleteReverseWarnTitle}</strong>
                {t.deleteReverseWarnBody(
                  refs.length,
                  refs.map((r) => r.sourceName).join(lang === 'zh' ? '、' : ', ')
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              {t.btnCancel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirm}
              className="btn-danger"
            >
              <Trash2 size={14} />
              {busy
                ? t.deleteProcessing
                : inst.isSymlink
                  ? t.deleteConfirmLink
                  : t.deleteConfirmDir}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
