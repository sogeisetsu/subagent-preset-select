[<kbd>中文</kbd>](README.zh.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

Give every subagent its own Agent preset. With **Lead** as the root agent, the
`subagent` tool takes an `agent_preset` parameter, so a single session can spawn a
writable **Worker**, a read-only **Reader**, or the Cordis-aware `cordis` preset —
each child runs the composition you pick instead of inheriting one preset for all.

This is a configuration-only bundle for **DSH 0.2.2-rc.5 Desktop** (DeepSeek
Harness). Two teammate presets, **Worker** and **Reader**, ship alongside **Lead**.

## What you get

Three Agent presets declared as `@deepseek-ai/dsh-agent-preset` rows:

| Preset id | Tools | Use it for |
|---|---|---|
| `lead` | the shipped `standard` toolset; its `subagent` tool exposes `agent_preset` with `worker`, `reader`, and `cordis` in the enum | the root agent: it plans, delegates, and keeps the full standard capabilities |
| `worker` | persona, shell, writable `tool-fs`, search, skills, `tool-subagent-control`, compaction | a writable teammate for delegated implementation, review, or research |
| `reader` | persona, read-only `tool-fs` (`write: false`, `edit: false`), search, skills, `tool-subagent-control`, compaction | a read-only investigator; it cannot create, modify, or delete files |

The only difference between `lead` and the shipped `standard` composition is the spawn row:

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
enum. Omitting the parameter keeps the child on the parent's preset revision, so
inheritance still works.

Only presets that mount `tool-subagent-control` are offered: a child can use only
the tools its own preset declares, so a preset without that row would have no
`send_message`, `list_agents`, or `wait_agent` — inside a team it could neither be
reached nor answer. The shipped `minimal` preset is excluded for that reason. The
shipped `standard` declaration and every other official layer are not patched:
this bundle only inserts new declarations.

## Requirements

- DSH `0.2.2-rc.5` Desktop (`engines.dsh`: `>=0.2.2-rc.5 <0.3.0`).
- Node.js >= 22.15 only for the local validation script; installing and running
  the bundle needs no Node.

## Install

Pick one path; all of them install the same lean package, packed with
`package.json` `files`.

1. **Release tarball** — download `dsh-subagent-preset-select-<version>.tgz` from
   the GitHub release and run
   `dsh plugin --profile <profile> add <downloads>/dsh-subagent-preset-select-<version>.tgz`,
   or give its absolute path in **Plugins → Add plugin**.
2. **Git address** —
   `dsh plugin --profile <profile> add github:sogeisetsu/subagent-preset-select#v<version>`
   (pin a tag; the full `git+https://github.com/sogeisetsu/subagent-preset-select.git#v<version>`
   form works too), or paste either address into **Plugins → Add plugin**.
3. **npm** —
   `dsh plugin --profile <profile> add dsh-subagent-preset-select@<version>`,
   or paste the package name into **Plugins → Add plugin**.
4. **Local checkout** — install this repository root with the Plugin Manager
   (`install_bundle`); the profile records a `link:` dependency, so moving or
   renaming the directory requires reinstalling.

Then select the preset (see Usage).

## Usage

### 1. Start new sessions on `lead`

Open **Settings → General → Agent preset** and choose **Lead**. New sessions then
start with the `lead` preset. This choice is per session and is bound at start:
an existing session keeps the preset it started with and cannot switch mid-way.

Only the `lead` session has the `agent_preset` parameter — sessions started on the
shipped `standard` preset keep the plain `subagent` schema.

### 2. Let the lead delegate with a preset

Just tell the lead what kind of teammate you want, for example:

- “Use a `worker` subagent to implement X and run the tests.”
- “Use a `reader` subagent to investigate Y and report back.”
- “Spawn one `worker` for the fix and one `reader` to review it.”

The model calls the `subagent` tool with `agent_preset`; the payload shape is:

```json
{ "prompt": "…", "agent_preset": "worker" }
```

Omit `agent_preset` and the child inherits the parent's preset revision. `cordis`
is also selectable when the child needs the Cordis inspection tools.

### 3. Work as a team

The teammate presets mount `tool-subagent-control`, so the lead can reach a
running child with `send_message` and wait for it with `wait_agent`, and the child
can report back to the lead. `worker` and `reader` mount no delegation tool, so
the default delegation depth of 1 keeps them from spawning further subagents.

### 4. Pick the right preset

| You want… | Use |
|---|---|
| a child that can edit files and run tests | `worker` |
| a child that only reads and reports | `reader` |
| a child that inspects the running Host or Cordis registry | `cordis` |

Presets are not security sandboxes: they decide composed tools and prompts, not
permissions. A missing or unloadable preset id returns an errored tool result and
starts no child.

## Rollback

- Set the new-session default back to **Standard** in **Settings → General →
  Agent preset**, and
- remove or disable this bundle in the Plugin Manager.

`standard` itself is never overwritten, so no shipped definition has to be
restored.

## Repository layout

| Path | Purpose |
|---|---|
| `lead/`, `worker/`, `reader/` | one capability unit per preset: its subpath plugin, `locale/`, and `preset.patch.yml` declaration |
| `locale/{en,zh}.json` | the bundle card text and `meta.detail` per UI language |
| `scripts/validate-patch.cjs` | offline structural check of the patch files |
| `scripts/scan-sessions.cjs` | host-side acceptance evidence decoded from DSH session logs |
| `docs/` | acceptance report, this release's notes, and the capability-unit conventions |

## Development

```sh
npm install
npm run validate
```

`npm run validate` parses every patch file with `js-yaml` and compiles each
`!!js` expression; CI runs it on every push and pull request. To regenerate the
host-side acceptance evidence, run
`node scripts/scan-sessions.cjs <encoded-workspace-dir>`; it writes
`verification/raw/`, which is git-ignored.

## License

MIT — see [LICENSE](LICENSE). © 2026 sogeisetsu
