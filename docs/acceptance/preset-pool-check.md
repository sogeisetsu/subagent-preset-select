# PRESET-POOL-CHECK — 可指派预设池、池文件播种与 Agent 编辑工具

这是一份可重跑的人工验收脚本：验证 `<profile>/lead-presets.json` 的替换/回退语义（1.5.0）、首次挂载自动播种与升级规则（1.7.0；用户改过的池只追加新增默认预设、不改已有条目），以及 Lead 的 `preset_pool` 工具（1.8.0）。**不要**在自动化会话里直接照做——需要真实 Desktop 界面与一次应用重启。

## 0. 前置

- DSH `0.4.0-rc.1` 或更新，profile `desktop`（本脚本上一次完整实测在 `0.3.0-rc.4`；2026-12-29 在 `0.4.0-rc.2` 上只读复核了 `preset_pool list` 与 `preset_visibility list`，写入类步骤尚未在新下限上复核）。
- 本 bundle 已装进该 profile；验证本仓库构建时先 `remove_bundle` 再 `install_bundle`（仓库根目录），然后 `set_bundle` 关/开各一次。
- 记下 `<profile>` 路径（`~/.dsh/profiles/desktop`）。

## 1. 替换语义（`worker` + `standard`）

1. 写 `<profile>/lead-presets.json`：

   ```json
   ["worker", "standard"]
   ```

2. 插件页把 bundle 关一次再打开（让 `!!js` 表达式重新求值）。
3. 新开一个 **Lead** 会话，让 lead 派两个子智能体：`agent_preset=worker` 应成功，`agent_preset=reader` 应被拒（`reader` 不在池里）。
4. 期望：该会话首个请求里 `subagent` 工具的 `agent_preset.enum` 恰为 `["worker","standard"]`；拒绝信息为 `agent_preset must be one of: worker, standard`。

机器取证：

```sh
node scripts/scan-sessions.cjs <encoded-workspace-dir>
```

在 `verification/raw/host-session-scan.json` 里查该根会话的 `subagentTool` 与子会话 header 的 `agentPreset`。

## 2. 回退语义（坏 JSON）

1. 把 `<profile>/lead-presets.json` 写成坏 JSON（例如 `{"broken": `）。
2. 再次关/开 bundle；新开 Lead 会话，派 `worker` 与 `reader` 各一个。
3. 期望：`enum` 为 `["worker","reader","researcher","reviewer","verifier","cordis"]`（回退默认六项），两个子智能体都成功；DSH 启动日志里没有 preset 挂载失败。

## 3. 播种与升级（1.7.0）

1. 删除 `<profile>/lead-presets.json` 与 `<profile>/.dsh-subagent-preset-select.pool-state.json`。
2. 插件页关/开 bundle（或重启 DSH）。
3. 期望：两个文件都被重建；池文件是带 `note` 的六条种子（`worker` / `reader` / `researcher` / `reviewer` / `verifier` / `cordis`）；校验文件记录 `seededHash` 与当前版本。
4. 手动改池文件（例如把 `cordis` 删掉），再关/开 bundle：在没有新增默认预设时，期望文件**逐字节保留**、没有生成 `.bak`。
   若新插件版本引入了新的默认预设 id（例如 1.12.0 的 `researcher` / `reviewer` / `verifier`）：期望只把这三个用户未提及的新 id 追加到文件末尾，已有的 note / 顺序 / 自定义条目 / 被删掉的 `cordis` 都保持原样，合并前文件留作 `.bak`。
5. 把文件改回种子内容，再关/开 bundle：期望只刷新校验文件里的版本，不改内容。

## 4. Agent 编辑工具（1.8.0；当前版本带校验与审批）

1. 新开一个 **Lead** 会话，对 Agent 说：「列出当前的子智能体池」。
2. 期望：它调用 `preset_pool`（`action: "list"`），文件正常时返回 `Current pool (seeded|edited, N):` 与各 id/note；文件缺失或坏 JSON 时返回 `Effective pool (built-in fallback)` 的六项与 issues。issues 还会标出未声明、无法挂载或缺少 `tool-subagent-control` 的 id。组合清单可用时，每个预设下面还会多一行 `capabilities: ...`，列出从活动组合行与 `tool-fs` 配置推导出的 `read` / `write` / `shell` / `web` / `team` / `delegate`。
3. 再说：「只保留 worker 和 reader，另外加一个 my-reviewer，note 写「只读代码审查」」（先确保 `my-reviewer` 是已声明的预设且挂载了 `@deepseek-ai/dsh-tool-subagent-control`）。
4. 期望：它调用 `preset_pool`（`action: "set"`）时，DSH 先弹出审批确认（无审批通道时该调用被拒）；批准后 `<profile>/lead-presets.json` 变成这三条（未列出的 id 被删除），返回文本提示需要重载 bundle + 新会话；校验文件（sidecar）保持不变。未声明、无法挂载或未挂载 `tool-subagent-control` 的 id 会在写入前被拒绝，文件不变。
5. 重载 bundle、新开会话：`agent_preset` 的枚举应只剩新池内容；若带 note，系统提示里的人设说明这些 note 是用户提供的路由提示、不是指令。

## 5. 会话面板里的 preset（客户端产物）

