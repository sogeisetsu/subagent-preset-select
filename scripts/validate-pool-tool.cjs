#!/usr/bin/env node
/**
 * Offline check for the agent-facing `preset_pool` tool (`pool/tool.js`).
 *
 * The tool is mounted by the Lead preset and is the only way an agent can change
 * `<profile>/lead-presets.json`, because the session file tools cannot write the
 * profile directory. This script runs the plugin against a fake tools service in
 * throwaway directories and pins:
 *
 *   - registration: exactly one `preset_pool` tool, the `tools` injection, a
 *     list/set `action` enum, a schema accepting string or object entries, and
 *     an output schema + renderer;
 *   - `list`: the effective pool and issues for a missing file (built-in
 *     fallback), invalid JSON, a non-array, no usable id, and a file mixing
 *     valid ids with undeclared / non-team presets;
 *   - `set`: adds, rewrites notes, truncates notes at 160, keeps the first
 *     duplicate, removes omitted ids, and leaves the seed sidecar untouched so
 *     the file becomes user-owned;
 *   - rejected `set` payloads — invalid id, empty list, non-array payload,
 *     missing presets, unknown action, undeclared preset, broken preset, and a
 *     preset without tool-subagent-control — throw and leave the file as it was;
 *   - an unavailable agentPresets service degrades to a warning issue, not a
 *     crash, and `render` returns the message as text.
 *
 *   node scripts/validate-pool-tool.cjs
 */
'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const root = path.resolve(__dirname, '..')
const problems = []
const checks = []
const fail = (message) => problems.push(message)

const CONTROL = '@deepseek-ai/dsh-tool-subagent-control'
const inventoryEntry = (id, extra = {}) => ({
  id,
  rows: [{ entryId: 'tool-subagent-control', moduleName: CONTROL, enabled: true }],
  ...extra,
})
const defaultInventory = [
  inventoryEntry('worker'),
  inventoryEntry('reader'),
  inventoryEntry('researcher'),
  inventoryEntry('reviewer'),
  inventoryEntry('verifier'),
  inventoryEntry('cordis'),
  inventoryEntry('my-reviewer'),
  { id: 'minimal', rows: [{ entryId: 'persona', moduleName: '@deepseek-ai/dsh-persona', enabled: true }] },
  { id: 'broken-preset', rows: [], broken: 'missing module' },
]

