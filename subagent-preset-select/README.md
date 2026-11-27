[<kbd>中文</kbd>](docs/README-ZH.md)

# @local/dsh-subagent-preset-select

A configuration-only workspace bundle for **DSH 0.2.2-rc.5 Desktop**: it lets the
lead agent pick a different Agent preset for each spawned subagent.

## What it adds

Three Agent presets, declared as `@deepseek-ai/dsh-agent-preset` rows:

| Preset id | Composition | Purpose |
|---|---|---|
| `lead` | the shipped `standard` plugin list, verbatim, with one change | the root agent: it keeps the full standard toolset and its `subagent` tool exposes an `agent_preset` parameter with `worker`, `reader`, and `cordis` in the enum |
| `worker` | persona, instructions, shell, `tool-fs` (writable), `tool-fs-search`, `tool-subagent-control`, compaction | writable teammate for delegated implementation, review, or research |
| `reader` | persona, instructions, `tool-fs` (`write: false`, `edit: false`), `tool-fs-search`, `tool-subagent-control`, compaction | read-only investigator |

The only difference from a shipped `standard` composition is the spawn delegation
row:

```yaml
- id: tool-subagent
  config:
    provider: spawn
    toolName: subagent
    modelSelection: true
    modelDiscovery: true
    allowedAgentPresets: [worker, reader, cordis]
```

`allowedAgentPresets` is the deployment-owned allowlist that
`@deepseek-ai/dsh-tool-subagent` turns into the model-visible `agent_preset`
enum. Omitting the parameter keeps the child on the parent's current preset
revision, so inheritance still works. The shipped `standard` declaration, the
`agent-preset-registry` row, and every other official bundle layer are not
patched: this bundle only inserts new declarations.

Both teammate presets mount `@deepseek-ai/dsh-tool-subagent-control`, so a child
started with them keeps `send_message`, `list_agents`, and `wait_agent`.
Neither mounts a delegation tool, so the default delegation depth of 1 remains
the effective cap.

## Install

Install it from the workspace with the Plugin Manager (`install_bundle` with this
directory as the target), then choose **Lead** as the new-session default in
**Settings → General → Agent preset**. New sessions then start with the `lead`
preset; existing sessions keep the preset they started with.

## Rollback

- set the new-session default back to **Standard** in **Settings → General →
  Agent preset**, and
- remove or disable this bundle in the Plugin Manager.

`standard` itself is never overwritten, so no shipped definition has to be
restored.

## Requirements and limits

- The `agent_preset` parameter exists only when a preset mounted this tool with
  `allowedAgentPresets`; sessions started on the shipped `standard` preset keep
  the plain `subagent` schema.
- Preset selection happens when a child starts. A missing or unloadable preset id
  returns an errored tool result and starts no child.
- Presets are not security sandboxes; they decide composed tools and prompts.
- Changing a preset's declaration takes effect for agents created afterwards; an
  existing session cannot switch preset after its first turn.
