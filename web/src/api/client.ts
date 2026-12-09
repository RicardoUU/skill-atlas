import type {
  AddRemoteCatalogInput,
  AgentSource,
  CustomSourceInput,
  DedupeSkillRequest,
  ExploreSkillsResponse,
  InstallRemoteSkillRequest,
  InstallRemoteSkillResult,
  RemoteCatalog,
  RemoteSkillDetail,
  RemoteSkillFileContent,
  ScanResult,
  SkillDetailResponse,
  SyncSkillRequest,
} from '@shared/types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  scan(): Promise<ScanResult> {
    return request<ScanResult>('/api/scan');
  },

  getDetail(installId: string): Promise<SkillDetailResponse> {
    return request<SkillDetailResponse>(`/api/skills/detail?id=${encodeURIComponent(installId)}`);
  },

  readFile(
    installId: string,
    relPath: string
  ): Promise<{ relPath: string; content: string; truncated: boolean }> {
    return request(
      `/api/skills/file?id=${encodeURIComponent(installId)}&relPath=${encodeURIComponent(relPath)}`
    );
  },

  updateContent(installId: string, rawContent: string): Promise<{ savedPath: string }> {
    return request('/api/skills/content', {
      method: 'PUT',
      body: JSON.stringify({ installId, rawContent }),
    });
  },

  deleteSkill(
    installId: string
  ): Promise<{ mode: 'unlinked' | 'trashed'; trashPath?: string; brokenRefsWarned: number }> {
    return request('/api/skills', {
      method: 'DELETE',
      body: JSON.stringify({ installId }),
    });
  },

  toggleSkill(
    installId: string,
    enable: boolean
  ): Promise<{ status: 'enabled' | 'disabled'; folderName: string }> {
    return request('/api/actions/toggle', {
      method: 'POST',
      body: JSON.stringify({ installId, enable }),
    });
  },

  syncSkill(payload: SyncSkillRequest): Promise<{
    applied: Array<{
      sourceId: string;
      sourceName: string;
      action: 'created' | 'overwritten' | 'skipped';
      reason?: string;
    }>;
  }> {
    return request('/api/actions/sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  dedupeSkill(payload: DedupeSkillRequest): Promise<{
    hubPath: string;
    replacedCount: number;
    trashedBackups: string[];
  }> {
    return request('/api/actions/dedupe', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  revealInFinder(installId: string): Promise<{ revealedPath: string }> {
    return request('/api/actions/reveal', {
      method: 'POST',
      body: JSON.stringify({ installId }),
    });
  },

  setSourceEnabled(sourceId: string, enabled: boolean): Promise<{ sources: AgentSource[] }> {
    return request(`/api/sources/${encodeURIComponent(sourceId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    });
  },

  addCustomSource(input: CustomSourceInput): Promise<{ source: AgentSource }> {
    return request('/api/sources', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  removeCustomSource(sourceId: string): Promise<{ sources: AgentSource[] }> {
    return request(`/api/sources/${encodeURIComponent(sourceId)}`, {
      method: 'DELETE',
    });
  },

  // Official Skill Hub (Remote Explore & Install)
  getExploreCatalogs(): Promise<{ catalogs: RemoteCatalog[] }> {
    return request('/api/explore/catalogs');
  },

  addRemoteCatalog(
    input: AddRemoteCatalogInput
  ): Promise<{ catalog: RemoteCatalog; catalogs: RemoteCatalog[] }> {
    return request('/api/explore/catalogs', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  removeRemoteCatalog(catalogId: string): Promise<{ catalogs: RemoteCatalog[] }> {
    return request(`/api/explore/catalogs/${encodeURIComponent(catalogId)}`, {
      method: 'DELETE',
    });
  },

  exploreSkills(opts?: { catalogId?: string; refresh?: boolean }): Promise<ExploreSkillsResponse> {
    const params = new URLSearchParams();
    if (opts?.catalogId) params.set('catalogId', opts.catalogId);
    if (opts?.refresh) params.set('refresh', '1');
    const qs = params.toString();
    return request<ExploreSkillsResponse>(`/api/explore/skills${qs ? `?${qs}` : ''}`);
  },

  getRemoteSkillDetail(catalogId: string, skillPath: string): Promise<RemoteSkillDetail> {
    const params = new URLSearchParams({ catalogId, skillPath });
    return request<RemoteSkillDetail>(`/api/explore/detail?${params.toString()}`);
  },

  readRemoteSkillFile(
    catalogId: string,
    skillPath: string,
    relPath: string
  ): Promise<RemoteSkillFileContent> {
    const params = new URLSearchParams({ catalogId, skillPath, relPath });
    return request<RemoteSkillFileContent>(`/api/explore/file?${params.toString()}`);
  },

  installRemoteSkill(payload: InstallRemoteSkillRequest): Promise<InstallRemoteSkillResult> {
    return request<InstallRemoteSkillResult>('/api/explore/install', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
