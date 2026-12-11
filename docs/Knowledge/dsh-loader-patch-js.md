# DSH Loader patch files and `!!js`

Recorded 2026-12-01 on DSH 0.2.2-rc.5 Desktop.

## What `!!js` is evaluated against

The Loader compiles a `!!js` scalar and runs it as `with (ctx) { return eval(expr) }`.
Inside the expression `ctx` is the plugin context of the loading row, so:

- `ctx.get('pluginPackages').packageOf(name, baseUrl)` resolves an installed
  package to its directory by package name (used by the `skill-filesystem` row).
- `baseUrl` is the **root Include's base**, not the declaring patch file's
  directory. For rows inserted by a bundle patch it is the profile directory; for
  the profile's own patch it is the profile directory too. It can be a plain path
  in one launch and a `file:` URL in another — handle both.
- `process` is the real runtime process. `process.env` is **not** a reliable
  source of paths (a DSH shell and a Desktop launch differ), so locate installs
  through `pluginPackages` instead.
- `process.getBuiltinModule('node:fs' | 'node:path' | 'node:url' | 'node:module')`
  works inside the expression; requiring arbitrary packages is not supported.

## Rules the code has to keep

- Config resolution is **synchronous**, so a file read must be synchronous too.
- The evaluated value must be a valid config value on **every** branch: throwing
  or returning an empty list can fail the mount. `allowedAgentPresets` needs at
  least one id, so its expression returns the shipped fallback on any failure.
- Patch entries are **insert-only**. A profile patch cannot modify a shipped row;
  it can only add rows (this is why `lead` copies `standard`'s plugin list).
- Every expression this bundle writes is a **single-line** value. The validators
  substitute `!!js` → `!!str` per line; `scripts/lib/patch-io.cjs` reports a block
  or flow scalar (`!!js |`, `!!js >`) as unsupported instead of dropping it.

## Evidence

- `lead/preset.patch.yml` → `allowedAgentPresets` and `customSkillDirs` rows.
- `scripts/validate-preset-pool.cjs` evaluates the allowlist expression exactly as
  the Loader does (`new Function('ctx', 'expr', 'with (ctx) { return eval(expr) }')`)
  across 15 pool fixtures and 7 persona-note fixtures, including `file:` URL and plain-path `baseUrl`.
- `scripts/validate-patch.cjs` compiles every expression with
  `new Function('baseUrl', 'ctx', 'process', ...)` and fails on non-compiling input.
