# Re-checking a DSH release for plugin compatibility

Recorded 2026-12-29 while auditing `0.4.0-rc.1` → `0.4.0-rc.2`.

## What to compare

- Read the release notes and the installed `docs/upgrade-guide/README.md`.
  In this installation `v<T>/` names the release that introduced the change
  (`v0.4.0-rc.2/new-text-file-permissions` describes the rc.2 change), so
  cross-check each guide against the release notes and source.
- Diff the shipped `@deepseek-ai/dsh-web-app/presets/standard.patch.yml`
  against `lead/preset.patch.yml`; keep only the intentional deviations.
- Compare the plugin-coupled package `src/` between the old and new versions:
  `npm pack @deepseek-ai/<pkg>@<old>` into a temp directory, extract it, and
  diff it against the running installation's package directory. The Desktop
  `app.asar` can be read with the DSH runtime; plain `grep`/`glob` cannot
  traverse it.
- Do not compare `lib/` hashes with npm tarballs: Desktop `app.asar` rebuilds
  `lib/*.js` and strips `lib/types`/sourcemaps, so those differences are
  packaging noise. Compare `src/`, or the upstream tag diff.

## rc.2 result

- `0.4.0-rc.2` changed only the POSIX new-text-file default (`0600` → `0644` in
  `dsh-util-file-operations`) and the fork-button rendering in `ui-chat`, plus
  layout/style/test/docs/version updates.
- The bundle's DSH surfaces (gateway dispatch, `agentPresetRegistry`,
  `sessionProjections`, `sessionPanelActivities`/slots, `pluginPackages`, tool
  configs, Cordis/Loader, `standard` rows) are unchanged. No plugin code change
  was needed; `engines.dsh`/peer stay `>=0.4.0-rc.1`.
- Runtime checks that made this concrete: all 9 bundle rows active,
  `preset_pool list` and `preset_visibility list` succeed, `npm run validate`
  passes.

## Evidence / re-check

- Installed `docs/upgrade-guide/v0.4.0-rc.2/new-text-file-permissions/guide.zh.md`
- Upstream compare `dsh-v0.4.0-rc.1...dsh-v0.4.0-rc.2`
- `docs/verification.md` → "DSH 0.4.0-rc.2 compatibility audit (2026-12-29)"
