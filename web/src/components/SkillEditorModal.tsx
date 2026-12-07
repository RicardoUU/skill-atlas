import type { AgentSource, SkillDetailResponse } from '@shared/types';
import { AlertCircle, Save, X } from 'lucide-react';
import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface SkillEditorModalProps {
  mode: 'create' | 'edit';
  detail?: SkillDetailResponse | null;
  sources: AgentSource[];
  defaultSourceId?: string;
  onClose: () => void;
  onSaveEdit: (installId: string, rawContent: string) => Promise<void>;
  onCreate: (payload: {
    sourceId: string;
    folderName: string;
    name: string;
    description: string;
    body: string;
    alsoLinkSourceIds: string[];
  }) => Promise<void>;
}

export function SkillEditorModal({
  mode,
  detail,
  sources,
  defaultSourceId,
  onClose,
  onSaveEdit,
  onCreate,
}: SkillEditorModalProps) {
  const writableSources = sources.filter((s) => s.enabled && !s.readonly);
  const initialSourceId =
    defaultSourceId && writableSources.some((s) => s.id === defaultSourceId)
      ? defaultSourceId
      : writableSources.find((s) => s.kind === 'hub')?.id || writableSources[0]?.id || '';

  const [sourceId, setSourceId] = useState(initialSourceId);
  const [folderName, setFolderName] = useState('');
  const [description, setDescription] = useState('');
  const [body, setBody] = useState('# Skill 标题\n\n## 适用场景\n\n## 执行步骤\n\n1. 第一步...\n2. 第二步...\n');
  const [alsoLinkIds, setAlsoLinkIds] = useState<string[]>([]);

  const [rawContent, setRawContent] = useState(
    detail?.rawContent ??
      `---\nname: ${detail?.installation.folderName ?? 'my-skill'}\ndescription: ""\n---\n\n`
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewMarkdown =
    mode === 'edit'
      ? rawContent.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
      : body;

  const toggleLinkTarget = (id: string) => {
    setAlsoLinkIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (mode === 'edit' && detail) {
        await onSaveEdit(detail.installation.id, rawContent);
      } else {
        const cleanFolder = folderName.trim();
        if (!cleanFolder) throw new Error('请填写 Skill 目录名（如 code-review-helper）');
        if (!description.trim()) throw new Error('请填写 Skill 的触发描述（description）');
        await onCreate({
          sourceId,
          folderName: cleanFolder,
          name: cleanFolder,
          description: description.trim(),
          body,
          alsoLinkSourceIds: alsoLinkIds.filter((id) => id !== sourceId),
        });
      }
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
              {mode === 'edit' ? `编辑 ${detail?.installation.folderName}/SKILL.md` : '新建本地 Skill'}
            </h2>
            {mode === 'edit' && detail && detail.sharedConsumersCount > 1 && (
              <div className="mt-0.5 text-[12.5px]" style={{ color: 'var(--color-primary)' }}>
                此文件被 {detail.sharedConsumersCount} 个安装实例共享，保存后将同步对所有关联 Agent 生效。
              </div>
            )}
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

          {mode === 'create' && (
            <div
              className="grid grid-cols-1 gap-4 border-b px-6 py-4 md:grid-cols-3"
              style={{ borderColor: 'var(--color-hairline-soft)' }}
            >
              <div>
                <label className="mb-1 block text-[12.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
                  创建位置（实体目录）
                </label>
                <select
                  value={sourceId}
                  onChange={(e) => setSourceId(e.target.value)}
                  className="input-warm w-full"
                >
                  {writableSources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.displayPath})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
                  Skill 名称（kebab-case）
                </label>
                <input
                  type="text"
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="例如: api-design-review"
                  className="input-warm font-mono-code w-full"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
                  触发描述（description）
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="说明何时启用该 Skill"
                  className="input-warm w-full"
                />
              </div>

              {writableSources.length > 1 && (
                <div className="md:col-span-3">
                  <div className="mb-1.5 text-[12.5px] font-medium" style={{ color: 'var(--color-muted)' }}>
                    创建后同时软链接分发到以下 Agent（可选）：
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {writableSources
                      .filter((s) => s.id !== sourceId)
                      .map((s) => {
                        const checked = alsoLinkIds.includes(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => toggleLinkTarget(s.id)}
                            className="rounded-full border px-3 py-1 text-[12px] font-medium transition-colors"
                            style={{
                              backgroundColor: checked
                                ? 'var(--color-surface-dark)'
                                : 'var(--color-surface-card)',
                              borderColor: checked
                                ? 'var(--color-surface-dark)'
                                : 'var(--color-hairline)',
                              color: checked ? 'var(--color-on-dark)' : 'var(--color-ink)',
                            }}
                          >
                            {checked ? '✓ ' : '+ '}
                            {s.name}
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Split Editor + Live Preview */}
          <div className="grid min-h-0 flex-1 grid-cols-1 divide-y md:grid-cols-2 md:divide-x md:divide-y-0" style={{ borderColor: 'var(--color-hairline)' }}>
            {/* Dark Code Editor Pane */}
            <div className="flex min-h-[340px] flex-col" style={{ backgroundColor: 'var(--color-surface-dark)' }}>
              <div
                className="flex items-center justify-between border-b px-4 py-2 text-[11.5px] uppercase tracking-[1.2px]"
                style={{
                  borderColor: 'var(--color-surface-dark-elevated)',
                  color: 'var(--color-on-dark-soft)',
                }}
              >
                <span>{mode === 'edit' ? 'SKILL.MD (含 FRONTMATTER)' : 'MARKDOWN 正文'}</span>
                <span className="font-mono-code">UTF-8</span>
              </div>
              <textarea
                value={mode === 'edit' ? rawContent : body}
                onChange={(e) =>
                  mode === 'edit' ? setRawContent(e.target.value) : setBody(e.target.value)
                }
                spellCheck={false}
                className="font-mono-code w-full flex-1 resize-none border-0 p-4 text-[13px] leading-[1.65] outline-none"
                style={{
                  backgroundColor: 'var(--color-surface-dark-soft)',
                  color: 'var(--color-on-dark)',
                }}
              />
            </div>

            {/* Warm Editorial Live Preview */}
            <div className="flex min-h-[340px] flex-col overflow-hidden" style={{ backgroundColor: 'var(--color-canvas)' }}>
              <div
                className="border-b px-5 py-2 text-[11.5px] font-medium uppercase tracking-[1.2px]"
                style={{
                  borderColor: 'var(--color-hairline-soft)',
                  color: 'var(--color-muted)',
                }}
              >
                实时预览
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
              取消
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              <Save size={14} />
              {saving ? '保存中...' : mode === 'edit' ? '保存修改' : '创建 Skill'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
