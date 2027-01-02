# Contributing

Thanks for your interest in `dsh-subagent-preset-select`! This is a small,
configuration-only bundle for **DeepSeek Harness (DSH)** — the plugin is the
repository root, there is no build step, and most contributions touch the patch,
the Agent presets, their localized docs, and the verification scripts.

- Read [`AGENTS.md`](AGENTS.md) first: it records the repository conventions that
  both humans and coding agents follow.
- Behavior and install/rollback steps live in [`README.md`](README.md) /
  [`README-zh.md`](README-zh.md); the acceptance run is in
  [`docs/verification.md`](docs/verification.md).

## Environment

- **DSH 0.4.0-rc.1 and 0.4.0-rc.2 Desktop** are the verified runtimes; the list
  lives once in [`docs/verified-dsh.json`](docs/verified-dsh.json), and
  `npm run validate` fails when README, `AGENTS.md`, this file, or the
  verification reports disagree with it. `engines.dsh` is `>=0.4.0-rc.1` with no
  upper bound, so a newer DSH still installs — say which DSH version you used
  when reporting behavior, and update the JSON plus every "verified on"
  statement after a fresh compatibility run.
- **Node.js >= 22.15** for the validation scripts and the session scanner
  (`node --version`). No other toolchain is required.
- Windows: if `pwsh` or `git` fails with `windows-acl workspace grant failed`,
  repair the workspace permissions with the DSH `diagnose-windows-sandbox-acl`
  skill before retrying.
- Text files are LF (`.gitattributes` pins `*.ps1` / `*.bat` / `*.cmd` to CRLF);
  if the working tree shows CRLF in an LF file, restore it from the index.
- Linked worktrees live under `.agents/worktrees/<type>/<slug>` (git-ignored); a
  branch checked out in a worktree cannot be checked out a second time.
- `git push` can fail with Windows schannel/TLS errors: retry once, and prefer
  `git -c credential.helper='!gh auth git-credential' push` over storing
  credentials.

## Repository layout

| Path | Purpose |
| --- | --- |
| `lead/`, `worker/`, `reader/`, `researcher/`, `reviewer/`, `verifier/` | one capability unit per preset: its subpath plugin, its `locale/`, its `preset.patch.yml` declaration, and its `icon.svg` |
| `roster-filter/` | the Host-only unit that hides the bundle's internal role presets from `agentPresets/list` (the new-session picker and the Settings roster): `index.js`, `cordis.patch.yml` with the `hidden` id list, `locale/`, `icon.svg` |
| `preset-label/` | the state/label unit: Host half `index.js` (registers the `presetSelectTurnOutcome` summary projection), browser artifact `client.js`, and the package-root `cordis.patch.yml` |
| `pool/` | the Host-only unit that seeds `<profile>/lead-presets.json` and keeps it in sync while the user has not edited it (`index.js`, `cordis.patch.yml`, `locale/`, `icon.svg`) |
| `locale/{en,zh}.json` | bundle card text and the per-language `meta.detail` |
| `docs/DETAIL.md` / `docs/DETAIL.zh.md` | the Overview tab text per language, declared in `locale/{en,zh}.json` `meta.detail`; user-facing only and shipped through `package.json` `files` |
| `assets/` | README screenshots: relative destinations resolve beside the referencing document, so these files ship through `package.json` `files`; Overview figures live beside the Detail docs under `docs/` |
| `scripts/` | the validators (`validate-project-skill`, `validate-patch`, `validate-preset-pool`, `validate-client`, `validate-pool-seed`, `validate-pool-tool`, `validate-roster-filter`, `validate-changelog`, `validate-agents-doc`), the session-log scanner, the ghost-path diagnostics, and `release-assets`; the full list is in `AGENTS.md` → Commands |
| `docs/` | verification reports, the verified-DSH list (`docs/verified-dsh.json`), acceptance runbooks, release notes, and upstream drafts |
| `docs/Knowledge/` | reusable DSH/host/publishing facts, indexed by its `README.md` |
| `AGENTS.md` | conventions for coding agents |

## Setup and checks

