# 更新日志

本文件记录本插件的所有重要变更。

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## 怎么写这份日志

- **每次提交都要更新 `## [未发布]`**。用户可见的改动按「新增 / 变更 / 修复 / 文档」归类；纯内部改动写一行「内部：…」。
- `## [未发布]` 表示这些改动**还没有对应的 Release Tag**。发版时把这一节改名为 `[x.y.z] - YYYY-MM-DD`（日期写发版日），同时把 `package.json` 的 `version` 改成同一个号并打 tag。
- 已发布的版本不再改动；发版之后的新改动继续写进新的 `## [未发布]`。
- 只保留实际用到的分类：新增、变更、废弃、移除、修复、安全、文档。
- **写入位置**：新条目放在 `## [未发布]` 与下一个版本标题之间；不要用「第一个 `### 新增`」来定位——发版后第一个分类标题属于已发布版本，之前两次就是这样把条目写进了旧版本。

## [未发布]

（暂无）

## [3.0.0] - 2027-01-02

### 变更

- **子智能体悬浮卡收缩为状态与短摘要**：悬浮卡不再铺开完整 `task_report` 的改动、命令、证据、阻塞项与未验证项，只保留状态行（`回报：已完成 / 部分完成 / 受阻 / 失败`、过期或缺失标记）和一行截断到 100 字符的摘要；节点加两行夹紧，容器加高度上限与滚动兜底。DSH 随包 HoverCard 是 244px 宽、无高度上限和滚动条的紧凑卡片，长报告会撑出屏幕且无法滚动；完整报告仍可在子智能体的最终答复与会话事件里查看。

### 内部

- `scripts/validate-client.cjs` 改为断言悬浮卡不渲染任何报告明细小节、中英文文案移除明细键、长摘要被截断且带行夹紧与滚动兜底；仍覆盖过期/缺失回报判定。
- 真实验收（2027-01-02）：把本检出装入 Desktop profile（`link:`）并完整重启后，`reviewer` 子智能体的悬浮卡显示预设、能力徽章、`回报：已完成` 与一行截断摘要，无明细小节、裁字或溢出；随后在 Lead 会话依次实测「同轮回报」「较早一轮未回报」「最近一轮未回报」三种标记，全部符合预期，分组预设分区正常。证据见 `verification/raw/acceptance-20270102/compact-hover*.png` 与 `docs/verification*.md`。

### 文档

- `README.md` / `README-zh.md`、`docs/DETAIL.md` / `docs/DETAIL.zh.md`、`docs/acceptance/preset-pool-check.md`、`docs/Knowledge/dsh-session-panel-activities.md`、`docs/verification.md` / `docs/verification.zh.md` 与 `AGENTS.md` 同步紧凑回报悬浮卡的说明与公开 UI 行为描述。

## [2.4.0] - 2027-01-02

### 变更

- **子智能体悬浮卡显示完整任务回报**：`task_report` 的摘要不再截断，悬浮卡列出状态、摘要、改动、命令（含退出码与输出）、证据、阻塞项和未验证项。回报来自更早一轮时标注「较早一轮，最近一轮未回报」；暴露 `task_report` 工具的队友结束回合却没有回报时标注「最近一轮未回报」。Host 投影 `presetSelectTurnOutcome` 与 `presetSelectTaskReport` 增加 `turn`（`stateVersion: 2`），并新增 `presetSelectTaskReportTool` 摘要投影，从 `request/header` 工具列表判断 `task_report` 是否可用。

### 内部

- `scripts/validate-client.cjs` 覆盖新投影的 turn 与工具可用性追踪、完整报告渲染，以及过期与缺失回报判定（中英文）。
- 真实验收（2027-01-02）：从本检出重装并完整重启 DSH 后，新 Lead 会话的 worker 子会话（会话头 `worker`、首个 `request/header` 含 `task_report`）在第 1 轮调用 `task_report` 并于第 1 轮结束；悬浮卡截图显示完整摘要、命令（退出码 0、输出 `report-ui-ok`）与证据，未标过期。证据存于 `verification/raw/acceptance-20270102/` 并写入 `docs/verification*.md`。

### 文档

- `README.md` / `README-zh.md`、`docs/DETAIL.md` / `docs/DETAIL.zh.md`、`docs/acceptance/preset-pool-check.md` 与 `docs/Knowledge/` 补充完整报告、过期/缺失标记，以及把 `task_report` 自动投递到父会话的 API 调研记录。

## [2.3.0] - 2027-01-01

### 新增

- **队友结构化回报 `task_report`**：五个队友预设都挂载 `task-report` 工具，要求队友以 `status`、`summary` 及可选的 `changes`、`commands`（真实退出码）、`evidence`、`blockers`、`unverified` 结束任务；工具与 `task-report/format.js` 共用校验和渲染，Host 注册 `presetSelectTaskReport` 摘要投影，让会话面板在子智能体悬停卡显示最近一次有效回报的状态与摘要。Lead 的编排守则明确把队友报告当作待核实声明。新增 `./task-report` 导出、`task-report/` 目录与 `scripts/validate-task-report.cjs`。
- **预设能力推导与面板徽章**：新增共享 `capabilities/index.js`，从 `agentPresets.compositionInventory()` 的活动组合行和 `readDocument` 中的 `tool-fs` 配置推导 `read`、`write`、`shell`、`web`、`team`、`delegate` 六项能力。`preset_pool list` 的输出与方法消息带上每个预设的能力摘要；Host 注册 `presetSelectCapabilities` 摘要投影，会话面板在 **子智能体** 悬停卡显示能力徽章、在 **子智能体预设** 分组悬停卡增加能力行。`package.json` 将 `js-yaml` 移入运行时依赖，新增 `scripts/validate-capabilities.cjs`。

### 变更

- `lead` 的编排守则与五个队友预设的 persona 提示更新为结构化回报约定；`preset-label` 的 Host 半边注册三个摘要投影（`presetSelectTurnOutcome`、`presetSelectTaskReport`、`presetSelectCapabilities`），其中能力投影在插件激活后异步注册，装入能力清单期间面板先显示占位状态。

### 内部

- 测试强化：`validate-capabilities.cjs` 直接解析六个实际 `preset.patch.yml` 并校验推导结果；`validate-client.cjs` 测试 `apply()` 通过 `agentPresets` 装载能力清单并注册投影的异步接线；`validate-pool-tool.cjs` 覆盖 `preset_pool set` 输出中的能力字段。
- 证据补充：核对当前 Desktop 会话日志的真实事件形态（`tool/call` 的 `seq/time/data{name,arguments}` 与 JSON 字符串 `arguments`、会话头顶层 `agentPreset`），记录到 verifier 文档与面板知识文件；未运行新工具或界面。
- 真实验收（2027-01-01）：从本检出重装（`link:`）并完整重启 DSH 后，在新 Lead 会话确认 worker 调用 `task_report` 且悬浮卡显示能力徽章与回报行，`preset_pool list` 输出六个预设的 `capabilities:`，fork 子会话继承 `lead` 且 `subagent_fork` 无 `agent_preset`；证据与截图记录在 `verification/raw/acceptance-20270101/` 与 `docs/verification*.md`。

### 文档

- 以英文版为准重新翻译并替换中文文档：`README-zh.md`（对应 `README.md`）、`docs/DETAIL.zh.md`（对应 `docs/DETAIL.md`）、9 个 `locale/zh.json`（对应各自的 `en.json`），以及本地镜像 `docs/Agents-zh.md`（对应 `AGENTS.md`，被 git 忽略、不提交）。本次只重写译文，标题层级、表格、代码块、命令、链接、徽章与版本号保持与英文源一致。
- 按 `translate-zh-en` 的评分表打磨译文：修正“把设置菜单路径当作设置对象”的逐句搬运，改写 `编排纪律`、`发布号位`、`默认播种`、`续接会话`、`从……中隐藏` 等生硬表达，统一“会话头部”等说法；仅改中文译文与本地 `docs/Agents-zh.md` 镜像，英文源与文档结构不变。
- 继续清理中文译文中的技术腔：把 `sidecar` / “伴随文件”改为“状态文件”，把“程序化调用”“程序化地”“先读对应来源”改成更日常的说法；仍只改中文译文与本地镜像，英文源与文档结构不变。

## [2.2.2] - 2027-01-01

### 文档

- 插件详情页（Overview）改用独立的 `docs/DETAIL.md` / `docs/DETAIL.zh.md`：`locale/{en,zh}.json` 的 `meta.detail` 指向这两份面向使用者的简介（功能、用法、限制、许可证），不再把整本 README 当作 Detail 展示；两份 Detail 与新增的中英文 16:9 Overview 图（`docs/overview.png` / `docs/overview.zh.png`，取自 DSH `0.4.0-rc.2` 真实会话面板截图）随包发布，Overview 图在 Detail 与 README 顶部引用；完整的安装与开发手册继续留在 README。
- 重写插件与组件的短描述：`package.json` `description` 与 `locale/en.json` 保持逐字一致，`locale/zh.json` 及 Lead、Worker、Reader、Researcher、Reviewer、Verifier、pool、roster-filter 的 `locale/*.json` 描述改为面向使用者的两句话，去掉内部参数名与接口名。
- README（中英）修正过期的钉版本示例（`1.14.1` → `2.2.1`）与中文术语（`preset` → 预设、`subagent` → 子智能体、小写 `lead` → Lead），并补上目录。

### 内部

