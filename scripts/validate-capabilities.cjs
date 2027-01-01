#!/usr/bin/env node
/**
 * Offline check for the shared capability derivation (`capabilities/index.js`).
 *
 * Pins that read/write/shell/web/team/delegate come from active composition
 * rows, that a read-only `tool-fs` in the declared document turns `write` off,
 * that `!!js` disabled rows still parse without executing, that conditional or
 * non-active rows are ignored, and that `loadCapabilityMap` degrades safely
 * when a document is unreadable or the service is absent.
 *
 *   node scripts/validate-capabilities.cjs
 */
'use strict'

const path = require('node:path')
const { pathToFileURL } = require('node:url')

const root = path.resolve(__dirname, '..')
const problems = []
const fail = (message) => problems.push(message)

const TOOL_FS = '@deepseek-ai/dsh-tool-fs'
const TOOL_FS_SEARCH = '@deepseek-ai/dsh-tool-fs-search'
const TOOL_BASH = '@deepseek-ai/dsh-tool-bash'
const TOOL_PWSH = '@deepseek-ai/dsh-tool-pwsh'
const TOOL_WEB = '@deepseek-ai/dsh-tool-web'
const TOOL_CONTROL = '@deepseek-ai/dsh-tool-subagent-control'
const TOOL_SUBAGENT = '@deepseek-ai/dsh-tool-subagent'

const row = (moduleName, extra = {}) => ({ moduleName, enabled: true, fiberState: 2, ...extra })

const writableDoc = `- id: tool-web
  name: '${TOOL_WEB}'
  config:
    fetch: true
- id: tool-pwsh
  name: '${TOOL_PWSH}'
  disabled: !!js process.platform !== 'win32'
`
const workerDoc = `- id: tool-fs
  name: '${TOOL_FS}'
- id: tool-web
  name: '${TOOL_WEB}'
  config:
    fetch: true
- id: tool-pwsh
  name: '${TOOL_PWSH}'
  disabled: !!js process.platform !== 'win32'
`
const readonlyDoc = `- id: tool-fs
  name: '${TOOL_FS}'
  config:
    write: false
    edit: false
    applyPatch: false
`

function expectCaps(actual, expected, label) {
  if (actual === undefined) {
    fail(`${label}: deriveCapabilities returned undefined`)
    return
  }
  for (const key of ['read', 'write', 'shell', 'web', 'team', 'delegate']) {
    if (actual[key] !== expected[key]) {
      fail(`${label}: ${key} is ${JSON.stringify(actual[key])}, expected ${JSON.stringify(expected[key])}`)
    }
  }
}

