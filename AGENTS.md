# subagent-preset-select

A configuration-only bundle for **DSH 0.4.0-rc.1 or newer** (verified on 0.4.0-rc.1
and 0.4.0-rc.2 Desktop; `engines.dsh` has no upper bound): it gives DeepSeek Harness a Lead
orchestrator whose `subagent` tool takes `agent_preset`, plus five internal
teammate presets (`worker`, `reader`, `researcher`, `reviewer`, `verifier`) that
Lead can assign but the new-session picker and Settings roster hide. `cordis` is
also assignable. The repository root is the installable package; `README.md` /
`README-zh.md` are the user-facing docs and `docs/verification.md` records the
acceptance runs.

## Commands

```sh
npm install                 # installs js-yaml (validators) and zod (Host preset-label half)
npm run validate            # validate-project-skill.cjs, validate-patch.cjs, validate-preset-pool.cjs,
                            # validate-client.cjs, validate-pool-seed.cjs, validate-pool-tool.cjs, validate-roster-filter.cjs, validate-changelog.cjs: checks the tracked project skill is present, parses
                            # the patch, compiles every !!js expression, asserts
                            # the declarations, the preset-label Host projection and browser artifact, the pool
                            # expression and persona text, the seeding rules, the pool tool, the internal-role filter, and the changelog
npm run validate:preset-pool
                            # only the <profile>/lead-presets.json check (15 pool
                            # fixtures + 8 persona-note fixtures + a format.js
                            # cross-check of the inline rules)
npm run validate:client     # only the preset-label unit (browser artifact + Host projection)
npm run validate:pool-seed  # only the pool seeding/upgrade/merge rules (13 cases)
npm run validate:pool-tool  # only the preset_pool/preset_visibility tools (registration, list/set, rejections)
npm run validate:roster-filter # only the internal-role roster filter unit
npm run validate:changelog  # only CHANGELOG.md structure (headings, order, compare links)
npm run validate:project-skill # only the tracked .agents/skills/bilingual-sync/SKILL.md presence check
npm run release:assets      # builds the release tarball + zip + SHA256SUMS under verification/release/v<version>/
node scripts/scan-sessions.cjs <encoded-workspace-dir>
                            # decodes this workspace's DSH session logs into
                            # verification/raw/ (git-ignored) as acceptance evidence
npm run doctor:paths        # node scripts/find-locked-paths.cjs — reports entries that
                            # exist but cannot be opened (Windows delete-pending ghosts)
pwsh -NoProfile -File scripts/find-handle-holder.ps1 -Path <path>
                            # names the process holding <path> open; run it outside the
                            # DSH sandbox, where a confined shell cannot open other processes
```

- `npm run validate` needs no DSH environment once `npm install` ran; inside a
  DSH-launched shell it also falls back to the profile's `js-yaml` when
  `node_modules` is absent. The allowlist check reads the `!!js` expression out of
  `lead/preset.patch.yml` instead of restating it, so editing the row without
  changing its documented behavior fails the run; `validate-client.cjs` mounts the
  browser artifact against a stub module loader and stub React, so a registration
  or rendering mistake fails before it reaches a page.
- `scan-sessions.cjs` needs Node >= 22.15 (zlib zstd) and `DSH_HOME` (set by DSH
  shells); pass the encoded workspace directory explicitly.
- `npm run doctor:paths` is read-only, skips `.git` and `node_modules`, prints the
  unreadable entries and exits 1 when it finds one, so it works as a gate; pass a
  directory argument to scan somewhere other than the repository root.
- `find-handle-holder.ps1` enumerates per-process handle tables and needs an
  unrestricted token: under the DSH sandbox every foreign process reports
  `OPEN_FAILED err=5`, so it finds nothing there (`danger-full-access` is enough;
  elevation is not needed for same-user processes).
- There is no build step, no linter, formatter, or typecheck, and no test
  framework beyond these validators. CI (`.github/workflows/validate.yml`, Node
  22) runs `npm install --no-audit --no-fund` and then `npm run validate`.
- Packaging check: `npm pack --dry-run --json` must list only runtime files
  (patch, subpath plugins, locale, icon, the READMEs `meta.detail` names, and
  the README images under `assets/` the detail page resolves beside them).
- Publishing runs on GitHub Actions: `.github/workflows/publish.yml` publishes a
  release tag to npm (`gh workflow run publish.yml -f tag=v<version>` for a manual
  run). Publishing uses npm Trusted Publishing (OIDC): the job needs `id-token: write`
  and no token secret; do not re-add `NPM_TOKEN`. The Trusted Publisher is configured
  on npmjs.com (web UI + 2FA; the `npm trust` CLI is rejected for 2FA-bypass tokens),
  the workflow pins npm 11 and must not pass `registry-url` to `actions/setup-node`
  (it injects `github.token` and shadows OIDC). Keep the package publishable: no
  `private`, `publishConfig.access` public.
- The Desktop profile installs this bundle from the npm registry (`1.8.0`), not
  from a `link:` to this checkout, so edits here are not live until you reinstall
  with this repository root or publish a new version. Verification installs the
  checkout temporarily (remove the registry install first), and a
  registry→checkout switch leaves the profile's `node_modules` entry linked.
