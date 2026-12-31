import type { SkillDetailResponse, SkillFileNode, SkillInstallation } from '@shared/types';
import {
  AlertCircle,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FileCode2,
  Folder,
  FolderOpen,
  Link2,
  Lock,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { formatDiagnosticIssue } from '../i18n/translations';
import { formatBytes, formatRelativeDate } from './BrandMark';

interface SkillDetailDrawerProps {
  installId: string | null;
  onClose: () => void;
  onSelectInstallation: (inst: SkillInstallation) => void;
  onEdit: (detail: SkillDetailResponse) => void;
  onOpenSync: (inst: SkillInstallation) => void;
  onToggleSkill: (inst: SkillInstallation, enable: boolean) => Promise<void>;
  onDeleteSkill: (detail: SkillDetailResponse) => void;
  onNotify: (msg: string) => void;
  refreshToken: number;
}

type DetailTab = 'preview' | 'topology' | 'files';

export function SkillDetailDrawer({
  installId,
  onClose,
  onSelectInstallation,
  onEdit,
  onOpenSync,
  onToggleSkill,
  onDeleteSkill,
  onNotify,
  refreshToken,
}: SkillDetailDrawerProps) {
  const { lang, t, locale } = useI18n();
  const [detail, setDetail] = useState<SkillDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('preview');
  const [selectedFile, setSelectedFile] = useState<{
    relPath: string;
    content: string;
    truncated: boolean;
  } | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!installId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSelectedFile(null);

    api
      .getDetail(installId)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [installId, refreshToken]);

  if (!installId) return null;

  const inst = detail?.installation;
  const displayName =
    (inst && typeof inst.frontmatter.name === 'string' && inst.frontmatter.name.trim()) ||
    inst?.folderName ||
    t.detailLoadingTitle;

  const handleOpenFile = async (relPath: string) => {
    if (!installId) return;
    setFileLoading(true);
    try {
      const res = await api.readFile(installId, relPath);
      setSelectedFile(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t.toastFileReadFailed);
    } finally {
      setFileLoading(false);
    }
  };

  const handleReveal = async () => {
    if (!installId) return;
    try {
      await api.revealInFinder(installId);
      onNotify(t.toastFinderOpened);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t.toastFinderFailed);
    }
  };

  const handleCopyPath = async (p: string) => {
    try {
      await navigator.clipboard.writeText(p);
      onNotify(t.toastCopied);
    } catch {
      onNotify(t.toastCopyFailed);
    }
  };

  const renderFileTree = (nodes: SkillFileNode[], depth = 0) => {
    return nodes.map((node) => (
      <div key={node.relPath}>
        {node.type === 'directory' ? (
          <div>
            <div
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] font-medium"
              style={{ paddingLeft: `${depth * 14 + 8}px`, color: 'var(--color-body-strong)' }}
            >
              <Folder size={13} style={{ color: 'var(--color-primary)' }} />
              <span className="font-mono-code truncate">{node.name}/</span>
            </div>
            {node.children && renderFileTree(node.children, depth + 1)}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleOpenFile(node.relPath)}
            className="flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-[12.5px] transition-colors cursor-pointer"
            style={{
              paddingLeft: `${depth * 14 + 8}px`,
              backgroundColor:
                selectedFile?.relPath === node.relPath ? 'var(--color-surface-card)' : 'transparent',
              color:
                selectedFile?.relPath === node.relPath ? 'var(--color-ink)' : 'var(--color-body)',
            }}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <FileCode2 size={13} style={{ color: 'var(--color-muted)' }} />
              <span className="font-mono-code truncate">{node.name}</span>
            </span>
            {typeof node.size === 'number' && (
              <span className="ml-2 shrink-0 text-[11px]" style={{ color: 'var(--color-muted-soft)' }}>
                {formatBytes(node.size)}
              </span>
            )}
          </button>
        )}
      </div>
    ));
  };

  return (
    <aside
      className="flex h-full w-full max-w-[580px] shrink-0 flex-col border-l"
      style={{
        backgroundColor: 'var(--color-canvas)',
        borderColor: 'var(--color-hairline)',
      }}
    >
      {/* Top Bar */}
      <div
        className="flex items-start justify-between gap-3 border-b px-6 py-4"
        style={{
          backgroundColor: 'var(--color-surface-soft)',
          borderColor: 'var(--color-hairline)',
        }}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="rounded-full px-2.5 py-0.5 text-[11.5px] font-medium"
              style={{
                backgroundColor: 'var(--color-surface-card)',
                color: 'var(--color-body-strong)',
              }}
            >
              {inst?.sourceName ?? t.detailLoadingBadge}
            </span>
            {inst?.readonly && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
                style={{ backgroundColor: 'var(--color-hairline)', color: 'var(--color-muted)' }}
              >
                <Lock size={10.5} /> {t.detailReadonly}
              </span>
            )}
            {inst?.disabled && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
                style={{ backgroundColor: '#f7ecd6', color: '#8f640d' }}
              >
                <EyeOff size={10.5} /> {t.detailDisabled}
              </span>
            )}
            {inst?.isSymlink && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]"
                style={{
                  backgroundColor: inst.brokenSymlink ? '#fae8e6' : '#e6f4f1',
                  color: inst.brokenSymlink ? '#a83333' : '#266d60',
                }}
              >
                <Link2 size={10.5} />
                {inst.brokenSymlink ? t.detailBrokenLink : t.detailSymlinkShared}
              </span>
            )}
          </div>
          <h2 className="font-display mt-1.5 truncate text-[28px] leading-[1.15]">
            {displayName}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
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

      {/* Action Bar */}
      {detail && inst && (
        <div
          className="flex flex-wrap items-center gap-2 border-b px-6 py-3"
          style={{ borderColor: 'var(--color-hairline-soft)' }}
        >
          {!inst.readonly && !inst.brokenSymlink && (
            <button
              type="button"
              onClick={() => onEdit(detail)}
              className="btn-primary btn-sm"
            >
              <Edit3 size={13} />
              {t.detailEditBtn}
            </button>
          )}

          {!inst.disabled && !inst.brokenSymlink && inst.hasSkillMd && (
            <button
              type="button"
              onClick={() => onOpenSync(inst)}
              className="btn-secondary btn-sm"
            >
              <Share2 size={13} />
              {t.detailSyncBtn}
            </button>
          )}

          {!inst.readonly && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onToggleSkill(inst, inst.disabled);
                } finally {
                  setBusy(false);
                }
              }}
              className="btn-secondary btn-sm"
            >
              {inst.disabled ? (
                <>
                  <Eye size={13} style={{ color: 'var(--color-success)' }} /> {t.actionEnable}
                </>
              ) : (
                <>
                  <EyeOff size={13} /> {t.actionDisable}
                </>
              )}
            </button>
          )}

          <button type="button" onClick={handleReveal} className="btn-secondary btn-sm">
            <FolderOpen size={13} />
            Finder
          </button>

          {!inst.readonly && (
            <button
              type="button"
              onClick={() => onDeleteSkill(detail)}
              className="btn-danger btn-sm ml-auto"
            >
              <Trash2 size={13} />
              {inst.isSymlink ? t.detailRemoveLinkBtn : t.detailSafeDeleteBtn}
            </button>
          )}
        </div>
      )}

      {/* Tabs */}
      <div
        className="flex items-center gap-1 border-b px-6 py-2"
        style={{ borderColor: 'var(--color-hairline-soft)' }}
      >
        {(
          [
            ['preview', t.detailTabPreview],
            ['topology', t.detailTabTopology(detail?.relatedInstallations.length ?? 0)],
            ['files', t.detailTabFiles(inst?.fileCount ?? 0)],
          ] as Array<[DetailTab, string]>
        ).map(([id, label]) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className="rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--color-surface-card)' : 'transparent',
                color: active ? 'var(--color-ink)' : 'var(--color-muted)',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        {loading && (
          <div className="py-12 text-center text-[13.5px]" style={{ color: 'var(--color-muted)' }}>
            {t.detailLoadingBody}
          </div>
        )}

        {error && (
          <div
            className="rounded-xl border p-4 text-[13.5px]"
            style={{
              backgroundColor: '#fae8e6',
              borderColor: 'rgba(198,69,69,0.3)',
              color: '#a83333',
            }}
          >
            {error}
          </div>
        )}

        {!loading && !error && detail && inst && (
          <>
            {/* Diagnostic alerts if any */}
            {inst.issues.length > 0 && (
              <div
                className="mb-5 rounded-xl border p-3.5"
                style={{
                  backgroundColor: '#f7ecd6',
                  borderColor: 'rgba(212, 160, 23, 0.35)',
                }}
              >
                <div className="flex items-center gap-1.5 text-[12.5px] font-medium" style={{ color: '#8f640d' }}>
                  <AlertCircle size={14} /> {t.detailDiagAlertTitle}
                </div>
                <ul className="mt-1.5 space-y-1 text-[12.5px]" style={{ color: '#6b4c09' }}>
                  {inst.issues.map((iss, idx) => (
                    <li key={idx}>• {formatDiagnosticIssue(iss, inst, lang)}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* TAB 1: Preview & Metadata */}
            {activeTab === 'preview' && (
              <div className="space-y-5">
                {/* Dark Path & Digest Chrome Card */}
                <div
                  className="rounded-xl p-4"
                  style={{
                    backgroundColor: 'var(--color-surface-dark)',
                    color: 'var(--color-on-dark)',
                  }}
                >
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-[1.2px]" style={{ color: 'var(--color-on-dark-soft)' }}>
                    <span>ENTRY PATH</span>
                    <button
                      type="button"
                      onClick={() => handleCopyPath(inst.entryPath)}
                      className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                      style={{ color: 'var(--color-on-dark)' }}
                    >
                      <Copy size={11} /> {t.detailCopy}
                    </button>
                  </div>
                  <div className="font-mono-code mt-1 break-all text-[12.5px]">
                    {inst.entryPath}
                  </div>

                  {inst.isSymlink && inst.resolvedPath && (
                    <div
                      className="mt-2.5 border-t pt-2.5"
                      style={{ borderColor: 'var(--color-surface-dark-elevated)' }}
                    >
                      <div
                        className="text-[11px] uppercase tracking-[1.2px]"
                        style={{ color: 'var(--color-accent-teal)' }}
                      >
                        SYMLINK TARGET → REALPATH
                      </div>
                      <div className="font-mono-code mt-1 break-all text-[12px]" style={{ color: 'var(--color-on-dark-soft)' }}>
                        {inst.resolvedPath}
                      </div>
                    </div>
                  )}

                  <div
                    className="mt-3 flex flex-wrap gap-4 border-t pt-2.5 text-[11.5px]"
                    style={{
                      borderColor: 'var(--color-surface-dark-elevated)',
                      color: 'var(--color-on-dark-soft)',
                    }}
                  >
                    <span className="font-mono-code">hash: {inst.contentHash ?? '—'}</span>
                    <span>{t.filesCount(inst.fileCount)} · {formatBytes(inst.totalSizeBytes)}</span>
                    <span>{t.detailUpdated(formatRelativeDate(inst.updatedAt, locale))}</span>
                  </div>
                </div>

                {/* Usage Activity Summary */}
                {(() => {
                  const usage = detail.groupUsage ?? inst.usage;
                  return (
                    <div
                      className="rounded-xl p-4"
                      style={{ backgroundColor: 'var(--color-surface-card)' }}
                    >
                      <div
                        className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[1.2px]"
                        style={{ color: 'var(--color-muted)' }}
                      >
                        <Clock size={12} style={{ color: 'var(--color-primary)' }} />
                        {t.detailUsageTitle}
                      </div>

                      {inst.sourceKind === 'builtin' ? (
                        <p className="mt-2 text-[13px]" style={{ color: 'var(--color-muted)' }}>
                          {t.detailUsageBuiltinNote}
                        </p>
                      ) : (
                        <dl className="mt-2.5 grid grid-cols-[108px_1fr] gap-x-3 gap-y-2 text-[13px]">
                          <dt className="text-[12px]" style={{ color: 'var(--color-muted)' }}>
                            {t.detailUsageLastUsed}
                          </dt>
                          <dd style={{ color: 'var(--color-ink)' }}>
                            {usage.lastUsedAt
                              ? `${formatRelativeDate(usage.lastUsedAt, locale)} (${t.detailUsageIdleDays(usage.idleDays ?? 0)})`
                              : t.detailUsageNeverValue}
                          </dd>

                          <dt className="text-[12px]" style={{ color: 'var(--color-muted)' }}>
                            {t.detailUsageCount}
                          </dt>
                          <dd style={{ color: 'var(--color-ink)' }}>
                            {t.detailUsageCountValue(usage.usageCount)}
                          </dd>

                          {usage.usedByAgents.length > 0 && (
                            <>
                              <dt className="text-[12px]" style={{ color: 'var(--color-muted)' }}>
                                {t.detailUsageAgents}
                              </dt>
                              <dd className="flex flex-wrap gap-1.5">
                                {usage.usedByAgents.map((agent) => (
                                  <span
                                    key={agent}
                                    className="rounded-full px-2 py-0.5 text-[11.5px] font-medium"
                                    style={{
                                      backgroundColor: 'var(--color-canvas)',
                                      color: 'var(--color-body-strong)',
                                    }}
                                  >
                                    {agent}
                                  </span>
                                ))}
                              </dd>
                            </>
                          )}

                          {usage.installedAt && (
                            <>
                              <dt className="text-[12px]" style={{ color: 'var(--color-muted)' }}>
                                {t.detailUsageInstalledAt}
                              </dt>
                              <dd style={{ color: 'var(--color-ink)' }}>
                                {formatRelativeDate(usage.installedAt, locale)}
                              </dd>
                            </>
                          )}

                          <dt className="text-[12px]" style={{ color: 'var(--color-muted)' }}>
                            {t.detailUsageBasis}
                          </dt>
                          <dd className="text-[12.5px]" style={{ color: 'var(--color-muted)' }}>
                            {usage.source === 'log'
                              ? t.detailUsageBasisLog
                              : usage.source === 'fallback_mtime'
                                ? t.detailUsageBasisMtime
                                : t.detailUsageBasisNone}
                          </dd>
                        </dl>
                      )}
                    </div>
                  );
                })()}

                {/* Frontmatter Summary */}
                {Object.keys(inst.frontmatter).length > 0 && (
                  <div
                    className="rounded-xl p-4"
                    style={{ backgroundColor: 'var(--color-surface-card)' }}
                  >
                    <div
                      className="text-[11px] font-medium uppercase tracking-[1.2px]"
                      style={{ color: 'var(--color-muted)' }}
                    >
                      FRONTMATTER
                    </div>
                    <dl className="mt-2.5 space-y-2 text-[13px]">
                      {Object.entries(inst.frontmatter).map(([k, v]) => (
                        <div key={k} className="grid grid-cols-[110px_1fr] gap-2">
                          <dt className="font-mono-code text-[12px]" style={{ color: 'var(--color-muted)' }}>
                            {k}
                          </dt>
                          <dd className="break-words" style={{ color: 'var(--color-ink)' }}>
                            {typeof v === 'string' ? v : JSON.stringify(v)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                {/* Rendered SKILL.md */}
                {detail.markdownBody !== null ? (
                  <article className="skill-prose pt-1">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {detail.markdownBody}
                    </ReactMarkdown>
                  </article>
                ) : (
                  <div
                    className="rounded-xl border p-6 text-center text-[13.5px]"
                    style={{
                      backgroundColor: 'var(--color-surface-soft)',
                      borderColor: 'var(--color-hairline)',
                      color: 'var(--color-muted)',
                    }}
                  >
                    {t.detailNoSkillMdPrefix}
                    <code className="font-mono-code">SKILL.md</code>
                    {t.detailNoSkillMdSuffix}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Cross-Agent Topology */}
            {activeTab === 'topology' && (
              <div className="space-y-4">
                {detail.reverseSymlinkRefs.length > 0 && (
                  <div
                    className="rounded-xl p-4 text-[13px]"
                    style={{ backgroundColor: '#e6f4f1', color: '#1f574d' }}
                  >
                    <strong>{t.detailSharedNoticeTitle}</strong>
                    {t.detailSharedNoticeBody(
                      detail.reverseSymlinkRefs.length,
                      detail.reverseSymlinkRefs
                        .map((r) => r.sourceName)
                        .join(lang === 'zh' ? '、' : ', ')
                    )}
                  </div>
                )}

                <div className="space-y-2.5">
                  {detail.relatedInstallations.map((rel) => {
                    const isCurrent = rel.id === inst.id;
                    const sameReal =
                      rel.resolvedPath && inst.resolvedPath && rel.resolvedPath === inst.resolvedPath;
                    const sameHash =
                      rel.contentHash && inst.contentHash && rel.contentHash === inst.contentHash;

                    return (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => onSelectInstallation(rel)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer"
                        style={{
                          backgroundColor: isCurrent
                            ? 'var(--color-surface-card)'
                            : 'var(--color-canvas)',
                          borderColor: isCurrent
                            ? 'var(--color-primary)'
                            : 'var(--color-hairline)',
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[13.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
                              {rel.sourceName}
                            </span>
                            {rel.isSymlink ? (
                              <span className="text-[11.5px]" style={{ color: '#266d60' }}>
                                {t.badgeSymlink}
                              </span>
                            ) : (
                              <span className="text-[11.5px]" style={{ color: 'var(--color-muted)' }}>
                                {t.badgeDirectory}
                              </span>
                            )}
                            {rel.disabled && (
                              <span className="text-[11.5px]" style={{ color: '#8f640d' }}>
                                {t.detailDisabled}
                              </span>
                            )}
                            {!isCurrent && sameReal && (
                              <span
                                className="rounded-full px-2 py-0.5 text-[11px]"
                                style={{ backgroundColor: '#e9f3ec', color: '#2f6d40' }}
                              >
                                {t.detailRelSameSource}
                              </span>
                            )}
                            {!isCurrent && !sameReal && sameHash && (
                              <span
                                className="rounded-full px-2 py-0.5 text-[11px]"
                                style={{ backgroundColor: '#f7ecd6', color: '#8f640d' }}
                              >
                                {t.detailRelSameCopy}
                              </span>
                            )}
                            {!isCurrent && !sameReal && !sameHash && (
                              <span
                                className="rounded-full px-2 py-0.5 text-[11px]"
                                style={{ backgroundColor: '#fae8e6', color: '#a83333' }}
                              >
                                {t.detailRelDiffContent}
                              </span>
                            )}
                          </div>
                          <div
                            className="font-mono-code mt-1 truncate text-[11.5px]"
                            style={{ color: 'var(--color-muted)' }}
                          >
                            {rel.entryPath}
                          </div>
                        </div>
                        <ChevronRight size={15} style={{ color: 'var(--color-muted-soft)' }} />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: File Explorer */}
            {activeTab === 'files' && (
              <div className="space-y-4">
                <div
                  className="rounded-xl border p-3"
                  style={{
                    backgroundColor: 'var(--color-surface-soft)',
                    borderColor: 'var(--color-hairline)',
                  }}
                >
                  {detail.files.length > 0 ? (
                    renderFileTree(detail.files)
                  ) : (
                    <div className="py-4 text-center text-[13px]" style={{ color: 'var(--color-muted)' }}>
                      {t.detailEmptyDir}
                    </div>
                  )}
                </div>

                {fileLoading && (
                  <div className="text-[13px]" style={{ color: 'var(--color-muted)' }}>
                    {t.detailLoadingFile}
                  </div>
                )}

                {selectedFile && !fileLoading && (
                  <div
                    className="overflow-hidden rounded-xl"
                    style={{ backgroundColor: 'var(--color-surface-dark)' }}
                  >
                    <div
                      className="flex items-center justify-between border-b px-4 py-2.5 text-[12px]"
                      style={{
                        borderColor: 'var(--color-surface-dark-elevated)',
                        color: 'var(--color-on-dark)',
                      }}
                    >
                      <span className="font-mono-code">{selectedFile.relPath}</span>
                      {selectedFile.truncated && (
                        <span style={{ color: 'var(--color-accent-amber)' }}>{t.detailTruncated}</span>
                      )}
                    </div>
                    <pre
                      className="font-mono-code m-0 max-h-[380px] overflow-auto p-4 text-[12.5px] leading-[1.6]"
                      style={{
                        backgroundColor: 'var(--color-surface-dark-soft)',
                        color: 'var(--color-on-dark)',
                      }}
                    >
                      {selectedFile.content}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