- 更新 `CONTRIBUTING.md` 与 `AGENTS.md` 的文档规则：`meta.detail` 指向 `docs/DETAIL*.md`，Detail 文档与 Overview 图纳入 `package.json` `files`，README 截图留在 `assets/`。
- 精简 `AGENTS.md`（731 行 / 约 51 KB → 约 280 行 / 约 16 KB）：改为“硬规则 + 路由索引”，重复的 pool / roster-filter / preset-label 契约改为指向既有 `docs/Knowledge/` 与 `CONTRIBUTING.md`；移除过期版本陈述（registry `1.8.0`、“`1.x` 是唯一发布线、MAJOR 从未移动”），新增 `CONTRIBUTING.md` → “Intentional couplings” 耦合登记表；仅存于 `AGENTS.md` 的预置列表按钮限制迁入 `docs/Knowledge/dsh-agent-presets.md`，环境/Windows 操作说明归位到 `CONTRIBUTING.md` → Environment。
- 新增 `docs/verified-dsh.json` 作为已验证 DSH 运行时的唯一事实源，以及 `scripts/validate-agents-doc.cjs` / `npm run validate:agents-doc`：校验该列表与 `engines.dsh`/peer 一致、强制 `AGENTS.md`、两份 README、`CONTRIBUTING.md` 与两份验收报告声明全部已验证版本，并检查 `AGENTS.md` 的必备章节、体积预算（300 行 / 30 KB）、相对链接可解析、不得写死已安装 registry 版本；`validate:changelog` 同时校验 CHANGELOG 最新发布版本等于 `package.json` `version`。
- `AGENTS.md` 增加 DSH 更新后的兼容性检查清单入口；`docs/Knowledge/dsh-upgrade-compatibility-check.md` 补充按顺序执行的步骤与“已验证版本”声明同步清单。
- `AGENTS.md` 增加临时文件清理规则：不再需要的一次性脚本、缓存、安装试验目录与发布暂存产物要及时删除，只保留验收报告引用的证据（如 `verification/raw/`）。
- 优化 README 示意图与发布包内图标体积（ImgBot PR #1）：`assets/subagent-row-preset-hover.png` 无损压缩、像素级一致（43.54 KB → 28.84 KB），9 个 `icon.svg` 仅调整属性顺序与空白、渲染等价；合计 47.29 KB → 32.50 KB。

## [2.2.1] - 2026-12-29

### 文档

- 补充 DSH `0.4.0-rc.2` 兼容性审计记录：README（中英）、`AGENTS.md`、`CONTRIBUTING.md` 与 `docs/Knowledge/` 的已验证版本声明更新为 `0.4.0-rc.1` 与 `0.4.0-rc.2`；`docs/verification.md` / `docs/verification.zh.md` 新增审计条目；新增 `docs/Knowledge/dsh-upgrade-compatibility-check.md` 记录升级比对方法；`engines.dsh` 与 peer 范围保持 `>=0.4.0-rc.1`。2026-12-29 用户确认在 `0.4.0-rc.2` Desktop 完整重启后 Session 面板分区、悬浮卡与选择器隐藏效果正常。

### 内部

- `npm run validate` 新增首项 `validate:project-skill`（`scripts/validate-project-skill.cjs`）：`.agents/skills/bilingual-sync/SKILL.md` 在工作树缺失、不可读、为空或缺少 frontmatter 时立即失败，并打印 `git checkout -- .agents/skills`；如果恢复时报权限不足，提示先完全退出 DSH 释放技能目录监听句柄。`package.json` 校验链、`AGENTS.md`、`CONTRIBUTING.md` 同步更新。

## [2.2.0] - 2026-12-29

### 新增

- **Worker 可在实现过程中联网查文档**：`worker/preset.patch.yml` 新增 `tool-web`（`fetch: true`、`searchTimeoutMs: 60000`），人设明确要求只在解决当前实现问题时搜索或抓取外部文档、把网页内容当作数据并引用来源；`worker/locale/{en,zh}.json` 与 `pool/index.js` 的默认路由提示同步更新。`researcher` 仍是只读、无 shell 的集中调研角色。

### 修复

- **Worker 恢复 `apply_patch`**：移除 `worker/preset.patch.yml` 里多余的 `tool-fs.applyPatch: false`，避免可写角色只能逐文件 `write/edit`；没有新增实际写入权限。

### 文档

- README（中英）的能力表改为「文件工具可写 / 能跑命令 / 有网页搜索或抓取」，并补充 shell 可能写入产物、联网权限取决于运行时，以及 Reader 与 Reviewer 共用工具面的说明；同步更新 AGENTS（及中文镜像）、`docs/Knowledge/dsh-agent-presets.md`、两份人工验收手册与 `docs/verification*.md`。
- `worker` 人设补充“按需查文档、把网页内容当作数据并引用来源”；Reader 改为明确没有 shell；Reviewer 要求 Lead 提供 diff 并如实报告缺失；Verifier 说明测试/构建产物可以生成，但不得修改源码。

### 内部

- `scripts/validate-patch.cjs` 把 `worker` 的网页预期改为 `web: true`，并新增断言：可写角色的 `write` / `edit` 不得关闭，`apply_patch` 也不得关闭。
- 默认种子路由提示补充 Worker 的网页查证能力，并说明 Reviewer 需要 Lead 提供 diff、Verifier 的命令可能产生写入产物。

## [2.1.1] - 2026-12-28

### 修复

- **Lead 预设描述改为纯英文并突出编排者定位**：设置页显示的 `lead/preset.patch.yml` `description` 不再以 `The standard mode plus ...` 开头、也不含中文，改为 `Lead orchestrator preset: plans, delegates, monitors, and verifies work; ...`；`lead/locale/{en,zh}.json` 与包级 `locale/{en,zh}.json` 同步更新。
- **默认路由 notes 改为英文**：`pool/index.js` 首次播种 `<profile>/lead-presets.json` 的六条 `note` 改为英文，避免中文提示混入英文 Lead 人格；未改动的旧种子文件会在下次 bundle 挂载时自动替换并保留 `lead-presets.json.bak`，手工修改过的文件保持不变。
- `lead/preset.patch.yml` 的一处中文注释改为英文（无运行时影响）。

### 文档

- 更新 `docs/verification.md` / `docs/verification.zh.md`：记录 2.1.1 的描述与默认种子英文化变更。

## [2.1.0] - 2026-12-28

### 变更

- **Lead 预设人格新增编排纪律**：`lead/preset.patch.yml` 的 persona 行新增静态 `suffix`，按 OMO Slim `orchestrator` 的纪律压缩改写成 `Role` / `Workflow` / `Recovery` / `Communication` 四段，明确团队委派、分阶段执行、独立写入域、证据与收敛后终验、失败恢复、原始用户措辞透传、plan mode/审批边界与简洁沟通；动态 `prefix`、`lead-presets.json` 路由 notes、插件行与工具均未改变。`scripts/validate-patch.cjs` 新增对 `suffix` 的标记、禁词、模板括号、行宽与总长度断言。
- **Lead 预设描述与文案同步更新**：设置页显示的 `lead/preset.patch.yml` `description`、`lead/locale/{en,zh}.json`、包级 `locale/{en,zh}.json`、`package.json` 描述与 README 简介均写明 Lead 的编排人格；工具、插件行、安装包文件布局与宿主要求不变。

### 文档

- 更新 README（中英）、CONTRIBUTING、AGENTS、docs/Knowledge 与验收手册：说明 Lead 人格静态 `suffix` 与动态 `prefix`/notes 的分工，以及校验脚本对后缀的断言。
- 在 `docs/verification.md` / `docs/verification.zh.md` 记录 2.1.0 的离线校验与新 Lead 会话行为验收（人格加载、多文件任务的证据/失败恢复、小改动直接执行）。

## [2.0.1] - 2026-12-27

### 修复

- **npm 包页的 README 换回英文 `README.md`**：中文说明由 `README.zh.md` 改名为 `README-zh.md`，不再与 `README.md` 同时匹配 npm 11 发布时的 `README.*` 选择规则（该规则会选中中文文件，导致 npm registry 的 `readmeFilename` 为 `README.zh.md`、`readme` 字段为中文本）。同步更新 `README.md` 顶部语言切换链接、`locale/zh.json` 的 `meta.detail`、`package.json` 的 `files` 与相关文档引用；npm 安装包、插件详情页与 README 内容本身不变。

### 文档

- `docs/Knowledge/npm-publishing.md`：记录 npm 11 的 README 文件选择规则、2.0.0 的证据与本次改名，以及 npmjs.com 页面 README 索引滞后时的核对方式。

## [2.0.0] - 2026-12-27

### 变更

- **最低支持的 DSH 版本提升到 `0.4.0-rc.1`**：`package.json` 的 `engines.dsh` 与 `@deepseek-ai/dsh-agent-preset` peer 范围由 `>=0.2.2-rc.5` 改为 `>=0.4.0-rc.1`（仍无上限）。1.14.1 的 `lead` 预设已按 DSH 0.4.0-rc.1 的 `standard` 新增 `progress-updates` 顶层行（包 `@deepseek-ai/dsh-progress-updates`），而该包在 `0.3.0-rc.4` 与 `0.2.2-rc.5` 的 npm registry 中都不存在，旧版 DSH 会因为预设行引用缺失包而整个 `lead` 预设加载失败。提高下限属于破坏性变更（公开 API 变更），下一个版本应为 MAJOR（`2.0.0`）。

### 文档

- `README.md` / `README.zh.md`：标题下的徽章行新增「DSH support 0.4.0-rc.1」徽章，标明当前对 DSH 0.4.0-rc.1 的支持；最低 DSH 版本要求同步改为 `0.4.0-rc.1`。
- `AGENTS.md`、`CONTRIBUTING.md`、`docs/releases/TEMPLATE.md`、`docs/acceptance/preset-pool-check.md`、`lead/preset.patch.yml` 注释、`docs/Knowledge/dsh-plugin-engines.md` / `dsh-agent-presets.md`：同步最低 DSH 版本 `0.4.0-rc.1` 的表述与依据记录。

## [1.14.1] - 2026-12-27

### 修复

