import pc from 'picocolors';
import { buildAdHocCatalog } from '../../server/config/remoteCatalogs.js';
import {
  addCustomRemoteCatalog,
  getAllRemoteCatalogs,
  removeCustomRemoteCatalog,
} from '../../server/config/store.js';
import {
  fetchCatalogSkills,
  hasGitHubAuthToken,
  listRemoteSkills,
} from '../../server/services/remoteHub.js';
import { installRemoteSkill } from '../../server/services/remoteInstaller.js';
import type {
  ExploreSkillsResponse,
  RemoteCatalog,
  RemoteCatalogResult,
  RemoteSkillSummary,
  VendorId,
} from '../../shared/types.js';
import { fail, printJson, renderTable, truncateDisplay } from '../format.js';

const VENDOR_IDS: VendorId[] = ['github', 'anthropic', 'openai', 'google', 'custom'];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function matchesQuery(skill: RemoteSkillSummary, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    skill.name.toLowerCase().includes(q) ||
    skill.folderName.toLowerCase().includes(q) ||
    skill.description.toLowerCase().includes(q) ||
    skill.skillPath.toLowerCase().includes(q) ||
    skill.catalogId.toLowerCase().includes(q) ||
    skill.vendorName.toLowerCase().includes(q) ||
    (skill.category ? skill.category.toLowerCase().includes(q) : false)
  );
}

