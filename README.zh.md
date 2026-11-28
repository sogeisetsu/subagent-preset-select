[<kbd>English</kbd>](README.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

新增 **Lead** 预设。它打破了「子智能体只会继承父级预设」的限制：**Lead** 可以为每个子智能体指定不同的预设。另外附带两个现成的队友预设：可写的 **Worker** 与只读的 **Reader**。

适用于 **DSH 0.2.2-rc.5 Desktop**（DeepSeek Harness）。

## 特性

- 子智能体的预设按需指定，不再只能继承父级。
- `worker` 与 `reader` 开箱即用；需要 Cordis 相关工作时可用 `cordis`（创造模式）。

## Lead 与 `standard` 的对比

**`lead` 就是在 `standard` 预设上改了一个地方**：它的 `subagent` 工具可以为每个子智能体指定不同的预设。其余部分——人设、指令、工具、技能与市场——都和 `standard` 完全一样。

| | `standard`（内置） | `lead`（本插件） |
|---|---|---|
| 子智能体的预设 | 继承父级预设 | 通过 `agent_preset` 按子智能体指定 |
| `agent_preset` 取值 | — | `worker`、`reader`、`cordis`（可扩展） |
| 其余部分 | 标准组合 | 与 `standard` 完全相同 |
| 适用场景 | 默认会话 | 需要为子智能体挑选预设的会话 |

## 可指派的预设

| 预设 | 能改文件 | 能跑命令 | 适用场景 |
|---|---|---|---|
| `worker` | 能 | 能 | 被指派的实现、测试与审查 |
| `reader` | 不能 | 不能 | 只读调查与汇报 |
| `cordis` | 能 | 能 | 需要 Cordis 检查工具的子智能体 |

这份列表来自 `lead` 声明里的 `allowedAgentPresets` 字段；预设必须出现在其中才能被指派。

## 自定义预设

预设是一个 `@deepseek-ai/dsh-agent-preset` 声明。它的 `config` 里 **`id`（小写字母、数字与连字符）和 `plugins` 是必填字段**（`plugins` 可以为空），`name`、`description`、`order` 可选。最小声明示例：

```yaml
- insert:
    - id: preset-my-reviewer
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: my-reviewer
        name: My reviewer
        plugins: []
```

要让它能被 Lead 指派，需要把它的 `id` 加到 `lead/preset.patch.yml` 里 Lead 的派生工具那一行（spawn 行）的白名单里：

```yaml
- id: tool-subagent
  config:
    provider: spawn
    toolName: subagent
    modelSelection: true
    modelDiscovery: true
    allowedAgentPresets: [worker, reader, cordis, my-reviewer]
```

然后在 **插件** 页重新加载 bundle，再新开一个会话。

具体怎么改，取决于你的安装方式：

- **从仓库安装（推荐）：** 克隆本仓库，改 `lead/preset.patch.yml`，然后在 **插件 → 添加插件** 里填这个目录路径来安装，并把你的 fork 作为唯一来源维护。
- **从已发布包安装：** 用一个 profile 级补丁覆盖 `preset-lead` 行。覆盖会替换整份 `config`，所以要把完整插件列表复制过去、只加你的 id；不要直接改 `node_modules` 里的副本，更新会覆盖它。

## 安装

### 通过 DeepSeek Harness 界面安装（推荐）

1. 点击左侧边栏的 **插件**，再点 **添加插件**。
2. 粘贴下面任意一项并确认：
   - npm：`dsh-subagent-preset-select@latest`——也可以钉版本，例如
     `dsh-subagent-preset-select@1.3.0`。这个非 scoped 包名在 npm 上全局唯一，不需要发布者前缀；如果是 scoped 的 fork，用
     `@你的名字/dsh-subagent-preset-select`。
   - GitHub：`https://github.com/sogeisetsu/subagent-preset-select`。
   - 本地仓库目录路径。
3. 等 bundle 行出现并处于启用状态。

界面安装不需要填 profile。

### 通过命令行安装

```sh
dsh plugin --profile desktop add dsh-subagent-preset-select@latest
```

`--profile` 是必填参数；Desktop 启动的就是 `desktop` profile
（`~/.dsh/profiles/desktop`，与 `web` 并列的普通 profile）。CLI 只负责把包加进 profile；安装后到 **插件** 页启用或确认该 bundle 行。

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

## 回滚

1. 在 **设置 → Agent 预设** 里把新会话默认值切回 **Standard**。
2. **然后**在 **插件** 页禁用或卸载本 bundle。

内置 `standard` 声明从未被覆盖。

## 参与贡献

开发方式、仓库结构与离线检查见
[CONTRIBUTING.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/CONTRIBUTING.md)。

## 许可证

MIT——见 [LICENSE](LICENSE)。© 2026 sogeisetsu