- Release checklist: pick the digit per [Versioning](#versioning) — not by release
  count — then bump `version`, date `CHANGELOG.md` (`## [未发布]` becomes
  `[x.y.z] - YYYY-MM-DD`, with a fresh `## [未发布]` left above), write
  `docs/releases/<version>.md` from the template, build `npm pack` + zip +
  `SHA256SUMS.txt`, then `gh release create v<version>` with those assets; the
  release event runs the publish workflow.
- Install and reload are Plugin Manager operations, not shell steps:
  `install_bundle` with **this repository root** as the target, and after editing
  the patch, manifest, locale files, or subpath modules toggle `set_bundle`
  off/on (HMR does not watch bundle files).

## Architecture

- The patch files listed in `package.json` `dsh.bundle.patch` insert exactly six
  `@deepseek-ai/dsh-agent-preset`-shaped declarations plus three bundle rows — the
  package-root row for the browser artifact, the pool-seeding row, and the
  internal-role roster-filter row — and patch nothing else:
  `lead/preset.patch.yml`, `worker/preset.patch.yml`, and
  `reader/preset.patch.yml`, `researcher/preset.patch.yml`,
  `reviewer/preset.patch.yml`, and `verifier/preset.patch.yml` each declare one
  preset beside its subpath plugin, `locale/`, and its own `icon.svg` (exported as
  `./<id>/icon`);
  `preset-label/cordis.patch.yml` declares the package-root row, and
  `pool/cordis.patch.yml` declares the pool row, and
  `roster-filter/cordis.patch.yml` declares the roster-filter row.
  - `lead` — a copy of the shipped `standard` plugin list as of DSH
    0.4.0-rc.1 (unchanged in 0.4.0-rc.2; 26 of its 27 rows: `tool-cordis` is
    deliberately left out) plus
    one extra row for the pre-0.2.3 Office package name (the shipped
    `tool-document` row is still the other half of the pair) and our
    `tool-preset-pool` row (28 total). The shipped rows include
    `progress-updates`, and `tool-subagent-control` / `tool-subagent` /
    `tool-subagent-fork` sit at top level: 0.4.0 dropped the old `delegation`
    group together with `@deepseek-ai/dsh-workflow-ptc` and
    `@deepseek-ai/dsh-tool-workflow`, so those rows must not come back. Its
    intended changes are the spawn `tool-subagent` row's `allowedAgentPresets`
    (the model-visible `agent_preset` enum), the `persona` row's `prefix` and
    static `suffix`, the
    `tool-office` / `tool-document` pair (each uses a literal `name` and a
    fail-closed package probe through the Host inventory plus a Node-resolution
    fallback; when the probe is inconclusive both rows stay disabled, because a
    disabled row is never imported and an enabled missing module fails the whole
    mount), and the `tool-preset-pool` row that registers the `preset_pool` and
    `preset_visibility` tools. `tool-fs` has no config override, so
    `apply_patch` matches `standard`.
    The spawn row and the persona `prefix` are `!!js` expressions reading
    `<profile>/lead-presets.json`: the enum takes the ids, the prefix appends a
    fixed management hint plus one routing line per `{ id, note }` entry, and both
    return their shipped fallback on every failure. The persona `suffix` is a
    static YAML block holding the orchestration discipline; `validate-patch.cjs`
    pins its required markers, banned OMO/OpenCode-only tokens, line width
    (<=200 characters), and a 3500-character budget. The file may hold a
    plain string array (ids only, no persona lines) or the object form. The
    `tool-preset-pool` row passes the same `profileDir: !!js baseUrl` and is the
    only way an agent can change the file: the session file tools cannot write
    the profile directory.
  - `worker` / `reader` / `researcher` / `reviewer` / `verifier` — internal
    teammate presets, hidden by default from the new-session picker and Settings
    roster by `roster-filter` (see below; the user-editable list decides). All five mount `skill-filesystem` + `tool-skill`
    (project and user skill roots; the shipped `dsh-doc` directory is lead-only),
    mount `tool-subagent-control`, and mount no delegation tool. `worker` is
    writable, mounts the shell, and mounts `tool-web` (`searchTimeoutMs: 60000`,
    `fetch: true`) for on-demand documentation lookup; `reader` is read-only (no
    write/edit/applyPatch, no shell, no web); `researcher` is read-only plus
    `tool-web` (no shell); `reviewer` is read-only with no shell or web;
    `verifier` is read-only (`tool-fs` write/edit/applyPatch false) and mounts the
    shell to run tests and builds. A shell is not a read-only boundary: the
    verifier's source-edit ban is a prompt contract, and its commands may write
    build/test artifacts or reach the network under the runtime's policy. `reader`
    and `reviewer` expose the same tool surface; they differ by task and output
    contract.
  - `roster-filter` — a Host-only unit that hides subagent-only presets from the
    two human selection surfaces. The ids come from
    `<profile>/subagent-only-presets.json`, a user-editable JSON array seeded
    with this bundle's five internal role presets when missing: a valid array
    replaces the row's `config.hidden` default completely (an empty array hides
    nothing; unlisted custom presets stay visible as main-agent choices), while
    malformed/unreadable content falls back to `config.hidden` without modifying
    the file; seeding is best effort. The file is read at mount, not per list
    call. Both selectors read the
    `agentPresets/list` Remote, whose implementation is
    `AgentPresetRegistry.remoteExportList()`; DSH's gateway resolves that method
    from the service instance per call (`Reflect.get(callReceiver,
    implementation)`), so the unit defines an own `remoteExportList` property on
    the real service instance (`roster-filter/index.js`, `apply`) returning the
    answer with listed rows removed. It keeps the row that `isDefault`, leaves
    `list()` / `resolve()` / `select()` / subagent spawning untouched, fails
    open on a malformed roster, and restores the previous method on disposal.
    `roster-filter/cordis.patch.yml` carries the `profileDir: !!js baseUrl` row
    config and the five default hidden ids; `validate-patch.cjs` pins that list
    to the declared presets minus `lead` and pins the platform expression.
    This is a selection-surface layer, not a Host permission: programmatic
    selection can still start a root session on a hidden preset until DSH adds a
    declaration field (upstream ask: `docs/upstream/preset-visibility.md`). If a
    future gateway stops resolving the Remote method per call, the filter stops
    hiding (the roles reappear in pickers) rather than breaking mounts;
    `validate-roster-filter.cjs` covers the filter and user-list contract.
  - `pool` — a Host-only unit with no preset. It resolves the profile
    directory from its row config (`profileDir: !!js baseUrl`, with
    `DSH_PROFILE_DIR` as a fallback), seeds `<profile>/lead-presets.json` on the
    first mount, replaces it while untouched, and once the user has edited the
    file only appends newly shipped default ids that the user has not mentioned
    — existing entries, changed notes, user order, custom presets, and user-removed
    presets stay exactly as the user left them. The sidecar
    `.dsh-subagent-preset-select.pool-state.json` records `{ seededHash, version,
    knownIds }`; a legacy sidecar without `knownIds` treats `worker`, `reader`,
    `cordis` as known. The previous file is kept as `lead-presets.json.bak` before
    an automatic update or merge. Seeding is best effort: a read-only profile
    must not fail the mount. The same unit's `tool.js` registers two tools for
    the Lead preset: `preset_pool` (`list` / `set`) for
    `<profile>/lead-presets.json`, and `preset_visibility` (`list` / `set`) for
    `<profile>/subagent-only-presets.json` (read/seeded by `roster-filter`; see
    below). `preset_pool` adds, retitles, and removes pool entries; a tool write
    leaves the sidecar alone, so later upgrades merge only new defaults into the
    file rather than replacing it. `preset_pool list` reports the effective pool
    (built-in fallback plus issues when the file is missing, invalid, or names
    undeclared / broken / non-team presets); `preset_pool set` validates the
    requested ids through `agentPresets.compositionInventory()` and requires an
    enabled `@deepseek-ai/dsh-tool-subagent-control` row. `preset_visibility`
    mirrors roster-filter's parsing (invalid entries dropped, `[]` = show all);
    `list` flags undeclared ids, while `set` rejects invalid ids, drops
    duplicates with an issue, accepts `[]`, and accepts valid-but-undeclared ids
    with a warning so stale or not-yet-declared ids can be removed or pre-listed.
    A `tools/pre-execute` handler returns `{ kind: 'ask' }` for every `set` on
    either tool, so the Host asks the user before a write changes future Lead
    prompts or picker visibility.
    `pool/format.js` owns the canonical normalization rules, the atomic writer,
    and the built-in fallback; the two patch expressions duplicate the rules and
    `scripts/validate-preset-pool.cjs` cross-checks them against `format.js`.
