#!/usr/bin/env node
/**
 * Offline smoke check for the bundle's browser artifact.
 *
 * `package.json` `dsh.client` + `exports["./client"]` make this package a
 * dual-face bundle: the package-root Loader row mounts the host half, and the
 * browser loads `preset-label/client.js` as a `window.__ModuleLoader__` factory.
 * A mistake there is only visible in a running Desktop page, and a page reload
 * needs a full app restart, so this script runs the artifact the way the module
 * loader does — stub `window.__ModuleLoader__`, call the factory, mount the
 * plugin against a fake client context — and then reads the registered activity
 * with fake Session projections.
 *
 * It asserts:
 *   - the factory registers under the package name and returns a plugin with
 *     `apply` plus the `sessions` / `locale` injections;
 *   - `apply` waits for `sessionPanelActivities` and registers exactly one
 *     activity: id `subagent-presets`, order after the shipped subagents
 *     activity, no header-island presence, a localized title, and an `observe`
 *     snapshot per Session;
 *   - the snapshot groups reachable descendants by preset (`<preset id>
 *     ×<count>` with the labels joined by `、` in the row's details card),
 *     mirrors the shipped label fallback (label, Session title, entry name,
 *     id), skips children that do not record a preset, excludes `external`
 *     entries, survives catalog cycles, and returns an empty list for an empty
 *     catalog (so the panel renders no section at all);
 *   - subscribing refreshes the parent's projections once, and a rejected
 *     refresh does not surface as an unhandled rejection.
 *   - the artifact injects `slots` and registers exactly one slot entry on
 *     `conversation.session.panel.activity.item.details` keyed by the shipped
 *     `subagents` activity, with the hover copy registered in the locale
 *     service; its component renders `Preset: <preset>` (zh `预设：<preset>`)
 *     from the child Session's `agentPreset` projection through the standard
 *     sessions selector hook, and returns null when no preset is recorded.
 *
 *   node scripts/validate-client.cjs
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
/** Service the activity registers on; the Session panel provides it. */
const PANEL_SERVICE = 'sessionPanelActivities'
/** The activity id the artifact must claim. */
const ACTIVITY_ID = 'subagent-presets'
/** The shipped subagents activity's id; key of its per-row slot entries. */
const SUBAGENTS_ACTIVITY_ID = 'subagents'
/** The shipped hover-card body slot for one activity's item rows. */
const ROW_DETAILS_SLOT = 'conversation.session.panel.activity.item.details'
/** The shipped subagents activity's own order; ours sorts right after it. */
const SUBAGENTS_ORDER = 200
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const problems = []
const notes = []
const fail = (message) => problems.push(message)

/** The Session store snapshot every `getSnapshot` read returns. */
let sessionState = { projectionsBySession: {}, byId: {} }
/** Session ids passed to the fake `refreshProjections`. */
let refreshCalls = []
/** What the fake `refreshProjections` returns or throws. */
let refreshImpl = () => Promise.resolve()
/** Locale registrations made by the artifact. */
const localeRegistrations = []
/** Slot names the artifact asked to inject. */
const slotRequests = []
/** Slot registrations made by the artifact. */
const slotRegistrations = []
/** React stub: components are plain functions returning element trees. */
const ReactStub = {
  createElement(type, props, ...children) {
    return { type, props: props ?? {}, children }
  },
}
/** Module stub the loader hands the factory; only `react` is supported. */
const requireStub = (specifier) => {
  if (specifier === 'react') return ReactStub
  throw new Error(`the browser artifact requested an unsupported module: ${specifier}`)
}

