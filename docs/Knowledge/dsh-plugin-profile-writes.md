# Writing profile state from a bundle (seeding a user-editable file)

Recorded 2026-12-05 while adding the `pool` unit (v1.7.0).

## Why a bundle may write at all

The profile directory is user state, but it is also the only place a bundle can
put a file the user is expected to edit. DSH gives bundle patches no install hook
(npm's install scripts cannot know the profile), so the earliest point is the
**Host half's `apply()`** at mount time. The rule this repository follows:
create on the first mount, and afterwards only rewrite what the user has not
touched.

## How to find the profile directory

- Best: pass it through the row config. The Loader evaluates `!!js` with
  `baseUrl` = the root Include base, which for bundle rows is the profile
  directory; a config value `profileDir: !!js baseUrl` hands it to `apply(ctx,
  config)`.
- `baseUrl` can be a plain path or a `file:` URL — normalize with
  `fileURLToPath` when it starts with `file:`.
- Fallback: `process.env.DSH_PROFILE_DIR` (the Host process and its tool shells
  carry it). Never hard-code a home directory.

## The seed / upgrade contract

`<profile>/lead-presets.json` is written by `pool/index.js`:

1. **missing file** → write the bundle's `SEED` template and a sidecar
   `.dsh-subagent-preset-select.pool-state.json` holding `{ seededHash, version, knownIds }`;
2. **file exists, sidecar hash matches the current bytes** → the user has not
   edited it, so a changed `SEED` replaces it (previous file kept as
   `lead-presets.json.bak`) and the sidecar is updated;
3. **file exists, hash mismatch (user-edited)** → existing entries are never
   rewritten, reordered, or removed (including changed notes and user-removed
   presets). Shipped template ids that are not in the sidecar's `knownIds` and
   not mentioned by the user are appended at the end; the pre-merge file is kept
   as `lead-presets.json.bak` and the sidecar's `seededHash` stays the old one,
   so the file remains user-owned. A legacy sidecar without `knownIds` treats
   `worker`, `reader`, `cordis` as already known. A malformed / non-array user
   file is left untouched;
   **sidecar missing** → treated as user-owned, untouched (no merge is possible
   without knowing which defaults the user has already seen);
4. **same seed, newer version** → keep the file, refresh the sidecar version so a
   later template change still applies.

Failures are swallowed (a read-only profile must not fail the mount) and written
to the plugin logger. Writes go through a temporary file + rename so a crash
cannot leave a half-written JSON document.

## Why a sidecar instead of a marker inside the JSON

The pool file's contract is a plain array (`string[]` or `{ id, note }[]`), and
anything else would be public API. A hidden sidecar keeps the JSON exactly as
documented, and deleting it safely downgrades the file to "user-owned".

## Risks to keep in mind

- Two DSH instances mounting at once can race on first creation; the worst case
  is one of two identical seeds winning, because the write is create-or-replace
  of the same content.
- The user may copy a file from another machine: then the sidecar will not match
  (or will not exist) and the file is respected.
- Uninstalling the bundle leaves the file and sidecar behind on purpose — user
  state is not ours to delete.

## Evidence

- `pool/index.js` exports `ensurePoolFile` / `resolveProfileDir` so
  `scripts/validate-pool-seed.cjs` can pin all branches against temp dirs,
  including the user-edited merge cases (13 checks: seeding, upgrades, no-new-ids,
  merge preserving changed/removed/custom entries, user-mentioned new id,
  legacy sidecar, malformed user content, missing/corrupt sidecar, version refresh,
  profileDir resolution, `apply`).
- `pool/cordis.patch.yml` passes `profileDir: !!js baseUrl`;
  `scripts/validate-patch.cjs` asserts that expression is present and that the
  unit ships in `files`/`exports`.

## Agent-facing editing (preset_pool since 1.8.0; preset_visibility since 1.14.0)

The same unit's `tool.js` registers `preset_pool` and `preset_visibility` inside
the **Lead preset** (`tool-preset-pool` row), because that is where a tool must
live to be visible to that agent. Each is a plain ToolDefinition object (no DSH
imports) implementing `name` / `description` / `parameters` / `output` /
`execute`; the schemas were checked against the real
`assertSupportedJsonSchema` from `@deepseek-ai/dsh-tools`.

- `list` reports the effective ids/notes — including the built-in `worker`,
  `reader`, `cordis` fallback and the reason when the file is missing, not valid
  JSON, a non-array, or has no usable entry — plus issues for undeclared, broken,
  or non-team presets, and whether the file still matches the seed sidecar
  (`seeded`), was edited (`edited`), or was `missing` / `invalid`.
- `set` replaces the whole pool (omitted ids are removed), normalizes ids/notes
  exactly like the Lead patch expressions (first duplicate wins, notes folded and
  cut at 160, at most 12 noted entries are injected), and never touches the
  sidecar — so a tool-written file counts as user-owned from then on. Each id is
  checked through `ctx.get('agentPresets').compositionInventory()`: it must be
  declared, not broken, and mount an enabled
  `@deepseek-ai/dsh-tool-subagent-control` row (live rows also report
  `fiberState` ACTIVE). If the service is unavailable the write still succeeds
  with a warning issue.
- `preset_visibility` owns `<profile>/subagent-only-presets.json` for the Lead:
  `list` mirrors roster-filter's lenient parsing (invalid entries dropped, `[]`
  valid) and flags undeclared ids; `set` accepts an id array only, rejects
  invalid ids, drops duplicates with an issue, allows `[]`, and allows valid but
  undeclared ids with a warning. It does not touch the pool sidecar and runs no
  inventory hard-blocking.
- Because pool notes become part of the Lead system prompt in later sessions, the
  unit registers a `tools/pre-execute` handler in its Lead scope that returns
  `{ kind: 'ask' }` for `preset_pool set` and `preset_visibility set` (the Host
  pipeline asks through its `approval` service and denies when no approval
  channel exists); `list` and other tools pass through.
- Writes are atomic (uniquely named temp file + rename + cleanup) and validated;
  invalid input throws and leaves the file untouched.
- The tool result tells the agent to reload the bundle and start a new
  conversation; the change is not live in the current session.
- `node scripts/validate-pool-tool.cjs` covers both tool definitions, the
  approval asks, pool seeding/validation, and the visibility list/set paths.