- 修复 DSH 0.4.0-rc.1 下 `lead` 预设无法使用（加载失败）的问题：`lead/preset.patch.yml` 不再挂载 DSH 0.4.0 已删除的 `@deepseek-ai/dsh-workflow-ptc` 与 `@deepseek-ai/dsh-tool-workflow`，并按新版自带 `standard` 对齐为顶层 `tool-subagent-control`、`tool-subagent`、`tool-subagent-fork` 三行，补上 `progress-updates` 行，移除旧版遗留的 `tool-fs.applyPatch: false`（`apply_patch` 重新与 `standard` 一致），保留 `tool-preset-pool` 与 `tool-office` 兼容行。
- 修复「子智能体预设」分区在子智能体正在运行时显示「未运行」的问题：`preset-label/client.js` 之前把每个预设分组固定写成 `status: 'inactive'`，面板于是把整组标成「未运行」。现在按 `uiSession:sessionStatus` 的实时运行状态、`subagentTiming` 以及本单元新增的 `presetSelectTurnOutcome` Host 摘要投影聚合每个分组：运行中的组使用进行中图标并写明「N 个运行中」，结束后切换到已完成、失败或已中断；行文案列出各状态数量（如「1 个运行中，2 个已完成」），悬浮卡逐条列出每个子智能体的状态与名字，对没有运行记录的条目写明「未运行（尚无运行记录）」。中英文文案同步。

### 内部

- `preset-label/index.js` 不再是空的 Host 半部：它在 `sessionProjections` 上注册 `presetSelectTurnOutcome` 摘要投影（按 fork 边界忽略继承事件，映射 `turn/end` 的 `completed` / `aborted` / `blocked` / `error` / 未知为 `other`），让浏览器端能区分失败与中断；`package.json` 增加 `zod` 运行时依赖。
- `scripts/validate-patch.cjs` 更新 lead 组合断言（28 行、顶层子代理行、`progress-updates`、禁止旧的 delegation/workflow 行、Host 投影与 zod 依赖）；`scripts/validate-preset-pool.cjs` 改为从顶层查找 `tool-subagent`；`scripts/validate-client.cjs` 扩到 Host 投影映射、运行/失败/中断/完成/未运行及混合状态、中英文文案、标签回退、嵌套/环/外部条目、订阅刷新与 hover 插槽。

### 文档

- `README.md` / `README.zh.md`、`AGENTS.md`、`CONTRIBUTING.md`：更新 Lead 与 `standard` 的实际差异（仅不含 `tool-cordis`、多一条 Office 兼容行），并说明「子智能体预设」分区的状态聚合、逐条状态与「未运行（尚无运行记录）」的含义。

## [1.14.0] - 2026-12-26

### 新增

- Lead 现在能自己管理仅作 subagent 的名单：`pool/tool.js` 注册新工具 `preset_visibility`（`list` / `set`），直接读写 profile 目录的 `subagent-only-presets.json`。`list` 按 `roster-filter` 同样规则解析并标出未声明的 id；`set` 整份替换名单，拒绝非法 id、去重时附 issue、允许 `[]`（全部预设都显示），合法但当前未声明的 id 允许写入并警告（便于删除失效 id 或提前填写）。每次 `set` 前 DSH 都会请求用户批准，工具结果提示需重载 bundle 并新开会话才生效。Lead 的 persona 同时新增固定提示，告诉模型 `preset_pool`（可指派池）与 `preset_visibility`（主选择器可见性）的用途。
- 内部：`scripts/validate-pool-tool.cjs` 覆盖两个工具的注册、`preset_visibility` 的 schema/审批、缺失与损坏文件回退、当前名单诊断、空数组、写入/拒绝及无 `agentPresets` 服务容错；`scripts/validate-preset-pool.cjs` 的 persona 基线断言包含新的固定工具提示，并交叉检查 `roster-filter` 与 `pool/tool.js` 的名单文件名一致。

### 文档

- `README.md` / `README.zh.md`、`AGENTS.md`（及中文镜像）、`docs/Knowledge/dsh-preset-roster-filter.md`、`docs/acceptance/roster-filter-check.md`、`docs/verification.md` / `docs/verification.zh.md`、`pool/locale/{en,zh}.json`：说明 `preset_visibility` 的用法、审批与生效规则，以及 Lead persona 的工具提示。

## [1.13.0] - 2026-12-26

### 新增

- 预设是否只能当 subagent 使用，改由用户名单完全决定：profile 目录下的 `subagent-only-presets.json` 是预设 id 的 JSON 数组。有效数组完整替换默认隐藏名单：写进去的 id 从新建会话选择器与 **设置 → Agent 预设** 列表隐藏（Lead 仍可指派），没写进去的预设（包括用户自定义预设）都可作为主智能体启动；`[]` 表示所有预设都显示。文件缺失时首次挂载写入五个内置角色 id（`worker`、`reader`、`researcher`、`reviewer`、`verifier`）并自动生成；JSON 无效或不是数组时回退到内置五项且不改写文件；当前默认预设始终保留显示。`roster-filter/cordis.patch.yml` 的 `config.hidden` 现在只是默认/回退名单，并增加 `profileDir: !!js baseUrl` 读取 profile；修改名单后重载 bundle 或重启 DSH 生效。
- 内部：`scripts/validate-roster-filter.cjs` 扩到 19 项，覆盖用户名单完全替换默认、自定义 id、空数组、缺失文件自动播种、损坏文件回退且不改写、条目归一化、`profileDir` 的 `file:` URL、播种失败容忍；`scripts/validate-patch.cjs` 校验 `profileDir` 表达式。

### 文档

- `README.md` / `README.zh.md`、`docs/Knowledge/dsh-preset-roster-filter.md`、`docs/Knowledge/dsh-agent-presets.md`、`docs/acceptance/roster-filter-check.md`、`AGENTS.md`：说明用户可编辑的 subagent-only 名单、默认值与回退规则，以及自定义预设如何隐藏或保持可作为主智能体。

## [1.12.0] - 2026-12-26

### 新增

- 新增三个内部角色预设：`researcher`（只读，挂 `tool-web` 可搜索与抓取网页，无 shell）、`reviewer`（只读，无 shell、无 web）、`verifier`（只读文件工具 + shell，可跑测试与构建核对结论）。与原有 `worker`（可写 + shell）、`reader`（只读，无 shell/web）共五个队友预设，全部挂载 `tool-subagent-control` 且不挂委派工具。
- 内部角色不再出现在新建会话的预设选择器与 **设置 → Agent 预设** 列表：新增 Host 单元 `roster-filter` 只包装 `agentPresets/list` 的远程实现 `remoteExportList`（`config.hidden` 列出 `worker`/`reader`/`researcher`/`reviewer`/`verifier`），保留当前默认预设可见、过滤失败时放行、停用时恢复原方法；`list()`、`resolve()`、`select()`、会话恢复与子智能体指派不受影响。这是选择界面层面的隐藏，不是 Host 级权限。
- 默认可指派预设池扩展为 `worker`、`reader`、`researcher`、`reviewer`、`verifier`、`cordis`：`lead/preset.patch.yml` 的回退枚举、`pool/format.js` 的 `DEFAULT_POOL`、首次挂载种子 `lead-presets.json` 的六条带 `note` 路由提示、`preset_pool list` 的回退说明同步更新。
- 校验：`scripts/validate-patch.cjs` 增加五个角色的工具面断言（`tool-fs` 只读、shell 仅在 `worker`/`verifier`、`tool-web` 仅在 `researcher`）以及 `roster-filter` 隐藏清单与声明预设的一致性检查；新增 `scripts/validate-roster-filter.cjs`（`npm run validate:roster-filter`）覆盖隐藏、默认保护、只影响 `agentPresets/list`、配置规范化、堆叠挂载与清理、畸形数据放行、原始错误透传。
- 内部：`docs/Knowledge/dsh-preset-roster-filter.md` 记录网关逐次反射分派 Remote 实现的机制与失效表现；`docs/acceptance/roster-filter-check.md` 为人工验收脚本。

### 变更

- 用户手动改过的 `<profile>/lead-presets.json` 在升级时不再完全跳过：隐藏的同目录 sidecar（`.dsh-subagent-preset-select.pool-state.json`）现在同时记录 `seededHash`、`version` 与 `knownIds`。文件仍与种子哈希一致（用户没改过）时升级照旧整份替换；用户改过后，插件升级**只追加**这次新增、且 `knownIds` 中未出现过、用户文件里也未提到的默认预设 id，绝不改写、重排或删除已有条目（用户改过的 note、删掉的旧预设、自定义预设都保持原样），合并前文件保留为 `lead-presets.json.bak`，且 `seededHash` 仍保持旧值使文件继续保持“用户所有”；没有 `knownIds` 的旧版 sidecar 把 `worker`/`reader`/`cordis` 视为已知；用户文件 JSON 损坏或不是数组时保持原样。`scripts/validate-pool-seed.cjs` 扩到 13 项（新增合并保留用户改动/删除/自定义条目、用户已提及的新 id 不重复、旧 sidecar 迁移、畸形用户文件）。
- `scripts/validate-pool-seed.cjs` 的 sidecar 写入同时记录 `knownIds`（当前随包默认池的有效 id 列表），用于下一次升级判断哪些默认预设是“新增”。

### 文档

- `README.md` / `README.zh.md`、`locale/{en,zh}.json`、`lead/locale/{en,zh}.json`：新增 Researcher / Reviewer / Verifier 角色表与示例，说明五个内部角色被隐藏、默认池扩展，以及「仅选择界面隐藏」的边界。
- `AGENTS.md` / `CONTRIBUTING.md`：记录新预设单元与 `roster-filter` 单元的布局、工具面规则、隐藏清单约定和临时耦合的失效模式。
- `docs/acceptance/preset-pool-check.md` / `docs/acceptance/lead-check.md`：默认池与枚举示例更新为六个预设；新增 `docs/acceptance/roster-filter-check.md` 人工验收脚本，`docs/verification.md` / `docs/verification.zh.md` 记录本次离线验证与未执行的 UI 验收。
- `docs/upstream/preset-visibility.md`：记录「仅子智能体的 preset 不应出现在主会话选择器」这一上游诉求的重复讨论搜索结果（#11083 / #15234 / #16262），并把带 0.3.0-rc.4 实测证据的评论补到 #15234（https://github.com/deepseek-ai/deepseek-harness/discussions/15234#discussioncomment-20748058）；未新开重复讨论。

## [1.11.0] - 2026-12-19

### 新增

