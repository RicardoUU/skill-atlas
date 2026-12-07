import type {
  AgentSource,
  CreateSkillRequest,
  CustomSourceInput,
  DedupeSkillRequest,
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

  createSkill(payload: CreateSkillRequest): Promise<{ entryPath: string; linkedCount: number }> {
    return request('/api/skills', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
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
};