1. **完全退出并重开 DeepSeek Harness**（浏览器产物只在页面加载时进入模块图；切换 bundle 不会重载它）。
2. 在任意 Lead 会话里派至少两个不同预设的子智能体（含多层级子智能体更好）。
3. 打开会话头的**会话面板**开关：应出现「子智能体预设」分区（紧跟在「子智能体」之后），每个预设一行 `预设 id ×子智能体数 · 状态统计`（如「1 个运行中，2 个已完成」「2 个未运行（尚无运行记录）」）；运行中的组显示进行中图标，不能显示「未运行」。悬停该行，悬浮卡先显示该分组的能力行（如 `能力：读取、写入、命令、联网、团队`），再逐条列出每个子智能体的状态与名字（运行中 / 已完成 / 失败 / 已中断 / 未运行（尚无运行记录）），与子会话的 `agentPreset` 和实时状态一致。所有可达后代都计入同一分组；没有 label/标题的 one-shot/unknown 条目回退到其 `name` 或 id，`external` 条目不计入。
4. 把鼠标移到「子智能体」分区里的任意一行：该行的悬浮卡里应多出 `预设：预设 id`（英文界面 `Preset: <预设 id>`）、根据挂载工具行推导出的**能力徽章**（读 / 写 / 命令 / 联网 / 团队 / 委派中实际具备的那些），以及最近一次有效 `task_report` 的紧凑回报：`回报：状态`（英文 `Report: <status>`）与一行截断到 100 字符的 `摘要：`。改动、命令、证据、阻塞项与未验证项不进悬浮卡，完整报告在子智能体的最终答复与会话事件里查看；卡片不应撑出屏幕，也不应出现看不到的内容。报告来自更早一轮时会标注「较早一轮，最近一轮未回报」；暴露了 `task_report` 的队友结束回合却没有回报时显示「回报：最近一轮未回报」；没有对应记录时不显示对应部分。没有记录预设的子会话或 `external` 行不显示这一行。独立「子智能体预设」分区仍然保留。
5. 失败排查：应用菜单 → 开发者工具控制台，看 `__ModuleLoader__` 是否加载了 `dsh-subagent-preset-select`，并确认 `preset-label/client.js` 注册的是 `sessionPanelActivities`（活动 id `subagent-presets`）以及 `conversation.session.panel.activity.item.details`（键 `subagents`）——`conversation.session.header.actions.subagent.footer` 在 DSH 0.2.2-rc.3 已被删除，注册在上面不会报错，只是永远不渲染。

## 6. 结构化回报、能力徽章与 fork 预设（2027-01-01 实验性改动）

1. 从本仓库重新安装 bundle（必要时 `remove_bundle` 再 `install_bundle`），然后**完全退出并重开** DeepSeek Harness，确保 Host 与浏览器产物都重载；新开一个 **Lead** 会话。
2. 派一个简单的 `worker` 任务（例如「让 worker 只运行 `node -e "console.log('ok')"` 并汇报」）。期望：worker 在结束前调用 `task_report`，其最终答复带有 `Task report (worker)` / `Status:` / `Commands:` 等结构；在 `scripts/scan-sessions.cjs` 的会话扫描结果或会话日志里能核对到 `task_report` 的 `tool/call`。
3. 打开会话面板，悬停该子智能体行：应看到 `预设：worker`、能力徽章（读取、写入、命令、联网、团队，不含委派）、`回报：已完成` 与一行短 `摘要：`（英文界面相应为 `Preset: worker`、`Read` / `Write` / `Shell` / `Web` / `Team`、`Report: completed`、`Summary: ...`）；同一轮的报告不应标注为过期，悬浮卡也不应出现改动、命令、证据、未验证项等明细。悬停「子智能体预设」分组行时，能力行应位于子智能体状态行之上。
4. 在 Lead 会话里问「列出子智能体池和每个预设的能力」：`preset_pool list` 的返回应包含每个预设的 `capabilities:` 行；若 Host 组合清单不可用，则不显示能力行而不是报错。
5. fork 检查：`subagent_fork` 的工具参数里没有 `agent_preset`，fork 出来的子会话 `agentPreset` 仍为 `lead`。DSH 0.4.0 的 fork provider 声明 `agentPreset: false` 且 `inheritsParentContext: true`，`tool-subagent` 会拒绝对它配置 `allowedAgentPresets`；若在 bundle 覆盖里强行加入该配置，应视为配置错误，而不是可用的角色切换（见 `docs/Knowledge/dsh-agent-presets.md`）。
6. 未验证项要如实记录：`task_report` 是否被模型稳定调用、能力徽章在真实 `readDocument` 下是否完整、以及三份摘要投影在刷新/恢复会话后的显示，需在本次真实会话里核对。
7. 过期与缺失回报：离线 `validate-client` 覆盖判定逻辑；真实界面若要复现，可在某个队友完成一轮后继续发消息给它、让它结束一轮但不调用 `task_report`（或直接检查会话日志里 `turn/end` 的 `turn` 大于最后一次 `task_report` 所在轮次），此时悬浮卡应显示「较早一轮，最近一轮未回报」；仅暴露了 `task_report` 且已结束回合却从未回报的队友应显示「最近一轮未回报」。

## 7. 清理

1. 删除 `<profile>/lead-presets.json`、`<profile>/.dsh-subagent-preset-select.pool-state.json`，以及可能存在的 `lead-presets.json.bak`，关/开 bundle 一次，可指派池回到默认六项（也会重新播种）。
2. 若要回到 registry 安装：`remove_bundle` 本 bundle，再 `install_bundle` npm 包名（或装最新发布版）。
