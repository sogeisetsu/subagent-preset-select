# PRESET-POOL-CHECK — 1.5.0 的可指派预设池与子智能体预设显示

这是一份可重跑的人工验收脚本：验证 `<profile>/lead-presets.json` 的替换/回退语义，以及子智能体目录弹窗底部的 preset 列表。**不要**在自动化会话里直接照做——需要真实 Desktop 界面与一次应用重启。

## 0. 前置

- DSH `0.2.2-rc.5` Desktop，profile `desktop`。
- 本 bundle 已装进该 profile；验证本仓库构建时先 `remove_bundle` 再 `install_bundle`（仓库根目录），然后 `set_bundle` 关/开各一次。
- 记下 `<profile>` 路径（`~/.dsh/profiles/desktop`）。

## 1. 替换语义（`worker` + `standard`）

1. 写 `<profile>/lead-presets.json`：

   ```json
   ["worker", "standard"]
   ```

2. 插件页把 bundle 关一次再打开（让 `!!js` 表达式重新求值）。
3. 新开一个 **Lead** 会话，让 lead 派两个子智能体：`agent_preset=worker` 应成功，`agent_preset=reader` 应被拒（`reader` 不在池里）。
4. 期望：该会话首个请求里 `subagent` 工具的 `agent_preset.enum` 恰为 `["worker","standard"]`；拒绝信息为 `agent_preset must be one of: worker, standard`。

机器取证：

```sh
node scripts/scan-sessions.cjs <encoded-workspace-dir>
```

在 `verification/raw/host-session-scan.json` 里查该根会话的 `subagentTool` 与子会话 header 的 `agentPreset`。

## 2. 回退语义（坏 JSON）

1. 把 `<profile>/lead-presets.json` 写成坏 JSON（例如 `{"broken": `）。
2. 再次关/开 bundle；新开 Lead 会话，派 `worker` 与 `reader` 各一个。
3. 期望：`enum` 为 `["worker","reader","cordis"]`（回退默认三项），两个子智能体都成功；DSH 启动日志里没有 preset 挂载失败。

## 3. 弹窗里的 preset（客户端产物）

1. **完全退出并重开 DeepSeek Harness**（浏览器产物只在页面加载时进入模块图；切换 bundle 不会重载它）。
2. 在任意 Lead 会话里派至少两个不同预设的子智能体。
3. 悬停会话头的子智能体目录：弹窗底部应按预设分组，每组写 `预设 id ×子智能体数`，后面跟该组子智能体的名字（顿号隔开，放不下时组内换行），与子会话的 `agentPreset` 一致。
4. 失败排查：应用菜单 → 开发者工具控制台，看 `__ModuleLoader__` 是否加载了 `dsh-subagent-preset-select`，并确认 `preset-label/client.js` 里注册的槽位是 `conversation.session.header.actions.subagent.footer`。

## 4. 清理

1. 删除 `<profile>/lead-presets.json`，关/开 bundle 一次，可指派池回到默认三项。
2. 若要回到 registry 安装：`remove_bundle` 本 bundle，再 `install_bundle` npm 包名（或等 1.5.0 发布后装最新版）。
