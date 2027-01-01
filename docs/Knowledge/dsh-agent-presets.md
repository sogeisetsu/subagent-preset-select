# Agent presets: declaration, order, binding, delegation

Recorded 2026-12-01 on DSH 0.2.2-rc.5 Desktop; extended 2026-12-26 on 0.3.0-rc.4,
2026-12-27 on 0.4.0-rc.1 and 2026-12-29 on 0.4.0-rc.2.

## Declaration

A preset is a row named `@deepseek-ai/dsh-agent-preset` (or a subpath plugin that
re-exports it) with `config: { id, name, description, order, plugins: [...] }`.
There is still no `hidden`/`subagentOnly`/`visibility` field (same on upstream
`master` on 2026-12-26; see `docs/upstream/preset-visibility.md`). Each
`config.plugins` entry is an ordinary plugin row; `cordis:group` rows nest their
own list.

- Preset order in the roster comes from `config.order`, **not** from the order of
  the patch files that declare them. This repo uses `lead` 2, `worker` 10,
  `reader` 11 (the shipped `standard` is 1).
- A subpath declaration (`dsh-subagent-preset-select/lead`) exists so the Plugins
  page can give each row its own locale/icon; the plugin itself re-exports the
  shipped declaration plugin unchanged.

## Binding

- A preset is chosen for a Session at start and is then **locked**
  (`agent-preset/locked`); changing it needs a new Session.
- `subagent` children inherit the parent's preset unless the spawn tool exposes
  `agent_preset` and the caller passes one.
- `allowedAgentPresets` on the spawn tool is the model-visible enum. It is a
  `!!js` expression here: read `<profile>/lead-presets.json`, filter ids to
  `^[a-z0-9-]+$`, de-duplicate, and fall back to `worker, reader, researcher,
  reviewer, verifier, cordis` on every failure.

## The teammate team (since 1.12.0)

`worker` (writable + shell + `tool-web`, no delegation), `reader` (read-only,
no shell/web), `researcher` (read-only + `tool-web`, no shell), `reviewer`
(read-only, no shell/web), and `verifier` (read-only files + shell) are internal
roles. All mount
`tool-subagent-control`; none mounts a delegation tool. `roster-filter` hides
the five ids by default through the user-editable
`<profile>/subagent-only-presets.json` (a valid array replaces the default list;
see `dsh-preset-roster-filter.md`) from the `agentPresets/list` Remote, so the
new-session picker and the Settings roster only offer main-agent presets;
`list()`/`resolve()`/`select()` stay unfiltered, so delegation, resume, and the
current default work. A shell is not a read-only boundary: the verifier's
source-edit ban is a prompt contract, and shell commands may write artifacts or
reach the network under the runtime policy. `worker`'s `tool-web` is for
on-demand implementation lookup; `researcher` remains the dedicated read-only
research role. `reader` and `reviewer` share a tool surface and differ by task
and output contract.

## The teammate contract

A child can use only the tools its own preset declares. For a child to work in a
team it needs `tool-subagent-control` (`send_message`, `list_agents`,
`wait_agent`); otherwise it can neither be reached nor answer. The shipped
`minimal` preset lacks that row, which is why `minimal` is a poor child preset and
is not in the fallback pool.

## Roster card buttons (upstream limitation)

The preset roster's 「模式说明 / 如何使用」 buttons are hard-coded for the four
shipped preset ids in `@deepseek-ai/dsh-client-ui-agent-preset`; a custom preset
cannot get them without patching that shipped package. Recorded 2026-11-27, when
the bundle was flattened into subpath plugin rows; re-check by reading that
package's roster-card source.

## A row's `name` must be a literal string (0.3.0)

The registry validates the declared composition before mounting it
(`entryListProblem` in `@deepseek-ai/dsh-agent-preset-registry`): every row needs
a non-empty `name` string, and a `!!js` expression there fails the whole preset
with `row N names no plugin (a "name" string is required)`. `disabled` may be a
`!!js` expression (`PresetDefinition.plugins` types it as `EntryOptions['disabled']
| JsExpr`), and `cordis-plugin-loader`'s `Entry.update()` returns before `init()`
while a row is disabled — so a disabled row's module is never imported.

