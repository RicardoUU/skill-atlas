import crypto from 'node:crypto';
import type { RemoteCatalog } from '../../shared/types.js';

export const PRESET_REMOTE_CATALOGS: RemoteCatalog[] = [
  {
    id: 'github-copilot',
    vendor: 'github',
    vendorName: 'GitHub Copilot',
    name: 'GitHub Awesome Copilot',
    description:
      'Official community-curated Agent Skills, instructions, and workflows for GitHub Copilot.',
    owner: 'github',
    repo: 'awesome-copilot',
    branch: 'main',
    pathPrefix: 'skills',
    repoUrl: 'https://github.com/github/awesome-copilot',
    archived: false,
    isCustom: false,
  },
  {
    id: 'anthropic',
    vendor: 'anthropic',
    vendorName: 'Anthropic',
    name: 'Anthropic Skills',
    description:
      'Official Claude Agent Skills for documents, creative workflows, and software engineering.',
    owner: 'anthropics',
    repo: 'skills',
    branch: 'main',
    pathPrefix: 'skills',
    repoUrl: 'https://github.com/anthropics/skills',
    archived: false,
    isCustom: false,
  },
  {
    id: 'openai-plugins',
    vendor: 'openai',
    vendorName: 'OpenAI',
    name: 'OpenAI Plugins',
    description:
      'Official OpenAI plugins catalog bundling first-party and partner Agent Skills.',
    owner: 'openai',
    repo: 'plugins',
    branch: 'main',
    pathPrefix: 'plugins',
    repoUrl: 'https://github.com/openai/plugins',
    archived: false,
    isCustom: false,
  },
  {
    id: 'openai-skills',
    vendor: 'openai',
    vendorName: 'OpenAI',
    name: 'OpenAI Codex Skills',
    description:
      'Official OpenAI Codex Skills catalog (.curated, .experimental, and .system collections).',
    owner: 'openai',
    repo: 'skills',
    branch: 'main',
    pathPrefix: 'skills',
    repoUrl: 'https://github.com/openai/skills',
    archived: false,
    isCustom: false,
  },
  {
    id: 'google-stitch',
    vendor: 'google',
    vendorName: 'Google Labs',
    name: 'Google Labs Stitch Skills',
    description:
      'Official Google Labs Stitch skills for UI design-to-code, DESIGN.md, and SITE.md workflows.',
    owner: 'google-labs-code',
    repo: 'stitch-skills',
    branch: 'main',
    pathPrefix: 'plugins',
    repoUrl: 'https://github.com/google-labs-code/stitch-skills',
    archived: false,
    isCustom: false,
  },
];

export interface ParsedGitHubRepo {
  owner: string;
  repo: string;
  branch?: string;
  pathPrefix?: string;
  repoUrl: string;
}

const VALID_OWNER_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,38}$/;
const VALID_REPO_RE = /^[a-zA-Z0-9._-]{1,100}$/;

function sanitizePathPrefix(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
  if (!trimmed) return undefined;
  const segments = trimmed.split('/').filter(Boolean);
  if (segments.some((seg) => seg === '.' || seg === '..')) {
    throw new Error(`Invalid path prefix "${raw}": path traversal is not allowed.`);
  }
  return segments.join('/');
}

function validateOwnerRepo(owner: string, repoRaw: string): { owner: string; repo: string } {
  const repo = repoRaw.replace(/\.git$/i, '');
  if (!VALID_OWNER_RE.test(owner) || owner.includes('..')) {
    throw new Error(`Invalid GitHub owner "${owner}".`);
  }
  if (!VALID_REPO_RE.test(repo) || repo === '.' || repo === '..' || repo.includes('..')) {
    throw new Error(`Invalid GitHub repository name "${repoRaw}".`);
  }
  return { owner, repo };
}

/**
 * Parses GitHub repo specifications in any of the following formats:
 * - `owner/repo`
 * - `owner/repo.git`
 * - `github.com/owner/repo`
 * - `https://github.com/owner/repo`
 * - `https://github.com/owner/repo/tree/<branch>`
 * - `https://github.com/owner/repo/tree/<branch>/<pathPrefix>`
 */
