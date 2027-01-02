# 主机侧验收报告（中文详细版）

> 英文摘要见 [verification.md](verification.md)。原始证据（会话日志扫描、探针输出）位于仓库根目录的 `verification/raw/`，已被 `.gitignore` 忽略，不在版本库中。

环境：DSH `0.2.2-rc.5` Desktop，profile `desktop`。取证方式：`scripts/scan-sessions.cjs` 解压 `~/.dsh/sessions/<encoded-workspace-dir>/` 下每个会话的 zstd JSONL（`session.v4.jsonl.zstd`），读取 session header 的 `agentPreset`、首个 `request/header` 的完整 tools 数组、以及每次 `tool/call` 的参数与 `tool/result` 原文。产物：`verification/raw/host-session-scan.json`（机读全量）+ 本文。

> 已验证的 DSH 运行时记录在 `docs/verified-dsh.json`：当前为 `0.4.0-rc.1` 与 `0.4.0-rc.2`（最新审计条目见下文）；`npm run validate` 会检查 README、`AGENTS.md`、`CONTRIBUTING.md` 与本报告是否与该文件一致。

lead 根会话：`session-f94767bc-5bf3-421b-92a3-90a6cb8c5de1`（22:14 创建，header 记录创建时 `agentPreset: "standard"`，随后 `agent-preset/selected` 事件为 `lead, standard, lead`，有效根 preset = **lead**；`team/mode: enabled=true`）。

## 验收 1 — 新会话（根 preset = lead）的 `subagent` 带 `agent_preset`

根会话首个请求的 `subagent` 工具 schema（`host-session-scan.json` → `sessions[].subagentTool`）：

```json
"agent_preset": {
  "type": "string",
  "description": "Agent preset for this child. Omit to inherit the parent agent's current preset.",
  "enum": ["worker", "reader", "cordis"]
}
```

lead 会话自身产出的副本：`verification/raw/01-subagent-tool.json`。**通过**（同一 schema 同时出现在 lead 会话的自查文件与 Host 记录的请求头里）。

## 验收 2 — 显式 preset 生效、省略时继承

| root 调用 | 参数 | 子会话 id | 子会话 header `agentPreset` |
|---|---|---|---|
| `subagent` | `name=scout`、`agent_preset=cordis` | `12b75f94` | cordis |
| `subagent` | `name=wprobe`、`agent_preset=worker` | `429c9922` | **worker** |
| `subagent` | `name=inher`（**无** `agent_preset`） | `0ef5b017` | **lead**（继承） |
| `subagent` | `name=rprobe`、`agent_preset=reader` | `3acab658` | **reader** |
| `subagent` | `name=cprobe`、`agent_preset=cordis` | `78fbd4bb` | cordis |
| `subagent` | `name=scout2`、`agent_preset=cordis` | `047d8073` | cordis |

- worker 子会话工具面：`write=true edit=true subagent=false`，系统提示第二行是 worker 人设原文（`You are a worker subagent powered by the deepseek-v4.1-flash model...`，见 `verification/raw/02-wprobe.json` 与日志 `system/message`）。
- 继承子会话：`subagent` 工具 schema 与父会话一致（`agent_preset` enum 相同），工具数 77，见 `verification/raw/03-inherit.json`。
- 主 Agent 始终是 lead：根会话的 `subagent` schema 保留 enum，且它能对每个子会话给出不同的 `agent_preset`——若主会话不是 lead 或 schema 无枚举，这些调用会直接被拒。
- **通过**。

## 验收 3 — worker / reader / cordis 队友都有 `send_message` / `list_agents` / `wait_agent`

取每个子会话首个请求的工具名（Host 记录，非模型自述）：

| 子会话 | preset | send_message | list_agents | wait_agent | write | edit | subagent |
|---|---|---|---|---|---|---|---|
| `429c9922` | worker | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| `3acab658` | reader | ✓ | ✓ | ✓ | — | — | — |
| `12b75f94` | cordis | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `78fbd4bb` | cordis | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `047d8073` | cordis | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `0ef5b017` | lead（继承） | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

根会话 `list_agents` 返回（原文）：

```
lead [running] — root agent
scout [inactive] — Probe cordis inspect tool
inher [inactive] — Probe inherited preset
wprobe [inactive] — Probe worker preset
cprobe [inactive] — Probe cordis preset
rprobe [inactive] — Probe reader preset
scout2 [running] — Dump cordis inspect providers
```

reader 只读来自工具面缺失（无 `write`/`edit`/`pwsh`），不是沙箱拒绝；其最终回答与 `verification/raw/04-rprobe.json` 记录了一致结论。**通过**。

## 验收 4 — 根会话打开 Team 后 `team_task_*` 可用，且与 preset 改动无关

- 根会话 `team/mode = enabled`，工具面含 `team_task_create/list/get/update`（77 个工具之一）。
- 实测（`verification/raw/06-team.json` + 日志）：`create` → task-1 revision 1；`list` → 见到 task-1；`get` → revision 1；`claim` → revision 2（in_progress，owner=lead）；`complete` → revision 3（completed）。直接对 pending 调 `complete` 会报 `only an in-progress task can complete`，这是 Team 状态机的正常约束（先 claim 再 complete）。任务已在同一会话中删除，任务板现已为空。
- Team 与 preset 解耦：`@deepseek-ai/dsh-tool-agent-team` / `dsh-agent-team` 是 Host 根层行（`plugin_manager list_plugins` 中 `include:tool-agent-team`、`include:agent-team` 均 active），本次 bundle 只 `insert` 三条 preset 声明，不触碰 Host 行。**通过**。

## 验收 5 — 官方 `standard` 未被覆盖；回滚成本

- 本 bundle 的 patch 顶层只有一条 `- insert:`；`grep -c preset-standard` = **0**。
- profile 的 `~/.dsh/profiles/desktop/cordis.patch.yml` 中与 preset 相关的只有 `agent-preset-registry` 本身，没有 `preset-standard` 覆盖行。
- 安装后 `plugin_manager list_plugins`：`include:preset-standard`、`preset-ptc`、`preset-minimal`、`preset-cordis` 仍全部 `enabled=true / fiberPhase=active`；新增 `preset-lead`、`preset-worker`、`preset-reader` 同样 active；总行数 233 → **236**。
- 回滚：新会话默认仍是 `standard`（profile patch `selectedDefault: standard`，且本次 lead 根会话的创建时 header 也记录 `standard`），因此"不用 lead"只需在新会话不选它；若要彻底移除，用 `plugin_manager remove_bundle` 卸载 `dsh-subagent-preset-select`。**通过**。

