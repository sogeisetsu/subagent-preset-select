#!/usr/bin/env node
/**
 * Offline check for the `lead` preset's externally configurable pool.
 *
 * `lead/preset.patch.yml` no longer lists the assignable child presets as a
 * literal: two rows read `lead-presets.json` beside the profile directory
 * (`baseUrl` of the tree this bundle patches):
 *
 *   - the spawn `tool-subagent` row's `allowedAgentPresets` becomes the
 *     model-visible `agent_preset` enum;
 *   - the `persona` row's `prefix` adds one routing line per `{ id, note }`
 *     entry, so the model learns what each child preset is for without any
 *     preset name being hard-coded in the bundle.
 *
 * The file may hold a string array (ids only) or an array of `{ id, note }`
 * objects. Both expressions are read out of the patch, never retyped here, so
 * the check fails when someone changes a row without changing the behavior it
 * documents.
 *
 * Each expression is evaluated exactly the way the Loader does —
 * `with (ctx) { return eval(expr) }`, so a bare `baseUrl` resolves from the
 * supplied context and `process` stays the real runtime's — for every case the
 * feature promises:
 *
 *   - missing file, malformed JSON, non-array JSON, empty array, empty `baseUrl`
 *     → the shipped fallback (ids) / the base persona (text);
 *   - a legal list → those ids in order, de-duplicated; only entries with a
 *     usable `note` contribute a persona line, capped at 12 lines of 160 chars;
 *   - illegal or non-string ids → dropped, and an all-invalid file → fallback;
 *   - `baseUrl` as a plain path or a `file:` URL, including spaces and non-ASCII
 *     directories (Windows profiles live under such paths).
 *
 *   node scripts/validate-preset-pool.cjs
 */
'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { loadYaml, substitutePatchJs } = require('./lib/patch-io.cjs')

const DEFAULTS = ['worker', 'reader', 'researcher', 'reviewer', 'verifier', 'cordis']
const FILE_NAME = 'lead-presets.json'
/** The base sentence the persona ships with; the expression must always extend it. */
const BASE_SENTENCE = 'You are a coding agent powered by the {{model}} model.'
/** Fixed management hint appended to every Lead persona (tools added in 1.14). */
const MANAGEMENT_HINT = [
  'Use preset_pool to change which presets you may assign as agent_preset.',
  'Use preset_visibility to change which presets are subagent-only (hidden from the human new-session and Settings preset pickers).',
  'Changes take effect only after the user reloads the bundle and starts a new conversation.',
].join('\n')
/** The persona the expression always starts with. */
const BASE_PERSONA = `${BASE_SENTENCE}\n\n${MANAGEMENT_HINT}`

const yaml = loadYaml()
const root = path.resolve(__dirname, '..')
const patchPath = path.join(root, 'lead', 'preset.patch.yml')
const problems = []
const checks = []

const fail = (message) => {
  problems.push(message)
  return false
}

if (!fs.existsSync(patchPath)) {
  console.error('FAIL')
  console.error(' - lead/preset.patch.yml does not exist')
  process.exit(1)
}
const source = fs.readFileSync(patchPath, 'utf8')
const { yamlSource, unparsed } = substitutePatchJs(source, yaml)
for (const line of unparsed) fail(`lead/preset.patch.yml: unsupported !!js scalar: ${line}`)
let patches
try {
  // js-yaml has no `!!js`; the shared reader swaps the Loader's tag for a string.
  patches = yaml.load(yamlSource)
} catch (error) {
  fail(`lead/preset.patch.yml does not parse: ${error.message}`)
}

let poolExpression
let personaExpression
if (Array.isArray(patches)) {
  const lead = patches
    .flatMap((entry) => (entry && Array.isArray(entry.insert) ? entry.insert : []))
    .find((row) => row && row.id === 'preset-lead')
  const plugins = lead && lead.config && Array.isArray(lead.config.plugins) ? lead.config.plugins : []
  const delegation = plugins.find((plugin) => plugin && plugin.id === 'delegation')
  const spawn = delegation && Array.isArray(delegation.config)
    ? delegation.config.find((plugin) => plugin && plugin.id === 'tool-subagent')
    : undefined
  const allowed = spawn && spawn.config ? spawn.config.allowedAgentPresets : undefined
  if (typeof allowed !== 'string') {
    fail(`lead: tool-subagent.config.allowedAgentPresets is ${JSON.stringify(allowed)}, expected a !!js expression string`)
  } else if (allowed.trim() === '') {
    fail('lead: tool-subagent.config.allowedAgentPresets is an empty expression')
  } else {
    poolExpression = allowed
  }
  const persona = plugins.find((plugin) => plugin && plugin.id === 'persona')
  const prefix = persona && persona.config ? persona.config.prefix : undefined
  if (typeof prefix !== 'string' || !prefix.includes(FILE_NAME)) {
    fail(`lead: persona.config.prefix is ${JSON.stringify(prefix)}, expected the !!js expression reading ${FILE_NAME}`)
  } else {
    personaExpression = prefix
  }
} else if (!problems.length) {
  fail('lead/preset.patch.yml is not a YAML sequence of patch entries')
}