export function parseGitHubRepoInput(input: string): ParsedGitHubRepo {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('GitHub repository URL or "owner/repo" is required.');
  }

  // Case 1: Shorthand owner/repo (optionally ending in .git)
  if (!trimmed.includes('://') && !trimmed.toLowerCase().startsWith('github.com/')) {
    const cleaned = trimmed.replace(/^\/+|\/+$/g, '');
    const parts = cleaned.split('/');
    if (parts.length !== 2) {
      throw new Error(
        `Invalid GitHub repository "${input}". Expected "owner/repo" or a https://github.com/... URL.`
      );
    }
    const { owner, repo } = validateOwnerRepo(parts[0], parts[1]);
    return {
      owner,
      repo,
      repoUrl: `https://github.com/${owner}/${repo}`,
    };
  }

  // Case 2: Full URL or github.com/...
  const urlString = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
  let decodedForCheck = urlString;
  try {
    decodedForCheck = decodeURIComponent(urlString);
  } catch {
    throw new Error(`Invalid GitHub URL "${input}".`);
  }
  if (/(^|[\\/])\.\.([\\/]|$)/i.test(decodedForCheck)) {
    throw new Error(`Invalid GitHub URL "${input}": path traversal is not allowed.`);
  }
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(urlString);
  } catch {
    throw new Error(`Invalid GitHub URL "${input}".`);
  }

  const host = parsedUrl.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') {
    throw new Error(`Unsupported host "${parsedUrl.hostname}". Only github.com repositories are supported.`);
  }

  const segments = parsedUrl.pathname
    .split('/')
    .filter(Boolean)
    .map((s) => decodeURIComponent(s));

  if (segments.length < 2) {
    throw new Error(
      `Invalid GitHub repository URL "${input}". Expected https://github.com/<owner>/<repo>.`
    );
  }

  const { owner, repo } = validateOwnerRepo(segments[0], segments[1]);
  let branch: string | undefined;
  let pathPrefix: string | undefined;

  if (segments.length >= 4 && segments[2] === 'tree') {
    branch = segments[3];
    if (!branch || branch.includes('..') || /\s/.test(branch)) {
      throw new Error(`Invalid branch name "${branch}" in URL.`);
    }
    if (segments.length > 4) {
      pathPrefix = sanitizePathPrefix(segments.slice(4).join('/'));
    }
  } else if (segments.length > 2) {
    throw new Error(
      `Unsupported GitHub URL path "${parsedUrl.pathname}". Use https://github.com/<owner>/<repo> or .../tree/<branch>/<subpath>.`
    );
  }

  return {
    owner,
    repo,
    branch,
    pathPrefix,
    repoUrl: `https://github.com/${owner}/${repo}`,
  };
}

export function buildAdHocCatalog(
  input: string,
  overrides: Partial<Pick<RemoteCatalog, 'id' | 'name' | 'vendorName' | 'description' | 'branch' | 'pathPrefix'>> = {}
): RemoteCatalog {
  const parsed = parseGitHubRepoInput(input);
  const branch = overrides.branch?.trim() || parsed.branch || 'main';
  const pathPrefix = sanitizePathPrefix(overrides.pathPrefix ?? parsed.pathPrefix);
  const slug = `${parsed.owner}-${parsed.repo}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const hashKey = `${parsed.owner.toLowerCase()}/${parsed.repo.toLowerCase()}@${branch}:${pathPrefix ?? ''}`;
  const suffix = crypto.createHash('sha1').update(hashKey).digest('hex').slice(0, 6);

  return {
    id: overrides.id ?? `custom-${slug || 'repo'}-${suffix}`,
    vendor: 'custom',
    vendorName: overrides.vendorName?.trim() || parsed.owner,
    name: overrides.name?.trim() || `${parsed.owner}/${parsed.repo}`,
    description:
      overrides.description?.trim() ||
      (pathPrefix
        ? `Custom GitHub repository (${parsed.owner}/${parsed.repo}/${pathPrefix})`
        : `Custom GitHub repository (${parsed.owner}/${parsed.repo})`),
    owner: parsed.owner,
    repo: parsed.repo,
    branch,
    pathPrefix,
    repoUrl: parsed.repoUrl,
    archived: false,
    isCustom: true,
  };
}