## 证据中的两点偏差（已解释，不是失败）

1. `lead` preset 不挂 `tool-cordis`（它照抄 standard 的插件列表），所以 lead 会话自身没有 `cordis_inspect_query`；本次 lead 会话通过 cordis 子智能体（`scout`/`scout2`）完成了工具注册表取证。验收 1 的 schema 由 Host 请求头与 lead 自查文件双向确认。
2. `lead` 的 `skill-filesystem.customSkillDirs` 最初把 `!!js` 改成从 `process.env.DSH_INSTALL_DIR` 解析（当时用外部 Electron 运行时测过从 profile patch 的 `baseUrl` 解析会 `Cannot find module`）。这个改动**后来被证伪并回滚**：Loader 的 `!!js` 求值上下文里 `process.env.DSH_INSTALL_DIR` 不可用，表达式落到回退分支时收到 `undefined`，preset 加载失败，界面报 `skill-filesystem (@deepseek-ai/dsh-skill-filesystem): The "path" argument must be of type string. Received undefined`。最终恢复为与 shipped `standard` 相同的 `createRequire(baseUrl)` 解析（该解析在 preset 子插件上下文里可用），只额外包一层不抛错的兜底：解析失败时返回相对目录 `skills`，由 skill-filesystem 告警并跳过该根，不会让 preset 加载失败。教训：不能用外部 shell 的 env 推断 Loader 表达式上下文。其余插件列表与原 standard 行逐项一致。

## 会话内自查报告（`docs/acceptance/lead-report.json`）

lead 会话自己也写了一份汇总 `docs/acceptance/lead-report.json`（22:27 完成，`failures: []`），与本主机侧报告逐项一致；它额外记录了 3 条"与脚本预期不符、但结论不受影响"的偏差：

1. `lead` preset 没有挂 `cordis_inspect_*`（只有 `cordis` preset 有），脚本 §1 的采集命令无法由 lead 执行 → 改用"lead 实际收到的工具定义 + 继承 lead 的 `inher` 77 项逐项比对 + 会话存储扫描" 三条独立来源互证，见 `verification/raw/01-evidence-routes.json`。
2. 系统提示第一行是公共基础句 `You are an AI agent powered by DeepSeek Harness.`，preset 人设在第 2 行（worker/reader/lead 的人设行原文都已记录，存在性成立）。
3. Team 的 `update` 不能直接 `complete` 一个 pending 任务，须先 `claim`（Team 状态机约束）。

最终 `list_agents`（会话结束时，见 `verification/raw/05-list-agents.json`）：

```
lead [running] — root agent
scout [inactive] — Probe cordis inspect tool
inher [inactive] — Probe inherited preset
wprobe [inactive] — Probe worker preset
cprobe [inactive] — Probe cordis preset
rprobe [inactive] — Probe reader preset
scout2 [inactive] — Dump cordis inspect providers
scout3 [inactive] — Dump live config entries
```

`scout`/`scout2`/`scout3` 是为取证额外建的诊断探针（cordis preset），`scout3` 在完成 `host-session-scan.json` 后、执行可选加证前异常结束（已记入 lead 报告的 `auxProbes`），不属于 §1–§6 任何一步。

## 未验证 / 限制

- 未在真实浏览器里自动点击 GUI：本会话的 Windows 沙箱令牌无法连接 browser-skill 的守护进程（`bsk` 报 named pipe access denied），GUI 操作（新会话、preset 选择、Team 开关）由用户完成；本报告用的是 Host 侧会话日志，不是界面截图。
- `selectedDefault` 从未被改成 `lead`（保持 `standard`）；lead 根会话是"新会话创建后用预设选择器在空会话上切到 lead"（`agent-preset/selected` 事件序列 lead, standard, lead）。"把 lead 设为新会话默认"需要在 Settings → 通用 → 智能体预设 点一次，等价回滚也是点一次 Standard。

> 下面的 v1.4.0 与 v1.5.0 小节是当时运行的记录；fixture 数量与目录弹窗格式此后已变化。
> 当前行为见后面的「v1.6.0–v1.8.0 验收」。

## v1.4.0 安装与图标验收

日期：2026-11-29。本次把 Desktop profile 里的 `link:` 安装换成了 npm 上的正式包，并核对 1.4.0 的展示变化。

- profile 依赖为 `dsh-subagent-preset-select@1.4.0`（registry，不再是 `link:`），bundle 行已启用；安装目录共 22 个文件：1.3.0 的 19 个加上 `lead/icon.svg`、`worker/icon.svg`、`reader/icon.svg`。
- registry 元数据：`latest` = `1.4.0`、`fileCount` = 22、`_npmUser` = GitHub Actions，带 provenance attestation。
- Plugins 页三个组件行分别显示自己的图标：分支（lead）、铅笔（worker）、开卷书（reader）。该结论来自用户目视确认，仓库未保存截图。
- 从 `link:` 切到 registry 安装时，profile 的 `node_modules` 里残留过 Junction，pnpm 报 `EPERM … rename`；删掉 Junction 后安装成功，`AGENTS.md` 已把该 Windows gotcha 记录下来。
- 1.4.0 未改动 preset 行为，因此前面几次验收仍然适用；本节只覆盖打包与展示。

## v1.5.0 验收（profile 预设池 + 目录弹窗）

日期：2026-11-29，DSH `0.2.2-rc.5` Desktop，profile `desktop`。为了让本次改动的 patch、manifest 与客户端单元真正生效，先把 registry 的 1.4.0 `remove_bundle`，再用本仓库根目录 `install_bundle`，并对 bundle 做了一次 `set_bundle` 关/开。

### 替换语义（通过）

`<profile>/lead-presets.json` 写入 `["worker", "standard"]`。新开的 Lead 会话（`session-ced868c1-4063-4759-9112-d9d5129bb7f3`）首个请求里记录：

```json
"agent_preset": { "type": "string", "enum": ["worker", "standard"] }
```

