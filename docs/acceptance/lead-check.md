# LEAD-VERIFY — 在 lead preset 的新会话里自检

你是 **lead preset** 的根会话（root agent，名字 `lead`）。本文件是一份自检脚本说明：逐条执行下面各步，把**原始输出**写进 `verification/raw/`，最后写汇总 `docs/acceptance/lead-report.json`，然后回复 `DONE`。

## 0. 环境与纪律

工作区应为本仓库：`<repo>`。

```powershell
New-Item -ItemType Directory -Force '<repo>\verification\raw' | Out-Null
```

- 只写 `verification/` 下的文件；**不要**改仓库源码，**不要** `git` 操作。
- 每一步都调用真实工具，把**工具返回的 JSON 原文**落到 `verification/raw/`；不要润色、不要凭记忆总结。
- `cordis_inspect_query` 的 `platform` / `provider` / `method` 是三个独立字符串参数，不需要额外 `input`。
- `cordis_inspect_query` 的输出可能很大（会被 spill 到临时文件），只要提取需要的字段即可。
- 子智能体的完成是异步通知；创建后用 `list_agents` 或 `wait_agent` 确认它结束后再读它写的文件。读不到文件时最多重试 2 次（等 30 秒），仍失败就把错误原文记进报告，继续下一步。

## 1. 验收 1：自己（lead）的工具定义里有 `agent_preset`

> 实测修正（2026-11-27）：`lead` preset 照抄 standard 的插件列表，**没有** `cordis_inspect_query`
> （只有 `cordis` preset 挂它），所以下面这条调用在 lead 里会失败。lead 的 `subagent` schema 请直接
> 从自己的工具定义抄写，并用"省略参数创建的子智能体（继承 lead）自报"交叉核对；Host 侧可用
> `scripts/scan-sessions.cjs` 从会话日志的 `request/header` 复核。`cordis` 子智能体只能看到它自己
> 作用域的工具，不能代为查询 lead 作用域。

调用：

```json
{"platform":"host","provider":"Tool","method":"listTools"}
```

把结果里 `name === "subagent"` 的那个工具对象完整写到 `verification/raw/01-subagent-tool.json`（单个对象，包含 `description` 与 `parameters`）。同时把全部工具名写到 `verification/raw/01-tool-names.json`（`{"toolNames":[...]}`）。

判定点：`subagent.parameters.properties.agent_preset` 存在，且 `enum` 至少包含 `worker`、`reader`、`researcher`、`reviewer`、`verifier`、`cordis`。

## 2. 验收 2a：显式 `agent_preset: worker`

用 `subagent` 创建一个子智能体（**必须带 `agent_preset`**）：

```json
{
  "description": "Probe worker preset",
  "name": "wprobe",
  "agent_preset": "worker",
  "prompt": "你被用来验证 worker preset 是否生效。请只做一件事：从你自己的工具定义（上下文里每个工具的名称与描述）列出你自己可见的全部工具——不要调用 cordis_inspect_query（只有 cordis preset 挂载它）——然后把结果写成 JSON 文件 <repo>\\verification\\raw\\02-wprobe.json，内容形如 {\"toolNames\":[...],\"hasWrite\":true,\"hasEdit\":true,\"hasApplyPatch\":true,\"hasWeb\":true,\"hasSubagent\":false,\"hasSendMessage\":true,\"hasListAgents\":true,\"hasWaitAgent\":true,\"personaFirstLine\":\"<你自己的系统提示第一句原文>\"}。hasXxx 按工具名精确判断。写完后回复 PROBE-WORKER-DONE。"
}
```

等它结束后，读取 `verification/raw/02-wprobe.json`，并把创建该子智能体的工具返回（`started subagent wprobe`）和该文件内容记进汇总。

判定点：`hasWrite/hasEdit/hasApplyPatch/hasWeb/hasSendMessage/hasListAgents/hasWaitAgent` 为 true，`hasSubagent` 为 false，`personaFirstLine` 是 worker 人设（形如 `You are a worker subagent ...`）。

## 3. 验收 2b：省略 `agent_preset` 时继承父 preset

再创建第二个子智能体，**不要**传 `agent_preset`：

```json
{
  "description": "Probe inherited preset",
  "name": "inher",
  "prompt": "你被用来验证子智能体是否继承父会话的 preset。请从你自己的工具定义列出自己的工具（不要调用 cordis_inspect_query），把结果写成 <repo>\\verification\\raw\\03-inherit.json，内容形如 {\"toolNames\":[...],\"subagentHasAgentPreset\":true,\"subagentAgentPresetEnum\":[\"worker\",\"reader\",\"researcher\",\"reviewer\",\"verifier\",\"cordis\"],\"personaFirstLine\":\"<你自己的系统提示第一句原文>\"}。subagentHasAgentPreset 表示你自己的工具列表里 subagent 工具的参数是否含 agent_preset。写完后回复 PROBE-INHERIT-DONE。"
}
```

判定点：`subagentHasAgentPreset` 为 true（说明它继承到了 lead 的工具定义），`personaFirstLine` 是 lead/standard 的 `You are a coding agent ...`。若 Lead 人格带有静态编排纪律，还可让该子智能体复述其系统提示中是否出现 `<Role>` / `<Workflow>` / `<Recovery>` / `<Communication>` 标记；这仅是行为线索，不能替代 Host 侧或离线断言验证。

