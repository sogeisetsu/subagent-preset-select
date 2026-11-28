# 更新日志

本文件记录本插件的所有重要变更。

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [1.2.2] - 2026-11-28

### 修复

- 更正文档中的错误说法：Git 地址安装与 Release `.tgz` 安装得到的是同一个精简包（都按 `package.json` 的 `files` 打包，17 个运行时文件）；Git 安装只是额外在本机克隆仓库。已用 `pnpm add github:sogeisetsu/subagent-preset-select#v1.2.1` 实测确认：安装目录为 17 个文件、约 29 KB。
- `README.md`、`README.zh.md`、`CONTRIBUTING.md` 与 Release 说明同步更正；Git 安装示例钉到 `v1.2.2`。

## [1.2.1] - 2026-11-28

### 变更

- 安装包精简：`package.json` 的 `files` 只保留运行时文件（补丁、三个 subpath plugin 及其 locale、`locale/*.json`、图标、以及 `meta.detail` 指向的两份 README）；`AGENTS.md`、`CHANGELOG.md`、`CONTRIBUTING.md`、`docs/`、`scripts/`、`.github/` 不再随包安装。
- 新增 Git 地址安装方式：`dsh plugin --profile <profile> add github:sogeisetsu/subagent-preset-select#v1.2.1`，或在 Plugins → Add plugin 里粘贴 Git 地址。

### 修复

- Release 资产改为精简包：`.tgz` 从约 25 KB 降到约 10 KB，`.zip` 同步精简。

## [1.2.0] - 2026-11-28

### 变更

- 插件名在中英文界面统一显示为英文 `Subagent preset select`。
- 重写插件简介：强调新增的 `Lead` 预设能让主智能体为它派生的每个子智能体指定不同的预设，`Worker` 与 `Reader` 是同时新增的两个队友预设；不再以“新增了三个预设”作为卖点。
- preset 卡片简介改为中英双语单行（DSH 对自定义 preset 的显示文案不做本地化，见上游 [Discussion #3610](https://github.com/deepseek-ai/deepseek-harness/discussions/3610)）。
- README 增加从 Release 压缩包安装的说明。

### 新增

- `CONTRIBUTING.md`：开发流程、分支与小节提交约定、本地化规则、发布流程。
- `CHANGELOG.md`：本文件。
- 首个 GitHub Release（`v1.2.0`），附可安装的 `.tgz`、浏览用 `.zip` 与校验和文件。

## [1.1.0] - 2026-11-27

### 变更

- 仓库根目录即插件包根：删除 `subagent-preset-select/` 嵌套目录，`install_bundle` 的 target 变为仓库根。
- 三行 preset 改为三个 subpath plugin（`dsh-subagent-preset-select/lead`、`/worker`、`/reader`），各自带 `locale/`，Plugins 页的组件行标题与简介不再相同。
- 包名由 `@local/dsh-subagent-preset-select` 改为 `dsh-subagent-preset-select`。
- 插件详情文档按界面语言选择（`locale/zh.json` 的 `meta.detail` 指向 `README.zh.md`）。
- 新增 `.gitignore`、`LICENSE`（MIT）、GitHub Actions 校验工作流、`docs/verification.md` 与 `docs/acceptance/`。

### 修复

- 修复 `lead` 预设的 `skill-filesystem` 表达式：Loader 的 `!!js` 上下文不提供 `process.env.DSH_INSTALL_DIR`，改回与官方 `standard` 相同的 `createRequire(baseUrl)` 解析，并加不抛错的兜底，避免整个预设加载失败。

## [1.0.0] - 2026-11-27

### 新增

- `lead` 预设：完整的 `standard` 工具集，其 `subagent` 工具暴露 `agent_preset` 参数，枚举含 `worker`、`reader`、`cordis`。
- `worker`、`reader` 预设：可写 / 只读的队友预设，均挂载 `tool-subagent-control`，保留 `send_message`、`list_agents`、`wait_agent`。
- 离线校验脚本 `scripts/validate-patch.cjs` 与宿主机取证脚本 `scripts/scan-sessions.cjs`。
- 首次验收：新会话（根 preset = `lead`）中 `agent_preset` 生效；子会话分别以 `worker`、`reader`、`cordis` 启动，省略参数时继承父 preset；Team 四个任务工具可用；官方 `standard` 未被覆盖。
