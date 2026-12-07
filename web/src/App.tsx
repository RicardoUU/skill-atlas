import type {
  ScanResult,
  SkillDetailResponse,
  SkillInstallation,
} from '@shared/types';
import { CheckCircle2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api/client';
import { AgentListView } from './components/AgentListView';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { DiagnosticsView } from './components/DiagnosticsView';
import { type NavView, Sidebar } from './components/Sidebar';
import { SkillDetailDrawer } from './components/SkillDetailDrawer';
import { SkillEditorModal } from './components/SkillEditorModal';
import { SkillMatrixView } from './components/SkillMatrixView';
import { SourcesModal } from './components/SourcesModal';
import { SyncModal } from './components/SyncModal';

export function App() {
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<NavView>({ type: 'matrix' });
  const [selectedInstallId, setSelectedInstallId] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeView]);

  // Modals
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [editorState, setEditorState] = useState<
    | { mode: 'create'; defaultSourceId?: string }
    | { mode: 'edit'; detail: SkillDetailResponse }
    | null
  >(null);
  const [syncTarget, setSyncTarget] = useState<SkillInstallation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SkillDetailResponse | null>(null);

  // Toast
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchScan = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.scan();
      setScan(res);
      setRefreshToken((n) => n + 1);
      // Clear selectedInstallId if it no longer exists after mutation
      setSelectedInstallId((current) =>
        current && res.installations.some((i) => i.id === current) ? current : null
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchScan();
  }, [fetchScan]);

  // Escape closes modals / drawer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (deleteTarget) setDeleteTarget(null);
      else if (syncTarget) setSyncTarget(null);
      else if (editorState) setEditorState(null);
      else if (sourcesOpen) setSourcesOpen(false);
      else if (selectedInstallId) setSelectedInstallId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteTarget, syncTarget, editorState, sourcesOpen, selectedInstallId]);

  const handleToggleSkill = async (inst: SkillInstallation, enable: boolean) => {
    try {
      await api.toggleSkill(inst.id, enable);
      notify(enable ? `已恢复启用 ${inst.folderName}` : `已停用 ${inst.folderName}`);
      await fetchScan();
    } catch (err) {
      notify(err instanceof Error ? err.message : '操作失败');
    }
  };

  const handleSyncSkill = async (payload: {
    installId: string;
    targetSourceIds: string[];
    mode: 'symlink' | 'copy';
    overwrite: boolean;
  }) => {
    const res = await api.syncSkill(payload);
    const created = res.applied.filter((a) => a.action === 'created' || a.action === 'overwritten').length;
    const skipped = res.applied.filter((a) => a.action === 'skipped').length;
    notify(`分发完成：成功 ${created} 个${skipped > 0 ? `，跳过 ${skipped} 个` : ''}`);
    await fetchScan();
  };

  const handleDedupe = async (canonicalInstallId: string, targetInstallIds: string[]) => {
    try {
      const res = await api.dedupeSkill({ canonicalInstallId, targetInstallIds });
      notify(`已归档至 ~/.agents/skills，并将 ${res.replacedCount} 处副本转为软链接`);
      await fetchScan();
    } catch (err) {
      notify(err instanceof Error ? err.message : '归档失败');
    }
  };

  const handleDeleteDirect = async (inst: SkillInstallation) => {
    try {
      const detail = await api.getDetail(inst.id);
      setDeleteTarget(detail);
    } catch (err) {
      notify(err instanceof Error ? err.message : '无法加载删除确认信息');
    }
  };

  const handleConfirmDelete = async (installId: string) => {
    const res = await api.deleteSkill(installId);
    notify(
      res.mode === 'unlinked'
        ? '已移除软链接（源文件未受影响）'
        : '已安全移入 ~/.skill-manager/trash/'
    );
    setSelectedInstallId(null);
    await fetchScan();
  };

  return (
    <div
      className="flex h-screen w-screen overflow-hidden"
      style={{ backgroundColor: 'var(--color-canvas)' }}
    >
      <Sidebar
        scan={scan}
        activeView={activeView}
        loading={loading}
        onSelectView={setActiveView}
        onRefresh={fetchScan}
        onOpenSources={() => setSourcesOpen(true)}
        onOpenCreate={() => setEditorState({ mode: 'create' })}
      />

      {/* Main Content Area */}
      <main ref={mainRef} className="flex-1 overflow-y-auto px-7 py-7 lg:px-10">
        {loadError && (
          <div
            className="mx-auto max-w-[700px] rounded-xl border p-6"
            style={{
              backgroundColor: '#fae8e6',
              borderColor: 'rgba(198,69,69,0.35)',
              color: '#a83333',
            }}
          >
            <div className="font-display text-[22px]">无法连接到本地扫描服务</div>
            <p className="mt-1 text-[13.5px]">{loadError}</p>
            <button type="button" onClick={fetchScan} className="btn-secondary btn-sm mt-3">
              重试连接
            </button>
          </div>
        )}

        {!scan && loading && !loadError && (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <div className="font-display text-[28px]">正在扫描本机 Agent Skills...</div>
              <p className="mt-1 text-[13.5px]" style={{ color: 'var(--color-muted)' }}>
                解析软链接拓扑、Frontmatter 与文件摘要
              </p>
            </div>
          </div>
        )}

        {scan && activeView.type === 'matrix' && (
          <SkillMatrixView
            scan={scan}
            selectedInstallId={selectedInstallId}
            onSelectInstallation={(inst) => setSelectedInstallId(inst.id)}
            onOpenSync={(inst) => setSyncTarget(inst)}
            onJumpDiagnostics={() => setActiveView({ type: 'diagnostics' })}
          />
        )}

        {scan && activeView.type === 'diagnostics' && (
          <DiagnosticsView
            scan={scan}
            onSelectInstallation={(inst) => setSelectedInstallId(inst.id)}
            onDedupeToHub={handleDedupe}
            onDeleteInstallation={handleDeleteDirect}
          />
        )}

        {scan && activeView.type === 'agent' && (
          <AgentListView
            scan={scan}
            agentGroup={activeView.agentGroup}
            selectedInstallId={selectedInstallId}
            onSelectInstallation={(inst) => setSelectedInstallId(inst.id)}
            onToggleSkill={handleToggleSkill}
            onOpenSync={(inst) => setSyncTarget(inst)}
            onOpenCreate={(defaultSourceId) =>
              setEditorState({ mode: 'create', defaultSourceId })
            }
          />
        )}
      </main>

      {/* Right Slide-Over Detail Drawer */}
      <SkillDetailDrawer
        installId={selectedInstallId}
        refreshToken={refreshToken}
        onClose={() => setSelectedInstallId(null)}
        onSelectInstallation={(inst) => setSelectedInstallId(inst.id)}
        onEdit={(detail) => setEditorState({ mode: 'edit', detail })}
        onOpenSync={(inst) => setSyncTarget(inst)}
        onToggleSkill={handleToggleSkill}
        onDeleteSkill={(detail) => setDeleteTarget(detail)}
        onNotify={notify}
      />

      {/* Modals */}
      {sourcesOpen && scan && (
        <SourcesModal
          sources={scan.sources}
          onClose={() => setSourcesOpen(false)}
          onToggleSource={async (id, enabled) => {
            await api.setSourceEnabled(id, enabled);
            notify(enabled ? '已启用该数据源' : '已隐藏该数据源');
            await fetchScan();
          }}
          onAddCustomSource={async (input) => {
            await api.addCustomSource(input);
            notify(`已添加数据源「${input.name}」`);
            await fetchScan();
          }}
          onRemoveCustomSource={async (id) => {
            await api.removeCustomSource(id);
            notify('已移除自定义数据源');
            await fetchScan();
          }}
        />
      )}

      {editorState && scan && (
        <SkillEditorModal
          mode={editorState.mode}
          detail={editorState.mode === 'edit' ? editorState.detail : null}
          defaultSourceId={editorState.mode === 'create' ? editorState.defaultSourceId : undefined}
          sources={scan.sources}
          onClose={() => setEditorState(null)}
          onSaveEdit={async (id, rawContent) => {
            await api.updateContent(id, rawContent);
            notify('已保存 SKILL.md');
            await fetchScan();
          }}
          onCreate={async (payload) => {
            const res = await api.createSkill(payload);
            notify(
              `已创建 Skill「${payload.folderName}」${
                res.linkedCount > 0 ? `并软链至 ${res.linkedCount} 个 Agent` : ''
              }`
            );
            await fetchScan();
          }}
        />
      )}

      {syncTarget && scan && (
        <SyncModal
          installation={syncTarget}
          sources={scan.sources}
          allInstallations={scan.installations}
          onClose={() => setSyncTarget(null)}
          onSync={handleSyncSkill}
        />
      )}

      {deleteTarget && (
        <DeleteConfirmModal
          detail={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleConfirmDelete}
        />
      )}

      {/* Dark Floating Toast (DESIGN.md surface-dark floating chrome) */}
      {toast && (
        <div
          className="fixed right-6 bottom-6 z-50 flex items-center gap-2.5 rounded-xl px-4 py-3 text-[13.5px] shadow-md"
          style={{
            backgroundColor: 'var(--color-surface-dark)',
            color: 'var(--color-on-dark)',
          }}
        >
          <CheckCircle2 size={15} style={{ color: 'var(--color-accent-teal)' }} />
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 opacity-70 hover:opacity-100"
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