- `subagent` + `agent_preset=worker` 成功启动 `probe-worker`，子会话 `a09df173-…` 的 header 记录 `agentPreset=worker`。
- `subagent` + `agent_preset=reader` 被拒：`Error: invalid arguments: "agent_preset" must be one of ["worker","standard"]`。这是**预期**结果——文件替换了整个池，而 `reader` 没写进文件。
- 证据在 `verification/raw/host-session-scan.json`：`subagentTool.agentPresetEnum` 与两次 `subagent` 调用的参数/结果原文。

### 坏 JSON 回退（通过）

随后把 `<profile>/lead-presets.json` 改成坏 JSON（`{"broken": `），并把 bundle 关/开一次。`plugin_manager list_plugins` 显示带坏文件时挂载仍然成功：

```
include:preset-lead   moduleName dsh-subagent-preset-select/lead   enabled true   fiberPhase active
include:preset-label  moduleName dsh-subagent-preset-select        enabled true   fiberPhase active
```

之后新开的 Lead 会话（`session-49f7a744-8785-4d88-b938-90b412692d45`）首个请求记录的就是回退后的池：

```json
"agent_preset": { "type": "string", "enum": ["worker", "reader", "cordis"] }
```

两个探针都成功启动：`probe-w2`（`agent_preset=worker`）与 `probe-r2`（`agent_preset=reader`），子会话分别记录 `agentPreset=worker`（`73076888-…`）与 `agentPreset=reader`（`e55871f0-…`）。`npm run validate:preset-pool` 的场景在离线侧覆盖了同一个表达式（今天 15 个池场景 + 7 个 persona 场景；本次运行时是 13 个）。

### 目录弹窗底部（通过）

`include:preset-label`（moduleName `dsh-subagent-preset-select`）为 active，说明承载浏览器产物的包根行已挂载。**完全退出并重开** DeepSeek Harness（页面必须重新加载模块图；Desktop 的 Ctrl+R 不重载它）之后，用户把鼠标移到父会话头的子智能体目录：弹窗在行下方列出了两个直接子智能体及其预设——

```
Probe worker preset   worker
Probe reader preset   reader
```

这是用户的目视确认；仓库不保存截图。`npm run validate:client` 在离线侧覆盖了产物：通过桩 `window.__ModuleLoader__` 加载 `preset-label/client.js`、用桩客户端上下文执行 `apply()`、用假 session projection 渲染 footer，结果为：

```
OK ./preset-label/client.js (browser artifact)
 - artifact dsh-subagent-preset-select: 1 slot entry on conversation.session.header.actions.subagent.footer
 - artifact dsh-subagent-preset-select: subagent-preset-label renders child labels with preset ids
```

### 本次验收之后的最终状态

- 测试用的 `<profile>/lead-presets.json` 已删除，并对 bundle 做了一次关/开，可指派预设池回到 `worker, reader, cordis`，没有留下文件。
- profile 目前仍指向本检出（`link:`），不是 registry 安装，所以运行中的 Desktop 用的是 1.5.0 源码。是否改装已发布版本是后续单独决定，不属于本次验收。

### 限制

- UI 操作由用户在运行中的 Desktop 里完成；本会话无法做浏览器自动化，因此仓库不保存截图。
- 没有尝试把 preset 写进目录弹窗的**行内**：那些行属于官方 `@deepseek-ai/dsh-client-ui-subagent`，没有 per-row 槽位。相关请求已起草在 [`docs/upstream/subagent-catalog-row-preset.md`](upstream/subagent-catalog-row-preset.md)。

## v1.6.0–v1.8.0 验收（DSH 范围、池文件播种、preset_pool 工具）

这几版用离线校验加上对已安装包的真实运行抽查，没有复用上面的 1.5.0 会话日志跑法。

### v1.6.0 — 放宽 DSH 范围（通过）

- `engines.dsh` / peer 改为 `>=0.2.2-rc.5`（无上限）。只改配置：`npm run validate` 通过、运行时行为没变，所以没有重跑 UI 验收；代价（不兼容的 DSH 不再在安装期被拦）记在 `docs/Knowledge/dsh-plugin-engines.md`。

### v1.7.0 — 池文件播种（通过）

- 首次真实挂载生成 275 B 的 `lead-presets.json`（三条带 `note`）与 `.dsh-subagent-preset-select.pool-state.json`（`{ seededHash, version: "1.7.0" }`）。
- 手动改过的 95 B 文件在重挂载后**逐字节保留**、没有 `.bak`；把种子内容写回后哈希重新与 sidecar 一致（`pool hash matches sidecar: true`）。
- `scripts/validate-pool-seed.cjs` 离线钉住 9 个播种/升级分支。

### v1.8.0 — `preset_pool` 工具（通过；Lead 会话抽查待用户）

- `npm run validate` 通过，含 `validate-pool-tool.cjs` 六组（注册形态、list 三种来源、增删/归一化、5 种非法输入不改文件）。
- 真实 DSH：临时 profile 级探针把同一 `pool/tool.js` 全局挂载；Host `listTools` 出现 `preset_pool`；子智能体 `list` 得到 `Current pool (seeded, 3)`；再 `set` 后磁盘变为 `worker` / `reader` / `probe-reviewer`（`cordis` 被删除）；随后还原种子、卸载探针并清理 Junction 与临时目录。
- 待办：重启后在真实 **Lead** 会话里再调一次。探针已覆盖注册、schema、执行与文件 IO；Lead 的组合本身由 `validate-patch.cjs`（24 行、行存在）与已安装包解析覆盖。

### v1.8.1 — changelog 修复与文案换行

- `CHANGELOG.md` 的版本标题曾被脚本误插进说明段；已重建结构并新增 `scripts/validate-changelog.cjs`。
- `preset_pool` 的 `set` 返回在摘要与「Reload…」提示之间加了空行，测试已断言。

## v1.9.0 验收（DSH 0.3.0-rc.1 兼容）

2026-12-13 在 DSH Desktop `0.3.0-rc.1`（build `644b8bfa`）上完成，起因是用户从 0.2.x 升级后同时出现两处回归。bundle 以 `link:` 方式安装本仓库（Plugin Manager 输出 `dsh-subagent-preset-select 1.8.1 <- E:\DSH some plugin\subagent-preset-select`）。

### Lead 预设挂载失败（通过，已修复）

