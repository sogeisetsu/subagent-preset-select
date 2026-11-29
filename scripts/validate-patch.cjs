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
const path = require('node:path')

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
  // Normalize CRLF so the single-line !!js scan below is line-ending independent.
  const source = fs.readFileSync(patchPath, 'utf8').replace(/\r\n/g, '\n')

  const expressions = []
  const substituted = source.split('\n').map((line) => {
    const match = /!!js\s+(.*)$/.exec(line)
    if (match === null) return line
    let expression = match[1].trim()
    if (expression.startsWith('"') && expression.endsWith('"')) {
      expression = expression.slice(1, -1).replace(/\\"/g, '"')
    }
    expressions.push(expression)
    return line.slice(0, match.index) + '!!str ' + JSON.stringify(expression)
  }).join('\n')

  for (const expression of expressions) {
    try {
      // eslint-disable-next-line no-new-func
      new Function('baseUrl', 'ctx', 'process', `return (${expression})`)
    } catch (error) {
      fail(`${relative}: !!js does not compile: ${error.message}`)
    }
  }
  notes.push(`${relative}: ${expressions.length} !!js expression(s)`)

  const document = yaml.load(substituted)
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
const expected = ['lead', 'worker', 'reader'].map((preset) => ({
  row: `preset-${preset}`,
  module: `${manifest.name}/${preset}`,
  preset,
  file: `./${preset}/preset.patch.yml`,
}))
if (JSON.stringify(rows.map((row) => row.id)) !== JSON.stringify(expected.map((item) => item.row))) {
  fail(`insert ids across patch files are ${JSON.stringify(rows.map((row) => row.id))}`)
}
const seen = new Set()
for (const item of expected) {
  const row = rows.find((candidate) => candidate.id === item.row)
  if (row === undefined) continue
  if (seen.has(item.row)) fail(`${item.row}: declared more than once`)
  seen.add(item.row)
  if (row.name !== item.module) fail(`${item.row}: name is ${JSON.stringify(row.name)}`)
  if (row.config?.id !== item.preset) fail(`${item.row}: config.id is ${JSON.stringify(row.config?.id)}`)
  if (row.sourceFile !== item.file) fail(`${item.row}: declared in ${row.sourceFile}, expected ${item.file}`)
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
    const icon = fs.readFileSync(iconPath, "utf8")
    if (!/^<svg[\s>]/.test(icon.trim())) fail(`${item.preset}: icon.svg is not an SVG`)
    if (/<text|<image|<style|script|foreignObject/.test(icon)) fail(`${item.preset}: icon.svg uses a forbidden element`)
    if (Buffer.byteLength(icon) > 256 * 1024) fail(`${item.preset}: icon.svg exceeds 256 KiB`)
  }
}

// ── per-preset checks ─────────────────────────────────────────────────────────
const presets = new Map(rows.map((row) => [row.config?.id, row]))
const lead = presets.get('lead')
if (!lead) fail('lead preset is missing')
else {
  const plugins = lead.config.plugins
  const delegation = plugins.find((plugin) => plugin.id === 'delegation')
  if (!delegation || !Array.isArray(delegation.config)) fail('lead: delegation group is missing')
  const spawn = delegation && Array.isArray(delegation.config)
    ? delegation.config.find((plugin) => plugin.id === 'tool-subagent')
    : undefined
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
      for (const id of ['worker', 'reader', 'cordis']) {
        if (!allowed.includes(`'${id}'`)) fail(`lead: allowedAgentPresets expression no longer names the fallback id ${JSON.stringify(id)}`)
      }
    }
    if (spawn.config.agentPreset !== undefined) fail('lead: agentPreset must stay unset so omission inherits the parent')
    notes.push(`lead: ${plugins.length} rows, spawn tool reads allowedAgentPresets from lead-presets.json (fallback worker, reader, cordis)`)
  }
  if (plugins.length < 20) fail('lead: plugin list looks truncated')
}

for (const id of ['worker', 'reader']) {
  const preset = presets.get(id)
  if (!preset) continue
  const ids = preset.config.plugins.map((plugin) => plugin.id)
  for (const required of ['persona', 'agent-instructions', 'skill-filesystem', 'tool-skill', 'tool-subagent-control', 'compaction']) {
    if (!ids.includes(required)) fail(`${id}: missing row "${required}"`)
  }
  if (ids.includes('tool-subagent')) fail(`${id}: must not mount a delegation tool`)
  const fsRow = preset.config.plugins.find((plugin) => plugin.id === 'tool-fs')
  if (!fsRow) fail(`${id}: missing tool-fs`)
  if (id === 'reader' && !(fsRow.config && fsRow.config.write === false && fsRow.config.edit === false)) {
    fail('reader: tool-fs is not read-only')
  }
  notes.push(`${id}: ${preset.config.plugins.length} rows`)
}

// ── row ids are unique per preset ─────────────────────────────────────────────
for (const [id, preset] of presets) {
  const ids = preset.config.plugins.map((plugin) => plugin.id)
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
