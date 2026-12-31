import type {
  DiagnosticIssue,
  GroupStatus,
  ReverseSymlinkRef,
  ScanStats,
  SkillInstallation,
  SkillUsageInfo,
  UnifiedSkillGroup,
} from '../../shared/types.js';
import {
  createEmptyUsageInfo,
  matchesUnusedGroup,
  pickLatestIso,
} from '../../shared/usage.js';
import { type LocalUsageIndex, resolveSkillUsage } from './usageTracker.js';

export function getCanonicalKey(inst: SkillInstallation): string {
  const fmName =
    typeof inst.frontmatter.name === 'string' ? inst.frontmatter.name.trim() : '';
  return fmName || inst.folderName;
}

export function buildReverseSymlinkIndex(
  installations: SkillInstallation[]
): Map<string, ReverseSymlinkRef[]> {
  const map = new Map<string, ReverseSymlinkRef[]>();
  for (const inst of installations) {
    if (!inst.isSymlink || !inst.resolvedPath || inst.disabled) continue;
    const list = map.get(inst.resolvedPath) ?? [];
    list.push({
      installId: inst.id,
      sourceId: inst.sourceId,
      sourceName: inst.sourceName,
      agentGroup: inst.agentGroup,
      entryPath: inst.entryPath,
    });
    map.set(inst.resolvedPath, list);
  }
  return map;
}

