#!/usr/bin/env node
/**
 * Offline structural check for `subagent-preset-select/cordis.patch.yml`.
 *
 * The Loader gives the file its own `!!js` scalar tag, which a plain YAML
 * parser does not know. Every expression in this bundle is single-line, so the
 * script swaps each `!!js ` occurrence for `!!str `, parses the document, and
 * compiles the original expressions as JavaScript. It then asserts the three
 * declarations and the one intended deviation this bundle claims.
 *
 * Run with the profile's js-yaml:
 *   node scripts/validate-patch.cjs
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')

const profileDir = process.env.DSH_PROFILE_DIR
if (!profileDir) throw new Error('DSH_PROFILE_DIR is not set')

const yaml = require(path.join(profileDir, 'node_modules', 'js-yaml'))

const patchPath = path.resolve(__dirname, '..', 'subagent-preset-select', 'cordis.patch.yml')
const source = fs.readFileSync(patchPath, 'utf8')

const problems = []
const notes = []
const fail = (message) => problems.push(message)

// ── detach and compile every !!js expression, then parse plain YAML ──────────
const expressions = []
const substituted = source.split('\n').map((line, index) => {
  const match = /!!js\s+(.*)$/.exec(line)
  if (match === null) return line
  let expression = match[1].trim()
  if (expression.startsWith('"') && expression.endsWith('"')) {
    expression = expression.slice(1, -1).replace(/\\"/g, '"')
  }
  expressions.push({ line: index + 1, expression })
  return line.slice(0, match.index) + '!!str ' + JSON.stringify(expression)
}).join('\n')

for (const { line, expression } of expressions) {
  try {
    // eslint-disable-next-line no-new-func
    new Function('baseUrl', 'ctx', 'process', `return (${expression})`)
  } catch (error) {
    fail(`line ${line}: !!js does not compile: ${error.message}`)
  }
}
notes.push(`compiled ${expressions.length} !!js expressions`)

const document = yaml.load(substituted)

// ── document shape ────────────────────────────────────────────────────────────
if (!Array.isArray(document)) fail('patch document is not a YAML sequence')
const entry = Array.isArray(document) ? document[0] : undefined
if (!entry || !Array.isArray(entry.insert)) fail('first patch entry has no `insert` list')
const rows = entry && Array.isArray(entry.insert) ? entry.insert : []

const expectedIds = ['preset-lead', 'preset-worker', 'preset-reader']
const gotIds = rows.map((row) => row.id)
if (JSON.stringify(gotIds) !== JSON.stringify(expectedIds)) {
  fail(`insert ids are ${JSON.stringify(gotIds)}, expected ${JSON.stringify(expectedIds)}`)
}

// ── every row is a preset declaration ─────────────────────────────────────────
const presets = new Map()
for (const row of rows) {
  if (row.name !== '@deepseek-ai/dsh-agent-preset') fail(`${row.id}: name is ${JSON.stringify(row.name)}`)
  const config = row.config || {}
  if (typeof config.id !== 'string' || config.id.length === 0) fail(`${row.id}: config.id missing`)
  if (!Array.isArray(config.plugins) || config.plugins.length === 0) fail(`${row.id}: config.plugins is not a non-empty list`)
  presets.set(config.id, { row, config })
}

// ── lead: the one intended deviation ──────────────────────────────────────────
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
    const allowed = spawn.config && spawn.config.allowedAgentPresets
    if (JSON.stringify(allowed) !== JSON.stringify(['worker', 'reader', 'cordis'])) {
      fail(`lead: allowedAgentPresets is ${JSON.stringify(allowed)}`)
    }
    if (spawn.config.agentPreset !== undefined) fail('lead: agentPreset must stay unset so omission inherits the parent')
    notes.push(`lead: ${plugins.length} rows, spawn tool exposes agent_preset ${JSON.stringify(allowed)}`)
  }
  for (const id of ['worker', 'reader']) {
    if (!presets.has(id)) fail(`lead: allowed preset "${id}" has no declaration in this patch`)
  }
  if (plugins.length < 20) fail('lead: plugin list looks truncated')
}

// ── teammate presets keep the control tools ──────────────────────────────────
for (const id of ['worker', 'reader']) {
  const preset = presets.get(id)
  if (!preset) continue
  const ids = preset.config.plugins.map((plugin) => plugin.id)
  for (const required of ['persona', 'agent-instructions', 'tool-subagent-control', 'compaction']) {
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
for (const [id, { config }] of presets) {
  const ids = config.plugins.map((plugin) => plugin.id)
  const duplicates = ids.filter((value, index) => ids.indexOf(value) !== index)
  if (duplicates.length > 0) fail(`${id}: duplicate row ids ${JSON.stringify([...new Set(duplicates)])}`)
}

if (problems.length > 0) {
  console.error('FAIL')
  for (const problem of problems) console.error(` - ${problem}`)
  process.exit(1)
}
console.log(`OK ${path.relative(process.cwd(), patchPath)}`)
for (const note of notes) console.log(` - ${note}`)
