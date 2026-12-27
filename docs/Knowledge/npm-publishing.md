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
- Also check the packument's `readmeFilename` is `README.md` and its `readme`
  field matches `README.md`; with both `README.md` and `README-zh.md` in the
  package root, npm 11 picks only one (see "README selection" below).
- CDN propagation can take a minute or two; retry with a cache-busting query.

## README selection

- `npm publish` (npm 11.21.3) derives the `readme`/`readmeFilename` sent with
  the upload in `@npmcli/package-json/lib/normalize.js`: it runs
  `glob('{README,README.*}', { nocase: true, mark: true })` and takes the first
  file whose name matches `/\.m?a?r?k?d?o?w?n?$/i`. Both `README.md` and
  `README.zh.md` match; in this checkout the glob returned
  `["README.zh.md", "README.md"]`, so v2.0.0 published with registry
  `readmeFilename: README.zh.md` and the Chinese text as `readme`.
- Keep exactly one root file matching `README.*`. The Chinese translation is
  `README-zh.md` (hyphen, not `README.*`); `locale/zh.json` `meta.detail` and
  `package.json` `files` point at it. Do not rename it back to `README.zh.md`.
  (Same failure and fix seen in the wild:
  https://github.com/Checkslip/sdk-js/pull/93 .)
- npmjs.com's rendered README page can lag a new publish: v2.0.0 showed "This
  package does not have a README" while the tarball and registry `readme` field
  were already populated. Check the registry `readmeFilename`/`readme` fields
  first; the page usually catches up later.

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