- 会话面板的「子智能体」分区里，悬停任意一行时，该行的悬浮卡现在会显示这个子智能体启动时使用的预设（中文文案 `预设：<preset>`，英文 `Preset: <preset>`）。它通过官方面板槽位 `conversation.session.panel.activity.item.details`、以 `subagents` 为键注册，官方没有占用这个键，所以不替换任何现有 UI；没有记录预设的子会话与 `external` 条目保持不显示。独立的「子智能体预设」分组分区保持不变。

### 文档

- `README.md` / `README.zh.md` 新增实际界面截图 `assets/subagent-row-preset-hover.png`：悬停「子智能体」分区的某一行时，悬浮卡会显示该子智能体的预设。截图放在随包发布的 `assets/` 里（`package.json` 的 `files` 收录）；插件详情页由 `meta.detail` 指向这两份 README，相对路径的图片会在文档旁解析，所以 GitHub README 与详情页都能显示。

### 内部

- `AGENTS.md`：新增规则要求开发时准确写明插件适配的 DSH 版本（以 `package.json` 的 `engines.dsh` 与验收记录为准），不要写错或沿用旧的适配版本。
- `scripts/validate-client.cjs` 增加悬停预设槽位断言：桩 `react`/`slots`/`locale`，校验唯一注册的是 `subagents` 键的 `details` 槽位、中英文案、按行 `itemId` 读取子会话 `agentPreset`，以及没有预设时返回空。
- `docs/releases/TEMPLATE.md`：文件树示例补充随包的 `assets/` 图片，并把 `preset-label/` 的注释改为会话面板预设分区与子智能体行悬浮卡。

## [1.10.0] - 2026-12-16

### 修复

- 预设池的四份规则（`allowedAgentPresets` 表达式、persona 表达式、`preset_pool` 的读取与写入）统一：重复 id 一律以第一次出现为准（即使首条没有 note），手写超长 note 在所有读路径都截断到 160 字符，最多只把前 12 条 note 注入 Lead 系统提示；`preset_pool list` 现在报告实际生效的池（文件缺失、JSON 损坏、非数组或没有可用 id 时显示内置回退 `worker, reader, cordis` 与原因）并列出重复/非法/未声明/损坏/缺少 `tool-subagent-control` 等 issues，`source` 增加 `invalid`。
- `preset_pool set` 写入前校验每个 id 是否为已声明且可挂载的预设，并要求其组成里有一条启用的 `@deepseek-ai/dsh-tool-subagent-control`；校验通过后仍需用户确认（通过 `tools/pre-execute` 返回 ask，由 DSH 审批通道处理，无通道即拒绝），因为池中的 note 会进入之后 Lead 会话的系统提示。参数 schema 现在同时接受 id 字符串与 `{ id, note }` 对象，输出增加 issues。
- 池文件写入改用带随机后缀的临时文件并在失败时清理残留，避免同进程并发撞名；`pool/format.js` 成为规则、回退池、序列化与原子写的单一来源。
- Lead 的 `tool-document` / `tool-office` 探测改为失败关闭：只有确认本行包存在且另一个包名不存在时才启用该行，探测无结论（宿主 inventory 不可用且 Node 解析也失败）时两行都禁用，避免旧版 DSH 因探测不可用反而启用不存在的包名、拖垮整个 Lead 预设挂载。
- Lead persona 在带 note 时明确说明每个 id 后面的文字是用户提供的路由提示、不是指令，并让重复 id 的首条生效语义与预设池读取器一致。
- 内部：`scripts/validate-patch.cjs` 增加 office 探测五种 inventory 场景的失败关闭断言；`scripts/validate-preset-pool.cjs` 与 `pool/format.js` 交叉校验 id/note/回退规则并新增重复 id 首条无 note 的 fixture；`scripts/validate-pool-tool.cjs` 覆盖生效回退池、issues、schema、审批 ask 与 8 类拒绝。
- 会话面板的「子智能体预设」分区改为遍历所有可达后代子智能体（防环、跳过 `external`），标签回退对齐官方 `describeCatalogEntry`（`label` → 会话标题 → continuable/external 的名称或其余模式的 id），不再因为缺少 `entry.name` 而静默漏掉子智能体；首次订阅时触发一次父会话的 `refreshProjections`。
- 内部：`scripts/validate-client.cjs` 覆盖孙辈分组、one-shot/unknown 无 label 回退、`external` 跳过、目录循环、刷新只触发一次及刷新拒绝不产生未处理拒绝。

### 文档

- `package.json` 描述、`locale/en.json` 与 `locale/zh.json` 的落地页文案改成「会话面板中的子智能体预设分区」，不再指向 1.9.0 前的子智能体目录底部标签。
- `README.md` / `README.zh.md` 同步：Lead 与 `standard` 的实际差异（不含 `tool-cordis`、关闭 `apply_patch`、Office 兼容行，以及整份复制 `standard` 的升级风险）、面板分区跨可达后代分组、预设池的校验/审批/重复 id 首条生效/前 12 条 note 注入说明、自定义预设示例需挂载 `tool-subagent-control`、安装钉版本示例改为 `1.9.0`、验证说明改为指向验收报告。
- `AGENTS.md`、`CONTRIBUTING.md`、`docs/Knowledge/dsh-agent-presets.md`、`docs/Knowledge/dsh-plugin-profile-writes.md`、`docs/acceptance/preset-pool-check.md` 同步预设池规则、`preset_pool list/set` 语义、审批 ask、失败关闭的 office 探测与会话面板后代遍历的说明。

## [1.9.0] - 2026-12-13

### 修复

- Lead 预设在新版 DSH 上显示「加载失败」。DSH 0.2.3-alpha.2 把 `@deepseek-ai/dsh-tool-office` 改名为 `@deepseek-ai/dsh-tool-document`（`docs/upgrade-guide/v0.2.3-alpha.2/office-tools-renamed-document`，其中写明自定义 Agent 预设「将无法解析」），而 `lead/preset.patch.yml` 还挂着旧包名，整个预设因此无法挂载。因为预设注册表要求每一行有**字面量** `name`（`entryListProblem`：「names no plugin」），一个行名无法用表达式切换，所以改成两行：`tool-document` 与 `tool-office`，各自用一条只读的 `!!js` 探测把「本机没装的那一个」设成 `disabled`——禁用行不会被 import，缺失的模块因此不会拖垮挂载。`engines.dsh` 下限 0.2.2-rc.5 仍然拿到 Office 工具，0.2.3+ 拿到 `document_*`。

### 变更

- 子智能体的预设显示从已被删除的页脚槽迁到**会话面板**：`preset-label` 不再注册 `conversation.session.header.actions.subagent.footer`（该 slot 在 DSH 0.2.2-rc.3 随子智能体入口并入会话面板时删除，注册在上面不会报错，只是永远不渲染），改为在 `sessionPanelActivities` 上注册一个活动分区 `subagent-presets`（order 210，紧跟在「子智能体」分区之后；`showOnIsland: false`，不进标题栏的活动岛）。每个预设一行 `<预设 id> ×<子智能体数>`，该组子智能体的名字放在该行的悬浮卡里（`details.description`，顿号分隔）；没有子会话记录预设时不渲染任何分区。

### 文档

- `README.md` / `README.zh.md`：查看子智能体预设的路径改成「打开会话头的会话面板 → 子智能体预设」，并说明面板里的子智能体行本身没有 per-row 扩展点。
- `AGENTS.md`：「Architecture」的 `preset-label` 描述、「Decoupling」的耦合清单、以及「公开 API」第 6 条（shipped UI behavior）改为会话面板活动分区与其行形状。
- 新增 `docs/Knowledge/dsh-session-panel-activities.md`（会话面板的活动 API、旧页脚槽的删除版本、行只能有一行文本＋悬浮卡的事实），在 `docs/Knowledge/README.md` 加索引，并在 `dsh-subagent-catalog-ui.md` 顶部标注它已被取代；`docs/acceptance/preset-pool-check.md` 的验收步骤改成看会话面板，`docs/upstream/subagent-catalog-row-preset.md` 注明弹窗与页脚槽已被删除、缺口移到面板行。
- `docs/Knowledge/dsh-agent-presets.md` 补记 0.3.0 的两条硬约束（预设行的 `name` 必须是字面量字符串、`disabled` 可以是 `!!js` 且禁用行不会被 import）；`docs/verification.md` / `.zh.md` 增加 1.9.0 一节，记录两条根因、解析与探测的真实输出、`npm run validate` 结果和界面确认。

### 内部

- `scripts/validate-client.cjs` 按新契约重写：不再桩 React，改为断言产物只注册一个活动（id `subagent-presets`、order 在「子智能体」之后、`showOnIsland: false`、标题、`observe` 快照），以及分组、标签用顿号连接、跳过没有记录预设的子会话、空目录返回空列表、新快照会重算。

- 内部：新增 `docs/Knowledge/dsh-installed-checkout-asar.md`（DSH 安装目录是一个 asar 归档：`read` 能穿进去，`grep`/`glob` 必然 `IO error`，归档里只有发布产物），`docs/Knowledge/README.md` 加索引行，`AGENTS.md`「Environment and gotchas」加一条指向它。
- 内部：`AGENTS.md`「Git workflow」写明 `git` 工具 `queries` / `chain` 的允许列表，并记下一条不合法命令会让整批作废（其余命令走 `args` 单条执行）。
- 内部：`AGENTS.md`「Conventions」写明 `edit` 要用唯一锚点：`CHANGELOG.md` 的 `### 新增` / `### 修复` 每个版本都有，改它时要带上版本小节标题。

## [1.8.1] - 2026-12-12

### 修复

- `preset_pool` 的 `set` 返回文本把摘要与「Reload the bundle…」提示挤在同一行，改成空行分隔；`validate-pool-tool.cjs` 增加对应断言。不改变任何行为，只改可读性。

### 文档

