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
 *   - the snapshot groups children by preset (`<preset id> ×<count>` with the
 *     labels joined by `、` in the row's details card), skips children that do
 *     not record a preset, and returns an empty list for an empty catalog (so
 *     the panel renders no section at all).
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
/** The shipped subagents activity's own order; ours sorts right after it. */
const SUBAGENTS_ORDER = 200
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const problems = []
const notes = []
const fail = (message) => problems.push(message)

/** The Session store snapshot every `getSnapshot` read returns. */
let sessionState = { projectionsBySession: {}, byId: {} }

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
  },
  locale: { resolveText: (text) => text.en },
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
  /** The loader hands the factory a `require`; this artifact may not need one. */
  const requireStub = (specifier) => {
    throw new Error(`the browser artifact requested an unsupported module: ${specifier}`)
  }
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
 * @returns {object} a `ctx.sessions.list` snapshot
 */
function catalogState(entries, presets) {
  return {
    projectionsBySession: { root: { values: { subagentCatalog: entries } } },
    byId: Object.fromEntries(Object.entries(presets).map(([id, preset]) => [id, { projectionValues: { agentPreset: preset } }])),
  }
}

/**
 * Assert the activity contract and the grouping it reports.
 * @param {object} activity the registered activity
 */
function checkActivity(activity) {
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
  try {
    snapshot.subscribe(() => {})
  } catch (error) {
    fail(`the activity subscribe() throws: ${error.message}`)
  }
  notes.push(`artifact ${manifest.name}: activity ${ACTIVITY_ID} on ${PANEL_SERVICE}`)
  notes.push(`artifact ${manifest.name}: preset rows carry their child labels in the details card`)
}

function check(artifactPath) {
  const entry = loadArtifact(fs.readFileSync(artifactPath, 'utf8'))
  if (entry === undefined) return
  if (entry.id !== manifest.name) fail(`artifact id is ${JSON.stringify(entry.id)}, expected ${JSON.stringify(manifest.name)}`)
  if (typeof entry.factory !== 'function') {
    fail('artifact entry has no factory')
    return
  }
  let plugin
  try {
    plugin = entry.factory()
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
  for (const required of ['sessions', 'locale']) {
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
  checkActivity(clientScope.activities[0])
}

const clientExport = manifest.exports?.['./client']
if (typeof clientExport !== 'string') {
  fail(`exports["./client"] is ${JSON.stringify(clientExport)}, expected a string path`)
} else {
  const artifactPath = path.resolve(root, clientExport)
  if (!fs.existsSync(artifactPath)) fail(`${clientExport} does not exist`)
  else check(artifactPath)
}

if (problems.length > 0) {
  console.error('FAIL')
  for (const problem of problems) console.error(` - ${problem}`)
  process.exit(1)
}
console.log(`OK ${clientExport} (browser artifact)`)
for (const note of notes) console.log(` - ${note}`)