- `allowedAgentPresets` lists only presets that mount `tool-subagent-control`. A
  child can use only the tools its own preset declares, so a preset without that
  row gives the teammate no `send_message`, `list_agents`, or `wait_agent`: inside
  a team it could neither be reached nor answer. `worker`, `reader`, `researcher`,
  `reviewer`, `verifier`, and `cordis` all mount it; the shipped `minimal` preset
  is deliberately excluded for exactly this reason.
- The allowlist file is **profile state**, not package content:
  `<profile>/lead-presets.json` is written by the user and never shipped. The
  expression that reads it must stay synchronous (config resolution is), treat
  `baseUrl` as a `file:` URL or a plain path, and return a non-empty string array
  on every branch — the tool's schema requires at least one id, so an empty or
  throwing result would fail the mount. Every failure path therefore returns the
  shipped fallback; `scripts/validate-preset-pool.cjs` pins that contract.
- Each preset row names its own **subpath plugin** (`dsh-subagent-preset-select/lead`,
  `/worker`, `/reader`, `/researcher`, `/reviewer`, `/verifier`) instead of the
  shared `@deepseek-ai/dsh-agent-preset` specifier. The Plugins page derives a
  component row's title and description from the row's module specifier alone, so
  the subpaths (each with its own `locale/en.json` + `locale/zh.json`) are what
  make the preset rows distinct. The `pool` and `roster-filter` Host units each
  take their own `dsh-subagent-preset-select/<id>` subpath for the same reason.
  Each `*/index.js` re-exports the shipped declaration plugin; the package
  declares `@deepseek-ai/dsh-agent-preset` as a peer so the linked install resolves
  that import from the DSH installation.
- The bundle also serves one **browser artifact**, the `preset-label/` unit: a
  client unit needs a Loader row named exactly after the package
  (`preset-label/cordis.patch.yml`, drawn by `exports["."]` and declared by
  `dsh.client`), because `dsh-client-modules` only treats a bare package-name row
  as a client row. The row's Host half registers a client-visible summary
  projection, `presetSelectTurnOutcome`, on `sessionProjections`
  (`{ outcome, endedAt }` after the Session's fork boundary, with `outcome` one
  of `completed` / `aborted` / `blocked` / `error` / `other`), so the browser
  half can tell a failed turn from an interrupted one; the shipped
  `subagentTiming` projection only carries a completion boolean. The client
  half fills one activity section on the shipped `sessionPanelActivities`
  service: one row per preset whose `<preset id> ×<count> · <state summary>`
  text and icon aggregate the children's real states, with priority running /
  failed / interrupted (`canceled` in the panel) / done / inactive. States come
  from the live `uiSession:sessionStatus` map, the Host outcome projection, and
  the shipped `subagentTiming` fallback; `inactive` means no run is recorded yet
  and says so (`未运行（尚无运行记录）` / `Not running (no run recorded yet)`).
  The row's hover card (`details.description`) lists every child with its own
  state and label, so counts and states map to specific subagents. The traversal
  reads every Session's `subagentCatalog` projection (cycle-safe, skipping
  `external` leaves) and each child's `agentPreset` projection, using the
  shipped label fallback (`label`, Session title, entry name for
  continuable/external, id otherwise); subscribing listens to Session list,
  `uiSession:sessionStatus`, and locale changes, and triggers one
  `refreshProjections` of the observed Session. The same client half also
  registers the shipped per-row hover-card body slot
  `conversation.session.panel.activity.item.details` under the `subagents` key
  (the shipped package leaves that key unoccupied, so the entry replaces no
  UI) and renders the preset the row's child recorded: its owner prop `itemId`
  is the child Session id, read through the standard `useSessions` selector
  hook, with the localized line registered in the locale namespace passed as
  the slot's `locale`. The row's inline `text` is still composed by the shipped
  package and has no slot. The old extension point
  (`conversation.session.header.actions.subagent.footer`, the catalog popup's
  footer) was removed in DSH 0.2.2-rc.3 — `docs/upgrade-guide/v0.2.2-rc.3/
  session-panel-entries` — so a registration there is silently dead and must never
  come back. The panel's per-child rows belong to the shipped
  `@deepseek-ai/dsh-client-ui-subagent`; their inline `text` has no slot (the
  shipped per-row slots are status, hover-card details, expanded content, and
  row-end actions), and the session header label is the shipped
  `@deepseek-ai/dsh-client-ui-agent-preset` one; both stay untouched. Showing a
  preset inside the row's own text needs an upstream change — the draft lives in
  `docs/upstream/subagent-catalog-row-preset.md`.