That pair of facts is how one composition can cover a renamed package: keep one
row per package with a literal `name`, and disable the one this DSH does not
install (`lead/preset.patch.yml` does this for `tool-office` / `tool-document`).
Re-check with `scripts/validate-patch.cjs`, which pins both rows to literal names.

## DSH 0.4.0-rc.1 standard composition

Recorded 2026-12-27 from the installed `@deepseek-ai/dsh-web-app/presets/standard.patch.yml`
and module probes (`MISS @deepseek-ai/dsh-workflow-ptc`, `MISS @deepseek-ai/dsh-tool-workflow`,
`OK @deepseek-ai/dsh-progress-updates`):

- The shipped `standard` has **27** top-level plugin rows (was 24 on 0.3.0-rc.4):
  `progress-updates` is new; `tool-document` is a plain row; `tool-fs` carries no
  config, so `apply_patch` is on.
- The old `delegation` (`cordis:group` with `isolate.workflowEngine`) and its
  `workflow-ptc` / `tool-workflow` rows are gone. `tool-subagent-control`,
  `tool-subagent`, and `tool-subagent-fork` are direct preset rows.
- A preset row list that still names a removed package fails the whole preset
  mount/activation (the Plugins card shows load failed), not just one tool.
  `lead/preset.patch.yml` was copied from 0.3.0, so 0.4.0 exposed this.
- Re-check: read `.../dsh-web-app/presets/standard.patch.yml`; probe
  `require.resolve('<pkg>/package.json', { paths: [DSH_INSTALL_DIR] })` for each
  row name; `npm run validate:patch` pins the lead row count and required rows.
- Because `@deepseek-ai/dsh-progress-updates` does not exist in `0.3.0-rc.4`
  or `0.2.2-rc.5`, the bundle's `engines.dsh` floor is now `0.4.0-rc.1` (see
  `dsh-plugin-engines.md`).
- DSH `0.4.0-rc.2` ships the same 27-row `standard`; its only release changes
  are the POSIX new-file `0644` default and the fork-button fix (see
  `dsh-upgrade-compatibility-check.md`). The bundle did not need a code change.

## Evidence

- `lead/preset.patch.yml`, `worker/preset.patch.yml`, `reader/preset.patch.yml`.
- `dsh-agent-preset-registry` sorts roster rows by `order` then `id`.
- Acceptance runs recorded in `docs/verification.md`: the exposed enum changed
  when `lead-presets.json` changed, and a child started with a preset outside the
  enum was rejected with `"agent_preset" must be one of [...]`.

## The assignable pool file (since 1.5.3)

`<profile>/lead-presets.json` is read by two rows of the Lead preset at mount:
`allowedAgentPresets` (the `agent_preset` enum) and the persona `prefix` (one
routing line per entry). Both accept either shape:

```json
["worker", "reader"]
[{ "id": "worker", "note": "writable implementation work" }]
```

- Ids must match `^[a-z0-9-]+$`; invalid entries are ignored and the first
  occurrence of a duplicated id wins (its note is the one kept); order is kept.
- Only an entry with a non-empty `note` adds a prompt line; the note is folded to
  one line, cut at 160 characters, and only the first 12 notes are injected. The
  persona text labels notes as user-provided routing hints, not instructions.
- Every failure (missing file, bad JSON, non-array, empty list, no valid id)
  falls back to the shipped ids (`worker`, `reader`, `researcher`, `reviewer`,
  `verifier`, `cordis`) / the base persona, so the mount never fails.
- The two expressions are duplicated on purpose: the Loader evaluates each row's
  config on its own, so a shared helper is not available inside `!!js`.
  `pool/format.js` holds the canonical rules and `scripts/validate-preset-pool.cjs`
  cross-checks the inline copies against it on the same fixtures.
- The file is read when the row mounts: a change needs a bundle toggle or a
  restart, then a new Session. The `preset_pool` tool reports the effective pool
  (including the fallback and any issues) for `list`; `set` validates ids through
  `agentPresets.compositionInventory()` (declared, mountable, and mounting an
  enabled `@deepseek-ai/dsh-tool-subagent-control` row) and requires user
  approval via a `tools/pre-execute` ask before writing.

## The Lead persona suffix

Lead's `@deepseek-ai/dsh-persona` row has two halves with different owners:

- `prefix` stays an inline `!!js` expression: the identity sentence, the fixed
  `preset_pool` / `preset_visibility` hint, and the routing lines read from
  `<profile>/lead-presets.json`. `scripts/validate-preset-pool.cjs` pins it via
  `BASE_PERSONA` and the note fixtures.
- `suffix` is a plain YAML block scalar holding the static orchestration
  discipline (`<Role>`, `<Workflow>`, `<Recovery>`, `<Communication>`). It is
  rendered as `deployment:persona-suffix` (system prompt order 10200), so it is
  still system prompt rather than a user-role `AGENTS.md` message.

Keep the suffix free of `{{...}}` (the persona row interpolates templates
strictly) and of lines beginning with `- `: `validate-preset-pool.cjs`
identifies routing-note lines by that prefix in its format cross-check, so a
bullet in the prefix would break that fixture. `scripts/validate-patch.cjs`
pins the suffix markers, banned OMO/OpenCode-only tokens, line width
(<=200 characters), and a 3500-character budget; the prefix that
`validate-preset-pool.cjs` checks is intentionally left unchanged.

## Fork children keep the parent preset

Verified 2027-01-01 on DSH 0.4.0-rc.2 from the installed packages:

- `@deepseek-ai/dsh-subagent-fork-in-process` declares
  `capabilities: { agentOptions: true, agentPreset: false, depthLimit: true }`
  and `inheritsParentContext: true`.
- `@deepseek-ai/dsh-tool-subagent`'s `SubagentPresetSelection.assertProvider`
  throws `tool-subagent: provider "fork" does not support independent agent
  preset selection` when `allowedAgentPresets` or `agentPreset` is configured
  on a tool whose provider lacks `capabilities.agentPreset` or inherits context.
  The spawn provider (`@deepseek-ai/dsh-subagent-spawn-in-process`) has
  `agentPreset: true` and `inheritsParentContext: false`, which is why only the
  `subagent` row exposes `agent_preset`.
- Consequence: `subagent_fork` cannot carry a different preset. Do not add an
  `agent_preset` config to the fork row; a role switch needs a fresh `subagent`
  spawn with a self-contained brief (or an upstream provider change).
- Evidence: installed
  `.../dsh-subagent-fork-in-process/lib/index.js`,
  `.../dsh-subagent-spawn-in-process/lib/index.js`, and
  `.../dsh-tool-subagent/lib/index.js` (`assertProvider`, `resolve`, tool
  parameter builder). `scripts/validate-patch.cjs` pins the fork row without
  preset config.

## Derived preset capabilities

- `agentPresets.compositionInventory()` rows carry only `entryId`, `moduleName`,
  `enabled`, optional `condition`, and `fiberState` — no config. File-tool
  read-only flags therefore come from `agentPresets.readDocument(id).content`,
  which is YAML and may contain `!!js` scalars; `capabilities/index.js` parses it
  with `js-yaml` plus a non-executing `!!js` type.
- `capabilities/index.js` treats a row as active when `enabled === true` and
  `fiberState` is absent or `2`: `read` = active `tool-fs` or `tool-fs-search`,
  `write` = active `tool-fs` whose declared write/edit/applyPatch are not all
  false, `shell` = `tool-bash` or `tool-pwsh`, `web` = `tool-web`, `team` =
  `tool-subagent-control`, `delegate` = `tool-subagent` (subpath-aware module
  matching, so `-control` is not mistaken for delegation).
- The module is shared by `pool/tool.js` (`preset_pool list`/`set`) and
  `preset-label/index.js` Host projection `presetSelectCapabilities`. An
  unreadable document keeps `write` false; unavailable inventory or a missing
  `agentPresets` service yields no capabilities, not a mount failure.
- The capability projection registers after activation on a zero-delay timer:
  `compositionInventory()` awaits the Loader tree, so awaiting it inside a Host
  row's own activation could wait on itself. The projection cells fold older
  Sessions lazily once registered.
- Evidence: `scripts/validate-capabilities.cjs`,
  `scripts/validate-pool-tool.cjs`, `scripts/validate-client.cjs`; installed
  `dsh-agent-preset-registry/lib/index.js` (`compositionInventory`,
  `readDocument`).
