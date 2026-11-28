[<kbd>English</kbd>](README.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

新增 **Lead** 预设。现在子智能体只会继承父级预设，连写权限一起继承。当会话使用 **Lead** 预设时，它的 `subagent` 工具接受 `agent_preset` 参数：一个子智能体可以是可写的 **Worker**，另一个可以是只读的 **Reader**。

这是一个面向 **DSH 0.2.2-rc.5 Desktop**（DeepSeek Harness）的纯配置插件包。

## 你得到什么

| 预设 | 能改文件 | 能跑命令 | 能派生子智能体 | 适用场景 |
|---|---|---|---|---|
| `lead` | 能 | 能 | 能，需指定 `agent_preset` | 负责派活的根会话 |
| `worker` | 能 | 能 | 不能 | 被指派的实现、测试与审查 |
| `reader` | 不能 | 不能 | 不能 | 只读调查与汇报 |

子智能体需要 Cordis 检查工具时，也可以选 DSH 自带的 `cordis` 预设。

`lead` 就是内置 `standard` 预设加上派生工具那一行（spawn 行）上的 `allowedAgentPresets`——这份白名单会成为模型可见的 `agent_preset` 枚举。只有挂载了 `tool-subagent-control` 的预设才会被列入：子智能体只能使用自己预设里声明的工具，缺了这一行它既联系不上也回不了话。内置 `standard` 声明与其他官方层都没有被改动。细节见
[CONTRIBUTING.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/CONTRIBUTING.md)。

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

省略 `agent_preset` 时，子智能体继承父级预设。子智能体需要 Cordis 检查工具时可选 `cordis`。

### 3. 按团队方式协作

队友保留 `send_message`、`list_agents`、`wait_agent`：lead 可以联系正在运行的子智能体、等它完成并接收汇报。`worker` 与 `reader` 没有挂载委派工具；默认委派深度也会阻止 `cordis` 子智能体继续派生。

### 4. 选对预设

用上面的表。预设 id 不存在或无法加载时，工具返回错误结果，并且不会启动子智能体。

## 验证与排查

1. 新开一个会话。
2. 说：「派一个 `reader` 子智能体，列出本工作区的文件并说明各自用途，不要修改任何文件。」
3. 检查两点：lead 的 `subagent` 调用带 `agent_preset: "reader"`；子智能体汇报了文件路径，且没有改动文件。
4. 调用里没有 `agent_preset` → 当前会话不在 `lead` 上；切换预设并新建会话。
5. 预设列表里没有 **Lead** → 在 **插件** 页把本 bundle 关掉再打开。

## 限制

- 自定义预设卡片没有 **模式说明 / 如何使用** 帮助对话框；DSH 只为内置预设提供它们。
- 预设卡片文案是中英双语：DSH 不对用户编写的预设元数据做本地化，所以每张卡片都显示两种语言。
- `reader` 没有 shell：不能运行测试或任何命令。
- 预设不是安全沙箱——它选择工具与提示词，不选择权限。

## 回滚

1. 在 **设置 → Agent 预设** 里把新会话默认值切回 **Standard**。
2. **然后**在 **插件** 页禁用或卸载本 bundle。顺序不能反：默认预设的定义被移除后，新会话会启动失败。

内置 `standard` 声明从未被覆盖。

贡献指南、仓库结构与离线检查：
[CONTRIBUTING.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/CONTRIBUTING.md)。

## 许可证

MIT——见 [LICENSE](LICENSE)。© 2026 sogeisetsu
