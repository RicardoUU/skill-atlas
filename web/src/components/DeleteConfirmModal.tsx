import type { SkillDetailResponse } from '@shared/types';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { useState } from 'react';

interface DeleteConfirmModalProps {
  detail: SkillDetailResponse;
  onClose: () => void;
  onConfirm: (installId: string) => Promise<void>;
}

export function DeleteConfirmModal({ detail, onClose, onConfirm }: DeleteConfirmModalProps) {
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
            {inst.isSymlink ? '确认移除软链接' : '确认安全删除 Skill'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border"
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
            即将从 <strong>{inst.sourceName}</strong>{' '}
            {inst.isSymlink ? '移除软链接' : '移出实体目录'}：
            <div
              className="font-mono-code mt-2 rounded-lg p-3 text-[12px]"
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
              仅移除此软链接本身，源文件（<code className="font-mono-code">{inst.resolvedPath ?? inst.symlinkTarget}</code>）不会被删除。
            </div>
          ) : (
            <div
              className="rounded-xl p-3.5 text-[13px]"
              style={{ backgroundColor: 'var(--color-surface-card)', color: 'var(--color-body-strong)' }}
            >
              该目录不会被永久销毁，而是移入 <code className="font-mono-code">~/.skill-manager/trash/</code> 备份保留。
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
                <strong>注意反向引用：</strong>以下 {refs.length} 个 Agent 的软链接指向此实体目录：
                <span className="font-medium">
                  {' '}
                  {refs.map((r) => r.sourceName).join('、')}
                </span>
                。移出后这些软链接将变为失效状态。
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">
              取消
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleConfirm}
              className="btn-danger"
            >
              <Trash2 size={14} />
              {busy ? '处理中...' : inst.isSymlink ? '移除软链接' : '移入回收备份'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