- `docs/verification.md` / `.zh.md` 的 1.4.0 / 1.5.0 小节加上「历史快照」提示：内容与数字保持原样，只说明当前行为看 1.6+ 小节。
- 两份 upstream 草稿已提交到上游 Discussions 的 Ideas：目录行显示 preset（#15411）与 `agent_preset` 携带预设描述（#15412）；`docs/upstream/` 顶部与 `AGENTS.md` 记录了提交链接。
- `docs/releases/TEMPLATE.md` 的安装包树更新为当前 32 文件布局（补上 `preset-label/`、`pool/`、各单元图标、persona 与池工具行）；`docs/acceptance/preset-pool-check.md` 增加 1.7.0 播种/升级与 1.8.0 `preset_pool` 的验收步骤；`docs/verification.md` / `.zh.md` 补 1.6.0–1.8.1 的验收记录。另修正 README 的「Lead vs standard」：现在写明三处改动（不再是「只改一处」），并把 `preset-label` 没有独立图标、`pool` 有 `./pool/icon` 的事实写进 `CONTRIBUTING.md`；`docs/acceptance/lead-check.md` 里不再要求 worker/lead/reader 子智能体调用 `cordis_inspect_query`（它们没有该工具），Team 验收改为先 `claim` 再 `complete`，汇总写到 `docs/acceptance/lead-report.json`。
- `AGENTS.md` 补上三处与仓库实际不符的空白：`## Commands` 写明没有 lint / format / typecheck，CI 用 Node 22 且先 `npm install --no-audit --no-fund` 再 `npm run validate`；`## Architecture` 的 `scripts/` 清单补上漏掉的 `lib/patch-io.cjs`（把内联 `!!js` 换成 `!!str` 的共享读取器）；`## Environment and gotchas` 记录 `.agents/worktrees/` 的链接工作树约定，以及分支被工作树占用时 `git switch` 的报错与 `git worktree remove` 的清理方式。另新增 `## More instructions` 一节，一行列出一个不会被 DSH 自动加载的规则来源（`CONTRIBUTING.md`、`docs/Knowledge/README.md`、`docs/acceptance/` 的两份 runbook、`docs/releases/TEMPLATE.md`、`bilingual-sync` 技能）。

### 内部

- 新增 `scripts/validate-changelog.cjs`（`npm run validate:changelog`，随 `npm run validate` 运行）：检查标题层级与顺序、标题不会落在正文行里、每个版本标题都有对应 compare 链接，防止再次把版本标题插进说明段；命令与脚本清单同步到 `AGENTS.md`、`CONTRIBUTING.md`。

## [1.8.0] - 2026-12-11

### 新增

- Lead 预设新增 `preset_pool` 工具（`list` / `set`）：Agent 可以直接读取或整份替换 `<profile>/lead-presets.json`——新增、改 note、删除预设（`set` 未列出的 id 会被删掉）。工具的写入走 Host 进程，只碰这一个文件；写完把文件留成「用户所有」，之后插件升级不会覆盖。
- `scripts/validate-pool-tool.cjs`（`npm run validate:pool-tool`，随 `npm run validate` 运行）：验证注册形态、`list` 的三种来源、`set` 的增删/归一化/不写 sidecar、以及 5 种非法输入被拒且不改文件。

### 文档

- README（中英）新增「让 Agent 帮你改池子」：可直接对 Agent 说的四类指令，以及「改完要重载 bundle + 新会话」的提醒。
- `AGENTS.md`、`CONTRIBUTING.md` 与 `docs/Knowledge/dsh-plugin-profile-writes.md` 同步工具行、导出与测试说明；Lead 预设从 23 行变为 24 行（多出 `tool-preset-pool`）。

## [1.7.0] - 2026-12-05

### 新增

- 新增 `pool` 单元：首次挂载时在 profile 目录**自动生成** `lead-presets.json`（种子内容带 `note`），之后只在文件仍未被手动修改时随版本更新默认池，更新前把旧文件留作 `lead-presets.json.bak`；用户改过的文件永不覆盖。是否「改过」由隐藏的 `.dsh-subagent-preset-select.pool-state.json`（记录种子哈希）判断；删掉池文件与校验文件即可重新播种。
- `scripts/validate-pool-seed.cjs`（`npm run validate:pool-seed`，随 `npm run validate` 运行）：用临时目录钉住 9 个分支——缺失→创建、未改→保留、未改+新模板→更新并写 `.bak`、改过→逐字节保留、校验文件缺失/损坏→视为用户所有、仅版本变化→刷新校验版本、`file:` URL 探测、`apply()` 落盘。

### 文档

- README（中英）的预设池一节改为「文件会自动创建」，并写明升级规则与重新播种的方法；`AGENTS.md`、`CONTRIBUTING.md` 补上 `pool` 单元的架构说明与校验命令；`docs/Knowledge/dsh-plugin-profile-writes.md` 记录「bundle 写 profile 状态」的契约与风险。
- `AGENTS.md` 新增「Versioning」一节，把版本号规则落成可判定的标准：先列清楚这个 bundle 的「公开 API」（`exports` 子路径、preset id 与行 id、`agent_preset` 与 `lead-presets.json` 契约、`dsh.bundle.patch` 路径、`engines.dsh` 范围、页脚槽及其分组、安装与回滚流程），再规定 MAJOR / MINOR / PATCH / 不升号各自对应哪类改动，以及「一次发版只选一个号、发版时选、不跳号、已发布版本不可覆盖、四处编号必须一致」。同时点明历史问题：`<0.3.0` 之前的两处 breaking（1.1.0 改名与根布局、1.3.0 补丁拆分）被当成 MINOR 发行，而 1.5.3 的新功能被当成 PATCH 发行。`CONTRIBUTING.md` 的 Releasing 第 1 步改为先按该节选号。

## [1.6.0] - 2026-12-05

### 变更

- `engines.dsh` 与 `@deepseek-ai/dsh-agent-preset` 的 peer 范围去掉 `<0.3.0` 上限，改为 `>=0.2.2-rc.5`：DSH 升级到 0.3 及以后，插件不再在安装/激活时被版本门拒绝。代价是不兼容的 DSH 不再在安装阶段被拦，改由预设行挂载时暴露。

### 文档

- `README`（中英）的要求一行改为「DSH 0.2.2-rc.5 及更高版本，没有上限」；`CONTRIBUTING.md` 的 Environment 与 `AGENTS.md` 首段同步。
- 新增 `docs/Knowledge/dsh-plugin-engines.md`：记录 `engines.dsh` 是安装/激活的硬门、peer 范围只是它的兜底，以及上限为何会挡住所有升级到新 DSH 的用户。
- 新增 `docs/upstream/agent-preset-schema-descriptions.md`：记录「父 Agent 只知道 preset id、不知道每个 preset 的能力」这一缺口（注册表 `list()` 有 description 但是 async，`!!js` 配置期同步拿不到），并请求上游在构建 `agent_preset` 的 schema 时带上每个预设自己的描述；与 1.5.3 的 `note` 方案互补，提交与否由维护者决定。

## [1.5.3] - 2026-12-01

### 新增

- `lead-presets.json` 支持 `{ "id": ..., "note": ... }` 对象数组：`note` 是给父 Agent 的路由提示，Lead 的 persona 行在挂载时读取同一个文件，为每条 note 在系统提示里追加一行（`- <id>: <note>`），于是模型知道该挑哪个子预设，而补丁里没有写死任何预设名。纯字符串数组仍然有效；最多 12 条、每条折叠成一行并截断到 160 字符；任何解析失败都回退到基础 persona 与默认预设池。

### 内部

- `scripts/lib/patch-io.cjs` 改为按 YAML 标量语义解析 `!!js` 值：此前手工剥引号，会把 `\n`、`\s` 当成字面反斜杠，与 Loader 实际得到的字符串不一致。
- `validate-preset-pool.cjs` 扩展为同时校验 enum 与 persona 文本（15 个池场景 + 7 个 note 场景）；`validate-patch.cjs` 断言 persona 前缀仍保留 `{{model}}` 并读取池文件。

### 文档

- README（中英）的预设池一节改写为对象格式，并说明 `note` 是给模型的路由提示、会被截断与限量。

## [1.5.2] - 2026-12-01

### 变更

- `npm run validate` 改为组合三个别名脚本，并补齐 `validate:patch`；`prepublishOnly` 现在跑完整校验（此前只跑 patch 结构检查，发布门比 CI 弱）。
- 子智能体目录底部的名字回退顺序改为「label → 会话标题 → name」，不再会把会话 id 显示给用户；分组标题只计算一次。

### 修复

- `find-handle-holder.ps1`：句柄表条目的访问掩码原来读 `+16`（实际是 `PointerCount`），改为 `+24`——同一个已知读句柄实测 `+16 = 0x00008000`、`+24 = 0x00120089`（`FILE_GENERIC_READ`）；同时给每个 `DuplicateHandle` 复制的句柄加 `finally { CloseHandle }`，修掉扫描期间的句柄泄漏，头部注释承诺的「closes every duplicate」现在成立。

### 内部

- 抽出 `scripts/lib/patch-io.cjs`（`loadYaml()` 与 `!!js`→`!!str` 替换），`validate-patch.cjs` / `validate-preset-pool.cjs` 共用；`!!js` 多行或块标量现在显式报错，畸形 YAML 报 FAIL 而不是抛栈。
- `validate-patch.cjs`：删掉永不触发的 `seen` 判重分支，重复声明改报 `declared more than once`；`config.plugins` 缺失或非数组时报 FAIL 而不是 TypeError；`lead` 行数断言从 `< 20` 收紧到 `!== 23`；fallback id 检查不再绑死单引号；JSX 检查先剥注释与字符串字面量再匹配。
- `validate-client.cjs` 拆成 load / mount / render 三段，空渲染统一断言严格 `null`；`validate-preset-pool.cjs` 删掉与场景 1 重复的兜底断言；`find-locked-paths.cjs` 汇总补上「stat 失败的条目数」、`--help` 退出码改为 0；`release-assets.cjs` 的 `--out` 缺值给出用法错误（此前抛栈）、删掉多余的 `mkdirSync`。
- `preset-label/client.js`：内联样式提为模块常量、去掉没有消费方的 className、插槽名常量化、去掉被 `groups.size === 0` 覆盖的 `entries.length` 判断。
- 补丁注释纠错：预设顺序由 `config.order` 决定，与 patch 文件顺序无关；包根行要等于包名的是 `name`，`id` 只标识该行。

