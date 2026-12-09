# ✳ Skill Atlas

> **本地 AI Agent Skill 管理工具** — 跨 Agent 统一盘点、软链接与版本冲突诊断、安全非破坏式管理，同时提供极速 **CLI 命令行** 与本地 **Web 可视化控制台**。

[English](./README.md) · [简体中文](./README.zh-CN.md)

[![CI](https://github.com/RicardoUU/skill-atlas/actions/workflows/ci.yml/badge.svg)](https://github.com/RicardoUU/skill-atlas/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-cc785c.svg)](./LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20-3d7a52.svg)](https://nodejs.org)

---

## 为什么做 Skill Atlas？

当你同时使用多个本地 AI 编程工具（**Antigravity / Gemini**、**Claude Code**、**Codex**、**Cursor**、**Trae**、**GitHub Copilot**、**Windsurf** 等）时，各类 `SKILL.md` 会分散在 `~/.agents/skills`、`~/.claude/skills`、`~/.codex/skills`、`~/.cursor/skills`、`~/.gemini/config/skills` 等目录中，很容易出现重复拷贝、版本漂移、失效软链接或忘记安装了什么。

**Skill Atlas** 可以在毫秒内扫描本机所有 Agent Skill 目录，为你提供：

- **统一目录与跨 Agent 矩阵**：按 Skill 聚合所有工具的安装状态，清晰区分中央仓库（`~/.agents/skills`）、软链接共享、独立实体目录、已停用技能以及只读内置/插件技能。
- **健康检查与冲突诊断（`doctor`）**：基于确定性 SHA-256 摘要，自动识别 **版本内容冲突**、**内容完全相同的重复副本**、**失效软链接**、**缺少 `SKILL.md`** 以及 **Frontmatter 规范问题**（如 `name` 与目录名不一致、缺少 `description`、YAML 语法错误）。
- **安全、非破坏式管理**：
  - **一键归档统一软链（`dedupe`）**：将重复或冲突副本以指定基准归档至 `~/.agents/skills`，其余自动备份后替换为相对路径软链接。
  - **无损停用 / 恢复**：停用时将目录或软链元数据暂存至 `~/.skill-manager/disabled/`，所有 Agent 立即停止加载，恢复时 1:1 原样还原。
  - **跨工具分发（`sync`）**：一键通过相对软链接（推荐）或独立复制分发到目标 Agent。
  - **安全删除**：移除软链不伤源文件；删除实体目录前检测反向软链引用并移入 `~/.skill-manager/trash/` 备份。
  - **只读隔离保护**：内置与插件托管目录强制只读，杜绝误改误删。
- **官方 Skill 广场（`explore` / `install`）**：内置 **GitHub Copilot**、**Anthropic (Claude)**、**OpenAI**、**Google Labs Stitch** 四大官方开源仓库及自定义 GitHub 仓库（Web 顶部同时提供 **腾讯 SkillHub** 直达入口），支持在线预览 `SKILL.md` 与附带文件、自动比对本机安装状态，并一键安全下载至 `~/.agents/skills` 同时软链分发到选定 Agent。
- **CLI + Web 双栖体验**：全套脚本友好的终端子命令（均支持 `--json`），同时内置 `skill-atlas ui` 一键打开遵循 [Claude `DESIGN.md`](https://github.com/VoltAgent/awesome-design-md/blob/main/design-md/claude/DESIGN.md) 规范的温暖羊皮纸风格 Web 控制台。

---

## 界面预览

### 本地 Skill 统一目录
![Skill Atlas 统一目录](./docs/screenshots/catalog.png)

### 健康检查与冲突诊断
![Skill Atlas 健康与冲突诊断](./docs/screenshots/diagnostics.png)

---

## 快速开始

### 从 GitHub 直接运行或全局安装

```bash
# 免安装直接运行
npx github:RicardoUU/skill-atlas

# 或全局安装
npm install -g github:RicardoUU/skill-atlas
```

### 从源码构建并全局链接

```bash
git clone https://github.com/RicardoUU/skill-atlas.git
cd skill-atlas
npm install
npm run build
npm link
```

---

## CLI 命令速查

```bash
# 查看本机 Skill 快速概览与常用命令
skill-atlas

# 启动本地 Web 控制台（127.0.0.1:3847）并自动打开浏览器
skill-atlas ui
skill-atlas ui --port 4000 --no-open

# 列出所有 Skill（支持 --agent / --status / --disabled / --json）
skill-atlas ls
skill-atlas ls --agent claude-code
skill-atlas ls --status conflict --json

# 运行健康检查与冲突诊断（--strict 在存在 error 时返回退出码 1）
skill-atlas doctor
skill-atlas doctor --strict --json

# 查看单个 Skill 元数据、跨 Agent 拓扑、文件列表或原始 SKILL.md
skill-atlas show postgres-tuning
skill-atlas show postgres-tuning --raw

# 分发 Skill 到目标 Agent（默认相对软链接，可选 --mode copy）
skill-atlas sync postgres-tuning --to claude-code,cursor
skill-atlas sync postgres-tuning --to codex-user --mode copy --overwrite

# 将重复/冲突副本归档至 ~/.agents/skills 并转为软链接
skill-atlas dedupe figma-to-code --canonical universal-agents --dry-run
skill-atlas dedupe figma-to-code --canonical universal-agents

# 无损停用 / 恢复启用指定 Agent 下的 Skill
skill-atlas disable code-review --agent cursor
skill-atlas enable code-review --agent cursor

# 安全删除（需显式 --yes；软链仅解除链接，实体目录移入 trash 备份）
skill-atlas delete code-review --agent cursor --yes

# 管理预设与自定义扫描数据源
skill-atlas sources ls
skill-atlas sources enable copilot
skill-atlas sources add "Workspace Skills" ~/my-repo/.agents/skills

# 浏览官方与自定义 GitHub Skill 广场
skill-atlas explore
skill-atlas explore --catalog anthropic --query pdf
skill-atlas explore --refresh --json

# 管理远程 GitHub Skill 仓库
skill-atlas explore repos
skill-atlas explore repos add owner/my-skills --name "团队技能库"
skill-atlas explore repos remove custom-owner-my-skills

# 从官方仓库 ID 或任意 owner/repo 一键安装到本地并分发软链
skill-atlas install github-copilot git-commit --to claude-code,antigravity-user
skill-atlas install owner/my-skills my-skill --dest universal-agents --overwrite
```

---

## 官方 Skill 广场（Official Hub）

在 Web 控制台（**官方技能广场**）与 CLI（`skill-atlas explore` / `skill-atlas install`）中均可直接浏览并一键安装主流官方开源 Skill 仓库与自定义 GitHub 仓库：

| 生态厂商 | 预设 ID | GitHub 仓库 | 扫描目录 |
| --- | --- | --- | --- |
| **GitHub Copilot** | `github-copilot` | [`github/awesome-copilot`](https://github.com/github/awesome-copilot) | `skills/` |
| **Anthropic (Claude)** | `anthropic` | [`anthropics/skills`](https://github.com/anthropics/skills) | `skills/` |
| **OpenAI (Plugins)** | `openai-plugins` | [`openai/plugins`](https://github.com/openai/plugins) | `plugins/` |
| **OpenAI (Skills)** | `openai-skills` | [`openai/skills`](https://github.com/openai/skills) | `skills/` |
| **Google Labs Stitch** | `google-stitch` | [`google-labs-code/stitch-skills`](https://github.com/google-labs-code/stitch-skills) | `plugins/` |
| **自定义 GitHub 仓库** | `custom-*` | 支持任意 `owner/repo` 或 `/tree/<branch>/<subpath>` 链接 | 自动解析 |

Web 控制台顶部同时提供 **[腾讯 SkillHub](https://skillhub.tencent.com)** 直达跳转入口。

- **低配额消耗与本地缓存**：每个仓库仅调用 1 次 Git Trees API，`SKILL.md` 预览与下载均直连 `raw.githubusercontent.com`，自动探测 `GITHUB_TOKEN` / `GH_TOKEN` / `gh auth token`，索引默认在 `~/.skill-manager/cache/explore/` 本地缓存 6 小时。
- **安全可逆安装**：安装前拦截 `..` 路径穿越并在临时目录校验 `SKILL.md`；默认禁止覆盖同名 Skill，开启 `--overwrite` 时先将旧版备份至 `~/.skill-manager/trash/`。

---

## 支持的本地 Agent 目录

| Agent / 数据源 | 默认路径 | 权限 |
| --- | --- | --- |
| **Shared Hub（中央仓库）** | `~/.agents/skills` | 可写 |
| **Antigravity** | `~/.gemini/config/skills` | 可写 |
| **Antigravity Plugins** | `~/.gemini/config/plugins/*/skills` | 只读保护 |
| **Antigravity Built-in** | `~/.gemini/antigravity/builtin/skills` | 只读保护 |
| **Gemini CLI** | `~/.gemini/skills` | 可写 |
| **Claude Code** | `~/.claude/skills` | 可写 |
| **Codex** | `~/.codex/skills` | 可写 |
| **Codex System** | `~/.codex/skills/.system` | 只读保护 |
| **Cursor** | `~/.cursor/skills` | 可写 |
| **Trae** | `~/.trae/skills` | 可写 |
| **自动探测扩展源** | Trae CN、GitHub Copilot、Windsurf、Qoder、Lingma、CodeBuddy、OpenCode、Cline | 可按需一键启用 |
| **自定义目录** | 任意项目工作区 `.agents/skills` 或自定义路径 | 通过 CLI 或 UI 添加 |

---

## 安全机制

- 本地服务仅绑定 **`127.0.0.1`** 回环地址，所有写操作均受路径白名单与只读源护栏保护。
- 所有管理工具状态统一存放在 `~/.skill-manager/`：
  - `config.json`：数据源开关、自定义扫描目录与自定义远程 GitHub 仓库
  - `cache/explore/`：官方 Skill 广场 6 小时本地磁盘缓存
  - `disabled/`：已停用 Skill 暂存与原始软链元数据
  - `trash/`：覆盖或删除实体目录时的时间戳备份

---

## 开发与测试

```bash
npm run dev        # 启动开发热重载（API :3847 + Vite :5173）
npm run typecheck  # 前后端与 CLI 全量 TypeScript 类型检查
npm run build      # 构建 dist/web 与 dist/server 并赋予 CLI 可执行权限
npm test           # 在隔离临时目录运行 Vitest 单元测试与 CLI 端到端测试
```

---

## 致谢

- UI 视觉设计与色板规范采用 [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md) 收录的 **Claude `DESIGN.md`**。

## License

[MIT](./LICENSE)
