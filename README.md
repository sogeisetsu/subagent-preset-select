[<kbd>中文</kbd>](README.zh.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

This bundle adds the **Lead** preset. In DSH a child normally inherits its
parent's preset — **Lead** lifts that restriction: its `subagent` tool takes an
`agent_preset` parameter, so each child can run a different preset. Two teammate
presets, **Worker** (writable) and **Reader** (read-only), ship along as
ready-to-use options.

It is a configuration-only bundle for **DSH 0.2.2-rc.5 Desktop** (DeepSeek Harness).

## Lead vs `standard`

| | `standard` (built-in) | `lead` (this bundle) |
|---|---|---|
| `subagent` tool | the child inherits the parent's preset | takes `agent_preset` and starts the child on that preset |
| `agent_preset` values | — | `worker`, `reader`, `cordis` |
| rest of the toolset | the standard composition | identical to `standard` |
| when to use | default sessions | sessions where you want to choose the child's preset |

## Presets Lead can assign

| Preset | Edits files | Runs commands | Use it for |
|---|---|---|---|
| `worker` | yes | yes | delegated implementation, tests, and reviews |
| `reader` | no | no | read-only investigation and reporting |
| `cordis` | yes | yes | a child that needs the Cordis inspection tools |

A preset must also mount `tool-subagent-control` to be eligible: a child can use
only the tools its own preset declares, and without that row it could neither be
reached nor answer.

## Assign your own preset

Any preset id listed in `lead`'s `allowedAgentPresets` becomes selectable.

1. Create the preset (or pick an existing one) and note its `id`.
2. If the child should answer the lead, mount `tool-subagent-control` in it.
3. Add that id to the spawn row in `lead/preset.patch.yml`:

   ```yaml
   - id: tool-subagent
     config:
       provider: spawn
       toolName: subagent
       modelSelection: true
       modelDiscovery: true
       allowedAgentPresets: [worker, reader, cordis, my-reviewer]
   ```

4. Reload the bundle — toggle it off and on in **Plugins** — and start a new
   conversation. `my-reviewer` is now an allowed value.

When you install from this repository, edit the file and reload. When you install
the published package, ship a profile-level patch (or your own bundle) that
overrides the `preset-lead` row with the extended list. An override replaces the
complete config, so copy the whole plugin list and change only that line.

## Requirements

- DSH `0.2.2-rc.5` Desktop (`engines.dsh`: `>=0.2.2-rc.5 <0.3.0`).
- Node.js >= 22.15 only for the offline checks (see CONTRIBUTING); installing and
  running the bundle needs no Node.

## Install

### From the DeepSeek Harness UI (recommended)

The UI install needs no profile name: it installs into the current Desktop profile.

1. Open **Plugins** in the sidebar.
2. Click **Add plugin** and paste one of these:
   - the npm package name, `dsh-subagent-preset-select` — installs the latest published version;
   - the GitHub repository address, `https://github.com/sogeisetsu/subagent-preset-select`.
3. Confirm, and wait until the bundle row appears and is enabled.
4. Open **Settings → Agent preset** (a top-level Settings entry) and choose **Lead**.
5. Start a **new** conversation: presets bind at session start, so an already-open
   session keeps its old preset.

### From the command line

```sh
dsh plugin --profile desktop add dsh-subagent-preset-select
dsh plugin --profile desktop add github:sogeisetsu/subagent-preset-select
```

`--profile` is required; on Desktop the profile is `desktop` (replace it if yours
differs). Add `@1.3.0` or `#v1.3.0` to pin a version — `1.3.0` is only an example;
use the version shown on npm or the Releases page. The CLI only adds the package to
the profile; enable or confirm the bundle row on **Plugins**.

### From a release tarball

Download `dsh-subagent-preset-select-<version>.tgz` from the GitHub release, then:

```sh
dsh plugin --profile desktop add <file>.tgz
```

### From a local checkout

Paste the checkout's absolute path into **Plugins → Add plugin** (an agent can also
run the `install_bundle` tool for you). The profile records a `link:` dependency
pointing at the whole checkout, so moving or renaming it requires reinstalling.

The `.tgz`, the npm package and the Git address install the packed file set
declared by `package.json` `files`; a local link installs the directory itself.

## Usage

### 1. Start a new conversation on `lead`

Choose **Lead** in **Settings → Agent preset** before starting a new conversation.
A session is bound to its preset at start and cannot switch mid-way; only sessions
started on `lead` expose the `agent_preset` parameter.

### 2. Let the lead delegate

Ask for the teammate you want:

- “Use a `worker` subagent to implement X and run the tests.”
- “Use a `reader` subagent to investigate Y and report back.”
- “Spawn one `worker` for the fix and one `reader` to review it.”

The lead calls `subagent` with `agent_preset`:

```json
{ "prompt": "…", "agent_preset": "worker" }
```

Omit `agent_preset` and the child inherits the parent's preset.

### 3. Work as a team

Teammates keep `send_message`, `list_agents`, and `wait_agent`, so the lead can
reach a running child, wait for it, and receive its report. `worker` and `reader`
do not mount a delegation tool; the default delegation depth also stops a
`cordis` child from delegating further.

## Verify and troubleshoot

1. Start a **new** conversation.
2. Ask: “Spawn a `reader` subagent to list the files in this workspace and report
   what each is for. Do not edit anything.”
3. What to check: the lead's `subagent` call carries `agent_preset: "reader"`, and
   the child cites file paths without changing files.
4. No `agent_preset` in the call → the session is not running on `lead`; switch the
   preset and start a new conversation.
5. **Lead** missing from the preset roster → toggle the bundle off and on in
   **Plugins**.

## Rollback

1. Set the new-conversation default back to **Standard** in
   **Settings → Agent preset**.
2. **Then** disable or remove the bundle in **Plugins**. Order matters: with the
   default still pointing at a removed preset, new conversations cannot start.

The built-in `standard` declaration is never overwritten.

Contributing, repository layout, and the offline checks:
[CONTRIBUTING.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/CONTRIBUTING.md).

## License

MIT — see [LICENSE](LICENSE). © 2026 sogeisetsu