/** Fake browser context: enough of `ctx` for the artifact's `apply`. */
const clientContext = {
  effect(callback) {
    callback()
    return () => {}
  },
  inject(services, callback) {
    const requested = Array.isArray(services) ? services : [services]
    if (!requested.includes(PANEL_SERVICE)) {
      fail(`the artifact injects ${JSON.stringify(requested)}, expected ${JSON.stringify(PANEL_SERVICE)}`)
    }
    callback(clientScope)
  },
  sessions: {
    list: {
      getSnapshot: () => sessionState,
      subscribe: (listener) => {
        if (typeof listener !== 'function') fail('the artifact subscribes with something that is not a function')
        return () => {}
      },
    },
    refreshProjections: (sessionId) => {
      refreshCalls.push(sessionId)
      return refreshImpl(sessionId)
    },
  },
  locale: {
    resolveText: (text) => text.en,
    register(ns, localeOrDicts, dict) {
      const dicts = typeof localeOrDicts === 'string'
        ? { [localeOrDicts]: dict }
        : localeOrDicts
      localeRegistrations.push({ ns, dicts })
      return () => {}
    },
  },
  slots: {
    inject(slotName, callback) {
      slotRequests.push(slotName)
      return callback()
    },
    register(options, component) {
      slotRegistrations.push({ options, component })
      return () => {}
    },
  },
}

/** The scoped context `ctx.inject` hands to the artifact. */
const clientScope = {
  effect(callback) {
    callback()
    return () => {}
  },
  sessionPanelActivities: {
    register(activity) {
      clientScope.activities.push(activity)
      return () => {}
    },
  },
  activities: [],
}

/**
 * Load the artifact the way the module loader does.
 * @param {string} source artifact source
 * @returns {object|undefined} the registered entry
 */
function loadArtifact(source) {
  const loaded = []
  const windowStub = { __ModuleLoader__: { load: (entry) => loaded.push(entry) } }
  try {
    // eslint-disable-next-line no-new-func
    new Function('window', 'require', source)(windowStub, requireStub)
  } catch (error) {
    fail(`the artifact throws while loading: ${error.message}`)
    return undefined
  }
  if (loaded.length !== 1) {
    fail(`the artifact registered ${loaded.length} module-loader entries, expected 1`)
    return undefined
  }
  return loaded[0]
}

/**
 * Session-store state with one parent catalog and per-child preset projections.
 * @param {object[]} entries parent `subagentCatalog` entries
 * @param {Record<string, string>} presets child Session id -> recorded preset
 * @param {{ catalogs?: Record<string, object[]>, summaries?: Record<string, object> }} [extra]
 *   descendant catalogs and additional Session summaries
 * @returns {object} a `ctx.sessions.list` snapshot
 */
function catalogState(entries, presets, extra = {}) {
  const projectionsBySession = { root: { values: { subagentCatalog: entries } } }
  for (const [id, childEntries] of Object.entries(extra.catalogs ?? {})) {
    projectionsBySession[id] = { values: { subagentCatalog: childEntries } }
  }
  const byId = {}
  for (const [id, preset] of Object.entries(presets)) {
    byId[id] = { projectionValues: { agentPreset: preset } }
  }
  for (const [id, summary] of Object.entries(extra.summaries ?? {})) {
    byId[id] = { ...(byId[id] ?? {}), ...summary }
  }
  return { projectionsBySession, byId }
}

/**
 * Assert the activity contract and the grouping it reports.
 * @param {object} activity the registered activity
 */
