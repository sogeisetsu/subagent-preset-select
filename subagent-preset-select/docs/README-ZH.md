[<kbd>English</kbd>](../README.md)

# @local/dsh-subagent-preset-select

适用于 **DSH 0.2.2-rc.5 Desktop** 的纯配置 workspace bundle：它让主智能体（lead）在派生每个
子智能体时可以选择不同的 Agent preset（智能体预设）。

## 它新增了什么

三条以 `@deepseek-ai/dsh-agent-preset` 行声明的 Agent preset：

| preset id | 组成 | 用途 |
|---|---|---|
| `lead` | 照搬 shipped `standard` 的插件列表，只有一处改动 | 根智能体：保留完整的 standard 工具集，其 `subagent` 工具暴露 `agent_preset` 参数，枚举包含 `worker`、`reader`、`cordis` |
| `worker` | persona、指令、shell、`tool-fs`（可写）、`tool-fs-search`、`tool-subagent-control`、compaction | 可写的队友，用于被指派的实现、审查或调研工作 |
| `reader` | persona、指令、`tool-fs`（`write: false`、`edit: false`）、`tool-fs-search`、`tool-subagent-control`、compaction | 只读的调查者 |

与 shipped `standard` 的组合相比，唯一差别在 spawn 委派那一行：

```yaml
- id: tool-subagent
  config:
    provider: spawn
    toolName: subagent
    modelSelection: true
    modelDiscovery: true
    allowedAgentPresets: [worker, reader, cordis]
```

`allowedAgentPresets` 是部署侧的白名单，`@deepseek-ai/dsh-tool-subagent` 会把它变成模型可见的
`agent_preset` 枚举。省略该参数时，子智能体仍然沿用父智能体当前的 preset revision，继承照常生效。
shipped 的 `standard` 声明、`agent-preset-registry` 行以及所有其他官方 bundle 层都没有被 patch：
本 bundle 只插入新的声明。

两个队友 preset 都挂载 `@deepseek-ai/dsh-tool-subagent-control`，因此用它们启动的子智能体保留
`send_message`、`list_agents` 和 `wait_agent`。两者都不挂载委派工具，所以默认委派深度 1 仍是
有效上限。

## 安装

在工作区里用插件管理器安装（`install_bundle`，目标为本目录），然后在
**设置 → 通用 → 智能体预设** 中把 **Lead** 选为新会话的默认预设。此后新会话从 `lead` preset
启动；已有会话保持它们启动时的 preset。

## 回滚

- 在 **设置 → 通用 → 智能体预设** 中把新会话默认改回 **Standard**，并且
- 在插件管理器中移除或禁用本 bundle。

`standard` 本身从未被覆盖，因此不需要恢复任何 shipped 定义。

## 要求与限制

- 只有当挂载该工具时带了 `allowedAgentPresets` 的 preset 才会出现 `agent_preset` 参数；用
  shipped `standard` preset 启动的会话仍是普通的 `subagent` schema。
- preset 选择在子智能体启动时解析；不存在或无法加载的 preset id 会返回一个出错的工具结果，
  且不会启动子智能体。
- preset 不是安全沙箱；它们决定组合出来的工具与提示词。
- 修改 preset 声明只影响之后创建的智能体；已有会话在首轮之后无法切换 preset。
