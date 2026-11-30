#!/usr/bin/env node
/**
 * Offline check for the `lead` preset's externally configurable allowlist.
 *
 * `lead/preset.patch.yml` no longer lists the assignable child presets as a
 * literal: the spawn row's `allowedAgentPresets` is a `!!js` expression that
 * reads `lead-presets.json` beside the profile directory (`baseUrl` of the tree
 * this bundle patches) and falls back to `worker`, `reader`, `cordis`.
 *
 * This script takes the expression out of the patch and evaluates it exactly the
 * way the Loader does — `with (ctx) { return eval(expr) }`, so a bare `baseUrl`
 * resolves from the supplied context and `process` stays the real runtime's — for
 * every case the feature promises:
 *
 *   - missing file, malformed JSON, non-array JSON, empty array, empty `baseUrl`
 *     → the shipped fallback;
 *   - a string array → that list, in order, de-duplicated;
 *   - illegal or non-string ids → dropped, and an all-invalid file → fallback;
 *   - `baseUrl` as a plain path or a `file:` URL, including spaces and non-ASCII
 *     directories (Windows profiles live under such paths).
 *
 * The expression is read from the patch, never retyped here, so the check fails
 * when someone changes the row without changing the behavior it documents.
 *
 *   node scripts/validate-preset-pool.cjs
 */
'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

function loadYaml() {
  try {
    return require('js-yaml')
  } catch {
    const profileDir = process.env.DSH_PROFILE_DIR
    if (!profileDir) {
      throw new Error('js-yaml not found: run `npm install` here, or run inside a DSH shell that sets DSH_PROFILE_DIR')
    }
    return require(path.join(profileDir, 'node_modules', 'js-yaml'))
  }
}

const DEFAULTS = ['worker', 'reader', 'cordis']
const FILE_NAME = 'lead-presets.json'

const yaml = loadYaml()
const root = path.resolve(__dirname, '..')
const patchPath = path.join(root, 'lead', 'preset.patch.yml')
const problems = []
const checks = []

const fail = (message) => {
  problems.push(message)
  return false
}

// ── take the expression out of the patch the way validate-patch.cjs does ─────
if (!fs.existsSync(patchPath)) {
  console.error('FAIL')
  console.error(' - lead/preset.patch.yml does not exist')
  process.exit(1)
}
const source = fs.readFileSync(patchPath, 'utf8').replace(/\r\n/g, '\n')
let patches
try {
  // js-yaml has no `!!js`; the Loader's tag is swapped for a plain string, and
  // the quoted scalar is unwrapped the same way `validate-patch.cjs` does.
  const substituted = source.split('\n').map((line) => {
    const match = /!!js\s+(.*)$/.exec(line)
    if (match === null) return line
    let expression = match[1].trim()
    if (expression.startsWith('"') && expression.endsWith('"')) {
      expression = expression.slice(1, -1).replace(/\\"/g, '"')
    }
    return line.slice(0, match.index) + '!!str ' + JSON.stringify(expression)
  }).join('\n')
  patches = yaml.load(substituted)
} catch (error) {
  fail(`lead/preset.patch.yml does not parse: ${error.message}`)
}

let expression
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
    expression = allowed
  }
} else if (!problems.length) {
  fail('lead/preset.patch.yml is not a YAML sequence of patch entries')
}

// ── evaluate exactly like the Loader ────────────────────────────────────────
// eslint-disable-next-line no-new-func
const evaluate = new Function('ctx', 'expr', 'with (ctx) { return eval(expr) }')
const resolvePool = (baseUrl) => {
  const value = evaluate({ baseUrl }, expression)
  if (!Array.isArray(value)) throw new Error(`expression returned ${typeof value}, not an array`)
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

const scenarios = [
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
    file: JSON.stringify(['My Preset', 'UPPER_CASE', '', 42]),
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

for (const scenario of scenarios) {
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
  checks.push({ name: scenario.name, ok, actual, expected })
  if (!ok) fail(`${scenario.name}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`)
}

// The fallback itself is part of the contract: the README, the tool schema
// (min 1 id), and `validate-patch.cjs` all describe these three, in this order.
if (checks[0] && checks[0].ok === false) fail('the shipped fallback pool is no longer the documented set')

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
console.log('OK lead/preset.patch.yml allowedAgentPresets')
console.log(` - default pool: ${JSON.stringify(DEFAULTS)}`)
for (const check of checks) console.log(` - ${check.name}: ${JSON.stringify(check.actual)}`)