async function checkActivity(activity) {
  if (activity.id !== ACTIVITY_ID) fail(`activity id is ${JSON.stringify(activity.id)}, expected ${JSON.stringify(ACTIVITY_ID)}`)
  if (!(activity.order > SUBAGENTS_ORDER)) {
    fail(`activity order is ${JSON.stringify(activity.order)}, expected it after the subagents activity (${SUBAGENTS_ORDER})`)
  }
  if (activity.showOnIsland !== false) fail('activity must stay off the Session island (showOnIsland: false)')
  if (typeof activity.observe !== 'function') {
    fail('activity has no observe()')
    return
  }
  if (activity.title() !== 'Subagent presets') fail(`activity title is ${JSON.stringify(activity.title())}, expected the English title`)

  const items = (state) => {
    sessionState = state
    return activity.observe('root').getSnapshot()
  }

  sessionState = catalogState(
    [
      { id: 'c1', mode: 'continuable', label: 'probe-worker' },
      { id: 'c2', mode: 'continuable', label: 'probe-reader' },
      { id: 'c3', mode: 'continuable', label: 'probe-inherit' },
      { id: 'c4', mode: 'continuable', label: 'probe-worker-2' },
    ],
    { c1: 'worker', c2: 'reader', c4: 'worker' },
  )
  const snapshot = activity.observe('root')
  const grouped = snapshot.getSnapshot()
  if (!Array.isArray(grouped) || grouped.length !== 2) {
    fail(`the activity reported ${Array.isArray(grouped) ? grouped.length : typeof grouped} rows, expected 2 preset groups`)
  } else {
    const worker = grouped.find((item) => item.id === 'worker')
    const reader = grouped.find((item) => item.id === 'reader')
    if (worker === undefined) fail('the activity is missing the worker group')
    else {
      if (worker.text !== 'worker \u00d72') fail(`the worker row reads ${JSON.stringify(worker.text)}, expected "worker ×2"`)
      const line = JSON.stringify(worker.details?.description)
      if (!line.includes('probe-worker\u3001probe-worker-2')) {
        fail('the worker row does not join its labels with 、 in the details card')
      }
      if (line.includes('probe-inherit')) fail('the worker row lists a child that records no preset')
    }
    if (reader === undefined) fail('the activity is missing the reader group')
    else if (reader.text !== 'reader \u00d71') fail(`the reader row reads ${JSON.stringify(reader.text)}, expected "reader ×1"`)
    for (const item of grouped) {
      if (item.status !== 'inactive') fail(`row ${item.id} has status ${JSON.stringify(item.status)}, expected "inactive"`)
      if (item.time !== null) fail(`row ${item.id} has time ${JSON.stringify(item.time)}, expected null (no live timer)`)
    }
  }

  // A new Session-store snapshot must be re-grouped rather than served from cache.
  if (items(catalogState([{ id: 'c1', mode: 'continuable', label: 'late' }], { c1: 'cordis' })).length !== 1) {
    fail('the activity did not recompute its rows after the Session store published a new snapshot')
  }
  if (items(catalogState([], {})).length !== 0) {
    fail('the activity reports rows for an empty catalog; the panel must render no section')
  }
  if (items(catalogState([{ id: 'c9', mode: 'continuable', label: 'no-preset' }], {})).length !== 0) {
    fail('the activity reports rows when no child records a preset')
  }

  // Label fallback mirrors the shipped describeCatalogEntry: label, then
  // Session title, then entry name (continuable/external) or id; a missing
  // entry.name must never drop the child.
  const fallback = items(catalogState(
    [
      { id: 'one-named', mode: 'one-shot', name: 'one-shot-name' },
      { id: 'one-idonly', mode: 'one-shot' },
      { id: 'unknown-named', mode: 'unknown', name: 'unknown-name' },
      { id: 'unknown-idonly', mode: 'unknown' },
      { id: 'continuable-named', mode: 'continuable', name: 'continuable-name' },
      { id: 'continuable-idonly', mode: 'continuable' },
      { id: 'titled', mode: 'one-shot', name: 'ignored-name' },
    ],
    {
      'one-named': 'worker',
      'one-idonly': 'worker',
      'unknown-named': 'worker',
      'unknown-idonly': 'worker',
      'continuable-named': 'worker',
      'continuable-idonly': 'worker',
      titled: 'worker',
    },
    { summaries: { titled: { title: 'session-title' } } },
  ))
  if (!Array.isArray(fallback) || fallback.length !== 1 || fallback[0].text !== 'worker \u00d77') {
    fail(`fallback labels produced ${JSON.stringify(fallback.map((item) => item.text))}, expected one "worker ×7" row`)
  } else {
    const joined = fallback[0].details?.description?.[0]
    // One-shot/unknown modes use the id per the shipped entryName(); only
    // continuable/external modes prefer entry.name.
    const expected = 'one-named\u3001one-idonly\u3001unknown-named\u3001unknown-idonly\u3001continuable-name\u3001continuable-idonly\u3001session-title'
    if (joined !== expected) {
      fail(`label fallback reads ${JSON.stringify(joined)}, expected ${JSON.stringify(expected)}`)
    }
  }

  // Grandchildren join the same preset group, including under a child that
  // records no preset of its own.
  const nested = items(catalogState(
    [
      { id: 'child-a', mode: 'continuable', name: 'child-a-name' },
      { id: 'child-silent', mode: 'continuable', label: 'silent-child' },
    ],
    { 'child-a': 'worker', 'grand-worker': 'worker', 'grand-reader': 'reader' },
    {
      summaries: { 'child-silent': {} },
      catalogs: {
        'child-a': [{ id: 'grand-worker', mode: 'continuable', label: 'grand-worker-label' }],
        'child-silent': [{ id: 'grand-reader', mode: 'one-shot' }],
      },
    },
  ))
  if (!Array.isArray(nested) || nested.length !== 2) {
    fail(`nested catalogs produced ${Array.isArray(nested) ? nested.length : typeof nested} rows, expected 2 preset groups`)
  } else {
    const worker = nested.find((item) => item.id === 'worker')
    const reader = nested.find((item) => item.id === 'reader')
    if (worker === undefined) fail('grandchildren are missing from the worker group')
    else {
      if (worker.text !== 'worker \u00d72') fail(`nested worker row reads ${JSON.stringify(worker.text)}, expected "worker ×2"`)
      const joined = worker.details?.description?.[0]
      if (joined !== 'child-a-name\u3001grand-worker-label') {
        fail(`nested worker labels read ${JSON.stringify(joined)}, expected "child-a-name、grand-worker-label"`)
      }
    }
    if (reader === undefined) fail('a grandchild under a child with no preset is not grouped')
    else if (reader.text !== 'reader \u00d71' || reader.details?.description?.[0] !== 'grand-reader') {
      fail(`nested reader row reads ${JSON.stringify(reader.text)} / ${JSON.stringify(reader.details?.description)}, expected "reader ×1" / ["grand-reader"]`)
    }
  }

  // External entries are neither counted nor descended into.
  const external = items(catalogState(
    [
      { id: 'ext', mode: 'external', label: 'ext-label', name: 'ext-name' },
      { id: 'local', mode: 'continuable', label: 'local-label' },
    ],
    { ext: 'worker', 'ext-child': 'worker', local: 'worker' },
    {
      catalogs: {
        ext: [{ id: 'ext-child', mode: 'continuable', label: 'hidden-under-external' }],
      },
    },
  ))
  if (!Array.isArray(external) || external.length !== 1 || external[0].text !== 'worker \u00d71') {
    fail(`external catalog entries produced ${JSON.stringify(external.map((item) => item.text))}, expected one "worker ×1" row`)
  } else {
    const joined = external[0].details?.description?.[0]
    if (joined !== 'local-label') {
      fail(`external labels leaked into the worker row: ${JSON.stringify(joined)}`)
    }
  }

  // Catalog cycles terminate and count each Session once.
  const cyclic = items(catalogState(
    [
      { id: 'cycle-a', mode: 'continuable', label: 'cycle-a-label' },
      { id: 'root', mode: 'continuable', label: 'root-loop' },
    ],
    { 'cycle-a': 'worker', 'cycle-b': 'worker' },
    {
      catalogs: {
        'cycle-a': [
          { id: 'cycle-b', mode: 'continuable', label: 'cycle-b-label' },
          { id: 'cycle-a', mode: 'continuable', label: 'cycle-a-loop' },
        ],
        'cycle-b': [
          { id: 'cycle-a', mode: 'continuable', label: 'cycle-a-again' },
          { id: 'root', mode: 'continuable', label: 'root-again' },
        ],
      },
    },
  ))
  if (!Array.isArray(cyclic) || cyclic.length !== 1 || cyclic[0].text !== 'worker \u00d72') {
    fail(`cyclic catalog produced ${JSON.stringify(cyclic.map((item) => item.text))}, expected one "worker ×2" row`)
  } else if (cyclic[0].details?.description?.[0] !== 'cycle-a-label\u3001cycle-b-label') {
    fail(`cyclic catalog labels read ${JSON.stringify(cyclic[0].details?.description?.[0])}, expected "cycle-a-label、cycle-b-label"`)
  }

  try {
    snapshot.subscribe(() => {})
  } catch (error) {
    fail(`the activity subscribe() throws: ${error.message}`)
  }

  // Subscribing refreshes the parent's projections exactly once and leaves
  // getSnapshot free of side effects.
  refreshCalls = []
  refreshImpl = () => Promise.resolve()
  const refreshing = activity.observe('refresh-root')
  refreshing.getSnapshot()
  if (refreshCalls.length !== 0) {
    fail(`getSnapshot triggered ${refreshCalls.length} refreshProjections calls, expected 0`)
  }
  const offOne = refreshing.subscribe(() => {})
  const offTwo = refreshing.subscribe(() => {})
  if (refreshCalls.length !== 1 || refreshCalls[0] !== 'refresh-root') {
    fail(`subscribe triggered refreshProjections with ${JSON.stringify(refreshCalls)}, expected ["refresh-root"] once`)
  }
  if (typeof offOne !== 'function' || typeof offTwo !== 'function') {
    fail('subscribe must return the Session store unsubscribe function')
  }

  // A rejected refresh is swallowed, not surfaced as an unhandled rejection.
  const unhandled = []
  const onUnhandled = (reason) => unhandled.push(reason)
  process.on('unhandledRejection', onUnhandled)
  try {
    refreshImpl = () => Promise.reject(new Error('projection refresh failed'))
    activity.observe('reject-root').subscribe(() => {})
    await new Promise((resolve) => setImmediate(resolve))
    if (unhandled.length !== 0) {
      fail(`a rejected refreshProjections surfaced as ${unhandled.length} unhandled rejection(s)`)
    }
  } finally {
    process.off('unhandledRejection', onUnhandled)
    refreshImpl = () => Promise.resolve()
  }

  // Missing refreshProjections is tolerated (the Session store may not expose it).
  const savedRefresh = clientContext.sessions.refreshProjections
  clientContext.sessions.refreshProjections = undefined
  try {
    activity.observe('missing-refresh').subscribe(() => {})
  } catch (error) {
    fail(`subscribe() throws when refreshProjections is absent: ${error.message}`)
  } finally {
    clientContext.sessions.refreshProjections = savedRefresh
  }
  notes.push(`artifact ${manifest.name}: activity ${ACTIVITY_ID} on ${PANEL_SERVICE}`)
  notes.push(`artifact ${manifest.name}: preset rows carry their child labels in the details card`)
  notes.push(`artifact ${manifest.name}: descendants, external entries, cycles, label fallback, and refresh handling checked`)
}