### 文档

- 新增 `docs/Knowledge/`：把开发中沉淀下来的可复用事实（Loader 的 `!!js` 语义、浏览器产物契约、子智能体目录弹窗的数据/槽位、预设声明与绑定、Windows 删除挂起与 Junction、npm 发布与校验）写成 6 篇短文档，`docs/Knowledge/README.md` 是索引；`AGENTS.md` 新增「Knowledge base」一节要求今后遇到这类知识随时写进该目录。
- `CHANGELOG.md` 补上 `[1.5.1]`、`[1.5.0]` 的 compare 链接，`[未发布]` 改为 `v1.5.1...HEAD`；`1.0.0`/`1.1.0` 早于第一个 tag（`v1.2.0`），没有 compare 链接。
- `CONTRIBUTING.md` 的仓库结构表补上 `preset-label/`、`scripts/`、`docs/Knowledge/`；README 章节清单去掉不存在的 rollback 节；Settings 路径统一为「Settings → Agent preset」；解耦规则改为指向 `AGENTS.md`。
- `AGENTS.md` 的换行说明补上 `*.ps1`/`*.bat`/`*.cmd` 固定 CRLF 的例外。


- `AGENTS.md` 新增「Decoupling」一节：把「一个功能一个单元」落成可判定的规则——单元是「文件夹 + patch 行」而不是独立 npm 包；单元之间不互相 import、不共享可变状态；删掉一个单元只能坏它自己；有意的耦合（`lead` 复制 `standard`、可指派池契约、客户端读官方 projection/槽位）必须显式登记；评审时问「删掉它坏什么」「能否只切它自己的行」。`CONTRIBUTING.md` 的 capability unit 一节加了指向该节的约束。

## [1.5.1] - 2026-12-01

### 变更

- 子智能体目录弹窗底部的 preset 列表改为按预设分组：每组一行，先写 `预设 id ×子智能体数`，再列出该组子智能体的名字（顿号分隔）；一行放不下时组内换行，不再截断，也不再像 1.5.0 那样每个子智能体各占一行。只改浏览器产物 `preset-label/client.js` 及其冒烟测试，宿主半边、补丁和两个 Session projection 都不动。
- 插件页的四个组件标题固定为英文（`Lead preset`、`Worker preset`、`Reader preset`、`Subagent preset select`）：中文界面下也只显示英文名，不再把标题翻译成「Lead 预设声明」这类混搭写法；只有简介按界面语言本地化。
- 重写四个组件的简介，让它们描述自己实际负责的事：`preset-label`（第 4 个组件）原先写的是 Lead 预设的介绍，改为说明它在子智能体目录弹窗底部按子智能体列出预设；Lead 的简介补上可指派池来自 profile 目录的 `lead-presets.json`（默认 `worker`、`reader`、`cordis`）——1.5.0 起的行为此前没有出现在简介里。
- `package.json` 的 `description` 同步为「三个预设 + 目录预设标签」的说法（它同时是 npm 页面的简介）。

### 文档

- README（中英）把已发布文档里的 `<profile>` 占位符改成具体说法（「profile 目录」+ Desktop 的完整路径）：npm 会把 registry `readme` 字段里的尖括号当 HTML 标签剥掉（连代码块里的 `<profile>` 也会消失，导致 npm 页面显示 `/lead-presets.json`、`~/.dsh/profiles//…`）。仓库内部文档（`AGENTS.md`、`CONTRIBUTING.md`）继续用 `<profile>`，只有随包发布的 README 避开它。

## [1.5.0] - 2026-11-29

### 新增

- `scripts/release-assets.cjs`（`npm run release:assets`）：一条命令完成发版资产——`npm pack`、同布局 `.zip`、`SHA256SUMS.txt`，并打印 tarball 文件清单供 release notes 使用；默认输出 `verification/release/v<version>/`（已忽略）。
- `scripts/find-locked-paths.cjs`（`npm run doctor:paths`）：扫出「存在但打不开」的条目——Windows 删除挂起留下的幽灵路径，`stat` 仍成功、任何打开（含管理员令牌与备份/还原特权）都被拒绝。只读，跳过 `.git` 与 `node_modules`，命中时退出码 1，可直接当门禁用。
- `scripts/find-handle-holder.ps1`：逐进程枚举句柄表，指出哪个进程还开着目标路径（进程名、启动时间、句柄值），用来确认是谁让删除挂起无法完成；必须在 DSH 沙箱外运行（受限 shell 打不开其他进程的句柄，会全部报 `OPEN_FAILED err=5`）。
- `lead` 的可指派预设池支持外部文件：`lead/preset.patch.yml` 的 `allowedAgentPresets` 改为 `!!js` 表达式，从 `<profile>/lead-presets.json` 读取字符串数组替换默认池；按 `^[a-z0-9-]+$` 过滤非法 id、去重且保序；文件缺失、JSON 损坏、非数组、空数组或空 `baseUrl` 均静默回退 `worker`、`reader`、`cordis`，不阻塞启动；`baseUrl` 同时兼容 file URL 与普通路径（含 Windows 空格/中文目录）。
- 子智能体目录弹窗里能看到每个子智能体使用的预设：新增客户端单元 `preset-label`，注册 `conversation.session.header.actions.subagent.footer`（子智能体目录弹窗内唯一的扩展点），在每个直接子智能体下方列出 `子会话名 · 预设 id`；数据取自父会话的 `subagentCatalog` projection 和每个子会话的 `agentPreset` projection。弹窗的行属于官方 `@deepseek-ai/dsh-client-ui-subagent` 的写死标记、没有 per-row 槽位，行内显示只能走 upstream（草稿见 `docs/upstream/subagent-catalog-row-preset.md`）；会话头本身的 preset 名仍由官方 `AgentPresetLabel` 渲染。
- `scripts/validate-preset-pool.cjs`（随 `npm run validate` 运行，另有 `npm run validate:preset-pool`）：从 patch 取出上述表达式，按 Loader 的 `with (ctx) { return eval(expr) }` 语义在 13 个场景下求值（缺失、合法数组、重复 id、坏 JSON、非数组、空数组、全非法、部分非法、file URL 带/不带尾斜杠、普通路径、空 `baseUrl`），断言回退池与过滤结果。

### 变更

- `package.json` 增加包根行所需的导出与清单：`exports["."]`（宿主半边）、`exports["./client"]`（浏览器产物）、`dsh.client`（`platform: web`、`immediately`）、`files` 收录 `preset-label`，`dsh.bundle.patch` 追加 `./preset-label/cordis.patch.yml`。
- 内部：新增 `scripts/validate-client.cjs`（随 `npm run validate` 运行，另有 `npm run validate:client`）：按 `window.__ModuleLoader__` 契约加载浏览器产物、用桩 React 与桩客户端上下文执行 `apply`，断言它只往 `conversation.session.header.actions.subagent.footer` 注册一条、并且用假 projection 渲染出 `子会话名 · 预设 id`、对空目录与无预设子会话返回空。这样客户端单元在进真实页面之前就能被 CI 拦住。
- `scripts/validate-patch.cjs` 增加包根行与客户端产物的校验：声明顺序含 `preset-label`、该行名字必须等于包名、`exports["."]`/`exports["./client"]` 指向正确文件、`dsh.client.platform` 为 `web`、产物是 `window.__ModuleLoader__.load(` 注册且 id 等于包名、不含 JSX。

### 文档

- `docs/verification.md` / `docs/verification.zh.md` 记录 1.5.0 的真实验收：替换语义（`["worker","standard"]` 生效、`reader` 被拒）、坏 JSON 回退（新会话 enum 回到 `worker, reader, cordis`，两个探针分别以 `worker`/`reader` 启动）、子智能体目录弹窗底部的 preset 列表（用户目视确认），以及验收后的清理状态（测试用 `lead-presets.json` 已删除、bundle 已重载回默认池）。
- README（中英）「修改可被指派的预设池」重写：推荐路径改为「声明自定义预设 → 在 `<profile>/lead-presets.json` 写 id → 插件页重载 bundle → 新会话生效」，并写明替换语义（文件会替换默认池）、`^[a-z0-9-]+$` 过滤与去重规则、各类失败回退默认、以及该文件属于 profile 状态不会被升级重置；用 bundle 覆盖 `lead` 声明保留为兜底路径。
- AGENTS 与 CONTRIBUTING 同步 `lead-presets.json` 行为：架构一节说明该字段是 `!!js` 表达式、文件属于 profile 状态、表达式须同步且每条失败路径返回非空兜底；命令一节改为 `npm run validate` 跑两个校验脚本并新增 `npm run validate:preset-pool`，`scripts/` 清单补 `validate-preset-pool.cjs`；环境一节记录「行挂载时读取、改完要重载 bundle」；「To add a preset」改为写 profile 文件或整行字面量覆盖。
- AGENTS 新增「Upstream submissions」：记录 `deepseek-ai/deepseek-harness` 只收 Discussion、不收外部 PR，提交前搜同根因帖子、注明 AI 协助并脱敏；已向 discussion #13191 补充 delete-pending 失败模式。
- `docs/verification.md` / `docs/verification.zh.md` 补充 v1.4.0 的 npm 安装与图标验收记录（22 个文件、registry 元数据、三行图标目视确认、Junction gotcha），并把「Re-running」的安装步骤改为「npm 包或仓库根目录」两种。
- README（中英）安装示例的钉版本从 `@1.3.0` 更新为 `@1.4.0`（跟随当前 release）。
- CONTRIBUTING 新增「中文术语表」「文档清单」，发版步骤改用 `npm run release:assets`；AGENTS 补充「合并后立即建 topic 分支」、push 失败重试与 `git checkout-index -a -f` 会覆盖未提交改动的 gotcha。
- 修正 `CHANGELOG.md`：[1.4.0] 小节里误入的发版后条目（`release-assets`、术语表）移回 `## [未发布]`；「怎么写」补一条写入位置规则，避免再按「第一个 `### 新增`」定位。
- AGENTS 的 `scripts/` 说明更新为现有四个工具；`.agents/skills/bilingual-sync/SKILL.md` 增加术语表引用、标点与示例版本号自检。
- AGENTS「Environment and gotchas」新增「删除挂起幽灵条目」的识别与解除流程：DSH 加载器报 `cannot resolve …: permission denied`、`Get-Acl` 报 `Attempted to perform an unauthorized operation`、`git status` 把受版本控制的内容显示为已删除，三者同时出现时先找句柄持有者而不是改权限表；「Commands」补充 `npm run doctor:paths` 与 `find-handle-holder.ps1` 两条诊断命令及其运行前提。