- `locale/{en,zh}.json` holds the bundle card text and `meta.detail`, which points
  at `README.md` (en) or `README-zh.md` (zh) so the Plugins detail page follows the
  Harness UI language.
- `scripts/` holds the checks and triage tools above (`validate-project-skill.cjs`,
  `validate-patch.cjs`, `validate-preset-pool.cjs`, `validate-client.cjs`, `validate-pool-seed.cjs`,
  `validate-pool-tool.cjs`, `validate-roster-filter.cjs`, `validate-changelog.cjs`,
  `scan-sessions.cjs`, `find-locked-paths.cjs`, `find-handle-holder.ps1`,
  `release-assets.cjs`), plus `lib/patch-io.cjs` — the shared reader that swaps
  each inline `!!js` scalar for `!!str` so `js-yaml` parses the patch and the
  expression text reaches the validators byte for byte. A block `!!js` scalar is
  reported as unparsed instead of being dropped.
  `docs/verification.md` is the curated acceptance report;
  `docs/verification.zh.md` is the detailed Chinese report; `docs/acceptance/`
  holds the runbook and the run's machine report.
- `verification/raw/` is regenerated evidence and is git-ignored; it contains
  machine-specific paths and session ids, so it must not be committed.
- Capability units are the layout rule: every preset or future tool row lives in
  its own folder with its plugin, `locale/`, its own `icon.svg`, and patch file.
  Layout, the load order, and how to add a preset / tool row / skill without
  touching other units are in [`CONTRIBUTING.md`](CONTRIBUTING.md) → "Capability
  units and patch files".

## Decoupling

This bundle is one npm package with several capability units. Keeping those units
separable is a development invariant, not a preference — the rule applies to the
folder and patch layer, not to splitting the package.

