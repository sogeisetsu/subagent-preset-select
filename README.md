[<kbd>中文</kbd>](README.zh.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

Adds the **Lead** preset — it breaks the rule that a subagent only inherits its
parent's preset: when Lead runs as the root agent, its `subagent` tool takes an
`agent_preset` parameter and can assign a different preset to each child.

Two teammate presets ship with it: the writable **Worker** and the read-only
**Reader**.

Requires **DSH 0.2.2-rc.5 Desktop** (DeepSeek Harness).

## Lead vs `standard`

**`lead` changes one thing in the `standard` preset**: its `subagent` tool can
assign a different preset to each child. Everything else — persona, instructions,
tools, skills, and markets — is identical to `standard`. Think of it as an
**enhanced `standard` that can pick a preset for every subagent**.

| | `standard` (built-in) | `lead` (this bundle) |
|---|---|---|
| child preset | inherits the parent's preset | chosen per child via `agent_preset` |
| `agent_preset` values | — | `worker`, `reader`, `cordis` (configurable) |
| everything else | the standard composition | identical to `standard` |
| use it for | default sessions | sessions that delegate with a chosen preset |

## Assignable preset pool

| Preset | Edits files | Runs commands | Use it for |
|---|---|---|---|
| `worker` | yes | yes | delegated implementation, tests, and reviews |
| `reader` | no | no | read-only investigation and reporting |
| `cordis` (Creator mode) | yes | yes | a child that develops plugins in Creator mode |

The pool comes from the `allowedAgentPresets` field in the `lead` declaration; a
preset must appear there to be assignable. Add or remove entries to **change the
assignable preset pool**.

## Installation

### DeepSeek Harness UI (recommended)

1. Open **Plugins** in the sidebar and click **Add plugin**.
2. Paste one of these and confirm:
   - npm: `dsh-subagent-preset-select@latest` — or pin a version, e.g.
     `dsh-subagent-preset-select@1.3.0`.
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
- “Assign a subagent that does not inherit context, in Creator mode, to develop a
  plugin for what we just discussed.”

The lead calls `subagent` with `agent_preset`:

```json
{ "prompt": "…", "agent_preset": "worker" }
```

Omit `agent_preset` and the child inherits the parent's preset.

### Change the assignable preset pool

Two things are needed: **declare** your custom preset, then **override** the
`lead` declaration with a bundle that adds its `id` to `allowedAgentPresets`.

#### 1. Declare a custom preset

A preset is an `@deepseek-ai/dsh-agent-preset` declaration. Its `config` requires
`id` (lowercase letters, digits, and hyphens) and `plugins` (which may be empty);
`name`, `description`, and `order` are optional:

```yaml
- insert:
    - id: preset-my-reviewer
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: my-reviewer
        name: My reviewer
        plugins: []
```

#### 2. Override the `lead` declaration with a bundle

In DSH's patch rules, an override **replaces the whole `config`** — it is never
deep-merged. So the bundle must carry the complete `preset-lead` declaration and
change only the allowlist line. Copy it first:

```sh
cp lead/preset.patch.yml ../my-lead-extended/cordis.patch.yml
```

(For an installed package, copy
`<profile>/node_modules/dsh-subagent-preset-select/lead/preset.patch.yml`.)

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

In `cordis.patch.yml`, change the allowlist line and add the custom preset's
declaration to the same `insert` list:

```yaml
allowedAgentPresets: [worker, reader, cordis, my-reviewer]
```

Then install that directory from **Plugins → Add plugin**. A declaration with the
same id overrides this bundle's `preset-lead`, so it takes effect in the next new
conversation. Keep this bundle installed; it still provides `worker`, `reader`, and
`cordis`.

## Contributing

Development, repository layout, and the offline checks are covered in
[CONTRIBUTING.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/CONTRIBUTING.md).

## License

MIT — see [LICENSE](LICENSE). © 2026 sogeisetsu
