# Contributing

Thanks for your interest in `dsh-subagent-preset-select`! This is a small,
configuration-only bundle for **DeepSeek Harness (DSH)** — the plugin is the
repository root, there is no build step, and most contributions touch the patch,
the Agent presets, their localized docs, and the verification scripts.

- Read [`AGENTS.md`](AGENTS.md) first: it records the repository conventions that
  both humans and coding agents follow.
- Behavior and install/rollback steps live in [`README.md`](README.md) /
  [`README.zh.md`](README.zh.md); the acceptance run is in
  [`docs/verification.md`](docs/verification.md).

## Environment

- **DSH 0.2.2-rc.5 Desktop** is the supported runtime. Say which DSH version you
  used when reporting behavior.
- **Node.js >= 22.15** for the validation script (`node --version`). No other
  toolchain is required.
- Windows: if `pwsh` or `git` fails with `windows-acl workspace grant failed`,
  repair the workspace permissions with the DSH `diagnose-windows-sandbox-acl`
  skill before retrying.

## Repository layout

| Path | Purpose |
| --- | --- |
| `lead/`, `worker/`, `reader/` | one capability unit per preset: its subpath plugin, its `locale/`, and its `preset.patch.yml` declaration |
| `locale/{en,zh}.json` | bundle card text and the per-language `meta.detail` |
| `scripts/validate-patch.cjs` | offline structural check of the patch |
| `scripts/scan-sessions.cjs` | host-side acceptance evidence from DSH session logs |
| `docs/` | verification report and acceptance runbook |
| `AGENTS.md` | conventions for coding agents |

## Setup and checks

```sh
npm install       # installs js-yaml for the validator (devDependency only)
npm run validate  # parses the patch and compiles every !!js expression
```

There is no test suite: the validator plus a manual acceptance run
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
  rows; a bare `tool-subagent` / `delegation` id in a profile patch hits the
  wrong row.
- Keep `lead` a faithful copy of the shipped `standard` plugin list; the only
  intentional config change is `allowedAgentPresets`.
- Rows are **subpath plugins** because the Plugins page derives each row's title
  and description from its module specifier; keep the matching
  `<preset>/locale/{en,zh}.json` pair when you add or rename a row.
- `!!js` expressions are evaluated against the loading plugin's context, not the
  process environment. To locate an installed DSH package, ask the Host's
  `pluginPackages` service (`ctx.get('pluginPackages').packageOf(name, baseUrl)`):
  it routes an installation package to its installed directory by package name,
  so moving a patch file cannot change the answer. Keep a non-throwing fallback
  that is a valid config value.

### Localization

- The plugin name is English in every locale; localize descriptions in
  `locale/*.json` and `<preset>/locale/*.json`.
- `meta.detail` names the README of that language (`README.md`,
  `README.zh.md`); keep both READMEs in sync.
- Preset roster cards show the declaration strings as-is — DSH does not localize
  user-authored preset metadata (upstream discussion
  [#3610](https://github.com/deepseek-ai/deepseek-harness/discussions/3610)), so
  roster descriptions are written bilingually.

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

1. Rename the `## [未发布]` section of [`CHANGELOG.md`](CHANGELOG.md) to `[x.y.z] - YYYY-MM-DD`, then bump `version` in `package.json`.
2. Merge the release branch into `main` and push.
3. Build the package (`npm pack`) and attach to the `v<version>` release:
   - `dsh-subagent-preset-select-<version>.tgz` — the installable package;
   - `dsh-subagent-preset-select-<version>.zip` — the same files for browsing;
   - `SHA256SUMS.txt` — checksums for both.
4. Release notes are bilingual (中文 + English), based on `docs/releases/<version>.md`.

## License

MIT — see [`LICENSE`](LICENSE). By contributing you agree your work is licensed
under these terms.