```sh
npm install                     # installs js-yaml (runtime capability parsing + validators) and zod (Host half)
npm run validate                # every offline check: tracked project skill, patch structure, every !!js
                                # expression, the lead-presets.json allowlist and persona fixtures, the
                                # capability derivation, task_report schema, browser-artifact smoke check,
                                # pool seeding/tool rules, the roster filter, CHANGELOG structure, and the
                                # agent-doc guards
npm run validate:preset-pool    # only the allowlist + persona fixtures
npm run validate:capabilities   # only capability derivation from active rows and readDocument
npm run validate:task-report    # only the task_report tool schema and renderer
npm run validate:client         # only the preset-label unit (browser artifact + Host projection)
npm run validate:pool-seed      # only the seeding/upgrade rules
npm run validate:pool-tool      # only the preset_pool tool
npm run validate:roster-filter  # only the internal-role roster filter
npm run validate:changelog      # only CHANGELOG.md structure
npm run validate:project-skill  # only the tracked .agents skill file presence check
npm run validate:agents-doc     # AGENTS.md structure/size, relative links, verified-DSH agreement
```

There is no test suite: the validators plus a manual acceptance run
([`docs/acceptance/lead-check.md`](docs/acceptance/lead-check.md)) are the
checks. CI runs `npm run validate` on every push and pull request.

## Making changes

### Branches and commits

- **Never commit to `main` directly.** Create a topic branch first:
  `git switch -c <type>/<slug>`.
- **Commit once per small section, not once per task.** Finish and commit one
  coherent slice (a patch block, one subpath plugin, one script change, one doc
  section), then start the next.
- Messages follow `type(scope): summary`, for example
  `feat(presets): add Chinese to the roster descriptions`.
- Every commit updates `CHANGELOG.md` `## [未发布]`; entries without a release
  remain there labelled 未发布 (see `CHANGELOG.md` for the conventions).
- When the branch is complete and verified, merge it into `main` with
  `--no-ff` and push `main` only after that merge.

### Changing the patch or a preset

- Keep the patch **insert-only** and never patch `preset-standard` or the Host
  rows; a bare `tool-subagent` id in a profile patch hits a row owned by another
  layer.
- Keep `lead` a faithful copy of the shipped `standard` plugin list plus the
  intentional changes: the spawn row's `allowedAgentPresets`, the persona
  `prefix` and static `suffix` discipline, the `tool-office` compatibility row
  beside the shipped
  `tool-document` row, and the `tool-preset-pool` row. DSH 0.4.0's `standard`
  has no `delegation` group or workflow rows: keep `tool-subagent-control`,
  `tool-subagent`, and `tool-subagent-fork` at top level and include
  `progress-updates`. Both expressions are `!!js` values
  reading `<profile>/lead-presets.json`: `allowedAgentPresets` filters ids
  to `^[a-z0-9-]+$`, de-duplicates them, and returns `worker`, `reader`,
  `researcher`, `reviewer`, `verifier`, `cordis` on every failure (a missing
  file, bad JSON, a non-array, an empty result, a throwing read); the persona
  `prefix` adds one routing line per `{ id, note }`. The persona `suffix` is a
  plain YAML block scalar holding the orchestration discipline; keep it free of
  OMO/OpenCode-only tokens and of lines starting with `- `, because a line with
  that prefix would collide with the routing-note format if the text were moved
  into `prefix`. `scripts/validate-patch.cjs` pins the suffix markers, banned
  tokens, line width (<=200 characters), and a 3500-character budget. Keep the config read
  synchronous — config resolution is — and keep each fallback itself a valid
  non-empty config value: the tool schema requires at least one id. The file is
  profile state and never ships.
- `lead` copies the shipped `standard` composition because DSH has no preset
  inheritance, so it can drift when DSH changes `standard`. When bumping
  `engines.dsh` or trying a new DSH release, diff `lead/preset.patch.yml` against
  that release's `standard` preset rows and fold in every change other than the
  intentional changes listed above. No CI check can see this — `validate` runs offline.
- Rows are **subpath plugins** because the Plugins page derives each row's title
  and description from its module specifier; keep the matching
  `<preset>/locale/{en,zh}.json` pair when you add or rename a row.
- `!!js` expressions are evaluated against the loading plugin's context, not the
  process environment. To locate an installed DSH package, ask the Host's
  `pluginPackages` service (`ctx.get('pluginPackages').packageOf(name, baseUrl)`):
  it routes an installation package to its installed directory by package name,
  so moving a patch file cannot change the answer. Keep a non-throwing fallback
  that is a valid config value.

### Capability units and patch files

Every capability this bundle ships is one **unit folder**, not a row at the
repository root:

