# Shipping a browser artifact from a bundle

Recorded 2026-12-01 on DSH 0.2.2-rc.5 Desktop.

## The contract

A bundle that needs client-side behavior ships a **browser artifact** next to a
normal host row:

1. `package.json` declares `"exports": { ".": "./<unit>/index.js", "./client": "./<unit>/client.js" }`
   and `"dsh": { "client": { "platform": "web", "immediately": true, "inject": [...] } }`.
2. A patch row's `name` must be **exactly the package name** (no subpath):
   `dsh-client-modules` only treats a bare package-name row as a client row, and
   resolves `exports["./client"]` from that package's manifest.
3. `client.js` is a classic script, not an ES module:
   `window.__ModuleLoader__.load({ id: '<package name>', factory(require) { ... } })`.
   It may `require('react')`; there is no build step, so **no JSX** — use
   `React.createElement` (aliased to `h`).
4. The factory returns a plugin `{ inject: ['slots'], apply(ctx) }`. Register UI
   with `ctx.effect(() => ctx.slots.inject(slot, () => ctx.slots.register(...)))`
   so load order against the owning package does not matter.

The host half of that row is a separate module (`<unit>/index.js`); for a pure UI
unit it can be `export function apply() {}`.

## Why a restart is required

The artifact enters the page's module graph **at page load**. Toggling a bundle in
Plugins reloads only the Host half, and Desktop has no working Ctrl+R, so after
editing `client.js` you must quit DeepSeek Harness completely and reopen it before
judging the result. A unit test can still catch mistakes before that:
`scripts/validate-client.cjs` stubs `window.__ModuleLoader__`, React, and the
client context, then renders the component with fake projections.

## Plugin-page metadata for a unit

The Plugins page resolves a row's title/description from the row's module
specifier and the unit's `locale/<language>.json` (`meta.title`,
`meta.description`, `meta.detail`). Conventions in this repo:

- component **titles stay English in every locale**;
- only `meta.description` is localized;
- the package root's locale file also supplies the bundle card, so its
  description has to read as a bundle summary and as that one component's
  summary at the same time.

## Evidence

- `preset-label/cordis.patch.yml`, `preset-label/index.js`,
  `preset-label/client.js`, and the `exports`/`dsh.client` block in `package.json`.
- `scripts/validate-patch.cjs` asserts the row name, the artifact id, and that the
  artifact contains no JSX; `scripts/validate-client.cjs` mounts and renders it.