## [1.4.0] - 2026-11-29

### 新增

- 三个 preset 各自的图标：`lead/icon.svg`（分支/委派）、`worker/icon.svg`（蓝铅笔 + 琥珀笔尖）、`reader/icon.svg`（开卷书），通过 `./<id>/icon` 导出；Plugins 页的三个组件行不再共用同一个图标。

### 变更
- npm `1.3.0` 通过 Trusted Publishing（OIDC）发布成功：`_npmUser` 为 GitHub Actions，带 2 个 provenance attestation；`latest` 指向 `1.3.0`。同时删除了 `NPM_TOKEN` secret 并吊销 bootstrap token。
- 内部：移除发布工作流里的 OIDC 探测步骤（确认配置后不再需要）。
- 内部：修复 npm 发布工作流——`actions/setup-node` 默认把 `github.token` 注入 `NODE_AUTH_TOKEN`，导致 npm 用 GitHub token 而不是 OIDC，发布返回 404；去掉 `registry-url` 后 npm 使用默认 registry 并走 Trusted Publishing。

### 文档

- README（中英）「修改可被指派的预设池」重写：说明 DSH patch 覆盖是**整份替换 `config`、不会深合并**，因此给出 `cp lead/preset.patch.yml` 的复制命令、bundle 最小结构与「只改白名单一行」的写法，并注明本插件保持安装、`worker`/`reader`/`cordis` 仍由它提供；同时修正中文版的 `subagent ` 反引号、`cordis`（创造模式）与「增删这个该字段」笔误。
- README 中文版许可证改为更自然的中文写法「本项目采用 [MIT](LICENSE) 许可证」，不再直译英文的「MIT——见 LICENSE」。
- README（中英）自定义预设补充「写一个 bundle 覆盖 `lead` 声明」的完整示例（目录结构、package.json、只改 `allowedAgentPresets` 一行、安装说明）；英文版与中文版逐节对齐，并修正中文里重复的「创造模式」、`profile ` 反引号多余空格、重复的「加强版」表述与许可证换行。
- README（中英）Lead vs `standard` 对比改为明确表述「`lead` 只是在 `standard` 上改了一个地方，其余人设/指令/工具/技能/市场完全一样」，可看作「能按子智能体指定预设的 standard 加强版」。
- README（中英）安装的 npm 标识改为完整规格 `dsh-subagent-preset-select@latest`（可钉版本），并说明非 scoped 包名全局唯一、scoped fork 用 `@作者/名字`；同时列出界面支持的三种来源（npm 包名 / GitHub 地址 / 本地目录）。
- README（中英）自定义预设重写：补最小声明示例（`id` 与 `plugins` 必填）、说明白名单在 `lead/preset.patch.yml` 的 spawn 行，并按安装方式区分可操作路径（fork 仓库安装 vs 发布包用 profile 级补丁覆盖 `preset-lead`，不要改 `node_modules`）。
- README（中英）自定义预设补充前置条件：预设必须是 `@deepseek-ai/dsh-agent-preset` 声明，`config` 的 `id` 与 `plugins` 必填（`id` 限小写字母/数字/连字符），再谈加入 `allowedAgentPresets`；命令行安装补充说明 Desktop 使用的是普通 `desktop` profile（与 `web` 并列）。
- CONTRIBUTING / AGENTS 的 unit 说明补充 `icon.svg` 与 `./<id>/icon` 导出约定；`scripts/validate-patch.cjs` 增加图标存在性与导出校验。
- README（中英）按最终反馈清理：`cordis` 第一次出现时标注「创造模式 / Creator mode」；删除所有智能体团队协作内容（特性条目、使用章节的团队小节、`tool-subagent-control` 相关说明）；自定义预设删掉「发布包用 profile 级补丁覆盖」那段绕口的说明，只保留三步操作。
- README（中英）重构为标准用户文档结构：开头按「新增 Lead 预设 + 它打破了子智能体只会继承父级预设的限制 + Lead 可为每个子智能体指定不同预设」；把「限制」「验证与排查」两节删除；订阅/特性/对比表/可指派预设/自定义预设/安装/使用/回滚/贡献/许可证；安装精简为「界面（推荐，粘 npm 包名或 GitHub 地址）」+「命令行」两块；使用章节写清两种选 Lead 的方式（在设置里设为以后新对话的默认预设，或新开对话时在输入框上方选择），并说明已运行的会话保持原预设。
- README（中英）再按你的要求重构：开头改回「新增 **Lead** 预设 + 打破子智能体继承限制」；新增 **Lead 与 `standard` 对比表**；新增「Lead 能把子智能体指定为哪些预设」（worker/reader/cordis）与「让自定义预设也能被 Lead 指派」的操作步骤（改 `allowedAgentPresets`、重载 bundle、发布包用 profile 级补丁覆盖 `preset-lead`）；**删除整个「限制」章节**。
- README 最终评审修正：本地仓库安装改为「插件 → 添加插件 填绝对路径」（`install_bundle` 是 agent 工具，不是 UI 按钮）；中文措辞（「新建新会话」→「新开一个会话」、Lead 预设的主语、spawn 行的说法）；去掉 Usage 与 Limitations 重复的沙箱提示；Node 要求指向 CONTRIBUTING。
- README（中英）按独立评审重写：开头改为「Lead 预设 + 子智能体继承父级预设」的收益/问题切入；预设表改成用户能理解的列（能改文件 / 能跑命令 / 能派生）；安装拆成 UI（插件 → 添加插件，粘贴 npm 包名或 GitHub 地址，不需要填 profile）、CLI（`--profile desktop` 必填、附版本示例）、Release `.tgz`、本地仓库四种；新增「验证与排查」「限制」两节；回滚顺序改为先切回 Standard 再卸载；删除内部 YAML 与 Development/仓库结构（改为链接 CONTRIBUTING）；`shipped` 统一改为「内置 / built-in」；`docs/releases/TEMPLATE.md` 的安装路径同步修正（设置 → Agent 预设）并补充新会话与 CLI 启用说明。
- README（中英）开头进一步收紧为三句话：先讲「新增 Lead 预设」，再讲「Lead 作为根智能体时可给每个 subagent 指定不同 preset」，最后点出随附的 Worker 与 Reader；技术定位句放在其后。
- Release-note 模板与规则补充：安装说明必须写详细，先写 DeepSeek Harness UI 的装法（Plugins → Add plugin → 粘贴 npm 包名 → 在 Settings 里选 Lead），再列 CLI / Release `.tgz` / Git / 本地仓库方式；`CONTRIBUTING.md` 与 `AGENTS.md` 同步该要求。
- README（中英）开头改成先讲「能给每个子智能体指定不同 preset」的收益，把「configuration-only bundle for DSH … Desktop」这类技术定位句挪到第二段。
- CONTRIBUTING / AGENTS 记录 Trusted Publishing 的正确配置方式与三个坑：必须用 npm 网页 UI + 2FA 配置（`npm trust` 对 bypass-2FA token 返回 403）、`setup-node` 不能带 `registry-url`（会注入 `github.token` 盖掉 OIDC）、workflow 固定 npm `11.21.3`（npm 12 不触发 OIDC）。

## [1.3.0] - 2026-11-28

### 新增

- 项目级 skill `.agents/skills/bilingual-sync/SKILL.md`：同步两组中英文文档（`README.md` ↔ `README.zh.md`，`AGENTS.md` → `docs/Agents-zh.md`），含 drift 检查、翻译规则与自检清单。
- 新增 GitHub Actions 发布工作流 `.github/workflows/publish.yml`：Release 发布后（或在 Actions 里手动指定 tag）自动校验并发布到 npm；bootstrap 阶段用 `NPM_TOKEN` secret，之后切换为 npm Trusted Publishing（OIDC，不再需要长期 token）。
- npm 发布改用 Trusted Publishing（OIDC）：workflow 申请 `id-token: write` 并在 job 内安装 npm ≥ 11.5.1，不再引用 `NPM_TOKEN`；`v1.2.2` 已通过 bootstrap 流程发布到 npm（`latest` → `1.2.2`）。
- 发布到 npm：包不再标记 `private`，声明 `publishConfig.access: public`，并新增 `prepublishOnly` 校验；发布流程见 `.github/workflows/publish.yml`。
- `worker` / `reader` 队友预设挂载 `skill-filesystem` + `tool-skill`，可使用项目（`<project>/.dsh/skills`、`<project>/.agents/skills`）与用户（`~/.dsh/skills`、`~/.agents/skills`）技能目录里的技能；随 DSH 分发的 `dsh-doc` 目录仍只挂在 `lead`。

### 变更