| Unit folder | Contains | Declared by |
| --- | --- | --- |
| `lead/`, `worker/`, `reader/`, `researcher/`, `reviewer/`, `verifier/` | `index.js` (the subpath plugin), `locale/{en,zh}.json`, `preset.patch.yml`, `icon.svg` | the preset row in that `preset.patch.yml` |
| `roster-filter/` (a host-only unit) | `index.js` (filters `agentPresets/list`'s `remoteExportList` answer; exports the pure helpers for the validator), `cordis.patch.yml` with the `hidden` id list, `locale/`, `icon.svg` | its `cordis.patch.yml` row; `scripts/validate-roster-filter.cjs` exercises the exported logic |
| `preset-label/` (a client unit) | `index.js` (host half), `client.js` (browser artifact), `cordis.patch.yml` | a row named **exactly the package name** in that `cordis.patch.yml`, plus `exports["."]`, `exports["./client"]`, and `dsh.client` |
| `pool/` (a host-only unit) | `index.js` (seed + upgrade logic as exported functions for the test), `cordis.patch.yml` with `profileDir: !!js baseUrl`, `tool.js` (the `preset_pool` tool), `format.js`, `locale/`, `icon.svg` | its `cordis.patch.yml` row plus the `tool-preset-pool` row inside the Lead preset; `scripts/validate-pool-seed.cjs` and `scripts/validate-pool-tool.cjs` exercise the exported logic |
| `task-report/` (a tool mounted by teammates) | `index.js` (the `task_report` tool), `format.js` (shared schema/normalizer/renderer) | a `tool-task-report` row inside each of the five teammate presets; `scripts/validate-task-report.cjs` exercises the tool |
| `capabilities/` (a shared pure module) | `index.js` (active-row + `tool-fs` config derivation, `loadCapabilityMap`) | no Loader row; imported by `pool/tool.js` and `preset-label/index.js`; `scripts/validate-capabilities.cjs` exercises it |
| a future host/tool unit, e.g. `foo/` | its plugin module, `locale/` if the row has a Plugins entry, `cordis.patch.yml` for non-preset rows | that `cordis.patch.yml` |

- A unit needs **no README**: a subpath plugin is not a package and never reads a
  `package.json`, so its Plugins-row metadata comes from `<unit>/locale/*.json`
  and the detail page from the bundle's `locale/*.json` `meta.detail` (or the
  package README fallback). Do not add per-unit README files.
- `package.json` `dsh.bundle.patch` lists **all** patch files in load order, and
  `files` + `exports` list the unit folders. The array order is the insert order
  (and matches the presets' `order` values: `lead` 2, `worker` 10, `reader` 11,
  `researcher` 12, `reviewer` 13, `verifier` 14).
- `scripts/validate-patch.cjs` is **manifest-driven**: it reads that array, parses
  every listed file, compiles every `!!js` expression, and asserts each
  declaration appears in its own unit's file. A declaration in the wrong file
  fails the check by name.
- **Keep units decoupled.** The invariant and the deletion test live in
  `AGENTS.md` → "Decoupling"; the register of intentional cross-unit couplings is
  the "Intentional couplings" section below. Read both before adding a unit or
  a shared row.
- Presets are never duplicated or cross-imported: each row names its own subpath
  plugin (`dsh-subagent-preset-select/<id>`) and each `index.js` re-exports
  `@deepseek-ai/dsh-agent-preset`. Rows that must resemble a shipped preset are
  copied deliberately and validated; they are never coupled to another unit by a
  relative path.
- Every preset unit exports its own icon: add `"./<id>/icon": "./<id>/icon.svg"` to
  `exports` and keep the SVG transparent, 36×36, and free of text/scripts. The
  Plugins page draws that icon on the component row, so the preset rows stay
  distinguishable; `scripts/validate-patch.cjs` fails when one is missing. The
  `pool` unit also exports `./pool/icon`; the package-root (`preset-label/`) row
  uses the bundle icon `./icon` instead of a per-unit one.
- `!!js` expressions must be **position-independent**: do not resolve anything
  relative to the patch file. Ask `pluginPackages` by package name instead (see
  above), and keep the fallback a valid config value.

To add a **preset**, touch its own unit plus the manifest and the check:

1. `mkdir <id>/` with `index.js` (`export { default } from '@deepseek-ai/dsh-agent-preset'`),
   `locale/{en,zh}.json`, and `preset.patch.yml` inserting the `preset-<id>` row
   named `<package>/<id>`.
2. Add `"./<id>"` and `"./<id>/locale/*.json"` to `exports`, `"<id>"` to `files`,
   and `"./<id>/preset.patch.yml"` to `dsh.bundle.patch` at its load position.
