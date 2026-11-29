# Verification

The acceptance run for this bundle was done on **DSH 0.2.2-rc.5 Desktop**, profile
`desktop`, and produced the evidence summarized here. The raw artifacts stay out
of the repository (see `.gitignore`): `scripts/scan-sessions.cjs` writes them to
`verification/raw/`, and the curated runbook plus the session's own report live in
[`docs/acceptance/`](acceptance/).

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