// ── evaluate exactly like the Loader ────────────────────────────────────────
// eslint-disable-next-line no-new-func
const evaluate = new Function('ctx', 'expr', 'with (ctx) { return eval(expr) }')
const resolvePool = (baseUrl) => {
  const value = evaluate({ baseUrl }, poolExpression)
  if (!Array.isArray(value)) throw new Error(`expression returned ${typeof value}, not an array`)
  return value
}
const resolvePersona = (baseUrl) => {
  const value = evaluate({ baseUrl }, personaExpression)
  if (typeof value !== 'string') throw new Error(`expression returned ${typeof value}, not a string`)
  return value
}

// ── fixtures ────────────────────────────────────────────────────────────────
const createdDirs = []
function makeDir() {
  // A space and a non-ASCII segment: Windows profile paths commonly contain both.
  const dir = path.join(os.tmpdir(), `dsh lead presets 预设 ${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`)
  fs.mkdirSync(dir, { recursive: true })
  createdDirs.push(dir)
  return dir
}
function writePool(dir, content) {
  fs.writeFileSync(path.join(dir, FILE_NAME), content)
}

/** Pool-file shapes the id expression must accept or reject. */
const poolScenarios = [
  {
    name: 'missing file falls back to the shipped pool',
    baseUrl: (dir) => dir,
  },
  {
    name: 'a legal string array replaces the fallback in order',
    baseUrl: (dir) => dir,
    file: JSON.stringify(['worker', 'reader', 'my-reviewer']),
    expected: ['worker', 'reader', 'my-reviewer'],
  },
  {
    name: 'duplicate ids are dropped, first occurrence wins',
    baseUrl: (dir) => dir,
    file: JSON.stringify(['worker', 'custom-a', 'custom-a', 'reader', 'custom-b', 'worker']),
    expected: ['worker', 'custom-a', 'reader', 'custom-b'],
  },
  {
    name: 'object entries contribute their id',
    baseUrl: (dir) => dir,
    file: JSON.stringify([{ id: 'worker', note: 'writes code' }, { id: 'reader' }]),
    expected: ['worker', 'reader'],
  },
  {
    name: 'string and object entries mix',
    baseUrl: (dir) => dir,
    file: JSON.stringify(['worker', { id: 'audit', note: 'reviews' }, 'reader']),
    expected: ['worker', 'audit', 'reader'],
  },
  {
    name: 'malformed JSON falls back',
    baseUrl: (dir) => dir,
    file: '{ "worker": ',
  },
  {
    name: 'a non-array object falls back',
    baseUrl: (dir) => dir,
    file: JSON.stringify({ allowedAgentPresets: ['worker'] }),
  },
  {
    name: 'a bare string falls back',
    baseUrl: (dir) => dir,
    file: JSON.stringify('worker'),
  },
  {
    name: 'an empty array falls back: the tool schema needs at least one id',
    baseUrl: (dir) => dir,
    file: '[]',
  },
  {
    name: 'illegal ids are filtered out',
    baseUrl: (dir) => dir,
    file: JSON.stringify(['my reviewer', 'ok-1', 'ok-1', 'ok-2', 'Worker', '', '_x', 42, null, ['ok-3']]),
    expected: ['ok-1', 'ok-2'],
  },
  {
    name: 'an all-invalid file falls back',
    baseUrl: (dir) => dir,
    file: JSON.stringify(['My Preset', 'UPPER_CASE', '', 42, { note: 'no id' }]),
  },
  {
    name: 'a file: URL baseUrl reads the file',
    baseUrl: (dir) => pathToFileURL(dir).href + '/',
    file: JSON.stringify(['worker', 'file-url-preset']),
    expected: ['worker', 'file-url-preset'],
  },
  {
    name: 'a file: URL baseUrl without the trailing slash reads the file',
    baseUrl: (dir) => pathToFileURL(dir).href,
    file: JSON.stringify(['worker', 'file-url-no-slash']),
    expected: ['worker', 'file-url-no-slash'],
  },
  {
    name: 'a plain path baseUrl with a trailing separator reads the file',
    baseUrl: (dir) => dir + path.sep,
    file: JSON.stringify(['path-preset']),
    expected: ['path-preset'],
  },
  {
    name: 'an empty baseUrl falls back instead of reading the cwd',
    baseUrl: () => '',
  },
]

