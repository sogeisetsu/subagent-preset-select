# Knowledge base

Durable facts learned while developing this bundle: DSH contracts that are not
obvious from the code, host-level traps, and publishing rules. Each file is a
short reference — the fact, why it matters, the evidence, and how to re-check it.
`AGENTS.md` → "Knowledge base" says when to add one.

Repository-only: `docs/` is not shipped in the npm package (`package.json` `files`).

| File | Answers |
| --- | --- |
| [`dsh-loader-patch-js.md`](dsh-loader-patch-js.md) | What `!!js` really evaluates against (`ctx`, `baseUrl`, `process`), and what a patch row may safely do |
| [`dsh-browser-artifact.md`](dsh-browser-artifact.md) | How a bundle ships a browser unit (`dsh.client`, `exports["./client"]`, the package-name row, slots) and why a restart is required |
| [`dsh-subagent-catalog-ui.md`](dsh-subagent-catalog-ui.md) | The subagent catalog popup: projection shapes, row fields, the one footer slot, and why per-row display needs upstream |
| [`dsh-session-panel-activities.md`](dsh-session-panel-activities.md) | Where the subagent catalog went in 0.2.2-rc.3+, the `sessionPanelActivities` contract, item statuses, real child states, and the task-report/capability projections behind the hover badges |
| [`dsh-subagent-messaging.md`](dsh-subagent-messaging.md) | `ctx.subagents.sendMessage`/`namesOf`/`resolveName`, delivery semantics, and the feasibility of auto-delivering `task_report` to the parent |
| [`dsh-agent-presets.md`](dsh-agent-presets.md) | Preset declaration, `config.order`, binding at session start, `allowedAgentPresets`, the `tool-subagent-control` requirement, the 0.4.0 standard composition changes, why fork keeps the parent preset, and derived capabilities |
| [`dsh-plugin-profile-writes.md`](dsh-plugin-profile-writes.md) | How a bundle seeds a user-editable profile file, and when it may update it (sidecar hash, `.bak`, failure handling) |
| [`dsh-preset-roster-filter.md`](dsh-preset-roster-filter.md) | How the bundle hides user-listed subagent-only presets from the human pickers by wrapping only `agentPresets/list`'s `remoteExportList` on the service instance |
| [`windows-delete-pending-paths.md`](windows-delete-pending-paths.md) | Unopenable-but-present paths after a delete, the link→registry Junction, and the diagnostics in `scripts/` |
| [`npm-publishing.md`](npm-publishing.md) | Trusted Publishing via GitHub Actions, how npm mangles README text, and how to verify a release without a stale local cache |
| [`dsh-plugin-engines.md`](dsh-plugin-engines.md) | `engines.dsh` is the install/activation gate (peer is only the fallback), and why an upper bound blocks every user on a newer DSH |
| [`dsh-installed-checkout-asar.md`](dsh-installed-checkout-asar.md) | Why `grep`/`glob` fail on the installed DSH tree, what the asar archive does contain, and how to look inside it |
| [`dsh-upgrade-compatibility-check.md`](dsh-upgrade-compatibility-check.md) | How to check a DSH release for plugin compatibility (release delta, `standard` rows, package `src` diffs) and the 0.4.0-rc.2 result |

Adding a file: keep it under ~40 lines, put the date and the evidence command in
it, and add a row to the table above.