3. Add the id to the expected declarations in `scripts/validate-patch.cjs`. Make it
   assignable only if it mounts `tool-subagent-control`: list it in
   `<profile>/lead-presets.json`, or replace the spawn row's `allowedAgentPresets`
   line with a literal through a bundle override (README → "Change the assignable
   preset pool").
4. Decide whether it is an internal role: teammate presets belong in
   `roster-filter/cordis.patch.yml` `hidden` (the validator pins that list to the
   declared presets minus `lead`), and `README.md` / `README-zh.md` table.
5. `npm run validate`.

To add a **host/tool row**, create its unit folder with a `cordis.patch.yml`, list
that file in `dsh.bundle.patch` (and the folder in `files`/`exports` when the row
names a subpath), and teach `scripts/validate-patch.cjs` the new declaration. Other
units are not edited.

To add a **skill**, ship a `SKILL.md` directory inside the owning unit and point
that unit's `skill-filesystem` row at it the same way the `lead` row finds the
shipped `dsh-doc` skill: by package name through `pluginPackages`, never by a path
relative to the patch file.

### Intentional couplings

Register every intentional cross-unit coupling here when it lands, with its
failure mode and mitigation; do not add one silently. Current list:

- `lead` copies the shipped `standard` composition (DSH has no preset
  inheritance). Failure mode: a DSH release that renames or adds preset rows
  makes `lead` drift; mitigation: the compatibility checklist in
  `docs/Knowledge/dsh-upgrade-compatibility-check.md`, and
  `scripts/validate-patch.cjs` pins the row shape and the intentional deltas.
- The assignable-pool contract: `allowedAgentPresets` may name only presets that
  mount `tool-subagent-control` (so `minimal` is excluded; a preset without it
  could neither be reached nor answer). `pool/format.js` is the canonical rule
  set and `scripts/validate-preset-pool.cjs` / `validate-patch.cjs` pin the
  inline copies.
- `preset-label` reads the shipped `subagentCatalog` / `agentPreset` /
  `subagentTiming` projections and the live `uiSession:sessionStatus` map,
  registers its own `presetSelectTurnOutcome`, `presetSelectTaskReport`,
  `presetSelectTaskReportTool`, and `presetSelectCapabilities` summary
  projections on `sessionProjections`, registers an activity on the shipped
  `sessionPanelActivities` service, and fills the `subagents` key of the shipped
  `conversation.session.panel.activity.item.details` slot (an unoccupied key, so
  it replaces no UI). The capability projection registers after activation
  because `compositionInventory()` waits on the Loader. Failure mode: a shipped
  projection or slot change removes the preset labels silently; mitigation:
  `scripts/validate-client.cjs` and the UI runbook
  `docs/acceptance/lead-check.md`; details in
  `docs/Knowledge/dsh-session-panel-activities.md`.
- `task-report/format.js` is the single schema/normalizer for the teammate
  `task_report` tool and the Host `presetSelectTaskReport` projection;
  `capabilities/index.js` is the shared capability derivation for `pool/tool.js`
  (`preset_pool list`/`set`) and `preset-label/index.js`
  (`presetSelectCapabilities`). Both are pure modules with no DSH service
  imports; failure mode: a shape or package-name drift in the shared module
  affects both the tool/list report and the panel; mitigation:
  `scripts/validate-task-report.cjs`, `scripts/validate-capabilities.cjs`,
  `scripts/validate-pool-tool.cjs`, and `scripts/validate-client.cjs`.
- `pool` writes `<profile>/lead-presets.json`: it replaces the file while it
  still matches the seeded hash, and once the user edits it only appends shipped
  defaults the sidecar's `knownIds` does not know and the user has not mentioned
  (never rewriting existing entries), keeping a `.bak` before any rewrite or
  merge. Its `preset_pool` tool writes the same file on the agent's behalf and
  leaves the sidecar untouched; its `preset_visibility` tool writes
  `<profile>/subagent-only-presets.json`, which `roster-filter` reads and seeds.
  Failure modes: `docs/Knowledge/dsh-plugin-profile-writes.md`;
  `scripts/validate-pool-seed.cjs` and `validate-pool-tool.cjs`.
- `roster-filter` temporarily couples to DSH's Remote dispatch: it defines an own
  `remoteExportList` property on the real `agentPresets` service instance (the
  implementation behind `agentPresets/list`), so the new-session picker and the
  Settings roster hide this bundle's internal role presets (user list
  `<profile>/subagent-only-presets.json`, seeded with the five defaults when
  missing; a valid array replaces them completely). The coupling relies on the
  gateway resolving the method per call (`Reflect.get(callReceiver,
  implementation)`); if that changes, the filter silently stops hiding (the roles
  reappear in the pickers) rather than breaking mounts, and the unit can be
  deleted when DSH adds a declaration field (`docs/upstream/preset-visibility.md`).
  Details: `docs/Knowledge/dsh-preset-roster-filter.md`; checks:
  `scripts/validate-roster-filter.cjs`.