async function main() {
  const unit = await import(pathToFileURL(path.join(root, 'capabilities', 'index.js')).href)
  if (JSON.stringify(unit.CAPABILITY_KEYS) !== JSON.stringify(['read', 'write', 'shell', 'web', 'team', 'delegate'])) {
    fail(`CAPABILITY_KEYS is ${JSON.stringify(unit.CAPABILITY_KEYS)}`)
  }

  expectCaps(unit.deriveCapabilities({
    id: 'worker',
    rows: [row(TOOL_FS), row(TOOL_WEB), row(TOOL_PWSH), row(TOOL_CONTROL)],
  }, workerDoc), { read: true, write: true, shell: true, web: true, team: true, delegate: false }, 'worker')

  expectCaps(unit.deriveCapabilities({
    id: 'reader',
    rows: [row(TOOL_FS, { fiberState: 2 }), row(TOOL_FS_SEARCH), row(TOOL_CONTROL)],
  }, readonlyDoc), { read: true, write: false, shell: false, web: false, team: true, delegate: false }, 'reader')

  // A disabled fiber, a conditional row, and a subpath module are not active capabilities.
  expectCaps(unit.deriveCapabilities({
    id: 'inactive',
    rows: [
      row(TOOL_FS, { fiberState: 1 }),
      row(TOOL_WEB, { enabled: 'conditional' }),
      row(`${TOOL_BASH}/persistent`),
      row(TOOL_SUBAGENT),
    ],
  }, undefined), { read: false, write: false, shell: true, web: false, team: false, delegate: true }, 'inactive rows')

  // A read-only tool-fs row is still read; the search tool alone is not file reading.
  expectCaps(unit.deriveCapabilities({
    id: 'search-only',
    rows: [row(TOOL_FS_SEARCH), row(TOOL_SUBAGENT)],
  }, undefined), { read: true, write: false, shell: false, web: false, team: false, delegate: true }, 'search only')

  // tool-subagent-control must not be mistaken for a delegation tool.
  expectCaps(unit.deriveCapabilities({
    id: 'control-only',
    rows: [row(TOOL_CONTROL), row(TOOL_SUBAGENT)],
  }, undefined), { read: false, write: false, shell: false, web: false, team: true, delegate: true }, 'control and delegation')

  if (unit.deriveCapabilities({ id: 'missing-rows' }, writableDoc) !== undefined) {
    fail('an entry without rows must not produce capabilities')
  }
  if (unit.deriveCapabilities(undefined, writableDoc) !== undefined) {
    fail('a missing entry must not produce capabilities')
  }

  // Unparseable document: row capabilities still work, write is conservative.
  expectCaps(unit.deriveCapabilities({
    id: 'broken-doc',
    rows: [row(TOOL_FS), row(TOOL_CONTROL)],
  }, '- id: [not yaml'), { read: true, write: false, shell: false, web: false, team: true, delegate: false }, 'broken document')

  // The declared document may use !!js and still parse.
  if (!Array.isArray(unit.parsePresetDocument(writableDoc))) {
    fail('parsePresetDocument must parse a !!js scalar document')
  }
  if (unit.parsePresetDocument('not a list') !== undefined) {
    fail('parsePresetDocument must reject a non-array document')
  }

  // loadCapabilityMap with an already-read inventory and per-id readDocument.
  const entries = [
    { id: 'worker', rows: [row(TOOL_FS), row(TOOL_PWSH), row(TOOL_WEB), row(TOOL_CONTROL)] },
    { id: 'reader', rows: [row(TOOL_FS), row(TOOL_CONTROL)] },
    { id: 'broken-doc', rows: [row(TOOL_FS)] },
    { id: 'no-rows' },
  ]
  let readDocumentCalls = 0
  const map = await unit.loadCapabilityMap({
    async readDocument(id) {
      readDocumentCalls += 1
      if (id === 'broken-doc') throw new Error('unavailable')
      return { content: id === 'reader' ? readonlyDoc : workerDoc }
    },
  }, entries)
  if (readDocumentCalls !== 3) fail(`readDocument called ${readDocumentCalls} times, expected 3 (entries with rows)`)
  if (map.size !== 3 || !map.has('worker') || !map.has('reader') || !map.has('broken-doc')) {
    fail(`loadCapabilityMap keys are ${JSON.stringify([...map.keys()])}`)
  }
  if (map.get('worker')?.write !== true) fail('worker should be writable in loadCapabilityMap')
  if (map.get('reader')?.write !== false) fail('reader should not be writable in loadCapabilityMap')
  if (map.get('broken-doc')?.write !== false) fail('a readDocument failure must leave write false')

  // Without a pre-read inventory the service's compositionInventory is used.
  let inventoryCalls = 0
  const loaded = await unit.loadCapabilityMap({
    async compositionInventory() {
      inventoryCalls += 1
      return [{ id: 'worker', rows: [row(TOOL_CONTROL)] }]
    },
    async readDocument() {
      return { content: writableDoc }
    },
  })
  if (inventoryCalls !== 1) fail(`compositionInventory called ${inventoryCalls} times, expected 1`)
  if (!loaded.has('worker')) fail('loadCapabilityMap did not use compositionInventory when entries were omitted')

  const empty = await unit.loadCapabilityMap(undefined)
  if (!(empty instanceof Map) || empty.size !== 0) fail('loadCapabilityMap(undefined) must return an empty Map')

  if (problems.length > 0) {
    console.error('FAIL')
    for (const problem of problems) console.error(` - ${problem}`)
    process.exit(1)
  }
  console.log('OK capabilities/index.js')
  console.log(' - derived read/write/shell/web/team/delegate from active rows and tool-fs config')
  console.log(' - ignored inactive/conditional rows, parsed !!js documents, and degraded readDocument failures')
}

main().catch((error) => {
  console.error('FAIL')
  console.error(` - validator crashed: ${error && error.stack ? error.stack : error}`)
  process.exit(1)
})
