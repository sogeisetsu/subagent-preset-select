# subagent-preset-select

A configuration-only bundle for **DeepSeek Harness (DSH) 0.4.0-rc.1 or newer**
(`engines.dsh`, no upper bound). The repository root is the installable package;
there is no build step.

- Verified on **`0.4.0-rc.1`** and **`0.4.0-rc.2`** Desktop. The verified list
  lives in [`docs/verified-dsh.json`](docs/verified-dsh.json) (the floor is
  `package.json` `engines.dsh`); `npm run validate` fails when AGENTS.md, the
  READMEs, CONTRIBUTING.md, or the verification reports disagree with it.
- This file is hard rules plus routing. Details live in
  [`CONTRIBUTING.md`](CONTRIBUTING.md) and
  [`docs/Knowledge/`](docs/Knowledge/README.md); link them instead of copying
  them back here.

## Commands

```sh
npm install                  # js-yaml (runtime capability parsing + validators) + zod (Host half)
npm run validate             # all offline checks; CI runs this on every push/PR
npm run validate:<name>      # one check: project-skill, patch, preset-pool, capabilities,
                             # task-report, client, pool-seed, pool-tool, roster-filter,
                             # changelog, agents-doc
node scripts/scan-sessions.cjs <encoded-workspace-dir>   # Node >= 22.15, DSH_HOME set;
                             # writes machine evidence (git-ignored) to verification/raw/
npm run doctor:paths         # lists Windows delete-pending entries; exit 1 when found
pwsh -NoProfile -File scripts/find-handle-holder.ps1 -Path <path>   # names the holder;
                             # run outside the sandbox (danger-full-access)
npm pack --dry-run --json    # must list runtime files only (package.json files)
```

- `npm run validate` needs no DSH runtime once `npm install` ran; inside a
  DSH-launched shell it falls back to the profile's `js-yaml` when `node_modules`
  is absent. There is no linter, formatter, typecheck, or test framework beyond
  these validators.