for (const scenario of poolScenarios) {
  const dir = makeDir()
  if (scenario.file !== undefined) writePool(dir, scenario.file)
  const baseUrl = scenario.baseUrl(dir)
  const expected = scenario.expected === undefined ? DEFAULTS : scenario.expected
  let actual
  try {
    actual = resolvePool(baseUrl)
  } catch (error) {
    fail(`${scenario.name}: expression threw: ${error.message}`)
    continue
  }
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  checks.push({ name: scenario.name, actual })
  if (!ok) fail(`${scenario.name}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`)
}

/** Persona-text cases: only notes change the prompt, and only within limits. */
const personaScenarios = [
  {
    name: 'no file leaves the base persona',
    baseUrl: (dir) => dir,
    exact: BASE_PERSONA,
  },
  {
    name: 'a string array leaves the base persona (no notes to show)',
    baseUrl: (dir) => dir,
    file: JSON.stringify(['worker', 'reader']),
    exact: BASE_PERSONA,
  },
  {
    name: 'objects without notes leave the base persona',
    baseUrl: (dir) => dir,
    file: JSON.stringify([{ id: 'worker' }, { id: 'reader', note: '' }]),
    exact: BASE_PERSONA,
  },
  {
    name: 'notes become one line per preset, in pool order',
    baseUrl: (dir) => dir,
    file: JSON.stringify([
      { id: 'reader', note: 'read-only investigation' },
      { id: 'worker', note: 'writes and runs code' },
    ]),
    present: [
      'agent_preset',
      '- reader: read-only investigation',
      '- worker: writes and runs code',
    ],
    ordered: ['- reader:', '- worker:'],
  },
  {
    name: 'note whitespace is collapsed and long notes are capped',
    baseUrl: (dir) => dir,
    file: JSON.stringify([{ id: 'audit', note: `  many   spaces\n and a  ${'x'.repeat(400)}` }]),
    present: ['- audit: many spaces and a '],
    expectNoteLength: 160,
  },
  {
    name: 'an invalid id contributes no line',
    baseUrl: (dir) => dir,
    file: JSON.stringify([{ id: 'Bad Id', note: 'ignored' }, { id: 'worker', note: 'kept' }]),
    present: ['- worker: kept'],
    absent: ['Bad Id'],
  },
  {
    name: 'at most 12 notes are shown',
    baseUrl: (dir) => dir,
    file: JSON.stringify(Array.from({ length: 15 }, (_, index) => ({ id: `p-${index}`, note: `note ${index}` }))),
    present: ['- p-0: note 0', '- p-11: note 11'],
    absent: ['- p-12: note 12'],
  },
  {
    name: 'a duplicate id keeps the first occurrence, even when that first entry has no note',
    baseUrl: (dir) => dir,
    file: JSON.stringify([{ id: 'worker' }, { id: 'worker', note: 'second note' }]),
    exact: BASE_PERSONA,
  },
]

for (const scenario of personaScenarios) {
  const dir = makeDir()
  if (scenario.file !== undefined) writePool(dir, scenario.file)
  const baseUrl = scenario.baseUrl(dir)
  let text
  try {
    text = resolvePersona(baseUrl)
  } catch (error) {
    fail(`${scenario.name}: expression threw: ${error.message}`)
    continue
  }
  checks.push({ name: scenario.name, actual: text })
  if (!text.startsWith(BASE_PERSONA)) fail(`${scenario.name}: persona no longer starts with the base sentence`)
  if (scenario.exact !== undefined && text !== scenario.exact) fail(`${scenario.name}: expected exactly the base persona`)
  for (const expected of scenario.present || []) {
    if (!text.includes(expected)) fail(`${scenario.name}: persona is missing ${JSON.stringify(expected)}`)
  }
  for (const absent of scenario.absent || []) {
    if (text.includes(absent)) fail(`${scenario.name}: persona unexpectedly contains ${JSON.stringify(absent)}`)
  }
  if (scenario.ordered !== undefined) {
    const positions = scenario.ordered.map((needle) => text.indexOf(needle))
    const sorted = positions.every((position, index) => index === 0 || positions[index - 1] < position)
    if (positions.some((position) => position < 0) || !sorted) fail(`${scenario.name}: persona lines are out of pool order`)
  }
  if (scenario.expectNoteLength !== undefined) {
    const match = /\n- audit: (.*)$/.exec(text)
    if (match === null) fail(`${scenario.name}: the audit line is missing`)
    else if (match[1].length > scenario.expectNoteLength) fail(`${scenario.name}: note is longer than ${scenario.expectNoteLength} characters`)
  }
  if (text.includes('\n') && text.split('\n').some((line) => line.length > 200)) {
    fail(`${scenario.name}: persona contains a line longer than 200 characters`)
  }
}