export function buildDiagnosticsAndGroups(
  installations: SkillInstallation[],
  usageIndex?: LocalUsageIndex,
  nowMs = Date.now()
): {
  groups: UnifiedSkillGroup[];
  diagnostics: DiagnosticIssue[];
  stats: ScanStats;
} {
  const grouped = new Map<string, SkillInstallation[]>();

  for (const inst of installations) {
    const key = getCanonicalKey(inst);
    const list = grouped.get(key) ?? [];
    list.push(inst);
    grouped.set(key, list);
  }

  const groups: UnifiedSkillGroup[] = [];
  const allDiagnostics: DiagnosticIssue[] = [];

  for (const [key, list] of grouped.entries()) {
    // Sort installations nicely: hub first, then active user agents, then readonly, then disabled
    list.sort((a, b) => {
      if (a.disabled !== b.disabled) return a.disabled ? 1 : -1;
      if (a.sourceKind === 'hub' && b.sourceKind !== 'hub') return -1;
      if (b.sourceKind === 'hub' && a.sourceKind !== 'hub') return 1;
      if (a.readonly !== b.readonly) return a.readonly ? 1 : -1;
      return a.agentGroup.localeCompare(b.agentGroup);
    });

    // Collect per-installation issues
    for (const inst of list) {
      allDiagnostics.push(...inst.issues);
    }

    const activeValid = list.filter((i) => !i.disabled && i.resolvedPath && i.hasSkillMd);
    const uniqueRealPaths = Array.from(
      new Set(activeValid.map((i) => i.resolvedPath as string))
    );
    const uniqueContentHashes = Array.from(
      new Set(activeValid.map((i) => i.contentHash).filter((h): h is string => Boolean(h)))
    );

    // Check cross-agent duplicate / conflict among distinct physical directories
    // Exclude readonly builtin/system copies from being flagged against each other only if same tool,
    // actually flagging divergent copies between user agents & hub is super valuable!
    const activeWritableOrNonBuiltin = activeValid.filter((i) => i.sourceKind !== 'builtin');
    const distinctPhysicalPaths = Array.from(
      new Set(activeWritableOrNonBuiltin.map((i) => i.resolvedPath as string))
    );
    const distinctHashes = Array.from(
      new Set(
        activeWritableOrNonBuiltin
          .map((i) => i.contentHash)
          .filter((h): h is string => Boolean(h))
      )
    );

    const groupIssues: DiagnosticIssue[] = [];
    if (distinctPhysicalPaths.length > 1) {
      if (distinctHashes.length > 1) {
        groupIssues.push({
          code: 'conflict_diverged',
          severity: 'error',
          message: `存在 ${distinctPhysicalPaths.length} 份独立实体副本且内容不一致（存在版本漂移）`,
          skillKey: key,
        });
      } else {
        groupIssues.push({
          code: 'duplicate_identical',
          severity: 'warning',
          message: `存在 ${distinctPhysicalPaths.length} 份内容完全相同的独立副本，可统一归档到 ~/.agents/skills 并转为软链接`,
          skillKey: key,
        });
      }
    }

    allDiagnostics.push(...groupIssues);

    const hasError =
      groupIssues.some((i) => i.severity === 'error') ||
      list.some((inst) => inst.issues.some((i) => i.severity === 'error'));
    const hasConflict = groupIssues.some((i) => i.code === 'conflict_diverged');
    const hasDuplicate = groupIssues.some((i) => i.code === 'duplicate_identical');
    const hasWarning =
      groupIssues.some((i) => i.severity === 'warning') ||
      list.some((inst) => inst.issues.some((i) => i.severity === 'warning'));

    let status: GroupStatus = 'healthy';
    if (hasConflict) status = 'conflict';
    else if (hasError) status = 'error';
    else if (hasDuplicate) status = 'duplicate';
    else if (hasWarning) status = 'warning';

    const preferred =
      list.find((i) => i.sourceKind === 'hub' && !i.disabled && i.hasSkillMd) ??
      list.find((i) => !i.disabled && i.hasSkillMd) ??
      list[0];

    const description =
      typeof preferred?.frontmatter.description === 'string'
        ? preferred.frontmatter.description.trim()
        : '';

    const hasHubCopy = list.some((i) => i.sourceKind === 'hub' && !i.disabled && !i.brokenSymlink);

    const nonBuiltinList = list.filter((i) => i.sourceKind !== 'builtin');
    const timeSourceList = nonBuiltinList.length > 0 ? nonBuiltinList : list;

    let earliestInstalledAt: string | null = null;
    let earliestInstalledMs = Number.POSITIVE_INFINITY;
    let latestUpdatedAt: string | null = null;
    for (const inst of timeSourceList) {
      if (inst.installedAt) {
        const ms = Date.parse(inst.installedAt);
        if (Number.isFinite(ms) && ms > 0 && ms < earliestInstalledMs) {
          earliestInstalledMs = ms;
          earliestInstalledAt = inst.installedAt;
        }
      }
      latestUpdatedAt = pickLatestIso(latestUpdatedAt, inst.updatedAt);
    }

    const candidateKeys = [key];
    for (const inst of list) {
      candidateKeys.push(inst.folderName);
      if (typeof inst.frontmatter.name === 'string' && inst.frontmatter.name.trim()) {
        candidateKeys.push(inst.frontmatter.name.trim());
      }
    }

    const usage: SkillUsageInfo = usageIndex
      ? resolveSkillUsage({
          candidateKeys,
          installedAt: earliestInstalledAt,
          updatedAt: latestUpdatedAt,
          index: usageIndex,
          nowMs,
        })
      : (preferred?.usage ?? createEmptyUsageInfo(earliestInstalledAt, latestUpdatedAt, nowMs));

    groups.push({
      key,
      displayName: key,
      description,
      installations: list,
      uniqueRealPaths,
      uniqueContentHashes,
      status,
      hasHubCopy,
      usage,
    });
  }

  // Sort groups: conflicts & errors first, then duplicates, then alphabetical
  const statusWeight: Record<GroupStatus, number> = {
    conflict: 0,
    error: 1,
    duplicate: 2,
    warning: 3,
    healthy: 4,
  };
  groups.sort((a, b) => {
    if (statusWeight[a.status] !== statusWeight[b.status]) {
      return statusWeight[a.status] - statusWeight[b.status];
    }
    return a.displayName.localeCompare(b.displayName);
  });

  // Sort diagnostics by severity
  const sevWeight = { error: 0, warning: 1, info: 2 };
  allDiagnostics.sort((a, b) => {
    if (sevWeight[a.severity] !== sevWeight[b.severity]) {
      return sevWeight[a.severity] - sevWeight[b.severity];
    }
    return a.skillKey.localeCompare(b.skillKey);
  });

  const stats: ScanStats = {
    uniqueSkillCount: groups.length,
    totalInstallations: installations.length,
    activeInstallations: installations.filter((i) => !i.disabled).length,
    disabledInstallations: installations.filter((i) => i.disabled).length,
    symlinkCount: installations.filter((i) => i.isSymlink && !i.disabled).length,
    duplicateGroupCount: groups.filter((g) => g.status === 'duplicate').length,
    conflictGroupCount: groups.filter((g) => g.status === 'conflict').length,
    issueCount: allDiagnostics.length,
    stale30dCount: groups.filter((g) =>
      matchesUnusedGroup(g, { threshold: '30', includePlugins: false, nowMs })
    ).length,
    neverUsedCount: groups.filter((g) =>
      matchesUnusedGroup(g, { threshold: 'never', includePlugins: false, nowMs })
    ).length,
  };

  return { groups, diagnostics: allDiagnostics, stats };
}
