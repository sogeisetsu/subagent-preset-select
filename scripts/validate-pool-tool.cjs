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
 *     list/set `action` enum, and an output schema + renderer;
 *   - `list`: missing file, seeded file, and user-edited file are reported with
 *     the right `source`;
 *   - `set`: adds, rewrites notes, and removes ids (omitted ids are deleted),
 *     normalizes order/duplicates/notes, and leaves the seed sidecar untouched so
 *     the file becomes user-owned;
 *   - failures: an invalid id, an empty list, a non-array payload, or an unknown
 *     action throw and leave the file exactly as it was;
 *   - `render` returns the message as text.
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

async function main() {
  const index = await import(pathToFileURL(path.join(root, 'pool', 'index.js')).href)
  const unit = await import(pathToFileURL(path.join(root, 'pool', 'tool.js')).href)
  const { ensurePoolFile, SEED, POOL_FILE } = index
  if (!Array.isArray(unit.inject) || !unit.inject.includes('tools')) fail('tool.js does not inject the tools service')
  if (typeof unit.apply !== 'function') fail('tool.js does not export apply')

  const dirs = []
  const makeDir = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh pool tool '))
    dirs.push(dir)
    return dir
  }
  const poolPath = (dir) => path.join(dir, POOL_FILE)
  const statePath = (dir) => path.join(dir, '.dsh-subagent-preset-select.pool-state.json')
  const readPool = (dir) => JSON.parse(fs.readFileSync(poolPath(dir), 'utf8'))

  /** Mount the tool exactly like the Host would and return its definition. */
  const mount = (dir) => {
    let definition
    const ctx = {
      effect(effect) {
        effect()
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
    if (!tool.output || typeof tool.output.schema !== 'object' || typeof tool.output.render !== 'function') {
      fail('tool has no output schema/renderer')
    }
    if (typeof tool.execute !== 'function') fail('tool has no execute()')
  }

  // 2. list on a missing file.
  {
    const dir = makeDir()
    const tool = mount(dir)
    const result = await tool.execute({ action: 'list' })
    checks.push(`list missing → ${result.source}`)
    if (result.source !== 'missing') fail(`missing file: source is ${result.source}`)
    if (result.presets.length !== 0) fail('missing file: presets should be empty')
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
  }

  // 4. set adds an id, normalizes order/notes, and leaves the sidecar alone.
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
    if (!result.message.includes('Reload the bundle')) fail('set: message does not tell the agent to reload')
    if (!result.message.includes('\n\nReload the bundle')) fail('set: the reload hint is not separated from the summary by a blank line')
    const rendered = tool.output.render({ action: 'set' }, result)
    if (!Array.isArray(rendered) || rendered[0].type !== 'text' || rendered[0].text !== result.message) fail('render does not return the message text')
  }

  // 5. set removes ids the caller omits (deletion is allowed).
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

  // 6. rejected payloads leave the file untouched.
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
    ]
    let rejected = 0
    for (const args of bad) {
      try {
        await tool.execute(args)
      } catch {
        rejected += 1
      }
    }
    checks.push(`rejections → ${rejected}/${bad.length}`)
    if (rejected !== bad.length) fail(`only ${rejected} of ${bad.length} invalid payloads were rejected`)
    if (fs.readFileSync(poolPath(dir), 'utf8') !== before) fail('an invalid payload modified the pool file')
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
