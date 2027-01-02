[<kbd>English</kbd>](README.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness) [![DSH support 0.4.0-rc.1+](https://img.shields.io/badge/DSH_support-0.4.0--rc.1%2B-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

![概览：Lead 为每个子智能体挑选预设，会话面板显示各子智能体所用的预设](docs/overview.zh.png)

新增 **Lead** 预设，打破子智能体只能继承父级预设的规则：Lead 作为根 Agent 运行时，它的 `subagent` 工具接受 `agent_preset` 参数，可以按子智能体分别指定预设。Lead 还带有一段编排人格 `suffix`（委派、分阶段执行、以证据为依据的验证、失败恢复和简洁沟通），在 Lead 的新会话中生效。

同时附带五个队友预设：可写文件且能联网的 **Worker**、只读的 **Reader**、只读且能联网调研资料的 **Researcher**、只读的 **Reviewer**，以及通过运行测试和命令来核实结论的 **Verifier**。这五个都是内部角色，不会出现在新建会话的预设选择器或 **设置 → Agent 预设** 列表中；Lead 通过 `agent_preset` 指派它们。

需要 **DSH 0.4.0-rc.1 或更高版本**（DeepSeek Harness）。已在 `0.4.0-rc.1` 和 `0.4.0-rc.2` 上验证，没有版本上限。验收运行记录见仓库中的[验收报告](https://github.com/sogeisetsu/subagent-preset-select/blob/main/docs/verification.md)。

**目录：** [Lead 与 `standard` 的对比](#lead-与-standard-的对比) · [可指派的预设池](#可指派的预设池) · [安装](#安装) · [使用](#使用) · [参与贡献](#参与贡献) · [许可证](#许可证)

## Lead 与 `standard` 的对比

**`lead` 在 `standard` 预设的基础上增加了几项能力**：它的 `subagent` 工具可以通过 `allowedAgentPresets` 给每个子智能体指定不同预设；人格里会为 `<profile>/lead-presets.json` 中的每个 `note` 加一行路由提示，再补上关于 `preset_pool` 与 `preset_visibility` 的固定提示；`persona.suffix` 中写入了固定的编排守则（委派、分阶段执行、并行写入通道、证据与验证、失败恢复以及沟通）；此外还挂载了这两个工具，让 Agent 能编辑可指派的预设池和仅作子智能体的可见性名单。它另有两处刻意的不同：不挂载 `tool-cordis`（创造模式的 inspect 工具留在 `cordis` 预设中），并带有一条面向 0.2.3 之前 Office 包的兼容行，在较新的 DSH 上会自动停用。其余组成（指令、技能、市场和其他工具）与 `standard` 一致。可以把它理解为**能为每个子智能体挑选预设的 `standard` 增强版**。

预设其实是一份已解析的模块清单，DSH 并不支持预设继承，因此 `lead` 复制了随 DSH 发布的 `standard` 行；如果 DSH 升级时重命名或新增了预设包，这个 bundle 可能需要发布新版本才能跟上。

| | `standard`（内置） | `lead`（本 bundle） |
|---|---|---|
| 子智能体预设 | 继承父级预设 | 通过 `agent_preset` 逐个指定 |
| `agent_preset` 取值 | — | `worker`、`reader`、`researcher`、`reviewer`、`verifier`、`cordis`（可配置） |
| 人格路由提示 | — | 按 `<profile>/lead-presets.json` 中每条 `note` 生成一行，外加固定的工具使用提示 |
| 编排守则 | — | 固定的 `persona.suffix`：委派、分阶段执行、并行写入通道、证据与验证、失败恢复、沟通 |
| 预设池编辑 | — | `preset_pool` 工具（`list` / `set`，写入需批准） |
| 可见性名单编辑 | — | `preset_visibility` 工具（`list` / `set`，写入需批准） |
| 其余部分 | 标准组合 | 标准组合，去掉 `tool-cordis`，增加 Office 兼容行 |
| 适用场景 | 默认会话 | 需要为子智能体指定预设的会话 |

## 可指派的预设池

| 预设 | 文件工具可写 | 能运行命令 | 有网页搜索/抓取 | 适用场景 |
|---|---|---|---|---|
| `worker` | 是 | 是 | 是 | 被委派的实现工作、本地测试和按需查阅文档 |
| `reader` | 否 | 否 | 否 | 本地只读调查与汇报 |
| `researcher` | 否 | 否 | 是 | 外部文档与最新资讯（网页搜索和抓取） |
| `reviewer` | 否 | 否 | 否 | 只读审查改动或设计，按严重程度排列发现的问题；需要 Lead 提供 diff |
| `verifier` | 否 | 是 | 否 | 独立核验：运行测试、构建或命令并如实汇报输出，不修改源码 |
| `cordis`（创造模式） | 是 | 是 | 是 | 在创造模式下开发插件的子智能体 |

「文件工具可写」指 `tool-fs`，「有网页搜索/抓取」指该预设挂载了 `tool-web`。`verifier` 的 shell 仍能写文件、安装依赖和生成构建产物，所以「不修改源码」只是一项要求，并非沙箱层面的保证。shell 能否联网同样取决于运行时权限。`reader` 与 `reviewer` 对外提供的工具完全相同，差别在于任务和输出约定。

五个队友预设还都挂载了 `task_report` 工具。队友被要求完成任务前调用它一次，提交 `status`（`completed`、`partial`、`blocked` 或 `failed`）、简洁的 `summary`，以及可选的 `changes`、`commands`（含真实退出码）、`evidence`、`blockers`、`unverified`，然后以渲染出的报告作为最终答复结束回合。这个工具会校验并规范化报告；会话面板在该子智能体行的悬浮卡里只显示最近一次有效回报的状态与一行短摘要（最多 100 字符），改动、命令、证据、阻塞项与未验证项不进悬浮卡，完整内容留在子智能体的最终答复与会话事件中。报告来自更早一轮时会标注过期；暴露了 `task_report` 工具、却在一轮结束后没有回报的队友会被标为「最近一轮未回报」。Lead 的编排提示把这份报告当作有待核对的声明，而不是证据本身。

默认预设池包含 `worker`、`reader`、`researcher`、`reviewer`、`verifier` 和 `cordis`；profile 目录下的一个 JSON 文件可以把它替换成你自己的列表，详见**修改可被指派的预设池**。预设只有列入该池才能被指派，而池中的预设必须挂载 `@deepseek-ai/dsh-tool-subagent-control`，才能参与团队协作。`preset_pool list` 还会按各预设的活动组合行和已声明的 `tool-fs` 配置推导并报告能力（`read`、`write`、`shell`、`web`、`team`、`delegate`）。

哪些预设仅限作为子智能体由你自行决定。profile 目录下的 `subagent-only-presets.json`（Desktop 为 `~/.dsh/profiles/desktop/subagent-only-presets.json`）是一个预设 id 的 JSON 数组，首次挂载时会写入五个队友预设的 id（`worker`、`reader`、`researcher`、`reviewer`、`verifier`）：

- 把某个 id 写进数组，该预设就不会出现在新建会话的预设选择器和 **设置 → Agent 预设** 列表中（Lead 仍可指派它）；
- 不写进数组的预设，包括你自己的自定义预设，可以作为主 Agent 启动会话；
- 写入 `[]`，则显示全部预设；
- 文件内容格式有误或不是数组时，回退到内置这五个 id，且不会改写该文件；文件缺失时，会用这五个 id 重新生成；
- 如果某个预设当前被设为默认预设，即使列在数组里也仍然可见。

也可以让 Agent 来改这份名单：Lead 的 `preset_visibility` 工具可以列出或替换它，每次写入都需要你批准。例如「把 `my-reviewer` 设为仅限子智能体」或「让新建会话的选择器显示全部预设」（会写入 `[]`）。

该文件在 bundle 挂载时读取：修改后请在 **插件** 中将其关闭再开启，或者重启 DSH。它只是选择界面的过滤，不是 Host 级权限：恢复会话和派发子智能体都不受影响；在 DSH 提供「仅限委派」的预设标记之前，仍然可以通过程序把被隐藏的预设选作根会话预设。参见 [docs/upstream/preset-visibility.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/docs/upstream/preset-visibility.md)。

## 安装

### 通过 DeepSeek Harness 界面安装（推荐）

1. 打开侧边栏的 **插件**，点击 **添加插件**。
2. 粘贴以下任意一项并确认：
   - npm：`dsh-subagent-preset-select@latest`，也可以锁定版本，例如 `dsh-subagent-preset-select@2.4.0`。
   - GitHub：`https://github.com/sogeisetsu/subagent-preset-select`。
   - 本地仓库检出目录的路径。
3. 等待 bundle 条目出现并处于启用状态。

通过界面安装无需填写 profile 名称。

### 通过命令行安装

```sh
dsh plugin --profile desktop add dsh-subagent-preset-select@latest
```

`--profile` 为必填项；Desktop 使用 `desktop` profile，也可以指定 `web` 等其他 profile。命令行只会把包加入 profile；还需要在 **插件** 页启用或确认该 bundle 条目。

## 使用

### 从 Lead 启动

会话在启动时就会绑定预设，因此要在开始对话前选好 **Lead**：

- **每次新对话都用：** 在 **设置 → Agent 预设** 里把默认预设设为 **Lead**。
- **仅本次对话：** 在输入框上方的预设选择器里选 **Lead**。

已经在运行的会话会保持原来的预设。

### Lead 用不同的预设派活

直接说明你要什么样的队友：

- 「用 `worker` 子智能体实现 X，并运行测试。」
- 「用 `reader` 子智能体调查 Y，再把结果汇报回来。」
- 「开一个 `worker` 负责修复，再开一个 `reader` 负责审查。」
- 「用 `researcher` 子智能体查一下这个库目前的用法，并把来源链接带回来。」
- 「让 `reviewer` 检查我刚才的改动，按严重程度列出发现的问题。」
- 「让 `verifier` 独立运行测试和构建，确认没有引入破坏。」
- 「指派一个不继承上下文的子智能体，在创造模式下开发插件，实现我们刚才讨论的内容。」

Lead 会调用 `subagent` 并带上 `agent_preset`：

```json
{ "prompt": "…", "agent_preset": "worker" }
```

省略 `agent_preset` 时，子智能体会继承父级预设。

想查看某个子智能体用的是什么预设、进展如何，可以打开它的会话，会话头部会显示预设名。父会话仍停留在主界面时，打开会话头部里的会话面板开关：将鼠标悬停在 **子智能体** 分区的任意一行上，悬浮卡就会显示该子智能体启动时所用的预设、根据该预设的活动工具行推导出的能力徽章，以及最近一次任务回报的状态和一行短摘要（不铺开改动、命令、证据、阻塞项与未验证项）；来自更早一轮的报告会标为过期，暴露了 `task_report` 却没有回报的队友会被标为最近一轮未回报。**子智能体预设** 分区还会按预设各列一行（`<preset id> ×<count> · <state summary>`），把所有可达后代汇总在一起，例如 `1 running, 2 done` 或 `2 not running (no run recorded yet)`。运行中的分组带有进行中图标，图标与文字共同表示整体状态；悬停该行会先列出该分组的能力，再逐条列出每个子智能体的状态和名称（运行中 / 已完成 / 失败 / 已中断 / 未运行（尚无运行记录）），让状态、数量和具体子智能体一一对应。子智能体行本身的文字还是无法显示预设，因为那是随 DSH 发布的结构，没有行内文字槽位。

在 DSH 0.4.0 上，`subagent_fork` 不能更换预设：fork 提供方继承父级上下文，报告 `agentPreset: false`，`tool-subagent` 也会拒绝对这类提供方配置 `allowedAgentPresets`。fork 出来的子智能体仍使用 Lead 的预设；要换角色，请用新的 `subagent` 派生并附上自包含的任务简报。

![悬停会话面板中的「子智能体」行时，悬浮卡显示该子智能体的预设](assets/subagent-row-preset-hover.png)

*悬停「子智能体」分区中的行，悬浮卡显示该子智能体启动时使用的预设。*

### 修改可被指派的预设池

这是两件不同的事：自定义预设仍必须**声明**（这需要一个 bundle），而 `lead` 具体能指派哪些预设，则由 profile 目录下的一个小型 JSON 文件决定。如果必须把预设池放进带版本的 bundle 里，仍可用 bundle 覆盖的方式作为兜底。

#### 1. 声明自定义预设

预设就是一份 `@deepseek-ai/dsh-agent-preset` 声明。它的 `config` 必须包含 `id`（小写字母、数字和连字符）和 `plugins`（可以为空），`name`、`description`、`order` 为可选项。放进预设池的预设必须挂载 `@deepseek-ai/dsh-tool-subagent-control`，子智能体才能在团队中使用 `send_message` / `list_agents` / `wait_agent`；否则 `preset_pool set` 会拒绝它：

```yaml
- insert:
    - id: preset-my-reviewer
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: my-reviewer
        name: My reviewer
        plugins:
          - id: tool-subagent-control
            name: '@deepseek-ai/dsh-tool-subagent-control'
            config:
              interrupt: false
```

在 **插件 → 添加插件** 中安装声明该预设的 bundle，等它的条目变为启用状态。

自定义预设默认会作为主 Agent 预设显示，除非把它的 id 写进 `subagent-only-presets.json`。如果还希望 Lead 能指派它，也要把它加入 `lead-presets.json`。

#### 2. 修改 profile 目录里的 `lead-presets.json`

本 bundle 首次挂载时会在 profile 目录里**创建** `lead-presets.json`（Desktop 为 `~/.dsh/profiles/desktop/lead-presets.json`），所以总有文件可供编辑。它存放的是预设 id 的 JSON 数组，也可以是同时带有 `note` 的对象数组：

```json
[
  "cordis",
  { "id": "worker", "note": "可写文件，负责实现任务" },
  { "id": "reader", "note": "只读调研，不开放 shell，也不能修改文件" }
]
```

- 想换预设池时随时编辑它，下次挂载就会读取你的文件。
- **升级保留你改过的条目，只追加新增预设。** 同目录下还有一个隐藏的状态文件（`.dsh-subagent-preset-select.pool-state.json`），记录 bundle 播种内容的哈希，以及 bundle 随包提供的预设 id（`knownIds`）。如果文件仍与该哈希一致，升级时会用变化后的默认池替换它（原文件保留为 `lead-presets.json.bak`）。一旦你编辑过文件，升级就绝不改写、重排或删除已有条目，包括你改过的 note 和你删掉的预设，只会**追加**插件默认池中新增、且你的文件尚未提及的预设；合并前的文件保留为 `lead-presets.json.bak`。想重新获得一份全新的默认种子，删掉池文件和这个状态文件即可。
- 该文件会**替换**内置预设池，因此要把想保留的 id 都列进去。没有这个文件时，预设池为 `worker`、`reader`、`researcher`、`reviewer`、`verifier`、`cordis`。
- 只采用由小写字母、数字和连字符组成的 id；非法条目会被忽略，重复 id 以首次出现为准（保留这一条的 note），原有顺序不变。纯字符串数组同样有效。
- `note` 是**用户写给模型的路由提示**，既不是预设列表里的描述，也不是指令：Lead 预设会把每条 note 加一行到自己的提示词里，这样模型就知道该选哪个子预设，而 bundle 中无需写死任何预设名。人格文本也会标明这些 note 是提示而非指令。note 会被折叠为一行、截断至 160 个字符，且只注入前 12 条；没有 note 的条目不会增加任何内容，其余 id 仍然可以被指派。
- 文件缺失、JSON 损坏、内容不是数组、空数组，或其中没有任何可用 id 时，都会回退到默认预设池，DSH 仍能启动。`preset_pool list` 会报告实际生效的回退池及原因，并标出未声明、无效或缺少 `tool-subagent-control` 的 id。
- 预设池在本 bundle 的条目挂载时读取：在 **插件** 中将该 bundle 关闭再开启（或重启 DSH），然后发起**新**对话。

这个文件属于 profile 状态，而不是包内容，因此升级 bundle 不会重置它。

#### 让 Agent 帮你改池子

Lead 预设自带 `preset_pool` 工具，所以你可以直接对 Agent 说：

- 「列出当前的子智能体预设池，并说明各自适合什么任务。」
- 「把 `my-reviewer` 加入预设池，note 写：只读代码审查。」
- 「只保留 `worker` 和 `reader`。」`set` 会整份替换预设池，未列出的 id 会被移除。
- 「把 `cordis` 的 note 改成：修改 DSH 配置时使用。」

`set` 会对照已声明的预设逐个校验 id：未知 id、无法挂载的预设，以及未挂载 `tool-subagent-control` 的预设都会被拒绝。由于写入会改变后续会话中 Lead 提示词注入的内容，DSH 会在执行每次 `set` 前请求你批准（没有可用的审批通道时会拒绝执行）。该工具写入的还是同一个 `lead-presets.json`，并将其标记为「用户所有」，后续 bundle 升级不会覆盖它。改动不会立即生效：**重载 bundle（或重启 DSH）并新开对话**；工具返回信息里也会这样提醒 Agent。

#### 让 Agent 帮你改可见性名单

Lead 还带一个用于操作 `subagent-only-presets.json` 的 `preset_visibility` 工具：

- 「列出仅限作为子智能体的预设。」
- 「把 `my-reviewer` 设为仅限子智能体」（把它加入名单）
- 「让 `worker` 重新可以作为主 Agent 启动会话」（把它从名单移除）
- 「让新建会话的选择器显示全部预设」（用 `[]` 执行 `set`）

`set` 会整份替换名单。非法 id 会被拒绝；格式有效但当前尚未声明的 id 可以写入并附带警告，方便移除已失效的 id 或提前登记尚未声明的 id。每次 `set` 都需要你批准，改动只有在**重载 bundle（或重启 DSH）并新开对话**后才会生效。

#### 兜底：用 bundle 覆盖 `lead` 声明

当预设池需要由仓库复现、而不是依赖 profile 状态时，选这条路。按 DSH 的 patch 规则，覆盖行会**整份替换 `config`**，不会做深合并，所以这个 bundle 必须带上完整的 `preset-lead` 声明，只改动白名单那一行。先复制出来：

```sh
cp lead/preset.patch.yml ../my-lead-extended/cordis.patch.yml
```

（如果从已安装的包复制，路径是同一 profile 目录下的 `node_modules/dsh-subagent-preset-select/lead/preset.patch.yml`。）

这个 bundle 只需要两个文件：

```text
my-lead-extended/
├── package.json
└── cordis.patch.yml
```

`package.json`：

```json
{
  "name": "@you/lead-extended",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "dsh": { "bundle": { "patch": "./cordis.patch.yml" } }
}
```

在 `cordis.patch.yml` 中替换 `allowedAgentPresets` 那一行（复制过来的 `!!js` 表达式会读取上面那个 JSON 文件；若希望把列表直接放在这个 bundle 里，就改成字面量），并把自定义预设的声明加入同一个 `insert` 列表：

```yaml
allowedAgentPresets: [worker, reader, researcher, reviewer, verifier, cordis, my-reviewer]
```

然后在 **插件 → 添加插件** 中安装该目录。同 id 的声明会覆盖本 bundle 的 `preset-lead`，因此在下一次新建对话时生效。请保留本 bundle 的安装，它仍提供 `worker`、`reader`、`researcher`、`reviewer`、`verifier` 和 `cordis`。这里使用字面量白名单时，会忽略 `lead-presets.json`。

## 参与贡献

开发方式、仓库结构和离线检查详见 [CONTRIBUTING.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/CONTRIBUTING.md)。

## 许可证

本项目采用 [MIT](LICENSE) 许可证。© 2026 sogeisetsu