/**
 * Assert the shipped per-row hover-card slot registration and what the
 * registered component renders from the Session store.
 */
function checkSlots() {
  if (JSON.stringify(slotRequests) !== JSON.stringify([ROW_DETAILS_SLOT])) {
    fail(`the artifact injects slots ${JSON.stringify(slotRequests)}, expected only ${JSON.stringify([ROW_DETAILS_SLOT])}`)
  }
  if (slotRegistrations.length !== 1) {
    fail(`the artifact registered ${slotRegistrations.length} slot entries, expected 1`)
    return
  }
  const { options, component } = slotRegistrations[0]
  if (options?.name !== ROW_DETAILS_SLOT) {
    fail(`slot entry name is ${JSON.stringify(options?.name)}, expected ${JSON.stringify(ROW_DETAILS_SLOT)}`)
  }
  if (options?.key !== SUBAGENTS_ACTIVITY_ID) {
    fail(`slot entry key is ${JSON.stringify(options?.key)}, expected ${JSON.stringify(SUBAGENTS_ACTIVITY_ID)}`)
  }
  if (typeof component !== 'function') {
    fail('the hover slot entry has no component function')
    return
  }
  const ns = options?.locale
  if (typeof ns !== 'string' || ns === '') {
    fail('the hover slot entry must pass its locale namespace')
    return
  }
  const registration = localeRegistrations.find((entry) => entry.ns === ns)
  if (registration === undefined) {
    fail(`the hover slot uses locale namespace ${JSON.stringify(ns)} the artifact never registered`)
    return
  }
  const enDict = registration.dicts?.en
  const zhDict = registration.dicts?.zh
  if (enDict === undefined || zhDict === undefined) {
    fail('the hover locale must register both en and zh dictionaries')
    return
  }
  const key = Object.keys(enDict).find((candidate) =>
    typeof enDict[candidate] === 'string' && enDict[candidate].includes('{preset}'))
  if (key === undefined) {
    fail('the hover locale en dictionary has no {preset} template')
    return
  }
  if (typeof zhDict[key] !== 'string') {
    fail(`the hover locale zh dictionary is missing ${JSON.stringify(key)}`)
  }
  const translate = (dict) => (k, params) => {
    let text = dict[k]
    if (typeof text !== 'string') return k
    if (params !== undefined) {
      text = text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
    }
    return text
  }
  sessionState = {
    projectionsBySession: {},
    byId: {
      child: { projectionValues: { agentPreset: 'cordis' } },
      other: { projectionValues: { agentPreset: 'worker' } },
      blank: { projectionValues: {} },
    },
  }
  const useSessions = (selector) => selector(sessionState)
  const render = (itemId, t) => component({ itemId, useSessions, t })
  const textOf = (element) => {
    if (element === null || element === undefined) return ''
    if (typeof element === 'object') return [...(element.children ?? [])].join('')
    return String(element)
  }
  const element = render('child', translate(enDict))
  if (element === null || typeof element !== 'object') {
    fail('the hover component rendered nothing for a child that records a preset')
  } else {
    if (element.props?.['data-subagent-preset'] !== 'cordis') {
      fail(`the hover component carries data-subagent-preset ${JSON.stringify(element.props?.['data-subagent-preset'])}, expected "cordis"`)
    }
    if (textOf(element) !== 'Preset: cordis') {
      fail(`the hover component reads ${JSON.stringify(textOf(element))}, expected "Preset: cordis"`)
    }
  }
  if (textOf(render('child', translate(zhDict))) !== '预设：cordis') {
    fail(`the hover component reads ${JSON.stringify(textOf(render('child', translate(zhDict))))} in zh, expected "预设：cordis"`)
  }
  if (textOf(render('other', translate(enDict))) !== 'Preset: worker') {
    fail('the hover component does not follow the row itemId to that child Session preset')
  }
  for (const itemId of ['blank', 'missing', '']) {
    const empty = render(itemId, translate(enDict))
    if (empty !== null && empty !== undefined) {
      fail(`the hover component rendered something for ${JSON.stringify(itemId)} without a recorded preset`)
    }
  }
  notes.push(`artifact ${manifest.name}: ${ROW_DETAILS_SLOT} key ${SUBAGENTS_ACTIVITY_ID} renders the child preset in the row hover card`)
}