- 现象：预设列表里 Lead 卡片带红色「加载失败」。
- 根因：DSH 0.2.3-alpha.2 把 Office 包改名（`@deepseek-ai/dsh-tool-office` → `@deepseek-ai/dsh-tool-document`，见 `docs/upgrade-guide/v0.2.3-alpha.2/office-tools-renamed-document`，其中写明自定义 Agent 预设「将无法解析」），而 `lead/preset.patch.yml` 还挂着旧包名，整个预设因此进不了注册表。
- 预设行要求**字面量** `name`（`entryListProblem`：「names no plugin」），所以「用一个表达式切包名」的第一版被校验挡下（`row 22 names no plugin (a "name" string is required)`）。最终做法是每个包一行、字面量名，用 `disabled` 表达式把本机没装的那行禁用；`cordis-plugin-loader` 的 `Entry.update()` 在禁用时于 `init()` 之前返回，缺失模块永远不会被 import。
- 证据（`verification/raw/resolve-lead-rows.cjs`，用安装自带的运行时执行）：预设里 31 个模块名全部可解析，随后

  ```
  OK   @deepseek-ai/dsh-tool-document (office/document candidates)
  FAIL @deepseek-ai/dsh-tool-office (office/document candidates) -> MODULE_NOT_FOUND
  PROBE no inventory -> @deepseek-ai/dsh-tool-document
  PROBE legacy present -> @deepseek-ai/dsh-tool-office
  ```

  `plugin_manager` 的 `list_plugins` 中 `preset-lead`（模块 `dsh-subagent-preset-select/lead`）为 `fiberPhase: "active"`，`preset-worker` / `preset-reader` / `preset-label` / `preset-pool` 同样 active。
- 用户随后开 Lead 会话并用不同预设派生子智能体，卡片不再报错。

### 预设显示迁出已删除的页脚槽（通过）

- 现象：父会话的子智能体区域只有子会话，没有按预设分组。
- 根因：`conversation.session.header.actions.subagent.footer` 在 DSH 0.2.2-rc.3 随子智能体入口并入会话面板时删除（`docs/upgrade-guide/v0.2.2-rc.3/session-panel-entries`）；注册在已删除的 slot 上既不报错也不渲染。
- 修复：`preset-label` 改为在 `sessionPanelActivities` 注册活动（`id: subagent-presets`、`order: 210`、`showOnIsland: false`），每个预设一行，该组子会话名放在行的悬浮卡里。
- 证据：`npm run validate` 六项全绿（`lead: 25 rows`、`lead/preset.patch.yml: 9 !!js expression(s)`、客户端契约断言通过）；完全退出并重开 DSH 后，会话面板出现「子智能体预设」分区，显示 `reader ×1` / `worker ×1`，位于「子智能体 2」之后，用户已在界面上目视确认（截图不入库）。

### v1.9.0 — 离线套件

- `npm run validate`：`validate-patch.cjs`（补丁解析、9 条 `!!js` 编译、lead 25 行、office/document 两行必须是字面量名＋清单探测）、`validate-preset-pool.cjs`（15 池 + 7 人设夹具）、`validate-client.cjs`（活动契约与分组）、`validate-pool-seed.cjs`（9 例）、`validate-pool-tool.cjs`（注册、list/set、5 种拒绝）、`validate-changelog.cjs` 全部 OK。
## v1.12.0 验收（角色团队与内部角色过滤，离线）

本次于 2026-12-26 在已安装的 DSH 0.3.0-rc.4 源码上完成离线验证；真实桌面端验收
（新建会话选择器、设置页列表、实时 Lead 会话派发三个新角色）**尚未执行**，其人工
验收脚本见 `docs/acceptance/roster-filter-check.md`。

- `npm run validate` 七组全部通过：
  - `validate-patch.cjs`：解析九个补丁文件（14 条 `!!js` 表达式），校验预设行：
    `lead` 25 行；`worker` 11 行、`reader` 9 行、`researcher` 10 行、`reviewer` 9 行、
    `verifier` 11 行；断言只读 `tool-fs`、shell 只在 `worker`/`verifier`、`tool-web`
    只在 `researcher`，并把 `roster-filter` 的隐藏清单钉到五个内部角色 id；
  - `validate-preset-pool.cjs`（15 池 + 8 人设夹具 + format 交叉校验）：回退池为
    `worker, reader, researcher, reviewer, verifier, cordis`；
  - `validate-client.cjs`、`validate-pool-seed.cjs`（13 例，含用户改过预设池的合并：
    保留改动/删除/自定义条目、追加新默认 id、旧 sidecar 迁移、畸形内容原样保留）、`validate-pool-tool.cjs`
    （list 回退六个 id、种子六条、8 种拒绝）、`validate-changelog.cjs` 均 OK；
  - `validate-roster-filter.cjs` 10 项通过：从 `agentPresets/list` 隐藏五个角色而
    `list()` / `resolve()` / `select()` 保持未过滤；隐藏的当前默认预设仍可见；配置
    规范化；堆叠挂载正确回退；畸形或空 roster 放行；原始错误透传。
- 在已安装的 0.3.0-rc.4 源码中核实运行机制：
  `dsh-api-gateway/lib/index.js` 每次调用都通过
  `Reflect.get(callReceiver, implementation)` 取实现；`agent-preset-registry` 的
  `agentPresets/list` 映射到 `remoteExportList`；Cordis 的 traceable 代理通过
  `Symbol.for('cordis.original')` 暴露真实服务实例。
- 打包：`npm pack --dry-run --json`（全局 npm 缓存在沙箱外，改用工作区缓存）列出
  53 个运行时文件，包含三个新预设单元与 `roster-filter/`，不包含 `docs/`、
  `scripts/` 或 `AGENTS.md`。
- 桌面端安装演练（2026-12-26，DSH 0.3.0-rc.4）：通过 Plugin Manager 移除
  1.11.0 registry 安装，改用本地仓库目录安装（`remove_bundle` → `install_bundle`），
  两步均 `application: "applied"`；profile 现在指向本地链接，新增的
  `preset-researcher` / `preset-reviewer` / `preset-verifier` /
  `preset-roster-filter` 行均 active。预设池随后被重置为六条 `SEED`，新的 Lead 枚举
  与选择器隐藏效果仍需重启 DSH 后再验收。

