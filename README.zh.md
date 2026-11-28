[<kbd>English</kbd>](README.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

这个插件新增 **Lead** 预设：它打破了「子智能体只会继承父级预设」的限制——`subagent` 工具上的 `agent_preset` 参数可以为每个子智能体指定不同的预设。另外附带两个现成的队友预设：可写的 **Worker** 与只读的 **Reader**。

这是一个面向 **DSH 0.2.2-rc.5 Desktop**（DeepSeek Harness）的纯配置插件包。

## Lead 与 `standard` 的对比

| | `standard`（内置） | `lead`（本插件） |
|---|---|---|
| `subagent` 工具 | 子智能体继承父级预设 | 接受 `agent_preset`，按指定预设启动子智能体 |
| `agent_preset` 取值 | — | `worker`、`reader`、`cordis` |
| 其余工具集 | 标准组合 | 与 `standard` 完全相同 |
| 适用场景 | 默认会话 | 需要为子智能体挑选预设的会话 |

## Lead 能把子智能体指定为哪些预设

| 预设 | 能改文件 | 能跑命令 | 适用场景 |
|---|---|---|---|
| `worker` | 能 | 能 | 被指派的实现、测试与审查 |
| `reader` | 不能 | 不能 | 只读调查与汇报 |
| `cordis` | 能 | 能 | 需要 Cordis 检查工具的子智能体 |

另外，被列入白名单的预设必须挂载 `tool-subagent-control`：子智能体只能使用自己预设里声明的工具，缺了这一行它既联系不上也回不了话。

## 让自定义预设也能被 Lead 指派

只要预设 id 出现在 `lead` 的 `allowedAgentPresets` 里，它就能被指派。

1. 创建预设（或选一个现成的），记下它的 `id`。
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

4. 重新加载 bundle——在 **插件** 页把它关掉再打开——然后新开一个会话。`my-reviewer` 现在就是可选值了。

从本仓库安装时，改这个文件再重载即可。安装的是发布包时，需要用一个 profile 级补丁（或你自己的 bundle）覆盖 `preset-lead` 行，把扩展后的列表写进去；覆盖会替换整份 config，所以要把整个插件列表都复制过去，只改这一行。

## 要求

- DSH `0.2.2-rc.5` Desktop（`engines.dsh`：`>=0.2.2-rc.5 <0.3.0`）。
- Node.js >= 22.15 只用于离线检查（见 CONTRIBUTING）；安装与运行不需要 Node。

## 安装

### 通过 DeepSeek Harness 界面安装（推荐）

界面安装不需要填 profile，直接装进当前 Desktop 的 profile。

1. 点击左侧边栏的 **插件**。
2. 点击 **添加插件**，粘贴下面任意一项：
   - npm 包名：`dsh-subagent-preset-select`（安装 npm 上的最新版本）；
   - GitHub 仓库地址：`https://github.com/sogeisetsu/subagent-preset-select`。
3. 确认安装，等 bundle 行出现在列表里并处于启用状态。
4. 打开 **设置 → Agent 预设**（设置里的顶层入口），选择 **Lead**。
5. 新开一个会话：预设会在会话启动时绑定，已经打开的会话会保持原来的预设。

### 通过命令行安装

```sh
dsh plugin --profile desktop add dsh-subagent-preset-select
dsh plugin --profile desktop add github:sogeisetsu/subagent-preset-select
```

`--profile` 是必填参数；Desktop 的 profile 叫 `desktop`（你的如果不同就替换）。需要固定版本时在包名后加 `@1.3.0`，或在 Git 地址后加 `#v1.3.0`——`1.3.0` 只是示例，以 npm / Release 页面上的当前版本为准。CLI 只负责把包加进 profile；安装后到 **插件** 页启用或确认该 bundle 行。

### 通过 Release 压缩包安装

从 GitHub Release 下载 `dsh-subagent-preset-select-<version>.tgz`，然后执行：

```sh
dsh plugin --profile desktop add <文件>.tgz
```

### 从本地仓库安装

在 **插件 → 添加插件** 里填仓库根目录的绝对路径（也可以让 agent 用 `install_bundle` 工具安装）。profile 里记录的是指向整个目录的 `link:` 依赖，移动或重命名目录后需要重新安装。

`.tgz`、npm 包与 Git 地址安装的是 `package.json` `files` 声明的打包文件集；本地 link 安装的是整个目录。

## 使用

### 1. 在 `lead` 上启动新会话

新建会话前，在 **设置 → Agent 预设** 里选择 **Lead**。会话在启动时绑定预设，中途不能切换；只有从 `lead` 启动的会话才暴露 `agent_preset` 参数。

### 2. 让 lead 派活

直接说明你要什么样的队友：

- 「用 `worker` 子智能体实现 X，并跑测试。」
- 「用 `reader` 子智能体调研 Y，然后把结论汇报回来。」
- 「开一个 `worker` 修问题，再开一个 `reader` 审查。」

lead 会调用 `subagent` 并带上 `agent_preset`：

```json
{ "prompt": "……", "agent_preset": "worker" }
```

省略 `agent_preset` 时，子智能体继承父级预设。

### 3. 按团队方式协作

队友保留 `send_message`、`list_agents`、`wait_agent`：lead 可以联系正在运行的子智能体、等它完成并接收汇报。`worker` 与 `reader` 没有挂载委派工具；默认委派深度也会阻止 `cordis` 子智能体继续派生。

## 验证与排查

1. 新开一个会话。
2. 说：「派一个 `reader` 子智能体，列出本工作区的文件并说明各自用途，不要修改任何文件。」
3. 检查两点：lead 的 `subagent` 调用带 `agent_preset: "reader"`；子智能体汇报了文件路径，且没有改动文件。
4. 调用里没有 `agent_preset` → 当前会话不在 `lead` 上；切换预设并新建会话。
5. 预设列表里没有 **Lead** → 在 **插件** 页把本 bundle 关掉再打开。

## 回滚

1. 在 **设置 → Agent 预设** 里把新会话默认值切回 **Standard**。
2. **然后**在 **插件** 页禁用或卸载本 bundle。顺序不能反：默认预设的定义被移除后，新会话会启动失败。

内置 `standard` 声明从未被覆盖。

贡献指南、仓库结构与离线检查：
[CONTRIBUTING.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/CONTRIBUTING.md)。

## 许可证

MIT——见 [LICENSE](LICENSE)。© 2026 sogeisetsu
