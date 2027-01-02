# Verification

The acceptance run for this bundle was done on **DSH 0.2.2-rc.5 Desktop**, profile
`desktop`, and produced the evidence summarized here. The raw artifacts stay out
of the repository (see `.gitignore`): `scripts/scan-sessions.cjs` writes them to
`verification/raw/`, and the curated runbook plus the session's own report live in
[`docs/acceptance/`](acceptance/).

## Verified runtimes

[`docs/verified-dsh.json`](verified-dsh.json) is the single record of the runtimes
last verified for this bundle: currently `0.4.0-rc.1` and `0.4.0-rc.2` (latest
audit sections below). `npm run validate` fails when the READMEs, `AGENTS.md`,
`CONTRIBUTING.md`, or this report disagree with it.

## Result

| Criterion | Result | Evidence |
|---|---|---|
| A new session whose root preset is `lead` exposes `agent_preset` on `subagent`, with `worker`, `reader`, and `cordis` in the enum | pass | `subagent.parameters.properties.agent_preset` in the session's first request header (Host-side scan) and in the session's own tool definition |
| `agent_preset: worker` makes the child actually run the `worker` preset; the parent stays on `lead`; omitting the parameter inherits the parent | pass | child sessions recorded `agentPreset: worker` / `reader` / `cordis`, the no-parameter child recorded `lead`; the worker child mounts `write`/`edit` but no delegation tool, the reader child mounts no write tool |
| Teammates started as `worker`, `reader`, or `cordis` keep `send_message`, `list_agents`, and `wait_agent` | pass | each child's first request carries all three control tools; `list_agents` lists `lead` plus every probe |
| The root session with Agent Teams enabled has `team_task_create/list/get/update`, and the preset work does not disturb Team | pass | the session ran `create → list → get → claim → complete` successfully; the Team rows are Host-plane rows this bundle never patches |
| The shipped `standard` preset is not overwritten; rollback is one default-preset switch | pass | the patch only inserts declarations and `grep preset-standard` finds nothing; `preset-standard` stays active next to the three new rows (233 → 236 loader entries); new sessions still default to `standard` |

## Deviations found during the run

- The `lead` preset does not mount `tool-cordis`, so the lead agent cannot call
  `cordis_inspect_*`; only the `cordis` preset has those tools. The tool-schema
  evidence above therefore comes from the Host-recorded request header and the
  inherited child, not from an in-session inspector call.
- Team's state machine requires `claim` before `complete`; a direct
  `complete` on a pending task is refused.
- The reader teammate cannot write files by design, so its evidence is its final
  answer rather than a file it wrote.
- The `lead` preset's `skill-filesystem` expression follows the shipped
  resolution (`createRequire(baseUrl)`). An earlier attempt that resolved through
  `process.env.DSH_INSTALL_DIR` broke preset activation — the Loader's `!!js`
  context does not expose that variable — so the shipped resolution is kept, with
  a non-throwing fallback that degrades to a missing (and therefore skipped)
  skill root instead of failing the preset. A later revision of the row resolves
  the same directory through the Host `pluginPackages` service by package name,
  with that resolution kept as a fallback, so the row no longer depends on which
  patch file declares it; this run predates that change.

> The 1.4.0 and 1.5.0 sections below are records of those runs. Fixture counts and
> the catalog popup format have changed since; current behavior is in
> "1.6.0–1.8.0 verification" below.

## 1.4.0 package verification (npm install)

Date: 2026-11-29. This run replaced the earlier `link:` install with the
published registry package and checked the 1.4.0 display change.

- The Desktop profile now depends on `dsh-subagent-preset-select@1.4.0` from the
  npm registry (not `link:`), and the bundle row is enabled. The installed
  package holds 22 files: the 19 of 1.3.0 plus `lead/icon.svg`,
  `worker/icon.svg`, and `reader/icon.svg`.
- Registry metadata for 1.4.0 reported `latest` = `1.4.0`, `fileCount` 22, and
  `_npmUser` = GitHub Actions with provenance attestations.
- The three component rows on the Plugins page render distinct icons — branch
  (lead), pencil (worker), open book (reader). This is a visual check by the
  user; no screenshot is stored in the repository.
- Switching from the `link:` install to the registry install left a Junction in
  the profile's `node_modules`; pnpm failed with `EPERM … rename` until that
  Junction was removed. `AGENTS.md` records the fix as a Windows gotcha.
- Preset behavior did not change in 1.4.0, so the earlier acceptance runs still
  apply; this section covers packaging and display only.

## 1.5.0 verification (profile preset pool + catalog footer)

Date: 2026-11-29, DSH 0.2.2-rc.5 Desktop, profile `desktop`. The checkout was
installed into the profile (`remove_bundle` the registry 1.4.0, `install_bundle`
this repository root, then `set_bundle` off/on) so the worked-on patch, manifest,
and client unit were live.

### Replacement semantics (pass)

`<profile>/lead-presets.json` held `["worker", "standard"]`. A new Lead session
(`session-ced868c1-4063-4759-9112-d9d5129bb7f3`) recorded on its first request:

```json
"agent_preset": { "type": "string", "enum": ["worker", "standard"] }
```

- `subagent` with `agent_preset=worker` started `probe-worker`; the child session
  `a09df173-…` recorded `agentPreset=worker`.
