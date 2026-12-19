# Release notes template

Copy this file to `docs/releases/<version>.md` and fill it in; the GitHub release
body uses the same text. `CHANGELOG.md` keeps the complete record — release notes
carry only what a user of the installed bundle can notice (see
[`CONTRIBUTING.md`](../CONTRIBUTING.md) → Release-note scope).

Every release note **must** include the bundled-files tree below: generate it from
the built archive (`tar -tzf dsh-subagent-preset-select-<version>.tgz` or
`npm pack --dry-run --json`), keep depth 1–2 (compress directories with `{a,b}`),
and comment every entry with its purpose.

## 中文

### 这个版本在做什么

- <用户可感知的改动 1，例如：`worker` / `reader` 现在也可以使用项目与用户技能>
- <改动 2>

### 安装包内容

```text
dsh-subagent-preset-select-<version>.tgz
├── package.json                # manifest：bundle 补丁列表、files、exports、peer/engines
├── README.md / README.zh.md    # 双语说明；同时是插件详情页
├── assets/                     # README 图片（插件详情页在 README 旁解析并显示）
│   └── subagent-row-preset-hover.png  # 子智能体行悬浮卡显示预设的界面截图
├── LICENSE                     # MIT
├── icon.svg                    # 插件图标（透明背景，36×36）
├── locale/{en,zh}.json         # bundle 卡片文案 + 按 UI 语言的 meta.detail
├── lead/                       # lead 单元：根智能体预设，暴露 agent_preset + preset_pool
│   ├── index.js                # subpath plugin `dsh-subagent-preset-select/lead`
│   ├── preset.patch.yml        # 声明：standard 工具列表 + allowedAgentPresets + persona + 池工具行
│   ├── icon.svg                # 该行在 Plugins 页的图标
│   └── locale/{en,zh}.json     # 该行在 Plugins 页的标题/简介
├── worker/                     # worker 单元：可写队友 preset
│   └── index.js, preset.patch.yml, icon.svg, locale/{en,zh}.json
├── reader/                     # reader 单元：只读队友 preset
│   └── index.js, preset.patch.yml, icon.svg, locale/{en,zh}.json
├── preset-label/               # 客户端单元：会话面板预设分区与子智能体行悬浮卡预设
│   ├── index.js                # 包根行的宿主半边
│   ├── client.js               # 浏览器产物：注册预设分区与 subagents 键的 details 槽位
│   └── cordis.patch.yml        # 包根行声明（name 等于包名）
└── pool/                       # 池文件单元：播种 + Agent 编辑工具
    ├── index.js                # 首次挂载播种与升级判断
    ├── tool.js                 # `preset_pool` 工具（list / set）
    ├── format.js               # id/note 归一化规则
    ├── cordis.patch.yml        # profileDir: !!js baseUrl
    ├── icon.svg
    └── locale/{en,zh}.json
```

### 升级注意

- <用户需要做什么；不需要就写：直接升级即可，无需额外操作。>

### 安装

**通过 DeepSeek Harness 界面安装（推荐）：**

1. 点击左侧边栏的 **插件**。
2. 点击 **添加插件**，粘贴 npm 包名 `dsh-subagent-preset-select` 或 GitHub 仓库地址 `https://github.com/sogeisetsu/subagent-preset-select`（不写版本即安装最新版）。
3. 确认安装，等插件出现在列表里并处于启用状态。
4. 打开 **设置 → Agent 预设**（设置里的顶层入口），选择 **Lead**；
5. 新建一个**新会话**（预设会在会话启动时绑定，已打开的会话保持原预设）。

其它方式（装到的都是同一个精简包）：

- npm CLI：`dsh plugin --profile desktop add dsh-subagent-preset-select`（需要固定版本时加 `@<version>`；CLI 只把包装进 profile，装完到插件页启用或确认该 bundle 行）
- Release 压缩包：下载 `dsh-subagent-preset-select-<version>.tgz`，执行 `dsh plugin --profile <profile> add <文件>.tgz`
- Git 地址：`dsh plugin --profile <profile> add github:sogeisetsu/subagent-preset-select`（需要固定 tag 时加 `#v<version>`）
- 本地仓库：在 Plugins → Add plugin 里填仓库根目录的绝对路径

### 要求

- DSH `0.2.2-rc.5` 或更高版本（`engines.dsh`: `>=0.2.2-rc.5`）。

### 回滚