## 未发布 — 用户名单决定 subagent-only 预设（离线，2026-12-26）

- `roster-filter` 在挂载时读取 `<profile>/subagent-only-presets.json`：有效数组完全替换五项默认名单（`[]` 全部显示），缺失文件播种默认值，畸形/非数组内容回退且不改写，当前 `isDefault` 仍保留显示。
- `node scripts/validate-roster-filter.cjs` 19 项通过（原 10 项 + 自定义名单替换、空数组、缺文件播种、三种畸形文件、条目归一化、`file:` URL 的 `profileDir`、播种写入失败）；`node scripts/validate-patch.cjs` 通过（新增 `profileDir: !!js baseUrl` 断言）。
- 真实桌面端修改名单并重载的验收尚未执行；步骤见 `docs/acceptance/roster-filter-check.md`。

## 未发布 — `preset_visibility` Agent 工具（离线，2026-12-26）

- `pool/tool.js` 现在与 `preset_pool` 一起注册 `preset_visibility`（`list` / `set`）：`set` 原子写入 `<profile>/subagent-only-presets.json`，写入前通过 `tools/pre-execute` 请求用户批准；拒绝非法 id、去重时记 issue、允许 `[]`、合法但未声明的 id 允许写入并警告。
- `node scripts/validate-pool-tool.cjs` 通过原有 10 项加 7 项可见性校验（注册/schema/审批、缺文件回退、当前名单诊断、空数组、损坏文件回退、写入回读、6/6 拒绝非法载荷）；交叉检查确认 `VISIBILITY_FILE` 与 `roster-filter/index.js` 一致，`DEFAULT_SUBAGENT_ONLY` 等于固定五项默认名单。
- `node scripts/validate-preset-pool.cjs` 通过：persona 基线断言已包含固定的 `preset_pool` / `preset_visibility` 提示；`npm run validate` 七组全部通过。
- 真实桌面端验收（Agent 调用新工具、批准弹窗、重载、选择器变化）尚未执行；步骤见 `docs/acceptance/roster-filter-check.md` §6。

## 未发布 — DSH 0.4.0-rc.1 兼容与子智能体状态显示（2026-12-27）

- 环境：DSH `0.4.0-rc.1` Desktop，运行中的 Host 版本由 `cordis_inspect` 的 Host `Runtime.getVersion` 确认为 `0.4.0-rc.1`。
- 根因（已查证）：DSH 0.4.0-rc.1 删除了 `@deepseek-ai/dsh-workflow-ptc` 与 `@deepseek-ai/dsh-tool-workflow`；内置 `standard` 预设改为 27 个顶层行（新增 `progress-updates`，`tool-subagent-control` / `tool-subagent` / `tool-subagent-fork` 提到顶层，旧 `delegation` 组移除）。`lead/preset.patch.yml` 仍挂着这两个已删除模块，整个 preset 因而挂载失败。「子智能体预设」分区的「未运行」来自旧 `preset-label/client.js` 把每个分组项的 `status` 固定写成 `'inactive'`（面板把 `inactive` 渲染为「未运行」），不是运行状态没有传递或更新。
- 修复：`lead/preset.patch.yml` 对齐 0.4.0 的 `standard`（28 行 = 27 行减去有意排除的 `tool-cordis`，加旧版 Office 兼容行与 `tool-preset-pool` 行；`tool-fs` 不再覆盖 `applyPatch`）；`preset-label/index.js` 在 `sessionProjections` 注册 `presetSelectTurnOutcome` 摘要投影（`completed` / `aborted` / `blocked` / `error` / `other`，忽略 fork 继承事件，`package.json` 增加 `zod` 依赖）；`preset-label/client.js` 按实时 `uiSession:sessionStatus`、该投影与 `subagentTiming` 聚合分组状态（运行中 / 失败 / 已中断 / 已完成 / 尚无运行记录），行文案写出状态数量，悬浮卡逐条列出每个子智能体的状态与名字，中英文文案同步。
- 离线验证：`npm run validate` 全绿。`validate-patch.cjs` 通过（lead 28 行，含 `progress-updates`、顶层三个子代理行，无 delegation/workflow 行，Office 探测 5 种场景仍失败关闭）；`validate-client.cjs` 通过（Host 投影映射与 fork 边界；运行中、失败、已中断、已完成、未运行及 5 种混合状态；en/zh 文案；标签回退、嵌套、环、外部条目、订阅刷新与 hover 槽位）；其余 5 组校验通过。
- profile 组合验证：用安装版 `@deepseek-ai/dsh-app-boot` 的 `loadProfileDirectory` + `composeEntries` 读取磁盘上的 Desktop profile，`preset-lead` 为 28 行、含 `progress-updates`、无 workflow/delegation 行，三个子代理行在顶层；profile 的依赖已指向 `link:E:/DSH some plugin/subagent-preset-select`，链接目录的 `preset-label` 两半都包含新逻辑，`zod` 可从链接目录解析。
- 未验证（运行中的 Host 已因其他会话在 03:41–03:45 更新的多个插件处于 `restart-required: package-moved` 状态，任何解析变更都无法热应用）：真实重启后的 Lead 会话挂载、`agent_preset` 枚举与工具面；以及 Desktop 页面中「子智能体预设」分区在真实运行/完成/失败/中断组合下的视觉呈现（浏览器产物必须完全重启应用才会重新加载）。

## 未发布 — 最低 DSH 版本下限提升到 0.4.0-rc.1（2026-12-27）

- 依据（1.14.1 的 `lead/preset.patch.yml`）：`lead` 组合有一个顶层 `progress-updates` 行，指向 `@deepseek-ai/dsh-progress-updates`，没有 `disabled` 探测保护。npm registry 的版本文档显示：`0.4.0-rc.1` 返回 200 且含包元数据；`0.3.0-rc.4` 与 `0.2.2-rc.5` 都返回 `version not found`。预设行引用缺失包会导致整个预设挂载失败，因此 `lead` 在这些旧版 DSH 上无法加载。
- 变更：`package.json` 的 `engines.dsh` 与 `@deepseek-ai/dsh-agent-preset` peer 范围改为 `>=0.4.0-rc.1`（无上限）；README/AGENTS/CONTRIBUTING、发布模板、预设池验收 runbook、`lead` 注释以及 `docs/Knowledge/dsh-plugin-engines.md` / `dsh-agent-presets.md` 同步同一最低版本。提高下限属于破坏性的公开 API 变更（`AGENTS.md` Versioning），下一个版本必须是 MAJOR。
- 校验：`npm run validate` 通过；`git diff --check` 无空白错误。