async function main() {
  const index = await import(pathToFileURL(path.join(root, 'pool', 'index.js')).href)
  const unit = await import(pathToFileURL(path.join(root, 'pool', 'tool.js')).href)
  const format = await import(pathToFileURL(path.join(root, 'pool', 'format.js')).href)
  const { ensurePoolFile, SEED, POOL_FILE, STATE_FILE, DEFAULT_POOL } = index
  if (!Array.isArray(unit.inject) || !unit.inject.includes('tools')) fail('tool.js does not inject the tools service')
  if (typeof unit.apply !== 'function') fail('tool.js does not export apply')
  if (typeof format.DEFAULT_POOL === 'undefined') fail('pool/format.js does not export DEFAULT_POOL')

  const dirs = []
  const makeDir = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh pool tool '))
    dirs.push(dir)
    return dir
  }
  const poolPath = (dir) => path.join(dir, POOL_FILE)
  const statePath = (dir) => path.join(dir, STATE_FILE)
  const readPool = (dir) => JSON.parse(fs.readFileSync(poolPath(dir), 'utf8'))
  /** The last registered `tools/pre-execute` handler, for approval assertions. */
  let preExecuteHandler

  /**
   * Mount the tool exactly like the Host would and return its definition.
   * @param {string} dir profile directory
   * @param {{ inventory?: object[] | ((id: string) => object | undefined), service?: boolean }} [options]
   */
  const mount = (dir, options = {}) => {
    let definition
    preExecuteHandler = undefined
    const service = options.service ?? true
    const inventory = options.inventory ?? defaultInventory
    const find = typeof inventory === 'function'
      ? inventory
      : (id) => inventory.find((entry) => entry && entry.id === id)
    const ctx = {
      effect(effect) {
        effect()
      },
      on(event, handler) {
        if (event === 'tools/pre-execute') preExecuteHandler = handler
        return () => {}
      },
      get(name) {
        if (name !== 'agentPresets' || service === false) return undefined
        return {
          compositionInventory: async () => {
            if (typeof options.inventory === 'function') {
              const entry = find('worker')
              return entry === undefined ? [] : [entry]
            }
            return inventory
          },
          list: async () => (Array.isArray(inventory) ? inventory.map((entry) => ({ id: entry.id, ...(entry.broken === undefined ? {} : { broken: entry.broken }) })) : []),
        }
      },
      tools: {
        register(candidate) {
          definition = candidate
          return () => {}
        },
      },
    }
    unit.apply(ctx, { profileDir: dir })
    return definition
  }

  const rejects = async (promise) => {
    try {
      await promise
      return false
    } catch {
      return true
    }
  }

  // 1. Registration and model-facing schema.
  {
    const dir = makeDir()
    const tool = mount(dir)
    checks.push('registration')
    if (tool === undefined) {
      fail('apply did not register a tool')
      return
    }
    if (tool.name !== 'preset_pool') fail(`tool name is ${JSON.stringify(tool.name)}`)
    if (typeof tool.description !== 'string' || !tool.description.includes('agent_preset')) fail('tool description does not mention agent_preset')
    const actions = tool.parameters && tool.parameters.properties && tool.parameters.properties.action
    if (!actions || !Array.isArray(actions.enum) || !actions.enum.includes('list') || !actions.enum.includes('set')) {
      fail('action enum must offer list and set')
    }
    const presets = tool.parameters && tool.parameters.properties && tool.parameters.properties.presets
    const branches = presets && presets.items && Array.isArray(presets.items.oneOf) ? presets.items.oneOf : []
    if (branches.length !== 2 || !branches.some((branch) => branch.type === 'string') || !branches.some((branch) => branch.type === 'object')) {
      fail('presets.items must accept both an id string and a { id, note } object')
    }
    if (!tool.output || typeof tool.output.schema !== 'object' || typeof tool.output.render !== 'function') {
      fail('tool has no output schema/renderer')
    }
    if (!tool.output.schema.properties || !tool.output.schema.properties.issues) fail('output schema must carry issues')
    if (typeof tool.execute !== 'function') fail('tool has no execute()')
    // A set must ask the user before dispatch; list and other tools pass through.
    if (typeof preExecuteHandler !== 'function') {
      fail('apply did not register a tools/pre-execute approval handler')
    } else {
      const next = async () => ({ kind: 'allow' })
      const ask = await preExecuteHandler(
        { name: 'preset_pool', arguments: { action: 'set', presets: ['worker', { id: 'reader', note: 'x' }] } },
        next,
      )
      if (ask === null || typeof ask !== 'object' || ask.kind !== 'ask') fail('preset_pool set was not sent through an approval ask')
      else {
        if (!String(ask.reason).includes('worker') || !String(ask.reason).includes('reader')) fail('approval reason does not name the requested ids')
        if (!ask.displayReason || typeof ask.displayReason.en !== 'string' || typeof ask.displayReason.zh !== 'string') {
          fail('approval ask is missing en/zh displayReason text')
        }
      }
      const listed = await preExecuteHandler({ name: 'preset_pool', arguments: { action: 'list' } }, next)
      if (listed === null || typeof listed !== 'object' || listed.kind !== 'allow') fail('preset_pool list should pass through without an approval ask')
      const other = await preExecuteHandler({ name: 'write', arguments: { action: 'set' } }, next)
      if (other === null || typeof other !== 'object' || other.kind !== 'allow') fail('other tools should pass through the preset_pool approval handler')
    }
    checks.push('pre-execute approval ask for set, pass-through for list/other tools')
  }

  // 2. list on a missing file: the effective fallback, not an empty list.
  {
    const dir = makeDir()
    const tool = mount(dir)
    const result = await tool.execute({ action: 'list' })
    checks.push(`list missing → ${result.source}/${result.presets.map((p) => p.id).join(',')}`)
    if (result.source !== 'missing') fail(`missing file: source is ${result.source}`)
    if (JSON.stringify(result.presets.map((p) => p.id)) !== JSON.stringify(DEFAULT_POOL)) {
      fail(`missing file: presets should be the built-in fallback, got ${JSON.stringify(result.presets)}`)
    }
    if (!result.issues.some((issue) => issue.includes('fallback'))) fail('missing file: issues should explain the fallback')
    if (result.reloadRequired !== false) fail('missing file: reloadRequired should be false')
  }

  // 3. list on the seeded file.
  {
    const dir = makeDir()
    ensurePoolFile({ dir, version: '1.0.0' })
    const tool = mount(dir)
    const result = await tool.execute({ action: 'list' })
    checks.push(`list seeded → ${result.source}/${result.presets.length}`)
    if (result.source !== 'seeded') fail(`seeded file: source is ${result.source}`)
    if (result.presets.length !== SEED.length) fail('seeded file: wrong preset count')
    if (!result.message.includes('worker')) fail('seeded file: message does not list ids')
    if (result.issues.length !== 0) fail(`seeded file: unexpected issues ${JSON.stringify(result.issues)}`)
  }

  // 4. list on invalid JSON / non-array / all-invalid content falls back with issues.
  {
    {
      const dir = makeDir()
      fs.writeFileSync(poolPath(dir), '{ "worker": ')
      const result = await mount(dir).execute({ action: 'list' })
      checks.push(`list invalid JSON → ${result.source}/${result.presets.length}`)
      if (result.source !== 'invalid') fail(`invalid JSON: source is ${result.source}`)
      if (JSON.stringify(result.presets.map((p) => p.id)) !== JSON.stringify(DEFAULT_POOL)) fail('invalid JSON: presets should fall back')
      if (!result.issues.some((issue) => issue.includes('not valid JSON'))) fail('invalid JSON: issues should name the parse failure')
    }
    {
      const dir = makeDir()
      fs.writeFileSync(poolPath(dir), JSON.stringify({ worker: true }))
      const result = await mount(dir).execute({ action: 'list' })
      if (result.source !== 'invalid') fail('non-array file: source should be invalid')
    }
    {
      const dir = makeDir()
      fs.writeFileSync(poolPath(dir), JSON.stringify(['Bad Id', 42]))
      const result = await mount(dir).execute({ action: 'list' })
      checks.push(`list no usable id → ${result.source}/${result.presets.length}`)
      if (result.source !== 'invalid') fail('no usable id: source should be invalid')
      if (JSON.stringify(result.presets.map((p) => p.id)) !== JSON.stringify(DEFAULT_POOL)) fail('no usable id: presets should fall back')
    }
  }

  // 5. list reports undeclared / non-team presets and truncates hand-edited notes.
  {
    const dir = makeDir()
    fs.writeFileSync(poolPath(dir), JSON.stringify([
      'worker',
      'minimal',
      'unknown-id',
      { id: 'reader', note: 'n'.repeat(400) },
      'worker',
      'Bad Id',
    ]))
    const result = await mount(dir).execute({ action: 'list' })
    checks.push(`list diagnostics → ${result.source}/${result.issues.length} issue(s)`)
    const ids = result.presets.map((p) => p.id)
    if (JSON.stringify(ids) !== JSON.stringify(['worker', 'minimal', 'unknown-id', 'reader'])) {
      fail(`diagnostics list: unexpected ids ${JSON.stringify(ids)}`)
    }
    if (result.source !== 'edited') fail(`diagnostics list: source is ${result.source}`)
    if (result.presets.find((p) => p.id === 'reader').note.length !== 160) fail('diagnostics list: hand-edited note not cut to 160')
    if (!result.issues.some((issue) => issue.includes('unknown preset id "unknown-id"'))) fail('diagnostics list: missing undeclared-id issue')
    if (!result.issues.some((issue) => issue.includes('preset "minimal" does not mount'))) fail('diagnostics list: missing no-control issue')
    if (!result.issues.some((issue) => issue.includes('duplicate'))) fail('diagnostics list: missing duplicate-entry issue')
    if (!result.issues.some((issue) => issue.includes('invalid pool entry'))) fail('diagnostics list: missing invalid-entry issue')
  }

  // 6. set adds an id, normalizes order/notes, and leaves the sidecar alone.
  {
    const dir = makeDir()
    ensurePoolFile({ dir, version: '1.0.0' })
    const sidecarBefore = fs.readFileSync(statePath(dir), 'utf8')
    const tool = mount(dir)
    const result = await tool.execute({
      action: 'set',
      presets: [
        { id: 'reader', note: '  只读   调研\n 不能改文件  ' },
        'worker',
        { id: 'worker', note: 'duplicate wins first' },
        { id: 'my-reviewer', note: 'x'.repeat(400) },
      ],
    })
    checks.push(`set add → ${result.source}/${result.presets.length}`)
    const written = readPool(dir)
    if (JSON.stringify(written.map((item) => item.id)) !== JSON.stringify(['reader', 'worker', 'my-reviewer'])) {
      fail(`set add: unexpected ids ${JSON.stringify(written.map((item) => item.id))}`)
    }
    if (written[0].note !== '只读 调研 不能改文件') fail(`set add: note not folded: ${JSON.stringify(written[0].note)}`)
    if (written[2].note.length !== 160) fail('set add: note not truncated to 160 characters')
    if (fs.readFileSync(statePath(dir), 'utf8') !== sidecarBefore) fail('set add: the seed sidecar was changed')
    if (result.reloadRequired !== true) fail('set: reloadRequired should be true')
    if (!result.issues || result.issues.length !== 0) fail(`set: unexpected issues ${JSON.stringify(result.issues)}`)
    if (!result.message.includes('Reload the bundle')) fail('set: message does not tell the agent to reload')
    if (!result.message.includes('\n\nReload the bundle')) fail('set: the reload hint is not separated from the summary by a blank line')
    const rendered = tool.output.render({ action: 'set' }, result)
    if (!Array.isArray(rendered) || rendered[0].type !== 'text' || rendered[0].text !== result.message) fail('render does not return the message text')
  }

  // 7. set removes ids the caller omits (deletion is allowed).
  {
    const dir = makeDir()
    ensurePoolFile({ dir, version: '1.0.0' })
    const tool = mount(dir)
    await tool.execute({ action: 'set', presets: ['worker'] })
    checks.push('set remove')
    const written = readPool(dir)
    if (JSON.stringify(written) !== JSON.stringify([{ id: 'worker' }])) fail(`set remove: file is ${JSON.stringify(written)}`)
    const listed = await tool.execute({ action: 'list' })
    if (listed.source !== 'edited') fail(`set remove: list source is ${listed.source}`)
  }

  // 8. rejected payloads leave the file untouched.
  {
    const dir = makeDir()
    ensurePoolFile({ dir, version: '1.0.0' })
    const before = fs.readFileSync(poolPath(dir), 'utf8')
    const tool = mount(dir)
    const bad = [
      { action: 'set', presets: [{ id: 'Bad Id' }] },
      { action: 'set', presets: [] },
      { action: 'set', presets: 'worker' },
      { action: 'set' },
      { action: 'delete' },
      { action: 'set', presets: ['ghost'] },
      { action: 'set', presets: ['minimal'] },
      { action: 'set', presets: ['broken-preset'] },
    ]
    let rejected = 0
    for (const args of bad) {
      if (await rejects(tool.execute(args))) rejected += 1
    }
    checks.push(`rejections → ${rejected}/${bad.length}`)
    if (rejected !== bad.length) fail(`only ${rejected} of ${bad.length} invalid payloads were rejected`)
    if (fs.readFileSync(poolPath(dir), 'utf8') !== before) fail('an invalid payload modified the pool file')
  }

  // 9. a missing agentPresets service degrades to warnings.
  {
    const dir = makeDir()
    ensurePoolFile({ dir, version: '1.0.0' })
    const tool = mount(dir, { service: false })
    const listed = await tool.execute({ action: 'list' })
    if (!listed.issues.some((issue) => issue.includes('could not verify'))) fail('no service: list should warn that presets were not verified')
    const setResult = await tool.execute({ action: 'set', presets: ['worker'] })
    if (!setResult.issues.some((issue) => issue.includes('could not verify'))) fail('no service: set should warn that presets were not verified')
    if (JSON.stringify(readPool(dir)) !== JSON.stringify([{ id: 'worker' }])) fail('no service: set did not write the pool')
  }

  for (const dir of dirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {
      // A leftover temp directory is harmless on Windows.
    }
  }
}

main()
  .then(() => {
    if (problems.length > 0) {
      console.error('FAIL')
      for (const problem of problems) console.error(` - ${problem}`)
      process.exit(1)
    }
    console.log('OK pool/tool.js (preset_pool tool)')
    for (const check of checks) console.log(` - ${check}`)
  })
  .catch((error) => {
    console.error('FAIL')
    console.error(` - pool/tool.js threw: ${error.message}`)
    process.exit(1)
  })
