[<kbd>English</kbd>](README.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

新增 **Lead** 预设。它打破了「子智能体只会继承父级预设」的限制：**Lead** 可以为每个子智能体指定不同的预设。另外附带两个现成的队友预设：可写的 **Worker** 与只读的 **Reader**。

适用于 **DSH 0.2.2-rc.5 Desktop**（DeepSeek Harness）。

## 特性

- 子智能体的预设按需指定，不再只能继承父级。
- `worker` 与 `reader` 开箱即用；需要 Cordis 相关工作时可用 `cordis`。
- 队友可以被联系、也能回传结果（`send_message` / `wait_agent`）。

## Lead 与 `standard` 的对比

| | `standard`（内置） | `lead`（本插件） |
|---|---|---|
| `subagent` 工具 | 子智能体继承父级预设 | 接受 `agent_preset`，按指定预设启动子智能体 |
| `agent_preset` 取值 | — | `worker`、`reader`、`cordis`（可自行扩展） |
| 工具集 | 标准组合 | 与 `standard` 完全相同 |
| 适用场景 | 默认会话 | 需要为子智能体挑选预设的会话 |

## 可指派的预设

| 预设 | 能改文件 | 能跑命令 | 适用场景 |
|---|---|---|---|
| `worker` | 能 | 能 | 被指派的实现、测试与审查 |
| `reader` | 不能 | 不能 | 只读调查与汇报 |
| `cordis` | 能 | 能 | 需要 Cordis 检查工具的子智能体 |

预设必须出现在 Lead 的 `allowedAgentPresets` 里才能被指派；如果希望子智能体能回复 lead，还需要挂载 `tool-subagent-control`。

## 自定义预设

只要预设 id 出现在 Lead 的 `allowedAgentPresets` 里，它就能被指派。要加入自己的预设：

1. 记下预设的 `id`。
2. 如果希望子智能体能回复 lead，在预设里挂载 `tool-subagent-control`。
3. 把这个 id 加到 `lead/preset.patch.yml` 的派生工具那一行（spawn 行）：

   ```yaml
   - id: tool-subagent
     config:
       provider: spawn
       toolName: subagent
       modelSelection: true
       modelDiscovery: true
       allowedAgentPresets: [worker, reader, cordis, my-reviewer]
   ```

4. 在 **插件** 页重新加载 bundle，然后新开一个会话。

如果安装的是发布包，就用一个 profile 级补丁覆盖 `preset-lead` 行来做同样的改动。覆盖会替换整份 config，所以要把整个插件列表都复制过去，只改那一行。

## 安装

### 通过 DeepSeek Harness 界面安装（推荐）

1. 点击左侧边栏的 **插件**，再点 **添加插件**。
2. 粘贴 npm 包名 `dsh-subagent-preset-select` 或 GitHub 地址
   `https://github.com/sogeisetsu/subagent-preset-select`，然后确认。
3. 等 bundle 行出现并处于启用状态。

界面安装不需要填 profile。本地仓库用同样的方式，填目录路径即可。

### 通过命令行安装

```sh
dsh plugin --profile desktop add dsh-subagent-preset-select
```

`--profile` 是必填参数；Desktop 的 profile 叫 `desktop`。需要固定版本时在包名后加 `@1.3.0`——`1.3.0` 只是示例，以 npm / Release 页面上的当前版本为准。CLI 只负责把包加进 profile；安装后到 **插件** 页启用或确认该 bundle 行。

## 使用

### 从 Lead 启动

会话在启动时绑定预设，所以要在开始对话前选择 **Lead**：

- **以后每次新对话都用 Lead：** 在 **设置 → Agent 预设** 里把默认预设设为 **Lead**。
- **只对这一次对话：** 新开对话时，在输入框上方的预设选择器里选 **Lead**。

已经在运行的会话会保持原来的预设。

### 用 preset 派活

直接说明你要什么样的队友：

- 「用 `worker` 子智能体实现 X，并跑测试。」
- 「用 `reader` 子智能体调研 Y，然后把结论汇报回来。」
- 「开一个 `worker` 修问题，再开一个 `reader` 审查。」

lead 会调用 `subagent` 并带上 `agent_preset`：

```json
{ "prompt": "……", "agent_preset": "worker" }
```

省略 `agent_preset` 时，子智能体继承父级预设。

### 按团队方式协作

队友保留 `send_message`、`list_agents`、`wait_agent`：lead 可以联系正在运行的子智能体、等它完成并接收汇报。`worker` 与 `reader` 没有挂载委派工具；默认委派深度也会阻止 `cordis` 子智能体继续派生。

## 回滚

1. 在 **设置 → Agent 预设** 里把新会话默认值切回 **Standard**。
2. **然后**在 **插件** 页禁用或卸载本 bundle。

内置 `standard` 声明从未被覆盖。

## 参与贡献

开发方式、仓库结构与离线检查见
[CONTRIBUTING.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/CONTRIBUTING.md)。

## 许可证

MIT——见 [LICENSE](LICENSE)。© 2026 sogeisetsu
