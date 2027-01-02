# Subagent preset select

Lead gives each subagent its own preset: its `subagent` tool takes an
`agent_preset` parameter, so one child can edit and run commands, another can
research the web, and another can review or verify without inheriting the
parent's preset. Choose **Lead** in the new-session preset picker and delegate
to the teammate that fits the job.

![Overview: Lead picks a preset for each subagent, and the Session panel shows each child's preset](overview.png)

## Features

- **A preset per child.** Lead assigns Worker, Reader, Researcher, Reviewer,
  Verifier, or another preset in the assignable pool (the default pool also
  includes `cordis`); when `agent_preset` is omitted, the child inherits Lead's
  preset.
- **Five teammate presets with clear boundaries.**

  | Preset | Edits files | Runs commands | Web search and fetch | Best for |
  | --- | --- | --- | --- | --- |
  | Worker | yes | yes | yes | delegated implementation and local tests |
  | Reader | no | no | no | local read-only investigation and reporting |
  | Researcher | no | no | yes | external docs and current information |
  | Reviewer | no | no | no | read-only review of a change or design |
  | Verifier | no | yes | no | independent tests, builds, and checks |

  "Edits files" describes the file tools; the Verifier's shell can still write
  files, install dependencies, and produce build output. Reader and Reviewer
  expose the same tools and differ in their task and output contract.

- **Structured teammate reports.** Every teammate preset mounts `task_report`
  and is told to finish with it: status, summary, changes, commands with exit
  codes, evidence, blockers, and unverified items. The tool validates and
  formats the report; the Session panel's subagent hover card shows only the
  latest report's status and a short summary, flags a report from an earlier
  turn as stale, and flags a teammate that exposes `task_report` but ended a
  turn without reporting.
  Lead's prompt treats the report as a claim to verify.
- **Capability badges from what is mounted.** The panel shows each preset's
  derived capabilities (read, write, shell, web, team, delegate) from its active
  composition rows and `tool-fs` flags; `preset_pool list` reports the same
  information to the agent.
- **A pool and a visibility list you control.** The assignable pool and the
  subagent-only visibility list live in the profile directory; Lead's
  `preset_pool` and `preset_visibility` tools list or replace them with your
  approval.
- **Status at a glance.** The Session panel's **Subagent presets** section
  groups all reachable descendants by preset, with counts and state; hovering a
  **Subagents** row shows the preset that child was started with, its capability
  badges, and its latest task report; hovering a group row adds a capability
  line above the child states.

## Usage

1. Start on Lead: set **Settings → Agent preset** to **Lead** for every new
   conversation, or pick **Lead** in the preset selector above the message box
   for one conversation. Existing sessions keep their previous preset.
2. Ask for the teammate you want: "Use a worker subagent to implement X and run
   the tests," "Have a reviewer check the change and list findings by severity,"
   or "Have a verifier run the tests and build independently."
3. Watch the team: open the Session panel from the session header, read the
   **Subagent presets** groups, or hover a **Subagents** row for that child's
   preset and state.
4. Change the pool or visibility by asking Lead ("Keep only worker and reader"
   or "Make my-reviewer subagent-only") or by editing the JSON files in the
   profile directory. Then reload the bundle in **Plugins** (or restart DSH) and
   start a new conversation.

## Limits and notes

- A preset binds at session start: edits to the pool or visibility list take
  effect only after a bundle reload or DSH restart and a new conversation.
- The subagent-only list filters the new-session picker and the **Settings →
  Agent preset** list only; it is not a host-level permission, so session resume
  and programmatic root selection are unaffected.
- DSH has no preset inheritance: Lead copies the standard composition, so a DSH
  release that renames or adds preset rows can require a new release of this
  bundle.
- `subagent_fork` cannot switch presets on DSH 0.4.0: the fork provider inherits
  the parent context and does not support `agent_preset`; use a fresh `subagent`
  spawn with an explicit brief for another role.
- Pool and visibility writes through Lead require your approval and are denied
  when no approval channel is available.
- A missing, malformed, or empty pool file falls back to the default pool, and
  DSH still starts.

## License

MIT
