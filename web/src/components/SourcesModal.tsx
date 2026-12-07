import type { AgentSource } from '@shared/types';
import { FolderPlus, Lock, Trash2, X } from 'lucide-react';
import { useState } from 'react';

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
              已检测到目录
            </span>
          ) : (
            <span
              className="rounded-full px-2 py-0.5 text-[11px]"
              style={{ backgroundColor: 'var(--color-hairline)', color: 'var(--color-muted)' }}
            >
              目录不存在
            </span>
          )}
          {src.readonly && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
              style={{ backgroundColor: 'var(--color-surface-card)', color: 'var(--color-muted)' }}
            >
              <Lock size={10} /> 只读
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
            title="移除自定义数据源"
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
          {src.enabled ? '已启用' : '启用'}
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
            <h2 className="font-display text-[25px] leading-tight">数据源与扫描目录管理</h2>
            <p className="mt-0.5 text-[12.5px]" style={{ color: 'var(--color-muted)' }}>
              配置持久化保存在 <code className="font-mono-code">~/.skill-manager/config.json</code>
            </p>
          </div>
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
              添加自定义扫描目录（如项目工作区 `.agents/skills` 或其他工具目录）
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-[160px_1fr_auto]">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="显示名称"
                className="input-warm"
              />
              <input
                type="text"
                value={dirPath}
                onChange={(e) => setDirPath(e.target.value)}
                placeholder="绝对路径或 ~/ 路径，例如 ~/my-project/.agents/skills"
                className="input-warm font-mono-code"
              />
              <button
                type="submit"
                disabled={adding || !name.trim() || !dirPath.trim()}
                className="btn-primary"
              >
                {adding ? '添加中' : '添加'}
              </button>
            </div>
          </form>

          {customSources.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[13px] font-medium" style={{ color: 'var(--color-muted)' }}>
                自定义数据源 ({customSources.length})
              </h3>
              <div className="space-y-2">{customSources.map(renderSourceRow)}</div>
            </section>
          )}

          {extraDetected.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[13px] font-medium" style={{ color: 'var(--color-primary)' }}>
                本机自动探测到的其他 Agent 目录 ({extraDetected.length})
              </h3>
              <div className="space-y-2">{extraDetected.map(renderSourceRow)}</div>
            </section>
          )}

          <section className="space-y-2">
            <h3 className="text-[13px] font-medium" style={{ color: 'var(--color-muted)' }}>
              默认主流数据源 ({corePresets.length})
            </h3>
            <div className="space-y-2">{corePresets.map(renderSourceRow)}</div>
          </section>

          {extraMissing.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-[13px] font-medium" style={{ color: 'var(--color-muted-soft)' }}>
                其他预设工具（本机未检测到）({extraMissing.length})
              </h3>
              <div className="space-y-2">{extraMissing.map(renderSourceRow)}</div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