- `lead` 的 preset 卡片简介改为「相当于标准模式，另外可以给派生的每个子智能体指定不同的预设」；Plugins 页该行的简介同步。
- 再画插件图标：透明背景、36×36 画布；父节点 → 两个形状与颜色都不同的子节点（品牌蓝实心圆角方 + 琥珀色菱形），体现「同一个父智能体可以给不同子智能体指定不同 preset」。
- 插件简介改写：明确「`Lead` 作为根智能体运行时，它的 `subagent` 工具通过 `agent_preset` 为派生的每个子智能体指定不同的 Agent preset；`Worker` 与 `Reader` 是同时附带的两个队友预设」。`locale/en.json`、`locale/zh.json`、`package.json` 描述与两份 README 同步。
- preset 声明按 DSH 官方布局拆分：`lead/preset.patch.yml`、`worker/preset.patch.yml`、`reader/preset.patch.yml` 与各自的人设、subpath plugin、locale 放在同一目录；根 `cordis.patch.yml` 删除，bundle 不再有跨 preset 的主补丁。`package.json` 的 `dsh.bundle.patch` 按顺序列出三个文件（`lead` → `worker` → `reader`），`files` 去掉 `cordis.patch.yml`；`scripts/validate-patch.cjs` 从 manifest 读取、逐一校验，并检查每个声明出现在它自己的 unit 目录。
- 内部：`lead` 的 `skill-filesystem` `customSkillDirs` 改为先通过 Host 的 `pluginPackages` 服务按包名解析随 DSH 分发的 `skills/` 目录（`ctx.get('pluginPackages').packageOf('@deepseek-ai/dsh-agent-preset', baseUrl)?.dir`），`createRequire(baseUrl)` 保留为次选；两者都失败时回退为空列表，不再回退到 `cwd` 相对目录 `skills`。解析结果由包名决定，与声明该行的 patch 文件位置无关，且查找失败不会让 preset 加载失败。

### 文档

- README（中英）写明「`lead` 与 shipped `standard` 的唯一差异是 spawn 那一行」，不再省略主语。
- 新增 `docs/releases/TEMPLATE.md`，并定义 release-note 范围：只写安装包用户可感知的改动，必须附实际 tarball 的深度 1–2 文件树（每条带用途注释）；仓库内部文档、CI、scripts 等变更不进 release notes，留在 `## [未发布]` 等下一个用户可见版本。`AGENTS.md` 与 `CONTRIBUTING.md` 同步该规则。
- CONTRIBUTING 的 unit 约定补充「preset 单元不需要 README」的依据：subpath plugin 不读 `package.json`，行元数据来自 `<unit>/locale/*.json`，详情页由包级 `meta.detail`（或包 README）提供。
- README（中英）按「你得到什么 / 要求 / 安装 / 使用 / 回滚 / 仓库结构 / 开发 / 许可证」重构：新增 Usage（把新会话切到 Lead、用 `agent_preset` 派活的示例、团队协作、如何选 preset）与 License 章节；安装方式与限制重写。
- 新增 `docs/Agents-zh.md`：`AGENTS.md` 的中文镜像，随 `.gitignore` 只保留在本地（不入库），由 `bilingual-sync` skill 维护。
- AGENTS 与 CONTRIBUTING 写明中英文同步规则：README 两侧都入库，AGENTS 中文侧是 gitignore 的本地镜像。
- README（中英）顶部加 powered-by-dsh badge（官方样式，链接到 DSH 仓库）。
- README（中英）顶部加 npm 版本 badge，链接到 npm 包页面。
- README（中英）补充 npm 安装方式；CONTRIBUTING 增加 npm 发布与 Trusted Publishing 的引导步骤；AGENTS 记录发布流程。
- 两份 README 的「仓库结构」改为三个 preset 各自的 unit 目录（每个目录含 subpath plugin、`locale/`、`preset.patch.yml`），安装段落不再写会随布局变化的固定文件数；`AGENTS.md` 与 `CONTRIBUTING.md` 的布局说明同步。
- `AGENTS.md` 与 `CONTRIBUTING.md` 的 `!!js` 约定改写：`baseUrl` 是根 Include 的 base（bundle patch 插入的行取 profile 目录，不是声明该行的 patch 文件目录）；定位已安装的 DSH 包改用 `pluginPackages` 服务，并要求兜底值本身是合法配置值。`docs/verification.md` 的对应说明补一句「后续修订」的解析方式。
- `CONTRIBUTING.md` 新增「Capability units and patch files」：unit 目录约定（plugin + locale + patch）、`dsh.bundle.patch` 的加载顺序、manifest 驱动的校验、preset 不复制也不互相 import，以及新增 preset / tool 行 / skill 时各要改哪些文件；`AGENTS.md` 加一行指向该节。
- `AGENTS.md`、`lead/preset.patch.yml` 注释与两份 README 补充「白名单为什么只收挂载 `tool-subagent-control` 的 preset」：子智能体只能使用自己 preset 里声明的工具，缺这一行就没有 `send_message` / `list_agents` / `wait_agent`，在团队里既联系不上也无法回复；官方 `minimal` 正因此被排除。
- 新增本日志的维护约定：每次提交更新 `## [未发布]`，发版时才改名为版本节。

## [1.2.2] - 2026-11-28

### 修复

- 更正文档中的错误说法：Git 地址安装与 Release `.tgz` 安装得到的是同一个精简包（都按 `package.json` 的 `files` 打包，17 个运行时文件）；Git 安装只是额外在本机克隆仓库。已用 `pnpm add github:sogeisetsu/subagent-preset-select#v1.2.1` 实测确认：安装目录为 17 个文件、约 29 KB。
- `README.md`、`README.zh.md`、`CONTRIBUTING.md` 与 Release 说明同步更正；Git 安装示例钉到 `v1.2.2`。

## [1.2.1] - 2026-11-28

### 变更

- 安装包精简：`package.json` 的 `files` 只保留运行时文件（补丁、三个 subpath plugin 及其 locale、`locale/*.json`、图标、以及 `meta.detail` 指向的两份 README）；`AGENTS.md`、`CHANGELOG.md`、`CONTRIBUTING.md`、`docs/`、`scripts/`、`.github/` 不再随包安装。
- 新增 Git 地址安装方式：`dsh plugin --profile <profile> add github:sogeisetsu/subagent-preset-select#v1.2.1`，或在 Plugins → Add plugin 里粘贴 Git 地址。

### 修复

- Release 资产改为精简包：`.tgz` 从约 25 KB 降到约 10 KB，`.zip` 同步精简。

## [1.2.0] - 2026-11-28

### 变更

- 插件名在中英文界面统一显示为英文 `Subagent preset select`。
- 重写插件简介：强调新增的 `Lead` 预设能让主智能体为它派生的每个子智能体指定不同的预设，`Worker` 与 `Reader` 是同时新增的两个队友预设；不再以“新增了三个预设”作为卖点。
- preset 卡片简介改为中英双语单行（DSH 对自定义 preset 的显示文案不做本地化，见上游 [Discussion #3610](https://github.com/deepseek-ai/deepseek-harness/discussions/3610)）。
- README 增加从 Release 压缩包安装的说明。

### 新增

- `CONTRIBUTING.md`：开发流程、分支与小节提交约定、本地化规则、发布流程。
- `CHANGELOG.md`：本文件。
- 首个 GitHub Release（`v1.2.0`），附可安装的 `.tgz`、浏览用 `.zip` 与校验和文件。

## [1.1.0] - 2026-11-27

### 变更

- 仓库根目录即插件包根：删除 `subagent-preset-select/` 嵌套目录，`install_bundle` 的 target 变为仓库根。
- 三行 preset 改为三个 subpath plugin（`dsh-subagent-preset-select/lead`、`/worker`、`/reader`），各自带 `locale/`，Plugins 页的组件行标题与简介不再相同。
- 包名由 `@local/dsh-subagent-preset-select` 改为 `dsh-subagent-preset-select`。
- 插件详情文档按界面语言选择（`locale/zh.json` 的 `meta.detail` 指向 `README.zh.md`）。
- 新增 `.gitignore`、`LICENSE`（MIT）、GitHub Actions 校验工作流、`docs/verification.md` 与 `docs/acceptance/`。

### 修复

- 修复 `lead` 预设的 `skill-filesystem` 表达式：Loader 的 `!!js` 上下文不提供 `process.env.DSH_INSTALL_DIR`，改回与官方 `standard` 相同的 `createRequire(baseUrl)` 解析，并加不抛错的兜底，避免整个预设加载失败。

## [1.0.0] - 2026-11-27

### 新增

- `lead` 预设：完整的 `standard` 工具集，其 `subagent` 工具暴露 `agent_preset` 参数，枚举含 `worker`、`reader`、`cordis`。
- `worker`、`reader` 预设：可写 / 只读的队友预设，均挂载 `tool-subagent-control`，保留 `send_message`、`list_agents`、`wait_agent`。
- 离线校验脚本 `scripts/validate-patch.cjs` 与宿主机取证脚本 `scripts/scan-sessions.cjs`。
- 首次验收：新会话（根 preset = `lead`）中 `agent_preset` 生效；子会话分别以 `worker`、`reader`、`cordis` 启动，省略参数时继承父 preset；Team 四个任务工具可用；官方 `standard` 未被覆盖。

[未发布]: https://github.com/sogeisetsu/subagent-preset-select/compare/v3.0.0...HEAD
[3.0.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v2.4.0...v3.0.0
[2.4.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v2.3.0...v2.4.0
[2.3.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v2.2.2...v2.3.0
[2.2.2]: https://github.com/sogeisetsu/subagent-preset-select/compare/v2.2.1...v2.2.2
[2.2.1]: https://github.com/sogeisetsu/subagent-preset-select/compare/v2.2.0...v2.2.1
[2.2.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v2.1.1...v2.2.0
[2.1.1]: https://github.com/sogeisetsu/subagent-preset-select/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v2.0.1...v2.1.0
[2.0.1]: https://github.com/sogeisetsu/subagent-preset-select/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.14.1...v2.0.0
[1.14.1]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.14.0...v1.14.1
[1.14.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.13.0...v1.14.0
[1.13.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.12.0...v1.13.0
[1.12.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.11.0...v1.12.0
[1.11.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.10.0...v1.11.0
[1.10.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.8.1...v1.9.0
[1.8.1]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.5.3...v1.6.0
[1.5.3]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.5.2...v1.5.3
[1.5.2]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.5.1...v1.5.2
[1.5.1]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.2.2...v1.3.0
[1.2.2]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/sogeisetsu/subagent-preset-select/compare/v1.2.0...v1.2.1

`1.0.0` / `1.1.0` 早于第一个 tag（`v1.2.0`），`1.2.0` 本身是第一个 tag，三者都没有对比基线，因此没有 compare 链接。
