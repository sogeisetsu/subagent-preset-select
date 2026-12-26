#!/usr/bin/env node
/**
 * Offline check for the roster-filter unit (`roster-filter/index.js`).
 *
 * The unit hides subagent-only presets from the human selection surfaces
 * without touching the registry's internal reads. They come from the user's
 * `<profile>/subagent-only-presets.json` when present (a valid array replaces
 * the row's default list completely); otherwise the row's `config.hidden`
 * default applies. It wraps the Remote
 * implementation method (`remoteExportList`, backing `agentPresets/list`) as an
 * own property on the service instance, which works because DSH's gateway
 * resolves the implementation per call:
 *
 *   const method = Reflect.get(callReceiver, implementation)   // api-gateway
 *
 * This script fabricates a registry + Cordis traceable proxy and covers:
 *
 *   - every listed id is hidden from the roster answer, while other presets
 *     (standard, lead, cordis, custom) stay;
 *   - a hidden preset that is currently the default stays visible;
 *   - `list()`, `resolve()`, and `select()` remain untouched;
 *   - the config is normalized: invalid ids are dropped, duplicates collapse,
 *     empty or non-array configs mount nothing;
 *   - a valid user file replaces the config default completely: custom ids can
 *     be hidden, omitted internal roles become visible, and `[]` hides nothing;
 *   - a missing user file is seeded with the defaults; malformed content is
 *     left untouched and falls back to them; seeding failure is tolerated;
 *   - `profileDir` accepts a plain path or a `file:` URL;
 *   - disposal restores the previous method, and stacked mounts unwind cleanly;
 *   - a malformed roster, an empty roster, or an unexpected filter failure
 *     leaves the answer unchanged (fail open), and an original error propagates.
 *
 *   node scripts/validate-roster-filter.cjs
 */
'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const root = path.resolve(__dirname, '..')
const ORIGINAL = Symbol.for('cordis.original')
const TARGET = 'remoteExportList'
const HIDDEN = ['worker', 'reader', 'researcher', 'reviewer', 'verifier']
const problems = []
const checks = []
const fail = (message) => problems.push(message)

const ALL_IDS = ['standard', 'lead', 'worker', 'reader', 'researcher', 'reviewer', 'verifier', 'cordis', 'my-custom']

/** A registry-shaped fake with the internal and Remote reads the unit touches. */
class FakeRegistry {
  constructor({ ids = ALL_IDS, defaultId = 'standard', fail = false } = {}) {
    this.ids = ids
    this.defaultId = defaultId
    this.fail = fail
    this.listCalls = 0
    this.remoteCalls = 0
  }
  rows() { return this.ids.map((id) => ({ id, name: id })) }
  async list() {
    this.listCalls += 1
    return this.rows()
  }
  async resolve(id) { return { id } }
  async select(id) { return id }
  async remoteExportList() {
    this.remoteCalls += 1
    if (this.fail) throw new Error('registry unavailable')
    const rows = await this.list()
    return { presets: rows.map((row) => ({ ...row, isDefault: row.id === this.defaultId })) }
  }
}

/** Mimic the proxy `ctx.get(name)` returns: methods forward to the real instance. */
function traceable(service) {
  return new Proxy(service, {
    get(target, prop, receiver) {
      if (prop === ORIGINAL) return target
      return Reflect.get(target, prop, receiver)
    },
    set(target, prop, value, receiver) {
      return Reflect.set(target, prop, value, receiver)
    },
  })
}

/**
 * A context with `ctx.get('agentPresets')` returning the traceable proxy and a
 * collecting `ctx.effect`, like the Host Loader's context.
 */
