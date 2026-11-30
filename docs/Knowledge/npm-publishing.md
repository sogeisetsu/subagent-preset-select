# Releasing to npm from this repository

Recorded 2026-12-01, after v1.5.0 and v1.5.1.

## Flow

1. Topic branch → version bump (`package.json`), `CHANGELOG.md` section renamed to
   `[x.y.z] - YYYY-MM-DD`, `docs/releases/<version>.md` written from the template.
2. `npm run release:assets` builds `dsh-subagent-preset-select-<version>.tgz`,
   the same layout as `.zip`, and `SHA256SUMS.txt` under
   `verification/release/v<version>/` (git-ignored).
3. Merge to `main`, push, tag `v<version>`, then
   `gh release create v<version> --notes-file docs/releases/<version>.md <assets>`.
4. The **release event** runs `.github/workflows/publish.yml`, which publishes to
   npm with Trusted Publishing (OIDC).

## Trusted Publishing constraints

- The workflow needs `id-token: write` and **no** `NPM_TOKEN`; do not pass
  `registry-url` to `actions/setup-node` (it injects `github.token` and shadows
  OIDC); pin npm 11.
- The Trusted Publisher is configured on npmjs.com (web UI + 2FA); the `npm trust`
  CLI is rejected for 2FA-bypass tokens.
- The workflow is idempotent: if `npm view <name>@<version>` already resolves it
  echoes "already published" and skips. So a manual re-run cannot overwrite a
  published version — bump the version instead.

## Verifying a release

- `npm view` here goes through a local cache/mirror and **lags** (it still showed
  the previous version minutes after a successful publish). Verify against the
  registry over HTTPS instead:
  `https://registry.npmjs.org/-/package/<name>/dist-tags` and
  `https://registry.npmjs.org/<name>/<version>` (check `gitHead`, `fileCount`,
  `dist.attestations`).
- CDN propagation can take a minute or two; retry with a cache-busting query.

## Text npm mangles

- The registry `readme` field is parsed as HTML-ish: `<...>` placeholders vanish,
  even inside code spans (`<profile>` disappeared from the 1.5.0 page). Published
  READMEs must use concrete paths or plain words.
- `package.json` `description` and `locale/*.json` are what the npm/Plugins pages
  show; keep them in sync with the shipped behavior when a release changes it.

## Evidence

- v1.5.1 release run `46529027989` (success); registry `latest = 1.5.1`,
  `gitHead = 366e6d5` (the merge commit), `fileCount = 25`, provenance present.
- `docs/releases/v1.5.1.md` carries the tarball tree produced by
  `npm run release:assets`.
