import type { ScanResult, SkillInstallation, UnifiedSkillGroup } from '@shared/types';
import {
  AlertTriangle,
  CheckCircle2,
  CopyCheck,
  ExternalLink,
  FolderGit2,
  Link2,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { formatDiagnosticIssue } from '../i18n/translations';
import { formatRelativeDate } from './BrandMark';

interface DiagnosticsViewProps {
  scan: ScanResult;
  onSelectInstallation: (inst: SkillInstallation) => void;
  onDedupeToHub: (canonicalInstallId: string, targetInstallIds: string[]) => Promise<void>;
  onDeleteInstallation: (inst: SkillInstallation) => Promise<void>;
}

export function DiagnosticsView({
  scan,
  onSelectInstallation,
  onDedupeToHub,
  onDeleteInstallation,
}: DiagnosticsViewProps) {
  const { lang, t, locale } = useI18n();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [selectedCanonical, setSelectedCanonical] = useState<Record<string, string>>({});

  const conflictGroups = scan.groups.filter((g) => g.status === 'conflict');
  const duplicateGroups = scan.groups.filter((g) => g.status === 'duplicate');
  const installationIssues = scan.installations.filter((i) => i.issues.length > 0);

  const getDistinctPhysicalCopies = (group: UnifiedSkillGroup): SkillInstallation[] => {
    const seen = new Set<string>();
    const result: SkillInstallation[] = [];
    for (const inst of group.installations) {
      if (inst.disabled || inst.sourceKind === 'builtin' || !inst.resolvedPath) continue;
      if (inst.isSymlink) continue;
      if (!seen.has(inst.resolvedPath)) {
        seen.add(inst.resolvedPath);
        result.push(inst);
      }
    }
    return result;
  };

  const handleUnify = async (group: UnifiedSkillGroup) => {
    const copies = getDistinctPhysicalCopies(group);
    if (copies.length < 2) return;
    const chosenId =
      selectedCanonical[group.key] ||
      copies.find((c) => c.sourceKind === 'hub')?.id ||
      copies[0].id;
    const targetIds = copies.filter((c) => c.id !== chosenId).map((c) => c.id);
    setBusyKey(group.key);
    try {
      await onDedupeToHub(chosenId, targetIds);
    } finally {
      setBusyKey(null);
    }
  };

  const totalItems = conflictGroups.length + duplicateGroups.length + installationIssues.length;

  return (
    <div className="mx-auto max-w-[1100px] space-y-8 pb-12">
      <header className="space-y-1">
        <div
          className="text-[12px] font-medium uppercase tracking-[1.4px]"
          style={{ color: 'var(--color-muted)' }}
        >
          {t.diagEyebrow}
        </div>
        <h1 className="font-display text-[36px] leading-[1.12]">{t.diagTitle}</h1>
        <p className="max-w-2xl text-[14.5px]" style={{ color: 'var(--color-muted)' }}>
          {t.diagSubtitlePrefix}
          <code className="font-mono-code text-[12.5px]">~/.skill-manager/trash</code>
          {t.diagSubtitleSuffix}
        </p>
      </header>

      {totalItems === 0 && (
        <div
          className="flex flex-col items-center rounded-xl p-12 text-center"
          style={{ backgroundColor: 'var(--color-surface-card)' }}
        >
          <CheckCircle2 size={36} style={{ color: 'var(--color-success)' }} />
          <h2 className="font-display mt-3 text-[26px]">{t.diagAllHealthyTitle}</h2>
          <p className="mt-1 text-[14px]" style={{ color: 'var(--color-muted)' }}>
            {t.diagAllHealthyDesc}
          </p>
        </div>
      )}

      {/* 1. Diverged Conflicts */}
      {conflictGroups.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle size={17} style={{ color: 'var(--color-error)' }} />
            <h2 className="font-display text-[24px]">
              {t.diagConflictsHeading(conflictGroups.length)}
            </h2>
          </div>
          <p className="text-[13.5px]" style={{ color: 'var(--color-muted)' }}>
            {t.diagConflictsDescPrefix}
            <code className="font-mono-code">~/.agents/skills</code>
            {t.diagConflictsDescSuffix}
          </p>

          <div className="space-y-4">
            {conflictGroups.map((group) => {
              const copies = getDistinctPhysicalCopies(group);
              const chosenId =
                selectedCanonical[group.key] ||
                copies.find((c) => c.sourceKind === 'hub')?.id ||
                copies[0]?.id;

              return (
                <div
                  key={group.key}
                  className="rounded-xl border p-5"
                  style={{
                    backgroundColor: 'var(--color-canvas)',
                    borderColor: 'rgba(198, 69, 69, 0.3)',
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-mono-code text-[15px] font-medium" style={{ color: 'var(--color-ink)' }}>
                        {group.displayName}
                      </div>
                      <div className="mt-0.5 text-[12.5px]" style={{ color: 'var(--color-error)' }}>
                        {t.diagConflictMeta(copies.length, group.uniqueContentHashes.length)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === group.key || copies.length < 2}
                      onClick={() => handleUnify(group)}
                      className="btn-primary btn-sm"
                    >
                      <FolderGit2 size={13.5} />
                      {busyKey === group.key ? t.diagUnifying : t.diagUnifySelected}
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {copies.map((copy) => {
                      const isChosen = copy.id === chosenId;
                      return (
                        <div
                          key={copy.id}
                          onClick={() =>
                            setSelectedCanonical((prev) => ({ ...prev, [group.key]: copy.id }))
                          }
                          className="cursor-pointer rounded-lg border p-3.5 transition-colors"
                          style={{
                            backgroundColor: isChosen
                              ? 'var(--color-surface-card)'
                              : 'var(--color-surface-soft)',
                            borderColor: isChosen
                              ? 'var(--color-primary)'
                              : 'var(--color-hairline)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <input
                                type="radio"
                                name={`canonical-${group.key}`}
                                checked={isChosen}
                                onChange={() =>
                                  setSelectedCanonical((prev) => ({
                                    ...prev,
                                    [group.key]: copy.id,
                                  }))
                                }
                                style={{ accentColor: 'var(--color-primary)' }}
                              />
                              <span className="text-[13.5px] font-medium" style={{ color: 'var(--color-ink)' }}>
                                {copy.sourceName}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectInstallation(copy);
                              }}
                              className="inline-flex items-center gap-1 text-[12px] cursor-pointer"
                              style={{ color: 'var(--color-primary)' }}
                            >
                              {t.diagPreview} <ExternalLink size={11} />
                            </button>
                          </div>
                          <div
                            className="font-mono-code mt-2 truncate text-[11.5px]"
                            style={{ color: 'var(--color-muted)' }}
                          >
                            {copy.entryPath}
                          </div>
                          <div
                            className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]"
                            style={{ color: 'var(--color-muted-soft)' }}
                          >
                            <span className="font-mono-code whitespace-nowrap">hash: {copy.contentHash}</span>
                            <span className="whitespace-nowrap">{t.filesCount(copy.fileCount)}</span>
                            <span className="whitespace-nowrap">
                              {t.diagUpdatedShort(formatRelativeDate(copy.updatedAt, locale))}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Identical Duplicates */}
      {duplicateGroups.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <CopyCheck size={17} style={{ color: 'var(--color-warning)' }} />
            <h2 className="font-display text-[24px]">
              {t.diagDuplicatesHeading(duplicateGroups.length)}
            </h2>
          </div>
          <p className="text-[13.5px]" style={{ color: 'var(--color-muted)' }}>
            {t.diagDuplicatesDescPrefix}
            <code className="font-mono-code">~/.agents/skills</code>
            {t.diagDuplicatesDescSuffix}
          </p>

          <div className="space-y-3">
            {duplicateGroups.map((group) => {
              const copies = getDistinctPhysicalCopies(group);
              return (
                <div
                  key={group.key}
                  className="flex flex-col gap-4 rounded-xl border p-5 sm:flex-row sm:items-center sm:justify-between"
                  style={{
                    backgroundColor: 'var(--color-surface-card)',
                    borderColor: 'var(--color-hairline)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-code text-[15px] font-medium" style={{ color: 'var(--color-ink)' }}>
                        {group.displayName}
                      </span>
                      <span className="font-mono-code text-[11.5px]" style={{ color: 'var(--color-muted)' }}>
                        hash: {group.uniqueContentHashes[0]}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {copies.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onSelectInstallation(c)}
                          className="rounded-full border px-2.5 py-0.5 text-[12px] cursor-pointer"
                          style={{
                            backgroundColor: 'var(--color-canvas)',
                            borderColor: 'var(--color-hairline)',
                            color: 'var(--color-ink)',
                          }}
                        >
                          {c.sourceName}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busyKey === group.key}
                    onClick={() => handleUnify(group)}
                    className="btn-primary btn-sm shrink-0"
                  >
                    <Link2 size={13.5} />
                    {busyKey === group.key ? t.diagUnifying : t.diagDedupeBtn}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. Malformed / Broken / Frontmatter issues */}
      {installationIssues.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-[24px]">
            {t.diagIssuesHeading(installationIssues.length)}
          </h2>

          <div
            className="divide-y overflow-hidden rounded-xl border"
            style={{
              backgroundColor: 'var(--color-canvas)',
              borderColor: 'var(--color-hairline)',
            }}
          >
            {installationIssues.map((inst) => (
              <div
                key={inst.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                style={{ borderColor: 'var(--color-hairline-soft)' }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="font-mono-code text-[14px] font-medium"
                      style={{ color: 'var(--color-ink)' }}
                    >
                      {inst.folderName}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11.5px]"
                      style={{
                        backgroundColor: 'var(--color-surface-card)',
                        color: 'var(--color-muted)',
                      }}
                    >
                      {inst.sourceName}
                    </span>
                  </div>
                  <div className="mt-1.5 space-y-1">
                    {inst.issues.map((iss, idx) => (
                      <div
                        key={idx}
                        className="text-[13px]"
                        style={{
                          color:
                            iss.severity === 'error'
                              ? 'var(--color-error)'
                              : '#8f640d',
                        }}
                      >
                        • {formatDiagnosticIssue(iss, inst, lang)}
                      </div>
                    ))}
                  </div>
                  <div
                    className="font-mono-code mt-1 truncate text-[11.5px]"
                    style={{ color: 'var(--color-muted-soft)' }}
                  >
                    {inst.entryPath}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectInstallation(inst)}
                    className="btn-secondary btn-sm"
                  >
                    {t.diagViewDetail}
                  </button>
                  {!inst.readonly && (inst.brokenSymlink || !inst.hasSkillMd) && (
                    <button
                      type="button"
                      onClick={() => onDeleteInstallation(inst)}
                      className="btn-danger btn-sm"
                    >
                      <Trash2 size={12.5} />
                      {t.diagSafeClean}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