function looksLikeGitHubRepo(input: string): boolean {
  const trimmed = input.trim();
  return (
    trimmed.includes('/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.toLowerCase().startsWith('github.com')
  );
}

export async function runExploreCommand(options: {
  catalog?: string;
  query?: string;
  refresh?: boolean;
  json?: boolean;
}): Promise<void> {
  const refresh = Boolean(options.refresh);
  let response: ExploreSkillsResponse;

  if (options.catalog && options.catalog.trim().toLowerCase() !== 'all') {
    const raw = options.catalog.trim();
    const needle = raw.toLowerCase();
    const allCatalogs = await getAllRemoteCatalogs();

    const exactId = allCatalogs.find((c) => c.id.toLowerCase() === needle);
    if (exactId) {
      response = await listRemoteSkills({ catalogId: exactId.id, refresh });
    } else if (VENDOR_IDS.includes(needle as VendorId)) {
      response = await listRemoteSkills({ vendor: needle as VendorId, refresh });
    } else {
      const byRepo = allCatalogs.find(
        (c) => `${c.owner}/${c.repo}`.toLowerCase() === needle
      );
      if (byRepo) {
        response = await listRemoteSkills({ catalogId: byRepo.id, refresh });
      } else if (looksLikeGitHubRepo(raw)) {
        const adHoc = buildAdHocCatalog(raw);
        const [result, hasToken] = await Promise.all([
          fetchCatalogSkills(adHoc, { refresh }),
          hasGitHubAuthToken(),
        ]);
        response = {
          results: [result],
          totalSkills: result.skills.length,
          hasGitHubToken: hasToken,
        };
      } else {
        const byVendorName = allCatalogs.filter((c) =>
          c.vendorName.toLowerCase().includes(needle)
        );
        if (byVendorName.length > 0) {
          const [results, hasToken] = await Promise.all([
            Promise.all(byVendorName.map((c) => fetchCatalogSkills(c, { refresh }))),
            hasGitHubAuthToken(),
          ]);
          response = {
            results,
            totalSkills: results.reduce((sum, r) => sum + r.skills.length, 0),
            hasGitHubToken: hasToken,
          };
        } else {
          const validIds = allCatalogs.map((c) => c.id).join(', ');
          fail(
            `Unknown catalog or vendor "${options.catalog}". Available IDs: ${validIds} (or vendors: ${VENDOR_IDS.join(', ')}, or owner/repo).`
          );
        }
      }
    }
  } else {
    response = await listRemoteSkills({ refresh });
  }

  const query = options.query?.trim();
  const filteredResults: RemoteCatalogResult[] = query
    ? response.results.map((r) => ({
        ...r,
        skills: r.skills.filter((s) => matchesQuery(s, query)),
      }))
    : response.results;

  const filteredTotal = filteredResults.reduce((sum, r) => sum + r.skills.length, 0);

  if (options.json) {
    printJson({
      ...response,
      results: filteredResults,
      totalSkills: filteredTotal,
    });
    return;
  }

  const errors = filteredResults.filter((r) => r.error);
  for (const errResult of errors) {
    console.log(`${pc.yellow('!')} ${pc.bold(errResult.catalog.name)}: ${errResult.error}`);
  }

  const skills = filteredResults.flatMap((r) => r.skills);
  if (skills.length === 0) {
    console.log(pc.dim('No matching remote skills found.'));
    return;
  }

  const rows = skills.map((skill) => {
    const catalogCell = skill.category
      ? `${skill.catalogId} ${pc.dim(`(${truncateDisplay(skill.category, 16)})`)}`
      : skill.catalogId;
    const localCell = skill.installedLocally
      ? pc.green(`✓ ${truncateDisplay(skill.installedAgents.join(', '), 20)}`)
      : pc.dim('—');
    return [
      pc.bold(truncateDisplay(skill.folderName, 28)),
      catalogCell,
      String(skill.fileCount),
      localCell,
      truncateDisplay(skill.description || '', 48),
    ];
  });

  console.log(renderTable(['SKILL', 'CATALOG', 'FILES', 'INSTALLED', 'DESCRIPTION'], rows));
  console.log(
    pc.dim(
      `\nShowing ${skills.length} skill(s) across ${filteredResults.length} catalog(s). ` +
        `Install with: skill-atlas install <catalog-id> <skill-name>`
    )
  );
}

export async function runExploreReposList(options: { json?: boolean }): Promise<void> {
  const catalogs = await getAllRemoteCatalogs();
  if (options.json) {
    printJson(catalogs);
    return;
  }

  const rows = catalogs.map((c) => [
    c.isCustom ? pc.cyan('custom') : pc.dim('preset'),
    pc.bold(c.id),
    c.vendorName,
    `${c.owner}/${c.repo}@${c.branch}`,
    c.pathPrefix ?? pc.dim('(root)'),
  ]);

  console.log(renderTable(['TYPE', 'ID', 'VENDOR', 'REPOSITORY', 'PATH'], rows));
  console.log(
    pc.dim('\nAdd custom repo: skill-atlas explore repos add <url-or-owner/repo> [--name <label>]')
  );
}

export async function runExploreReposAdd(
  repo: string,
  options: { name?: string; branch?: string; path?: string; json?: boolean }
): Promise<void> {
  const created = await addCustomRemoteCatalog({
    repo,
    name: options.name,
    branch: options.branch,
    pathPrefix: options.path,
  });

  if (options.json) {
    printJson(created);
    return;
  }

  const location = `${created.owner}/${created.repo}${created.pathPrefix ? `/${created.pathPrefix}` : ''} (${created.branch})`;
  console.log(`${pc.green('✓')} Added remote repo "${created.id}" → ${location}`);
}

export async function runExploreReposRemove(
  catalogId: string,
  options: { json?: boolean }
): Promise<void> {
  const catalogs = await removeCustomRemoteCatalog(catalogId);

  if (options.json) {
    printJson({ removedId: catalogId, catalogs });
    return;
  }

  console.log(`${pc.green('✓')} Removed custom remote repo "${catalogId}".`);
}

interface ResolvedInstallTarget {
  catalog: RemoteCatalog;
  isAdHoc: boolean;
  skill: RemoteSkillSummary;
}

async function resolveInstallTarget(
  catalogOrRepo: string,
  skillName: string
): Promise<ResolvedInstallTarget> {
  const sourceArg = catalogOrRepo.trim();
  const needle = sourceArg.toLowerCase();
  const allCatalogs = await getAllRemoteCatalogs();

  let candidateCatalogs: Array<{ catalog: RemoteCatalog; isAdHoc: boolean }> = [];

  const exactId = allCatalogs.find((c) => c.id.toLowerCase() === needle);
  if (exactId) {
    candidateCatalogs = [{ catalog: exactId, isAdHoc: false }];
  } else {
    const exactRepo = allCatalogs.find(
      (c) => `${c.owner}/${c.repo}`.toLowerCase() === needle
    );
    if (exactRepo) {
      candidateCatalogs = [{ catalog: exactRepo, isAdHoc: false }];
    } else if (looksLikeGitHubRepo(sourceArg)) {
      candidateCatalogs = [{ catalog: buildAdHocCatalog(sourceArg), isAdHoc: true }];
    } else if (VENDOR_IDS.includes(needle as VendorId)) {
      const byVendor = allCatalogs.filter((c) => c.vendor === needle);
      candidateCatalogs = byVendor.map((catalog) => ({ catalog, isAdHoc: false }));
    }
  }

  if (candidateCatalogs.length === 0) {
    const validIds = allCatalogs.map((c) => c.id).join(', ');
    fail(
      `Unknown catalog or repository "${catalogOrRepo}". ` +
        `Use a catalog ID (${validIds}) or a GitHub repo (owner/repo or https://github.com/owner/repo).`
    );
  }

  const fetched = await Promise.all(
    candidateCatalogs.map(async (entry) => ({
      ...entry,
      result: await fetchCatalogSkills(entry.catalog),
    }))
  );

  const errors = fetched.filter((f) => f.result.error).map((f) => f.result.error!);
  const allCandidates: Array<{
    catalog: RemoteCatalog;
    isAdHoc: boolean;
    skill: RemoteSkillSummary;
  }> = [];

  for (const entry of fetched) {
    for (const skill of entry.result.skills) {
      allCandidates.push({
        catalog: entry.result.catalog,
        isAdHoc: entry.isAdHoc,
        skill,
      });
    }
  }

  if (allCandidates.length === 0) {
    if (errors.length > 0) {
      fail(errors.join('; '));
    }
    fail(`No skills found in "${catalogOrRepo}".`);
  }

  const skillNeedle = skillName.trim().toLowerCase().replace(/^\/+|\/+$/g, '');

  // Priority 1: exact skillPath match
  let matches = allCandidates.filter((c) => c.skill.skillPath.toLowerCase() === skillNeedle);

  // Priority 2: exact folderName match
  if (matches.length === 0) {
    matches = allCandidates.filter((c) => c.skill.folderName.toLowerCase() === skillNeedle);
  }

  // Priority 3: exact frontmatter name match
  if (matches.length === 0) {
    matches = allCandidates.filter((c) => c.skill.name.toLowerCase() === skillNeedle);
  }

  if (matches.length === 1) {
    return matches[0];
  }

  if (matches.length > 1) {
    const choices = matches
      .slice(0, 10)
      .map((m) => `  • ${m.catalog.id}  ${m.skill.skillPath}`)
      .join('\n');
    fail(
      `Multiple skills matched "${skillName}" in "${catalogOrRepo}". Specify the exact skill path:\n${choices}`
    );
  }

  const suggestions = allCandidates
    .filter(
      (c) =>
        c.skill.folderName.toLowerCase().includes(skillNeedle) ||
        c.skill.name.toLowerCase().includes(skillNeedle)
    )
    .slice(0, 5)
    .map((c) => c.skill.folderName);

  const hint =
    suggestions.length > 0 ? ` Did you mean: ${suggestions.join(', ')}?` : '';
  fail(`Skill "${skillName}" not found in "${catalogOrRepo}".${hint}`);
}

export async function runInstallCommand(
  catalogOrRepo: string,
  skillName: string,
  options: {
    dest?: string;
    to?: string;
    overwrite?: boolean;
    json?: boolean;
  }
): Promise<void> {
  const target = await resolveInstallTarget(catalogOrRepo, skillName);

  const linkSourceIds = options.to
    ? options.to
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  const result = await installRemoteSkill(
    {
      catalogId: target.catalog.id,
      skillPath: target.skill.skillPath,
      destSourceId: options.dest,
      linkSourceIds,
      overwrite: Boolean(options.overwrite),
    },
    target.isAdHoc ? { catalog: target.catalog } : {}
  );

  if (options.json) {
    printJson(result);
    return;
  }

  console.log(
    `${pc.green('✓')} Installed "${result.folderName}" ` +
      `(${result.fileCount} file(s), ${formatBytes(result.totalSizeBytes)}) → ${result.destPath}`
  );
  if (result.overwritten && result.trashPath) {
    console.log(pc.dim(`  Previous copy backed up to: ${result.trashPath}`));
  }
  for (const link of result.links) {
    if (link.action === 'skipped') {
      console.log(`  ${pc.yellow('↷')} ${link.sourceName}: skipped (${link.reason})`);
    } else {
      console.log(`  ${pc.green('✓')} ${link.sourceName}: symlink ${link.action}`);
    }
  }
}