async function check(artifactPath) {
  const entry = loadArtifact(fs.readFileSync(artifactPath, 'utf8'))
  if (entry === undefined) return
  if (entry.id !== manifest.name) fail(`artifact id is ${JSON.stringify(entry.id)}, expected ${JSON.stringify(manifest.name)}`)
  if (typeof entry.factory !== 'function') {
    fail('artifact entry has no factory')
    return
  }
  let plugin
  try {
    plugin = entry.factory(requireStub)
  } catch (error) {
    fail(`artifact factory throws: ${error.message}`)
    return
  }
  if (plugin === undefined || plugin === null) return
  if (typeof plugin.apply !== 'function') {
    fail('artifact plugin has no apply()')
    return
  }
  const injected = Array.isArray(plugin.inject) ? plugin.inject : []
  for (const required of ['sessions', 'locale', 'slots']) {
    if (!injected.includes(required)) fail(`artifact plugin does not inject ${required} (got ${JSON.stringify(injected)})`)
  }
  try {
    plugin.apply(clientContext)
  } catch (error) {
    fail(`the artifact apply() throws: ${error.message}`)
    return
  }
  if (clientScope.activities.length !== 1) {
    fail(`the artifact registered ${clientScope.activities.length} activities, expected 1`)
    return
  }
  await checkActivity(clientScope.activities[0])
  checkSlots()
}

async function main() {
  const clientExport = manifest.exports?.['./client']
  if (typeof clientExport !== 'string') {
    fail(`exports["./client"] is ${JSON.stringify(clientExport)}, expected a string path`)
  } else {
    const artifactPath = path.resolve(root, clientExport)
    if (!fs.existsSync(artifactPath)) fail(`${clientExport} does not exist`)
    else await check(artifactPath)
  }

  if (problems.length > 0) {
    console.error('FAIL')
    for (const problem of problems) console.error(` - ${problem}`)
    process.exit(1)
  }
  console.log(`OK ${clientExport} (browser artifact)`)
  for (const note of notes) console.log(` - ${note}`)
}

main().catch((error) => {
  console.error('FAIL')
  console.error(` - validator crashed: ${error && error.stack ? error.stack : error}`)
  process.exit(1)
})
