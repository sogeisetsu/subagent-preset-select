# Windows: unopenable paths, Junctions, delete-pending

Recorded 2026-12-01, after reproducing it twice on this machine.

## Symptom: the entry exists but nothing can open it

`Test-Path` is true, `git status` shows tracked content as deleted, `Get-Acl` and
`icacls` report access denied even for an administrator, and a loader fails with
`cannot resolve "<path>": permission denied`.

This is **not** a permission-list problem: with a broken ACL an admin token still
opens the object. It is a **delete pending** entry — a delete request reached the
object while another process held it open, so Windows keeps the name in the parent
directory and refuses every open until the last handle closes. Fixing permissions
cannot help and destroys the evidence.

Diagnose and clear:

1. `npm run doctor:paths` — lists entries that exist but cannot be opened (exit 1
   when it finds one; skip `.git`/`node_modules`).
2. `pwsh -NoProfile -File scripts/find-handle-holder.ps1 -Path <path>` — names the
   holder pid/process. It must run outside the DSH sandbox (`danger-full-access`):
   a confined shell cannot open other processes' handles and every foreign process
   reports `OPEN_FAILED err=5`.
3. Close the holder. For a DSH workspace that means **quit DeepSeek Harness
   fully** (a file watcher holds the handle). The queued delete completes on quit.
4. Restore tracked content: `git checkout -- <path>`.

## Sibling trap: the link → registry Junction

Switching a bundle install from `link:<checkout>` back to the npm registry can
leave a Junction at `<profile>/node_modules/<name>` pointing at the checkout. pnpm
then fails with `ERR_PNPM_EPERM … rename '<name>_tmp_…' -> '<name>'`.

Remove only the link (`cmd /c rmdir "<profile>\node_modules\<name>"`), confirm the
checkout is intact, then install from the registry again. Deleting the target, or
"fixing" the ACL, is the wrong move.

## Sandbox-adjacent npm quirks

- `npm pack` / `npm view` with the default cache fail with `EPERM` when the cache
  lives outside the sandbox: pass `--cache <workspace path>` or
  `npm_config_cache`.
- `npm pack` must be spawned through `cmd.exe` on Windows under the sandbox (a
  direct `npm.cmd` spawn fails with EINVAL); `scripts/release-assets.cjs` does that.

## Evidence

- `scripts/find-locked-paths.cjs`, `scripts/find-handle-holder.ps1`.
- Observed holder: `DeepSeek Harness (pid …)` holding `…\.agents\skills`; after a
  full quit the path disappeared and `git restore` recreated the tracked file.
- `find-handle-holder.ps1` reports the granted access mask from offset `+24` of
  `PROCESS_HANDLE_TABLE_ENTRY_INFO` (verified against a handle opened for read:
  `+24` = `0x00120089`, `+16` is a pointer count).
