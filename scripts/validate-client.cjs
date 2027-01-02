#!/usr/bin/env node
/**
 * Offline smoke check for the bundle's `preset-label` unit (Host projection +
 * browser artifact).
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
 *   - the Host half registers the `presetSelectTurnOutcome` summary projection
 *     on `sessionProjections`, maps completed/aborted/blocked/error (and folds
 *     unknown kinds into `other`), ignores fork-inherited events before the
 *     boundary, and leaves unrelated events as the same state reference;
 *   - `presetSelectTaskReport` keeps the full normalized report with its `at`
 *     time and `turn`, and `presetSelectTaskReportTool` records whether the
 *     latest request header exposes `task_report`;
 *   - the factory registers under the package name and returns a plugin with
 *     `apply` plus the `sessions` / `locale` / `slots` / `uiSession` /
 *     `uiSession:sessionStatus` injections;
 *   - `apply` waits for `sessionPanelActivities` and registers exactly one
 *     activity: id `subagent-presets`, order after the shipped subagents
 *     activity, no header-island presence, a localized title, and an `observe`
 *     snapshot per Session;
 *   - the snapshot groups reachable descendants by preset and reports each
 *     group's real aggregate state (running / failed / interrupted / done /
 *     inactive) from the live Session status map, the Host outcome projection,
 *     and the shipped `subagentTiming` fallback; row text and hover status name
 *     the counts, hover lines list each child with its own state and label, and
 *     an inactive child explains that no run is recorded yet;
 *   - mirrors the shipped label fallback (label, Session title, entry name, id),
 *     skips children that do not record a preset, excludes `external` entries,
 *     survives catalog cycles, and returns an empty list for an empty catalog;
 *   - subscribing listens to Session list, Session status, and locale changes,
 *     refreshes the parent's projections once, and a rejected refresh does not
 *     surface as an unhandled rejection;
 *   - the artifact injects `slots` and registers exactly one slot entry on
 *     `conversation.session.panel.activity.item.details` keyed by the shipped
 *     `subagents` activity, with the hover copy registered in the locale
 *     service; its component renders `Preset: <preset>` (zh `预设：<preset>`)
 *     from the child Session's `agentPreset` projection through the standard
 *     sessions selector hook, renders only the report status and a clamped,
 *     shortened one-line summary (never the full report details), marks reports
 *     from earlier turns and missing reports on teammates that expose
 *     `task_report`, and returns null when no preset is recorded.
 *
 *   node scripts/validate-client.cjs
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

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
/** Summary projection key registered by the Host half and read by the browser. */
const TURN_OUTCOME_KEY = 'presetSelectTurnOutcome'
/** Latest task-report projection key registered by the Host half. */
const TASK_REPORT_KEY = 'presetSelectTaskReport'
/** Projection key saying whether the Session's latest request header has task_report. */
const TASK_REPORT_TOOL_KEY = 'presetSelectTaskReportTool'
/** Capability projection key registered by the Host half. */
const CAPABILITIES_KEY = 'presetSelectCapabilities'
const NOT_RUNNING = 'Not running (no run recorded yet)'
const NOT_RUNNING_ZH = '未运行（尚无运行记录）'
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const problems = []
const notes = []
const fail = (message) => problems.push(message)

/** The Session store snapshot every `getSnapshot` read returns. */
let sessionState = { projectionsBySession: {}, byId: {} }
/** Live Session status map returned by `uiSession.sessionStatus.getSnapshot()`. */
let statusState = new Map()
/** Session ids passed to the fake `refreshProjections`. */
let refreshCalls = []
/** What the fake `refreshProjections` returns or throws. */
let refreshImpl = () => Promise.resolve()
/** Locale registrations made by the artifact. */
const localeRegistrations = []
/** Current active locale for the fake locale service. */
let localeState = { language: 'en', revision: 0 }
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

/** Fake translator using the registered dictionaries and the active locale. */
function translateFor(ns) {
  return (key, params) => {
    const registration = localeRegistrations.find((entry) => entry.ns === ns)
    const dicts = registration?.dicts ?? {}
    const dict = dicts[localeState.language] ?? dicts.en ?? {}
    let text = dict[key]
    if (typeof text !== 'string') text = key
    if (params !== undefined) {
      text = text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
    }
    return text
  }
}

