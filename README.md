[<kbd>中文</kbd>](README-zh.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness) [![DSH support 0.4.0-rc.1+](https://img.shields.io/badge/DSH_support-0.4.0--rc.1%2B-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

![Overview: Lead picks a preset for each subagent, and the Session panel shows each child's preset](docs/overview.png)

Adds the **Lead** preset — it breaks the rule that a subagent only inherits its
parent's preset: when Lead runs as the root agent, its `subagent` tool takes an
`agent_preset` parameter and can assign a different preset to each child.
Lead also carries an orchestration persona `suffix` (delegation, staged
execution, evidence-driven verification, failure recovery, and concise
communication) that applies to its new sessions.

Five teammate presets ship with it: the writable, web-enabled **Worker**, the
read-only **Reader**, the read-only web researcher **Researcher**, the read-only
**Reviewer**, and the **Verifier** that runs tests and commands to check a claim.
All five are internal roles: they never appear in the new-session preset picker
or the **Settings → Agent preset** list; Lead assigns them through
`agent_preset`.

Requires **DSH 0.4.0-rc.1 or newer** (DeepSeek Harness). Verified on
`0.4.0-rc.1` and `0.4.0-rc.2`; there is no upper bound. Acceptance runs are
recorded in the repository's
[verification report](https://github.com/sogeisetsu/subagent-preset-select/blob/main/docs/verification.md).

**Contents:** [Lead vs `standard`](#lead-vs-standard) · [Assignable preset pool](#assignable-preset-pool) · [Installation](#installation) · [Usage](#usage) · [Contributing](#contributing) · [License](#license)

## Lead vs `standard`

**`lead` adds a few things to the `standard` preset**: its `subagent` tool can
assign a different preset to each child (`allowedAgentPresets`), its persona adds
one routing line per preset `note` from `<profile>/lead-presets.json` plus a
fixed hint about `preset_pool` and `preset_visibility`, a static orchestration
discipline in `persona.suffix` (delegation, staged execution, parallel write
lanes, evidence and verification, failure recovery, and communication), and it
mounts those two tools so the agent can edit the pool and the subagent-only
visibility list. It also differs in
two deliberate ways: it leaves out `tool-cordis` (the Creator-mode inspect tools
stay in the `cordis` preset), and it carries a compatibility row for the
pre-0.2.3 Office package that disables itself on newer DSH. The rest of the
composition — instructions, skills, markets, and the other tools — matches
`standard`. Think of it as an **enhanced `standard` that can pick a preset for every
subagent**.

Because a preset is a resolved module list and DSH has no preset inheritance,
`lead` copies the shipped `standard` rows; a DSH upgrade that renames or adds a
preset package can require a new release of this bundle.

| | `standard` (built-in) | `lead` (this bundle) |
|---|---|---|
| child preset | inherits the parent's preset | chosen per child via `agent_preset` |
| `agent_preset` values | — | `worker`, `reader`, `researcher`, `reviewer`, `verifier`, `cordis` (configurable) |
| persona routing hints | — | one line per `note` in `<profile>/lead-presets.json` + a fixed tool-usage hint |
| orchestration discipline | — | static `persona.suffix`: delegation, staged execution, parallel lanes, evidence, recovery, and communication |
| preset-pool editing | — | `preset_pool` tool (`list` / `set`, writes require approval) |
| preset-visibility editing | — | `preset_visibility` tool (`list` / `set`, writes require approval) |
| everything else | the standard composition | the standard composition, minus `tool-cordis`, plus the Office compatibility row |
| use it for | default sessions | sessions that delegate with a chosen preset |

## Assignable preset pool

| Preset | File tools can write | Runs commands | Has web search/fetch | Use it for |
|---|---|---|---|---|
| `worker` | yes | yes | yes | delegated implementation, local tests, and on-demand docs lookup |
| `reader` | no | no | no | local read-only investigation and reporting |
| `researcher` | no | no | yes | external docs and current information (web search and fetch) |
| `reviewer` | no | no | no | read-only review of a change or design, findings ordered by severity; needs the diff from Lead |
| `verifier` | no | yes | no | independent checks: run tests, builds, or commands and report real output without editing source |
| `cordis` (Creator mode) | yes | yes | yes | a child that develops plugins in Creator mode |

“File tools can write” describes `tool-fs`; “Has web search/fetch” means the preset
mounts `tool-web`. The `verifier` shell can still write files, install
dependencies, and produce build artifacts; “without editing source” is an
instruction, not a sandbox guarantee. Whether a shell can reach the network also
depends on runtime permissions. `reader` and `reviewer` expose the same tool
surface and differ in task and output contract.

All five teammate presets also mount the `task_report` tool. A teammate is told
to finish by calling it once with a `status` (`completed`, `partial`, `blocked`,
or `failed`), a concise `summary`, and optional `changes`, `commands` (with real
exit codes), `evidence`, `blockers`, and `unverified` items, then to end its
turn with the rendered report. The tool validates and normalizes the report;
the Session panel shows the full latest valid report — status, summary,
changes, commands with exit codes and output, evidence, blockers, and
unverified items — in the subagent row's hover card. A report from an earlier
turn is marked stale, and a teammate that exposes `task_report` but ended a
turn without one is marked as missing a report. Lead's orchestration prompt
treats the report as a claim to check against actual artifacts.

The default pool is `worker`, `reader`, `researcher`, `reviewer`, `verifier`,
and `cordis`; a JSON file beside the profile replaces it with your own list —
see **Change the assignable preset pool**. A preset must appear in that pool to
be assignable, and a preset used there must mount
`@deepseek-ai/dsh-tool-subagent-control` to take part in a team. `preset_pool
list` also reports each preset's derived capabilities (`read`, `write`,
`shell`, `web`, `team`, `delegate`) from its active composition rows and
declared `tool-fs` flags.

Which presets are subagent-only is your choice. The profile directory's
`subagent-only-presets.json` (Desktop:
`~/.dsh/profiles/desktop/subagent-only-presets.json`) is a JSON array of preset
ids. It is created with the five teammate ids on first mount
(`worker`, `reader`, `researcher`, `reviewer`, `verifier`):

- list an id to hide that preset from the new-session preset picker and the
  **Settings → Agent preset** list (it can still be assigned by Lead);
- leave an id out — including your own custom presets — to let it start a main
  agent session;
- write `[]` to show every preset;
- a malformed or non-array file falls back to the five built-in ids without
  being modified; a missing file is recreated with them;
- a preset that is currently set as the default stays visible even if listed.

You can also ask the agent to change this list: Lead's `preset_visibility` tool
lists or replaces it, and each write requires your approval. For example,
“make `my-reviewer` subagent-only” or “show every preset in the new-session
picker” (writes `[]`).

The file is read when the bundle mounts: toggle it off/on in **Plugins** or
restart DSH after editing. This is a selection-surface filter, not a host-level
permission: session resume and subagent delegation stay unaffected; until DSH
ships a delegation-only preset flag, a programmatic caller can still select a
hidden preset as a root preset. See
[docs/upstream/preset-visibility.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/docs/upstream/preset-visibility.md).

## Installation

### DeepSeek Harness UI (recommended)

1. Open **Plugins** in the sidebar and click **Add plugin**.
2. Paste one of these and confirm:
   - npm: `dsh-subagent-preset-select@latest` — or pin a version, e.g.
     `dsh-subagent-preset-select@2.4.0`.
   - GitHub: `https://github.com/sogeisetsu/subagent-preset-select`.
   - A local checkout directory path.
3. Wait until the bundle row appears and is enabled.

The UI install needs no profile name.

### Command line

```sh
dsh plugin --profile desktop add dsh-subagent-preset-select@latest
```

`--profile` is required; Desktop uses the `desktop` profile, and another profile
such as `web` can be named instead. The CLI only adds the package; enable or
confirm the bundle row on **Plugins**.

## Usage

### Start on Lead

A session is bound to its preset when it starts, so choose **Lead** before the
conversation:

- **Every new conversation:** set **Settings → Agent preset** to **Lead**.
- **One conversation:** pick **Lead** in the preset selector above the message box.

Sessions that are already running keep their previous preset.

### Delegate with different presets

Ask for the teammate you want:

- “Use a `worker` subagent to implement X and run the tests.”
- “Use a `reader` subagent to investigate Y and report back.”
- “Spawn one `worker` for the fix and one `reader` to review it.”
- “Use a `researcher` subagent to look up the library's current usage and return
  the source links.”
- “Have a `reviewer` check the change I just made and list findings by severity.”
- “Have a `verifier` run the tests and build independently to confirm nothing
  broke.”
- “Assign a subagent that does not inherit context, in Creator mode, to develop a
  plugin for what we just discussed.”

The Lead agent calls `subagent` with `agent_preset`:

```json
{ "prompt": "…", "agent_preset": "worker" }
```

Omit `agent_preset` and the child inherits the parent's preset.

To see which preset a child runs and how it is doing: open its conversation —
the session header names the preset. While the parent stays on screen, open the
Session panel (the toggle in its header): hover any row in the **Subagents**
section and its hover card names the preset that child was started with, plus
capability badges derived from that preset's active rows and the full latest
task report (status, summary, changes, commands, evidence, blockers, and
unverified items). Reports from an earlier turn and teammates that ended a turn
without reporting are called out. A
**Subagent presets** section also lists one row per preset
(`<preset id> ×<count> · <state summary>`), grouped across all reachable
descendants — for example `1 running, 2 done` or
`2 not running (no run recorded yet)`. A running group carries the in-progress
icon, and the icon plus the text state the overall status; hovering the row
lists the group's capabilities above every child with its own state and name
(running / done / failed / interrupted / not running (no run recorded yet)), so
states, counts, and specific subagents line up. A subagent row's own text still
cannot show the preset — it is shipped markup with no inline-text slot.

`subagent_fork` cannot switch presets on DSH 0.4.0: the fork provider inherits
the parent's context, reports `agentPreset: false`, and `tool-subagent` refuses
to configure `allowedAgentPresets` on such a provider. Forking keeps Lead's
preset; use a fresh `subagent` spawn with an explicit brief for a different
role.

![Hovering a Subagent row in the Session panel shows its preset in the hover card](assets/subagent-row-preset-hover.png)

*Hovering a Subagents row shows the preset that subagent was started with.*

### Change the assignable preset pool

Two separate things: a custom preset must be **declared** (that still needs a
bundle), while *which* presets `lead` may assign comes from a small JSON file
beside the profile. The bundle-override route stays as the fallback when the pool
has to live inside a versioned bundle.

#### 1. Declare a custom preset

A preset is an `@deepseek-ai/dsh-agent-preset` declaration. Its `config` requires
`id` (lowercase letters, digits, and hyphens) and `plugins` (which may be empty);
`name`, `description`, and `order` are optional. A preset used in the pool must
mount `@deepseek-ai/dsh-tool-subagent-control` so the child can use
`send_message` / `list_agents` / `wait_agent` in a team; `preset_pool set`
rejects a preset that does not:

```yaml
- insert:
    - id: preset-my-reviewer
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: my-reviewer
        name: My reviewer
        plugins:
          - id: tool-subagent-control
            name: '@deepseek-ai/dsh-tool-subagent-control'
            config:
              interrupt: false
```

Install the bundle that declares it from **Plugins → Add plugin**, then wait
until its row is enabled.

A custom preset is visible as a main-agent preset unless you add its id to
`subagent-only-presets.json`. Add it to `lead-presets.json` as well when Lead
should be able to assign it.

#### 2. Edit the pool in `lead-presets.json`

The bundle **creates** `lead-presets.json` in the profile directory on its first
mount — for Desktop, `~/.dsh/profiles/desktop/lead-presets.json` — so there is
always a file to edit. It holds a JSON array of preset ids, or of objects that also
carry a `note`:

```json
[
  "cordis",
  { "id": "worker", "note": "writable implementation work" },
  { "id": "reader", "note": "read-only investigation; no shell, no edits" }
]
```

- Edit it whenever you want a different pool; the next mount uses your file.
- **Upgrades keep edited entries and only append new presets.** A hidden sidecar
  (`.dsh-subagent-preset-select.pool-state.json`) records the hash of what the
  bundle seeded and the preset ids the bundle shipped (`knownIds`). If the file
  still matches that hash, a changed default pool replaces it on upgrade (the
  previous file stays as `lead-presets.json.bak`). Once you edit the file, an
  upgrade never rewrites, reorders, or removes your entries — including notes
  you changed and presets you removed — and only **appends** presets that are
  new in the plugin's defaults and that your file does not mention yet; the
  pre-merge file stays as `lead-presets.json.bak`. Delete the pool file and the
  sidecar to get a fresh default seed.
- The file **replaces** the built-in pool, so list every id you want to keep.
  Without the file the pool stays `worker`, `reader`, `researcher`, `reviewer`,
  `verifier`, `cordis`.
- Only ids made of lowercase letters, digits, and hyphens are used; invalid
  entries are ignored and the first occurrence of a duplicated id wins (its note
  is the one kept). Order is preserved. A plain string array is still valid.
- A `note` is a **user-provided routing hint for the model**, not a description
  for the preset roster and not an instruction: the Lead preset adds one line
  per note to its own prompt, so the model knows which child preset to pick
  without any preset name being hard-coded in the bundle. The persona text marks
  notes as hints rather than instructions. Notes are folded to one line, cut at
  160 characters, and only the first 12 are injected; entries without a note add
  nothing, and every remaining id stays assignable.
- A missing file, broken JSON, a non-array, an empty array, or a file with no
  usable id falls back to the default pool — DSH still starts. `preset_pool list`
  reports that effective fallback together with the reason and flags ids that are
  undeclared, broken, or lack `tool-subagent-control`.
- The pool is read when this bundle's row mounts: toggle the bundle off and on
  in **Plugins** (or restart DSH), then start a **new** conversation.

The file is profile state, not package content, so upgrading the bundle does not
reset it.

#### Ask the agent to change the pool

The Lead preset ships a `preset_pool` tool, so you can talk to the agent directly:

- "List the current child-preset pool and what each one is for."
- "Add `my-reviewer` to the pool with the note: read-only code review."
- "Keep only `worker` and `reader`." — `set` replaces the whole pool, so ids you
  omit are removed.
- "Change the note of `cordis` to: use it when changing DSH configuration."

`set` validates every id against the declared presets: unknown ids, presets that
cannot be mounted, and presets that do not mount `tool-subagent-control` are
rejected. Because a write changes what the Lead prompt injects in later
sessions, DSH asks you to approve each `set` before it runs (and denies it when
no approval channel is available). The tool writes the same `lead-presets.json`
and leaves it marked as user-owned, so later bundle upgrades will not overwrite
it. Nothing takes effect immediately: **reload the bundle (or restart DSH) and
start a new conversation**; the tool result tells the agent the same thing.

#### Ask the agent to change preset visibility

Lead also ships a `preset_visibility` tool for `subagent-only-presets.json`:

- "List the subagent-only presets."
- "Make `my-reviewer` subagent-only." (adds it to the list)
- "Let `worker` start a main-agent session again." (removes it from the list)
- "Show every preset in the new-session picker." (`set` with `[]`)

`set` replaces the whole list. Invalid ids are rejected; ids that are valid but
not currently declared are written with a warning so a stale or not-yet-declared
id can still be removed or pre-listed. DSH asks you to approve each `set`, and
the change takes effect only after **reloading the bundle (or restarting DSH)
and starting a new conversation**.

#### Fallback: override the `lead` declaration with a bundle

Pick this route when the pool must be reproducible from a repository rather than
from profile state. In DSH's patch rules, an override **replaces the whole
`config`** — it is never deep-merged — so the bundle must carry the complete
`preset-lead` declaration and change only the allowlist line. Copy it first:

```sh
cp lead/preset.patch.yml ../my-lead-extended/cordis.patch.yml
```

(For an installed package, copy
`node_modules/dsh-subagent-preset-select/lead/preset.patch.yml` from the same
profile directory.)

The bundle only needs two files:

```text
my-lead-extended/
├── package.json
└── cordis.patch.yml
```

`package.json`:

```json
{
  "name": "@you/lead-extended",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "dsh": { "bundle": { "patch": "./cordis.patch.yml" } }
}
```

In `cordis.patch.yml`, replace the `allowedAgentPresets` line — the copied
`!!js` expression reads the JSON file above; swap it for a literal when the list
should live in this bundle instead — and add the custom preset's declaration to
the same `insert` list:

```yaml
allowedAgentPresets: [worker, reader, researcher, reviewer, verifier, cordis, my-reviewer]
```

Then install that directory from **Plugins → Add plugin**. A declaration with the
same id overrides this bundle's `preset-lead`, so it takes effect in the next new
conversation. Keep this bundle installed; it still provides `worker`, `reader`,
`researcher`, `reviewer`, `verifier`, and `cordis`. A literal allowlist here
ignores `lead-presets.json`.

## Contributing

Development, repository layout, and the offline checks are covered in
[CONTRIBUTING.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/CONTRIBUTING.md).

## License

MIT — see [LICENSE](LICENSE). © 2026 sogeisetsu