- `subagent` with `agent_preset=reader` was refused with
  `Error: invalid arguments: "agent_preset" must be one of ["worker","standard"]`
  — expected, because the file replaced the pool and `reader` was not in it.
- Evidence is in `verification/raw/host-session-scan.json` (`subagentTool.agentPresetEnum`
  and the two `subagent` calls with their results).

### Broken-JSON fallback (pass)

`<profile>/lead-presets.json` was then replaced with invalid JSON
(`{"broken": `) and the bundle toggled off/on. `plugin_manager list_plugins`
shows the mount succeeded with that file present:

```
include:preset-lead   moduleName dsh-subagent-preset-select/lead   enabled true   fiberPhase active
include:preset-label  moduleName dsh-subagent-preset-select        enabled true   fiberPhase active
```

A new Lead session created afterwards (`session-49f7a744-8785-4d88-b938-90b412692d45`)
recorded the fallback pool on its first request:

```json
"agent_preset": { "type": "string", "enum": ["worker", "reader", "cordis"] }
```

Both probes started — `probe-w2` with `agent_preset=worker` and `probe-r2` with
`agent_preset=reader` — and their child sessions recorded `agentPreset=worker`
(`73076888-…`) and `agentPreset=reader` (`e55871f0-…`). The pool-fixture suite covers the same expression offline
(15 pool + 7 persona cases today; 13 at the time of this run).

### Catalog footer (pass)

