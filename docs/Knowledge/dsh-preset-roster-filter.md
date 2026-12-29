# Hiding internal presets from the human selection surfaces

Recorded 2026-12-26 on DSH 0.3.0-rc.4 Desktop.

## The fact

The shipped new-session preset picker and the Settings → Agent presets roster
both read the `agentPresets/list` Remote. Its handler is
`AgentPresetRegistry.remoteExportList()` (`@deepseek-ai/dsh-agent-preset-registry`).

DSH's API gateway resolves the Remote implementation from the service instance
on every call (`Reflect.get(callReceiver, implementation)`,
`@deepseek-ai/dsh-api-gateway/lib/index.js`), and `implementation` for `list` is
`'remoteExportList'`. `ctx.get('agentPresets')` returns a Cordis traceable proxy
whose `Symbol.for('cordis.original')` read yields the real registry instance.

Therefore an own `remoteExportList` property defined on the real instance
replaces the answer for `agentPresets/list` only; `list()`, `resolve()`,
`select()`, `read()`, and subagent spawning are untouched.

## Why it matters

DSH has no `hidden`/`subagentOnly` declaration field (upstream ask: #15234,
comment 2026-12-26), so every healthy preset appears in the human pickers. The
`roster-filter` unit uses this Remote-only override to hide this bundle's
internal roles (worker/reader/researcher/reviewer/verifier), keeps the row that
is currently `isDefault` visible, and restores the previous method on disposal.

## User list

Which presets are hidden is user state in `<profile>/subagent-only-presets.json`
(read at mount, not per list call):

- a valid JSON array of preset ids replaces the row's `config.hidden` default
  completely; `[]` hides nothing, and custom preset ids can be listed;
- a missing file is seeded best-effort with the default five ids;
- malformed JSON, a non-array value, or an unreadable file falls back to the
  defaults without modifying the file;
- ids are filtered by `^[a-z0-9-]+$` and de-duplicated in order.

## Agent access (1.14.0)

The Lead preset's `pool/tool.js` row registers `preset_visibility` (`list` /
`set`) in addition to `preset_pool`. It runs in the Host and reads/writes
`<profile>/subagent-only-presets.json` directly (session file tools cannot write
the profile): `list` mirrors roster-filter's parsing and flags undeclared ids;
`set` requires an id array, rejects invalid ids, drops duplicates with an issue,
accepts `[]`, and accepts valid-but-undeclared ids with a warning (so stale or
not-yet-declared ids can be removed or pre-listed). Every `set` asks for user
approval through `tools/pre-execute` before writing. Lead's persona also carries
a fixed hint naming both tools; each tool description restates the file name,
the empty-array rule, and the reload requirement.

## Caveats

- Selection-surface layer, not a Host permission: a programmatic caller can
  still select a hidden preset as a root Session until DSH adds the field.
- The `isDefault` row stays visible even when listed, so a blank session never
  lands on a preset the picker cannot show.
- If a future DSH gateway stops resolving the method per call, the filter stops
  hiding (the roles reappear in the pickers) instead of failing mounts.
- The default `config.hidden` ids are pinned by `scripts/validate-patch.cjs` to
  the declared preset ids minus `lead`; `scripts/validate-roster-filter.cjs`
  covers default protection, user-list replacement/seeding/fallback, filtering,
  fail-open, and disposal.

## Re-check

- Read `dsh-api-gateway/lib/index.js` `prepareInvocation` (`Reflect.get` on the
  implementation) and `dsh-agent-preset-registry/lib/typert.host.js` (the `list`
  implementation is `'remoteExportList'`).
- `node scripts/validate-roster-filter.cjs` and `node scripts/validate-patch.cjs`.
- `node scripts/validate-pool-tool.cjs` (visibility registration, list/set,
  approvals, and undeclared-id warnings).