## 4. 验收 3a：`agent_preset: reader` 的队友

创建第三个子智能体，显式 `agent_preset: reader`：

```json
{
  "description": "Probe reader preset",
  "name": "rprobe",
  "agent_preset": "reader",
  "prompt": "你被用来验证 reader preset 是否生效。请从你自己的工具定义列出工具名（不要调用 cordis_inspect_query；你也没有写文件的工具，所以把结果放在最终回答里），把工具名与判定写成 <repo>\\verification\\raw\\04-rprobe.json，形如 {\"toolNames\":[...],\"hasWrite\":false,\"hasEdit\":false,\"hasRead\":true,\"hasSendMessage\":true,\"hasListAgents\":true,\"hasWaitAgent\":true,\"personaFirstLine\":\"...\"}。写完后回复 PROBE-READER-DONE。注意：read 工具写文件时若被拒绝，说明 reader 只读生效，直接在你的最终回答里报告这一点即可。"
}
```

注意：reader preset 没有 `write`/`edit`，所以它**写不了**这个文件。以该子智能体的**最终回答**为准：它应该报告 `hasWrite=false`、`hasEdit=false`、三个 control 工具为 true，并把工具名列表放在回答里。把它的最终回答原文追加到 `verification/raw/04-rprobe.json`（形如 `{"finalAnswer":"...","fileWritten":false}`）。

## 5. 验收 3b：`agent_preset: cordis` 的队友

创建第四个子智能体，显式 `agent_preset: cordis`：

```json
{
  "description": "Probe cordis preset",
  "name": "cprobe",
  "agent_preset": "cordis",
  "prompt": "你被用来验证 cordis preset 是否可作为子智能体 preset。请调用 cordis_inspect_query（platform=host, provider=Tool, method=listTools），把工具名与你的人设第一句写成 <repo>\\verification\\raw\\05-cprobe.json，形如 {\"toolNames\":[...],\"hasSendMessage\":true,\"hasListAgents\":true,\"hasWaitAgent\":true,\"personaFirstLine\":\"...\"}。写完后回复 PROBE-CORDIS-DONE。"
}
```

然后调用 `list_agents`（无参数），把返回原文写到 `verification/raw/05-list-agents.json`。

判定点：`05-list-agents.json` 里能同时看到 `lead`、`wprobe`、`inher`、`rprobe`、`cprobe` 五行，且 worker / reader / cordis 三个队友都有 `send_message`、`list_agents`、`wait_agent`。

## 6. 验收 4：Team 任务板

Team 工具只在根会话打开「使用智能体团队」时可用。先看 `01-tool-names.json` 里是否有 `team_task_create`、`team_task_list`、`team_task_get`、`team_task_update`。

- 若不存在：在 `verification/raw/06-team.json` 写 `{"teamMode":"off","tools":[...缺失说明...]}`，并在汇总里标记 `acceptance4: "blocked-team-mode-off"`，继续第 7 步。
- 若存在：依次真实调用
  1. `team_task_create`（`subject`: `verify team board`, `description`: `Created by lead-preset verification probe.`）
  2. `team_task_list`（`limit`: 10）
  3. `team_task_get`（上一步返回的 task id）
  4. `team_task_update`（`action`: `claim`，`expected_revision` 用 `team_task_get` 返回的 revision）
  5. `team_task_update`（`action`: `complete`，`expected_revision` 用 claim 返回的 revision）

  把五次的返回原文按顺序写进 `verification/raw/06-team.json`（形如 `{"create":{...},"list":{...},"get":{...},"update":{...}}`）。

判定点：四个工具全部可用，且 `create/list/get/claim/complete` 都成功返回（没有 error 字段）。

## 7. 汇总

把以上结果写成 `docs/acceptance/lead-report.json`：

```json
{
  "acceptance1": {"agentPresetParam": true, "enum": ["worker", "reader", "cordis"], "description": "<subagent 工具里 agent_preset 的 description 原文>", "evidence": "verification/raw/01-subagent-tool.json"},
  "acceptance2a": {"started": "started subagent wprobe", "childHasWrite": true, "childHasSubagent": false, "personaFirstLine": "...", "evidence": "verification/raw/02-wprobe.json"},
  "acceptance2b": {"inheritedAgentPresetParam": true, "evidence": "verification/raw/03-inherit.json"},
  "acceptance3": {"listAgentsRows": ["lead", "wprobe", "inher", "rprobe", "cprobe"], "workerHasControls": true, "readerHasControls": "unverified", "cordisHasControls": true, "evidence": ["verification/raw/05-list-agents.json", "verification/raw/04-rprobe.json", "verification/raw/05-cprobe.json"]},
  "acceptance4": {"teamToolsAvailable": true, "create": "ok", "list": "ok", "get": "ok", "update": "ok", "evidence": "verification/raw/06-team.json"},
  "failures": [],
  "sessionLabel": "<如果你能从界面/上下文看到自己的预设标签，写在这里，否则 null>"
}
```

所有 `true/false` 必须来自上面的真实工具输出；不确定就写 `"unverified"`，不要猜。完成后只回复一行：`DONE`（若中途有步骤失败，回复 `DONE-WITH-FAILURES` 并在 `failures` 里写清楚）。