`include:preset-label` (moduleName `dsh-subagent-preset-select`) is active, so the
package-root row that carries the browser artifact mounted. After a full app
restart (the page had to reload the module graph; Desktop's Ctrl+R does not), the
user hovered the subagent catalog in the parent session: the popup lists both
direct children with their presets below the rows —

```
Probe worker preset   worker
Probe reader preset   reader
```

This is a visual check by the user; the screenshot is not stored in the
repository. `npm run validate:client` covers the artifact offline: it loads
`preset-label/client.js` through a stub `window.__ModuleLoader__`, runs
`apply()` against a stub client context, and renders the footer with fake
Session projections. Result:

```
OK ./preset-label/client.js (browser artifact)
 - artifact dsh-subagent-preset-select: 1 slot entry on conversation.session.header.actions.subagent.footer
 - artifact dsh-subagent-preset-select: subagent-preset-label renders child labels with preset ids
```

### Final state (after the run)

- The test file `<profile>/lead-presets.json` was deleted and the bundle toggled
  off/on, so the assignable pool is back to `worker, reader, cordis` with no files
  left behind.
- The profile still points at this checkout (`link:`) rather than the registry
  install, so the running Desktop uses the 1.5.0 sources. Reinstalling the
  published package is a deliberate follow-up decision, not part of this run.

### Limits

- The UI checks were driven by the user in the running Desktop app; no browser
  automation was available in this session, so no screenshot is committed.
- The catalog's per-row text was not attempted: those rows belong to the shipped
  `@deepseek-ai/dsh-client-ui-subagent` and have no per-row slot. The request for
  one is drafted in [`docs/upstream/subagent-catalog-row-preset.md`](upstream/subagent-catalog-row-preset.md).

## 1.6.0–1.8.0 verification (engines, pool seeding, `preset_pool`)

These releases were checked with the offline suite plus targeted runs against the
installed bundle; they did not reuse the 1.5.0 session-log run above.

### 1.6.0 — DSH range widening (pass)

- `engines.dsh` / the peer range became `>=0.2.2-rc.5` (no upper bound). Config-only
  change: `npm run validate` passed, no runtime behavior changed, so no new UI
  acceptance was run. The trade-off (an incompatible DSH is no longer rejected at
  install) is documented in `docs/Knowledge/dsh-plugin-engines.md`.

### 1.7.0 — pool seeding (pass)

- First real mount created `<profile>/lead-presets.json` (275 B, three presets with
  `note`) and `.dsh-subagent-preset-select.pool-state.json`
  (`{ seededHash, version: "1.7.0" }`).
- A hand-edited file (95 B, custom ids) survived a bundle remount **byte-for-byte**,
  with no `.bak` written; restoring the seed bytes made the hash match the sidecar
  again (`pool hash matches sidecar: true`).
- `scripts/validate-pool-seed.cjs` pins the nine seeding/upgrade branches offline.

### 1.8.0 — `preset_pool` tool (pass, with one user-side spot check pending)

- `npm run validate` passed, including the six `validate-pool-tool.cjs` groups
  (registration shape, three `list` sources, add/remove/normalization, five rejected
  payloads that leave the file untouched).
- Real DSH: a temporary profile-level probe mounted the same `pool/tool.js`
  globally. The host `listTools` inspection showed `preset_pool`; a subagent invoked
  `list` and received `Current pool (seeded, 3)` with the three notes; a second
  invocation used `set` and the on-disk pool changed to `worker` / `reader` /
  `probe-reviewer` (the omitted `cordis` was removed). The file was restored to the
  seed afterwards (hash matched the sidecar), and the probe bundle, its Junction,
  and its temporary directory were removed.
- Still pending: the same call from a real **Lead** session after a restart. The
  probe proves registration, schema acceptance, execution, and file IO; the Lead
  preset composition itself is covered by `validate-patch.cjs` (row present, 24
  rows) and resolves from the installed package.

### 1.8.1 — changelog repair and message newline

- `CHANGELOG.md` had a released heading pushed into the "how to write this log"
  instructions (scripted replace matched the literal `## [未发布]` inside that
  prose). Rebuilt the header + 1.8.0 section, added `scripts/validate-changelog.cjs`
  (headings shape/order, compare links) to `npm run validate`.
- `preset_pool` `set` now separates its summary from the "Reload the bundle…" hint
  with a blank line; `validate-pool-tool.cjs` asserts it.

## 1.9.0 verification (DSH 0.3.0-rc.1 compatibility)

Run on 2026-12-13 against DSH Desktop `0.3.0-rc.1` (build `644b8bfa`), after the
user upgraded from the 0.2.x line. Two regressions showed up at once; both were
fixed and verified separately. The bundle was installed from this checkout as a
`link:` (the Plugin Manager reported `dsh-subagent-preset-select 1.8.1 <-
E:\DSH some plugin\subagent-preset-select`).

### Lead preset failed to mount (pass, fixed)

- Symptom: the Plugins preset list showed the Lead card with a red「加载失败」badge.
- Cause: DSH 0.2.3-alpha.2 renamed the Office package
  (`@deepseek-ai/dsh-tool-office` → `@deepseek-ai/dsh-tool-document`,
  `docs/upgrade-guide/v0.2.3-alpha.2/office-tools-renamed-document`, which states
  that saved or custom Agent presets "will not resolve"). `lead/preset.patch.yml`
  still named the old package, so the whole preset disappeared from the registry.
- A preset row needs a literal `name` string (`entryListProblem`: "names no
  plugin"), so an expression on `name` is rejected — the first attempt at a
  one-row fix produced `row 22 names no plugin (a "name" string is required)`.
  The shipped fix keeps one literal row per package and disables the one this
  DSH does not install; `cordis-plugin-loader`'s `Entry.update()` returns before
  `init()` while a row is disabled, so an absent module is never imported.
- Evidence (`verification/raw/resolve-lead-rows.cjs`, run with the installation's
  own runtime): every one of the 31 module names in the preset resolves, then

  ```
  OK   @deepseek-ai/dsh-tool-document (office/document candidates)
  FAIL @deepseek-ai/dsh-tool-office (office/document candidates) -> MODULE_NOT_FOUND
  PROBE no inventory -> @deepseek-ai/dsh-tool-document
  PROBE legacy present -> @deepseek-ai/dsh-tool-office
  ```

  and `plugin_manager` `list_plugins` reported `preset-lead` (module
  `dsh-subagent-preset-select/lead`) as `fiberPhase: "active"`, as it did for
  `preset-worker`, `preset-reader`, `preset-label`, and `preset-pool`.
- The user then started a Lead session and delegated with different presets; the
  card no longer showed the badge.

### Preset display moved out of the deleted footer slot (pass)

- Symptom: the parent's subagent area showed the children but no preset grouping.
- Cause: `conversation.session.header.actions.subagent.footer` was removed in
  DSH 0.2.2-rc.3 when the subagent entry moved into the Session panel
  (`docs/upgrade-guide/v0.2.2-rc.3/session-panel-entries`). A registration on the
  removed slot throws nothing and renders nothing.
- Fix: `preset-label` registers an activity on `sessionPanelActivities`
  (`id: subagent-presets`, `order: 210`, `showOnIsland: false`), one row per
  preset, with the group's child labels in the row's detail card.
- Evidence: `npm run validate` (all six checks, `lead: 25 rows`,
  `9 !!js expression(s)` in `lead/preset.patch.yml`, and the client contract
  assertions) passed; after a full app restart the Session panel showed
  「子智能体预设」 with `reader ×1` and `worker ×1` under「子智能体 2」, which the
  user confirmed on screen (screenshots are not stored in this repository).

### 1.9.0 — offline suite

- `npm run validate`: `validate-patch.cjs` (patch parse, nine `!!js` expressions
  compiled, 25 lead rows, the office/document pair pinned to literal names plus
  the inventory probe), `validate-preset-pool.cjs` (15 pool + 7 persona fixtures),
  `validate-client.cjs` (activity contract and grouping), `validate-pool-seed.cjs`
  (9 cases), `validate-pool-tool.cjs` (registration, list/set, 5 rejections), and
  `validate-changelog.cjs` all OK.

## 1.12.0 — role team and internal-role roster filter (offline, 2026-12-26)

This slice was verified offline against the installed DSH 0.3.0-rc.4 sources;
the real Desktop acceptance run (new-session picker, Settings roster, a live
Lead session delegating the new roles) has not been recorded yet —
[`docs/acceptance/roster-filter-check.md`](acceptance/roster-filter-check.md) is
its runbook.

- `npm run validate` passes all seven groups:
  - `validate-patch.cjs` parses nine patch files (14 `!!js` expressions) and
    checks the preset rows: `lead` 25 rows; `worker` 11, `reader` 9,
    `researcher` 10, `reviewer` 9, `verifier` 11 rows, with tool-set assertions
    (read-only `tool-fs`, shell only on `worker`/`verifier`, `tool-web` only on
    `researcher`) and the `roster-filter` hidden list pinned to the five internal
    role ids;
  - `validate-preset-pool.cjs` (15 pool + 8 persona fixtures + format cross-check)
    with the fallback `worker, reader, researcher, reviewer, verifier, cordis`;
  - `validate-client.cjs`, `validate-pool-seed.cjs` (13 cases, including the
    user-edited-pool merge: changed/removed/custom entries preserved, new shipped
    ids appended, legacy sidecar migration, malformed user content kept),
    `validate-pool-tool.cjs` (list fallback six ids, seeded six entries, 8
    rejections), and `validate-changelog.cjs`;
  - `validate-roster-filter.cjs` passes its 10 cases: hides the five roles from
    `agentPresets/list` while `list()` / `resolve()` / `select()` stay
    unfiltered, keeps a hidden default visible, normalizes config, unwinds
    stacked mounts, fails open on malformed/empty rosters, and propagates the
    original error.
- Runtime mechanism checked in the installed 0.3.0-rc.4 sources:
  `dsh-api-gateway/lib/index.js` resolves the Remote implementation per call
  (`Reflect.get(callReceiver, implementation)`), `dsh-agent-preset-registry`'s
  `agentPresets/list` maps to `remoteExportList`, and Cordis's traceable proxy
  exposes the real instance through `Symbol.for('cordis.original')`.
- Packaging: `npm pack --dry-run --json` (with a workspace cache because the
  global npm cache sits outside the sandbox) lists 53 runtime files, including
  the three new preset units and `roster-filter/`, and no `docs/`,
  `scripts/`, or `AGENTS.md`.
- Desktop install exercise (2026-12-26, DSH 0.3.0-rc.4): the registry 1.11.0
  install was removed and the local checkout installed through Plugin Manager
  (`remove_bundle` → `install_bundle` on this repository root), both
  `application: "applied"`; the profile now uses the link and the new
  `preset-researcher` / `preset-reviewer` / `preset-verifier` /
  `preset-roster-filter` rows are active. After the user pool was reset to the
  six `SEED` entries, a final DSH restart is required before judging the new
  Lead enum and the hidden-role picker.

## Limits

- The run was driven through the running Desktop app by a person; the Agent side
  used the Host session logs as ground truth, not browser automation.
- Visual details of the Plugins and Settings pages were checked by opening the
  pages, not captured as screenshots in this repository.
- `docs/acceptance/lead-report.json` is the run's own summary; it uses Chinese
  values because the session ran in a Chinese UI.

## Re-running

1. Install the bundle from the npm registry (`dsh-subagent-preset-select@latest`)
   or from this repository root with the Plugin Manager, then pick
   **Lead** as the new-session default (or select it for one blank session).
2. Enable Agent Teams in that session and paste the instruction from
   [`docs/acceptance/lead-check.md`](acceptance/lead-check.md).
3. After the session replies `DONE`, regenerate the Host-side scan with
   `node scripts/scan-sessions.cjs <encoded-workspace-dir>` and compare it with
   `docs/verification.zh.md` (the detailed Chinese report from the original run).

## Unreleased — user-controlled subagent-only list (offline, 2026-12-26)

- `roster-filter` now reads `<profile>/subagent-only-presets.json` at mount: a
  valid array replaces the five-id fallback completely (`[]` shows all), a
  missing file is seeded with the fallback, malformed/non-array content falls
  back without modification, and the current `isDefault` stays visible.
- `node scripts/validate-roster-filter.cjs` passes 19 cases (the old 10 plus:
  custom user-list replacement, empty array, missing-file seeding, three
  malformed forms, normalized entries, `file:` URL `profileDir`, and seed-write
  failure); `node scripts/validate-patch.cjs` passes with the added
  `profileDir: !!js baseUrl` assertion.
- Real Desktop acceptance of editing the list and reloading remains unexecuted;
  steps are in `docs/acceptance/roster-filter-check.md`.

## Unreleased — `preset_visibility` agent tool (offline, 2026-12-26)

- `pool/tool.js` now registers `preset_visibility` (`list` / `set`) alongside
  `preset_pool`; `set` writes `<profile>/subagent-only-presets.json` atomically,
  asks for user approval through `tools/pre-execute`, rejects invalid ids, drops
  duplicates with an issue, accepts `[]`, and accepts valid-but-undeclared ids
  with a warning.
- `node scripts/validate-pool-tool.cjs` passes its original 10 checks plus 7
  visibility checks (registration/schema/approval, missing-file fallback,
  current-list diagnostics, empty array, invalid-file fallback, set readback,
  6/6 rejected payloads); its cross-check confirms `VISIBILITY_FILE` matches
  `roster-filter/index.js` and `DEFAULT_SUBAGENT_ONLY` equals the five pinned
  defaults.
- `node scripts/validate-preset-pool.cjs` passes with the persona baseline
  extended by the fixed `preset_pool` / `preset_visibility` hint; `npm run
  validate` passes all seven groups.
- Real Desktop acceptance (agent calls the tool, approval dialog, reload, picker
  change) remains unexecuted; steps are in
  `docs/acceptance/roster-filter-check.md` §6.

## Unreleased — DSH 0.4.0-rc.1 compatibility and child status display (2026-12-27)

- Environment: DSH `0.4.0-rc.1` Desktop; the running Host reported `0.4.0-rc.1`
  through `cordis_inspect` host `Runtime.getVersion`.
- Root causes (verified): DSH 0.4.0-rc.1 removed `@deepseek-ai/dsh-workflow-ptc`
  and `@deepseek-ai/dsh-tool-workflow`; its shipped `standard` now has 27
  top-level rows (`progress-updates` added, `tool-subagent-control` /
  `tool-subagent` / `tool-subagent-fork` promoted to top level, the old
  `delegation` group removed). `lead/preset.patch.yml` still named the two
  removed modules, so the whole preset failed to mount. The 「未运行」 row in
  「子智能体预设」 came from `preset-label/client.js` hard-coding
  `status: 'inactive'` on every preset group (the panel renders `inactive` as
  「未运行」), not from status data failing to arrive.
- Fix: `lead/preset.patch.yml` now matches the 0.4.0 `standard` (28 rows: 27
  minus the deliberately excluded `tool-cordis`, plus the legacy Office
  compatibility row and `tool-preset-pool`; `tool-fs` no longer overrides
  `applyPatch`); `preset-label/index.js` registers the `presetSelectTurnOutcome`
  summary projection on `sessionProjections` (`completed` / `aborted` /
  `blocked` / `error` / `other`, ignoring fork-inherited events; `zod` added to
  `dependencies`); `preset-label/client.js` aggregates each group from live
  `uiSession:sessionStatus`, that projection and `subagentTiming` (running /
  failed / interrupted / done / no run recorded yet), states the counts in the
  row text, and lists every child with its own state and label in the hover
  card, in English and Chinese.
- Offline checks: `npm run validate` passes. `validate-patch.cjs`: lead has 28
  rows including `progress-updates`, the three top-level subagent rows, no
  delegation/workflow rows, and the Office probe keeps its five fail-closed
  cases. `validate-client.cjs`: Host projection mapping and fork boundary;
  running, failed, interrupted, done, inactive and a five-state mix; en/zh copy;
  label fallback, nesting, cycles, external entries, subscriptions and the hover
  slot. The other five groups pass.
- Profile composition check: loading the on-disk Desktop profile with the
  installed `@deepseek-ai/dsh-app-boot` (`loadProfileDirectory` +
  `composeEntries`) shows `preset-lead` with 28 rows, `progress-updates` present,
  no workflow/delegation rows, and the three subagent rows at top level. The
  profile dependency now resolves to
  `link:E:/DSH some plugin/subagent-preset-select`; both halves of the linked
  `preset-label` contain the new code and `zod` resolves from the link.
- Not verified: the live post-restart Lead session's mount, `agent_preset` enum
  and tool surface, and the visual rendering of real running/completed/failed/
  interrupted combinations in Desktop (the browser artifact only reloads after a
  full app restart). The running Host already had several other plugins in
  `restart-required: package-moved` from updates made by other sessions at
  03:41–03:45, so no resolution change could be hot-applied.

## Unreleased — minimum DSH floor raised to 0.4.0-rc.1 (2026-12-27)

- Evidence (`lead/preset.patch.yml` at 1.14.1): the `lead` composition has a
  top-level `progress-updates` row naming `@deepseek-ai/dsh-progress-updates`
  without a `disabled` guard. npm registry version documents: `0.4.0-rc.1`
  returns 200 with the package metadata; `0.3.0-rc.4` and `0.2.2-rc.5` both
  return `version not found`. A preset row naming a missing package fails the
  whole preset mount, so `lead` cannot load on those older DSH releases.
- Change: `package.json` `engines.dsh` and the `@deepseek-ai/dsh-agent-preset`
  peer range are `>=0.4.0-rc.1` (no upper bound); README/AGENTS/CONTRIBUTING,
  the release template, the pool acceptance runbook, the `lead` comment and
  `docs/Knowledge/dsh-plugin-engines.md` / `dsh-agent-presets.md` state the same
  floor. Raising the floor is a breaking public-API change (`AGENTS.md`
  Versioning), so the next release must be MAJOR.
- Checks: `npm run validate` passes; `git diff --check` clean.

## 2.2.1 — DSH 0.4.0-rc.2 compatibility audit (2026-12-29)

- Environment: DSH `0.4.0-rc.2` Desktop, profile `desktop`; Cordis 4.3.0 and
  loader/include 1.3.0. The previous recorded runtime was `0.4.0-rc.1`.
- Release delta: only POSIX new text-file mode `0600` → `0644`
  (`dsh-util-file-operations`), the fork-button fix in `ui-chat`, and related
  layout/style/test/docs/version changes. No change to the shipped `standard`
  rows (still 27), gateway Remote dispatch, `agentPresetRegistry` methods,
  `sessionProjections`, `sessionPanelActivities`/slots, tool configs,
  `pluginPackages`, or Cordis/Loader. Sources: the installed
  `docs/upgrade-guide/v0.4.0-rc.2/new-text-file-permissions`, the upstream
  `dsh-v0.4.0-rc.1...dsh-v0.4.0-rc.2` compare, and a `npm pack` column-by-column
  diff of the plugin-coupled packages against their rc.1 tarballs.
- Runtime checks: `plugin_manager list_plugins` reports all 9 bundle rows
  `enabled: true, fiberPhase: active`; `preset_pool list` reports the seeded
  6-id pool with no issues; `preset_visibility list` reports the current 5-id
  list. `npm run validate` passes; `git status --short` is clean.
- Not changed: `engines.dsh` and the peer range stay `>=0.4.0-rc.1`; no plugin
  code changes were needed.
- Desktop UI (user-confirmed, 2026-12-29): after a full restart on `0.4.0-rc.2`,
  the session-panel activity section, the hover-card preset line, and the picker
  filtering showed no issues.
- Not verified: POSIX `0644` behavior (this host is Windows); and
  `0.4.1-alpha.1`, which is not the installed release.

## 2.1.0 — Lead orchestration persona (2026-12-28)

Date: 2026-12-28, DSH `0.4.0-rc.1` Desktop, profile `desktop`.

- Change: `lead/preset.patch.yml` adds a static `persona.suffix` (2855
  characters, 54 lines) with `Role`, `Workflow`, `Recovery` and `Communication`
  sections adapted from OMO Slim's orchestrator prompt, and updates the
  Settings-facing preset `description`, the Lead/bundle locale copy, the README
  intro and `package.json` description. The dynamic `prefix`,
  `lead-presets.json` routing notes and the 28-row plugin list are unchanged.
- Offline checks: `npm run validate` passes all seven groups;
  `validate-patch.cjs` pins the suffix markers, banned OMO/OpenCode-only
  tokens, template braces, 200-character line width and 3500-character budget,
  and reports `lead: persona.suffix is 2855 characters across 54 lines`;
  `validate-preset-pool.cjs` still passes unchanged because the `prefix` and
  notes are untouched; `git diff --check` is clean.
- Live persona check: after `plugin_manager remove_bundle` removed registry
  2.0.1 and `install_bundle` linked this checkout into the profile, DSH was
  restarted and a new Lead session reproduced the identity sentence, the three
  fixed management hints, all six routing notes, and the new `Role`,
  `Workflow`, `Recovery`, `Communication` sections verbatim. This is a
  model self-report, not a Host-side prompt capture, but the quoted sections
  match the patch text exactly.
- Behavior check 1 (multi-file task with independent verification): the Lead
  built a small Node numeric-statistics CLI (7 tests) itself and delegated only
  final verification to one `verifier` child. It reported exact commands and
  exit codes (`node test.cjs` exit 0, `# 7 tests passed`; CLI success/failure
  cases exit 0/1) and recovered from two real failures (`package.json` ESM type
  mismatch and Windows `spawnSync` EPERM) before re-verifying. We independently
  reran `node test.cjs` (exit 0, 7 passed), confirmed `README.md` line 1 and a
  clean `git status`; artifacts live in git-ignored `verification/raw/`.
- Behavior check 2 (small change): Lead changed only `README.md` line 1 to
  `PERSONA-BEHAVIOR-CHECK-UPDATED`, ran a one-line Node check with exit 0 and
  exact output, and did not spawn unnecessary children. We verified the on-disk
  line and a clean worktree.
- Not verified in these runs: multi-lane parallel implementation, plan mode,
  compaction continuity, and reuse of the same child across a later fix; these
  remain scenario-test gaps rather than observed failures.

## 2.1.1 — English persona copy and seed notes (2026-12-28)

- Change: the Settings-facing `lead/preset.patch.yml` `description` is now
  English-only, starts with `Lead orchestrator preset:` instead of
  `The standard mode plus`, and is quoted in YAML because it contains a colon;
  `lead/locale/{en,zh}.json` and the bundle locale copy match the new framing.
  The Lead and pool English UI copy stays localized (the `zh.json` files remain
  Chinese because they are UI translations, not persona text injected into the
  model).
- Change: the default `SEED` notes in `pool/index.js` for `worker`, `reader`,
  `researcher`, `reviewer`, `verifier`, and `cordis` are now English. A
  profile's untouched old seed is still byte-identical to its sidecar
  `seededHash` (checked for this profile), so the next bundle mount replaces it
  with the English template and keeps `lead-presets.json.bak`; hand-edited pool
  files remain untouched by the seeding rule.
- Checks: `npm run validate` passes all seven groups; `git diff --check` is
  clean; `lead/preset.patch.yml` and `pool/index.js` contain no CJK text. The
  already-running Desktop Host still needs a restart/bundle mount to pick up the
  new seeded notes and the updated preset definition.

## 2.2.0 — Worker web lookup and restored `apply_patch` (2026-12-29)

- Change: `worker` now mounts `tool-web` (`fetch: true`,
  `searchTimeoutMs: 60000`), and its persona directs it to search or fetch
  external documentation only when needed to settle implementation questions,
  treat web content as data, and cite sources. `researcher` remains the
  read-only, shell-free research role.
- Fix: removed the redundant `tool-fs.applyPatch: false` from `worker`; its
  write mode is now consistent with its writable, shell-enabled role.
- Docs: the capability tables and role notes in `README.md` / `README-zh.md`,
  `AGENTS.md`, the Chinese mirror, `docs/Knowledge/dsh-agent-presets.md`, and
  both acceptance runbooks now distinguish file-tool write access from shell
  writes and web tools, and explain the reviewer diff handoff and verifier shell
  boundary.
- Checks: `npm run validate` passes all seven groups; `validate-patch.cjs`
  reports `worker: 12 rows` and asserts `web: true` plus `apply_patch` enabled
  for writable roles. `git diff --check` is clean. `npm pack --dry-run --json`
  lists 53 runtime files and no docs/scripts/repository metadata.
- Not verified: no live DSH session was reloaded or restarted for this change,
  so the new worker tool list and desktop UI have not been re-probed.

## Unreleased — structured task reports, capability badges, and fork-preset check (2027-01-01)

- Change: the five teammate presets mount `task_report` and their personas
  require it; Lead's suffix treats the report as a claim to verify. The Host
  half registers `presetSelectTaskReport` and `presetSelectCapabilities` in
  addition to `presetSelectTurnOutcome`; the panel adds capability badges to the
  `subagents` row hover card, a capability line to the **Subagent presets** group
  hover card, and the latest report's status/summary. `preset_pool list/set`
  reports derived capabilities; `capabilities/index.js` derives them from active
  `compositionInventory()` rows plus `readDocument` (tool-fs flags). `js-yaml`
  moved to runtime dependencies; `./task-report` is a new export.
- Offline checks: `npm run validate` passes all eleven groups, including the new
  `validate:capabilities` and `validate:task-report`. `validate-patch.cjs`
  reports `worker: 13 rows`, `reader: 10`, `researcher: 11`, `reviewer: 10`,
  `verifier: 12`, `lead` suffix 2954 characters / 55 lines, and enforces that the
  fork row has no preset-selection config. `validate-client.cjs` checks the three
  Host projections (state, view, schema, inherited-event cutoff, invalid report
  rejection) and the hover badges/report in both locales. `validate-pool-tool.cjs`
  checks derived capabilities in list/set output and messages.
  `validate-capabilities.cjs` additionally parses the six shipped
  `preset.patch.yml` files and asserts the expected capability maps, and
  `validate-client.cjs` drives `apply()` with a fake `agentPresets` service to
  prove the projection registers with loaded values. `git diff --check` is clean.
  `npm pack --dry-run --json --cache .tmp-npm-cache` lists 60 runtime files,
  including `task-report/index.js`, `task-report/format.js`, and
  `capabilities/index.js`.
- Live event-shape check: the current Desktop session log
  (`session-298c6c2b-ac11-4aa6-a186-a1b4c86f3c0d`, 972 events at read time) has
  `tool/call` events shaped `{type, seq, time, data: {turn, step, callId, name,
  arguments}}` with `arguments` as a JSON string, and the session header carries
  top-level `agentPreset`. That matched the new projections' event and header
  assumptions; the profile was still 2.2.2 when this check was made.
- Fork result (verified read-only in installed DSH 0.4.0-rc.2 packages):
  `@deepseek-ai/dsh-subagent-fork-in-process` declares `capabilities.agentPreset:
  false` and `inheritsParentContext: true`; `@deepseek-ai/dsh-tool-subagent`'s
  `SubagentPresetSelection.assertProvider` rejects preset configuration for such
  a provider (`provider "fork" does not support independent agent preset
  selection`). `subagent_fork` keeps the parent preset; no config change was
  made.
- Live reinstall and session verification (2027-01-01): `plugin_manager` removed
  registry `2.2.2` and installed this checkout (`install_bundle E:\DSH some
  plugin\subagent-preset-select`); the profile dependency became
  `link:E:/DSH some plugin/subagent-preset-select` (Junction), the manager
  reported `restart-required` (`package-moved`), and DSH was fully quit and
  reopened. In the new session `session-f3f71120-046f-4d75-bc4b-f274bf0904c9`
  (header initial `agentPreset` `cordis`, `agent-preset/selected` `lead`; tool
  list includes `preset_pool` and `subagent.agent_preset`):
  - worker child `3588672d-2f24-4f0b-a4fb-96f98a3192fb`
    (`agentPreset`/selection `worker`, label `运行 node 命令并提交报告`)
    recorded one valid `task_report` call (`status: completed`, `commands`:
    `node -e "console.log('worker-ok')"` with `exit_code` 0 and output
    `worker-ok`, plus `evidence` and `summary`). Its final answer included the
    rendered `Task report (worker)`. Its Session-panel hover card showed
    `预设：worker`, capability badges `读取` `写入` `命令` `联网` `团队`, and
    `回报：已完成 · ...`.
  - `preset_pool list` in that session returned `Current pool (seeded, 6)` with
    `capabilities:` for all six presets: worker `read, write, shell, web, team`;
    reader/reviewer `read, team`; researcher `read, web, team`; verifier `read,
    shell, team`; cordis `read, write, shell, web, team, delegate`.
  - fork child `0d7949b3-0efa-472c-bdfa-3172bf5d4c22` (label `仅回复 fork-ok`)
    recorded `agentPreset`/selection `lead`; the root tool schema for
    `subagent_fork` had only `description`, `name`, and `prompt` (no
    `agent_preset`), while `subagent` exposed `agent_preset`; the hover card
    showed `预设：lead` with badges including `委派`. The Lead's final answer
    confirmed no `agent_preset` on `subagent_fork` and inheritance of `lead`.
  - Evidence files: `verification/raw/acceptance-20270101/sessions.json` (headers,
    tool schemas, `task_report` arguments, final answers) and screenshots
    `01-worker-hover.png`, `02-worker-hover-done.png`,
    `03-preset-pool-list.png`, `04-fork-hover.png`. The group-hover capability
    line was not separately photographed; it uses the same
    `presetSelectCapabilities` projection and is covered by the offline client
    validator.

## Unreleased — full task reports and freshness markers in the subagent hover card (2027-01-02)

- Change: `preset-label` Host projections `presetSelectTurnOutcome` and
  `presetSelectTaskReport` now carry `turn` (both `stateVersion: 2`), and the
  report view is the full normalized report plus `at` and `turn`. A new
  `presetSelectTaskReportTool` summary projection records whether the latest
  `request/header` tool list exposes `task_report`. The subagent row hover card
  now shows the full report (unclipped summary, changes, commands with exit
  codes and output, evidence, blockers, unverified), marks a report from an
  earlier turn as stale, and shows "no report for the latest turn" only for
  sessions that expose `task_report` and have ended a turn.
- Live event-shape check (2027-01-02, worker session
  `12cd5ce3-a7df-4e2f-a329-42ec406092d0`): `tool/call` and `turn/end` both carry
  `data.turn` (values 1); `request/header` carries `data.header.tools` as
  objects with `name`, including `task_report`; the session header carries
  `parentSession` and `agentPreset` (`worker`).
- Offline checks: `npm run validate` passes all eleven groups. `validate-client`
  verifies the new projection fields and state versions, task-tool detection
  from headers, full report rendering (all sections, en and zh), stale report
  markers, missing markers (including no marker without the tool), and that
  unknown turn numbers are not treated as stale.
- API research for the follow-up idea (auto-delivering `task_report` to the
  parent): the Host `subagents` service exposes `sendMessage(sender, targetId,
  content, { signal })`, and `@deepseek-ai/dsh-tool-subagent-control` resolves
  targets with `namesOf` / `resolveName`. A `task_report` implementation could
  resolve `exec.agent`'s parent and send the rendered report, but delivery
  starts an idle parent's turn, duplicates the child's final answer, and must
  respect Agent Teams mode. Not implemented; facts and caveats are recorded in
  `docs/Knowledge/dsh-subagent-messaging.md`.
- Live acceptance (2027-01-02): installed this checkout into the Desktop
  profile (`link:`), fully quit and reopened DSH, and ran a Lead session
  (`session-7a6fd50e-2356-4cc2-b531-1c9d2a6a9fb4`, header `agentPreset` `lead`)
  asking for a `worker` subagent that runs `node -e "console.log('report-ui-ok')"`
  and reports. The worker session `3880cc88-6295-4a2d-a96f-f26593721daa`
  (`agentPreset`/selection `worker`, `parentSession` the root) exposed
  `task_report` in its first `request/header`, called `task_report` in turn 1
  with `status: completed`, `changes: []`, one command
  `node -e "console.log('report-ui-ok')"` (`exit_code: 0`, output `report-ui-ok`),
  and two evidence items, and ended turn 1. The hover card screenshot shows
  `Preset: worker`, capability badges `Read Write Shell Web Team`,
  `Report: completed`, the full `Summary:`, `Commands:` with exit code and
  output, and `Evidence:` items, with no stale marker. Stale and missing markers
  were not reproduced live (they require a follow-up turn without a report) and
  remain covered by the offline client validator.
  - Evidence files: `verification/raw/acceptance-20270102/sessions.json` and
    `worker-hover-full-report.png`.

## Unreleased — compact report status in the subagent hover card (2027-01-02)

- Change: `preset-label/client.js` no longer renders the full `task_report`
  details (changes, commands, evidence, blockers, unverified) in the
  `conversation.session.panel.activity.item.details` slot keyed `subagents`.
  The card keeps the preset line, capability badges, report status with
  stale/missing markers, and one summary line capped at 100 characters,
  collapsed whitespace, two-line CSS clamp, plus a height cap and scroll
  fallback on the slot root. Host projections are unchanged; full reports
  remain in the child's final answer and Session events.
- Offline checks: `npm run validate:client` passes; the updated validator
  asserts that no detail section or unused detail dictionary key remains, that
  long summaries are truncated with clamp and scroll fallback styles, and that
  stale/missing/unknown-turn handling still works in en and zh.
- Live acceptance (2027-01-02, user screenshot): removed the npm registry
  2.4.0 install, installed this checkout as
  `link:E:/DSH some plugin/subagent-preset-select`, and fully restarted the
  Desktop app. In a new Lead session, a `reviewer` subagent ("Review
  npm-publish skill quality", status `completed · 可继续`) showed a compact
  hover card with `预设：reviewer`, capability badges `读取` `团队`,
  `回报：已完成`, and one clamped `摘要：Read-only quality review of
  .dsh/skills/npm-publish-no-…`, plus the shipped `637K tok · 2分4秒` facts.
  No detail sections, clipping, or viewport overflow appeared, and the report
  was not marked stale in its own turn. The `Subagent presets` group row
  (`reviewer ×1 · 1个已完成`) remained intact. Evidence:
  `verification/raw/acceptance-20270102/compact-hover.png`.
- Live acceptance of freshness markers (2027-01-02, user screenshots, same
  new Lead session): three consecutive states were reproduced in the parent
  Session panel's `subagents` hover card:
  1. `stale-check-worker` ran `node -e "console.log('stale-check-ok')"` and
     called `task_report` in turn 1 → `回报：已完成` with
     `摘要：stale-check-ok 已运行`, no stale marker
     (`compact-hover-report-done.png`).
  2. The same child ended turn 2 with a plain `OK` and no `task_report` →
     `回报：已完成（较早一轮，最近一轮未回报）` with the turn-1 summary still
     shown (`compact-hover-report-stale.png`).
  3. A fresh `missing-check-worker` that never called `task_report` →
     `回报：最近一轮未回报` with no `Summary:` line, and the group row showed
     `worker ×2 · 2个已完成` (`compact-hover-report-missing.png`).
  All cards stayed within the viewport with no detail sections. Evidence lives
  under `verification/raw/acceptance-20270102/`.
