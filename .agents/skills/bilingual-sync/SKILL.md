---
name: bilingual-sync
description: 同步本仓库的中英文对照文档：`README.md` ↔ `README.zh.md`，以及 `AGENTS.md` → `docs/Agents-zh.md`（本地镜像，被 gitignore）。当任一侧被修改、发版前需要核对中英一致、或用户说「同步中英文 / README 两边对一下 / AGENTS 中文版更新一下」时使用。
whenToUse: 修改 README.md、README.zh.md 或 AGENTS.md 之后；发版前检查中英是否一致；需要重建 docs/Agents-zh.md 时。
---

# bilingual-sync

保持本仓库两对中英文文档一致，只做翻译同步，不做内容重构。

## 同步对

| 英文侧（权威） | 中文侧 | 是否入库 |
|---|---|---|
| `README.md` | `README.zh.md` | 两侧都提交 |
| `AGENTS.md` | `docs/Agents-zh.md` | 中文侧被 `.gitignore` 忽略，只留在本地 |

`AGENTS.md` 是规则的唯一权威版本；`docs/Agents-zh.md` 只是本地阅读镜像，两者冲突时以 `AGENTS.md` 为准。

## 步骤

1. **找 drift**：分别读取两侧，按标题序列逐节比对——标题文本与层级、列表项数、代码块、表格列数、badge 与链接、数字。把差异列成表：`节 | 哪侧滞后 | 缺什么`。
2. **只改滞后的一侧**：以英文侧为准翻译或补齐；中文侧若是权威（例如中文用户先写到 README.zh.md），反向补齐英文侧。
3. **重建 `docs/Agents-zh.md`**：缺失或过期时按 `AGENTS.md` 全量重写；**不要 `git add`**，它被 `.gitignore` 忽略，只留在本地。
4. **自检**：两侧标题序列一致；badge 数量一致；术语与标点符合 CONTRIBUTING 的 Chinese terminology 表；示例版本号与当前 `package.json` 一致；`git diff --check` 无空白错误；`git status` 不出现 `docs/Agents-zh.md`。
5. **报告**：给出「已同步的节」与「有意保留英文的内容」两张小表，并注明本地镜像是否已刷新。

## 翻译规则

- 代码块、命令、路径、环境变量名（`DSH_HOME` 等）、包名、preset id、工具名、URL、badge 片段**原样保留**，不翻译。
- 保持标题层级、列表顺序、表格列数与英文侧一致；不新增、不删除、不重构内容。
- `<kbd>English</kbd>` / `<kbd>中文</kbd>` 语言切换链接两侧都要在，且指向对方文件。
- badge 行两侧字节一致（同一组 URL，不改 label、颜色、logo、仓库地址）。
- 中文用全角标点（，。：；），代码内标点保持原样；不要用破折号承担动词（"MIT——见 LICENSE" 是直译错误，写「本项目采用 [MIT](LICENSE) 许可证。」）。
- 术语按 `CONTRIBUTING.md` → Localization → **Chinese terminology** 表：预设 / 可指派的预设池 / 插件 / 添加插件 / 「设置 → Agent 预设」（不是「智能体预设」）/ 创造模式（仅指 `cordis`）；preset id、工具名、`agent_preset`、Lead/Worker/Reader 保留英文。
- 示例版本号跟随当前 release：安装示例用 `@latest`，需要钉版本时用当前 `package.json` 的版本（如 `@1.5.0`），不要引用旧版本。
- 行尾 LF；不要把中文长段落按英文宽度硬折行（软换行会在渲染时变成多余空格）。

## 禁止

- 不把 `docs/Agents-zh.md` 加入 git（被 ignore）；它只能由本 skill 在本地生成。
- 不在同步任务里顺手改写规则、调整章节结构或修别的文件。
- 不翻译 `AGENTS.md` 的代码块内容，也不改 `!!js` 表达式、patch 片段、命令参数。
- 不改 badge 的 label/color/logo/URL，不换用别的 badge 服务。

## 输出格式

```text
同步对 1：README.md ↔ README.zh.md
  已同步：<节名>（中文侧补齐 N 行）
  有意保留英文：<术语/命令列表>
同步对 2：AGENTS.md → docs/Agents-zh.md
  本地镜像：已重建（git 忽略，未提交）
残留：<无 / 需要人工确认的点>
```
