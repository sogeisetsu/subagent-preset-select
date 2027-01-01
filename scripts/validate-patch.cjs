#!/usr/bin/env node
/**
 * Offline structural check for the bundle's patch files.
 *
 * The bundle manifest (`package.json` `dsh.bundle.patch`) lists one or more patch
 * files; every preset declares itself in its own unit folder
 * (`lead/preset.patch.yml`, `worker/preset.patch.yml`, `reader/preset.patch.yml`)
 * beside its subpath plugin and locale metadata.
 * This script reads the manifest, parses every listed file, compiles every `!!js`
 * expression, and asserts the declarations the bundle claims, including which
 * patch file each declaration must live in.
 *
 * The Loader gives the files their own `!!js` scalar tag, which a plain YAML
 * parser does not know. Every expression in this bundle is single-line, so the
 * script swaps each `!!js ` occurrence for `!!str `, parses the document, and
 * compiles the original expressions as JavaScript.
 *
 * `js-yaml` resolves from this package's own `node_modules` (run `npm install`),
 * and falls back to the DSH profile's copy inside a DSH-launched shell.
 *
 *   node scripts/validate-patch.cjs
 */
'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { loadYaml, substitutePatchJs } = require('./lib/patch-io.cjs')

const yaml = loadYaml()
const root = path.resolve(__dirname, '..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const declared = manifest.dsh?.bundle?.patch
const patchFiles = Array.isArray(declared) ? declared : declared === undefined ? [] : [declared]

const problems = []
const notes = []
const fail = (message) => problems.push(message)

if (patchFiles.length === 0) {
  console.error('FAIL')
  console.error(' - package.json declares no dsh.bundle.patch file')
  process.exit(1)
}

// ── parse every listed patch file and collect its inserted rows ───────────────
const rows = []
for (const relative of patchFiles) {
  const patchPath = path.resolve(root, relative)
  if (!fs.existsSync(patchPath)) {
    fail(`${relative}: patch file does not exist`)
    continue
  }
  const source = fs.readFileSync(patchPath, 'utf8')
  const { yamlSource, expressions, unparsed } = substitutePatchJs(source, yaml)
  for (const line of unparsed) {
    fail(`${relative}: unsupported !!js scalar (only single-line values are compile-checked): ${line}`)
  }
  for (const expression of expressions) {
    try {
      // eslint-disable-next-line no-new-func
      new Function('baseUrl', 'ctx', 'process', `return (${expression})`)
    } catch (error) {
      fail(`${relative}: !!js does not compile: ${error.message}`)
    }
  }
  notes.push(`${relative}: ${expressions.length} !!js expression(s)`)

  let document
  try {
    document = yaml.load(yamlSource)
  } catch (error) {
    fail(`${relative}: patch file does not parse: ${error.message}`)
    continue
  }
  if (!Array.isArray(document)) {
    fail(`${relative}: patch document is not a YAML sequence`)
    continue
  }
  for (const entry of document) {
    if (!entry || !Array.isArray(entry.insert)) {
      fail(`${relative}: patch entry has no \`insert\` list`)
      continue
    }
    for (const row of entry.insert) rows.push({ ...row, sourceFile: relative })
  }
}

// ── declarations in load order ────────────────────────────────────────────────
/** The preset rows, each declared by its own unit's patch file. */
const presetItems = ['lead', 'worker', 'reader', 'researcher', 'reviewer', 'verifier'].map((preset) => ({
  row: `preset-${preset}`,
  module: `${manifest.name}/${preset}`,
  preset,
  file: `./${preset}/preset.patch.yml`,
}))
/**
 * The package-root row: a bundle serves its browser artifact from a Loader row
 * named exactly after the package (`dsh.client` + `exports["./client"]`), so this
 * row is not a preset and carries no `config`.
 */
const clientItem = { row: 'preset-label', module: manifest.name, preset: undefined, file: './preset-label/cordis.patch.yml' }
/**
 * The pool row: a Host-only unit that seeds `<profile>/lead-presets.json`. It
 * declares no preset either, but it does take a `config` (`profileDir`), which the
 * preset branch below never inspects.
 */
const poolItem = { row: 'preset-pool', module: `${manifest.name}/pool`, preset: undefined, file: './pool/cordis.patch.yml' }
/**
 * The roster-filter row: a Host-only unit that hides this bundle's internal
 * role presets from the `agentPresets/list` Remote. It declares no preset.
 */
const rosterFilterItem = { row: 'preset-roster-filter', module: `${manifest.name}/roster-filter`, preset: undefined, file: './roster-filter/cordis.patch.yml' }
const expected = [...presetItems, clientItem, poolItem, rosterFilterItem]
const actualIds = rows.map((row) => row.id)
if (JSON.stringify(actualIds) !== JSON.stringify(expected.map((item) => item.row))) {
  fail(`insert ids across patch files are ${JSON.stringify(actualIds)}`)
}
for (const item of expected) {
  const matches = rows.filter((candidate) => candidate.id === item.row)
  if (matches.length === 0) continue
  if (matches.length > 1) fail(`${item.row}: declared more than once`)
  const row = matches[0]
  if (row.name !== item.module) fail(`${item.row}: name is ${JSON.stringify(row.name)}`)
  if (row.sourceFile !== item.file) fail(`${item.row}: declared in ${row.sourceFile}, expected ${item.file}`)
  if (item.preset === undefined) continue
  if (row.config?.id !== item.preset) fail(`${item.row}: config.id is ${JSON.stringify(row.config?.id)}`)
  if (!Array.isArray(row.config?.plugins) || row.config.plugins.length === 0) {
    fail(`${item.row}: config.plugins is not a non-empty list`)
  }
  const iconExport = manifest.exports?.[`./${item.preset}/icon`]
  if (iconExport !== `./${item.preset}/icon.svg`) {
    fail(`${item.preset}: exports ./${item.preset}/icon must point at ./${item.preset}/icon.svg`)
  }
  const iconPath = path.join(root, `${item.preset}/icon.svg`)
  if (!fs.existsSync(iconPath)) {
    fail(`${item.preset}: missing ${item.preset}/icon.svg`)
  } else {
    const icon = fs.readFileSync(iconPath, 'utf8')
    if (!/^<svg[\s>]/.test(icon.trim())) fail(`${item.preset}: icon.svg is not an SVG`)
    if (/<text|<image|<style|script|foreignObject/.test(icon)) fail(`${item.preset}: icon.svg uses a forbidden element`)
    if (Buffer.byteLength(icon) > 256 * 1024) fail(`${item.preset}: icon.svg exceeds 256 KiB`)
  }
}

// ── the browser artifact the package-root row serves ──────────────────────────
// client-modules resolves `exports["./client"]` from the package manifest of the
// row whose name is the bare package name, and the browser factory registers
// itself under that same package id. A mismatch leaves the row mounted with no
// client module, so these are hard requirements rather than style checks.
/** Strip comments and string literals so a JSX-shaped tag can be spotted. */
function stripCommentsAndStrings(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
    .replace(/"(?:[^"\\\n]|\\.)*"/g, '""')
    .replace(/`(?:[^`\\]|\\.)*`/g, '``')
}
if (manifest.exports?.['.'] !== './preset-label/index.js') {
  fail(`exports["."] is ${JSON.stringify(manifest.exports?.['.'])}, expected ./preset-label/index.js`)
}
if (manifest.exports?.['./client'] !== './preset-label/client.js') {
  fail(`exports["./client"] is ${JSON.stringify(manifest.exports?.['./client'])}, expected ./preset-label/client.js`)
}
const hostHalf = path.join(root, 'preset-label', 'index.js')
if (!fs.existsSync(hostHalf)) {
  fail('./preset-label/index.js is missing')
} else {
  const hostSource = fs.readFileSync(hostHalf, 'utf8')
  if (!hostSource.includes('sessionProjections')) {
    fail('preset-label/index.js must register its turn-outcome projection on sessionProjections')
  }
  if (!hostSource.includes(`'presetSelectTurnOutcome'`)) {
    fail('preset-label/index.js no longer registers the presetSelectTurnOutcome projection key')
  }
  if (!hostSource.includes(`'presetSelectTaskReport'`)) {
    fail('preset-label/index.js no longer registers the presetSelectTaskReport projection key')
  }
  if (!hostSource.includes(`'presetSelectCapabilities'`)) {
    fail('preset-label/index.js no longer registers the presetSelectCapabilities projection key')
  }
  if (typeof manifest.dependencies?.zod !== 'string' || manifest.dependencies.zod === '') {
    fail('package.json must declare the zod runtime dependency used by preset-label/index.js')
  }
}
if (manifest.dsh?.client?.platform !== 'web') {
  fail(`dsh.client.platform is ${JSON.stringify(manifest.dsh?.client?.platform)}, expected "web"`)
}
if (!Array.isArray(manifest.files) || !manifest.files.includes('preset-label')) {
  fail('files does not ship the preset-label unit')
}
for (const relative of ['./preset-label/index.js', './preset-label/client.js']) {
  const file = path.join(root, relative)
  if (!fs.existsSync(file)) fail(`${relative} is missing`)
}
const browserArtifact = path.join(root, 'preset-label', 'client.js')
if (fs.existsSync(browserArtifact)) {
  const source = fs.readFileSync(browserArtifact, 'utf8')
  if (!source.includes('window.__ModuleLoader__.load(')) {
    fail('preset-label/client.js is not a __ModuleLoader__ artifact')
  }
  if (!source.includes(`id: '${manifest.name}'`)) {
    fail(`preset-label/client.js registers under an id other than ${JSON.stringify(manifest.name)}`)
  }
  if (!source.includes(`presetSelectTurnOutcome`)) {
    fail('preset-label/client.js does not read the presetSelectTurnOutcome summary projection')
  }
  if (!source.includes(`presetSelectTaskReport`)) {
    fail('preset-label/client.js does not read the presetSelectTaskReport summary projection')
  }
  if (!source.includes(`presetSelectCapabilities`)) {
    fail('preset-label/client.js does not read the presetSelectCapabilities summary projection')
  }
  if (/<[a-z][\w-]*[^<>]*>/i.test(stripCommentsAndStrings(source))) {
    fail('preset-label/client.js contains JSX; the shipped artifact must be plain JavaScript')
  }
}

// ── the task-report tool and the shared capability derivation module ──────────
if (manifest.exports?.['./task-report'] !== './task-report/index.js') {
  fail(`exports["./task-report"] is ${JSON.stringify(manifest.exports?.['./task-report'])}, expected ./task-report/index.js`)
}
if (!Array.isArray(manifest.files) || !manifest.files.includes('task-report')) fail('files does not ship the task-report unit')
if (!Array.isArray(manifest.files) || !manifest.files.includes('capabilities')) fail('files does not ship the capabilities module')
for (const relative of ['./task-report/index.js', './task-report/format.js', './capabilities/index.js']) {
  if (!fs.existsSync(path.join(root, relative))) fail(`${relative} is missing`)
}
if (typeof manifest.dependencies?.['js-yaml'] !== 'string' || manifest.dependencies['js-yaml'] === '') {
  fail('package.json must declare the js-yaml runtime dependency used by capabilities/index.js')
}

// ── the pool unit: a Host-only row that seeds the user file ──────────────────
if (manifest.exports?.['./pool'] !== './pool/index.js') {
  fail(`exports["./pool"] is ${JSON.stringify(manifest.exports?.['./pool'])}, expected ./pool/index.js`)
}
if (manifest.exports?.['./pool/tool'] !== './pool/tool.js') {
  fail(`exports["./pool/tool"] is ${JSON.stringify(manifest.exports?.['./pool/tool'])}, expected ./pool/tool.js`)
}
if (!Array.isArray(manifest.files) || !manifest.files.includes('pool')) fail('files does not ship the pool unit')
for (const relative of ['./pool/index.js', './pool/cordis.patch.yml', './pool/icon.svg']) {
  if (!fs.existsSync(path.join(root, relative))) fail(`${relative} is missing`)
}
const poolRow = rows.find((row) => row.id === 'preset-pool')
if (poolRow === undefined) fail('preset-pool row is missing')
else {
  const profileDir = poolRow.config && poolRow.config.profileDir
  // After the `!!js` substitution the value is the expression source (`baseUrl`).
  if (typeof profileDir !== 'string' || !profileDir.includes('baseUrl')) {
    fail(`preset-pool: config.profileDir must be the !!js baseUrl expression, got ${JSON.stringify(profileDir)}`)
  }
}


// ── per-preset checks ─────────────────────────────────────────────────────────
const presets = new Map(rows.filter((row) => row.config !== undefined).map((row) => [row.config.id, row]))
const lead = presets.get('lead')
const leadPlugins = lead?.config?.plugins
if (lead === undefined) fail('lead preset is missing')
else if (!Array.isArray(leadPlugins)) fail('lead: config.plugins is not a list')
else {
  // DSH 0.4.0's shipped `standard` preset moved these rows out of a
  // `delegation` group (whose only purpose was isolating the removed
  // workflow engine); keep the lead composition aligned.
  const spawn = leadPlugins.find((plugin) => plugin.id === 'tool-subagent')
  for (const required of ['progress-updates', 'tool-subagent-control', 'tool-subagent', 'tool-subagent-fork']) {
    if (!leadPlugins.some((plugin) => plugin.id === required)) {
      fail(`lead: missing shipped standard row "${required}"`)
    }
  }
  for (const removed of ['delegation', 'workflow-ptc', 'tool-workflow']) {
    if (leadPlugins.some((plugin) => plugin.id === removed)) {
      fail(`lead: obsolete row "${removed}" is not part of DSH 0.4.0's standard preset`)
    }
  }
  if (!spawn) fail('lead: tool-subagent row is missing')
  else {
    // The pool is no longer a literal: `lead-presets.json` replaces it at mount.
    // The semantics (fallback, filtering, file-URL handling) are covered by
    // `scripts/validate-preset-pool.cjs`; here the shape and the documented
    // fallback ids must survive.
    const allowed = spawn.config && spawn.config.allowedAgentPresets
    if (typeof allowed !== 'string' || allowed.trim() === '') {
      fail(`lead: allowedAgentPresets must be the !!js expression reading lead-presets.json, got ${JSON.stringify(allowed)}`)
    } else {
      for (const id of ['worker', 'reader', 'researcher', 'reviewer', 'verifier', 'cordis']) {
        if (!new RegExp(`['"]${id}['"]`).test(allowed)) {
          fail(`lead: allowedAgentPresets expression no longer names the fallback id ${JSON.stringify(id)}`)
        }
      }
    }
    if (spawn.config.agentPreset !== undefined) fail('lead: agentPreset must stay unset so omission inherits the parent')
  }
  const fork = leadPlugins.find((plugin) => plugin.id === 'tool-subagent-fork')
  if (fork !== undefined && fork.config !== undefined && fork.config !== null
    && ('agentPreset' in fork.config || 'allowedAgentPresets' in fork.config)) {
    fail('lead: tool-subagent-fork must not configure agent presets; the fork provider inherits the parent preset and DSH rejects preset selection on it')
  }
  const persona = leadPlugins.find((plugin) => plugin.id === 'persona')
  const prefix = persona?.config?.prefix
  if (typeof prefix !== 'string' || !prefix.includes('lead-presets.json') || !prefix.includes('{{model}}')) {
    fail('lead: persona.prefix must be the !!js expression reading lead-presets.json and keeping the {{model}} placeholder')
  }
  const suffix = persona?.config?.suffix
  if (typeof suffix !== 'string' || suffix.trim() === '') {
    fail('lead: persona.suffix must carry the static orchestration discipline')
  } else {
    for (const marker of [
      '<Role>',
      '<Workflow>',
      '<Recovery>',
      '<Communication>',
      'send_message',
      'task_report',
      'Compaction does not end the task',
      'delegated child',
      'progress-update guidance',
      'plan mode',
      'sandbox rules',
    ]) {
      if (!suffix.includes(marker)) fail(`lead: persona.suffix is missing ${JSON.stringify(marker)}`)
    }
    for (const token of ['orchestrator', 'orchestrator.md', '<user_request>', '.opencode/', '/preset', 'Fixer', 'Explorer', 'Oracle', 'Observer', 'council']) {
      if (suffix.includes(token)) fail(`lead: persona.suffix mentions OMO/OpenCode-only token ${JSON.stringify(token)}`)
    }
    if (/\{\{|\}\}/.test(suffix)) fail('lead: persona.suffix must not contain template braces')
    const suffixLines = suffix.split(/\r?\n/)
    for (const line of suffixLines) {
      if (line.length > 200) fail(`lead: persona.suffix line longer than 200 characters: ${JSON.stringify(line.slice(0, 80))}`)
      if (line.startsWith('- ')) fail(`lead: persona.suffix line starts with "- ": ${JSON.stringify(line.slice(0, 80))}`)
    }
    if (suffix.length > 3500) fail(`lead: persona.suffix is ${suffix.length} characters, above the 3500-character budget`)
    notes.push(`lead: persona.suffix is ${suffix.length} characters across ${suffixLines.length} lines`)
  }
  // The row list is the shipped `standard` composition (27 rows on DSH 0.4.0)
  // minus `tool-cordis` (deliberate: only the `cordis` preset sees
  // `cordis_inspect_*`), plus the legacy Office compatibility row and the pool
  // editor row; a new or dropped row is a deliberate change that also updates
  // this number and the docs.
  if (leadPlugins.length !== 28) {
    fail(`lead: expected 26 shipped rows plus the legacy office row and the pool editor, found ${leadPlugins.length}`)
  }
  // DSH 0.2.3-alpha.2 renamed the Office package. A preset row needs a literal
  // `name` (the registry rejects an expression), so the two names are two rows and
  // the one this DSH does not install disables itself through the Host inventory.
  // A disabled row is never imported, so its absent module cannot fail the mount.
  const renamed = ['tool-document', 'tool-office'].map((id) => leadPlugins.find((plugin) => plugin.id === id))
  if (renamed.some((row) => row === undefined)) {
    fail('lead: the office/document compatibility rows are missing')
  } else {
    for (const row of renamed) {
      if (typeof row.name !== 'string' || row.name.startsWith('(') || !row.name.includes('@deepseek-ai/dsh-tool-')) {
        fail(`lead: ${row.id} must carry a literal module name, got ${JSON.stringify(row.name)}`)
      }
      if (typeof row.disabled !== 'string' || !row.disabled.includes('pluginPackages')) {
        fail(`lead: ${row.id} must disable itself through the !!js pluginPackages probe`)
      }
    }
    if (renamed[0].name === renamed[1].name) fail('lead: the office/document rows must name different packages')
    // The probe must fail closed: enable tool-document on a DSH with only that
    // package, enable tool-office on a DSH with only the old one, and disable
    // both whenever the inventory is absent/unresolvable (a missing module in an
    // enabled row fails the whole preset mount).
    const documentRow = renamed.find((row) => row.id === 'tool-document')
    const officeRow = renamed.find((row) => row.id === 'tool-office')
    const probeBaseUrl = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh office probe '))
    const evaluateProbe = (expression, ctx) => {
      // eslint-disable-next-line no-new-func
      const fn = new Function('ctx', 'baseUrl', 'process', `return (${expression})`)
      return fn(ctx, probeBaseUrl, process)
    }
    try {
      const inventory = (doc, office) => ({
        get: (name) => (name === 'pluginPackages' ? {
          packageOf: (specifier) => {
            if (specifier === '@deepseek-ai/dsh-tool-document') return doc ? {} : undefined
            if (specifier === '@deepseek-ai/dsh-tool-office') return office ? {} : undefined
            return undefined
          },
        } : undefined),
      })
      const probeCases = [
        { name: 'old DSH (office only)', ctx: inventory(false, true), documentDisabled: true, officeDisabled: false },
        { name: 'new DSH (document only)', ctx: inventory(true, false), documentDisabled: false, officeDisabled: true },
        { name: 'both packages present', ctx: inventory(true, true), documentDisabled: true, officeDisabled: true },
        { name: 'neither package present', ctx: inventory(false, false), documentDisabled: true, officeDisabled: true },
        { name: 'no pluginPackages service', ctx: { get: () => undefined }, documentDisabled: true, officeDisabled: true },
      ]
      for (const probeCase of probeCases) {
        const docDisabled = evaluateProbe(documentRow.disabled, probeCase.ctx)
        const officeDisabled = evaluateProbe(officeRow.disabled, probeCase.ctx)
        if (docDisabled !== probeCase.documentDisabled) {
          fail(`lead: office probe "${probeCase.name}" -> tool-document disabled=${String(docDisabled)}, expected ${String(probeCase.documentDisabled)}`)
        }
        if (officeDisabled !== probeCase.officeDisabled) {
          fail(`lead: office probe "${probeCase.name}" -> tool-office disabled=${String(officeDisabled)}, expected ${String(probeCase.officeDisabled)}`)
        }
      }
      if (!problems.some((problem) => problem.startsWith('lead: office probe'))) notes.push('lead: office/document probe is fail-closed across inventory cases')
    } finally {
      fs.rmSync(probeBaseUrl, { recursive: true, force: true })
    }
  }
  const poolTool = leadPlugins.find((plugin) => plugin.id === 'tool-preset-pool')
  if (poolTool === undefined) fail('lead: the tool-preset-pool row is missing')
  else {
    if (poolTool.name !== `${manifest.name}/pool/tool`) fail(`lead: tool-preset-pool name is ${JSON.stringify(poolTool.name)}`)
    const profileDir = poolTool.config && poolTool.config.profileDir
    if (typeof profileDir !== 'string' || !profileDir.includes('baseUrl')) {
      fail(`lead: tool-preset-pool config.profileDir must be the !!js baseUrl expression, got ${JSON.stringify(profileDir)}`)
    }
  }
  notes.push(`lead: ${leadPlugins.length} rows, spawn tool reads allowedAgentPresets from lead-presets.json (fallback worker, reader, researcher, reviewer, verifier, cordis)`)
}