/** Switch the fake locale and bump the revision so observers recompute. */
function setLocale(language) {
  localeState = { language, revision: localeState.revision + 1 }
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
  uiSession: {
    sessionStatus: {
      getSnapshot: () => statusState,
      subscribe: (listener) => {
        if (typeof listener !== 'function') fail('the artifact subscribes to status with something that is not a function')
        return () => {}
      },
    },
  },
  locale: {
    resolveText: (text) => text[localeState.language] ?? text.en,
    register(ns, dicts) {
      localeRegistrations.push({ ns, dicts })
      return () => {}
    },
    bind(ns) {
      return translateFor(ns)
    },
    getSnapshot: () => ({ revision: localeState.revision, active: localeState.language }),
    subscribe: (listener) => {
      if (typeof listener !== 'function') fail('the artifact subscribes to locale with something that is not a function')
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
 * Session-store state with one parent catalog and per-child projections.
 * Summary `projectionValues` merge with the preset projection so tests can add
 * `subagentTiming` and the outcome projection beside `agentPreset`.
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
    const previous = byId[id]
    const projectionValues = summary.projectionValues === undefined
      ? previous?.projectionValues
      : { ...(previous?.projectionValues ?? {}), ...summary.projectionValues }
    byId[id] = {
      ...(previous ?? {}),
      ...summary,
      ...(projectionValues === undefined ? {} : { projectionValues }),
    }
  }
  return { projectionsBySession, byId }
}

/** One child summary carrying the Host's turn-outcome projection. */
function outcomeSummary(outcome, endedAt, turn) {
  return {
    projectionValues: {
      [TURN_OUTCOME_KEY]: { outcome, endedAt, turn: Number.isSafeInteger(turn) ? turn : null },
    },
  }
}

/** One child summary carrying the shipped timing projection. */
function timingSummary(timing) {
  return { projectionValues: { subagentTiming: timing } }
}

/** Names of the children listed in a group's hover-card lines. */
function lineFor(state, label) {
  return `${state} \u00b7 ${label}`
}

/**
 * Assert the Host half's summary-projection contracts: turn outcome, task
 * report, and preset capabilities.
 */
async function checkHostProjections() {
  const modulePath = path.join(root, presetLabelModule())
  const mod = await import(pathToFileURL(modulePath).href)
  const expectedKeys = {
    TURN_OUTCOME_KEY,
    TASK_REPORT_KEY,
    TASK_REPORT_TOOL_KEY,
    CAPABILITIES_KEY,
  }
  for (const [name, expected] of Object.entries(expectedKeys)) {
    if (mod[name] !== expected) {
      fail(`${name} is ${JSON.stringify(mod[name])}, expected ${JSON.stringify(expected)}`)
    }
  }
  if (!Array.isArray(mod.inject) || !mod.inject.includes('sessionProjections')) {
    fail(`Host preset-label plugin inject is ${JSON.stringify(mod.inject)}, expected to include "sessionProjections"`)
  }
  const definitions = new Map()
  await mod.apply({
    get: () => undefined,
    effect(callback) {
      callback()
    },
    sessionProjections: {
      async register(value) {
        definitions.set(value.key, value)
      },
    },
  })
  await new Promise((resolve) => setTimeout(resolve, 10))
  const expectedVersions = {
    [TURN_OUTCOME_KEY]: 2,
    [TASK_REPORT_KEY]: 2,
    [TASK_REPORT_TOOL_KEY]: 1,
    [CAPABILITIES_KEY]: 1,
  }
  for (const key of [TURN_OUTCOME_KEY, TASK_REPORT_KEY, TASK_REPORT_TOOL_KEY, CAPABILITIES_KEY]) {
    const definition = definitions.get(key)
    if (definition === undefined) {
      fail(`Host preset-label apply() did not register the ${key} projection`)
      continue
    }
    if (definition.stateVersion !== expectedVersions[key]) {
      fail(`${key} stateVersion is ${JSON.stringify(definition.stateVersion)}, expected ${expectedVersions[key]}`)
    }
    if (definition.wire?.summary !== true) fail(`${key} must be a client-visible summary projection`)
  }

  // Turn outcome.
  const outcome = definitions.get(TURN_OUTCOME_KEY)
  if (outcome !== undefined) {
    const ev = (seq, kind, turn) => ({
      seq,
      type: 'turn/end',
      time: 1000 + seq,
      data: { ...(turn === undefined ? {} : { turn }), reason: { kind } },
    })
    const started = outcome.init({}, 5)
    if (outcome.apply(started, ev(2, 'error')) !== started) {
      fail('Host projection folded a fork-inherited turn/end before the inherited boundary')
    }
    const cases = [
      ['completed', 'completed', 'done'],
      ['error', 'error', 'failed'],
      ['aborted', 'aborted', 'interrupted'],
      ['blocked', 'blocked', 'interrupted'],
      ['interrupted', 'other', 'interrupted'],
      ['future-kind', 'other', 'interrupted'],
    ]
    for (const [kind, expectedOutcome] of cases) {
      const state = outcome.apply(started, ev(5, kind))
      const value = outcome.wire.view(state)
      if (value?.outcome !== expectedOutcome || value?.endedAt !== 1005 || value?.turn !== null) {
        fail(`Host projection mapped turn/end "${kind}" to ${JSON.stringify(value)}, expected outcome ${JSON.stringify(expectedOutcome)}`)
      }
      try {
        outcome.stateSchema.parse(state)
        outcome.wire.viewSchema.parse(value)
      } catch (error) {
        fail(`Host projection schemas reject the output for turn/end "${kind}": ${error.message}`)
      }
    }
    const withTurn = outcome.apply(started, ev(5, 'completed', 3))
    const withTurnValue = outcome.wire.view(withTurn)
    if (withTurnValue?.turn !== 3) {
      fail(`turn outcome projection dropped the event turn: ${JSON.stringify(withTurnValue)}`)
    }
    try {
      outcome.stateSchema.parse(withTurn)
      outcome.wire.viewSchema.parse(withTurnValue)
    } catch (error) {
      fail(`turn outcome projection schemas reject a turn number: ${error.message}`)
    }
    const settled = outcome.apply(started, ev(6, 'completed'))
    if (outcome.apply(settled, { seq: 7, type: 'turn/start', time: 1007, data: {} }) !== settled) {
      fail('Host projection must return the same state reference for unrelated events')
    }
  }

  // Task report: only a valid task_report tool call after the fork boundary counts.
  const reportProjection = definitions.get(TASK_REPORT_KEY)
  if (reportProjection !== undefined) {
    const call = (seq, name, args, turn) => ({
      seq,
      type: 'tool/call',
      time: 2000 + seq,
      data: {
        ...(turn === undefined ? {} : { turn }),
        name,
        arguments: typeof args === 'string' ? args : JSON.stringify(args),
      },
    })
    const started = reportProjection.init({}, 5)
    if (reportProjection.apply(started, call(2, 'task_report', { status: 'completed', summary: 'inherited' })) !== started) {
      fail('task report projection folded a call before the inherited boundary')
    }
    const valid = reportProjection.apply(started, call(5, 'task_report', {
      status: 'completed',
      summary: 'done',
      changes: ['src/a.js: changed'],
      commands: [{ command: 'npm test', exit_code: 0, output: 'ok' }],
      evidence: ['src/a.js:1'],
      blockers: [],
      unverified: ['not deployed'],
    }, 4))
    const value = reportProjection.wire.view(valid)
    if (value?.status !== 'completed'
      || value?.summary !== 'done'
      || value?.at !== 2005
      || value?.turn !== 4
      || value?.changes?.[0] !== 'src/a.js: changed'
      || value?.commands?.[0]?.command !== 'npm test'
      || value?.commands?.[0]?.exit_code !== 0
      || value?.commands?.[0]?.output !== 'ok'
      || value?.evidence?.[0] !== 'src/a.js:1'
      || value?.unverified?.[0] !== 'not deployed'
      || !Array.isArray(value?.blockers)) {
      fail(`task report projection produced ${JSON.stringify(value)}`)
    }
    try {
      reportProjection.stateSchema.parse(valid)
      reportProjection.wire.viewSchema.parse(value)
    } catch (error) {
      fail(`task report projection schemas reject a valid report: ${error.message}`)
    }
    const invalidReport = reportProjection.apply(valid, call(6, 'task_report', { status: 'done', summary: 'bad' }))
    if (invalidReport !== valid) fail('task report projection recorded an invalid report')
    const unrelated = reportProjection.apply(valid, call(7, 'subagent', { prompt: 'hi' }))
    if (unrelated !== valid) fail('task report projection recorded a non-task_report call')
    const badJson = reportProjection.apply(valid, call(8, 'task_report', '{not json'))
    if (badJson !== valid) fail('task report projection recorded unparseable arguments')
    const repaired = reportProjection.apply(valid, call(9, 'task_report', {
      status: 'partial',
      summary: 'second report',
    }))
    if (reportProjection.wire.view(repaired)?.summary !== 'second report') {
      fail('task report projection did not keep the latest valid report')
    }
  }

  // Whether the latest request header exposes task_report.
  const toolProjection = definitions.get(TASK_REPORT_TOOL_KEY)
  if (toolProjection !== undefined) {
    const header = (seq, tools) => ({
      seq,
      type: 'request/header',
      time: 4000 + seq,
      data: { header: { tools } },
    })
    const start = toolProjection.init({}, 3)
    if (toolProjection.wire.view(start) !== null) {
      fail('task_report tool projection must start as null before any header')
    }
    if (toolProjection.apply(start, header(2, [{ name: 'task_report' }])) !== start) {
      fail('task_report tool projection followed an inherited request header before the boundary')
    }
    const withTool = toolProjection.apply(start, header(4, [{ name: 'bash' }, { name: 'task_report' }]))
    if (toolProjection.wire.view(withTool) !== true) {
      fail('task_report tool projection did not detect task_report in the header tools')
    }
    const withoutTool = toolProjection.apply(withTool, header(5, [{ name: 'bash' }]))
    if (toolProjection.wire.view(withoutTool) !== false) {
      fail('task_report tool projection did not clear when a header dropped task_report')
    }
    if (toolProjection.apply(withoutTool, header(6, [{ name: 'bash' }])) !== withoutTool) {
      fail('task_report tool projection replaced state when tool presence was unchanged')
    }
    if (toolProjection.apply(withTool, { seq: 7, type: 'turn/start', time: 4007, data: {} }) !== withTool) {
      fail('task_report tool projection replaced state on an unrelated event')
    }
    try {
      toolProjection.stateSchema.parse(withTool)
      toolProjection.wire.viewSchema.parse(toolProjection.wire.view(withTool))
    } catch (error) {
      fail(`task_report tool projection schemas reject a valid value: ${error.message}`)
    }
  }

  // Capability projection from a fixed map.
  const caps = { read: true, write: true, shell: false, web: true, team: true, delegate: false }
  const capability = mod.capabilityProjection(new Map([['worker', caps]]))
  if (capability.key !== CAPABILITIES_KEY) fail(`capability projection key is ${JSON.stringify(capability.key)}`)
  const capStart = capability.init({ agentPreset: 'worker' }, 3)
  const capValue = capability.wire.view(capStart)
  if (JSON.stringify(capValue) !== JSON.stringify(caps)) {
    fail(`capability projection wire value is ${JSON.stringify(capValue)}, expected ${JSON.stringify(caps)}`)
  }
  try {
    capability.stateSchema.parse(capStart)
    capability.wire.viewSchema.parse(capValue)
  } catch (error) {
    fail(`capability projection schemas reject a valid value: ${error.message}`)
  }
  if (capability.apply(capStart, {
    seq: 2,
    type: 'agent-preset/selected',
    time: 3002,
    data: { agentPreset: 'reader' },
  }) !== capStart) {
    fail('capability projection followed an inherited preset selection before the boundary')
  }
  const switched = capability.apply(capStart, {
    seq: 4,
    type: 'agent-preset/selected',
    time: 3004,
    data: { agentPreset: 'reader' },
  })
  if (capability.wire.view(switched) !== null) {
    fail('capability projection kept stale capabilities after switching to an unmapped preset')
  }
  const unknown = capability.wire.view(capability.init({}, 0))
  if (unknown !== null) fail('capability projection without a preset must yield null')

  // The real apply() path must load the capability map from agentPresets and
  // register the projection with those values, not an always-empty map.
  const wired = new Map()
  await mod.apply({
    get: (name) => (name === 'agentPresets' ? {
      async compositionInventory() {
        return [{
          id: 'worker',
          rows: [
            { moduleName: '@deepseek-ai/dsh-tool-fs', enabled: true, fiberState: 2 },
            { moduleName: '@deepseek-ai/dsh-tool-web', enabled: true, fiberState: 2 },
          ],
        }]
      },
      async readDocument() {
        return { content: "- id: tool-fs\n  name: '@deepseek-ai/dsh-tool-fs'\n" }
      },
    } : undefined),
    effect(callback) {
      callback()
    },
    sessionProjections: {
      async register(value) {
        wired.set(value.key, value)
      },
    },
  })
  await new Promise((resolve) => setTimeout(resolve, 20))
  const wiredCapability = wired.get(CAPABILITIES_KEY)
  if (wiredCapability === undefined) {
    fail('apply() did not register the capability projection after loading agentPresets')
  } else {
    const wiredValue = wiredCapability.wire.view(wiredCapability.init({ agentPreset: 'worker' }, 0))
    if (wiredValue?.read !== true || wiredValue?.write !== true || wiredValue?.web !== true
      || wiredValue?.shell !== false || wiredValue?.team !== false || wiredValue?.delegate !== false) {
      fail(`wired capability projection produced ${JSON.stringify(wiredValue)} for the fake worker composition`)
    }
  }
  notes.push(`preset-label Host half: ${TURN_OUTCOME_KEY}, ${TASK_REPORT_KEY}, ${TASK_REPORT_TOOL_KEY}, and ${CAPABILITIES_KEY} projections checked`)
}

/** Package-relative path of the Host half (exported root entry). */
function presetLabelModule() {
  const entry = manifest.exports?.['.']
  if (typeof entry !== 'string') throw new Error('exports["."] is missing')
  return entry
}

/**
 * Assert the activity contract, its grouping, and its real-state reporting.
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
  const one = (list, id) => {
    if (!Array.isArray(list)) return undefined
    return list.find((item) => item.id === id)
  }
  const expectText = (item, expected, context) => {
    if (item?.text !== expected) fail(`${context} reads ${JSON.stringify(item?.text)}, expected ${JSON.stringify(expected)}`)
  }
  const expectLines = (item, expected, context) => {
    if (JSON.stringify(item?.details?.description) !== JSON.stringify(expected)) {
      fail(`${context} lines read ${JSON.stringify(item?.details?.description)}, expected ${JSON.stringify(expected)}`)
    }
  }

  // ── baseline: children with no run record explain what is not running ─────
  setLocale('en')
  statusState = new Map()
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
    const worker = one(grouped, 'worker')
    const reader = one(grouped, 'reader')
    if (worker === undefined) fail('the activity is missing the worker group')
    else {
      expectText(worker, 'worker \u00d72 \u00b7 2 not running (no run recorded yet)', 'the worker row')
      expectLines(worker, [
        lineFor(NOT_RUNNING, 'probe-worker'),
        lineFor(NOT_RUNNING, 'probe-worker-2'),
      ], 'the worker row')
      if (worker.details?.title !== 'worker \u00d72') {
        fail(`the worker card title is ${JSON.stringify(worker.details?.title)}, expected "worker ×2"`)
      }
      if (worker.details?.statusText !== '2 not running (no run recorded yet)') {
        fail(`the worker card status is ${JSON.stringify(worker.details?.statusText)}, expected the explained inactive summary`)
      }
      if (JSON.stringify(worker).includes('probe-inherit')) {
        fail('the worker row lists a child that records no preset')
      }
    }
    if (reader === undefined) fail('the activity is missing the reader group')
    else {
      expectText(reader, 'reader \u00d71 \u00b7 1 not running (no run recorded yet)', 'the reader row')
      expectLines(reader, [lineFor(NOT_RUNNING, 'probe-reader')], 'the reader row')
    }
    for (const item of grouped) {
      if (item.status !== 'inactive') fail(`row ${item.id} has status ${JSON.stringify(item.status)}, expected "inactive"`)
      if (item.time !== null) fail(`row ${item.id} has time ${JSON.stringify(item.time)}, expected null (no live timer)`)
    }
  }

  // ── live running state overrides a group's otherwise inactive children ────
  sessionState = catalogState(
    [
      { id: 'run-child', mode: 'continuable', label: 'run-child' },
      { id: 'idle-child', mode: 'continuable', label: 'idle-child' },
    ],
    { 'run-child': 'worker', 'idle-child': 'worker' },
    {
      summaries: {
        'run-child': timingSummary({ settledMs: 0, active: { since: 1000, through: 2000 } }),
        'idle-child': {},
      },
    },
  )
  statusState = new Map([['run-child', { running: true }], ['idle-child', { running: false }]])
  const live = items(sessionState)
  const liveRow = one(live, 'worker')
  if (liveRow === undefined) fail('the running child did not produce a worker group')
  else {
    if (liveRow.status !== 'running') fail(`a group with a running child has status ${JSON.stringify(liveRow.status)}, expected "running"`)
    expectText(liveRow, 'worker \u00d72 \u00b7 1 running, 1 with no run recorded yet', 'the mixed live row')
    if (/not running/i.test(liveRow.text) || /not running/i.test(liveRow.details?.statusText ?? '')) {
      fail('a group with a running child must not be labelled "not running"')
    }
    if (liveRow.time !== 1000) fail(`the running group showed time ${JSON.stringify(liveRow.time)}, expected the earliest active child (1000)`)
    expectLines(liveRow, [
      lineFor('Running', 'run-child'),
      lineFor(NOT_RUNNING, 'idle-child'),
    ], 'the mixed live row')
  }

  // ── all real outcomes in one group: running, failed, interrupted, done, and
  //    a child with no run record. The row icon follows the highest-priority
  //    kind and every count and hover line maps to a specific child.
  sessionState = catalogState(
    [
      { id: 'idle-child', mode: 'continuable', label: 'idle-child' },
      { id: 'ok-child', mode: 'continuable', label: 'ok-child' },
      { id: 'stop-child', mode: 'continuable', label: 'stop-child' },
      { id: 'fail-child', mode: 'continuable', label: 'fail-child' },
      { id: 'run-child', mode: 'continuable', label: 'run-child' },
    ],
    {
      'idle-child': 'worker',
      'ok-child': 'worker',
      'stop-child': 'worker',
      'fail-child': 'worker',
      'run-child': 'worker',
    },
    {
      summaries: {
        'idle-child': {},
        'ok-child': outcomeSummary('completed', 4000),
        'stop-child': outcomeSummary('aborted', 3000),
        'fail-child': outcomeSummary('error', 2000),
        'run-child': {
          projectionValues: {
            ...outcomeSummary('completed', 500).projectionValues,
            ...timingSummary({ settledMs: 0, active: { since: 1000, through: 2000 } }).projectionValues,
          },
        },
      },
    },
  )
  statusState = new Map([['run-child', { running: true }]])
  const allKinds = items(sessionState)
  const allRow = one(allKinds, 'worker')
  if (allRow === undefined) fail('the multi-state children did not produce a worker group')
  else {
    if (allRow.status !== 'running') fail(`the multi-state group has status ${JSON.stringify(allRow.status)}, expected "running"`)
    expectText(allRow, 'worker \u00d75 \u00b7 1 running, 1 failed, 1 interrupted, 1 done, 1 with no run recorded yet', 'the multi-state row')
    expectLines(allRow, [
      lineFor('Running', 'run-child'),
      lineFor('Failed', 'fail-child'),
      lineFor('Interrupted', 'stop-child'),
      lineFor('Done', 'ok-child'),
      lineFor(NOT_RUNNING, 'idle-child'),
    ], 'the multi-state row')
    if (allRow.time !== 1000) fail(`the multi-state running group showed time ${JSON.stringify(allRow.time)}, expected 1000`)
  }

  // ── settled outcomes without the Host projection: completed timing maps to
  //    done, and the boolean fallback still separates failure from interruption.
  sessionState = catalogState(
    [{ id: 'done-child', mode: 'continuable', label: 'done-child' }],
    { 'done-child': 'worker' },
    { summaries: { 'done-child': timingSummary({ settledMs: 10, lastTurnCompleted: true, lastTurnEndedAt: 4000 }) } },
  )
  statusState = new Map([['done-child', { running: false }]])
  const doneRow = one(items(sessionState), 'worker')
  if (doneRow === undefined) fail('the completed child did not produce a worker group')
  else {
    if (doneRow.status !== 'done') fail(`a completed child has status ${JSON.stringify(doneRow.status)}, expected "done"`)
    expectText(doneRow, 'worker \u00d71 \u00b7 1 done', 'the completed row')
    expectLines(doneRow, [lineFor('Done', 'done-child')], 'the completed row')
    if (doneRow.time !== 4000) fail(`the completed row showed time ${JSON.stringify(doneRow.time)}, expected 4000`)
  }

  sessionState = catalogState(
    [{ id: 'stop-child', mode: 'continuable', label: 'stop-child' }],
    { 'stop-child': 'worker' },
    { summaries: { 'stop-child': timingSummary({ settledMs: 10, lastTurnCompleted: false, lastTurnEndedAt: 4500 }) } },
  )
  statusState = new Map([['stop-child', { running: false }]])
  const stoppedRow = one(items(sessionState), 'worker')
  if (stoppedRow === undefined) fail('the interrupted child did not produce a worker group')
  else {
    if (stoppedRow.status !== 'canceled') fail(`an interrupted child has status ${JSON.stringify(stoppedRow.status)}, expected "canceled"`)
    expectText(stoppedRow, 'worker \u00d71 \u00b7 1 interrupted', 'the interrupted row')
    expectLines(stoppedRow, [lineFor('Interrupted', 'stop-child')], 'the interrupted row')
  }

  sessionState = catalogState(
    [{ id: 'fail-child', mode: 'continuable', label: 'fail-child' }],
    { 'fail-child': 'worker' },
    { summaries: { 'fail-child': timingSummary({ settledMs: 10, lastTurnCompleted: false, lastTurnEndedAt: 4600 }) } },
  )
  statusState = new Map([['fail-child', { running: false, completionFailed: true }]])
  const failedRow = one(items(sessionState), 'worker')
  if (failedRow === undefined) fail('the failed child did not produce a worker group')
  else {
    if (failedRow.status !== 'failed') fail(`a failed child has status ${JSON.stringify(failedRow.status)}, expected "failed"`)
    expectText(failedRow, 'worker \u00d71 \u00b7 1 failed', 'the failed row')
    expectLines(failedRow, [lineFor('Failed', 'fail-child')], 'the failed row')
  }

  // ── zh locale: the title, aggregate wording, and per-child explanation all
  //    resolve in Chinese, and the inactive wording explains the state.
  setLocale('zh')
  if (activity.title() !== '\u5b50\u667a\u80fd\u4f53\u9884\u8bbe') {
    fail(`the activity zh title is ${JSON.stringify(activity.title())}, expected "子智能体预设"`)
  }
  sessionState = catalogState(
    [
      { id: 'run-child', mode: 'continuable', label: '\u8fd0\u884c\u5b50\u4efb\u52a1' },
      { id: 'idle-child', mode: 'continuable', label: '\u5f85\u673a\u5b50\u4efb\u52a1' },
    ],
    { 'run-child': 'worker', 'idle-child': 'worker' },
    {
      summaries: {
        'run-child': timingSummary({ settledMs: 0, active: { since: 1000, through: 2000 } }),
        'idle-child': {},
      },
    },
  )
  statusState = new Map([['run-child', { running: true }], ['idle-child', { running: false }]])
  const zhRow = one(items(sessionState), 'worker')
  if (zhRow === undefined) fail('the zh locale running child did not produce a worker group')
  else {
    expectText(zhRow, 'worker \u00d72 \u00b7 1 \u4e2a\u8fd0\u884c\u4e2d\uff0c1 \u4e2a\u5c1a\u65e0\u8fd0\u884c\u8bb0\u5f55', 'the zh mixed row')
    expectLines(zhRow, [
      lineFor('\u8fd0\u884c\u4e2d', '\u8fd0\u884c\u5b50\u4efb\u52a1'),
      lineFor(NOT_RUNNING_ZH, '\u5f85\u673a\u5b50\u4efb\u52a1'),
    ], 'the zh mixed row')
    if (zhRow.details?.statusText !== '1 \u4e2a\u8fd0\u884c\u4e2d\uff0c1 \u4e2a\u5c1a\u65e0\u8fd0\u884c\u8bb0\u5f55') {
      fail(`the zh mixed status is ${JSON.stringify(zhRow.details?.statusText)}, expected the Chinese aggregate`)
    }
  }
  setLocale('en')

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
  statusState = new Map()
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
  if (!Array.isArray(fallback) || fallback.length !== 1 || fallback[0].text !== 'worker \u00d77 \u00b7 7 not running (no run recorded yet)') {
    fail(`fallback labels produced ${JSON.stringify(fallback.map((item) => item.text))}, expected one "worker ×7 · 7 not running (no run recorded yet)" row`)
  } else {
    // One-shot/unknown modes use the id per the shipped entryName(); only
    // continuable/external modes prefer entry.name.
    const expected = [
      'one-named',
      'one-idonly',
      'unknown-named',
      'unknown-idonly',
      'continuable-name',
      'continuable-idonly',
      'session-title',
    ].map((label) => lineFor(NOT_RUNNING, label))
    expectLines(fallback[0], expected, 'the label-fallback row')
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
    const worker = one(nested, 'worker')
    const reader = one(nested, 'reader')
    if (worker === undefined) fail('grandchildren are missing from the worker group')
    else {
      expectText(worker, 'worker \u00d72 \u00b7 2 not running (no run recorded yet)', 'the nested worker row')
      expectLines(worker, [
        lineFor(NOT_RUNNING, 'child-a-name'),
        lineFor(NOT_RUNNING, 'grand-worker-label'),
      ], 'the nested worker row')
    }
    if (reader === undefined) fail('a grandchild under a child with no preset is not grouped')
    else {
      expectText(reader, 'reader \u00d71 \u00b7 1 not running (no run recorded yet)', 'the nested reader row')
      expectLines(reader, [lineFor(NOT_RUNNING, 'grand-reader')], 'the nested reader row')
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
  if (!Array.isArray(external) || external.length !== 1 || external[0].text !== 'worker \u00d71 \u00b7 1 not running (no run recorded yet)') {
    fail(`external catalog entries produced ${JSON.stringify(external.map((item) => item.text))}, expected one "worker ×1 · 1 not running (no run recorded yet)" row`)
  } else {
    expectLines(external[0], [lineFor(NOT_RUNNING, 'local-label')], 'the external-entry row')
    if (JSON.stringify(external).includes('hidden-under-external')) {
      fail('external catalog entries leaked into the worker row')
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
  if (!Array.isArray(cyclic) || cyclic.length !== 1 || cyclic[0].text !== 'worker \u00d72 \u00b7 2 not running (no run recorded yet)') {
    fail(`cyclic catalog produced ${JSON.stringify(cyclic.map((item) => item.text))}, expected one "worker ×2 · 2 not running (no run recorded yet)" row`)
  } else {
    expectLines(cyclic[0], [
      lineFor(NOT_RUNNING, 'cycle-a-label'),
      lineFor(NOT_RUNNING, 'cycle-b-label'),
    ], 'the cyclic row')
  }

  // Capability projection values add one capability line above the state lines.
  const capabilityRow = items(catalogState(
    [{ id: 'cap-child', mode: 'continuable', label: 'cap-child-label' }],
    { 'cap-child': 'worker' },
    {
      summaries: {
        'cap-child': {
          projectionValues: {
            [CAPABILITIES_KEY]: { read: true, write: true, shell: true, web: false, team: true, delegate: false },
            [TURN_OUTCOME_KEY]: { outcome: 'completed', endedAt: 1001 },
          },
        },
      },
    },
  ))
  if (!Array.isArray(capabilityRow) || capabilityRow.length !== 1) {
    fail('a child with capabilities did not produce one worker group')
  } else {
    expectLines(capabilityRow[0], [
      'Capabilities: Read, Write, Shell, Team',
      lineFor('Done', 'cap-child-label'),
    ], 'the capability row')
  }

  try {
    snapshot.subscribe(() => {})
  } catch (error) {
    fail(`the activity subscribe() throws: ${error.message}`)
  }

  // Subscribing listens to the status and locale sources too, refreshes the
  // parent's projections exactly once, and leaves getSnapshot side-effect free.
  refreshCalls = []
  statusState = new Map()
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
    fail('subscribe must return a disposer function')
  } else {
    offOne()
    offTwo()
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
  notes.push(`artifact ${manifest.name}: activity ${ACTIVITY_ID} on ${PANEL_SERVICE} reports real child states`)
  notes.push(`artifact ${manifest.name}: running / failed / interrupted / done / inactive rows and mixed-state counts checked in en and zh`)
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
  if (enDict['hover.preset'] !== 'Preset: {preset}' || zhDict['hover.preset'] !== '预设：{preset}') {
    fail('the hover dictionary must carry the localized hover.preset template')
  }
  if (enDict['hover.report'] !== 'Report: {status}' || zhDict['hover.report'] !== '回报：{status}') {
    fail('the hover dictionary must carry the localized hover.report template')
  }
  for (const key of [
    'hover.reportStale',
    'hover.reportMissing',
    'report.summary',
  ]) {
    if (typeof enDict[key] !== 'string' || typeof zhDict[key] !== 'string') {
      fail(`the hover dictionary is missing ${key}`)
    }
  }
  for (const key of [
    'report.changes',
    'report.commands',
    'report.evidence',
    'report.blockers',
    'report.unverified',
    'report.bullet',
    'report.commandLine',
    'report.outputLine',
  ]) {
    if (key in enDict || key in zhDict) {
      fail(`the hover dictionary still carries unused full-report key ${key}`)
    }
  }
  for (const key of ['cap.read', 'cap.write', 'cap.shell', 'cap.web', 'cap.team', 'cap.delegate']) {
    if (typeof enDict[key] !== 'string' || typeof zhDict[key] !== 'string') {
      fail(`the hover dictionary is missing ${key}`)
    }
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
      badge: {
        projectionValues: {
          agentPreset: 'worker',
          [CAPABILITIES_KEY]: { read: true, write: true, shell: false, web: true, team: true, delegate: false },
          [TASK_REPORT_TOOL_KEY]: true,
          [TURN_OUTCOME_KEY]: { outcome: 'completed', endedAt: 1200, turn: 1 },
          [TASK_REPORT_KEY]: {
            status: 'completed',
            summary: 'implemented and tested the change',
            changes: ['src/worker.js: capability badge'],
            commands: [{ command: 'node --test', exit_code: 0, output: 'ok' }],
            evidence: ['tests passed'],
            blockers: [],
            unverified: ['not deployed'],
            at: 1000,
            turn: 1,
          },
        },
      },
      stale: {
        projectionValues: {
          agentPreset: 'worker',
          [TASK_REPORT_TOOL_KEY]: true,
          [TURN_OUTCOME_KEY]: { outcome: 'completed', endedAt: 2200, turn: 2 },
          [TASK_REPORT_KEY]: {
            status: 'completed',
            summary: 'first pass',
            changes: [],
            commands: [],
            evidence: [],
            blockers: [],
            unverified: [],
            at: 1000,
            turn: 1,
          },
        },
      },
      missingReport: {
        projectionValues: {
          agentPreset: 'worker',
          [TASK_REPORT_TOOL_KEY]: true,
          [TURN_OUTCOME_KEY]: { outcome: 'completed', endedAt: 1500, turn: 1 },
        },
      },
      noTool: {
        projectionValues: {
          agentPreset: 'lead',
          [TASK_REPORT_TOOL_KEY]: false,
          [TURN_OUTCOME_KEY]: { outcome: 'completed', endedAt: 1600, turn: 1 },
        },
      },
      unknownTurn: {
        projectionValues: {
          agentPreset: 'reader',
          [TASK_REPORT_TOOL_KEY]: true,
          [TURN_OUTCOME_KEY]: { outcome: 'completed', endedAt: 1700 },
          [TASK_REPORT_KEY]: {
            status: 'partial',
            summary: 'no turn numbers',
            changes: [],
            commands: [],
            evidence: [],
            blockers: [],
            unverified: [],
            at: 1650,
          },
        },
      },
      longReport: {
        projectionValues: {
          agentPreset: 'reviewer',
          [TASK_REPORT_TOOL_KEY]: true,
          [TURN_OUTCOME_KEY]: { outcome: 'completed', endedAt: 1800, turn: 1 },
          [TASK_REPORT_KEY]: {
            status: 'completed',
            summary: `${'长'.repeat(200)}\n${'细节'.repeat(300)}`,
            changes: ['long change entry'],
            commands: [{ command: 'npm run validate', exit_code: 0, output: 'ok' }],
            evidence: ['long evidence entry'],
            blockers: [],
            unverified: ['long unverified entry'],
            at: 1750,
            turn: 1,
          },
        },
      },
    },
  }
  const useSessions = (selector) => selector(sessionState)
  const render = (itemId, t) => component({ itemId, useSessions, t })
  const textOf = (element) => {
    if (element === null || element === undefined) return ''
    if (Array.isArray(element)) return element.map(textOf).join('')
    if (typeof element === 'object') return (element.children ?? []).map(textOf).join('')
    return String(element)
  }
  const descendants = (element, found = []) => {
    if (element === null || element === undefined) return found
    if (Array.isArray(element)) {
      for (const child of element) descendants(child, found)
    } else if (typeof element === 'object') {
      found.push(element)
      for (const child of element.children ?? []) descendants(child, found)
    }
    return found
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
  const badge = render('badge', translate(enDict))
  const badgeText = textOf(badge)
  for (const expected of ['Preset: worker', 'Report: completed', 'Summary: implemented and tested the change']) {
    if (!badgeText.includes(expected)) {
      fail(`the badge hover text reads ${JSON.stringify(badgeText)}, expected it to include ${JSON.stringify(expected)}`)
    }
  }
  for (const unexpected of [
    'Changes:',
    'Commands:',
    'Evidence:',
    'Blockers:',
    'Unverified:',
    '- src/worker.js: capability badge',
    '- node --test -> exit 0',
    '  Output: ok',
    '- tests passed',
    '- not deployed',
  ]) {
    if (badgeText.includes(unexpected)) {
      fail(`the badge hover text renders full-report detail ${JSON.stringify(unexpected)}: ${JSON.stringify(badgeText)}`)
    }
  }
  for (const node of descendants(badge)) {
    if (node.props?.['data-subagent-report-section'] !== undefined) {
      fail('the hover card renders a full-report detail section')
    }
    if (node.props?.['data-subagent-report'] === 'completed') {
      const style = node.props?.style ?? {}
      if (style.WebkitLineClamp !== 2 || style.overflow !== 'hidden') {
        fail('the hover report status line is not clamped against overflow')
      }
    }
  }
  const badgeReportNode = descendants(badge)
    .find((node) => node.props?.['data-subagent-report'] === 'completed')
  if (badgeReportNode?.props?.['data-subagent-report-stale'] === 'true') {
    fail('a report from the same turn was marked stale')
  }
  const badgeNodes = descendants(badge).filter((node) => node.props?.['data-subagent-capability'] !== undefined)
  const badgeKeys = badgeNodes.map((node) => node.props['data-subagent-capability'])
  if (JSON.stringify(badgeKeys) !== JSON.stringify(['read', 'write', 'web', 'team'])) {
    fail(`the capability badges are ${JSON.stringify(badgeKeys)}, expected read/write/web/team`)
  }
  if (badgeNodes.map(textOf).join(', ') !== 'Read, Write, Web, Team') {
    fail(`the capability badge labels read ${JSON.stringify(badgeNodes.map(textOf))}`)
  }
  const badgeZhText = textOf(render('badge', translate(zhDict)))
  for (const expected of ['预设：worker', '回报：已完成', '摘要：implemented and tested the change']) {
    if (!badgeZhText.includes(expected)) {
      fail(`the zh badge hover text reads ${JSON.stringify(badgeZhText)}, expected it to include ${JSON.stringify(expected)}`)
    }
  }
  for (const unexpected of [
    '改动：',
    '命令：',
    '证据：',
    '阻塞：',
    '未验证：',
    '- src/worker.js: capability badge',
    '- node --test → 退出码 0',
    '  输出：ok',
    '- tests passed',
    '- not deployed',
  ]) {
    if (badgeZhText.includes(unexpected)) {
      fail(`the zh badge hover text renders full-report detail ${JSON.stringify(unexpected)}: ${JSON.stringify(badgeZhText)}`)
    }
  }
  const badgeZhNodes = descendants(render('badge', translate(zhDict)))
    .filter((node) => node.props?.['data-subagent-capability'] !== undefined)
  if (badgeZhNodes.map(textOf).join('、') !== '读取、写入、联网、团队') {
    fail(`the zh capability badge labels read ${JSON.stringify(badgeZhNodes.map(textOf))}`)
  }

  // A report from an earlier turn is flagged as stale, in both locales.
  const stale = render('stale', translate(enDict))
  const staleText = textOf(stale)
  if (!staleText.includes('Report: completed (earlier turn; no report for the latest turn)')) {
    fail(`the stale report hover text reads ${JSON.stringify(staleText)}`)
  }
  const staleNode = descendants(stale)
    .find((node) => node.props?.['data-subagent-report'] === 'completed')
  if (staleNode?.props?.['data-subagent-report-stale'] !== 'true') {
    fail('a report from an earlier turn is not marked data-subagent-report-stale')
  }
  const staleZhText = textOf(render('stale', translate(zhDict)))
  if (!staleZhText.includes('回报：已完成（较早一轮，最近一轮未回报）')) {
    fail(`the zh stale report hover text reads ${JSON.stringify(staleZhText)}`)
  }

  // A teammate that exposes task_report and ended a turn without reporting is
  // marked missing; a preset without the tool is not.
  const missing = render('missingReport', translate(enDict))
  const missingText = textOf(missing)
  if (!missingText.includes('Report: no report for the latest turn')) {
    fail(`the missing report hover text reads ${JSON.stringify(missingText)}`)
  }
  if (missingText.includes('Summary:')) fail('the missing report hover text renders report details')
  if (descendants(missing).find((node) => node.props?.['data-subagent-report'] === 'missing') === undefined) {
    fail('the missing report hover card lacks data-subagent-report="missing"')
  }
  const missingZhText = textOf(render('missingReport', translate(zhDict)))
  if (!missingZhText.includes('回报：最近一轮未回报')) {
    fail(`the zh missing report hover text reads ${JSON.stringify(missingZhText)}`)
  }
  const noToolText = textOf(render('noTool', translate(enDict)))
  if (noToolText !== 'Preset: lead') {
    fail(`a child without task_report rendered ${JSON.stringify(noToolText)}, expected only its preset`)
  }
  const unknownTurnText = textOf(render('unknownTurn', translate(enDict)))
  if (!unknownTurnText.includes('Report: partial') || unknownTurnText.includes('earlier turn')) {
    fail(`a report without turn numbers was treated as stale: ${JSON.stringify(unknownTurnText)}`)
  }
  // Long reports stay compact: one status line plus a capped, single-paragraph summary.
  const long = render('longReport', translate(enDict))
  const longText = textOf(long)
  if (!longText.includes('Report: completed') || !longText.includes('Summary: 长')) {
    fail(`the long-report hover text lost its status or summary: ${JSON.stringify(longText.slice(0, 200))}`)
  }
  if (!longText.endsWith('…')) {
    fail('the long-report hover summary was not truncated')
  }
  if (Array.from(longText).length > 160) {
    fail(`the long-report hover text is still unbounded (${Array.from(longText).length} chars)`)
  }
  if (longText.includes('细节') || longText.includes('long change entry') || longText.includes('npm run validate')) {
    fail(`the long-report hover text leaked full-report details: ${JSON.stringify(longText.slice(0, 200))}`)
  }
  const rootStyle = long.props?.style ?? {}
  if (rootStyle.maxHeight === undefined || rootStyle.overflowY !== 'auto') {
    fail('the hover card slot root has no height cap and scroll fallback')
  }
  notes.push(`artifact ${manifest.name}: ${ROW_DETAILS_SLOT} key ${SUBAGENTS_ACTIVITY_ID} renders the child preset, capability badges, compact report status with a capped one-line summary, stale reports, and missing reports in the row hover card`)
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
  for (const required of ['sessions', 'locale', 'slots', 'uiSession', 'uiSession:sessionStatus']) {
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
  try {
    await checkHostProjections()
  } catch (error) {
    fail(`the preset-label Host half check crashed: ${error && error.stack ? error.stack : error}`)
  }

  if (problems.length > 0) {
    console.error('FAIL')
    for (const problem of problems) console.error(` - ${problem}`)
    process.exit(1)
  }
  console.log(`OK ${clientExport} (browser artifact) + preset-label Host projection`)
  for (const note of notes) console.log(` - ${note}`)
}

main().catch((error) => {
  console.error('FAIL')
  console.error(` - validator crashed: ${error && error.stack ? error.stack : error}`)
  process.exit(1)
})