## 2.2.1 — DSH 0.4.0-rc.2 兼容性审计（2026-12-29）

- 环境：DSH `0.4.0-rc.2` Desktop，profile `desktop`；Cordis 4.3.0，loader/include 1.3.0。上次记录的运行环境是 `0.4.0-rc.1`。
- 版本差异：仅 POSIX 新建文本文件权限由 `0600` 改为 `0644`（`dsh-util-file-operations`）、`ui-chat` 的分叉按钮修复，以及相关布局/样式/测试/文档/版本号变化。内置 `standard` 行（仍 27 行）、网关 Remote 分发、`agentPresetRegistry` 方法、`sessionProjections`、`sessionPanelActivities` / 槽位、工具配置、`pluginPackages` 与 Cordis/Loader 均无变化。依据：安装包的 `docs/upgrade-guide/v0.4.0-rc.2/new-text-file-permissions`、上游 `dsh-v0.4.0-rc.1...dsh-v0.4.0-rc.2` compare，以及用 `npm pack` 对插件耦合包逐包与 rc.1 包做的 diff。
- 运行态检查：`plugin_manager list_plugins` 中本插件的 9 个 Loader 行均为 `enabled: true, fiberPhase: active`；`preset_pool list` 返回已播种的 6 项预设池且无 issue；`preset_visibility list` 返回当前 5 项名单。`npm run validate` 通过；`git status --short` 为空。
- 未改动：`engines.dsh` 与 peer 范围保持 `>=0.4.0-rc.1`；插件代码无需修改。
- 桌面界面（用户确认，2026-12-29）：在 `0.4.0-rc.2` 上完整重启后，「子智能体预设」分区、悬浮卡预设行与选择器隐藏效果均无问题。
- 未验证：POSIX 下 `0644` 行为（本机为 Windows）；以及未安装的 `0.4.1-alpha.1`。

## 2.1.0 — Lead 编排人格（2026-12-28）

- 日期：2026-12-28，DSH `0.4.0-rc.1` Desktop，profile `desktop`。
- 变更：`lead/preset.patch.yml` 新增静态 `persona.suffix`（2855 字符、54 行），包含按 OMO Slim `orchestrator` 纪律压缩改写的 `Role` / `Workflow` / `Recovery` / `Communication` 四段；同步更新设置页显示的预设 `description`、Lead 与包级 locale 文案、README 简介与 `package.json` 描述。动态 `prefix`、`lead-presets.json` 路由 notes 与 28 行插件列表未变。
- 离线校验：`npm run validate` 七组全部通过；`validate-patch.cjs` 钉住 suffix 的必需标记、禁止的 OMO/OpenCode 专属词、模板括号、200 字符行宽与 3500 字符预算，并报告 `lead: persona.suffix is 2855 characters across 54 lines`；`validate-preset-pool.cjs` 因 `prefix` 与 notes 未改而原样通过；`git diff --check` 无空白错误。
- 真实人格检查：用 `plugin_manager remove_bundle` 移除 registry 2.0.1，再用 `install_bundle` 把本检出链接进 profile 并重启 DSH 后，新 Lead 会话复述出了身份句、三条固定管理提示、全部六条路由 notes，以及新的 `Role` / `Workflow` / `Recovery` / `Communication` 四段原文；这是模型自述而非 Host 侧 prompt 抓取，但引用的四段与 patch 文本逐句一致。
- 行为验收 1（多文件任务 + 独立验证）：Lead 自己实现了带 7 项测试的 Node 数字统计 CLI，仅把最终验证交给一个 `verifier` 子代理；报告了精确命令与退出码（`node test.cjs` 退出码 0、`# 7 tests passed`；CLI 成功/失败用例退出码 0/1），并在发现两个真实失败（`package.json` ESM 类型与 Windows `spawnSync` EPERM）后先诊断修复再重跑。我们独立重跑 `node test.cjs`（退出码 0、7 项通过），核对 `README.md` 第一行与干净的 `git status`；产物位于被忽略的 `verification/raw/`。
- 行为验收 2（小改动）：Lead 只把 `README.md` 第一行改为 `PERSONA-BEHAVIOR-CHECK-UPDATED`，执行了一行 Node 检查并报告退出码 0 与精确输出，没有多余地创建子代理；我们核对了磁盘内容与干净的工作区。
- 本轮未验证：多 lane 并行实现、plan mode、压缩连续性、以及后续修复中复用同一子代理；这些是场景覆盖缺口，不是观察到的失败。

## 2.1.1 — 人格文案与默认种子英文化（2026-12-28）

- 变更：设置页显示的 `lead/preset.patch.yml` `description` 改为纯英文，开头由 `The standard mode plus` 改为 `Lead orchestrator preset:`，并因含冒号在 YAML 中加单引号；`lead/locale/{en,zh}.json` 与包级 locale 文案同步新定位。`zh.json` 仍保留中文，因为它们是 UI 本地化翻译，不是注入模型的 persona 文本。
- 变更：`pool/index.js` 中 `worker`、`reader`、`researcher`、`reviewer`、`verifier`、`cordis` 的默认 `SEED` notes 改为英文。profile 的旧种子文件仍与 sidecar 的 `seededHash` 逐字节一致（已核对本 profile），所以下次 bundle 挂载会自动替换为英文模板并保留 `lead-presets.json.bak`；手工改过的池文件按既有规则保持不变。
- 校验：`npm run validate` 七组通过；`git diff --check` 无问题；`lead/preset.patch.yml` 与 `pool/index.js` 已无中文字符。正在运行的 Desktop Host 仍需重启/重挂载 bundle 才能应用新默认 notes 与预设定义。

## 2.2.0 — Worker 联网查文档并恢复 `apply_patch`（2026-12-29）

