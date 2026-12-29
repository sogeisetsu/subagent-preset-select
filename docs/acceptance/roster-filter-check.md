# ROSTER-FILTER-CHECK — 内部角色不出现在主会话选择器与设置列表

这是一份可重跑的人工验收脚本：验证 `roster-filter` 单元通过 profile 目录的
`subagent-only-presets.json` 决定哪些预设从新建会话的预设选择器与 **设置 → Agent 预设**
列表隐藏（默认名单为 `worker` / `reader` / `researcher` / `reviewer` / `verifier`），
同时不破坏 Lead 的指派与已有会话。**不要**在自动化会话里直接照做——需要真实 Desktop 界面与
一次应用重启。

## 0. 前置

- DSH `0.3.0-rc.4` Desktop，profile `desktop`；本 bundle 已安装并启用。
- 确认 bundle 的所有行（`preset-lead`、五个角色预设、`preset-roster-filter`、`preset-pool`、`preset-label`）
  都在 **插件** 页处于启用/正常状态。
- profile 目录下的 `subagent-only-presets.json` 已由首次挂载生成，内容为五个角色 id。

## 1. 新建会话的选择器

1. 打开新建会话页面，展开输入框上方的预设选择器。
2. 期望：只出现主智能体候选——内置预设（`standard`、`chat`、`ptc`、`minimal`、`cordis`，随宿主
   开关与版本而定）和本插件的 `lead`；**不出现** `worker`、`reader`、`researcher`、`reviewer`、
   `verifier`。
3. 不要手动编辑 profile 文件来测试这一条：选择器读的是 `agentPresets/list`。

## 2. 设置页的 Agent 预设列表

1. 打开 **设置 → Agent 预设**。
2. 期望：列表与第 1 步一致，五个内部角色不出现；`lead` 仍出现且可设为默认。
3. 期望：`standard` 等内置预设在列表中照常可见，未被影响。

## 3. 子智能体指派仍然正常

1. 新开一个 **Lead** 会话，分别要求它使用 `researcher`、`reviewer`、`verifier` 各派一个子智能体；
   另派一个 `worker` 和一个 `reader`。
2. 期望：全部指派成功；子会话 header 显示的预设与传入的 `agent_preset` 一致。
3. 期望：`researcher` 能调用 `web_search`/`web_fetch` 且没有 shell；`reviewer` 只读且没有 shell；
   `verifier` 能跑测试/命令，文件工具只读但 shell 仍可写（例如构建产物）；`worker` 可写、可跑命令，
   并能调用 `web_search`/`web_fetch`；`reader` 只读且没有 shell。
4. 打开一个已记录预设为 `worker` 或 `reader` 的旧会话（或先以程序方式选一个隐藏预设为根预设），
   期望会话仍能恢复并显示预设名。

## 4. 默认值保护与回退

1. 若某隐藏预设恰好是当前默认值（`isDefault: true`），期望它仍可见于选择器（防止空白会话落到
   看不见的预设）；正常情况下无法通过 UI 把它设为默认。
2. 新建会话选择器里不出现任何内部角色即表示过滤生效；如果它们重新出现，检查
   `dsh-api-gateway` 是否仍在每次调用时用 `Reflect.get(callReceiver, implementation)` 取实现
   （见 `docs/Knowledge/dsh-preset-roster-filter.md`），此时不是挂载失败，只是过滤失效。

## 5. 用户名单覆盖与自定义预设

1. 把 profile 目录的 `subagent-only-presets.json` 改成 `["worker", "my-custom"]`（`my-custom` 需先由自己的
   bundle 声明并启用），在 **插件** 页把本 bundle 关一次再打开（或重启 DSH），新建会话：
   期望列表里 `worker` 和 `my-custom` 不出现；`reader`/`researcher`/`reviewer`/`verifier` 重新出现，
   可作为主智能体预设选择。Lead 仍可把 `worker` 或 `my-custom` 用作子智能体。
2. 把同一文件改成 `[]`，重载后新建会话：期望所有已声明预设（包括五个内部角色和自定义预设）都出现。
3. 把文件改写成无效 JSON（例如 `{ bad`）或非数组，重载：期望回退到内置五项、五个内部角色重新被隐藏，
   且该文件内容**未被改写**。
4. 删除该文件并重载：期望文件自动重新生成，内容恢复为五项默认名单。
5. 在用户名单列出当前默认预设，重载后打开选择器：期望该默认预设仍可见（默认值保护）。

## 6. 通过 Agent 的 `preset_visibility` 工具管理

1. 新开一个 **Lead** 会话，要求「列出当前只能当 subagent 的预设」；期望 Agent 调用
   `preset_visibility`（`list`），结果与 `subagent-only-presets.json` 当前内容一致。
2. 把已声明但不在名单里的自定义预设（例如 `my-reviewer`）要求「设为只能当 subagent，并保留现有名单」；
   期望 DSH 先弹出写入批准，批准后工具写入整份新名单并提示重载+新开会话；重载 bundle 后，
   新会话选择器里 `my-reviewer` 与原有内部角色都不出现。
3. 要求「让新会话选择器显示全部预设」；期望批准提示显示 none，写入后的文件为 `[]`；重载后
   所有已声明预设都可见。
4. 要求把非法 id（例如 `Bad Id`）写进名单；期望工具直接拒绝且文件不变。
5. 要求写入合法但未声明的 id（例如 `ghost`）；期望文件写入成功且结果带「unknown preset id」警告。
6. 在批准弹窗里拒绝一次 `set`；期望文件内容保持不变。

## 7. 范围说明

这是选择界面层面的隐藏，不是 Host 权限：程序化调用仍可把内部角色选作根会话预设，直到 DSH
上游提供 `hidden`/`subagentOnly` 声明字段（诉求见 `docs/upstream/preset-visibility.md`，
已作为评论补到 #15234）。名单里写自定义 id 时不需要校验其是否已声明；未声明的 id 不会匹配
任何预设行，会在对应预设声明并启用后生效。
