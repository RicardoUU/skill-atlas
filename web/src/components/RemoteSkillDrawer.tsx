import type {
  RemoteSkillDetail,
  RemoteSkillFileContent,
  RemoteSkillFileEntry,
  RemoteSkillSummary,
} from '@shared/types';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Folder,
  RefreshCw,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { api } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { formatBytes } from './BrandMark';

interface RemoteSkillDrawerProps {
  skill: RemoteSkillSummary | null;
  refreshToken: number;
  onClose: () => void;
  onOpenInstall: (skill: RemoteSkillSummary) => void;
  onNotify: (msg: string) => void;
}

type RemoteDetailTab = 'preview' | 'files';

interface TreeNode {
  name: string;
  relPath: string;
  type: 'directory' | 'file';
  size?: number;
  children?: TreeNode[];
}

function buildRemoteFileTree(files: RemoteSkillFileEntry[]): TreeNode[] {
  const root: TreeNode[] = [];

  for (const file of files) {
    const parts = file.relPath.split('/').filter(Boolean);
    let current = root;
    let accum = '';

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      accum = accum ? `${accum}/${part}` : part;
      const isFile = i === parts.length - 1;

      if (isFile) {
        current.push({
          name: part,
          relPath: file.relPath,
          type: 'file',
          size: file.size,
        });
      } else {
        let dir = current.find((n) => n.type === 'directory' && n.name === part);
        if (!dir) {
          dir = {
            name: part,
            relPath: accum,
            type: 'directory',
            children: [],
          };
          current.push(dir);
        }
        current = dir.children ?? (dir.children = []);
      }
    }
  }

  const sortNodes = (nodes: TreeNode[]): TreeNode[] => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
      if (a.name === 'SKILL.md') return -1;
      if (b.name === 'SKILL.md') return 1;
      return a.name.localeCompare(b.name);
    });
    for (const node of nodes) {
      if (node.children) sortNodes(node.children);
    }
    return nodes;
  };

  return sortNodes(root);
}