// ── cross-check the patch expressions against the shared format.js rules ─────
// The expressions cannot import pool/format.js, so this section pins the two
// copies to the same normalization and fallback semantics on the same fixtures.
async function crossCheckAgainstFormat() {
  const format = await import(pathToFileURL(path.join(root, 'pool', 'format.js')).href)
  const parseFixture = (text) => {
    try {
      return { ok: true, value: JSON.parse(text) }
    } catch {
      return { ok: false }
    }
  }
  for (const scenario of poolScenarios) {
    if (scenario.file === undefined) continue
    const parsed = parseFixture(scenario.file)
    const expected = parsed.ok && Array.isArray(parsed.value)
      ? (() => {
          const normalized = format.normalizeEntries(parsed.value)
          return normalized.presets.length > 0 ? normalized.presets.map((preset) => preset.id) : [...format.DEFAULT_POOL]
        })()
      : [...format.DEFAULT_POOL]
    const dir = makeDir()
    writePool(dir, scenario.file)
    let actual
    try {
      actual = resolvePool(scenario.baseUrl(dir))
    } catch (error) {
      fail(`format cross-check (${scenario.name}): expression threw: ${error.message}`)
      continue
    }
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      fail(`format cross-check (${scenario.name}): expression gave ${JSON.stringify(actual)}, format.js expects ${JSON.stringify(expected)}`)
    }
    if (parsed.ok && Array.isArray(parsed.value) && format.normalizeEntries(parsed.value).presets.length > 0) {
      const normalized = format.normalizeEntries(parsed.value)
      const hasInvalidEntry = normalized.issues.some((issue) => issue.startsWith('ignored invalid'))
      const strict = format.normalizePool(parsed.value)
      if (hasInvalidEntry) {
        if (!('error' in strict)) fail(`format cross-check (${scenario.name}): normalizePool should reject an invalid id`)
      } else if ('error' in strict) {
        fail(`format cross-check (${scenario.name}): normalizePool rejected a file the expression accepts: ${strict.error}`)
      } else if (JSON.stringify(strict.presets) !== JSON.stringify(normalized.presets)) {
        fail(`format cross-check (${scenario.name}): normalizePool and normalizeEntries disagree`)
      }
    }
  }
  for (const scenario of personaScenarios) {
    if (scenario.file === undefined) continue
    const parsed = parseFixture(scenario.file)
    if (!parsed.ok || !Array.isArray(parsed.value)) continue
    const normalized = format.normalizeEntries(parsed.value)
    const expectedLines = normalized.presets
      .filter((preset) => preset.note !== undefined)
      .slice(0, format.NOTE_LINE_LIMIT)
      .map((preset) => `- ${preset.id}: ${preset.note}`)
    const dir = makeDir()
    writePool(dir, scenario.file)
    let text
    try {
      text = resolvePersona(scenario.baseUrl(dir))
    } catch (error) {
      fail(`format cross-check persona (${scenario.name}): expression threw: ${error.message}`)
      continue
    }
    if (expectedLines.length === 0) {
      if (text !== BASE_PERSONA) fail(`format cross-check persona (${scenario.name}): expected the base persona`)
    } else {
      const actualLines = text.split('\n').filter((line) => line.startsWith('- '))
      if (JSON.stringify(actualLines) !== JSON.stringify(expectedLines)) {
        fail(`format cross-check persona (${scenario.name}): lines ${JSON.stringify(actualLines)} differ from format.js ${JSON.stringify(expectedLines)}`)
      }
    }
  }
  checks.push({ name: 'format.js cross-check (ids + notes + fallbacks)', actual: 'inline rules match' })
}

function finish() {
  for (const dir of createdDirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {
      // A leftover temp fixture is harmless on Windows; nothing else depends on it.
    }
  }
  if (problems.length > 0) {
    console.error('FAIL')
    for (const problem of problems) console.error(` - ${problem}`)
    process.exit(1)
  }
  console.log('OK lead/preset.patch.yml allowedAgentPresets + persona notes')
  console.log(` - fallback pool: ${JSON.stringify(DEFAULTS)}`)
  for (const check of checks) {
    const text = JSON.stringify(check.actual)
    console.log(` - ${check.name}: ${text.length > 100 ? text.slice(0, 100) + '…' : text}`)
  }
}

crossCheckAgainstFormat().then(finish, (error) => {
  fail(`format cross-check threw: ${error.message}`)
  finish()
})