- **One capability per unit.** A preset, a tool row, or a client artifact is one
  folder with its plugin, patch file, `locale/`, and icon (see "Capability
  units"). A unit is a folder plus a patch row, not a separate package: users
  install this bundle once, and splitting it for the sake of separation would add
  install steps and let versions skew.
- **No cross-unit imports or shared mutable state.** A unit reaches DSH through
  its own Loader row and the public Host/Client services (`pluginPackages`,
  `slots`, session projections) — never through another unit's file, helper
  module, or a global it writes.
- **Deleting a unit must break only its feature.** If adding or removing one
  feature requires editing another unit's patch, locale, or plugin, the boundary
  is wrong: the shared thing belongs in a shared row or a documented contract,
  not duplicated across units.
- **Register every intentional coupling here when it lands.** Today: `lead` copies
  the shipped `standard` composition (DSH has no preset inheritance), the
  assignable-pool contract (`allowedAgentPresets` may name only presets that mount
  `tool-subagent-control`), and `preset-label` reads the shipped
  `subagentCatalog` / `agentPreset` / `subagentTiming` projections and the live
  `uiSession:sessionStatus` map, registers its own `presetSelectTurnOutcome`
  summary projection on `sessionProjections`, registers an activity on the
  shipped `sessionPanelActivities` service, and fills the `subagents` key of the
  shipped `conversation.session.panel.activity.item.details` slot (an unoccupied
  key, so it replaces no UI), and the `pool` unit writes
  `<profile>/lead-presets.json` — replacing it while the file still matches the
  hash it seeded, and once the user edits the file only appending shipped defaults
  the sidecar's `knownIds` does not already know and the user has not mentioned
  (never rewriting existing entries), with a `.bak` before any rewrite or merge;
  its `preset_pool` tool writes the same file on the agent's behalf, leaving the
  sidecar untouched, and its `preset_visibility` tool writes
  `<profile>/subagent-only-presets.json`, which `roster-filter` reads and seeds.
  The `roster-filter` unit adds a temporary coupling to DSH's Remote dispatch: it
  defines an own `remoteExportList` property on the `agentPresets` service
  instance (the implementation behind `agentPresets/list`), so the new-session
  picker and the Settings roster hide the bundle's internal role presets. That
  uses the user list `<profile>/subagent-only-presets.json` (seeded with the
  five defaults when missing; a valid array replaces them completely). This
  coupling
  relies on the gateway resolving the method per call (`Reflect.get(callReceiver,
  implementation)`); if that changes, the filter silently stops hiding (the roles
  reappear in the pickers) rather than breaking mounts, and the unit can be
  deleted when DSH adds a declaration field (`docs/upstream/preset-visibility.md`).
  Each has a stated failure mode and mitigation in this file or in
  `CONTRIBUTING.md`; do not add another coupling silently.
- **Stay additive.** Patches remain insert-only. A feature that would have to
  rewrite another unit's row or an upstream package's markup becomes a documented
  limitation or an upstream request under `docs/upstream/`, not a patch.
- **Check it in review.** Ask "what breaks if this unit is deleted?" and "can the
  feature be toggled by its own row alone?" — an answer of "only that feature"
  passes. Unit contracts stay with their unit: `validate-preset-pool.cjs` for the
  pool expression, `validate-client.cjs` for the browser artifact,
  `validate-roster-filter.cjs` for the roster filter, and `validate-patch.cjs` for
  the manifest shape across units.

## Git workflow

- **Never develop on `main`.** Before the first edit of a change, create a topic
  branch from `main` (`git switch -c <type>/<slug>`, for example
  `docs/agents-git-workflow`) and make every edit and commit there. `main` only
  receives finished, verified work through a merge.
- **Commit once per small section, not once per task.** Finish and commit one
  coherent slice at a time — a single config block, one subpath plugin, one
  script change, one README/doc section — then start the next slice. Do not hold
  several sections in one working tree waiting for the whole task to be done, and
  do not split a section into a chain of micro-commits.
- **Keep `CHANGELOG.md` current with every commit.** Each commit adds or updates
  an entry under `## [未发布]` — user-visible changes under 新增/变更/修复/文档,
  purely internal ones as `内部：…`. An entry with no Release Tag stays there
  labelled 未发布; cutting a release renames that section to `[x.y.z] - YYYY-MM-DD`
  and bumps `package.json` `version`. After a release, keep a fresh `## [未发布]`
  with `（暂无）`; new entries go there, never into the released section — write
  them inside the `## [未发布]` block itself, not at the first `### 新增` heading.
- **Merge, then push.** When the branch is complete and verified, merge it into
  `main` (a `--no-ff` merge commit keeps the branch and its section commits
  visible), and push `main` only after that merge. Immediately after a merge,
  create the next topic branch before the next edit: do not keep editing while
  `main` is checked out. Do not push unfinished branch work to `main` and do not
  force-push.
- **The `git` tool's batch modes are allowlisted; `args` is not.** `queries`
  accepts only `status`/`log`/`diff`/`show`/`branch`/`remote`/`tag` (list forms),
  `stash list`, `rev-list`, `rev-parse`, `worktree list`, and `merge-base` — and
  one rejected command voids the **whole batch**, so a `config --get …` in the
  third slot also loses the other three results. `chain` accepts only
  `add`/`commit`/`switch`/`checkout`/`merge`/`mv`/`rm`/`apply`/`restore`: no push,
  no `tag -a`. Everything else (`config`, `ls-files`, a `-C <path>` prefix,
  network commands) goes to `args` as one command.

## Versioning

`MAJOR.MINOR.PATCH`, per [SemVer 2.0.0](https://semver.org/). The "start at 1.0.0
and move MAJOR only for incompatible changes" advice is npm's, not GitHub's: npm's
[About semantic versioning](https://docs.npmjs.com/about-semantic-versioning/)
recommends starting at `1.0.0` and incrementing the major number when a change
breaks someone's usage. GitHub Releases prescribe no scheme at all — a release is
just a tag plus notes and assets — so `v<version>` is our convention, and the
digits mean something only because we keep them honest.

`1.x` is the only line this package has published. `1.0.0` / `1.1.0` predate the
first tag (`v1.2.0`), so the published history starts at `1.2.0`. MAJOR has never
moved, and that part is fine. The drift is in the middle digit: six MINOR bumps in
eight days (`1.1` → `1.6`), with two breaking changes shipped as MINOR (`1.1.0`
package rename and root layout, `1.3.0` patch split) and one new feature shipped
as PATCH (`1.5.3` notes). MINOR has to mean "new, and every documented use still
works", not "the next release".

### What the public API is

A change is breaking when it alters anything a user or a downstream bundle can
depend on today:

1. the package name, or an `exports` subpath (`"."`, `./client`, `./lead`,
   `./worker`, `./reader`, `./researcher`, `./reviewer`, `./verifier`,
   `./roster-filter`, `./pool`, `./pool/tool`, `./pool/format`, `./icon`,
   `./<id>/icon`, `./pool/icon`, `./roster-filter/icon`,
   `./locale/*.json`, `./<id>/locale/*.json`, `./pool/locale/*.json`);
2. a preset id (`lead`, `worker`, `reader`, `researcher`, `reviewer`, `verifier`),
   a row id (`preset-lead`, `preset-worker`, `preset-reader`,
   `preset-researcher`, `preset-reviewer`, `preset-verifier`, `preset-label`,
   `preset-pool`, `preset-roster-filter`), or the rule
   that the package-root row's `name` equals the package name;
3. the `agent_preset` enum or the `<profile>/lead-presets.json` contract — file
   name, profile location, the string-array and `{ id, note }` forms, the
   `^[a-z0-9-]+$` filter, and the fallback pool `worker`, `reader`, `researcher`,
   `reviewer`, `verifier`, `cordis`;
4. a patch path listed in `dsh.bundle.patch` (users copy one to override `lead`);
5. `engines.dsh` / the peer range — raising the floor or re-narrowing breaks
   installs; widening or lowering never does;
6. shipped UI behavior: the Session panel's `subagent-presets` activity section —
   its id, `order` (after the shipped subagents activity), its title, and the
   `<preset id> ×<count>` row whose child labels live in `details.description`;
   and the preset line this bundle adds to each shipped `subagents` row's hover
   card through the `conversation.session.panel.activity.item.details` entry
   keyed `subagents`;
7. the documented workflow: install paths, "a preset binds at session start",
   rollback steps;
8. the `<profile>/subagent-only-presets.json` contract — file name, profile
   location, JSON-array shape, valid-array replacement of the default hidden
   list (empty = show all), default seed and the five-id fallback;
9. the `preset_pool` and `preset_visibility` tool names and action contracts.

### Picking the digit

| Digit | Use when | In this repository |
| --- | --- | --- |
| MAJOR | any item above changes incompatibly | renaming or removing a preset id, row id, package name, or export subpath; changing the `lead-presets.json` shape, name, location, or default-pool semantics; raising the `engines.dsh` floor; dropping a shipped feature |
| MINOR | new capability, and every documented use still works | a new preset, tool row, skill mount, or UI element in an existing slot; a new optional `lead-presets.json` field; the user-editable subagent-only list (1.13.0); the agent-facing visibility tool (1.14.0); **widening** the DSH range (1.6.0); pool-file seeding (1.7.0); the agent-editable pool tool (1.8.0); the icons of 1.4.0, the pool file and footer of 1.5.0 |
| PATCH | a fix, with no new behavior | 1.5.1 / 1.5.2 grouping and validation fixes; locale, `description`, or README copy that ships; `scripts/`; CI; a `files` trim that removes nothing documented |
| none | nothing shipped changes | AGENTS / CONTRIBUTING / CHANGELOG / `docs`-only edits — they stay in `## [未发布]` and ride the next release (CONTRIBUTING → Releasing) |

A MAJOR release must carry a migration section in its release notes; a MINOR
release must not make anyone edit config; a PATCH must not make anyone notice.

### Release-number rules

- One version per release, chosen when the release is cut — not one bump per
  commit, and never skip a number to "look bigger".
- Resets: MAJOR sets minor and patch to `0`; MINOR sets patch to `0`.
- A published version is immutable: npm rejects a republish, so never reuse or
  overwrite one — bump instead (`docs/Knowledge/npm-publishing.md`).
- Pre-releases are only for DSH-coupled previews: `x.y.z-rc.N`, published with an
  explicit dist-tag other than `latest`.
- The same number appears in four places and they must agree: `package.json`
  `version`, the tag `v<version>`, the release title `v<version>`, and the
  `## [x.y.z] - YYYY-MM-DD` heading in `CHANGELOG.md`. npm `latest` follows the
  newest non-prerelease.
- When in doubt, ask: "does a documented use stop working or need an edit?" Yes →
  MAJOR. Does it add something? → MINOR. Otherwise → PATCH.

## Conventions

- Commits: `type(scope): summary`, e.g. `feat(subagent-preset): add lead preset`;
  use the repository's configured Git identity.
- Evidence first: acceptance claims cite real tool output; the curated summary
  goes to `docs/verification.md`, the runbook to `docs/acceptance/`.
- State the supported DSH range accurately. This bundle targets DSH `0.4.0-rc.1`
  or newer (`engines.dsh: >=0.4.0-rc.1`, no upper bound) and is verified on
  `0.4.0-rc.1` and `0.4.0-rc.2`; when editing READMEs, release notes, metadata,
  comments, or tests, never copy an outdated or different adapted DSH version.
  Check the stated version against `package.json` and the acceptance records in
  `docs/verification.md`.
- Keep the patch insert-only and keep `lead` a faithful copy of the shipped
  `standard` row list for the supported DSH (0.4.0-rc.1 and 0.4.0-rc.2 ship 27
  top-level rows);
  the intentional additions/changes are the spawn row's `allowedAgentPresets`,
  the persona `prefix` and static `suffix` discipline, the `tool-office`
  compatibility row beside the shipped
  `tool-document` row (literal `name`s, each gated by the fail-closed package
  probe; both stay disabled when it is inconclusive), and the `tool-preset-pool`
  row. Do not reintroduce the removed workflow rows or the old `delegation`
  group.
  The spawn row and the persona `prefix` are `!!js` expressions reading
  `<profile>/lead-presets.json` and fall back to `worker`, `reader`, `researcher`,
  `reviewer`, `verifier`, `cordis` (ids) / the base persona (text); the `suffix`
  is a plain YAML block scalar.
- After a DSH update, run the compatibility checklist in
  `docs/Knowledge/dsh-upgrade-compatibility-check.md`: confirm the running and
  last-verified versions, read the upstream release notes and the installed
  `docs/upgrade-guide/README.md`, diff the shipped `standard` rows against
  `lead/preset.patch.yml`, and diff the plugin-coupled packages' `src/` with
  `npm pack` old tarballs (never the asar's `lib/`). Then run the validators and
  runtime checks, record the outcome in `docs/verification.md` /
  `docs/verification.zh.md`, and update every "verified on" statement (README,
  AGENTS, CONTRIBUTING, Knowledge, acceptance). Ask the user to confirm the
  Desktop UI after a full restart, and pick the release digit per Versioning
  (shipped README copy is a PATCH).
- `!!js` values are evaluated against the loading plugin's context
  (`with (ctx) { return eval(expr) }`), where `baseUrl` is the root Include's base
  — the profile directory for rows a bundle patch inserts, not the declaring patch
  file's directory — and `process.env` is not a reliable source. Locate an
  installed DSH package through the Host `pluginPackages` service
  (`ctx.get('pluginPackages').packageOf(name, baseUrl)`), which routes an
  installation package to its installed directory by package name; keep a
  non-throwing fallback that is itself a valid config value (see the
  `skill-filesystem` row, which degrades to an empty skill-dir list).
- Release notes (`docs/releases/<version>.md`) are scoped to the installed package
  and start from `docs/releases/TEMPLATE.md`: include shipped behavior, locale
  text, `files`/packaging, `engines`, and install steps; exclude repo-internal
  docs, `scripts/`, CI, and git layout. Every release note carries a commented
  depth-1–2 tree of the actual tarball. A change with no shipped effect stays in
  `## [未发布]` until a version with user-visible changes ships. Its install section
  must spell out the Harness UI path first (Plugins → Add plugin → paste the npm
  package name), then the CLI, tarball, and Git alternatives.
- Display metadata: `meta.title` / `meta.description` / `meta.detail` in
  `locale/<language>.json`; subpath rows read `<subpath>/locale/<language>.json`.
  Keep `meta.detail` naming the README of that language (`README.md`,
  `README-zh.md`). The detail page resolves relative image destinations beside
  the selected document, so a README screenshot ships in `files` (today
  `assets/`) and is referenced from both READMEs by that relative path.
- Component titles stay English in every locale (`meta.title` is the same string
  in `en.json` and `zh.json`): the Plugins page shows the component name, not a
  translated product name. Only `meta.description` is localized. The package
  root's locale file also supplies the bundle card, so its description must read
  as a bundle summary and as that one component's summary at the same time.
- `README.md` and `README-zh.md` cross-link with the `<kbd>English</kbd>` /
  `<kbd>中文</kbd>` switch at the top; keep both in sync when behavior changes.
- Bilingual pairs are synced with the project skill
  `.agents/skills/bilingual-sync/SKILL.md`: `README.md` ↔ `README-zh.md` are both
  committed, while `AGENTS.md` → `docs/Agents-zh.md` is a local-only mirror kept
  out of git by `.gitignore`.
- **Give `edit` a unique anchor.** `CHANGELOG.md` repeats `### 新增` / `### 修复`
  in every released section, and the README / `AGENTS.md` wording repeats across
  nearby sections, so an `old_string` written from memory either misses
  (`old_string was not found`) or matches several places (`matched 8 times`).
  Read the block first and quote enough of it — for `CHANGELOG.md` include the
  `## [未发布]` / `## [x.y.z]` heading — so the match is unique.
- Packaging: `package.json` `files` stays runtime-only — the patch, the subpath
  plugins with their locales and icons (including the Host-only `pool` unit),
  `locale/*.json`, the bundle icon, and the two READMEs that the plugin page's
  `meta.detail` names, plus the README images under `assets/` that the detail
  page resolves beside them. `AGENTS.md`, `CHANGELOG.md`, `CONTRIBUTING.md`,
  `docs/`, `scripts/`, and `.github/` stay out of the tarball, so users install
  only what the plugin needs at runtime.

## Knowledge base

Development keeps producing facts the code cannot state about itself: DSH
contracts, host-level traps, publishing rules. When you learn one that will
matter again, write it into `docs/Knowledge/<topic>.md` and add it to the index in
`docs/Knowledge/README.md` — a rule that lives only in a session log or a commit
message is lost.

- One short file per topic: the fact, why it matters, the evidence command or
  source, and how to re-check it. Extend an existing file instead of opening a
  near-duplicate.
- `docs/Knowledge/` is repository-only: it is not in `package.json` `files` and
  must not ship.
- If the fact is also a hard rule the code must follow, state the rule here or in
  `CONTRIBUTING.md` and link the knowledge file for the background.

## Upstream submissions

- `deepseek-ai/deepseek-harness` does **not** accept external pull requests
  (`CONTRIBUTING.md`); bugs and ideas go to GitHub Discussions. There is no
  `SECURITY.md`, so no private security channel is defined yet.
- Before posting, search existing discussions (GraphQL `search(..., type:
  DISCUSSION)`) and prefer adding evidence to a thread with the same root cause
  over opening a new one; open a new thread only for a distinct failure mode.
- Disclose AI assistance, redact local paths, usernames, session-log bodies, and
  secrets; never paste an unredacted log.
- Recorded submissions:
  - #13191 (chokidar watcher left on a deleted directory, Windows) — added the
    delete-pending failure mode on 2026-11-29.
  - #15411 (Ideas, 2026-12-12): show each child's Agent preset in the subagent catalog
    rows — `docs/upstream/subagent-catalog-row-preset.md`.
  - #15412 (Ideas, 2026-12-12): expose per-preset descriptions on the `agent_preset`
    schema — `docs/upstream/agent-preset-schema-descriptions.md`.
  - Comment on #15234 (Ideas, 2026-12-26): add 0.3.0-rc.4 evidence for a
    delegation-only/`hidden` preset flag, cross-referencing #11083 and #16262 —
    https://github.com/deepseek-ai/deepseek-harness/discussions/15234#discussioncomment-20748058,
    `docs/upstream/preset-visibility.md`.

## Environment and gotchas

- Env names only: `DSH_HOME`, `DSH_PROFILE`, `DSH_PROFILE_DIR`, `DSH_INSTALL_DIR`,
  `DSH_NODE_EXECUTABLE`. Never hard-code their values.
- Available presets are `standard`, `ptc`, `minimal`, `cordis` (shipped; DSH calls
  `cordis` 创造模式 / Creator mode) plus `lead`, `worker`, `reader`, `researcher`,
  `reviewer`, `verifier` (this bundle). `minimal` has no `tool-subagent-control`,
  so it is a poor child preset. The bundle's five teammate presets are hidden by
  default from the new-session picker and Settings roster by `roster-filter`
  using `<profile>/subagent-only-presets.json`; they remain assignable through
  `agent_preset` (and programmatically selectable as a root preset until DSH
  supports a declaration flag). Any declared preset can be put in or removed
  from that user list.
- A preset is bound when an agent starts; a session cannot switch after its first
  turn (`agent-preset/locked`). Verify changes in a new session.
- `<profile>/subagent-only-presets.json` is read by `roster-filter` when the
  bundle mounts: after editing it, toggle the bundle off/on in Plugins (or
  restart DSH). A valid JSON array replaces the five-id default completely
  (empty array = nothing hidden); a missing file is re-seeded with the five
  role ids; malformed JSON or a non-array falls back to them without modifying
  the file. The preset that is currently `isDefault` stays visible even when
  listed. Subagent-only is a selection-surface restriction, not a permission:
  programmatic root selection still works. The Lead preset's `preset_visibility`
  tool reads/replaces this file on the agent's behalf (`list` / `set`); writes
  ask the user first, reject invalid ids, accept `[]`, and accept undeclared
  valid ids with a warning. Changes take effect after a bundle reload and a new
  conversation.
- `<profile>/lead-presets.json` is read when this bundle's row mounts, not per
  delegation: after editing it, toggle the bundle off/on in Plugins (or restart
  DSH), then check the new session. It feeds both the `agent_preset` enum and the
  persona lines, so a `note` change is visible only after the same reload. The
  `pool` unit seeds the file on the first mount, replaces it on a later mount
  while it is untouched, and once edited only appends newly shipped defaults the
  user has not mentioned (never rewriting existing entries; sidecar
  `.dsh-subagent-preset-select.pool-state.json` records `{ seededHash, version,
  knownIds }`, old copy kept as `lead-presets.json.bak`).
  `scripts/scan-sessions.cjs` records the exposed `agent_preset` enum, which is
  the cheapest evidence that the file was picked up. The Lead preset also mounts `preset_pool` (`list` / `set`) — the only way an agent can edit the file, because the session file tools cannot write the profile directory; a tool write leaves the sidecar untouched, so upgrades never overwrite it. `set` requires user approval (`tools/pre-execute` ask) and validates each id against the declared preset compositions with `tool-subagent-control` enabled; `list` reports the effective fallback and issues. It also mounts `preset_visibility` (`list` / `set`) for `subagent-only-presets.json`, with the same approval-before-write rule. Hand-edited files are not validated at mount, so the Lead patch still silently falls back on broken JSON while `preset_pool list` reports why.
- A browser artifact (`dsh.client` / `exports["./client"]`) enters the page's module
  graph at page load. Toggling the bundle reloads only the Host half, and Desktop
  has no working Ctrl+R reload, so after editing `preset-label/client.js` quit
  DeepSeek Harness completely and reopen it before judging the UI.
- `lead` is a copy of the shipped `standard` composition and does not mount
  `tool-cordis`, so only the `cordis` preset sees `cordis_inspect_*`. Verify
  lead's tool schema from its own definitions or from the session log.
- The DSH implementation checkout is a single **asar archive**
  (`<DSH_INSTALL_DIR>/resources/app.asar`, ~209 MB), not a directory: `read`
  opens paths inside it, but `grep` / `glob` spawn `ripgrep` and fail with
  `IO error for operation`, and it holds published output only (no `src/`, no
  `lib/types/`, no `docs/user/`). Read a known path, or use `cordis_inspect_*`
  for runtime facts — see `docs/Knowledge/dsh-installed-checkout-asar.md`.
- `cordis_inspect_query`'s optional `input` object is not forwarded in this
  harness (`"input" must be an object`); call provider methods without input.
- Session logs (`session.v4.jsonl.zstd`) are appended as separate zstd frames;
  decompress frame by frame (the scan script does).
- Line endings: `.gitattributes` stores every text file with LF (`* text=auto
  eol=lf`) except Windows-native scripts (`*.ps1`, `*.bat`, `*.cmd`, which are
  pinned to CRLF); keep edits LF-only in the LF files. If a file still shows CRLF
  in the working tree, restore it from the index with
  `git restore --source=HEAD <path>`; only run `git checkout-index -a -f` on a
  clean tree, because it overwrites uncommitted edits (PowerShell writers may
  also reintroduce CRLF — check before committing).
- The preset roster's 「模式说明 / 如何使用」 buttons are hard-coded for the four
  shipped preset ids in `@deepseek-ai/dsh-client-ui-agent-preset`; a custom preset
  cannot get them without patching that shipped package.
- Switching a bundle from a `link:` install to a registry install on Windows can
  leave a Junction at `<profile>/node_modules/<name>`; pnpm then fails with
  `EPERM … rename`. Remove that Junction (it is only a link) and retry
  `install_bundle`.
- A path that exists but nothing can open — `Get-Acl` and `icacls` report access
  denied even for an administrator token, and enabling backup/restore privileges
  does not help — is a **delete-pending ghost entry**, not a permission-list
  problem: a delete request reached the object while a process still held it
  open, so Windows keeps the name in the parent directory and refuses every open
  until the last handle closes. It shows up as a DSH loader failure
  (`cannot resolve "<path>": permission denied`), a `Get-Acl` "Attempted to
  perform an unauthorized operation", and `git status` reporting tracked content
  as deleted. Diagnose with `npm run doctor:paths`; name the holder with
  `scripts/find-handle-holder.ps1 -Path <path>` (a watcher holding a handle is
  normal — the pair is only a fault when the entry is also unopenable). Fix: quit
  DeepSeek Harness fully so the watcher handles close, confirm the entry is gone,
  then `git checkout -- <path>`. Never rewrite permissions: it cannot succeed —
  and a permission change on the wrong object destroys the evidence that would
  have named the cause. Expect this around a `link:` → registry switch, the same
  window in which the Junction above appears. `npm run validate` runs
  `validate-project-skill.cjs` first, so if `.agents/skills/bilingual-sync/SKILL.md`
  is missing it fails with the restore command above.
- Published READMEs must not use `<...>` placeholders: npm strips angle-bracket
  tags out of the registry `readme` field, even inside code spans (`<profile>`
  vanished from the 1.5.0 npm page). Write the concrete path or the plain word in
  `README.md` / `README-zh.md`; `<profile>` stays fine in repository-only docs
  such as `AGENTS.md` and `CONTRIBUTING.md`.
- `git push` can fail here with Windows schannel or TLS errors; retry once, and
  prefer `git -c credential.helper='!gh auth git-credential' push` over storing
  credentials.
- Linked worktrees live under `.agents/worktrees/<type>/<slug>`; that directory's
  own `.gitignore` (`*`) keeps them out of the repository. A branch checked out in
  a worktree cannot be checked out twice — `git switch <branch>` from the main
  checkout fails with `fatal: '<branch>' is already checked out at '<path>'` —
  so run `git worktree list` before assuming a branch is free, and remove a stale
  one with `git worktree remove <path>` rather than deleting the directory.
- Windows: if `pwsh`/`git` fail with `windows-acl workspace grant failed`, run the
  repair script of the `diagnose-windows-sandbox-acl` skill first.
- Delete temporary files when they are no longer needed. Scratch scripts, npm
  caches, install-test directories, and staged release assets are not part of the
  repository (most live under the git-ignored `verification/`); remove them once
  they have served their purpose instead of leaving them for a later cleanup.
  Keep only evidence a current verification report cites (for example
  `verification/raw/`), and check `git status --ignored` before ending a session.

## More instructions

DSH loads only this file. The other rule sources in this repository are *not*
auto-loaded, so read the relevant one before a task that depends on it:

- `CONTRIBUTING.md` — repository layout, setup and checks, the patch/preset
  editing rules, localization and the Chinese terminology table, the documentation
  checklist, and the Releasing steps. Start here for any change that touches a
  shipped file.
- `docs/Knowledge/README.md` — the index of DSH contracts and host traps the code
  cannot state about itself (see "Knowledge base" above).
- `docs/acceptance/lead-check.md`, `docs/acceptance/preset-pool-check.md`,
  `docs/acceptance/roster-filter-check.md` — the manual runbooks for claims a
  validator cannot make (UI, reload, new session, picker visibility);
  `docs/acceptance/lead-report.json` is the last run's machine report.
- `docs/releases/TEMPLATE.md` — the skeleton every `docs/releases/<version>.md`
  starts from; `docs/verification.md` / `docs/verification.zh.md` are the curated
  acceptance reports.
- `.agents/skills/bilingual-sync/SKILL.md` — the bilingual sync procedure
  (mounted as the `bilingual-sync` skill).

## Do not

- Do not hand-edit profile files under `<dshHome>/profiles/<profile>/`
  (`package.json`, `cordis.patch.yml`); use `plugin_manager`.
- Do not patch or overwrite the shipped `preset-standard` declaration, and do not
  target the bare `tool-subagent` / `tool-subagent-control` ids from a profile
  patch.
- Do not edit the installed copy under `<profile>/node_modules/<name>/`; updates
  replace it. Change the checkout and reinstall, or ship a bundle override.
- Do not commit `verification/raw/` or other machine-specific evidence.
- Do not `git reset --hard` or force-push.