/**
 * Teammate role expectations: read-only roles must keep tool-fs read-only,
 * writable roles must keep apply_patch enabled, only roles that must run commands
 * mount a shell, and only roles expected to look things up mount web.
 */
const teammates = [
  { id: 'worker', shell: true, web: true, writable: true },
  { id: 'reader', shell: false, web: false, writable: false },
  { id: 'researcher', shell: false, web: true, writable: false },
  { id: 'reviewer', shell: false, web: false, writable: false },
  { id: 'verifier', shell: true, web: false, writable: false },
]
for (const spec of teammates) {
  const { id } = spec
  const preset = presets.get(id)
  if (preset === undefined) {
    fail(`${id} preset is missing`)
    continue
  }
  const plugins = preset.config?.plugins
  if (!Array.isArray(plugins)) {
    fail(`${id}: config.plugins is not a list`)
    continue
  }
  const ids = plugins.map((plugin) => plugin.id)
  for (const required of ['persona', 'agent-instructions', 'skill-filesystem', 'tool-skill', 'tool-subagent-control', 'compaction']) {
    if (!ids.includes(required)) fail(`${id}: missing row "${required}"`)
  }
  const reportRow = plugins.find((plugin) => plugin.id === 'tool-task-report')
  if (reportRow === undefined) {
    fail(`${id}: missing row "tool-task-report"`)
  } else {
    if (reportRow.name !== `${manifest.name}/task-report`) {
      fail(`${id}: tool-task-report name is ${JSON.stringify(reportRow.name)}, expected ${JSON.stringify(`${manifest.name}/task-report`)}`)
    }
    if (reportRow.config?.role !== id) {
      fail(`${id}: tool-task-report config.role is ${JSON.stringify(reportRow.config?.role)}, expected ${JSON.stringify(id)}`)
    }
  }
  const personaRow = plugins.find((plugin) => plugin.id === 'persona')
  const personaPrefix = personaRow?.config?.prefix
  if (typeof personaPrefix !== 'string' || !personaPrefix.includes('task_report')) {
    fail(`${id}: persona prefix must tell the teammate to finish with task_report`)
  }
  if (ids.includes('tool-subagent')) fail(`${id}: must not mount a delegation tool`)
  const fsRow = plugins.find((plugin) => plugin.id === 'tool-fs')
  if (!fsRow) fail(`${id}: missing tool-fs`)
  else if (!spec.writable) {
    const config = fsRow.config ?? {}
    if (!(config.write === false && config.edit === false && config.applyPatch === false)) {
      fail(`${id}: tool-fs must be read-only (write, edit, and applyPatch all false)`)
    }
  } else {
    const config = fsRow.config ?? {}
    if (config.write === false || config.edit === false) fail(`${id}: writable role must keep write and edit enabled`)
    if (config.applyPatch === false) fail(`${id}: writable role must keep apply_patch enabled`)
  }
  const shellRows = ['tool-bash', 'tool-pwsh'].filter((rowId) => ids.includes(rowId))
  if ((shellRows.length > 0) !== spec.shell) {
    fail(`${id}: shell rows present=${String(shellRows.length > 0)}, expected ${String(spec.shell)}`)
  }
  if (spec.shell && shellRows.length !== 2) {
    fail(`${id}: shell roles must mount both tool-bash and tool-pwsh`)
  }
  if (spec.shell && shellRows.length === 2) {
    const bash = plugins.find((plugin) => plugin.id === 'tool-bash')
    const pwsh = plugins.find((plugin) => plugin.id === 'tool-pwsh')
    const win32 = typeof bash.disabled === 'string' && bash.disabled.includes("process.platform === 'win32'")
    const nonWin32 = typeof pwsh.disabled === 'string' && pwsh.disabled.includes("process.platform !== 'win32'")
    if (!win32 || !nonWin32) fail(`${id}: shell rows must select by platform through !!js`)
  }
  const webRow = plugins.find((plugin) => plugin.id === 'tool-web')
  if ((webRow !== undefined) !== spec.web) {
    fail(`${id}: tool-web present=${String(webRow !== undefined)}, expected ${String(spec.web)}`)
  }
  if (spec.web && (webRow.name !== '@deepseek-ai/dsh-tool-web' || webRow.config?.fetch !== true)) {
    fail(`${id}: tool-web must mount @deepseek-ai/dsh-tool-web with fetch: true`)
  }
  notes.push(`${id}: ${plugins.length} rows`)
}

