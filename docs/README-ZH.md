[<kbd>English</kbd>](../README.md)

# subagent-preset-select

这是一个用于 DSH 0.2.2-rc.5 Desktop 的 workspace bundle：它让**主智能体（lead）**在派生每个
子智能体时可以为该子智能体选择不同的 Agent preset（智能体预设）。

- `subagent-preset-select/` —— 可安装的 bundle（`@local/dsh-subagent-preset-select`）：
  三条 Agent preset 声明（`lead`、`worker`、`reader`）。
- `scripts/validate-patch.cjs` —— bundle 补丁的离线结构检查（用 profile 的 `js-yaml`
  解析 YAML、编译每个 `!!js` 表达式，并核对本 bundle 声称的声明结构）。

用插件管理器安装（`install_bundle`，target 指向 `subagent-preset-select/` 的绝对路径），
然后在「设置 → 通用 → 智能体预设」里把 **Lead** 设为新会话的默认预设。
行为说明与回滚方式见 bundle 的 README。
