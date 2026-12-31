import type {
  AddRemoteCatalogInput,
  InstallRemoteSkillRequest,
  RemoteSkillSummary,
  ScanResult,
  SkillDetailResponse,
  SkillInstallation,
} from '@shared/types';
import { CheckCircle2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api/client';
import { AddRemoteRepoModal } from './components/AddRemoteRepoModal';
import { AgentListView } from './components/AgentListView';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { DiagnosticsView } from './components/DiagnosticsView';
import { ExploreView } from './components/ExploreView';
import { InstallRemoteModal } from './components/InstallRemoteModal';
import { RemoteSkillDrawer } from './components/RemoteSkillDrawer';
import { type NavView, Sidebar } from './components/Sidebar';
import { SkillDetailDrawer } from './components/SkillDetailDrawer';
import { SkillEditorModal } from './components/SkillEditorModal';
import { SkillMatrixView } from './components/SkillMatrixView';
import { SourcesModal } from './components/SourcesModal';
import { SyncModal } from './components/SyncModal';
import { useI18n } from './i18n/I18nContext';

export function App() {
  const { t } = useI18n();
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<NavView>({ type: 'matrix' });
  const [selectedInstallId, setSelectedInstallId] = useState<string | null>(null);
  const [selectedRemoteSkill, setSelectedRemoteSkill] = useState<RemoteSkillSummary | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);
  const [exploreRefreshToken, setExploreRefreshToken] = useState(0);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [activeView]);

  const handleSelectView = useCallback((view: NavView) => {
    setActiveView(view);
    if (view.type === 'explore') {
      setSelectedInstallId(null);
    } else {
      setSelectedRemoteSkill(null);
    }
  }, []);

  // Modals
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [editingDetail, setEditingDetail] = useState<SkillDetailResponse | null>(null);
  const [syncTarget, setSyncTarget] = useState<SkillInstallation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SkillDetailResponse | null>(null);
  const [installRemoteTarget, setInstallRemoteTarget] = useState<RemoteSkillSummary | null>(null);
  const [addRepoOpen, setAddRepoOpen] = useState(false);

  // Toast
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchScan = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.scan();
      setScan(res);
      setRefreshToken((n) => n + 1);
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
      if (addRepoOpen) setAddRepoOpen(false);
      else if (installRemoteTarget) setInstallRemoteTarget(null);
      else if (deleteTarget) setDeleteTarget(null);
      else if (syncTarget) setSyncTarget(null);
      else if (editingDetail) setEditingDetail(null);
      else if (sourcesOpen) setSourcesOpen(false);
      else if (selectedRemoteSkill) setSelectedRemoteSkill(null);
      else if (selectedInstallId) setSelectedInstallId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    addRepoOpen,
    installRemoteTarget,
    deleteTarget,
    syncTarget,
    editingDetail,
    sourcesOpen,
    selectedRemoteSkill,
    selectedInstallId,
  ]);

  const handleToggleSkill = async (inst: SkillInstallation, enable: boolean) => {
    try {
      await api.toggleSkill(inst.id, enable);
      notify(enable ? t.toastEnabled(inst.folderName) : t.toastDisabled(inst.folderName));
      await fetchScan();
    } catch (err) {
      notify(err instanceof Error ? err.message : t.toastOpFailed);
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
    notify(t.toastSyncDone(created, skipped));
    await fetchScan();
  };

  const handleDedupe = async (canonicalInstallId: string, targetInstallIds: string[]) => {
    try {
      const res = await api.dedupeSkill({ canonicalInstallId, targetInstallIds });
      notify(t.toastDedupeDone(res.replacedCount));
      await fetchScan();
    } catch (err) {
      notify(err instanceof Error ? err.message : t.toastDedupeFailed);
    }
  };

  const handleDeleteDirect = async (inst: SkillInstallation) => {
    try {
      const detail = await api.getDetail(inst.id);
      setDeleteTarget(detail);
    } catch (err) {
      notify(err instanceof Error ? err.message : t.toastDeleteLoadFailed);
    }
  };

  const handleConfirmDelete = async (installId: string) => {
    const res = await api.deleteSkill(installId);
    notify(res.mode === 'unlinked' ? t.toastUnlinked : t.toastTrashed);
    setSelectedInstallId(null);
    await fetchScan();
  };

  const handleInstallRemote = async (payload: InstallRemoteSkillRequest) => {
    const res = await api.installRemoteSkill(payload);
    const createdLinks = res.links.filter(
      (l) => l.action === 'created' || l.action === 'overwritten'
    ).length;
    notify(t.toastRemoteInstalled(res.folderName, createdLinks));
    await fetchScan();
    setExploreRefreshToken((n) => n + 1);
    setSelectedRemoteSkill((prev) =>
      prev && prev.catalogId === res.catalogId && prev.skillPath === res.skillPath
        ? {
            ...prev,
            installedLocally: true,
          }
        : prev
    );
  };

  const handleAddRemoteRepo = async (input: AddRemoteCatalogInput) => {
    const res = await api.addRemoteCatalog(input);
    notify(t.toastRemoteRepoAdded(res.catalog.name));
    setExploreRefreshToken((n) => n + 1);
  };

  const handleRemoveCustomRepo = async (catalogId: string) => {
    try {
      await api.removeRemoteCatalog(catalogId);
      notify(t.toastRemoteRepoRemoved);
      setSelectedRemoteSkill((prev) => (prev?.catalogId === catalogId ? null : prev));
      setExploreRefreshToken((n) => n + 1);
    } catch (err) {
      notify(err instanceof Error ? err.message : t.toastOpFailed);
    }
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
        onSelectView={handleSelectView}
        onRefresh={fetchScan}
        onOpenSources={() => setSourcesOpen(true)}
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
            <div className="font-display text-[22px]">{t.appConnectErrorTitle}</div>
            <p className="mt-1 text-[13.5px]">{loadError}</p>
            <button type="button" onClick={fetchScan} className="btn-secondary btn-sm mt-3">
              {t.appRetry}
            </button>
          </div>
        )}

        {!scan && loading && !loadError && (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <div className="font-display text-[28px]">{t.appScanningTitle}</div>
              <p className="mt-1 text-[13.5px]" style={{ color: 'var(--color-muted)' }}>
                {t.appScanningSubtitle}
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
            onToggleSkill={handleToggleSkill}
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

        {activeView.type === 'explore' && (
          <ExploreView
            scan={scan}
            selectedSkillId={selectedRemoteSkill?.id ?? null}
            refreshToken={exploreRefreshToken}
            onSelectSkill={(skill) => {
              setSelectedInstallId(null);
              setSelectedRemoteSkill(skill);
            }}
            onOpenInstall={(skill) => setInstallRemoteTarget(skill)}
            onOpenAddRepo={() => setAddRepoOpen(true)}
            onRemoveCustomRepo={handleRemoveCustomRepo}
            onNotify={notify}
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
          />
        )}
      </main>

      {/* Right Slide-Over Detail Drawer (Local) */}
      <SkillDetailDrawer
        installId={selectedInstallId}
        refreshToken={refreshToken}
        onClose={() => setSelectedInstallId(null)}
        onSelectInstallation={(inst) => setSelectedInstallId(inst.id)}
        onEdit={(detail) => setEditingDetail(detail)}
        onOpenSync={(inst) => setSyncTarget(inst)}
        onToggleSkill={handleToggleSkill}
        onDeleteSkill={(detail) => setDeleteTarget(detail)}
        onNotify={notify}
      />

      {/* Right Slide-Over Detail Drawer (Remote Skill) */}
      <RemoteSkillDrawer
        skill={selectedRemoteSkill}
        refreshToken={exploreRefreshToken}
        onClose={() => setSelectedRemoteSkill(null)}
        onOpenInstall={(skill) => setInstallRemoteTarget(skill)}
        onNotify={notify}
      />

      {/* Modals */}
      {sourcesOpen && scan && (
        <SourcesModal
          sources={scan.sources}
          onClose={() => setSourcesOpen(false)}
          onToggleSource={async (id, enabled) => {
            await api.setSourceEnabled(id, enabled);
            notify(enabled ? t.toastSourceEnabled : t.toastSourceDisabled);
            await fetchScan();
          }}
          onAddCustomSource={async (input) => {
            await api.addCustomSource(input);
            notify(t.toastSourceAdded(input.name));
            await fetchScan();
          }}
          onRemoveCustomSource={async (id) => {
            await api.removeCustomSource(id);
            notify(t.toastSourceRemoved);
            await fetchScan();
          }}
        />
      )}

      {editingDetail && (
        <SkillEditorModal
          detail={editingDetail}
          onClose={() => setEditingDetail(null)}
          onSaveEdit={async (id, rawContent) => {
            await api.updateContent(id, rawContent);
            notify(t.toastSaved);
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

      {installRemoteTarget && (
        <InstallRemoteModal
          skill={installRemoteTarget}
          sources={scan?.sources ?? []}
          allInstallations={scan?.installations ?? []}
          onClose={() => setInstallRemoteTarget(null)}
          onInstall={handleInstallRemote}
        />
      )}

      {addRepoOpen && (
        <AddRemoteRepoModal
          onClose={() => setAddRepoOpen(false)}
          onAdd={handleAddRemoteRepo}
        />
      )}

      {/* Dark Floating Toast */}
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
            className="ml-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
