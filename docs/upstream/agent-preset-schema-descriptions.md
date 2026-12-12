# Upstream draft: tell the parent agent what each assignable preset is for

Discussion draft for `deepseek-ai/deepseek-harness` (Discussions only — the
repository does not accept external pull requests). Not shipped with the bundle;
this file is repository-internal.

> Submitted 2026-12-12 to Ideas: https://github.com/deepseek-ai/deepseek-harness/discussions/15412

## Summary

`subagent`'s `agent_preset` parameter tells the model **that** it may choose a
child preset and **which ids exist** (via `enum`), but nothing about **what each
preset does**. The capability information already exists — every preset
declaration carries `config.description` — yet the parent agent never sees it, so
a model composing children with different presets is choosing by name alone.

## Current state (DSH 0.2.2-rc.5)

- `@deepseek-ai/dsh-tool-subagent` turns the row's `allowedAgentPresets`
  (`string[]`) into the parameter schema:

  ```json
  {
    "type": "string",
    "enum": ["worker", "reader", "cordis"],
    "description": "Agent preset for this child. Omit to inherit the parent agent's current preset."
  }
  ```

  That description is generated, not configurable from the row config.
- `@deepseek-ai/dsh-agent-preset-registry` already holds the missing data:
  `list()` returns rows built from each record's `config.description`
  (`{ id, name, description?, ... }`), and the Settings roster renders them. But
  `list()` is **async**.
- `!!js` values in a patch are evaluated **synchronously** during config
  resolution, so a bundle cannot call `list()` to build prompt text or a schema.

## Why a bundle cannot fix it cleanly

- Hard-coding "worker can write, reader is read-only" in a prompt is wrong as soon
  as a user changes the pool: `lead-presets.json` is profile state, and ids such
  as `my-reviewer` carry no built-in meaning.
- The bundle-side variant (`dsh-subagent-preset-select` 1.5.3) lets the pool file
  carry a `note` per id and appends those notes to the Lead persona. It works, but
  (a) the user has to duplicate the know-how into the pool file, (b) it only
  reaches one preset's prompt, and (c) it is capped in size and reach.
- The parameter description itself cannot be replaced by a bundle, so no bundle
  can surface per-preset descriptions to every consumer.

## Proposal (either is enough)

1. **Schema-level (preferred).** Build the `agent_preset` schema from the registry
   at tool-schema time (per agent start, where the data is available anyway):

   ```json
   {
     "oneOf": [
       { "const": "worker", "description": "A writable teammate …" },
       { "const": "reader", "description": "A read-only investigator …" }
     ],
     "description": "Optional child preset. Omit to inherit."
   }
   ```

   Validation keeps the same id set; only the model-visible guidance changes.
2. **Config-level (smaller).** Let the spawn tool row override the parameter
   description (`agentPresetDescription` or similar), so a bundle can at least
   state the rule it enforces — still without per-preset text.

Option 1 fixes every bundle that exposes a per-child preset choice and keeps the
text in sync with the pool automatically.

## Evidence

- Tool schema recorded from a real Session request header
  (`subagentTool.parameters.properties.agent_preset`): the enum from the row's
  config plus the fixed one-line description.
- `dsh-agent-preset-registry/lib/index.js`: `async list()` maps
  `record.config.description` into its rows; `remoteExportList()` reuses it.
- Patch semantics: `!!js` expressions are evaluated with
  `with (ctx) { return eval(expr) }` during synchronous config resolution.

## AI-assistance disclosure

Drafted with AI assistance while building the bundle named above; the analysis
was done against the installed 0.2.2-rc.5 sources and a captured session log. No
local paths, session ids, or credentials are included.
