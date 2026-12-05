#!/usr/bin/env node
/**
 * Offline check for the pool seeding unit (`pool/index.js`).
 *
 * The unit runs on the Host at mount time: it creates `<profile>/lead-presets.json`
 * on first install and updates it later only while the file still matches what the
 * bundle wrote. A user-edited file must never be touched, and a missing or broken
 * seed sidecar must never cause an overwrite. Those are the behaviours this script
 * pins, against throwaway directories:
 *
 *   - missing file → seeded, sidecar records the hash and the version;
 *   - current file → kept, nothing rewritten;
 *   - untouched file + a changed template → `.bak` written, file and sidecar updated;
 *   - user-edited file → kept, byte-for-byte, and no `.bak`;
 *   - missing or corrupt sidecar → kept (treated as user-owned);
 *   - version-only change → kept but the sidecar version is refreshed;
 *   - `resolveProfileDir` normalizes `file:` URLs and falls back to DSH_PROFILE_DIR;
 *   - `apply` seeds through the row config.
 *
 *   node scripts/validate-pool-seed.cjs
 */
'use strict'

const crypto = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const root = path.resolve(__dirname, '..')
const problems = []
const checks = []
const fail = (message) => problems.push(message)
const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex')

async function main() {
  const unit = await import(pathToFileURL(path.join(root, 'pool', 'index.js')).href)
  const { ensurePoolFile, resolveProfileDir, apply, SEED, POOL_FILE, STATE_FILE } = unit
  if (typeof ensurePoolFile !== 'function' || typeof resolveProfileDir !== 'function' || typeof apply !== 'function') {
    fail('pool/index.js does not export ensurePoolFile, resolveProfileDir, and apply')
    return
  }
  if (!Array.isArray(SEED) || SEED.length === 0) fail('SEED is not a non-empty array')

  const dirs = []
  const makeDir = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh pool seed '))
    dirs.push(dir)
    return dir
  }
  const poolPath = (dir) => path.join(dir, POOL_FILE)
  const statePath = (dir) => path.join(dir, STATE_FILE)
  const seedText = (template) => `${JSON.stringify(template, null, 2)}\n`

  // 1. missing file is seeded with the shipped template and its hash is recorded.
  {
    const dir = makeDir()
    const result = ensurePoolFile({ dir, version: '1.0.0' })
    checks.push(`missing file → ${result.action}`)
    if (result.action !== 'created') fail(`missing file: expected created, got ${result.action}`)
    const text = fs.readFileSync(poolPath(dir), 'utf8')
    if (sha256(text) !== sha256(seedText(SEED))) fail('missing file: seeded content is not the shipped SEED')
    const state = JSON.parse(fs.readFileSync(statePath(dir), 'utf8'))
    if (state.version !== '1.0.0') fail(`missing file: state version is ${JSON.stringify(state.version)}`)
    if (state.seededHash !== sha256(text)) fail('missing file: state hash does not match the seeded file')
  }

  // 2. the current seed is left alone.
  {
    const dir = makeDir()
    ensurePoolFile({ dir, version: '1.0.0' })
    const before = fs.readFileSync(poolPath(dir), 'utf8')
    const result = ensurePoolFile({ dir, version: '1.0.0' })
    checks.push(`current file → ${result.action}/${result.reason}`)
    if (result.action !== 'kept' || result.reason !== 'current') fail(`current file: got ${JSON.stringify(result)}`)
    if (fs.readFileSync(poolPath(dir), 'utf8') !== before) fail('current file: content was rewritten')
  }

  // 3. an untouched file follows a changed template, with a backup.
  {
    const dir = makeDir()
    ensurePoolFile({ dir, version: '1.0.0' })
    const before = fs.readFileSync(poolPath(dir), 'utf8')
    const template = [{ id: 'worker', note: 'new template' }]
    const result = ensurePoolFile({ dir, version: '2.0.0', template })
    checks.push(`untouched + new template → ${result.action}`)
    if (result.action !== 'updated') fail(`untouched template change: expected updated, got ${result.action}`)
    if (fs.readFileSync(poolPath(dir), 'utf8') !== seedText(template)) fail('untouched template change: file not updated')
    if (!fs.existsSync(`${poolPath(dir)}.bak`)) fail('untouched template change: no .bak written')
    else if (fs.readFileSync(`${poolPath(dir)}.bak`, 'utf8') !== before) fail('untouched template change: .bak is not the previous file')
    const state = JSON.parse(fs.readFileSync(statePath(dir), 'utf8'))
    if (state.version !== '2.0.0') fail('untouched template change: state version not updated')
  }

  // 4. a user-edited file is never overwritten, and gets no backup.
  {
    const dir = makeDir()
    ensurePoolFile({ dir, version: '1.0.0' })
    const custom = '["worker", "reader", "mine"]\n'
    fs.writeFileSync(poolPath(dir), custom)
    const result = ensurePoolFile({ dir, version: '2.0.0', template: [{ id: 'worker', note: 'new' }] })
    checks.push(`user-edited file → ${result.action}/${result.reason}`)
    if (result.action !== 'kept' || result.reason !== 'user-edited') fail(`user-edited file: got ${JSON.stringify(result)}`)
    if (fs.readFileSync(poolPath(dir), 'utf8') !== custom) fail('user-edited file: content was overwritten')
    if (fs.existsSync(`${poolPath(dir)}.bak`)) fail('user-edited file: a .bak was written')
  }

  // 5. without a sidecar the file is user-owned.
  {
    const dir = makeDir()
    const custom = '["worker"]\n'
    fs.writeFileSync(poolPath(dir), custom)
    const result = ensurePoolFile({ dir, version: '1.0.0' })
    checks.push(`missing sidecar → ${result.action}/${result.reason}`)
    if (result.action !== 'kept' || result.reason !== 'no seed state') fail(`missing sidecar: got ${JSON.stringify(result)}`)
    if (fs.readFileSync(poolPath(dir), 'utf8') !== custom) fail('missing sidecar: file was overwritten')
  }

  // 6. a corrupt sidecar is treated the same way.
  {
    const dir = makeDir()
    const custom = '["worker"]\n'
    fs.writeFileSync(poolPath(dir), custom)
    fs.writeFileSync(statePath(dir), '{ not json')
    const result = ensurePoolFile({ dir, version: '1.0.0' })
    checks.push(`corrupt sidecar → ${result.action}`)
    if (result.action !== 'kept') fail(`corrupt sidecar: got ${JSON.stringify(result)}`)
    if (fs.readFileSync(poolPath(dir), 'utf8') !== custom) fail('corrupt sidecar: file was overwritten')
  }

  // 7. a version-only change keeps the file but refreshes the sidecar.
  {
    const dir = makeDir()
    ensurePoolFile({ dir, version: '1.0.0' })
    const result = ensurePoolFile({ dir, version: '1.0.1' })
    checks.push(`version-only change → ${result.action}`)
    if (result.action !== 'kept') fail(`version-only change: got ${JSON.stringify(result)}`)
    const state = JSON.parse(fs.readFileSync(statePath(dir), 'utf8'))
    if (state.version !== '1.0.1') fail('version-only change: sidecar version not refreshed')
  }

  // 8. profileDir resolution.
  {
    const dir = makeDir()
    if (resolveProfileDir(pathToFileURL(dir).href) !== dir) fail('resolveProfileDir: file URL was not normalized')
    if (resolveProfileDir(dir) !== dir) fail('resolveProfileDir: plain path was not passed through')
    const previous = process.env.DSH_PROFILE_DIR
    process.env.DSH_PROFILE_DIR = dir
    if (resolveProfileDir(undefined) !== dir) fail('resolveProfileDir: DSH_PROFILE_DIR fallback is missing')
    if (previous === undefined) delete process.env.DSH_PROFILE_DIR
    else process.env.DSH_PROFILE_DIR = previous
    checks.push('profileDir: file URL, plain path, and env fallback')
  }

  // 9. apply() seeds through the row config.
  {
    const dir = makeDir()
    apply({ logger: { info() {}, warn() {} } }, { profileDir: dir })
    checks.push('apply(profileDir) → seeded')
    if (!fs.existsSync(poolPath(dir))) fail('apply: the pool file was not created')
  }

  for (const dir of dirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {
      // A leftover temp directory is harmless on Windows.
    }
  }
}

main()
  .then(() => {
    if (problems.length > 0) {
      console.error('FAIL')
      for (const problem of problems) console.error(` - ${problem}`)
      process.exit(1)
    }
    console.log('OK pool/index.js (seeding and upgrade rules)')
    for (const check of checks) console.log(` - ${check}`)
  })
  .catch((error) => {
    console.error('FAIL')
    console.error(` - pool/index.js threw: ${error.message}`)
    process.exit(1)
  })