- Releasing, packaging, release notes, and Trusted Publishing: see
  [`CONTRIBUTING.md`](CONTRIBUTING.md) → Releasing and npm authentication. Pick
  the release digit per [Versioning](#versioning); `npm run release:assets`
  builds the assets under `verification/release/v<version>/`.
- The Desktop profile installs this bundle from the npm registry, not from a
  `link:` to this checkout: edits here are not live until a reinstall from this
  repository root or a new publish. A registry→checkout switch can leave a
  Junction — see
  [`windows-delete-pending-paths.md`](docs/Knowledge/windows-delete-pending-paths.md).

## Architecture

| Unit | Role | Detail owner |
| --- | --- | --- |
| `lead/`, `worker/`, `reader/`, `researcher/`, `reviewer/`, `verifier/` | one preset each: subpath plugin, `preset.patch.yml`, `locale/`, `icon.svg` | [`CONTRIBUTING.md`](CONTRIBUTING.md) → Capability units; [`dsh-agent-presets.md`](docs/Knowledge/dsh-agent-presets.md) |
| `pool/` | seeds/upgrades `<profile>/lead-presets.json`; registers `preset_pool` and `preset_visibility`; reports derived capabilities | [`dsh-plugin-profile-writes.md`](docs/Knowledge/dsh-plugin-profile-writes.md) |
| `roster-filter/` | hides the five internal role presets from `agentPresets/list` using `<profile>/subagent-only-presets.json` | [`dsh-preset-roster-filter.md`](docs/Knowledge/dsh-preset-roster-filter.md) |
| `task-report/` | teammate `task_report` tool and its shared schema/renderer | [`dsh-session-panel-activities.md`](docs/Knowledge/dsh-session-panel-activities.md) |
| `capabilities/` | shared capability derivation from active composition rows and `tool-fs` config | [`dsh-agent-presets.md`](docs/Knowledge/dsh-agent-presets.md) |
| `preset-label/` | browser artifact plus Host projections `presetSelectTurnOutcome`, `presetSelectTaskReport`, `presetSelectTaskReportTool`, `presetSelectCapabilities`; Session-panel section `subagent-presets`; capability badges and the compact/stale/missing report status in the `subagents` hover card | [`dsh-session-panel-activities.md`](docs/Knowledge/dsh-session-panel-activities.md), [`dsh-browser-artifact.md`](docs/Knowledge/dsh-browser-artifact.md) |
| `scripts/` | validators, triage, session scanner, release assets | `package.json` scripts |

- The unit folders, patch files, `exports`/`files`/`dsh.bundle.patch`, and how to
  add a preset / host row / skill are in [`CONTRIBUTING.md`](CONTRIBUTING.md) →
  "Capability units and patch files".
- `lead` copies the shipped `standard` composition (27 rows on 0.4.0-rc.1/rc.2)
  minus `tool-cordis`, plus the pre-0.2.3 Office compatibility row and the
  `tool-preset-pool` row (28 rows), and the intentional spawn/persona edits. Keep
  it faithful — `scripts/validate-patch.cjs` pins the shape and the intentional
  deltas.
- `allowedAgentPresets` may name only presets that mount `tool-subagent-control`.
  The five teammate presets and `cordis` mount it; `minimal` does not, so it is
  excluded; no teammate mounts a delegation tool.
- `subagent_fork` inherits the parent preset on DSH 0.4.0: the fork provider has
  `agentPreset: false` and `inheritsParentContext: true`, so the fork row must
  not configure `agentPreset`/`allowedAgentPresets`; see
  [`dsh-agent-presets.md`](docs/Knowledge/dsh-agent-presets.md) ("Fork children
  keep the parent preset").
- `<profile>/lead-presets.json` feeds both the `agent_preset` enum and the persona
  routing lines. Its contract, fallback, merge and sidecar rules are owned by
  [`dsh-agent-presets.md`](docs/Knowledge/dsh-agent-presets.md) ("The assignable
  pool file") and
  [`dsh-plugin-profile-writes.md`](docs/Knowledge/dsh-plugin-profile-writes.md);
  read them before touching `pool/` or the `lead` patch.
- `roster-filter` is a selection-surface layer, not a Host permission:
  programmatic root selection still works — see
  [`dsh-preset-roster-filter.md`](docs/Knowledge/dsh-preset-roster-filter.md).

## Decoupling

- One capability per unit: its folder, its patch row, `locale/`, icon. A unit
  reaches DSH only through its own Loader row and public Host/Client services —
  never through another unit's file, helper module, or a global it writes.
- Patches stay insert-only. A feature that would rewrite another unit's row or
  shipped markup becomes a documented limitation or an upstream request under
  `docs/upstream/`.
- Deletion test: "what breaks if this unit is deleted?" must answer "only that
  feature". Every intentional coupling is registered in
  [`CONTRIBUTING.md`](CONTRIBUTING.md) → "Intentional couplings"; do not add one
  silently.

## Git workflow

- Never develop on `main`: create a topic branch from `main`
  (`git switch -c <type>/<slug>`) before the first edit and make every edit there.
- Commit once per small section, not once per task. Every commit updates
  `CHANGELOG.md` `## [未发布]` (write it per the instructions at the top of that
  file).
- Merge, then push: when the branch is complete and verified, merge it into
  `main` with `--no-ff` and push `main` only after the merge. Create the next
  topic branch before the next edit. Never force-push; never `git reset --hard`.
- Commit messages: `type(scope): summary`, repository Git identity.

## Versioning

SemVer `MAJOR.MINOR.PATCH`; release tags are `v<version>`. The newest released
heading in `CHANGELOG.md` must equal `package.json` `version` —
`scripts/validate-changelog.cjs` checks it.

### What the public API is

A change is breaking when it alters anything a user or a downstream bundle can
depend on today:

1. the package name, or an `exports` subpath (`"."`, `./client`, `./lead`,
   `./worker`, `./reader`, `./researcher`, `./reviewer`, `./verifier`,
   `./task-report`, `./roster-filter`, `./pool`, `./pool/tool`, `./pool/format`, `./icon`,
   `./<id>/icon`, `./pool/icon`, `./roster-filter/icon`,
   `./locale/*.json`, `./<id>/locale/*.json`, `./pool/locale/*.json`);
2. a preset id (`lead`, `worker`, `reader`, `researcher`, `reviewer`, `verifier`),
   a row id (`preset-lead`, `preset-worker`, `preset-reader`,
   `preset-researcher`, `preset-reviewer`, `preset-verifier`, `preset-label`,
   `preset-pool`, `preset-roster-filter`), or the rule that the package-root
   row's `name` equals the package name;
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
   the capability line in that group hover card; and the preset line,
   capability badges, and latest report block (a status line with stale/missing
   markers plus a capped short summary, not full report details) this bundle adds
   to each shipped
   `subagents` row's hover card through the
   `conversation.session.panel.activity.item.details` entry keyed `subagents`;
7. the documented workflow: install paths, "a preset binds at session start",
   rollback steps;
8. the `<profile>/subagent-only-presets.json` contract — file name, profile
   location, JSON-array shape, valid-array replacement of the default hidden
   list (empty = show all), default seed and the five-id fallback;
9. the `preset_pool` and `preset_visibility` tool names and action contracts,
   including the `preset_pool` output's optional `capabilities` field.

### Picking the digit

| Digit | Use when | In this repository |
| --- | --- | --- |
| MAJOR | any item above changes incompatibly | renaming or removing a preset id, row id, package name, or export subpath; changing the `lead-presets.json` shape, name, location, or default-pool semantics; raising the `engines.dsh` floor; dropping a shipped feature |
| MINOR | new capability, and every documented use still works | a new preset, tool row, skill mount, or UI element in an existing slot; a new optional `lead-presets.json` field; a user-editable list; widening the DSH range; pool-file seeding |
| PATCH | a fix, with no new behavior | validation fixes; shipped locale, `description`, or README copy; `scripts/`; CI; a `files` trim that removes nothing documented |
| none | nothing shipped changes | AGENTS / CONTRIBUTING / CHANGELOG / `docs`-only edits — they stay in `## [未发布]` and ride the next release (CONTRIBUTING → Releasing) |

A MAJOR release must carry a migration section in its release notes; a MINOR
release must not make anyone edit config; a PATCH must not make anyone notice.

### Release-number rules

- One version per release, chosen when the release is cut — not one bump per
  commit; never skip a number to "look bigger".
- MAJOR resets minor and patch to `0`; MINOR resets patch to `0`. A published
  version is immutable: bump instead
  ([`npm-publishing.md`](docs/Knowledge/npm-publishing.md)).
- Pre-releases are only for DSH-coupled previews (`x.y.z-rc.N`), published with a
  dist-tag other than `latest`.
- `package.json` `version`, the tag `v<version>`, the release title, and the
  `## [x.y.z] - YYYY-MM-DD` heading must agree. npm `latest` follows the newest
  non-prerelease.
- Raising `engines.dsh` is MAJOR; widening or lowering never is. Keep
  `engines.dsh` and the `@deepseek-ai/dsh-agent-preset` peer range in step.
- When in doubt: "does a documented use stop working or need an edit?" Yes →
  MAJOR. Adds something → MINOR. Otherwise → PATCH.

## Conventions

- Patches are insert-only; never patch `preset-standard`; never target the bare
  `tool-subagent` / `tool-subagent-control` ids from a profile patch; do not
  reintroduce the removed workflow/delegation rows. `!!js` context and rules:
  [`dsh-loader-patch-js.md`](docs/Knowledge/dsh-loader-patch-js.md).
- After a DSH update run
  [`dsh-upgrade-compatibility-check.md`](docs/Knowledge/dsh-upgrade-compatibility-check.md)
  and update every "verified on" statement (the validator names whichever files
  still disagree with `docs/verified-dsh.json`).
- Bilingual: [`README.md`](README.md) ↔ [`README-zh.md`](README-zh.md) and
  [`docs/DETAIL.md`](docs/DETAIL.md) ↔
  [`docs/DETAIL.zh.md`](docs/DETAIL.zh.md) are both committed; `AGENTS.md` →
  `docs/Agents-zh.md` is a local-only mirror (git-ignored). Use the
  `bilingual-sync` skill
  (`.agents/skills/bilingual-sync/SKILL.md`); the terminology table is in
  CONTRIBUTING.
- README and release copy: no `<...>` placeholders (npm strips them even in code
  spans); the Chinese README stays `README-zh.md` (hyphen); component titles stay
  English; `meta.detail` names `docs/DETAIL.md` / `docs/DETAIL.zh.md` (the
  user-facing Overview tab), not the READMEs. Shipped README/locale/detail copy
  changes are a PATCH. Details: CONTRIBUTING → Localization, Release-note scope;
  [`npm-publishing.md`](docs/Knowledge/npm-publishing.md).
- `package.json` `files` stays runtime-only. `verification/raw/` is
  machine-specific and git-ignored: never commit it.
- Line endings: LF in every text file except `*.ps1` / `*.bat` / `*.cmd`
  (`.gitattributes`).
- Evidence first: acceptance claims cite real tool output; the curated summary
  goes to `docs/verification.md` / `docs/verification.zh.md`, runbooks to
  `docs/acceptance/`.
- Delete temporary files (scratch scripts, caches, install-test dirs, staged
  release assets) when they no longer serve a cited verification report.

## Knowledge base

- Durable facts go to one short file under `docs/Knowledge/` (fact, why it
  matters, evidence/re-check), indexed in
  [`docs/Knowledge/README.md`](docs/Knowledge/README.md). Extend an existing file
  instead of opening a near-duplicate. Repository-only; never shipped.
- If the fact is also a hard rule, state the rule here and link the knowledge
  file for the background.

## Upstream submissions

- `deepseek-ai/deepseek-harness` accepts no external PRs; bugs and ideas go to
  GitHub Discussions. There is no `SECURITY.md` yet.
- Search existing discussions first; prefer adding evidence to a thread with the
  same root cause. Load the `external-submission` skill before posting; disclose
  AI assistance; redact local paths, usernames, session-log bodies, and secrets.
- Recorded submissions and drafts live in [`docs/upstream/`](docs/upstream/)
  (#13191 delete-pending watcher comment, #15411 catalog-row preset, #15412
  per-preset schema descriptions, #15234 visibility flag comment).

## Environment and gotchas

- Env names only — `DSH_HOME`, `DSH_PROFILE`, `DSH_PROFILE_DIR`, `DSH_INSTALL_DIR`,
  `DSH_NODE_EXECUTABLE` — never hard-code their values.
- A preset binds at session start (`agent-preset/locked`): verify preset changes
  in a new session. `lead` mounts no `tool-cordis`, so only the `cordis` preset
  sees `cordis_inspect_*`; `cordis_inspect_query` does not forward its optional
  `input`.
- Reload semantics: `<profile>/lead-presets.json` and
  `<profile>/subagent-only-presets.json` are read when the bundle mounts — toggle
  the bundle off/on (or restart), then use a new session. A browser-artifact edit
  needs a full Desktop quit and reopen (HMR does not reload the client half;
  toggling reloads only the Host half).
- The installed DSH tree is one asar archive: `read` works inside it, `grep` /
  `glob` fail, and it holds published output only; use `cordis_inspect_*` for
  runtime facts —
  [`dsh-installed-checkout-asar.md`](docs/Knowledge/dsh-installed-checkout-asar.md).
- Windows traps (delete-pending paths, link→registry Junction, sandbox npm-cache
  quirks, ACL repair): see
  [`windows-delete-pending-paths.md`](docs/Knowledge/windows-delete-pending-paths.md)
  and [`CONTRIBUTING.md`](CONTRIBUTING.md) → Environment.
- `git push` may fail with Windows schannel/TLS errors: retry once, or use
  `git -c credential.helper='!gh auth git-credential' push` (CONTRIBUTING →
  Environment).
- Linked worktrees live under `.agents/worktrees/<type>/<slug>` (git-ignored); a
  branch checked out in a worktree cannot be checked out twice (CONTRIBUTING →
  Environment).

## More instructions

Only this file is auto-loaded; read the relevant source before a task that
depends on it:

| Task | Read first |
| --- | --- |
| Change a shipped file (patch, locale, preset, tool, icon) | [`CONTRIBUTING.md`](CONTRIBUTING.md) |
| DSH contract, host trap, publishing rule | [`docs/Knowledge/README.md`](docs/Knowledge/README.md) and its topic file |
| UI / runtime acceptance | [`docs/acceptance/lead-check.md`](docs/acceptance/lead-check.md), [`docs/acceptance/preset-pool-check.md`](docs/acceptance/preset-pool-check.md), [`docs/acceptance/roster-filter-check.md`](docs/acceptance/roster-filter-check.md) |
| Cut a release | [`CONTRIBUTING.md`](CONTRIBUTING.md) → Releasing; [`docs/releases/TEMPLATE.md`](docs/releases/TEMPLATE.md) |
| Report a bug upstream | `external-submission` skill; [`docs/upstream/`](docs/upstream/) |
| Sync bilingual docs | `.agents/skills/bilingual-sync/SKILL.md` |
| DSH upgrade | [`docs/Knowledge/dsh-upgrade-compatibility-check.md`](docs/Knowledge/dsh-upgrade-compatibility-check.md) |
| Verified DSH runtimes | [`docs/verified-dsh.json`](docs/verified-dsh.json); [`docs/verification.md`](docs/verification.md) |

## Do not

- Do not hand-edit profile files under `<dshHome>/profiles/<profile>/`
  (`package.json`, `cordis.patch.yml`); use `plugin_manager`.
- Do not patch or overwrite the shipped `preset-standard` declaration; do not
  target the bare `tool-subagent` / `tool-subagent-control` ids from a profile
  patch.
- Do not edit the installed copy under `<profile>/node_modules/<name>/`; updates
  replace it. Change the checkout and reinstall, or ship a bundle override.
- Do not commit `verification/raw/` or other machine-specific evidence.
- Do not `git reset --hard` or force-push.
