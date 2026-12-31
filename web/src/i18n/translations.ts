import type { DiagnosticIssue, SkillInstallation } from '@shared/types';

export type Lang = 'zh' | 'en';

export const translations = {
  zh: {
    appTitle: 'Skill Atlas — 本地 Agent Skill 管理',
    brandSubtitle: 'Local Agent Skills',
    refreshTooltip: '重新扫描本机目录',
    langSwitchTooltip: '切换语言 / Switch language',

    // Status pills
    statusConflict: '内容冲突',
    statusError: '异常',
    statusDuplicate: '重复副本',
    statusWarning: '规范提醒',
    statusHealthy: '健康',

    // Sidebar
    navGlobal: '全局视角',
    navCatalog: '统一目录',
    navDiagnostics: '健康与诊断',
    navExplore: '官方技能广场',
    navHealthyBadge: '正常',
    navAgents: '本地 Agent 工具',
    navDisabledCount: (n: number) => `${n} 个已禁用`,
    navSources: '数据源管理',
    lastScan: (time: string) => `上次扫描 ${time}`,

    // Overview stats
    statUniqueTitle: '唯一 Skill 总数',
    statUniqueDesc: '跨所有已启用目录聚合',
    statActiveTitle: '活跃安装实例',
    statActiveAllOn: '全部处于启用状态',
    statActiveWithDisabled: (n: number) => `另有 ${n} 个已停用备份`,
    statSymlinkTitle: '软链接共享',
    statSymlinkDesc: '统一源分发，零版本漂移',
    statIssuesTitle: '待处理诊断项',
    statIssuesBreakdown: (conflicts: number, duplicates: number) =>
      `${conflicts} 冲突 · ${duplicates} 重复副本 → 查看`,

    // Unified Matrix View
    catalogEyebrow: 'UNIFIED CATALOG',
    catalogTitle: '本地 Skill 统一目录',
    catalogSubtitle:
      '按 Skill 聚合展示本机各 Agent 工具的安装分布、软链接拓扑与版本一致性。点击任意 Agent 胶囊可查看该实例详情与管理操作。',
    tabAll: (n: number) => `全部 (${n})`,
    tabIssues: (n: number) => `需关注 (${n})`,
    tabUnused: (n: number) => `长期未使用 (${n})`,
    tabHub: (n: number) => `中央仓库 (${n})`,
    tabAgentOnly: (n: number) => `仅局部安装 (${n})`,
    tabBuiltin: (n: number) => `内置 / 插件 (${n})`,
    unusedThresholdLabel: '闲置阈值：',
    unusedPresetDays: (d: number) => `${d} 天`,
    unusedPresetNever: '从未检测到使用',
    unusedIncludePlugins: '包含插件 Skill',
    unusedExcludedNote: '已自动排除内置 Skill · 按最久未用排序',
    unusedCoverageHint: (agents: string, files: number) => `已扫描 ${agents}（${files} 份日志）`,
    unusedNoLogsHint: '未检测到本地 Agent 会话日志，当前基于文件时间估算',
    emptyUnusedTitle: '暂无符合条件的闲置 Skill',
    emptyUnusedDesc: (daysLabel: string) =>
      `当前阈值（${daysLabel}）下没有符合条件的 Skill，可尝试缩短阈值或开启「包含插件 Skill」。`,
    usageToday: (count: number) => `今日使用 · ${count}次`,
    usageDaysAgo: (days: number, count: number) => `${days} 天前使用 · ${count}次`,
    usageNeverWithAge: (days: number) => `未见使用 · 安装 ${days} 天`,
    usageNeverShort: '从未检测到使用',
    usageIdleBadge: (days: number) => `${days} 天未用`,
    searchCatalogPlaceholder: '搜索 Skill 名称、描述或 Agent...',
    legendLabel: '安装图例：',
    legendHub: '中央源 (~/.agents)',
    legendSymlink: '软链接共享',
    legendDirectory: '独立实体目录',
    legendReadonly: '内置 / 插件（只读）',
    legendDisabled: '已停用',
    emptyCatalogTitle: '没有匹配的 Skill',
    emptyCatalogDesc: '尝试清空搜索关键词或切换筛选标签。',
    distinctDirs: (n: number) => `${n} 个独立目录`,
    noDescription: '（无描述或缺少 SKILL.md）',
    actionSync: '分发',

    // Agent List View
    agentEyebrow: 'AGENT WORKSPACE',
    readonlyTag: '· 只读',
    filterAgentPlaceholder: '过滤当前工具...',
    sectionActive: (n: number) => `启用中的 Skills (${n})`,
    sectionActiveEmpty: '当前目录下暂无已启用的用户 Skill。',
    sectionDisabled: (n: number) => `已停用（可随时恢复）(${n})`,
    sectionReadonly: (n: number) => `内置与插件 Skills (${n})`,
    readonlyProtection: '只读保护',
    badgeBrokenLink: '软链失效',
    badgeSymlink: '软链接',
    badgePlugin: (name: string) => `插件: ${name}`,
    badgeBuiltin: '只读内置',
    badgeDirectory: '实体目录',
    badgeIssuesCount: (n: number) => `${n} 项提醒`,
    brokenTargetDesc: (target: string | null) => `指向不存在的路径：${target ?? '未知'}`,
    filesCount: (n: number) => `${n} 文件`,
    updatedAt: (date: string) => `更新于 ${date}`,
    actionEnable: '恢复启用',
    actionDisable: '停用',

    // Diagnostics View
    diagEyebrow: 'HEALTH & GOVERNANCE',
    diagTitle: '健康检查与冲突诊断',
    diagSubtitlePrefix:
      '自动检测跨 Agent 的内容漂移、重复实体副本、失效软链接与 Frontmatter 规范异常。所有归档与清理均会先备份至 ',
    diagSubtitleSuffix: '。',
    diagAllHealthyTitle: '本机 Skill 状态非常健康',
    diagAllHealthyDesc: '未发现版本冲突、重复实体副本、失效软链接或 Frontmatter 错误。',
    diagConflictsHeading: (n: number) => `内容冲突与版本漂移 (${n})`,
    diagConflictsDescPrefix:
      '以下 Skill 在多个 Agent 中存在独立实体副本，且文件内容哈希不一致。请选择一个作为基准版本统一归档至 ',
    diagConflictsDescSuffix: '，其余副本将自动备份后转为软链接。',
    diagConflictMeta: (copies: number, versions: number) =>
      `发现 ${copies} 份独立实体副本，存在 ${versions} 种不同内容版本`,
    diagUnifySelected: '以选中版本为准，统一软链',
    diagUnifying: '正在归档...',
    diagPreview: '预览',
    diagUpdatedShort: (date: string) => `更新: ${date}`,
    diagDuplicatesHeading: (n: number) => `内容完全相同的重复副本 (${n})`,
    diagDuplicatesDescPrefix:
      '以下 Skill 在多个 Agent 下各有一份内容完全一致的物理拷贝。推荐一键归档到 ',
    diagDuplicatesDescSuffix: ' 并改为软链接，避免后续修改不同步。',
    diagDedupeBtn: '归档到 ~/.agents 并转为软链',
    diagIssuesHeading: (n: number) => `目录结构与 Frontmatter 规范提醒 (${n})`,
    diagViewDetail: '查看详情',
    diagSafeClean: '安全清理',

    // Detail Drawer
    detailLoadingTitle: 'Skill 详情',
    detailLoadingBadge: '加载中',
    detailReadonly: '只读',
    detailDisabled: '已停用',
    detailBrokenLink: '失效软链',
    detailSymlinkShared: '软链共享',
    detailEditBtn: '编辑 SKILL.md',
    detailSyncBtn: '分发到 Agent',
    detailRemoveLinkBtn: '移除软链',
    detailSafeDeleteBtn: '安全删除',
    detailTabPreview: '预览与元数据',
    detailTabTopology: (n: number) => `跨 Agent 拓扑 (${n})`,
    detailTabFiles: (n: number) => `文件树 (${n})`,
    detailLoadingBody: '正在读取 Skill 详情...',
    detailDiagAlertTitle: '诊断提醒',
    detailCopy: '复制',
    detailUpdated: (date: string) => `更新 ${date}`,
    detailNoSkillMdPrefix: '此目录不包含可读取的 ',
    detailNoSkillMdSuffix: '。',
    detailSharedNoticeTitle: '共享源提示：',
    detailSharedNoticeBody: (count: number, names: string) =>
      `当前物理目录正被以下 ${count} 个 Agent 通过软链接引用：${names}。修改此 Skill 会同步生效。`,
    detailRelSameSource: '指向同一源',
    detailRelSameCopy: '相同副本',
    detailRelDiffContent: '内容不同',
    detailEmptyDir: '目录为空',
    detailLoadingFile: '正在加载文件内容...',
    detailTruncated: '已截断前 200KB',
    detailUsageTitle: '使用活跃度',
    detailUsageBuiltinNote: '系统内置 Skill，已自动排除在「长期未使用」筛选之外。',
    detailUsageLastUsed: '最近使用',
    detailUsageCount: '累计调用',
    detailUsageCountValue: (n: number) => `${n} 次`,
    detailUsageAgents: '触发 Agent',
    detailUsageBasis: '判定依据',
    detailUsageBasisLog: '本地 Agent 会话日志',
    detailUsageBasisMtime: '日志无记录（参考文件安装/修改时间）',
    detailUsageBasisNone: '暂无时间数据',
    detailUsageInstalledAt: '首次安装',
    detailUsageNeverValue: '从未在日志中检测到',
    detailUsageIdleDays: (d: number) => (d === 0 ? '今天' : `${d} 天前`),

    // Editor Modal
    editorTitle: (folder: string) => `编辑 ${folder}/SKILL.md`,
    editorSharedWarning: (count: number) =>
      `此文件被 ${count} 个安装实例共享，保存后将同步对所有关联 Agent 生效。`,
    editorPaneSource: 'SKILL.MD (含 FRONTMATTER)',
    editorPanePreview: '实时预览',
    btnCancel: '取消',
    btnSave: '保存修改',
    btnSaving: '保存中...',

    // Sync Modal
    syncTitle: '分发 Skill 到其他 Agent',
    syncSubtitle: (folder: string, source: string) => `${folder} · 来自 ${source}`,
    syncModeSymlinkTitle: '软链接（推荐）',
    syncModeSymlinkDesc: '创建相对路径符号链接，保持单一事实来源，无内容漂移。',
    syncModeCopyTitle: '独立副本',
    syncModeCopyDesc: '复制完整目录到目标 Agent，适合需要针对单工具单独定制时使用。',
    syncTargetLabel: '选择目标 Agent 目录',
    syncAlreadyExists: '已存在同名',
    syncOverwriteLabel: '允许覆盖已存在的同名目录（覆盖前旧实体目录会自动备份至 trash）',
    syncSubmitting: '正在分发...',
    syncSubmit: (n: number) => `分发到 ${n} 个目标`,

    // Sources Modal
    sourcesTitle: '数据源与扫描目录管理',
    sourcesSubtitlePrefix: '配置持久化保存在 ',
    sourcesAddTitle: '添加自定义扫描目录（如项目工作区 .agents/skills 或其他工具目录）',
    sourcesNamePlaceholder: '显示名称',
    sourcesPathPlaceholder: '绝对路径或 ~/ 路径，例如 ~/my-project/.agents/skills',
    sourcesAdding: '添加中',
    sourcesAddBtn: '添加',
    sourcesDetected: '已检测到目录',
    sourcesMissing: '目录不存在',
    sourcesRemoveTooltip: '移除自定义数据源',
    sourcesEnabled: '已启用',
    sourcesEnable: '启用',
    sourcesGroupCustom: (n: number) => `自定义数据源 (${n})`,
    sourcesGroupExtraDetected: (n: number) => `本机自动探测到的其他 Agent 目录 (${n})`,
    sourcesGroupCore: (n: number) => `默认主流数据源 (${n})`,
    sourcesGroupMissing: (n: number) => `其他预设工具（本机未检测到）(${n})`,

    // Delete Confirm Modal
    deleteTitleLink: '确认移除软链接',
    deleteTitleDir: '确认安全删除 Skill',
    deleteIntro: (source: string, isSymlink: boolean) =>
      `即将从 ${source} ${isSymlink ? '移除软链接' : '移出实体目录'}：`,
    deleteLinkHintPrefix: '仅移除此软链接本身，源文件（',
    deleteLinkHintSuffix: '）不会被删除。',
    deleteDirHintPrefix: '该目录不会被永久销毁，而是移入 ',
    deleteDirHintSuffix: ' 备份保留。',
    deleteReverseWarnTitle: '注意反向引用：',
    deleteReverseWarnBody: (count: number, names: string) =>
      `以下 ${count} 个 Agent 的软链接指向此实体目录：${names}。移出后这些软链接将变为失效状态。`,
    deleteProcessing: '处理中...',
    deleteConfirmLink: '移除软链接',
    deleteConfirmDir: '移入回收备份',

    // App / Toasts / Errors
    appConnectErrorTitle: '无法连接到本地扫描服务',
    appRetry: '重试连接',
    appScanningTitle: '正在扫描本机 Agent Skills...',
    appScanningSubtitle: '解析软链接拓扑、Frontmatter 与文件摘要',
    toastEnabled: (name: string) => `已恢复启用 ${name}`,
    toastDisabled: (name: string) => `已停用 ${name}`,
    toastOpFailed: '操作失败',
    toastSyncDone: (ok: number, skipped: number) =>
      `分发完成：成功 ${ok} 个${skipped > 0 ? `，跳过 ${skipped} 个` : ''}`,
    toastDedupeDone: (count: number) =>
      `已归档至 ~/.agents/skills，并将 ${count} 处副本转为软链接`,
    toastDedupeFailed: '归档失败',
    toastDeleteLoadFailed: '无法加载删除确认信息',
    toastUnlinked: '已移除软链接（源文件未受影响）',
    toastTrashed: '已安全移入 ~/.skill-manager/trash/',
    toastSourceEnabled: '已启用该数据源',
    toastSourceDisabled: '已隐藏该数据源',
    toastSourceAdded: (name: string) => `已添加数据源「${name}」`,
    toastSourceRemoved: '已移除自定义数据源',
    toastSaved: '已保存 SKILL.md',
    toastFinderOpened: '已在 Finder 中打开所在目录',
    toastFinderFailed: '无法打开 Finder',
    toastCopied: '路径已复制到剪贴板',
    toastCopyFailed: '复制失败',
    toastFileReadFailed: '读取文件失败',

    // Official Skill Hub (Explore View)
    exploreEyebrow: 'OFFICIAL SKILL HUB',
    exploreTitle: '官方技能广场',
    exploreSubtitle:
      '统一浏览 GitHub Copilot、Anthropic (Claude)、OpenAI、Google Labs Stitch 四大官方开源仓库与自定义 GitHub 仓库。支持在线预览 SKILL.md 与附带源码，一键安装并软链分发到本地 Agent。',
    exploreTencentLink: '腾讯 SkillHub',
    exploreTencentTooltip: '在新标签页打开腾讯 SkillHub 官网',
    exploreAddRepoBtn: '添加 GitHub 仓库',
    exploreRefreshBtn: '刷新索引',
    exploreRefreshingBtn: '刷新中...',
    exploreVendorAll: (n: number) => `全部 (${n})`,
    exploreVendorGithub: 'GitHub Copilot',
    exploreVendorAnthropic: 'Anthropic (Claude)',
    exploreVendorOpenai: 'OpenAI',
    exploreVendorGoogle: 'Google Labs Stitch',
    exploreVendorCustom: '自定义仓库',
    exploreAllSubRepos: (n: number) => `全部子仓库 (${n})`,
    exploreSearchPlaceholder: '搜索远程 Skill 名称、描述、分类或仓库...',
    exploreFilterAll: '全部状态',
    exploreFilterUninstalled: '仅看未安装',
    exploreFilterInstalled: '仅看已安装',
    exploreShowingCount: (shown: number, total: number) => `显示 ${shown} / ${total} 个 Skill`,
    exploreShowMore: (remaining: number) => `加载更多（剩余 ${remaining} 个）`,
    exploreCachedBadge: '本地缓存',
    exploreLiveBadge: '实时索引',
    exploreArchivedBadge: '参考归档',
    exploreCustomBadge: '自定义',
    exploreRemoveCustomRepo: '移除自定义仓库',
    exploreOpenRepo: '打开仓库',
    exploreInstalledBadge: '已安装',
    exploreInstalledWithAgents: (agents: string) => `已安装 · ${agents}`,
    exploreInstallBtn: '安装',
    exploreReinstallBtn: '重新安装',
    exploreLoadingTitle: '正在拉取官方 Skill 仓库索引...',
    exploreLoadingDesc: '首次拉取通过 GitHub Git Trees API 索引并缓存至本地（6 小时有效）',
    explorePartialErrorTitle: '部分仓库拉取失败',
    exploreEmptyTitle: '没有匹配的远程 Skill',
    exploreEmptyDesc: '尝试清空搜索关键词、切换厂商或刷新索引。',
    exploreNoDescription: '（暂无简介，点击查看完整 SKILL.md）',
    exploreTokenHintAuth: '已检测到 GitHub Token（高配额）',
    exploreTokenHintAnon: '匿名模式（60次/小时 · 已启用 6h 本地缓存）',
    exploreCatalogUpdated: (time: string) => `索引于 ${time}`,

    // Remote Skill Drawer
    remoteDrawerTitleFallback: '远程 Skill 预览',
    remoteDrawerInstallBtn: '一键安装到本地',
    remoteDrawerReinstallBtn: '重新安装 / 分发',
    remoteDrawerOpenGithub: '在 GitHub 查看',
    remoteDrawerTabPreview: '预览与元数据',
    remoteDrawerTabFiles: (n: number) => `附带文件 (${n})`,
    remoteDrawerLoading: '正在从 GitHub 拉取 SKILL.md 与文件列表...',
    remoteDrawerSourceLabel: 'GITHUB 源码仓库',
    remoteDrawerBranchLabel: '分支',
    remoteDrawerPathLabel: '目录路径',
    remoteDrawerInstalledBannerTitle: '本机已安装：',
    remoteDrawerInstalledBannerBody: (agents: string) =>
      `已检测到安装在 ${agents}。点击上方按钮可重新安装或补充软链到其他 Agent。`,
    remoteDrawerInstalledBannerGeneric:
      '已检测到本机存在同名 Skill。点击上方按钮可重新安装或同步到其他 Agent。',
    remoteDrawerFrontmatter: 'FRONTMATTER',
    remoteDrawerFilesHint: '点击任意文件在线预览远程源码：',
    remoteDrawerNoFiles: '未列出附带文件',
    remoteDrawerLoadingFile: '正在从 GitHub 加载文件内容...',
    remoteDrawerRetry: '重试加载',
    remoteDrawerNoBody: '此 SKILL.md 暂无正文内容。',

    // Install Remote Modal
    installModalTitle: '安装远程 Skill 到本地',
    installModalSubtitle: (repo: string, folder: string) => `${folder} · 来自 ${repo}`,
    installModalDestLabel: '存放实体目录',
    installModalDestHubTag: '推荐中央源',
    installModalLinksLabel: '安装后同步软链到以下本地 Agent',
    installModalLinksHint: '使用相对路径符号链接指向实体目录，保持单一事实来源、零版本漂移。',
    installModalNoAgents: '暂无其他可写本地 Agent 目录',
    installModalAlreadyExists: '已存在同名',
    installModalOverwriteLabel:
      '允许覆盖已存在的同名目录（覆盖前旧版本会自动备份至 ~/.skill-manager/trash/）',
    installModalSubmitting: '正在下载并安装...',
    installModalSubmit: (linkCount: number) =>
      linkCount > 0 ? `安装并软链 (${linkCount})` : '下载安装到本地',
    installModalSelectAll: '全选',
    installModalClearAll: '清空',

    // Add Remote Repo Modal
    addRepoTitle: '添加自定义 GitHub Skill 仓库',
    addRepoSubtitle: '添加任意包含 SKILL.md 的公开 GitHub 仓库到官方技能广场',
    addRepoInputLabel: 'GitHub 仓库地址或 owner/repo',
    addRepoInputPlaceholder: '例如 owner/repo 或 https://github.com/owner/repo/tree/main/skills',
    addRepoNameLabel: '显示名称（可选）',
    addRepoNamePlaceholder: '例如：团队内部 Skills',
    addRepoHint:
      '支持 owner/repo、https://github.com/owner/repo 或 https://github.com/owner/repo/tree/<branch>/<subpath>',
    addRepoSubmitting: '正在添加...',
    addRepoSubmit: '添加到广场',

    // Explore Toasts
    toastRemoteInstalled: (folder: string, linkCount: number) =>
      linkCount > 0
        ? `已安装 ${folder} 并创建 ${linkCount} 个 Agent 软链`
        : `已安装 ${folder} 到本地`,
    toastRemoteRepoAdded: (name: string) => `已添加远程仓库「${name}」`,
    toastRemoteRepoRemoved: '已移除自定义远程仓库',
    toastRemoteRefreshed: '官方技能广场索引已刷新',
  },

  en: {
    appTitle: 'Skill Atlas — Local Agent Skill Manager',
    brandSubtitle: 'Local Agent Skills',
    refreshTooltip: 'Rescan local directories',
    langSwitchTooltip: 'Switch language / 切换语言',

    // Status pills
    statusConflict: 'Conflict',
    statusError: 'Error',
    statusDuplicate: 'Duplicate',
    statusWarning: 'Warning',
    statusHealthy: 'Healthy',

    // Sidebar
    navGlobal: 'GLOBAL VIEWS',
    navCatalog: 'Unified Catalog',
    navDiagnostics: 'Diagnostics',
    navExplore: 'Official Hub',
    navHealthyBadge: 'OK',
    navAgents: 'LOCAL AGENTS',
    navDisabledCount: (n: number) => `${n} disabled`,
    navSources: 'Scan Sources',
    lastScan: (time: string) => `Last scan ${time}`,

    // Overview stats
    statUniqueTitle: 'Unique Skills',
    statUniqueDesc: 'Aggregated across enabled sources',
    statActiveTitle: 'Active Installs',
    statActiveAllOn: 'All installations active',
    statActiveWithDisabled: (n: number) => `${n} disabled in stash`,
    statSymlinkTitle: 'Symlink Shared',
    statSymlinkDesc: 'Single source of truth, zero drift',
    statIssuesTitle: 'Diagnostics',
    statIssuesBreakdown: (conflicts: number, duplicates: number) =>
      `${conflicts} conflicts · ${duplicates} duplicates → Inspect`,

    // Unified Matrix View
    catalogEyebrow: 'UNIFIED CATALOG',
    catalogTitle: 'Local Skill Catalog',
    catalogSubtitle:
      'Unified cross-agent matrix showing installations, symlink topology, and version consistency. Click any agent pill to inspect or manage that installation.',
    tabAll: (n: number) => `All (${n})`,
    tabIssues: (n: number) => `Needs Attention (${n})`,
    tabUnused: (n: number) => `Long Unused (${n})`,
    tabHub: (n: number) => `Shared Hub (${n})`,
    tabAgentOnly: (n: number) => `Agent-Only (${n})`,
    tabBuiltin: (n: number) => `Built-in / Plugins (${n})`,
    unusedThresholdLabel: 'Idle threshold:',
    unusedPresetDays: (d: number) => `${d}d`,
    unusedPresetNever: 'Never used',
    unusedIncludePlugins: 'Include plugin skills',
    unusedExcludedNote: 'Built-in skills excluded · Sorted by longest idle',
    unusedCoverageHint: (agents: string, files: number) => `Indexed ${agents} (${files} logs)`,
    unusedNoLogsHint: 'No local agent logs found; estimating from file timestamps',
    emptyUnusedTitle: 'No long-unused skills found',
    emptyUnusedDesc: (daysLabel: string) =>
      `No skills match the current threshold (${daysLabel}). Try a shorter window or toggle "Include plugin skills".`,
    usageToday: (count: number) => `Used today · ${count}×`,
    usageDaysAgo: (days: number, count: number) => `Used ${days}d ago · ${count}×`,
    usageNeverWithAge: (days: number) => `Unused · installed ${days}d`,
    usageNeverShort: 'Never used',
    usageIdleBadge: (days: number) => `${days}d idle`,
    searchCatalogPlaceholder: 'Search skill name, description, or agent...',
    legendLabel: 'Legend:',
    legendHub: 'Central Hub (~/.agents)',
    legendSymlink: 'Symlink Shared',
    legendDirectory: 'Physical Directory',
    legendReadonly: 'Built-in / Plugin (Read-only)',
    legendDisabled: 'Disabled',
    emptyCatalogTitle: 'No matching skills',
    emptyCatalogDesc: 'Try clearing your search query or switching filter tabs.',
    distinctDirs: (n: number) => `${n} separate dirs`,
    noDescription: '(No description or missing SKILL.md)',
    actionSync: 'Sync',

    // Agent List View
    agentEyebrow: 'AGENT WORKSPACE',
    readonlyTag: '· Read-only',
    filterAgentPlaceholder: 'Filter this agent...',
    sectionActive: (n: number) => `Active Skills (${n})`,
    sectionActiveEmpty: 'No active user skills found in this directory.',
    sectionDisabled: (n: number) => `Disabled (Restorable) (${n})`,
    sectionReadonly: (n: number) => `Built-in & Plugin Skills (${n})`,
    readonlyProtection: 'Read-only',
    badgeBrokenLink: 'Broken Link',
    badgeSymlink: 'Symlink',
    badgePlugin: (name: string) => `Plugin: ${name}`,
    badgeBuiltin: 'Built-in',
    badgeDirectory: 'Directory',
    badgeIssuesCount: (n: number) => `${n} ${n === 1 ? 'issue' : 'issues'}`,
    brokenTargetDesc: (target: string | null) => `Target does not exist: ${target ?? 'unknown'}`,
    filesCount: (n: number) => `${n} ${n === 1 ? 'file' : 'files'}`,
    updatedAt: (date: string) => `Updated ${date}`,
    actionEnable: 'Enable',
    actionDisable: 'Disable',

    // Diagnostics View
    diagEyebrow: 'HEALTH & GOVERNANCE',
    diagTitle: 'Health & Conflict Diagnostics',
    diagSubtitlePrefix:
      'Automatically detects cross-agent version drift, duplicate physical copies, broken symlinks, and frontmatter issues. All archived or removed copies are backed up to ',
    diagSubtitleSuffix: '.',
    diagAllHealthyTitle: 'All local skills look healthy',
    diagAllHealthyDesc: 'No version conflicts, duplicate copies, broken symlinks, or frontmatter errors detected.',
    diagConflictsHeading: (n: number) => `Content Conflicts & Version Drift (${n})`,
    diagConflictsDescPrefix:
      'These skills have multiple physical copies with differing content hashes. Pick a canonical version to consolidate into ',
    diagConflictsDescSuffix: ' and convert the rest into relative symlinks.',
    diagConflictMeta: (copies: number, versions: number) =>
      `${copies} physical copies across ${versions} differing versions`,
    diagUnifySelected: 'Consolidate & Symlink Selected',
    diagUnifying: 'Consolidating...',
    diagPreview: 'Preview',
    diagUpdatedShort: (date: string) => `Updated: ${date}`,
    diagDuplicatesHeading: (n: number) => `Identical Duplicate Copies (${n})`,
    diagDuplicatesDescPrefix:
      'These skills have identical physical copies across multiple agents. Consolidate them into ',
    diagDuplicatesDescSuffix: ' and replace copies with symlinks to prevent future drift.',
    diagDedupeBtn: 'Archive to ~/.agents & Symlink',
    diagIssuesHeading: (n: number) => `Structural & Frontmatter Issues (${n})`,
    diagViewDetail: 'Inspect',
    diagSafeClean: 'Safe Clean',

    // Detail Drawer
    detailLoadingTitle: 'Skill Detail',
    detailLoadingBadge: 'Loading',
    detailReadonly: 'Read-only',
    detailDisabled: 'Disabled',
    detailBrokenLink: 'Broken Link',
    detailSymlinkShared: 'Symlink',
    detailEditBtn: 'Edit SKILL.md',
    detailSyncBtn: 'Sync to Agents',
    detailRemoveLinkBtn: 'Unlink',
    detailSafeDeleteBtn: 'Safe Delete',
    detailTabPreview: 'Preview & Metadata',
    detailTabTopology: (n: number) => `Topology (${n})`,
    detailTabFiles: (n: number) => `Files (${n})`,
    detailLoadingBody: 'Loading skill details...',
    detailDiagAlertTitle: 'Diagnostic Notices',
    detailCopy: 'Copy',
    detailUpdated: (date: string) => `Updated ${date}`,
    detailNoSkillMdPrefix: 'This directory does not contain a readable ',
    detailNoSkillMdSuffix: '.',
    detailSharedNoticeTitle: 'Shared Source: ',
    detailSharedNoticeBody: (count: number, names: string) =>
      `This physical directory is symlinked by ${count} agent(s): ${names}. Edits apply to all linked agents.`,
    detailRelSameSource: 'Same source',
    detailRelSameCopy: 'Identical copy',
    detailRelDiffContent: 'Different content',
    detailEmptyDir: 'Empty directory',
    detailLoadingFile: 'Loading file content...',
    detailTruncated: 'Truncated to first 200KB',
    detailUsageTitle: 'USAGE ACTIVITY',
    detailUsageBuiltinNote: 'Built-in skill — automatically excluded from long-unused filtering.',
    detailUsageLastUsed: 'Last used',
    detailUsageCount: 'Invocations',
    detailUsageCountValue: (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`,
    detailUsageAgents: 'Used in',
    detailUsageBasis: 'Signal source',
    detailUsageBasisLog: 'Local agent session logs',
    detailUsageBasisMtime: 'No log hits (based on install/file time)',
    detailUsageBasisNone: 'No timestamp available',
    detailUsageInstalledAt: 'Installed',
    detailUsageNeverValue: 'Never observed in logs',
    detailUsageIdleDays: (d: number) => (d === 0 ? 'Today' : `${d}d ago`),

    // Editor Modal
    editorTitle: (folder: string) => `Edit ${folder}/SKILL.md`,
    editorSharedWarning: (count: number) =>
      `Shared by ${count} active installations. Saving will update all linked agents.`,
    editorPaneSource: 'SKILL.MD (WITH FRONTMATTER)',
    editorPanePreview: 'LIVE PREVIEW',
    btnCancel: 'Cancel',
    btnSave: 'Save Changes',
    btnSaving: 'Saving...',

    // Sync Modal
    syncTitle: 'Sync Skill to Other Agents',
    syncSubtitle: (folder: string, source: string) => `${folder} · from ${source}`,
    syncModeSymlinkTitle: 'Symlink (Recommended)',
    syncModeSymlinkDesc: 'Creates a relative symbolic link for a single source of truth with zero drift.',
    syncModeCopyTitle: 'Independent Copy',
    syncModeCopyDesc: 'Copies the full folder to target agents when tool-specific edits are needed.',
    syncTargetLabel: 'Select target agent directories',
    syncAlreadyExists: 'Already exists',
    syncOverwriteLabel: 'Overwrite existing entries (replaced directories are backed up to trash)',
    syncSubmitting: 'Syncing...',
    syncSubmit: (n: number) => `Sync to ${n} target${n === 1 ? '' : 's'}`,

    // Sources Modal
    sourcesTitle: 'Scan Sources & Directories',
    sourcesSubtitlePrefix: 'Persisted in ',
    sourcesAddTitle: 'Add a custom scan directory (e.g. project .agents/skills or another tool)',
    sourcesNamePlaceholder: 'Display name',
    sourcesPathPlaceholder: 'Absolute or ~/ path, e.g. ~/my-project/.agents/skills',
    sourcesAdding: 'Adding',
    sourcesAddBtn: 'Add',
    sourcesDetected: 'Detected',
    sourcesMissing: 'Not found',
    sourcesRemoveTooltip: 'Remove custom source',
    sourcesEnabled: 'Enabled',
    sourcesEnable: 'Enable',
    sourcesGroupCustom: (n: number) => `Custom Sources (${n})`,
    sourcesGroupExtraDetected: (n: number) => `Auto-Detected Local Agent Directories (${n})`,
    sourcesGroupCore: (n: number) => `Core Mainstream Sources (${n})`,
    sourcesGroupMissing: (n: number) => `Other Presets (Not Detected Locally) (${n})`,

    // Delete Confirm Modal
    deleteTitleLink: 'Confirm Unlink Symlink',
    deleteTitleDir: 'Confirm Safe Delete',
    deleteIntro: (source: string, isSymlink: boolean) =>
      `You are about to ${isSymlink ? 'remove the symlink from' : 'move the directory out of'} ${source}:`,
    deleteLinkHintPrefix: 'Only this symlink will be removed. The target directory (',
    deleteLinkHintSuffix: ') remains untouched.',
    deleteDirHintPrefix: 'This directory will not be permanently destroyed — it will be moved to ',
    deleteDirHintSuffix: ' as a backup.',
    deleteReverseWarnTitle: 'Reverse symlink references: ',
    deleteReverseWarnBody: (count: number, names: string) =>
      `${count} agent symlink(s) point to this directory: ${names}. Removing it will leave those links broken.`,
    deleteProcessing: 'Processing...',
    deleteConfirmLink: 'Remove Symlink',
    deleteConfirmDir: 'Move to Trash Backup',

    // App / Toasts / Errors
    appConnectErrorTitle: 'Cannot connect to local scanner API',
    appRetry: 'Retry',
    appScanningTitle: 'Scanning local agent skills...',
    appScanningSubtitle: 'Resolving symlinks, frontmatter, and content digests',
    toastEnabled: (name: string) => `Re-enabled ${name}`,
    toastDisabled: (name: string) => `Disabled ${name}`,
    toastOpFailed: 'Operation failed',
    toastSyncDone: (ok: number, skipped: number) =>
      `Sync complete: ${ok} applied${skipped > 0 ? `, ${skipped} skipped` : ''}`,
    toastDedupeDone: (count: number) =>
      `Archived to ~/.agents/skills and converted ${count} copy/copies to symlinks`,
    toastDedupeFailed: 'Consolidation failed',
    toastDeleteLoadFailed: 'Unable to load deletion details',
    toastUnlinked: 'Symlink removed (source untouched)',
    toastTrashed: 'Safely moved to ~/.skill-manager/trash/',
    toastSourceEnabled: 'Source enabled',
    toastSourceDisabled: 'Source hidden',
    toastSourceAdded: (name: string) => `Added source "${name}"`,
    toastSourceRemoved: 'Removed custom source',
    toastSaved: 'Saved SKILL.md',
    toastFinderOpened: 'Revealed directory in Finder',
    toastFinderFailed: 'Unable to open Finder',
    toastCopied: 'Path copied to clipboard',
    toastCopyFailed: 'Copy failed',
    toastFileReadFailed: 'Failed to read file',

    // Official Skill Hub (Explore View)
    exploreEyebrow: 'OFFICIAL SKILL HUB',
    exploreTitle: 'Official Skill Hub',
    exploreSubtitle:
      'Browse official open-source skill repositories from GitHub Copilot, Anthropic (Claude), OpenAI, Google Labs Stitch, plus custom GitHub repos. Preview SKILL.md online and install directly to your local agents.',
    exploreTencentLink: 'Tencent SkillHub',
    exploreTencentTooltip: 'Open Tencent SkillHub website in a new tab',
    exploreAddRepoBtn: 'Add GitHub Repo',
    exploreRefreshBtn: 'Refresh',
    exploreRefreshingBtn: 'Refreshing...',
    exploreVendorAll: (n: number) => `All (${n})`,
    exploreVendorGithub: 'GitHub Copilot',
    exploreVendorAnthropic: 'Anthropic (Claude)',
    exploreVendorOpenai: 'OpenAI',
    exploreVendorGoogle: 'Google Labs Stitch',
    exploreVendorCustom: 'Custom Repos',
    exploreAllSubRepos: (n: number) => `All Repos (${n})`,
    exploreSearchPlaceholder: 'Search remote skill name, description, category, or repo...',
    exploreFilterAll: 'All',
    exploreFilterUninstalled: 'Not Installed',
    exploreFilterInstalled: 'Installed',
    exploreShowingCount: (shown: number, total: number) => `Showing ${shown} of ${total} skills`,
    exploreShowMore: (remaining: number) => `Show more (${remaining} remaining)`,
    exploreCachedBadge: 'Cached',
    exploreLiveBadge: 'Live',
    exploreArchivedBadge: 'Archive',
    exploreCustomBadge: 'Custom',
    exploreRemoveCustomRepo: 'Remove custom repo',
    exploreOpenRepo: 'Open repo',
    exploreInstalledBadge: 'Installed',
    exploreInstalledWithAgents: (agents: string) => `Installed · ${agents}`,
    exploreInstallBtn: 'Install',
    exploreReinstallBtn: 'Reinstall',
    exploreLoadingTitle: 'Fetching official skill repositories...',
    exploreLoadingDesc:
      'First fetch indexes via GitHub Git Trees API and caches locally for 6 hours',
    explorePartialErrorTitle: 'Some repositories failed to load',
    exploreEmptyTitle: 'No matching remote skills',
    exploreEmptyDesc: 'Try clearing your search query, switching vendors, or refreshing the index.',
    exploreNoDescription: '(No description — click to inspect SKILL.md)',
    exploreTokenHintAuth: 'GitHub token detected (higher rate limit)',
    exploreTokenHintAnon: 'Anonymous mode (60 req/hr · 6h local cache active)',
    exploreCatalogUpdated: (time: string) => `Indexed ${time}`,

    // Remote Skill Drawer
    remoteDrawerTitleFallback: 'Remote Skill Preview',
    remoteDrawerInstallBtn: 'Install Locally',
    remoteDrawerReinstallBtn: 'Reinstall / Sync',
    remoteDrawerOpenGithub: 'Open on GitHub',
    remoteDrawerTabPreview: 'Preview & Metadata',
    remoteDrawerTabFiles: (n: number) => `Files (${n})`,
    remoteDrawerLoading: 'Fetching SKILL.md and file list from GitHub...',
    remoteDrawerSourceLabel: 'GITHUB REPOSITORY',
    remoteDrawerBranchLabel: 'Branch',
    remoteDrawerPathLabel: 'Path',
    remoteDrawerInstalledBannerTitle: 'Installed locally:',
    remoteDrawerInstalledBannerBody: (agents: string) =>
      `Found in ${agents}. Click above to reinstall or symlink to additional agents.`,
    remoteDrawerInstalledBannerGeneric:
      'A skill with this folder name is already installed locally. Click above to reinstall or sync to other agents.',
    remoteDrawerFrontmatter: 'FRONTMATTER',
    remoteDrawerFilesHint: 'Click any file to preview its remote source:',
    remoteDrawerNoFiles: 'No files listed',
    remoteDrawerLoadingFile: 'Loading remote file content...',
    remoteDrawerRetry: 'Retry',
    remoteDrawerNoBody: 'This SKILL.md has no markdown body content.',

    // Install Remote Modal
    installModalTitle: 'Install Remote Skill Locally',
    installModalSubtitle: (repo: string, folder: string) => `${folder} · from ${repo}`,
    installModalDestLabel: 'Destination directory',
    installModalDestHubTag: 'Recommended Hub',
    installModalLinksLabel: 'Auto-symlink to local agents after install',
    installModalLinksHint:
      'Creates relative symlinks pointing to the destination directory for a single source of truth with zero drift.',
    installModalNoAgents: 'No other writable local agent directories available',
    installModalAlreadyExists: 'Already exists',
    installModalOverwriteLabel:
      'Overwrite existing directory with same name (previous copy is backed up to ~/.skill-manager/trash/)',
    installModalSubmitting: 'Downloading & installing...',
    installModalSubmit: (linkCount: number) =>
      linkCount > 0 ? `Install & Symlink (${linkCount})` : 'Install Locally',
    installModalSelectAll: 'Select all',
    installModalClearAll: 'Clear',

    // Add Remote Repo Modal
    addRepoTitle: 'Add Custom GitHub Skill Repo',
    addRepoSubtitle: 'Add any public GitHub repository containing SKILL.md folders to the hub',
    addRepoInputLabel: 'GitHub Repository URL or owner/repo',
    addRepoInputPlaceholder: 'e.g. owner/repo or https://github.com/owner/repo/tree/main/skills',
    addRepoNameLabel: 'Display Name (Optional)',
    addRepoNamePlaceholder: 'e.g. Team Internal Skills',
    addRepoHint:
      'Supports owner/repo, https://github.com/owner/repo, or https://github.com/owner/repo/tree/<branch>/<subpath>',
    addRepoSubmitting: 'Adding...',
    addRepoSubmit: 'Add to Hub',

    // Explore Toasts
    toastRemoteInstalled: (folder: string, linkCount: number) =>
      linkCount > 0
        ? `Installed ${folder} and symlinked to ${linkCount} agent${linkCount === 1 ? '' : 's'}`
        : `Installed ${folder} locally`,
    toastRemoteRepoAdded: (name: string) => `Added remote repository "${name}"`,
    toastRemoteRepoRemoved: 'Removed custom remote repository',
    toastRemoteRefreshed: 'Official Skill Hub index refreshed',
  },
} as const;

export type TranslationDict = (typeof translations)[Lang];

export function formatDiagnosticIssue(
  issue: DiagnosticIssue,
  inst: SkillInstallation | undefined,
  lang: Lang
): string {
  if (lang === 'zh') return issue.message;

  switch (issue.code) {
    case 'broken_symlink':
      return `Broken symlink (target not found: ${inst?.symlinkTarget ?? 'unknown'})`;
    case 'missing_skill_md':
      return 'Missing SKILL.md file in directory';
    case 'missing_frontmatter':
      return 'SKILL.md is missing YAML frontmatter (some agents such as Antigravity may ignore it)';
    case 'missing_description':
      return 'Frontmatter is missing a description field for agent skill discovery';
    case 'name_mismatch': {
      const fmName = typeof inst?.frontmatter.name === 'string' ? inst.frontmatter.name : '';
      const folder = inst?.folderName ?? issue.skillKey;
      return fmName
        ? `Frontmatter name ("${fmName}") does not match directory name ("${folder}")`
        : 'Frontmatter name does not match directory name';
    }
    case 'invalid_frontmatter':
      return issue.message.replace(/^YAML Frontmatter 解析失败：/, 'Invalid YAML frontmatter: ');
    case 'duplicate_identical':
      return 'Multiple identical physical copies found — can be consolidated into ~/.agents/skills with symlinks';
    case 'conflict_diverged':
      return 'Multiple physical copies with differing content hashes (version drift)';
    default:
      return issue.message;
  }
}
