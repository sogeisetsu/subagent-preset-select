[<kbd>English</kbd>](README.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

这是一个用于 **DSH 0.2.2-rc.5 Desktop** 的纯配置 bundle。它新增 **Lead** 智能体预设：当 Lead 作为根智能体运行时，它的 `subagent` 工具带 `agent_preset` 参数，可以为派生的每个子智能体指定不同的 Agent preset（`worker`、`reader`、`cordis`）；同时附带 **Worker** 与 **Reader** 两个队友预设。

## 它新增了什么

三条以 `@deepseek-ai/dsh-agent-preset` 行声明的 Agent preset：

| preset id | 组成 | 用途 |
|---|---|---|
| `lead` | 照搬 shipped `standard` 的插件列表，只有一处改动 | 根智能体：保留完整的 standard 工具集，其 `subagent` 工具暴露 `agent_preset` 参数，枚举包含 `worker`、`reader`、`cordis` |
| `worker` | persona、指令、shell、`tool-fs`（可写）、`tool-fs-search`、`skill-filesystem` + `tool-skill`、`tool-subagent-control`、compaction | 可写的队友，用于被指派的实现、审查或调研工作 |
| `reader` | persona、指令、`tool-fs`（`write: false`、`edit: false`）、`tool-fs-search`、`skill-filesystem` + `tool-skill`、`tool-subagent-control`、compaction | 只读的调查者 |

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

`allowedAgentPresets` 是部署侧的白名单，`@deepseek-ai/dsh-tool-subagent` 会把它变成模型可见的 `agent_preset` 枚举。省略该参数时，子智能体仍然沿用父智能体当前的 preset revision，继承照常生效。shipped 的 `standard` 声明、`agent-preset-registry` 行以及所有其他官方 bundle 层都没有被 patch：本 bundle 只插入新的声明。

两个队友 preset 都挂载 `@deepseek-ai/dsh-tool-subagent-control`，因此用它们启动的子智能体保留 `send_message`、`list_agents` 和 `wait_agent`。白名单里只放挂载了该控制行的 preset：子智能体只能使用自己 preset 里声明的工具，缺了 `tool-subagent-control` 就没有 `send_message`、`list_agents`、`wait_agent`，在团队里既联系不上也无法回复；官方 `minimal` preset 正因此被排除在外。两者都不挂载委派工具，所以默认委派深度 1 仍是有效上限。

## 安装

用插件管理器安装（`install_bundle`，target 指向本仓库根目录），然后在 **设置 → 通用 → 智能体预设** 中把 **Lead** 选为新会话的默认预设。此后新会话从 `lead` preset 启动；已有会话保持它们启动时的 preset。profile 里记录的是 `link:` 依赖，所以移动或重命名本目录后需要重新安装一次。也可以从 GitHub Release 下载 `.tgz`，用 `dsh plugin --profile <profile> add <file>.tgz` 安装（或 Plugins > Add plugin）。

也可以直接从 GitHub 以 Git 依赖安装：`dsh plugin --profile <profile> add github:sogeisetsu/subagent-preset-select#v1.2.2`（建议钉住 tag；完整的 `git+https://github.com/sogeisetsu/subagent-preset-select.git#v1.2.2` 也可以），或者把地址粘到 Plugins → Add plugin。

从 npm 安装：`dsh plugin --profile <profile> add dsh-subagent-preset-select@<version>`（或在 Plugins → Add plugin 里填包名）。

三种方式装到的都是同一个精简包：`.tgz`、Git 安装与 npm 安装都按 `package.json` 的 `files` 打包（只含运行时文件）；Git 安装只是额外在本机克隆一次仓库。

## 回滚

- 在 **设置 → 通用 → 智能体预设** 中把新会话默认改回 **Standard**，并且
- 在插件管理器中移除或禁用本 bundle。

`standard` 本身从未被覆盖，因此不需要恢复任何 shipped 定义。

## 仓库结构

| 路径 | 用途 |
|---|---|
| `lead/`、`worker/`、`reader/` | 每个 preset 一个能力单元：subpath plugin（`dsh-subagent-preset-select/<preset>`）、自己的 `locale/`，以及声明用的 `preset.patch.yml` |
| `locale/{en,zh}.json` | bundle 卡片的文案，以及按界面语言选择的 `meta.detail` |
| `scripts/validate-patch.cjs` | 补丁的离线结构检查 |
| `scripts/scan-sessions.cjs` | 从 DSH 会话日志解码出主机侧验收证据 |
| `docs/verification.md` | 验收报告 |
| `docs/acceptance/` | 新会话验收的 runbook 与机器可读报告 |
| `AGENTS.md` | 给编码智能体的说明 |

## 开发

```sh
npm install
npm run validate
```

`npm run validate` 用 `js-yaml` 解析补丁并编译每个 `!!js` 表达式；CI 在每次 push 和 PR 时运行它。要重新生成主机侧验收证据，运行 `node scripts/scan-sessions.cjs <encoded-workspace-dir>`；它会写入 `verification/raw/`，该目录已被 git 忽略。

## 要求与限制

- 只有当挂载该工具时带了 `allowedAgentPresets` 的 preset 才会出现 `agent_preset` 参数；用 shipped `standard` preset 启动的会话仍是普通的 `subagent` schema。
- preset 选择在子智能体启动时解析；不存在或无法加载的 preset id 会返回一个出错的工具结果，且不会启动子智能体。
- preset 不是安全沙箱；它们决定组合出来的工具与提示词。
- 修改 preset 声明只影响之后创建的智能体；已有会话在首轮之后无法切换 preset。
- 每一行都是一个 re-export `@deepseek-ai/dsh-agent-preset` 的 subpath plugin；包声明了该 peer，因此 linked 安装时会从 DSH 安装目录解析这个 import。
