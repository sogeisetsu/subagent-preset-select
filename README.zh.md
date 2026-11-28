[<kbd>English</kbd>](README.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

给每个子智能体指定它自己的 Agent preset。以 **Lead** 作为根智能体时，`subagent` 工具带 `agent_preset` 参数：同一个会话可以派出可写的 **Worker**、只读的 **Reader**，或带 Cordis 工具的 `cordis` 预设——每个子智能体运行你选择的组合，而不是统一继承同一个 preset。

这是一个面向 **DSH 0.2.2-rc.5 Desktop**（DeepSeek Harness）的纯配置 bundle，**Lead** 之外还附带 **Worker** 与 **Reader** 两个队友预设。

## 你得到什么

三条以 `@deepseek-ai/dsh-agent-preset` 行声明的 Agent preset：

| Preset id | 工具 | 适用场景 |
|---|---|---|
| `lead` | shipped `standard` 的完整工具集；它的 `subagent` 工具暴露 `agent_preset`，枚举为 `worker`、`reader`、`cordis` | 根智能体：负责规划、派活，并保留标准能力 |
| `worker` | persona、shell、可写 `tool-fs`、搜索、技能、`tool-subagent-control`、compaction | 可写的队友：适合被指派的实现、审查或调研 |
| `reader` | persona、只读 `tool-fs`（`write: false`、`edit: false`）、搜索、技能、`tool-subagent-control`、compaction | 只读调查者：不能创建、修改或删除文件 |

`lead` 与 shipped `standard` 的唯一差异是 spawn 那一行：

```yaml
- id: tool-subagent
  config:
    provider: spawn
    toolName: subagent
    modelSelection: true
    modelDiscovery: true
    allowedAgentPresets: [worker, reader, cordis]
```

`allowedAgentPresets` 是一份由部署方维护的白名单，`@deepseek-ai/dsh-tool-subagent` 会把它变成模型可见的 `agent_preset` 枚举。省略该参数时，子智能体继承父级当前的 preset 版本，继承逻辑保持不变。

只有挂载了 `tool-subagent-control` 的 preset 会被列入白名单：子智能体只能使用自己 preset 里声明的工具，缺这一行就没有 `send_message`、`list_agents`、`wait_agent`——在团队里既联系不上也无法回复。官方 `minimal` preset 正因此被排除。官方 `standard` 声明及其他官方层都没有被 patch；这个 bundle 只做插入。

## 要求

- DSH `0.2.2-rc.5` Desktop（`engines.dsh`：`>=0.2.2-rc.5 <0.3.0`）。
- Node.js >= 22.15 只用于本地校验脚本；安装与运行不需要 Node。

## 安装

任选一种，装到的都是同一个精简包（按 `package.json` 的 `files` 打包）：

1. **Release 压缩包**——从 GitHub Release 下载 `dsh-subagent-preset-select-<version>.tgz`，执行
   `dsh plugin --profile <profile> add <下载目录>/dsh-subagent-preset-select-<version>.tgz`，
   或在 **Plugins → Add plugin** 里填它的绝对路径。
2. **Git 地址**——
   `dsh plugin --profile <profile> add github:sogeisetsu/subagent-preset-select#v<version>`
   （建议钉住 tag；完整写法 `git+https://github.com/sogeisetsu/subagent-preset-select.git#v<version>`
   也可以），或者把地址粘到 **Plugins → Add plugin**。
3. **npm**——
   `dsh plugin --profile <profile> add dsh-subagent-preset-select@<version>`，
   或在 **Plugins → Add plugin** 里填包名。
4. **本地仓库**——用插件管理器把本仓库根目录安装进来（`install_bundle`）；profile 里记录的是 `link:` 依赖，移动或重命名目录后需要重新安装。

装完后再选 preset（见「使用」）。

## 使用

### 1. 让新会话从 `lead` 启动

打开 **设置 → 通用 → 智能体预设**，选择 **Lead**。此后新会话从 `lead` 启动。这个选择按会话生效，且在会话启动时绑定：已有会话保持它启动时的 preset，不能中途切换。

只有 `lead` 会话里才有 `agent_preset` 参数——用 shipped `standard` 启动的会话仍然是普通的 `subagent` schema。

### 2. 让 lead 按 preset 派活

直接用自然语言告诉 lead 你要什么样的队友，例如：

- 「用 `worker` 子智能体实现 X，并跑测试。」
- 「用 `reader` 子智能体调研 Y，然后把结论汇报回来。」
- 「开一个 `worker` 修问题，再开一个 `reader` 审查。」

模型会调用 `subagent` 工具并带上 `agent_preset`，参数形状是：

```json
{ "prompt": "……", "agent_preset": "worker" }
```

省略 `agent_preset` 时，子智能体继承父级的 preset。子智能体需要 Cordis 检查工具时，也可以选 `cordis`。

### 3. 按团队方式协作

队友预设挂载了 `tool-subagent-control`，所以 lead 可以用 `send_message` 联系正在运行的子智能体、用 `wait_agent` 等它，子智能体也能把结果回传给 lead。`worker` 与 `reader` 没有挂载委派工具，默认委派深度 1 让它们不能再派生下一层子智能体。

### 4. 选对 preset

| 你想要… | 用 |
|---|---|
| 能改文件、能跑测试的子智能体 | `worker` |
| 只读、只做调查并汇报的子智能体 | `reader` |
| 需要检查运行中的 Host 或 Cordis 注册表 | `cordis` |

preset 不是安全沙箱：它决定组合出来的工具与提示词，不决定权限。preset id 不存在或无法加载时，工具会返回错误结果，并且不会启动子智能体。

## 回滚

- 在 **设置 → 通用 → 智能体预设** 里把新会话默认值切回 **Standard**，并
- 在插件管理器里移除或禁用本 bundle。

官方 `standard` 从未被覆盖，不需要恢复任何 shipped 定义。

## 仓库结构

| 路径 | 用途 |
|---|---|
| `lead/`、`worker/`、`reader/` | 每个 preset 一个能力单元：subpath plugin、`locale/` 与 `preset.patch.yml` 声明 |
| `locale/{en,zh}.json` | bundle 卡片文案与按 UI 语言区分的 `meta.detail` |
| `scripts/validate-patch.cjs` | 补丁文件的离线结构校验 |
| `scripts/scan-sessions.cjs` | 从 DSH 会话日志解码出主机侧验收证据 |
| `docs/` | 验收报告、各版本 release 说明、能力单元约定 |

## 开发

```sh
npm install
npm run validate
```

`npm run validate` 用 `js-yaml` 解析每个补丁文件并编译每个 `!!js` 表达式；CI 在每次 push 和 PR 时运行它。要重新生成主机侧验收证据，运行
`node scripts/scan-sessions.cjs <encoded-workspace-dir>`；它写入 `verification/raw/`，该目录已被 git 忽略。

## 许可证

MIT——见 [LICENSE](LICENSE)。© 2026 sogeisetsu
