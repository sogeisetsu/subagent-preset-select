# Upstream contribution: hide delegation-only presets from the main-agent picker

Discussion comment evidence for `deepseek-ai/deepseek-harness` (Discussions only —
the repository does not accept external pull requests). Not shipped with the
bundle; this file is repository-internal.

Duplicate search (2026-12-26) found existing threads with the same root cause, so
no new Discussion was opened:

- **#11083** (Ideas, 2026-10-26) — 建议：给 Agent preset 增加「不可见」声明，让插件的内部角色不要出现在新建对话的选择器里. Proposes
  `hidden?: boolean` (or `visibility`) on `PresetDefinition` + `AgentPresetRow`; no
  comments.
- **#15234** (Ideas, 2026-12-09) — Agent presets: per-row display metadata in the
  plugin manager, and a hidden flag for delegation-only presets. Gap 2 is the
  exact ask; its one comment documents a community workaround
  (`@argszero/dsh-preset-roster-filter`) that wraps the Host's
  `remoteExportList()` and keeps `list()`/`resolve()`/`select()` intact.
- **#16262** (Ideas, 2026-12-21) — workspace/project-scoped preset groups with a
  single visible orchestrator; explicitly extends #15234 and references the same
  community workaround.

Decision: add 0.3.0-rc.4 evidence to **#15234** (Gap 2) and cross-reference
#11083 and #16262, instead of opening a fourth thread.

> Posted 2026-12-26 as a comment on #15234:
> https://github.com/deepseek-ai/deepseek-harness/discussions/15234#discussioncomment-20748058

## Current state verified 2026-12-26

- Installed Desktop DSH: `0.3.0-rc.4`; upstream `master` checked on the same day.
- `@deepseek-ai/dsh-agent-preset` `Config` / `agent-preset-registry`
  `PresetDefinition` expose only `id`, `name`, `description`, `order`, `plugins`
  (both installed 0.3.0-rc.4 and upstream `master` `packages/preset/agent-preset/src/index.ts`).
- `AgentPresetRegistry.list()` maps every declaration; `remoteExportList()`
  (`agentPresets/list`) adds only `isDefault`. `AgentPresetRow` is
  `{ id, isDefault, name?, description?, broken? }`.
- Client filtering is limited to `broken` (`presetOptions()` in
  `ui-agent-preset/src/client/settings-store.ts:119-127`) and the hard-coded
  Coding Tools check in `PresetPicker.tsx:84-87` (`requiresCodingTools()` covers
  only `ptc`/`minimal`).
- Host `resolve()`/`select()` perform no role check, so a delegation-only preset
  can also be chosen programmatically as a root session.
- `tool-subagent`'s `allowedAgentPresets` is the only preset-scoping mechanism,
  and it scopes child choices only; it cannot keep a preset out of the main
  picker.

## Comment posted on #15234

Target: https://github.com/deepseek-ai/deepseek-harness/discussions/15234
Comment: https://github.com/deepseek-ai/deepseek-harness/discussions/15234#discussioncomment-20748058

> Related: #11083 (the original ask for a hidden/visibility declaration) and
> #16262 (groups/workspace scoping built on the same gap). Adding current
> evidence from a real bundle instead of opening another thread.
>
> **Context.** `dsh-subagent-preset-select` declares two delegation-only presets
> (`worker`, `reader`) next to `lead`. They are only meaningful as `agent_preset`
> children of `subagent`; humans should never start a root session with them.
> Both still appear in the new-session picker and the Settings → Agent presets
> roster, because a preset cannot declare that it is delegation-only.
>
> **Checked on 0.3.0-rc.4 (installed Desktop) and upstream `master` (2026-12-26).**
>
> - The declaration schema has only five fields (`@deepseek-ai/dsh-agent-preset`
>   `Config` / `agent-preset-registry` `PresetDefinition`): `id`, `name`,
>   `description`, `order`, `plugins`. No `hidden`, `subagentOnly`, or
>   `visibility`.
> - `AgentPresetRegistry.list()` maps every definition and `remoteExportList()`
>   (`agentPresets/list`) adds only `isDefault`; `AgentPresetRow` is
>   `{ id, isDefault, name?, description?, broken? }`.
> - Client filtering is limited to `broken` (`presetOptions()` in
>   `ui-agent-preset/src/client/settings-store.ts`) and the hard-coded Coding
>   Tools check (`PresetPicker.tsx`: `requiresCodingTools()` covers only
>   `ptc`/`minimal`). Nothing consults the declaration except display fields.
> - Host `resolve()`/`select()` have no role check, so a delegation-only preset
>   can also be selected programmatically as a root session.
> - `tool-subagent`'s `allowedAgentPresets` is the only preset-scoping mechanism
>   today, and it scopes *child* choices only: it cannot keep a preset out of the
>   main picker.
>
> **Suggested shape (as in #11083/#15234).** Add an optional declaration flag
> (e.g. `hidden?: boolean` or `subagentOnly?: boolean`, carried on
> `PresetDefinition` and `AgentPresetRow`), keep the row in `list()`/`resolve()`
> so sibling and existing sessions still compose and label it, and only:
>
> 1. hide it from the human selection surfaces (new-session picker + Settings
>    roster; making a hidden preset the default should be rejected or warned
>    about);
> 2. reject selecting it as a root session in `resolve()`/`select()` (or at
>    session creation) with a clear error, while `tool-subagent`'s
>    `allowedAgentPresets` still resolves and mounts it.
>
> **What a bundle can do meanwhile.** Wrapping the client
> `agentPresets.list` (or the Host `remoteExportList`, as in the
> `@argszero/dsh-preset-roster-filter` comment above) hides rows visually, but
> adds a cross-package monkey-patch and still leaves Host selection open. That is
> why an additive declaration field is the cleaner fix; our bundle would set it on
> `worker` and `reader` and drop the UI workaround.
>
> **AI-assistance disclosure:** drafted with AI assistance while building
> `dsh-subagent-preset-select`, reviewed by a human before posting. Checked
> against installed 0.3.0-rc.4 sources and upstream `master`. No local paths,
> session ids, or credentials are included.

## Status

Posted 2026-12-26 as a comment on #15234
(https://github.com/deepseek-ai/deepseek-harness/discussions/15234#discussioncomment-20748058);
no new Discussion was opened because #11083, #15234, and #16262 already cover
the request. No maintainer reply yet.