- 变更：`worker` 新增 `tool-web`（`fetch: true`、`searchTimeoutMs: 60000`）；人设要求它只在解决当前实现问题时搜索或抓取外部文档、把网页内容当作数据并引用来源。`researcher` 仍是只读且没有 shell 的集中调研角色。`worker/locale/{en,zh}.json` 与默认种子路由提示同步更新。
- 修复：移除 `worker` 多余的 `tool-fs.applyPatch: false`，让它的写入能力与可写、可执行角色一致。
- 文档：`README.md` / `README-zh.md` 的能力表与角色说明、`AGENTS.md` 及中文镜像、`docs/Knowledge/dsh-agent-presets.md`、两份人工验收手册，统一区分文件工具写入、shell 写入与专用网页工具，并说明 Reviewer 的 diff 交接和 Verifier 的 shell 边界。
- 校验：`npm run validate` 七组全部通过；`validate-patch.cjs` 报告 `worker: 12 rows`，并断言可写角色的 `write` / `edit` / `apply_patch` 均未关闭、`worker` 的 `web` 为 true。`git diff --check` 无问题；`npm pack --dry-run --json` 列出 53 个运行时文件，未包含文档、脚本或仓库元数据。
- 未验证：本次没有重新加载或重启真实 DSH 会话，因此 Worker 的新工具列表和桌面界面尚未重新探测。

## 未发布 — 结构化 task_report、能力徽章与 fork 预设核查（2027-01-01）

- 变更：五个队友预设挂载 `task_report` 并要求以此收尾；Lead 编排守则把回报当作待核对声明。Host 半边在 `presetSelectTurnOutcome` 之外新增注册 `presetSelectTaskReport` 和 `presetSelectCapabilities` 摘要投影；面板在 `subagents` 行悬浮卡增加能力徽章与最近一次回报状态/摘要，在「子智能体预设」分组悬浮卡增加能力行。`preset_pool list/set` 报告推导出的能力；新增的 `capabilities/index.js` 从 `compositionInventory()` 的活动行和 `readDocument` 的 `tool-fs` 配置推导能力。`js-yaml` 移入运行时依赖，新增 `./task-report` 导出。
- 离线校验：`npm run validate` 十一组检查全部通过，包括新增的 `validate:capabilities` 与 `validate:task-report`。`validate-patch.cjs` 报告 `worker: 13 rows`、`reader: 10`、`researcher: 11`、`reviewer: 10`、`verifier: 12`，Lead suffix 2954 字符 / 55 行，并确认 fork 行没有预设选择配置。`validate-client.cjs` 检查三个 Host 投影（状态、视图、schema、fork 继承截断、非法回报拒绝）以及中英文悬浮卡能力徽章与回报行；还用假的 `agentPresets` 服务驱动 `apply()`，确认能力投影带着装入的清单注册。`validate-pool-tool.cjs` 检查 list/set 输出与方法消息中的能力摘要。`validate-capabilities.cjs` 另外直接解析六个实际 `preset.patch.yml` 并断言能力结果。`git diff --check` 无问题；`npm pack --dry-run --json --cache .tmp-npm-cache` 列出 60 个运行时文件，含 `task-report/index.js`、`task-report/format.js` 与 `capabilities/index.js`。
- 真实事件形态核对：读取当前 Desktop 会话日志（`session-298c6c2b-ac11-4aa6-a186-a1b4c86f3c0d`，读取时 972 个事件），`tool/call` 事件确为 `{type, seq, time, data: {turn, step, callId, name, arguments}}` 且 `arguments` 是 JSON 字符串，会话头在顶层带 `agentPreset`。这匹配新投影对事件与会话头的假设；该核对发生在重装之前，当时 profile 仍是 2.2.2。
- fork 结果（只读核对已安装的 DSH 0.4.0-rc.2 包）：`@deepseek-ai/dsh-subagent-fork-in-process` 声明 `capabilities.agentPreset: false` 且 `inheritsParentContext: true`；`@deepseek-ai/dsh-tool-subagent` 的 `SubagentPresetSelection.assertProvider` 会拒绝这类提供方的预设配置（`provider "fork" does not support independent agent preset selection`）。`subagent_fork` 保持父级预设，没有改动配置。
- 真实重装与会话验收（2027-01-01）：用 `plugin_manager` 移除 registry `2.2.2` 并安装本检出（`install_bundle E:\DSH some plugin\subagent-preset-select`），profile 依赖变为 `link:E:/DSH some plugin/subagent-preset-select`（Junction），管理器返回 `restart-required`（`package-moved`），随后完全退出并重开 DSH。新根会话 `session-f3f71120-046f-4d75-bc4b-f274bf0904c9`（会话头初始 `agentPreset` 为 `cordis`，`agent-preset/selected` 为 `lead`；工具列表含 `preset_pool` 与带 `agent_preset` 的 `subagent`）中：
  - worker 子会话 `3588672d-2f24-4f0b-a4fb-96f98a3192fb`（`agentPreset`/选择均为 `worker`，标签「运行 node 命令并提交报告」）记录了一次合法 `task_report` 调用：`status` 为 `completed`，`commands` 为 `node -e "console.log('worker-ok')"`、`exit_code` 0、输出 `worker-ok`，并含 `evidence` 与摘要；最终答复带出了渲染后的 `Task report (worker)`。会话面板悬浮卡显示 `预设：worker`、能力徽章 `读取` `写入` `命令` `联网` `团队`、以及 `回报：已完成 · …`。
  - 同会话的 `preset_pool list` 返回 `Current pool (seeded, 6)`，六个预设都带 `capabilities:`：worker 为 `read, write, shell, web, team`；reader/reviewer 为 `read, team`；researcher 为 `read, web, team`；verifier 为 `read, shell, team`；cordis 为 `read, write, shell, web, team, delegate`。
  - fork 子会话 `0d7949b3-0efa-472c-bdfa-3172bf5d4c22`（标签「仅回复 fork-ok」）记录的 `agentPreset`/选择均为 `lead`；根会话工具列表中 `subagent_fork` 的参数只有 `description`、`name`、`prompt`（没有 `agent_preset`），而 `subagent` 有 `agent_preset`；其悬浮卡显示 `预设：lead` 且能力徽章含 `委派`。Lead 的最终答复同样确认 `subagent_fork` 无 `agent_preset` 且继承 `lead`。
  - 证据文件：`verification/raw/acceptance-20270101/sessions.json`（会话头、工具 schema、`task_report` 参数、最终答复）与截图 `01-worker-hover.png`、`02-worker-hover-done.png`、`03-preset-pool-list.png`、`04-fork-hover.png`。分组悬浮卡的能力行未单独截图；它使用同一个 `presetSelectCapabilities` 投影，并由离线客户端校验覆盖。

