# The DSH install gate: `engines.dsh` and its peer fallback

Recorded 2026-12-05, when 1.6.0 dropped the `<0.3.0` upper bound; updated
2026-12-27, when the floor became `0.4.0-rc.1`.

## The fact

- DSH checks `engines.dsh` when installing and activating a bundle; the DSH peer
  dependency's range is only the fallback when `engines.dsh` is absent. Either way,
  an unmet range **blocks installation and activation** — this is stated in the
  `plugin_manager` tool description ("Unmet DSH version requirements (engines.dsh,
  else DSH peer dependencies) block installation and activation").
- So `<0.3.0` is a hard gate, not a compatibility hint: the day DSH ships 0.3.0,
  every user on 0.3.0 is refused at install time even if the bundle still works.

## Why it matters

- The addressee audience migrates with DSH. An upper bound turns each DSH major
  into a window where the plugin cannot be installed at all, and every user must
  wait for a plugin release before upgrading.
- An upper bound buys nothing at runtime: it only decides admission. Whether the
  bundle actually works on a newer DSH is decided when its rows mount.

## Decision (1.6.0)

- `engines.dsh` **and** the `@deepseek-ai/dsh-agent-preset` peer are now both
  `>=0.2.2-rc.5`, no upper bound. Keeping them in step matters: relaxing only
  `engines` would still let a strict peer resolver refuse the install.
- Accepted trade-off: an incompatible DSH no longer fails at install time. It
  fails at mount instead. That is the intended failure mode for this bundle —
  the patch is insert-only config, so a changed declaration contract throws while
  the preset row loads rather than silently half-working.

## How to re-check

- `node -p "JSON.stringify(require('./package.json').engines)"` — the range the
  registry will show.
- The gate itself: read the `plugin_manager` tool description in any session, or
  try installing this bundle on a DSH outside the stated range and watch it be
  refused.

## Update: floor raised to 0.4.0-rc.1 (2026-12-27)

- 1.14.1's `lead` preset copies DSH 0.4.0-rc.1's `standard` and adds a top-level
  `progress-updates` row naming `@deepseek-ai/dsh-progress-updates` (no
  `disabled` guard). npm registry version documents confirm the package exists
  in `0.4.0-rc.1`; the `0.3.0-rc.4` and `0.2.2-rc.5` documents return
  `version not found`.
- A preset row naming a missing package fails the whole preset mount, so `lead`
  cannot load on those older DSH releases. `engines.dsh` and the
  `@deepseek-ai/dsh-agent-preset` peer range therefore became `>=0.4.0-rc.1`
  (no upper bound) — still in step, as the 1.6.0 decision requires.
- Raising the floor is a breaking public-API change per `AGENTS.md` Versioning;
  the next release must be MAJOR.

## Update: 0.4.0-rc.2 compatibility (2026-12-29)

- DSH 0.4.0-rc.2 satisfies the existing `>=0.4.0-rc.1` ranges. Its only
  plugin-relevant release change is the POSIX new-text-file default `0644`
  (`dsh-util-file-operations`); the bundle's own profile writes use Node `fs`
  and do not pass through `ctx.fs.writeText`. Keep the floor at `0.4.0-rc.1` —
  raising it to rc.2 would be a breaking public-API change with no benefit.