// ── the roster-filter unit: hides internal role presets from the human roster ─
if (manifest.exports?.['./roster-filter'] !== './roster-filter/index.js') {
  fail(`exports["./roster-filter"] is ${JSON.stringify(manifest.exports?.['./roster-filter'])}, expected ./roster-filter/index.js`)
}
if (!Array.isArray(manifest.files) || !manifest.files.includes('roster-filter')) fail('files does not ship the roster-filter unit')
for (const relative of ['./roster-filter/index.js', './roster-filter/cordis.patch.yml', './roster-filter/icon.svg', './roster-filter/locale/en.json', './roster-filter/locale/zh.json']) {
  if (!fs.existsSync(path.join(root, relative))) fail(`${relative} is missing`)
}
const rosterFilterRow = rows.find((row) => row.id === 'preset-roster-filter')
if (rosterFilterRow === undefined) fail('preset-roster-filter row is missing')
else {
  const profileDir = rosterFilterRow.config && rosterFilterRow.config.profileDir
  if (typeof profileDir !== 'string' || !profileDir.includes('baseUrl')) {
    fail(`preset-roster-filter: config.profileDir must be the !!js baseUrl expression, got ${JSON.stringify(profileDir)}`)
  }
  const hidden = rosterFilterRow.config && rosterFilterRow.config.hidden
  const expectedHidden = ['worker', 'reader', 'researcher', 'reviewer', 'verifier']
  if (JSON.stringify(hidden) !== JSON.stringify(expectedHidden)) {
    fail(`preset-roster-filter: config.hidden is ${JSON.stringify(hidden)}, expected ${JSON.stringify(expectedHidden)}`)
  }
  notes.push('roster-filter: default hidden list worker, reader, researcher, reviewer, verifier; user list from subagent-only-presets.json overrides it')
}

// ── row ids are unique per preset ─────────────────────────────────────────────
for (const [id, preset] of presets) {
  const plugins = preset.config?.plugins
  if (!Array.isArray(plugins)) continue
  const ids = plugins.map((plugin) => plugin.id)
  const duplicates = ids.filter((value, index) => ids.indexOf(value) !== index)
  if (duplicates.length > 0) fail(`${id}: duplicate row ids ${JSON.stringify([...new Set(duplicates)])}`)
}

if (problems.length > 0) {
  console.error('FAIL')
  for (const problem of problems) console.error(` - ${problem}`)
  process.exit(1)
}
console.log(`OK ${patchFiles.join(', ')}`)
for (const note of notes) console.log(` - ${note}`)