### Localization

- The plugin name is English in every locale; localize descriptions in
  `locale/*.json` and `<preset>/locale/*.json`.
- `meta.detail` names `docs/DETAIL.md` / `docs/DETAIL.zh.md` (the Overview tab:
  user-facing, one or two screens); the READMEs are the full manual. Keep both
  the README pair and the Detail pair in sync. Relative image destinations
  resolve beside the document that references them, so README screenshots live
  in `assets/` and Overview figures live in `docs/`, all shipped through
  `package.json` `files`.
- Keep the bilingual pairs consistent with the project skill
  `.agents/skills/bilingual-sync/SKILL.md`: `README.md` ↔ `README-zh.md` (both
  committed) and `AGENTS.md` → `docs/Agents-zh.md` (local reading mirror,
  git-ignored — never commit it).
- Preset roster cards show the declaration strings as-is — DSH does not localize
  user-authored preset metadata (upstream discussion
  [#3610](https://github.com/deepseek-ai/deepseek-harness/discussions/3610)), so
  roster descriptions are written bilingually.

### Chinese terminology

Chinese docs use these fixed terms; they came out of repeated review corrections:

| English / UI label | Chinese | Notes |
| --- | --- | --- |
| preset | 预设 | first mention may read 预设（preset）; later只用「预设」 |
| preset pool | 可指派的预设池 | not「预设集合」 |
| Agent preset (Settings) | Agent 预设 | the entry is 「设置 → Agent 预设」, never「智能体预设」 |
| Plugins / Add plugin | 插件 / 添加插件 | exact UI labels |
| Creator mode (`cordis`) | 创造模式 | only for the `cordis` preset; keep the id in backticks |
| bundle | bundle | keep the English word; explain as「插件包」on first use if needed |
| license line | 「本项目采用 [MIT](LICENSE) 许可证。」 | do not translate "MIT — see LICENSE" literally |
| Lead / Worker / Reader / `agent_preset` / tool ids | keep as-is | never translate preset ids or tool names |

Punctuation: use full-width punctuation in Chinese prose, never a dash as a verb
("MIT——见…"), and keep Latin terms in backticks or plain ASCII.

### Documentation checklist

Before handing a README change over, check:

- Sections in this order: two-paragraph intro (Lead + teammates), Lead vs
  `standard`, assignable preset pool, installation, usage, contributing, license.
  No agent-team collaboration claims. Rollback lives in the release notes
  (`docs/releases/<version>.md`), not in the README.
- Lead vs `standard` names all additions (`allowedAgentPresets`, the persona
  routing lines, `preset_pool`, and `preset_visibility`), the deliberate
  differences (no `tool-cordis`, the Office compatibility row), and the copy
  caveat; the table repeats that.
- Installation lists the UI path first (插件 → 添加插件, npm name / GitHub
  address / local path) and the CLI second.
- Examples use `@latest`; a pinned example version matches the current release.
- Both languages have the same heading sequence and satisfy the terminology
  table above.
- `docs/DETAIL.md` ↔ `docs/DETAIL.zh.md` keep matching headings, the lead,
  Features/Usage/Limits/License, and no install commands, raw HTML, relative
  links, or developer material.

### Installing your build

- Plugin Manager: `install_bundle` with this repository root as the target, then
  toggle the bundle off/on after editing the patch, locales, or subpath modules
  (HMR does not watch bundle files).
- CLI: `dsh plugin --profile <profile> add <path-to-repo-or-tgz>`.
- A released version installs from the `.tgz` attached to the GitHub release.
- Git dependency: `dsh plugin --profile <profile> add github:sogeisetsu/subagent-preset-select#<tag>` (or the full `git+https://` spec). Both the tarball and a Git install are packed with `package.json` `files`, so the installed tree is the same lean set; a Git install additionally clones the repository.

## Finding and reporting problems

- Issues are tracked in **GitHub Discussions**. Search first, upvote an existing
  thread, then add evidence: DSH version, profile, exact steps, and the relevant
  tool output.
- If the cause is DSH itself (preset roster, plugin page, tool schema), report it
  upstream in [deepseek-ai/deepseek-harness discussions](https://github.com/deepseek-ai/deepseek-harness/discussions);
  if it is this bundle, use this repository's discussions.

## Releasing

1. Pick the digit per [`AGENTS.md`](AGENTS.md) → Versioning (MAJOR only for an
   incompatible change to the public API listed there), then rename the
   `## [未发布]` section of [`CHANGELOG.md`](CHANGELOG.md) to `[x.y.z] - YYYY-MM-DD`
   and bump `version` in `package.json`.
2. Merge the release branch into `main` and push.
3. Run `npm run release:assets` (defaults to `verification/release/v<version>/`).
   It packs the tarball, builds the `.zip`, writes `SHA256SUMS.txt`, and prints
   the file list for the release-note tree. Attach:
   - `dsh-subagent-preset-select-<version>.tgz` — the installable package;
   - `dsh-subagent-preset-select-<version>.zip` — the same files for browsing;
   - `SHA256SUMS.txt` — checksums for both.
4. Release notes live in `docs/releases/<version>.md`, bilingual, starting from
   `docs/releases/TEMPLATE.md`, and scoped to the installed package (see
   "Release-note scope" below). The bundled-files tree is mandatory.
5. Publish to npm: the release triggers `.github/workflows/publish.yml`, which checks
   out the tag, strips `private`, validates, and runs `npm publish --access public`.
   Manual run: `gh workflow run publish.yml -f tag=v<version>`.

### Release-note scope

Release notes describe only changes a user of the installed package can notice:

- **include**: preset declarations, tool/persona changes, locale text, the README
  and `meta.detail` content that ships in the package, `files`/packaging, peer and
  `engines` requirements, install or upgrade steps;
- **exclude**: repository-internal work — `AGENTS.md`, `CONTRIBUTING.md`,
  `CHANGELOG.md`, `docs/` that is not shipped (verification, acceptance, this
  template), `scripts/`, `.github/`, CI workflows, git layout, test fixtures.

`CHANGELOG.md` keeps the full record; the release notes are its filtered,
user-facing subset. A change with no shipped effect (for example a docs-only
correction) stays in `## [未发布]` and ships with the next version that has
user-visible changes — it does not get its own release.

Every release note must include a **bundled files** section: a fenced `text` tree
of the actual tarball, depth 1–2, each entry commented with its purpose, and
directories compressed with `{a,b}` so the tree stays within two levels. Generate
it from `npm pack --dry-run --json` or `tar -tzf` on the built archive; never write
it by hand.

Install instructions must be explicit, not a bare list of package names. Spell out
the DeepSeek Harness UI path first — **Plugins → Add plugin**, paste the npm package
name (`dsh-subagent-preset-select@<version>`), enable it, then choose **Lead** in
**Settings → Agent preset** (a top-level Settings entry) — followed by the CLI,
release tarball, Git, and local-checkout alternatives.

### npm authentication

- **Bootstrap (done, v1.2.2 only)**: a granular npm token published the first
  version. The version after the OIDC switch (v1.3.0) was published through
  Trusted Publishing, so the token is revoked and the `NPM_TOKEN` secret removed.
- **Steady state**: the Trusted Publisher is configured on npmjs.com for
  `sogeisetsu/subagent-preset-select` + workflow `publish.yml` with the `npm
  publish` permission. Configure it in the npm web UI with 2FA: `npm trust
  github …` is rejected for tokens that bypass 2FA (`403 … may not perform this
  action`), so the CLI cannot substitute for the UI.
- The workflow pins npm `11.21.3`; `npm@12.2.3` did not trigger the OIDC exchange
  here (`ENEEDAUTH`). It also must **not** pass `registry-url` to
  `actions/setup-node`: that writes `_authToken=${NODE_AUTH_TOKEN}` and injects
  `github.token` as the token, which shadows the OIDC exchange. `--provenance` is
  passed explicitly; trusted publishing from a public repository attaches
  provenance automatically.
- The first publish after creating a trust validates it — npm keeps the config in
  `Pending validation` until a successful OIDC publish, with a deadline in the UI.

## License

MIT — see [`LICENSE`](LICENSE). By contributing you agree your work is licensed
under these terms.
