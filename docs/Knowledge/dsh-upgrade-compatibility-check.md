# Re-checking a DSH release for plugin compatibility

Recorded 2026-12-29 while auditing `0.4.0-rc.1` → `0.4.0-rc.2`.

## Run order

1. Load `dsh-upgrade-plugin` and `dsh-doc`. Confirm the running version from the
   installed `@deepseek-ai/dsh/package.json` through the DSH runtime (plain
   `node`/`grep`/`glob` cannot traverse `app.asar`; see
   `dsh-installed-checkout-asar.md`). The `engines.dsh` floor is not the last
   verified version: read `docs/verified-dsh.json` and the latest DSH section in
   `docs/verification*.md`.
2. Read the upstream release notes/compare for old → new and the installed
   `docs/upgrade-guide/README.md`. Cross-check guide directory names against the
   source/diff: in this installation `v<T>/` named the release that introduced
   the change (`v0.4.0-rc.2/new-text-file-permissions`).
3. Diff the installed `@deepseek-ai/dsh-web-app/presets/standard.patch.yml`
   against `lead/preset.patch.yml`; keep only the intentional deviations
   (`tool-cordis` omitted, `tool-preset-pool`, `tool-office` compatibility row,
   persona/spawn edits).
4. Compare the plugin-coupled packages' `src/` between the old and new versions:
   `npm pack @deepseek-ai/<pkg>@<old>` into a temp directory, extract it, and
   diff it against the installed package. Never compare the asar's `lib/`
   hashes: the Desktop build rebuilds bundles and strips `lib/types`/sourcemaps.
5. Run `npm run validate`, then the runtime checks: `plugin_manager
   list_plugins` (all 9 bundle rows `enabled: true, fiberPhase: active`),
   `preset_pool list`, `preset_visibility list`.
6. Record the result in `docs/verification.md` and `docs/verification.zh.md`
   (rename the section to the release version when cutting it), update
   `docs/verified-dsh.json`, then update every "verified on" statement: README
   badges/paragraphs, `AGENTS.md` (and the local `docs/Agents-zh.md` mirror),
   `CONTRIBUTING.md`, `docs/Knowledge/` (`dsh-agent-presets.md`,
   `dsh-plugin-engines.md`, `dsh-session-panel-activities.md`, this file) and
   `docs/acceptance/preset-pool-check.md` after a fresh manual run.
   `npm run validate:agents-doc` names every file that still disagrees.
7. Ask the user to fully restart Desktop and confirm the Session-panel preset
   section, the `subagents` hover-card preset line, and the picker filtering;
   record that confirmation in the verification entry.
8. Pick the release digit per `AGENTS.md` Versioning: shipped runtime/README
   changes need a PATCH (or higher per the table); repository-only docs stay
   under `## [未发布]`. Do not raise `engines.dsh` without a compatibility reason
   (raising it is MAJOR). Remove temporary caches/scripts when done.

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