function makeCtx(service) {
  const disposers = []
  const proxy = traceable(service)
  const ctx = {
    get(name) {
      return name === 'agentPresets' ? proxy : undefined
    },
    effect(callback) {
      const dispose = callback()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
  }
  return {
    ctx,
    proxy,
    dispose() {
      while (disposers.length > 0) disposers.pop()()
    },
  }
}

/** Emulate the gateway: read the implementation off the receiver per call. */
async function viaGateway(proxy) {
  const method = Reflect.get(proxy, TARGET)
  if (typeof method !== 'function') throw new Error(`${TARGET} is not callable on the receiver`)
  return await method.apply(proxy, [])
}

const idsOf = (roster) => roster.presets.map((row) => row.id)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

async function main() {
  const unit = await import(pathToFileURL(path.join(root, 'roster-filter', 'index.js')).href)
  if (typeof unit.apply !== 'function') fail('roster-filter/index.js does not export apply')
  if (!Array.isArray(unit.inject) || !unit.inject.includes('agentPresets')) fail('roster-filter/index.js does not inject agentPresets')
  if (unit.TARGET_METHOD !== TARGET) fail(`TARGET_METHOD is ${JSON.stringify(unit.TARGET_METHOD)}, expected ${JSON.stringify(TARGET)}`)
  if (unit.ORIGINAL !== ORIGINAL) fail('ORIGINAL symbol is not Symbol.for("cordis.original")')

  // 1. Every configured role is hidden; other presets stay; internals untouched.
  {
    const service = new FakeRegistry()
    const { ctx, proxy, dispose } = makeCtx(service)
    unit.apply(ctx, { hidden: HIDDEN })
    const filtered = await viaGateway(proxy)
    checks.push(`hides roles → ${idsOf(filtered).join(',')}`)
    if (!same(idsOf(filtered), ['standard', 'lead', 'cordis', 'my-custom'])) {
      fail(`hidden roles: got ${JSON.stringify(idsOf(filtered))}, expected standard, lead, cordis, my-custom`)
    }
    if (filtered.presets.find((row) => row.id === 'standard')?.isDefault !== true) {
      fail('hidden roles: isDefault flag is not preserved')
    }
    const internal = await service.list()
    if (internal.length !== ALL_IDS.length) fail(`hidden roles: list() was filtered (got ${internal.length} rows)`)
    if ((await service.resolve('worker')).id !== 'worker') fail('hidden roles: resolve("worker") no longer works')
    if ((await service.select('reader')) !== 'reader') fail('hidden roles: select("reader") no longer works')
    const internalCalls = service.listCalls
    if (internalCalls < 2) fail('hidden roles: registry list() was not used by the wrapped export')
    dispose()
    const restored = await viaGateway(proxy)
    if (restored.presets.length !== ALL_IDS.length) fail('dispose: roster was not restored')
    if (Object.getOwnPropertyDescriptor(service, TARGET) !== undefined) fail('dispose: own property was not removed')
  }

  // 2. A hidden preset that is currently the default stays visible.
  {
    const service = new FakeRegistry({ defaultId: 'worker' })
    const { ctx, proxy } = makeCtx(service)
    unit.apply(ctx, { hidden: HIDDEN })
    const filtered = await viaGateway(proxy)
    checks.push('default preset → kept visible')
    if (!idsOf(filtered).includes('worker')) fail('default preset: hidden default was dropped from the roster')
    if (filtered.presets.find((row) => row.id === 'worker')?.isDefault !== true) fail('default preset: default row lost isDefault')
    if (idsOf(filtered).includes('reader')) fail('default preset: other hidden roles should still be removed')
  }

  // 3. Only the configured ids are hidden; an unlisted custom preset stays visible.
  {
    const service = new FakeRegistry()
    const { ctx, proxy } = makeCtx(service)
    unit.apply(ctx, { hidden: ['worker'] })
    const filtered = await viaGateway(proxy)
    checks.push('partial hidden list')
    if (!same(idsOf(filtered), ALL_IDS.filter((id) => id !== 'worker'))) {
      fail(`partial hidden: got ${JSON.stringify(idsOf(filtered))}, expected only worker removed`)
    }
  }

  // 4. Config normalization: invalid and duplicate entries are ignored.
  {
    const service = new FakeRegistry()
    const { ctx, proxy } = makeCtx(service)
    unit.apply(ctx, { hidden: ['worker', 42, 'Bad Id', 'worker', '', null, 'reader'] })
    const filtered = await viaGateway(proxy)
    const expected = ALL_IDS.filter((id) => id !== 'worker' && id !== 'reader')
    checks.push('config normalized')
    if (!same(idsOf(filtered), expected)) fail(`config normalization: got ${JSON.stringify(idsOf(filtered))}`)
  }

  // 5. Empty / non-array / missing config mounts nothing.
  for (const config of [{}, { hidden: [] }, { hidden: 'worker' }, { hidden: [42, 'Bad Id'] }, undefined, null]) {
    const service = new FakeRegistry()
    const { ctx, proxy } = makeCtx(service)
    unit.apply(ctx, config === undefined ? undefined : config)
    if (Object.getOwnPropertyDescriptor(service, TARGET) !== undefined) {
      fail(`empty config ${JSON.stringify(config)}: an own method was still installed`)
    }
    const result = await viaGateway(proxy)
    if (result.presets.length !== ALL_IDS.length) fail(`empty config ${JSON.stringify(config)}: roster changed`)
  }
  checks.push('empty/invalid config → no-op')

  // 6. Stacked mounts unwind in reverse order.
  {
    const service = new FakeRegistry()
    const a = makeCtx(service)
    const b = makeCtx(service)
    unit.apply(a.ctx, { hidden: ['worker'] })
    unit.apply(b.ctx, { hidden: ['reader'] })
    const filtered = await viaGateway(a.proxy)
    if (idsOf(filtered).includes('worker') || idsOf(filtered).includes('reader')) {
      fail(`stacked mounts: got ${JSON.stringify(idsOf(filtered))}, expected worker and reader hidden`)
    }
    b.dispose()
    const afterOne = await viaGateway(a.proxy)
    if (!idsOf(afterOne).includes('reader') || idsOf(afterOne).includes('worker')) {
      fail(`stacked mounts after one dispose: got ${JSON.stringify(idsOf(afterOne))}`)
    }
    a.dispose()
    const restored = await viaGateway(a.proxy)
    if (restored.presets.length !== ALL_IDS.length) fail('stacked mounts: roster not restored after both disposals')
    checks.push('stacked mounts unwind')
  }

  // 7. Fail open on malformed rosters and empty rosters.
  {
    const weird = [
      { presets: [] },
      { presets: 'not-an-array' },
      {},
      null,
      { presets: [null, 'x', { id: 'worker', isDefault: false }] },
    ]
    for (const value of weird) {
      const service = { remoteExportList: async () => value }
      const { ctx, proxy } = makeCtx(service)
      unit.apply(ctx, { hidden: HIDDEN })
      const result = await viaGateway(proxy)
      if (value === null || typeof value !== 'object' || !Array.isArray(value.presets)) {
        if (result !== value) fail(`malformed roster ${JSON.stringify(value)} was changed`)
      } else if (value.presets.length === 0) {
        if (result !== value) fail('empty roster was replaced instead of passed through')
      } else {
        const kept = result.presets.filter((row) => row !== null && typeof row === 'object' && row.id === 'worker' && row.isDefault === false)
        if (kept.length !== 0) fail('weird roster: a non-default worker row was not hidden')
        if (result.presets.length !== 2) fail(`weird roster: expected null and string rows preserved, got ${result.presets.length}`)
      }
    }
    checks.push('malformed/empty roster → fail open')
  }

  // 8. An original method failure propagates unchanged.
  {
    const service = new FakeRegistry({ fail: true })
    const { ctx, proxy } = makeCtx(service)
    unit.apply(ctx, { hidden: HIDDEN })
    let caught
    try {
      await viaGateway(proxy)
    } catch (error) {
      caught = error
    }
    if (caught === undefined || caught.message !== 'registry unavailable') {
      fail(`original failure: got ${caught ? caught.message : 'no error'}, expected "registry unavailable"`)
    } else {
      checks.push('original error propagates')
    }
  }

  // 9. originalOf: traceable proxy → target; plain object → itself; null → undefined.
  {
    const target = { remoteExportList() {} }
    const proxy = traceable(target)
    if (unit.originalOf(proxy) !== target) fail('originalOf: proxy did not resolve to the real instance')
    if (unit.originalOf(target) !== target) fail('originalOf: plain object did not resolve to itself')
    if (unit.originalOf(null) !== undefined) fail('originalOf: null must resolve to undefined')
    checks.push('originalOf resolves traceable proxy and plain service')
  }

  // 10. A missing agentPresets service is tolerated.
  {
    const ctx = { effect(cb) { return cb() }, get() { return undefined } }
    try {
      unit.apply(ctx, { hidden: HIDDEN })
    } catch (error) {
      fail(`missing service threw: ${error.message}`)
    }
    checks.push('missing agentPresets service tolerated')
  }

  // 11. User visibility file: a valid array fully replaces the row default.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-roster-filter-'))
  try {
    const writeVisibility = (name, content) => {
      const dir = path.join(tmp, name)
      fs.mkdirSync(dir, { recursive: true })
      fs.writeFileSync(path.join(dir, 'subagent-only-presets.json'), content, 'utf8')
      return dir
    }
    {
      const dir = writeVisibility('custom', JSON.stringify(['worker', 'my-custom']))
      const service = new FakeRegistry()
      const { ctx, proxy } = makeCtx(service)
      unit.apply(ctx, { hidden: HIDDEN, profileDir: dir })
      const filtered = await viaGateway(proxy)
      checks.push(`user list replaces defaults → ${idsOf(filtered).join(',')}`)
      const expected = ALL_IDS.filter((id) => id !== 'worker' && id !== 'my-custom')
      if (!same(idsOf(filtered), expected)) {
        fail(`user list: got ${JSON.stringify(idsOf(filtered))}, expected ${JSON.stringify(expected)}`)
      }
      if (!idsOf(filtered).includes('reader')) fail('user list: unlisted default role should become visible')
    }
    {
      const dir = writeVisibility('empty', '[]\n')
      const service = new FakeRegistry()
      const { ctx, proxy } = makeCtx(service)
      unit.apply(ctx, { hidden: HIDDEN, profileDir: dir })
      if (Object.getOwnPropertyDescriptor(service, TARGET) !== undefined) {
        fail('empty user list: a filter was installed even though nothing is hidden')
      }
      const roster = await viaGateway(proxy)
      if (roster.presets.length !== ALL_IDS.length) fail('empty user list: roster should expose every preset')
      checks.push('empty user list → nothing hidden')
    }
    {
      const dir = path.join(tmp, 'missing')
      fs.mkdirSync(dir, { recursive: true })
      const service = new FakeRegistry()
      const { ctx, proxy } = makeCtx(service)
      unit.apply(ctx, { hidden: HIDDEN, profileDir: dir })
      const seededPath = path.join(dir, 'subagent-only-presets.json')
      if (!fs.existsSync(seededPath)) {
        fail('missing user file: defaults were not seeded')
      } else {
        const seeded = JSON.parse(fs.readFileSync(seededPath, 'utf8'))
        if (!same(seeded, HIDDEN)) fail(`missing user file: seeded ${JSON.stringify(seeded)}`)
      }
      const filtered = await viaGateway(proxy)
      const expected = ALL_IDS.filter((id) => !HIDDEN.includes(id))
      if (!same(idsOf(filtered), expected)) fail(`missing user file: got ${JSON.stringify(idsOf(filtered))}`)
      checks.push('missing user file → seeded with defaults')
    }
    for (const [name, content] of [['bad-json', '{ not json'], ['object', '{"hidden":["worker"]}'], ['string', '"worker"']]) {
      const dir = writeVisibility(name, content)
      const service = new FakeRegistry()
      const { ctx, proxy } = makeCtx(service)
      unit.apply(ctx, { hidden: HIDDEN, profileDir: dir })
      const filtered = await viaGateway(proxy)
      const expected = ALL_IDS.filter((id) => !HIDDEN.includes(id))
      if (!same(idsOf(filtered), expected)) fail(`${name}: malformed user file did not fall back to defaults`)
      const after = fs.readFileSync(path.join(dir, 'subagent-only-presets.json'), 'utf8')
      if (after !== content) fail(`${name}: malformed user file was modified`)
      checks.push(`malformed user file (${name}) → defaults, untouched`)
    }
    {
      const dir = writeVisibility('normalized', JSON.stringify(['worker', 42, 'Bad Id', 'worker']))
      const service = new FakeRegistry()
      const { ctx, proxy } = makeCtx(service)
      unit.apply(ctx, { hidden: HIDDEN, profileDir: dir })
      const filtered = await viaGateway(proxy)
      if (!idsOf(filtered).includes('reader') || idsOf(filtered).includes('worker')) {
        fail(`normalized user list: got ${JSON.stringify(idsOf(filtered))}`)
      }
      checks.push('user list entries normalized')
    }
    {
      const dir = writeVisibility('file-url', JSON.stringify(['reader']))
      const service = new FakeRegistry()
      const { ctx, proxy } = makeCtx(service)
      unit.apply(ctx, { hidden: ['worker'], profileDir: pathToFileURL(dir).href })
      const filtered = await viaGateway(proxy)
      if (!idsOf(filtered).includes('worker') || idsOf(filtered).includes('reader')) {
        fail(`file URL: got ${JSON.stringify(idsOf(filtered))}`)
      }
      checks.push('profileDir file: URL')
    }
    {
      const dir = path.join(tmp, 'no-such-dir')
      const service = new FakeRegistry()
      const { ctx, proxy } = makeCtx(service)
      unit.apply(ctx, { hidden: HIDDEN, profileDir: dir })
      const filtered = await viaGateway(proxy)
      const expected = ALL_IDS.filter((id) => !HIDDEN.includes(id))
      if (!same(idsOf(filtered), expected)) fail('seed failure: defaults were not applied')
      if (fs.existsSync(path.join(dir, 'subagent-only-presets.json'))) fail('seed failure: file unexpectedly appeared')
      checks.push('seed failure tolerated, defaults used')
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

main()
  .then(() => {
    if (problems.length > 0) {
      console.error('FAIL')
      for (const problem of problems) console.error(` - ${problem}`)
      process.exit(1)
    }
    console.log('OK roster-filter/index.js (user list controls subagent-only presets in agentPresets/list)')
    for (const check of checks) console.log(` - ${check}`)
  })
  .catch((error) => {
    console.error('FAIL')
    console.error(` - roster-filter validator threw: ${error.message}`)
    process.exit(1)
  })
