[<kbd>中文</kbd>](README.zh.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

Adds the **Lead** preset. It breaks the rule that a subagent only inherits its
parent's preset: **Lead** can assign a different preset to each subagent it
spawns. Two teammate presets, **Worker** (writable) and **Reader** (read-only),
ship with it as ready-to-use options.

Requires **DSH 0.2.2-rc.5 Desktop** (DeepSeek Harness).

## Features

- A child preset is chosen per subagent instead of inherited from the parent.
- `worker` and `reader` are ready to use; `cordis` is available for Cordis work.
- Teammates can be reached and can report back (`send_message` / `wait_agent`).

## Lead vs `standard`

| | `standard` (built-in) | `lead` (this bundle) |
|---|---|---|
| `subagent` tool | the child inherits the parent's preset | accepts `agent_preset` and starts the child on that preset |
| `agent_preset` values | — | `worker`, `reader`, `cordis` (configurable) |
| toolset | the standard composition | identical to `standard` |
| use it for | default sessions | sessions that delegate work with a chosen preset |

## Assignable presets

| Preset | Edits files | Runs commands | Use it for |
|---|---|---|---|
| `worker` | yes | yes | delegated implementation, tests, and reviews |
| `reader` | no | no | read-only investigation and reporting |
| `cordis` | yes | yes | a child that needs the Cordis inspection tools |

A preset must be listed in Lead's `allowedAgentPresets` to be assignable, and it
must mount `tool-subagent-control` to be reachable and able to answer.

## Custom presets

Any preset id listed in Lead's `allowedAgentPresets` can be assigned. To add your
own:

1. Note the `id` of your preset.
2. Mount `tool-subagent-control` in it if the child should answer the lead.
3. Add the id to the spawn row in `lead/preset.patch.yml`:

   ```yaml
   - id: tool-subagent
     config:
       provider: spawn
       toolName: subagent
       modelSelection: true
       modelDiscovery: true
       allowedAgentPresets: [worker, reader, cordis, my-reviewer]
   ```

4. Reload the bundle from **Plugins** and start a new conversation.

If you installed the published package, apply the same change through a
profile-level patch that overrides the `preset-lead` row. An override replaces the
complete config, so copy the full plugin list and change only that line.

## Installation

### DeepSeek Harness UI (recommended)

1. Open **Plugins** in the sidebar and click **Add plugin**.
2. Paste the npm package name `dsh-subagent-preset-select` or the GitHub address
   `https://github.com/sogeisetsu/subagent-preset-select`, then confirm.
3. Wait until the bundle row appears and is enabled.

The UI install needs no profile name. A local checkout installs the same way with
its directory path.

### Command line

```sh
dsh plugin --profile desktop add dsh-subagent-preset-select
```

`--profile` is required; on Desktop the profile is `desktop`. Add `@1.3.0` to pin a
version — `1.3.0` is only an example; use the version shown on npm or the Releases
page. The CLI only adds the package; enable or confirm the bundle row on
**Plugins**.

## Usage

### Start on Lead

A session is bound to its preset when it starts, so choose **Lead** before the
conversation:

- **Every new conversation:** set **Settings → Agent preset** to **Lead**.
- **One conversation:** pick **Lead** in the preset selector above the message box.

Sessions that are already running keep their previous preset.

### Delegate with a preset

Ask for the teammate you want:

- “Use a `worker` subagent to implement X and run the tests.”
- “Use a `reader` subagent to investigate Y and report back.”
- “Spawn one `worker` for the fix and one `reader` to review it.”

The lead calls `subagent` with `agent_preset`:

```json
{ "prompt": "…", "agent_preset": "worker" }
```

Omit `agent_preset` and the child inherits the parent's preset.

### Work as a team

Teammates keep `send_message`, `list_agents`, and `wait_agent`, so the lead can
reach a running child, wait for it, and receive its report. `worker` and `reader`
do not mount a delegation tool; the default delegation depth also stops a
`cordis` child from delegating further.

## Rollback

1. Set the new-conversation default back to **Standard** in
   **Settings → Agent preset**.
2. **Then** disable or remove the bundle in **Plugins**.

The built-in `standard` declaration is never overwritten.

## Contributing

Development, repository layout, and the offline checks are covered in
[CONTRIBUTING.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/CONTRIBUTING.md).

## License

MIT — see [LICENSE](LICENSE). © 2026 sogeisetsu
