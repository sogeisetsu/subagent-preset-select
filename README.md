[<kbd>中文</kbd>](README.zh.md)

# subagent-preset-select

[![npm version](https://img.shields.io/npm/v/dsh-subagent-preset-select.svg)](https://www.npmjs.com/package/dsh-subagent-preset-select) [![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

Adds the **Lead** preset. Today a child just inherits its parent's preset — write
access included. On **Lead**, the `subagent` tool takes an `agent_preset`
parameter, so one child can be a writable **Worker** and another a read-only
**Reader**.

It is a configuration-only bundle for **DSH 0.2.2-rc.5 Desktop** (DeepSeek Harness).

## What you get

| Preset | Edits files | Runs commands | Spawns children | Use it for |
|---|---|---|---|---|
| `lead` | yes | yes | yes, with a chosen `agent_preset` | the root session that delegates |
| `worker` | yes | yes | no | delegated implementation, tests, and reviews |
| `reader` | no | no | no | read-only investigation and reporting |

DSH's own `cordis` preset is also selectable when a child needs the Cordis
inspection tools.

`lead` is the built-in `standard` preset plus `allowedAgentPresets` on its spawn
row — that allowlist becomes the `agent_preset` enum. Only presets that mount
`tool-subagent-control` are eligible: a child can use only the tools its own
preset declares, so a preset without it could neither be reached nor answer. The
built-in `standard` declaration and every other official layer are left
untouched. Details:
[CONTRIBUTING.md](https://github.com/sogeisetsu/subagent-preset-select/blob/main/CONTRIBUTING.md).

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

Omit `agent_preset` and the child inherits the parent's preset. `cordis` is
available when a child needs the Cordis inspection tools.

### 3. Work as a team

Teammates keep `send_message`, `list_agents`, and `wait_agent`, so the lead can
reach a running child, wait for it, and receive its report. `worker` and `reader`
do not mount a delegation tool; the default delegation depth also stops a
`cordis` child from delegating further.

### 4. Pick the right preset

Use the table above. A missing or unloadable preset id returns an errored tool
result and starts no child.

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

## Limitations

- Custom preset cards have no **模式说明 / 如何使用** help dialogs; DSH ships those
  only for its built-in presets.
- Preset card text is bilingual: DSH does not localize user-authored preset
  metadata, so every card shows both languages.
- `reader` has no shell: it cannot run tests or any command.
- Presets are not security sandboxes — they choose tools and prompts, not
  permissions.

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