- **Settings → Agent preset** 把新会话默认切回 `Standard`；或在 Plugins 页禁用/卸载。

### 校验和

- 附 `SHA256SUMS.txt`，用 `sha256sum -c SHA256SUMS.txt` 或 Windows `Get-FileHash` 核对。

## English

### What this release changes

- <user-visible change 1, e.g. `worker` / `reader` can now use project and user skills>
- <change 2>

### Bundled files

```text
dsh-subagent-preset-select-<version>.tgz
├── package.json                # manifest: bundle patch list, files, exports, peer/engines
├── README.md / README.zh.md    # bilingual user docs; also the plugin detail page
├── assets/                     # README images (the plugin detail page resolves them beside the README)
│   └── subagent-row-preset-hover.png  # screenshot of the subagent row hover card showing its preset
├── LICENSE                     # MIT
├── icon.svg                    # bundle icon (transparent, 36×36)
├── locale/{en,zh}.json         # bundle card text + meta.detail per UI language
├── lead/                       # the lead unit: agent_preset + preset_pool
│   ├── index.js                # subpath plugin `dsh-subagent-preset-select/lead`
│   ├── preset.patch.yml        # declaration: standard tool list + allowedAgentPresets + persona + pool tool row
│   ├── icon.svg                # row icon on the Plugins page
│   └── locale/{en,zh}.json     # row title/description on the Plugins page
├── worker/                     # the worker unit: writable teammate preset
│   └── index.js, preset.patch.yml, icon.svg, locale/{en,zh}.json
├── reader/                     # the reader unit: read-only teammate preset
│   └── index.js, preset.patch.yml, icon.svg, locale/{en,zh}.json
├── preset-label/               # the client unit: the Session panel preset section and the subagent row hover-card preset
│   ├── index.js                # host half of the package-root row
│   ├── client.js               # browser artifact: registers the preset section and the subagents-keyed details slot
│   └── cordis.patch.yml        # package-root row declaration (name equals package name)
└── pool/                       # the pool unit: seeding + the agent editor
    ├── index.js                # seeding and the upgrade decision
    ├── tool.js                 # the `preset_pool` tool (list / set)
    ├── format.js               # shared id/note normalization rules
    ├── cordis.patch.yml        # profileDir: !!js baseUrl
    ├── icon.svg
    └── locale/{en,zh}.json
```

### Upgrade notes

- <what users must do; otherwise: upgrade in place, no extra steps.>

### Install

**Install through the DeepSeek Harness UI (recommended):**

1. Open **Plugins** in the sidebar.
2. Click **Add plugin** and paste the npm package name `dsh-subagent-preset-select` or the GitHub repository address `https://github.com/sogeisetsu/subagent-preset-select` (no version means the latest release).
3. Confirm, and wait until the plugin appears in the list and is enabled.
4. Open **Settings → Agent preset** (a top-level Settings entry) and choose **Lead**;
5. Start a **new** conversation — presets bind at session start, so an open one keeps its preset.

Other paths (all install the same lean package):

- npm CLI: `dsh plugin --profile desktop add dsh-subagent-preset-select` (add `@<version>` to pin;
  the CLI only adds the package — enable or confirm the bundle row on Plugins)
- Release tarball: download `dsh-subagent-preset-select-<version>.tgz`, then `dsh plugin --profile <profile> add <file>.tgz`
- Git address: `dsh plugin --profile <profile> add github:sogeisetsu/subagent-preset-select` (add `#v<version>` to pin a tag)
- Local checkout: give the repository root's absolute path in Plugins → Add plugin

### Requirements

- DSH `0.2.2-rc.5` or newer (`engines.dsh`: `>=0.2.2-rc.5`).

### Rollback

- Switch the new-session default back to `Standard` in **Settings → Agent preset**, or
  disable/uninstall the bundle in Plugins.

### Verification

- `SHA256SUMS.txt` is attached; verify with `sha256sum -c SHA256SUMS.txt` (or `Get-FileHash`).

## Assets

| Asset | Purpose |
| --- | --- |
| `dsh-subagent-preset-select-<version>.tgz` | installable runtime package |
| `dsh-subagent-preset-select-<version>.zip` | the same files, for browsing |
| `SHA256SUMS.txt` | checksums for both archives |

**Full Changelog**: <https://github.com/sogeisetsu/subagent-preset-select/compare/v<previous>...v<version>>
