# The DSH installation is an asar archive, not a source tree

Recorded 2026-12-12, after 30 failed tool calls across 11 sessions in this
workspace.

## The fact

- The install directory holds one **209 MB file**, `resources/app.asar`; its
  `dsh/` member is not a directory for Win32 (`Get-ChildItem "…/app.asar/dsh"`
  returns nothing).
- Electron patches `fs` for asar, so code running inside the app opens paths
  inside the archive; a separate process cannot. That splits the file tools:
  - `read` — works on any path that really exists inside the archive.
  - `grep` / `glob` — fail with `rg: …app.asar…: IO error for operation`. They
    spawn ripgrep, which sees one archive file it cannot open.
- The archive holds the **published build only**: no `src/`, no
  `lib/types/*.d.ts`, no `docs/user/`. Paths guessed from source-tree habit come
  back `not found` or `not a regular file`.

## Why it matters

- Work on this bundle constantly reads DSH itself (preset declarations, client
  slots, `tool-cordis`), and the obvious move — grep the install for a symbol —
  never works. Observed in 11 sessions, 30 errors; one session wrote an
  `asar-extract.cjs` just to search.
- One failed `grep`/`glob` is not the whole cost: the retry guesses another path,
  so a single miss turns into five.

## What to do instead

1. Known path: `read` it directly (`read "…/app.asar/dsh/package.json"` works).
2. Runtime fact (which tool is registered, which slot exists, what a projection
   carries): use `cordis_inspect_*`, not the files.
3. A genuine full-text search of the archive: extract it to a temporary
   directory first (the archive head is a JSON directory table) and search the
   extraction. This repository ships no asar extractor script; do not assume one.
4. Do not fall back to `Get-ChildItem` on the archive path from `pwsh` — it is
   equally blind.

## How to re-check

- `read` a path that exists inside the archive (for example
  `app.asar/dsh/package.json`) succeeds.
- `grep` the same archive path fails with `IO error for operation`.

Both at once means this note still holds.