export function RemoteSkillDrawer({
  skill,
  refreshToken,
  onClose,
  onOpenInstall,
  onNotify,
}: RemoteSkillDrawerProps) {
  const { lang, t } = useI18n();
  const [detail, setDetail] = useState<RemoteSkillDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<RemoteDetailTab>('preview');
  const [selectedFile, setSelectedFile] = useState<RemoteSkillFileContent | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [retryCounter, setRetryCounter] = useState(0);

  const loadDetail = useCallback(() => {
    if (!skill) {
      setDetail(null);
      return () => {};
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSelectedFile(null);

    api
      .getRemoteSkillDetail(skill.catalogId, skill.skillPath)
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
  }, [skill]);

  useEffect(() => {
    setActiveTab('preview');
  }, [skill?.id]);

  useEffect(() => {
    return loadDetail();
  }, [loadDetail, refreshToken, retryCounter]);

  const fileTree = useMemo(
    () => buildRemoteFileTree(detail?.files ?? []),
    [detail?.files]
  );

  if (!skill) return null;

  const activeSkill = detail?.skill ?? skill;
  const installedLocally = skill.installedLocally || activeSkill.installedLocally;
  const installedAgents =
    activeSkill.installedAgents.length > 0 ? activeSkill.installedAgents : skill.installedAgents;

  const displayName =
    (typeof detail?.frontmatter.name === 'string' && detail.frontmatter.name.trim()) ||
    activeSkill.name ||
    activeSkill.folderName ||
    t.remoteDrawerTitleFallback;

  const handleOpenFile = async (relPath: string) => {
    setFileLoading(true);
    try {
      const res = await api.readRemoteSkillFile(skill.catalogId, skill.skillPath, relPath);
      setSelectedFile(res);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : t.toastFileReadFailed);
    } finally {
      setFileLoading(false);
    }
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(t.toastCopied);
    } catch {
      onNotify(t.toastCopyFailed);
    }
  };

  const renderTree = (nodes: TreeNode[], depth = 0) =>
    nodes.map((node) => (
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
            {node.children && renderTree(node.children, depth + 1)}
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
              {activeSkill.vendorName}
            </span>
            {activeSkill.category && (
              <span
                className="font-mono-code rounded-full px-2 py-0.5 text-[11px]"
                style={{
                  backgroundColor: 'var(--color-hairline-soft)',
                  color: 'var(--color-muted)',
                }}
              >
                {activeSkill.category}
              </span>
            )}
            {installedLocally && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                style={{ backgroundColor: '#e9f3ec', color: '#2f6d40' }}
              >
                <CheckCircle2 size={11} style={{ color: 'var(--color-success)' }} />
                {t.exploreInstalledBadge}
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

      {/* Action Bar */}
      <div
        className="flex flex-wrap items-center gap-2 border-b px-6 py-3"
        style={{ borderColor: 'var(--color-hairline-soft)' }}
      >
        <button
          type="button"
          onClick={() => onOpenInstall(skill)}
          className="btn-primary btn-sm"
        >
          <Download size={13.5} />
          {installedLocally ? t.remoteDrawerReinstallBtn : t.remoteDrawerInstallBtn}
        </button>

        <a
          href={activeSkill.githubUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary btn-sm no-underline"
        >
          <ExternalLink size={13} />
          {t.remoteDrawerOpenGithub}
        </a>
      </div>

      {/* Tabs */}
      <div
        className="flex items-center gap-1 border-b px-6 py-2"
        style={{ borderColor: 'var(--color-hairline-soft)' }}
      >
        {(
          [
            ['preview', t.remoteDrawerTabPreview],
            ['files', t.remoteDrawerTabFiles(detail?.files.length ?? activeSkill.fileCount)],
          ] as Array<[RemoteDetailTab, string]>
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
            {t.remoteDrawerLoading}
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
            <div>{error}</div>
            <button
              type="button"
              onClick={() => setRetryCounter((n) => n + 1)}
              className="btn-secondary btn-sm mt-3"
            >
              <RefreshCw size={12.5} />
              {t.remoteDrawerRetry}
            </button>
          </div>
        )}

        {!loading && !error && (
          <>
            {/* TAB 1: Preview & Metadata */}
            {activeTab === 'preview' && (
              <div className="space-y-5">
                {/* Dark GitHub Source Card */}
                <div
                  className="rounded-xl p-4"
                  style={{
                    backgroundColor: 'var(--color-surface-dark)',
                    color: 'var(--color-on-dark)',
                  }}
                >
                  <div
                    className="flex items-center justify-between text-[11px] uppercase tracking-[1.2px]"
                    style={{ color: 'var(--color-on-dark-soft)' }}
                  >
                    <span>{t.remoteDrawerSourceLabel}</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(`${activeSkill.owner}/${activeSkill.repo}/${activeSkill.skillPath}`)
                        }
                        className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                        style={{ color: 'var(--color-on-dark)' }}
                      >
                        <Copy size={11} /> {t.detailCopy}
                      </button>
                      <a
                        href={activeSkill.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 hover:underline"
                        style={{ color: 'var(--color-accent-teal)' }}
                      >
                        <ExternalLink size={11} />
                        {t.remoteDrawerOpenGithub}
                      </a>
                    </div>
                  </div>
                  <div className="font-mono-code mt-1 break-all text-[12.5px]">
                    {activeSkill.owner}/{activeSkill.repo}
                  </div>

                  <div
                    className="mt-2.5 border-t pt-2.5"
                    style={{ borderColor: 'var(--color-surface-dark-elevated)' }}
                  >
                    <div
                      className="text-[11px] uppercase tracking-[1.2px]"
                      style={{ color: 'var(--color-on-dark-soft)' }}
                    >
                      {t.remoteDrawerPathLabel}
                    </div>
                    <div
                      className="font-mono-code mt-1 break-all text-[12px]"
                      style={{ color: 'var(--color-on-dark)' }}
                    >
                      {activeSkill.skillPath}
                    </div>
                  </div>

                  <div
                    className="mt-3 flex flex-wrap gap-4 border-t pt-2.5 text-[11.5px]"
                    style={{
                      borderColor: 'var(--color-surface-dark-elevated)',
                      color: 'var(--color-on-dark-soft)',
                    }}
                  >
                    <span className="font-mono-code">
                      {t.remoteDrawerBranchLabel}: {activeSkill.branch}
                    </span>
                    <span>
                      {t.filesCount(activeSkill.fileCount)} · {formatBytes(activeSkill.totalSizeBytes)}
                    </span>
                  </div>
                </div>

                {/* Installed Locally Banner */}
                {installedLocally && (
                  <div
                    className="rounded-xl p-3.5 text-[13px]"
                    style={{ backgroundColor: '#e9f3ec', color: '#245832' }}
                  >
                    <strong>{t.remoteDrawerInstalledBannerTitle}</strong>{' '}
                    {installedAgents.length > 0
                      ? t.remoteDrawerInstalledBannerBody(
                          installedAgents.join(lang === 'zh' ? '、' : ', ')
                        )
                      : t.remoteDrawerInstalledBannerGeneric}
                  </div>
                )}

                {/* Frontmatter Summary */}
                {detail && Object.keys(detail.frontmatter).length > 0 && (
                  <div
                    className="rounded-xl p-4"
                    style={{ backgroundColor: 'var(--color-surface-card)' }}
                  >
                    <div
                      className="text-[11px] font-medium uppercase tracking-[1.2px]"
                      style={{ color: 'var(--color-muted)' }}
                    >
                      {t.remoteDrawerFrontmatter}
                    </div>
                    <dl className="mt-2.5 space-y-2 text-[13px]">
                      {Object.entries(detail.frontmatter).map(([k, v]) => (
                        <div key={k} className="grid grid-cols-[110px_1fr] gap-2">
                          <dt
                            className="font-mono-code text-[12px]"
                            style={{ color: 'var(--color-muted)' }}
                          >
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
                {detail && detail.markdownBody.trim() ? (
                  <article className="skill-prose pt-1">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {detail.markdownBody}
                    </ReactMarkdown>
                  </article>
                ) : (
                  detail && (
                    <div
                      className="rounded-xl border p-6 text-center text-[13.5px]"
                      style={{
                        backgroundColor: 'var(--color-surface-soft)',
                        borderColor: 'var(--color-hairline)',
                        color: 'var(--color-muted)',
                      }}
                    >
                      {t.remoteDrawerNoBody}
                    </div>
                  )
                )}
              </div>
            )}

            {/* TAB 2: Remote Files */}
            {activeTab === 'files' && detail && (
              <div className="space-y-4">
                <p className="text-[12.5px]" style={{ color: 'var(--color-muted)' }}>
                  {t.remoteDrawerFilesHint}
                </p>

                <div
                  className="rounded-xl border p-3"
                  style={{
                    backgroundColor: 'var(--color-surface-soft)',
                    borderColor: 'var(--color-hairline)',
                  }}
                >
                  {fileTree.length > 0 ? (
                    renderTree(fileTree)
                  ) : (
                    <div className="py-4 text-center text-[13px]" style={{ color: 'var(--color-muted)' }}>
                      {t.remoteDrawerNoFiles}
                    </div>
                  )}
                </div>

                {fileLoading && (
                  <div className="text-[13px]" style={{ color: 'var(--color-muted)' }}>
                    {t.remoteDrawerLoadingFile}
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
                      <span className="font-mono-code truncate">{selectedFile.relPath}</span>
                      {selectedFile.truncated && (
                        <span className="ml-2 shrink-0" style={{ color: 'var(--color-accent-amber)' }}>
                          {t.detailTruncated}
                        </span>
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
