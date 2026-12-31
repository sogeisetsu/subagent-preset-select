[<kbd>English</kbd>](README.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness) [![DSH support 0.4.0-rc.1+](https://img.shields.io/badge/DSH_support-0.4.0--rc.1%2B-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

![概览：Lead 为每个子智能体选择预设，会话面板显示各子智能体所用的预设](docs/overview.zh.png)

新增 **Lead** 预设——它打破了「子智能体只会继承父级预设」的限制：当 Lead 作为根智能体运行时，它的 `subagent` 工具带 `agent_preset` 参数，可以为每个子智能体指定不同的预设。Lead 还带有一套编排人格 `suffix`（委派、分阶段执行、证据驱动验证、失败恢复与简洁沟通），在它的新会话中生效。

另外附带五个现成的队友预设：可写并可上网查文档的 **Worker**、只读的 **Reader**、只读并可上网调研的 **Researcher**、只读审查的 **Reviewer**、能跑测试与命令验证结论的 **Verifier**。这五个都是内部角色，不会出现在新建会话的预设选择器和设置页的 Agent 预设列表里；它们只由 Lead 通过 `agent_preset` 指派。

适用于 **DSH 0.4.0-rc.1 及更高版本**（DeepSeek Harness），已在 `0.4.0-rc.1` 与 `0.4.0-rc.2` 验证，没有版本上限；验收记录见仓库的[验收报告](https://github.com/sogeisetsu/subagent-preset-select/blob/main/docs/verification.md)。

**目录：** [Lead 与 `standard` 的对比](#lead-与-standard-的对比) · [可指派的预设池](#可指派的预设池) · [安装](#安装) · [使用](#使用) · [参与贡献](#参与贡献) · [许可证](#许可证)

## Lead 与 `standard` 的对比

**`lead` 在 `standard` 预设上增加了几处**：`subagent` 工具可以为每个子智能体指定不同预设（`allowedAgentPresets`）；人设为 `<profile>/lead-presets.json` 里的每条 `note` 追加一行路由提示，并附带 `preset_pool` / `preset_visibility` 的固定工具提示；并挂载这两个工具，让 Agent 能编辑预设池和仅作子智能体的可见性名单。人设还包含静态编排纪律（`persona.suffix`）：团队委派、分阶段执行、独立写入域并行、证据与收敛后终验、失败恢复和沟通规范。它还有两处有意的差异：不挂 `tool-cordis`（创造模式的 inspect 工具只留在 `cordis` 预设里），并带一条旧版 Office 包的兼容行（在较新的 DSH 上自动禁用）。其余部分——指令、技能、市场以及其他工具——与 `standard` 一致。它可以看作是一个**在调用子智能体时能给每个子智能体指定不同预设的 `standard` 加强版**。

由于预设是一份解析后的模块清单，而 DSH 没有预设继承，`lead` 会整份复制内置的 `standard` 行；DSH 升级如果重命名或新增预设包，本 bundle 可能需要发一个新版本。

|                   | `standard`（内置） | `lead`（本插件）                     |
| ----------------- | -------------- | ------------------------------- |
| 子智能体的预设           | 继承父级预设         | 通过 `agent_preset` 按子智能体指定       |
| `agent_preset` 取值 | —              | `worker`、`reader`、`researcher`、`reviewer`、`verifier`、`cordis`（可扩展） |
| 人设路由提示            | —              | 按 `<profile>/lead-presets.json` 的 `note` 每条一行 + 固定工具使用提示 |
| 编排纪律              | —              | 静态 `persona.suffix`：委派策略、分 pass 执行、并行写入域、证据与验证、失败恢复、沟通规范 |
| 池文件编辑             | —              | `preset_pool` 工具（`list` / `set`，写入需用户确认） |
| 可见性名单编辑           | —              | `preset_visibility` 工具（`list` / `set`，写入需用户确认） |
| 其余部分              | 标准组合           | 与 `standard` 一致，但不含 `tool-cordis`，并多一条 Office 兼容行 |
| 适用场景              | 默认会话           | 需要为子智能体挑选预设的会话                  |

## 可指派的预设池

| 预设             | 文件工具可写 | 能跑命令 | 有网页搜索/抓取 | 适用场景            |
| -------------- | ---- | ---- | ---- | --------------- |
| `worker`       | 能    | 能    | 能    | 被指派的实现、本地测试与按需查文档 |
| `reader`       | 不能   | 不能   | 不能   | 纯本地只读调查与汇报      |
| `researcher`   | 不能   | 不能   | 能    | 深入查外部文档与最新资料（网页搜索与抓取） |
| `reviewer`     | 不能   | 不能   | 不能   | 只读审查改动与方案，按严重程度给意见；需要 Lead 提供 diff |
| `verifier`     | 不能   | 能    | 不能   | 独立验证：跑测试、构建或命令核对结论，不改源码 |
| `cordis`（创造模式） | 能    | 能    | 能    | 需要子智能体用创造模式开发插件 |

表中的「文件工具可写」指 `tool-fs` 的写入能力，「有网页搜索/抓取」指挂载了 `tool-web`。`verifier` 的 shell 仍能写文件、安装依赖并产出构建产物，「不改源码」是行为约定而非沙箱限制；shell 能否联网也取决于运行时权限。`reader` 与 `reviewer` 的工具面相同，区别在任务和输出契约。

默认预设池是 `worker`、`reader`、`researcher`、`reviewer`、`verifier`、`cordis`；profile 目录下的一个 JSON 文件可以把它换成你自己的列表，见**修改可被指派的预设池**。预设必须出现在这个池里才能被指派，而池中的预设必须挂载 `@deepseek-ai/dsh-tool-subagent-control` 才能参与团队。

哪些预设只能当子智能体由你决定。profile 目录下的 `subagent-only-presets.json`
（Desktop 是 `~/.dsh/profiles/desktop/subagent-only-presets.json`）是一个预设 id
的 JSON 数组；首次挂载时会写入五个队友 id（`worker`、`reader`、`researcher`、`reviewer`、`verifier`）：

- 把 id 写进数组：该预设从新建会话的预设选择器和 **设置 → Agent 预设** 列表隐藏（Lead 仍可指派它）；
- 不写进数组的预设（包括你自己的自定义预设）：可以作为主智能体启动会话；
- 写成 `[]`：所有预设都显示；
- 文件不是合法 JSON 或不是数组时：回退到内置五项，且不会改写该文件；文件缺失时会重新生成这五项；
- 当前恰好是默认值的预设：即使在名单里也保留显示。

也可以直接让 Agent 改：Lead 的 `preset_visibility` 工具可以列出或替换这份名单，
写入前会请你批准。例如「把 `my-reviewer` 设为只能当子智能体」「让 `worker`
恢复可作为主智能体」「让新会话选择器显示全部预设」（写入 `[]`）。

该文件在本 bundle 的行挂载时读取：编辑后在 **插件** 页把 bundle 关一次再打开，或重启 DSH。
这是选择界面层面的过滤，不是 Host 级权限：会话恢复与子智能体指派不受影响；直到 DSH 上游提供
「仅子智能体」声明前，程序化接口仍可把被隐藏的预设选作根会话预设。详见
[docs/upstream/preset-visibility.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/docs/upstream/preset-visibility.md)。

## 安装

### 通过 DeepSeek Harness 界面安装（推荐）

1. 点击左侧边栏的 **插件**，再点 **添加插件**。
2. 粘贴下面任意一项并确认：
   - npm：`dsh-subagent-preset-select@latest`——也可以钉版本，例如
     `dsh-subagent-preset-select@2.2.1`。
   - GitHub：`https://github.com/sogeisetsu/subagent-preset-select`。
   - 本地仓库目录路径。
3. 等 bundle 行出现并处于启用状态。

界面安装不需要填 profile。

### 通过命令行安装

```sh
dsh plugin --profile desktop add dsh-subagent-preset-select@latest
```

`--profile` 是必填参数；Desktop 使用 `desktop` profile，也可以指定其他 profile（如 `web`）。CLI 只负责把包加进 profile；安装后到 **插件** 页启用或确认该 bundle 行。

## 使用

### 从 Lead 启动

会话在启动时绑定预设，所以要在开始对话前选择 **Lead**：

- **以后每次新对话都用 Lead：** 在 **设置 → Agent 预设** 里把默认预设设为 **Lead**。
- **只对这一次对话：** 新开对话时，在输入框上方的预设选择器里选 **Lead**。

已经在运行的会话会保持原来的预设。

### Lead 用不同的预设派活

直接说明你要什么样的队友：

- 「用 `worker` 子智能体实现 X，并跑测试。」
- 「用 `reader` 子智能体调研 Y，然后把结论汇报回来。」
- 「开一个 `worker` 修问题，再开一个 `reader` 审查。」
- 「用 `researcher` 查一下这个库的最新用法，把来源链接带回来。」
- 「让 `reviewer` 审查刚才的改动，按严重程度列出问题。」
- 「让 `verifier` 独立跑一遍测试和构建，确认这个改动没有破坏任何东西。」
- 「请指派一个不继承上下文的子智能体，用创造模式开发一个插件，实现我们刚才聊到的需求。」

Lead 会调用 `subagent` 并带上 `agent_preset`：

```json
{ "prompt": "……", "agent_preset": "worker" }
```

省略 `agent_preset` 时，子智能体继承父级预设。

想知道某个子智能体用的是哪个预设、现在是什么状态：打开它的会话，会话头会显示预设名。父会话留在主视图时，打开会话头的会话面板开关：把鼠标移到「子智能体」分区中任意一行，它的悬浮卡里会显示该子智能体启动时使用的预设；「子智能体预设」一栏还按预设分组（跨所有可达后代），每组一行——写 `预设 id ×子智能体数 · 状态统计`，例如「1 个运行中，2 个已完成」或「2 个未运行（尚无运行记录）」。运行中的组带进行中图标，文字与图标一起说明整体状态；把鼠标移到该行，悬浮卡里逐条列出每个子智能体的状态与名字（运行中 / 已完成 / 失败 / 已中断 / 未运行（尚无运行记录）），状态、数量和具体子智能体一一对应。子智能体行本身的行文字仍不显示预设——那些行是官方包写死的标记，没有行内文字的槽位。

![悬停会话面板中「子智能体」分区的任意一行，悬浮卡显示该子智能体的预设](assets/subagent-row-preset-hover.png)

*悬停「子智能体」分区的任意一行，悬浮卡显示该子智能体启动时使用的预设。*

### 修改可被指派的预设池

这里有两件独立的事：自定义预设仍然需要被**声明**（这需要一个 bundle），而 `lead` 能指派哪些预设，由 profile 目录下的一个小 JSON 文件决定。把预设池写进 bundle 的覆盖方式保留作兜底。

#### 1. 声明自定义预设

预设（preset）是 `@deepseek-ai/dsh-agent-preset` 声明。它的 `config` 里 **`id`（小写字母、数字与连字符）和 `plugins` 是必填字段**（`plugins` 可以为空），`name`、`description`、`order` 可选。放进预设池的预设必须挂载 `@deepseek-ai/dsh-tool-subagent-control`，这样子智能体才能在团队里使用 `send_message` / `list_agents` / `wait_agent`；未挂载的预设会被 `preset_pool set` 拒绝：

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

在 **插件 → 添加插件** 里安装声明该预设的 bundle，等它的行变为启用状态。

自定义预设默认作为主智能体预设显示；如果只允许它作为子智能体使用，把它的 id 写进
`subagent-only-presets.json`。还要让 Lead 能指派它时，再把它加入 `lead-presets.json`。

#### 2. 修改 profile 目录里的 `lead-presets.json`

本 bundle 会在首次挂载时**自动创建** `lead-presets.json`（Desktop 是 `~/.dsh/profiles/desktop/lead-presets.json`），所以你总有一个文件可以改。内容可以是预设 id 的数组，也可以是带 `note` 的对象数组：

```json
[
  "cordis",
  { "id": "worker", "note": "可写实现类任务" },
  { "id": "reader", "note": "只读调研；没有 shell，也不能改文件" }
]
```

- 想换预设池就改这个文件，下次挂载生效。
- **升级保留你改过的条目，只追加新增预设。** 本 bundle 会写一个隐藏的校验文件（`.dsh-subagent-preset-select.pool-state.json`）记录播种内容的哈希和上一次随包发布的预设 id（`knownIds`）。文件仍与哈希一致（你没改过）时，升级会整体更新默认池（旧文件留作 `lead-presets.json.bak`）；一旦你改过这个文件，升级绝不改写、重排或删除你已有的条目——包括你改过的 note 和你删掉的预设——只会**追加**插件这次新增、且你的文件里还没提到的预设，合并前的文件同样留作 `lead-presets.json.bak`。想完全恢复默认池：删掉池文件和这个校验文件即可。
- 该文件会**替换**内置预设池，所以要保留的 id 都要写进去；没有这个文件时预设池仍是 `worker`、`reader`、`researcher`、`reviewer`、`verifier`、`cordis`。
- 只接受由小写字母、数字与连字符组成的 id；非法条目会被忽略，重复 id 以第一次出现为准（保留它的 note），顺序保持不变。纯字符串数组仍然有效。
- `note` 是**用户写给模型的路由提示**，不是给预设列表看的描述，也不是指令：Lead 预设会为每条 note 在系统提示里加一行，于是模型知道该挑哪个子预设，而 bundle 里没有写死任何预设名；人设文本会说明这些 note 只是提示、不是指令。note 会被折叠成一行、截断到 160 字符，只有前 12 条会被注入；没有 note 的条目什么都不加，其余 id 仍然可以被指派。
- 文件缺失、JSON 损坏、内容不是数组、空数组，或没有任何合法 id 时，回退到默认预设池，DSH 仍能正常启动。`preset_pool list` 会报告实际生效的回退池与原因，并标出未声明、无法挂载或缺少 `tool-subagent-control` 的 id。
- 预设池在本 bundle 的行挂载时读取：在 **插件** 页把这个 bundle 关一次再打开（或重启 DSH），然后**新开**一个会话。

这个文件属于 profile 状态而不是包内容，升级插件不会重置它。

#### 让 Agent 帮你改池子

Lead 预设自带一个 `preset_pool` 工具，所以你可以直接对 Agent 说：

- 「列出当前子智能体池，并说明每个适合什么任务」
- 「把 `my-reviewer` 加进池子，note 写：只读代码审查」
- 「只保留 `worker` 和 `reader`」——`set` 是**整份替换**，没列出的 id 会被删除
- 「把 `cordis` 的 note 改成：改 DSH 配置时用」

`set` 会把每个 id 对照已声明的预设校验一遍：未声明的 id、无法挂载的预设、以及没有挂载 `tool-subagent-control` 的预设都会被拒绝。由于写入会改变之后会话里 Lead 系统提示的内容，DSH 会在每个 `set` 执行前请你确认（没有可用的审批通道时会拒绝执行）。工具会把结果写进同一个 `lead-presets.json`，并把它标记为「用户所有」：之后插件升级不会再覆盖它。改完不会立刻生效——**重载 bundle（或重启 DSH）后新开会话**才会用上新池子；工具返回里也会提醒 Agent 这一点。

#### 让 Agent 帮你改可见性名单

Lead 还带一个 `preset_visibility` 工具，用来读写 `subagent-only-presets.json`：

- 「列出当前只能当子智能体的预设」
- 「把 `my-reviewer` 设为只能当子智能体」（把它加进名单）
- 「让 `worker` 恢复可以作为主智能体启动会话」（把它从名单删掉）
- 「让新会话选择器显示全部预设」（`set` 写 `[]`）

`set` 会整份替换名单；非法 id 会被拒绝，合法但当前未声明的 id 允许写入并附带警告
（方便删除失效 id 或提前填写）。每次 `set` 前 DSH 都会请你批准；修改后需要
**重载 bundle（或重启 DSH）并新开会话**才生效。

#### 兜底：用 bundle 覆盖 `lead` 声明

当预设池必须能从仓库复现、而不是放在 profile 状态里时走这条路。DSH 的 patch 规则里，覆盖某一行会**整份替换 `config`**（不会深合并），所以这个 bundle 需要带上 `preset-lead` 的完整声明，只改其中白名单一行。先把它复制出来：

```sh
cp lead/preset.patch.yml ../my-lead-extended/cordis.patch.yml
```

（如果是从已安装的包复制：profile 目录下的 `node_modules/dsh-subagent-preset-select/lead/preset.patch.yml`。）

bundle 只需要两个文件：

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

在 `cordis.patch.yml` 里把 `allowedAgentPresets` 那行换掉（复制过来的 `!!js` 表达式会读上面那个 JSON 文件；若列表要放在这个 bundle 里，就换成字面量），并把自定义预设的声明放进同一个 `insert` 列表：

```yaml
allowedAgentPresets: [worker, reader, researcher, reviewer, verifier, cordis, my-reviewer]
```

然后在 **插件 → 添加插件** 里填这个 bundle 目录的路径。同 id 的声明会覆盖本插件的 `preset-lead`，安装后新开会话即生效。本插件保持安装即可，`worker` / `reader` / `researcher` / `reviewer` / `verifier` / `cordis` 仍由它提供。这里的字面量白名单不会读 `lead-presets.json`。

## 参与贡献

开发方式、仓库结构与离线检查见 [CONTRIBUTING.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/CONTRIBUTING.md)。

## 许可证

本项目采用 [MIT](LICENSE) 许可证。© 2026 sogeisetsu
