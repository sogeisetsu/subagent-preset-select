[<kbd>中文</kbd>](README.zh.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

A configuration-only bundle for **DSH 0.2.2-rc.5 Desktop**. It adds the **Lead** Agent
preset: when Lead runs as the root agent, its `subagent` tool takes an `agent_preset`
parameter, so each spawned subagent can run a different Agent preset (`worker`,
`reader`, `cordis`). Two teammate presets, **Worker** and **Reader**, ship alongside it.

## What it adds

Three Agent presets, declared as `@deepseek-ai/dsh-agent-preset` rows:

| Preset id | Composition | Purpose |
|---|---|---|
| `lead` | the shipped `standard` plugin list, verbatim, with one change | the root agent: it keeps the full standard toolset and its `subagent` tool exposes an `agent_preset` parameter with `worker`, `reader`, and `cordis` in the enum |
| `worker` | persona, instructions, shell, `tool-fs` (writable), `tool-fs-search`, `skill-filesystem` + `tool-skill`, `tool-subagent-control`, compaction | writable teammate for delegated implementation, review, or research |
| `reader` | persona, instructions, `tool-fs` (`write: false`, `edit: false`), `tool-fs-search`, `skill-filesystem` + `tool-skill`, `tool-subagent-control`, compaction | read-only investigator |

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
started with them keeps `send_message`, `list_agents`, and `wait_agent`. Only presets with that control row are offered in
`allowedAgentPresets`: a child sees only its own preset's tools, so a preset without
`tool-subagent-control` could neither be reached nor reply inside a team — the shipped
`minimal` preset is excluded for that reason.
Neither mounts a delegation tool, so the default delegation depth of 1 remains
the effective cap.

## Install

Install it with the Plugin Manager (`install_bundle` with this repository root as the target), then choose **Lead** as the new-session default in
**Settings → General → Agent preset**. New sessions then start with the `lead`
preset; existing sessions keep the preset they started with. The profile records
a `link:` dependency, so moving or renaming this directory requires reinstalling
the bundle. To install a released version, download the `.tgz` attached to the GitHub
release (`dsh-subagent-preset-select-<version>.tgz`) and add it with `dsh plugin --profile <profile> add <file>.tgz` (or Plugins → Add plugin).

From GitHub, add the repository itself as a Git dependency: `dsh plugin --profile <profile> add github:sogeisetsu/subagent-preset-select#v1.2.2` (pin a tag; the full `git+https://github.com/sogeisetsu/subagent-preset-select.git#v1.2.2` spec works too), or paste either address into Plugins → Add plugin.

From npm: `dsh plugin --profile <profile> add dsh-subagent-preset-select@<version>` (or paste the package name into Plugins → Add plugin).

All three install paths yield the same lean package: the tarball, a Git install, and the npm package are packed with `package.json` `files` (runtime files only); a Git install additionally clones the repository on the installing machine.

## Rollback

- set the new-session default back to **Standard** in **Settings → General →
  Agent preset**, and
- remove or disable this bundle in the Plugin Manager.

`standard` itself is never overwritten, so no shipped definition has to be
restored.

## Repository layout

| Path | Purpose |
|---|---|
| `lead/`, `worker/`, `reader/` | one capability unit per preset: its subpath plugin (`dsh-subagent-preset-select/<preset>`), its `locale/`, and its `preset.patch.yml` declaration |
| `locale/{en,zh}.json` | the bundle card text and `meta.detail` per UI language |
| `scripts/validate-patch.cjs` | offline structural check of the patch |
| `scripts/scan-sessions.cjs` | host-side acceptance evidence decoded from DSH session logs |
| `docs/verification.md` | acceptance report |
| `docs/acceptance/` | the new-session runbook and the machine report |
| `AGENTS.md` | instructions for coding agents |

## Development

```sh
npm install
npm run validate
```

`npm run validate` parses the patch with `js-yaml` and compiles every `!!js`
expression; CI runs it on every push and pull request. To regenerate the host-side
acceptance evidence, run `node scripts/scan-sessions.cjs <encoded-workspace-dir>`;
it writes `verification/raw/`, which is git-ignored.

## Requirements and limits

- The `agent_preset` parameter exists only when a preset mounted this tool with
  `allowedAgentPresets`; sessions started on the shipped `standard` preset keep
  the plain `subagent` schema.
- Preset selection happens when a child starts. A missing or unloadable preset id
  returns an errored tool result and starts no child.
- Presets are not security sandboxes; they decide composed tools and prompts.
- Changing a preset's declaration takes effect for agents created afterwards; an
  existing session cannot switch preset after its first turn.
- Each row is a subpath plugin that re-exports `@deepseek-ai/dsh-agent-preset`;
  the package declares that peer so a linked install resolves the import from the
  DSH installation.
