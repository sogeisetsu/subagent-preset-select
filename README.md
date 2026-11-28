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
- `worker` and `reader` are ready to use; `cordis` (**Creator mode**) is available
  for Cordis-related work.

## Lead vs `standard`

**`lead` is the `standard` preset with one change**: its `subagent` tool can assign
a different preset to each child. Everything else — persona, instructions, tools,
skills, and markets — is identical to `standard`.

| | `standard` (built-in) | `lead` (this bundle) |
|---|---|---|
| child preset | inherits the parent's preset | chosen per child via `agent_preset` |
| `agent_preset` values | — | `worker`, `reader`, `cordis` (configurable) |
| everything else | the standard composition | identical to `standard` |
| use it for | default sessions | sessions that delegate with a chosen preset |

## Assignable presets

| Preset | Edits files | Runs commands | Use it for |
|---|---|---|---|
| `worker` | yes | yes | delegated implementation, tests, and reviews |
| `reader` | no | no | read-only investigation and reporting |
| `cordis` | yes | yes | a child that needs the Cordis inspection tools |

The list comes from the `allowedAgentPresets` field in the `lead` declaration; a
preset must appear there to be assignable.

## Custom presets

A preset is an `@deepseek-ai/dsh-agent-preset` declaration. Its `config` requires
`id` (lowercase letters, digits, and hyphens) and `plugins` (which may be empty);
`name`, `description`, and `order` are optional. A minimal declaration:

```yaml
- insert:
    - id: preset-my-reviewer
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: my-reviewer
        name: My reviewer
        plugins: []
```

To let Lead assign it, add its `id` to the allowlist on Lead's spawn row in
`lead/preset.patch.yml`:

```yaml
- id: tool-subagent
  config:
    provider: spawn
    toolName: subagent
    modelSelection: true
    modelDiscovery: true
    allowedAgentPresets: [worker, reader, cordis, my-reviewer]
```

Then reload the bundle from **Plugins** and start a new conversation.

How to apply that edit depends on your install:

- **From a checkout (recommended):** clone this repository, edit
  `lead/preset.patch.yml`, install the checkout from **Plugins → Add plugin** with
  its directory path, and keep your fork as the source of truth.
- **From the published package:** a profile-level patch can override the
  `preset-lead` row instead. An override replaces the complete `config`, so copy
  the whole plugin list and add your id; do not edit the copy under
  `node_modules`, because an update replaces it.

## Installation

### DeepSeek Harness UI (recommended)

1. Open **Plugins** in the sidebar and click **Add plugin**.
2. Paste one of these and confirm:
   - npm: `dsh-subagent-preset-select@latest` — or pin a version, e.g.
     `dsh-subagent-preset-select@1.3.0`. The unscoped name is globally unique on
     npm, so no publisher prefix is needed; a scoped fork uses
     `@your-name/dsh-subagent-preset-select`.
   - GitHub: `https://github.com/sogeisetsu/subagent-preset-select`.
   - A local checkout directory path.
3. Wait until the bundle row appears and is enabled.

The UI install needs no profile name.

### Command line

```sh
dsh plugin --profile desktop add dsh-subagent-preset-select@latest
```

`--profile` is required; Desktop boots the `desktop` profile
(`~/.dsh/profiles/desktop`), a normal profile alongside `web`. The CLI only adds
the package; enable or confirm the bundle row on **Plugins**.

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