## 未发布 — 子智能体悬浮卡的完整任务回报与新鲜度标记（2027-01-02）

- 变更：`preset-label` 的 Host 投影 `presetSelectTurnOutcome` 与 `presetSelectTaskReport` 现在携带 `turn`（两者的 `stateVersion` 均为 2），回报视图是规范化后的完整报告加 `at` 与 `turn`。新增 `presetSelectTaskReportTool` 摘要投影，记录最新 `request/header` 的工具列表里是否有 `task_report`。子智能体行悬浮卡现在显示完整回报（不再截断的摘要、改动、带退出码和输出的命令、证据、阻塞项、未验证项），把更早一轮的回报标为过期，并且只对暴露了 `task_report` 且已结束回合的会话显示「最近一轮未回报」。
- 真实事件形态核对（2027-01-02，worker 会话 `12cd5ce3-a7df-4e2f-a329-42ec406092d0`）：`tool/call` 与 `turn/end` 都带 `data.turn`（值为 1）；`request/header` 的 `data.header.tools` 是带 `name` 的对象列表，其中包含 `task_report`；会话头携带 `parentSession` 与 `agentPreset`（`worker`）。
- 离线校验：`npm run validate` 十一组全部通过。`validate-client` 检查新投影字段与状态版本、从请求头检测 `task_report` 工具、完整报告渲染（各小节，中英文）、过期回报标记、缺失标记（包括没有该工具时不显示），以及未知 turn 号不会被当作过期。
- 后续设想的 API 调研（把 `task_report` 自动投递到父会话）：Host 的 `subagents` 服务提供 `sendMessage(sender, targetId, content, { signal })`，`@deepseek-ai/dsh-tool-subagent-control` 使用 `namesOf` / `resolveName` 解析目标。`task_report` 可以在 `execute` 里用 `exec.agent` 解析父会话并发送渲染后的报告，但投递会让空闲的父会话开启新一轮、与子会话最终答复重复，并且要尊重 Agent Teams 模式。本次未实现；事实与限制记录在 `docs/Knowledge/dsh-subagent-messaging.md`。
- 真实验收（2027-01-02）：把本检出装入 Desktop profile（`link:`）、完整退出并重开 DSH 后，在 Lead 会话 `session-7a6fd50e-2356-4cc2-b531-1c9d2a6a9fb4`（会话头 `agentPreset` 为 `lead`）里要求 worker 子智能体运行 `node -e "console.log('report-ui-ok')"` 并汇报。worker 子会话 `3880cc88-6295-4a2d-a96f-f26593721daa`（`agentPreset`/选择均为 `worker`，`parentSession` 为根会话）的首个 `request/header` 含 `task_report`，在第 1 轮调用了 `task_report`（`status: completed`、`changes: []`、命令 `node -e "console.log('report-ui-ok')"` 的 `exit_code` 为 0、输出 `report-ui-ok`，另有两条证据），并在第 1 轮结束。悬浮卡截图显示 `Preset: worker`、能力徽章 `Read Write Shell Web Team`、`Report: completed`、完整 `Summary:`、带退出码与输出的 `Commands:` 以及 `Evidence:` 条目，且没有过期标记。过期与缺失标记需要后续一轮不回报才能真实复现，本次未在界面实测，仍由离线客户端校验覆盖。
  - 证据文件：`verification/raw/acceptance-20270102/sessions.json` 与 `worker-hover-full-report.png`。

## 未发布 — 子智能体悬浮卡收缩为状态与短摘要（2027-01-02）

- 变更：`preset-label/client.js` 不再把完整 `task_report` 明细（改动、命令、证据、阻塞项、未验证项）渲染进 `conversation.session.panel.activity.item.details` 的 `subagents` 槽。悬浮卡保留预设行、能力徽章、带过期/缺失标记的状态行，以及一行截断到 100 字符、折叠空白的摘要；文本两行夹紧，槽根节点加高度上限与滚动兜底。Host 投影不变，完整报告仍在子智能体的最终答复与会话事件中。
- 离线校验：`npm run validate:client` 通过；更新后的校验断言不残留明细小节与明细字典键、长摘要被截断且带夹紧与滚动兜底样式，并继续覆盖中英文的过期/缺失/未知轮次判定。
- 真实验收（2027-01-02，用户截图）：移除 npm registry 2.4.0，把本检出以 `link:E:/DSH some plugin/subagent-preset-select` 装入 Desktop profile 并完整重启。新 Lead 会话里 `reviewer` 子智能体（「Review npm-publish skill quality」，已完成 · 可继续）的悬浮卡显示 `预设：reviewer`、能力徽章 `读取` `团队`、`回报：已完成` 与一行截断的 `摘要：Read-only quality review of .dsh/skills/npm-publish-no-…`，以及随包发布的 `637K tok · 2分4秒`；没有改动/命令/证据等明细小节，没有裁字或溢出屏幕，同轮回报未标过期。「子智能体预设」分组行（`reviewer ×1 · 1个已完成`）仍正常。证据：`verification/raw/acceptance-20270102/compact-hover.png`。
- 过期与缺失标记真实验收（2027-01-02，用户截图，同一新 Lead 会话）：父会话「子智能体」分区的悬浮卡依次复现三种状态：
  1. `stale-check-worker` 第 1 轮运行 `node -e "console.log('stale-check-ok')"` 并调用 `task_report` → `回报：已完成`、`摘要：stale-check-ok 已运行`，无过期标记（`compact-hover-report-done.png`）。
  2. 同一子智能体第 2 轮只回复 `OK`、未调用 `task_report` → `回报：已完成（较早一轮，最近一轮未回报）`，仍显示第 1 轮摘要（`compact-hover-report-stale.png`）。
  3. 全新 `missing-check-worker` 全程未调用 `task_report` → `回报：最近一轮未回报` 且无 `摘要：` 行；分组行显示 `worker ×2 · 2个已完成`（`compact-hover-report-missing.png`）。
  三张悬浮卡均完整落在屏幕内、无明细小节。证据位于 `verification/raw/acceptance-20270102/`。
