export type SourceKind = 'hub' | 'agent' | 'plugin' | 'builtin';

export interface AgentSource {
  id: string;
  name: string;
  agentGroup: string;
  path: string;
  displayPath: string;
  kind: SourceKind;
  readonly: boolean;
  enabled: boolean;
  exists: boolean;
  isCustom?: boolean;
  defaultEnabled?: boolean;
  scanPattern?: 'direct' | 'plugins-nested';
}

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export type DiagnosticCode =
  | 'broken_symlink'
  | 'missing_skill_md'
  | 'invalid_frontmatter'
  | 'missing_frontmatter'
  | 'missing_description'
  | 'name_mismatch'
  | 'duplicate_identical'
  | 'conflict_diverged';

export interface DiagnosticIssue {
  code: DiagnosticCode;
  severity: DiagnosticSeverity;
  message: string;
  skillKey: string;
  installId?: string;
  sourceId?: string;
}

export interface SkillFrontmatter {
  name?: string;
  description?: string;
  [key: string]: unknown;
}

export interface SkillInstallation {
  id: string;
  sourceId: string;
  agentGroup: string;
  sourceName: string;
  sourceKind: SourceKind;
  readonly: boolean;
  disabled: boolean;
  pluginName?: string;
  folderName: string;
  entryPath: string;
  resolvedPath: string | null;
  isSymlink: boolean;
  symlinkTarget: string | null;
  brokenSymlink: boolean;
  hasSkillMd: boolean;
  frontmatter: SkillFrontmatter;
  contentHash: string | null;
  fileCount: number;
  totalSizeBytes: number;
  updatedAt: string | null;
  issues: DiagnosticIssue[];
}

export type GroupStatus = 'healthy' | 'duplicate' | 'conflict' | 'warning' | 'error';

export interface UnifiedSkillGroup {
  key: string;
  displayName: string;
  description: string;
  installations: SkillInstallation[];
  uniqueRealPaths: string[];
  uniqueContentHashes: string[];
  status: GroupStatus;
  hasHubCopy: boolean;
}

export interface ScanStats {
  uniqueSkillCount: number;
  totalInstallations: number;
  activeInstallations: number;
  disabledInstallations: number;
  symlinkCount: number;
  duplicateGroupCount: number;
  conflictGroupCount: number;
  issueCount: number;
}

export interface ScanResult {
  scannedAt: string;
  sources: AgentSource[];
  installations: SkillInstallation[];
  groups: UnifiedSkillGroup[];
  diagnostics: DiagnosticIssue[];
  stats: ScanStats;
}

export interface SkillFileNode {
  name: string;
  relPath: string;
  type: 'file' | 'directory';
  size?: number;
  children?: SkillFileNode[];
}

export interface ReverseSymlinkRef {
  installId: string;
  sourceId: string;
  sourceName: string;
  agentGroup: string;
  entryPath: string;
}

export interface SkillDetailResponse {
  installation: SkillInstallation;
  rawContent: string | null;
  markdownBody: string | null;
  files: SkillFileNode[];
  relatedInstallations: SkillInstallation[];
  reverseSymlinkRefs: ReverseSymlinkRef[];
  sharedConsumersCount: number;
}

export interface CustomSourceInput {
  name: string;
  agentGroup?: string;
  path: string;
  kind?: SourceKind;
  readonly?: boolean;
}

export interface SyncSkillRequest {
  installId: string;
  targetSourceIds: string[];
  mode: 'symlink' | 'copy';
  overwrite?: boolean;
}

export interface DedupeSkillRequest {
  canonicalInstallId: string;
  targetInstallIds: string[];
}

export interface CreateSkillRequest {
  sourceId: string;
  folderName: string;
  name: string;
  description: string;
  body: string;
  alsoLinkSourceIds?: string[];
}

export interface UpdateSkillContentRequest {
  installId: string;
  rawContent: string;
}

export interface ToggleSkillRequest {
  installId: string;
  enable: boolean;
}

export interface DeleteSkillRequest {
  installId: string;
}
