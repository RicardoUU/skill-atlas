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

export type UsageSource = 'log' | 'fallback_mtime' | 'none';

export interface SkillUsageInfo {
  lastUsedAt: string | null;
  usageCount: number;
  usedByAgents: string[];
  installedAt: string | null;
  effectiveLastActivityAt: string | null;
  source: UsageSource;
  idleDays: number | null;
}

export interface UsageCoverageSummary {
  scannedLogFiles: number;
  cacheHits: number;
  scannedAgents: string[];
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
  installedAt: string | null;
  updatedAt: string | null;
  usage: SkillUsageInfo;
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
  usage: SkillUsageInfo;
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
  stale30dCount: number;
  neverUsedCount: number;
}

export interface ScanResult {
  scannedAt: string;
  sources: AgentSource[];
  installations: SkillInstallation[];
  groups: UnifiedSkillGroup[];
  diagnostics: DiagnosticIssue[];
  stats: ScanStats;
  usageCoverage?: UsageCoverageSummary;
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
  groupUsage: SkillUsageInfo;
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

// ============================================================================
// Official Skill Hub (Remote Explore & Install)
// ============================================================================

export type VendorId = 'github' | 'anthropic' | 'openai' | 'google' | 'custom';

export interface RemoteCatalog {
  id: string;
  vendor: VendorId;
  vendorName: string;
  name: string;
  description: string;
  owner: string;
  repo: string;
  branch: string;
  pathPrefix?: string;
  repoUrl: string;
  archived?: boolean;
  isCustom?: boolean;
}

export interface AddRemoteCatalogInput {
  repo: string;
  name?: string;
  vendorName?: string;
  description?: string;
  branch?: string;
  pathPrefix?: string;
}

export interface RemoteSkillFileEntry {
  name: string;
  relPath: string;
  size: number;
}

export interface RemoteSkillSummary {
  id: string; // `${catalogId}::${skillPath}`
  catalogId: string;
  vendor: VendorId;
  vendorName: string;
  catalogName: string;
  owner: string;
  repo: string;
  branch: string;
  folderName: string;
  skillPath: string; // repo-relative directory path, e.g. 'skills/git-commit'
  category?: string; // e.g. '.curated' or plugin name
  name: string;
  description: string;
  fileCount: number;
  totalSizeBytes: number;
  githubUrl: string;
  installedLocally: boolean;
  installedAgents: string[];
}

export interface RemoteCatalogResult {
  catalog: RemoteCatalog;
  skills: RemoteSkillSummary[];
  fetchedAt: string | null;
  fromCache: boolean;
  error?: string;
}

export interface ExploreSkillsResponse {
  results: RemoteCatalogResult[];
  totalSkills: number;
  hasGitHubToken: boolean;
}

export interface RemoteSkillDetail {
  skill: RemoteSkillSummary;
  rawContent: string;
  markdownBody: string;
  frontmatter: SkillFrontmatter;
  files: RemoteSkillFileEntry[];
}

export interface RemoteSkillFileContent {
  relPath: string;
  content: string;
  truncated: boolean;
}

export interface InstallRemoteSkillRequest {
  catalogId: string;
  skillPath: string;
  destSourceId?: string; // default 'universal-agents'
  linkSourceIds?: string[]; // e.g. ['claude-code', 'antigravity-user']
  overwrite?: boolean;
}

export interface InstallRemoteSkillLinkResult {
  sourceId: string;
  sourceName: string;
  action: 'created' | 'overwritten' | 'skipped';
  reason?: string;
}

export interface InstallRemoteSkillResult {
  catalogId: string;
  skillPath: string;
  folderName: string;
  destSourceId: string;
  destPath: string;
  fileCount: number;
  totalSizeBytes: number;
  overwritten: boolean;
  trashPath?: string;
  links: InstallRemoteSkillLinkResult[];
}
