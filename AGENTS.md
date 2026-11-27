# subagent-preset-select

Workspace bundle for **DSH 0.2.2-rc.5 Desktop**: it lets the lead agent pass
`agent_preset` when calling `subagent`, so a child can run a different Agent
preset (`worker`, `reader`, `cordis`) than its parent. Installed into the
`desktop` profile via the Plugin Manager; see `subagent-preset-select/README.md`
for behavior, install and rollback.

## Commands

```sh
# Structural check of the bundle patch (parses YAML, compiles every !!js expression,
# asserts the three declarations). Uses the profile's js-yaml via DSH_PROFILE_DIR.
node scripts/validate-patch.cjs

# Host-side evidence: decode this workspace's zstd session logs under
# <dshHome>/sessions/<encoded-workspace>/ and write verification/raw/host-session-scan.json
node scripts/scan-sessions.cjs [encoded-workspace-dir]   # default matches this workspace
```

- `scan-sessions.cjs` needs Node >= 22.15 (zlib zstd); the `node` on PATH in DSH
  shells qualifies. Both scripts rely on env a DSH-launched shell already
  provides (`DSH_PROFILE_DIR`, `DSH_HOME`).
- There is no test framework, linter or CI; the two scripts are the checks that
  exist. Nothing is built.
- Install and reload are Plugin Manager operations, not shell steps:
  `install_bundle` with target `<repo>/subagent-preset-select`, and after editing
  the patch toggle `set_bundle` off/on (HMR does not watch bundle patch files).

## Architecture

- `subagent-preset-select/` is the installable bundle: `package.json` declares
  `dsh.bundle.patch` → `cordis.patch.yml`, plus `locale/*.json` and `icon.svg`.
- `cordis.patch.yml` inserts exactly three `@deepseek-ai/dsh-agent-preset`
  declarations and patches nothing else:
  - `lead` — a copy of the shipped `standard` plugin list (23 rows); its only
    intended change is `allowedAgentPresets: [worker, reader, cordis]` on the
    spawn `tool-subagent` row, which becomes the model-visible `agent_preset`
    enum.
  - `worker` / `reader` — minimal teammate presets; `reader` mounts `tool-fs`
    with `write: false, edit: false`. Neither mounts a delegation tool, both
    mount `tool-subagent-control`.
- The profile installs this directory as a `link:`, so file edits reach the
  profile at the next recomposition; preset declarations are eagerly activated,
  which is why the bundle toggle is the reload step.
- `verification/` holds the acceptance evidence: `LEAD-VERIFY.md` (script for a
  fresh lead session), `raw/` (session-produced outputs and the host scan),
  `lead-report.json` and `HOST-VERIFICATION.md`.
- `scripts/` holds the two checks listed above.

## Conventions

- Commits: `type(scope): summary`, e.g. `feat(subagent-preset): add lead preset`;
  work on a topic branch.
- Evidence first: acceptance claims cite real tool output, and both
  session-produced and host-side evidence land in `verification/raw/`.
- Keep the patch insert-only and keep `lead` a faithful copy of the shipped
  `standard` row; the only intentional config change is `allowedAgentPresets`
  (the `skill-filesystem` expression keeps the shipped resolution and only adds a
  non-throwing fallback).
- `!!js` values are evaluated against the loading plugin's context, where
  `baseUrl` is the declaring patch's base and `process.env` is not a reliable
  source. Resolve shipped packages with `createRequire(baseUrl)` exactly like the
  shipped presets, and keep a non-throwing fallback so a resolution failure
  cannot break the preset (see the `skill-filesystem` row).
- Display metadata lives in `locale/en.json` + `locale/zh.json`
  (`meta.title`, `meta.description`, `meta.detail`). `meta.detail` points at the
  README for that UI language: `README.md` (en) or `docs/README-ZH.md` (zh), so
  Plugin Manager picks the document from the Harness UI language. The two READMEs
  cross-link with the `<kbd>English</kbd>` / `<kbd>中文</kbd>` switch at the top.

## Environment and gotchas

- Env names only: `DSH_HOME`, `DSH_PROFILE`, `DSH_PROFILE_DIR`, `DSH_INSTALL_DIR`,
  `DSH_NODE_EXECUTABLE`. Never hard-code their values.
- Available presets are `standard`, `ptc`, `minimal`, `cordis` (shipped) plus
  `lead`, `worker`, `reader` (this bundle). `minimal` has no
  `tool-subagent-control`, so it is a poor child preset.
- A preset is bound when an agent starts; a session cannot switch after its
  first turn (`agent-preset/locked`). Verify changes in a new session.
- `lead` inherits `standard` and does not mount `tool-cordis`, so only the
  `cordis` preset sees `cordis_inspect_*`. Verify lead's tool schema from its own
  definitions or from the session log.
- `cordis_inspect_query`'s optional `input` object is not forwarded in this
  harness (`"input" must be an object`); call provider methods without input.
- Session logs (`session.v4.jsonl.zstd`) are appended as separate zstd frames;
  decompress frame by frame (the scan script does).
- Windows: if `pwsh`/`git` fail with `windows-acl workspace grant failed`, run
  the repair script of the `diagnose-windows-sandbox-acl` skill first.

## Do not

- Do not hand-edit profile files under `<dshHome>/profiles/<profile>/`
  (`package.json`, `cordis.patch.yml`); use `plugin_manager`.
- Do not patch or overwrite the shipped `preset-standard` declaration, and do not
  target the bare `tool-subagent` / `delegation` ids from a profile patch.
- Do not `git reset --hard` or force-push, and do not delete `verification/raw/`.
