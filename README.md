# ✳ Skill Atlas

> **Local AI Agent Skill Manager** — Unified visibility, cross-agent symlink/conflict diagnostics, and safe management via both a fast **CLI** and a local **Web Dashboard**.

[English](./README.md) · [简体中文](./README.zh-CN.md)

[![CI](https://github.com/RicardoUU/skill-atlas/actions/workflows/ci.yml/badge.svg)](https://github.com/RicardoUU/skill-atlas/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-cc785c.svg)](./LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20-3d7a52.svg)](https://nodejs.org)

---

## Why Skill Atlas?

If you use multiple local AI coding agents (**Antigravity / Gemini**, **Claude Code**, **Codex**, **Cursor**, **Trae**, **GitHub Copilot**, **Windsurf**, etc.), your `SKILL.md` folders quickly scatter across `~/.agents/skills`, `~/.claude/skills`, `~/.codex/skills`, `~/.cursor/skills`, `~/.gemini/config/skills`, and beyond.

**Skill Atlas** scans all your local agent directories in milliseconds and gives you:

- **Unified Catalog & Matrix** — Group skills across every agent, distinguishing central hub skills (`~/.agents/skills`), relative symlinks, independent physical copies, disabled skills, and read-only built-in/plugin skills.
- **Health & Conflict Diagnostics (`doctor`)** — Compute deterministic SHA-256 content digests to detect **version drift conflicts**, **identical duplicate copies**, **broken symlinks**, **missing `SKILL.md`**, and **frontmatter spec issues** (`name !== folderName`, missing `description`, invalid YAML).
- **Safe, Non-Destructive Management** —
  - **One-click consolidation (`dedupe`)**: Archive duplicate copies into `~/.agents/skills` and replace them with relative symlinks (backing up old copies first).
  - **Lossless disable / enable**: Stash skills outside agent folders in `~/.skill-manager/disabled/` preserving exact symlink targets so re-enabling restores 1:1.
  - **Cross-agent distribution (`sync`)**: Symlink or copy skills to target agents.
  - **Safe delete**: Unlinking a symlink never touches its target; deleting a physical directory checks reverse symlink references and moves it to `~/.skill-manager/trash/`.
  - **Read-only guardrails**: Built-in and plugin-managed directories are strictly read-only.
- **Official Skill Hub (`explore` & `install`)** — Browse official open-source skill catalogs from **GitHub Copilot**, **Anthropic (Claude)**, **OpenAI**, and **Google Labs Stitch** (plus any custom GitHub repo, with a quick link to **Tencent SkillHub**), preview `SKILL.md` and bundled files online, see which skills are already installed locally, and one-click install into `~/.agents/skills` with automatic symlinks to chosen agents.
- **Both CLI & Web UI** — Scriptable terminal commands (`--json` supported everywhere) plus `skill-atlas ui` for a warm editorial dashboard built with [Claude `DESIGN.md`](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/claude/DESIGN.md).

---

## Screenshots

### Unified Catalog
![Skill Atlas Unified Catalog](./docs/screenshots/catalog.png)

### Health & Conflict Diagnostics
![Skill Atlas Diagnostics](./docs/screenshots/diagnostics.png)

---

## Quick Start

### Install from GitHub

```bash
# Run directly with npx
npx github:RicardoUU/skill-atlas

# Or install globally
npm install -g github:RicardoUU/skill-atlas
```

### Build & Link from Source

```bash
git clone https://github.com/RicardoUU/skill-atlas.git
cd skill-atlas
npm install
npm run build
npm link
```

---

## CLI Usage

```bash
# Show compact local summary & quick commands
skill-atlas

# Launch the local Web Dashboard (127.0.0.1:3847) and open in browser
skill-atlas ui
skill-atlas ui --port 4000 --no-open

# List all unique skills across agents (supports --agent, --status, --disabled, --json)
skill-atlas ls
skill-atlas ls --agent claude-code
skill-atlas ls --status conflict --json

# Run health diagnostics (CI-friendly --strict exits 1 on error-level issues)
skill-atlas doctor
skill-atlas doctor --strict --json

# Inspect metadata, cross-agent topology, files, or raw SKILL.md
skill-atlas show postgres-tuning
skill-atlas show postgres-tuning --raw

# Distribute a skill to other agents via relative symlink (default) or copy
skill-atlas sync postgres-tuning --to claude-code,cursor
skill-atlas sync postgres-tuning --to codex-user --mode copy --overwrite

# Consolidate duplicate/conflicting copies into ~/.agents/skills + symlinks
skill-atlas dedupe figma-to-code --canonical universal-agents --dry-run
skill-atlas dedupe figma-to-code --canonical universal-agents

# Losslessly disable / re-enable a skill in a specific agent
skill-atlas disable code-review --agent cursor
skill-atlas enable code-review --agent cursor

# Safely remove a symlink or trash a physical directory (requires --yes)
skill-atlas delete code-review --agent cursor --yes

# Manage preset & custom scan directories
skill-atlas sources ls
skill-atlas sources enable copilot
skill-atlas sources add "Workspace Skills" ~/my-repo/.agents/skills

# Explore official & custom GitHub skill hubs
skill-atlas explore
skill-atlas explore --catalog anthropic --query pdf
skill-atlas explore --refresh --json

# Manage remote GitHub skill repositories
skill-atlas explore repos
skill-atlas explore repos add owner/my-skills --name "My Team Skills"
skill-atlas explore repos remove custom-owner-my-skills

# Install a skill from an official catalog ID or arbitrary owner/repo
skill-atlas install github-copilot git-commit --to claude-code,antigravity-user
skill-atlas install owner/my-skills my-skill --dest universal-agents --overwrite
```

---

## Official Skill Hub

Browse and install skills directly from curated official GitHub repositories or your own custom repos in both the Web Dashboard (**Official Hub**) and CLI (`skill-atlas explore` / `skill-atlas install`):

| Vendor | Catalog ID | Repository | Path Prefix |
| --- | --- | --- | --- |
| **GitHub Copilot** | `github-copilot` | [`github/awesome-copilot`](https://github.com/github/awesome-copilot) | `skills/` |
| **Anthropic (Claude)** | `anthropic` | [`anthropics/skills`](https://github.com/anthropics/skills) | `skills/` |
| **OpenAI (Plugins)** | `openai-plugins` | [`openai/plugins`](https://github.com/openai/plugins) | `plugins/` |
| **OpenAI (Skills)** | `openai-skills` | [`openai/skills`](https://github.com/openai/skills) | `skills/` |
| **Google Labs Stitch** | `google-stitch` | [`google-labs-code/stitch-skills`](https://github.com/google-labs-code/stitch-skills) | `plugins/` |
| **Custom GitHub Repos** | `custom-*` | Any `owner/repo` or GitHub `/tree/<branch>/<subpath>` URL | Auto-detected |

The Web Dashboard also includes a quick-access link to **[Tencent SkillHub](https://skillhub.tencent.com)**.

- **Rate-limit friendly**: Uses a single Git Trees API call per repo, fetches `SKILL.md` previews and installs via `raw.githubusercontent.com`, auto-detects `GITHUB_TOKEN` / `GH_TOKEN` / `gh auth token`, and caches indexes for 6 hours under `~/.skill-manager/cache/explore/`.
- **Safe installs**: Rejects `..` path traversal, verifies `SKILL.md` in a staging directory first, and backs up existing copies to `~/.skill-manager/trash/` before overwriting when `--overwrite` is enabled.

---

## Supported Agent Directories

| Agent / Source | Default Path | Access |
| --- | --- | --- |
| **Shared Hub** | `~/.agents/skills` | Writable (Canonical Hub) |
| **Antigravity** | `~/.gemini/config/skills` | Writable |
| **Antigravity Plugins** | `~/.gemini/config/plugins/*/skills` | Read-only |
| **Antigravity Built-in** | `~/.gemini/antigravity/builtin/skills` | Read-only |
| **Gemini CLI** | `~/.gemini/skills` | Writable |
| **Claude Code** | `~/.claude/skills` | Writable |
| **Codex** | `~/.codex/skills` | Writable |
| **Codex System** | `~/.codex/skills/.system` | Read-only |
| **Cursor** | `~/.cursor/skills` | Writable |
| **Trae** | `~/.trae/skills` | Writable |
| **Optional Auto-Detected** | Trae CN, GitHub Copilot, Windsurf, Qoder, Lingma, CodeBuddy, OpenCode, Cline | Toggleable in `sources` |
| **Custom Directories** | Any project workspace `.agents/skills` or custom folder | Add via CLI or UI |

---

## Safety & Local State

- The local HTTP API binds strictly to **`127.0.0.1`** and validates every file mutation against configured writable roots.
- All manager state lives cleanly under `~/.skill-manager/`:
  - `config.json` — Enabled sources, custom scan directories, and custom remote GitHub catalogs
  - `cache/explore/` — 6-hour disk cache for Official Skill Hub repository indexes
  - `disabled/` — Stashed disabled skills + original symlink metadata
  - `trash/` — Timestamped backups for overwritten or deleted physical directories

---

## Development

```bash
npm run dev        # Start API (:3847) + Vite HMR (:5173)
npm run typecheck  # Strict TypeScript checks (web + server + cli)
npm run build      # Build dist/web + dist/server + chmod CLI bin
npm test           # Run Vitest unit & CLI end-to-end tests in isolated tmpdirs
```

---

## Credits

- UI design tokens and editorial aesthetic follow the **Claude `DESIGN.md`** profile from [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md).

## License

[MIT](./LICENSE)
