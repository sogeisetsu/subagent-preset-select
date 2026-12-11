/**
 * The agent-facing `preset_pool` tool, mounted by the Lead preset.
 *
 * The pool file lives in the profile directory, outside the workspace the
 * session file tools may write, so the agent cannot edit it with `write` or a
 * shell. This tool runs in the Host process (like the seeder) and owns exactly
 * one file: `<profile>/lead-presets.json`. It can add, rewrite, and remove pool
 * entries; it never touches any other path.
 *
 * Writes intentionally leave the seed sidecar alone, so the file becomes
 * user-owned: later bundle upgrades will not overwrite it.
 *
 * The definition is a plain object rather than `defineTool` output so this unit
 * keeps zero DSH imports; the executor contract it implements is
 * `name` / `description` / `parameters` / `output` / `execute`.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { POOL_FILE, normalizePool } from './format.js'
import { resolveProfileDir } from './index.js'

/** Host services this plugin needs before `apply` runs. */
export const inject = ['tools']

const STATE_FILE = '.dsh-subagent-preset-select.pool-state.json'
const ID_PATTERN = /^[a-z0-9-]+$/

/**
 * Read the file leniently: an unreadable file is an error, individual invalid
 * entries are skipped so `list` still reports what is usable.
 */
function readPool(dir) {
  const file = path.join(dir, POOL_FILE)
  if (!fs.existsSync(file)) return { presets: [], source: 'missing' }
  let parsed
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    return { error: `${POOL_FILE} is not valid JSON: ${error.message}` }
  }
  if (!Array.isArray(parsed)) return { error: `${POOL_FILE} must be a JSON array` }
  const presets = []
  const seen = new Set()
  for (const entry of parsed) {
    const id = typeof entry === 'string' ? entry : entry !== null && typeof entry === 'object' ? entry.id : undefined
    if (typeof id !== 'string' || !ID_PATTERN.test(id) || seen.has(id)) continue
    seen.add(id)
    const note = entry !== null && typeof entry === 'object' && typeof entry.note === 'string'
      ? entry.note.replace(/\s+/g, ' ').trim()
      : ''
    presets.push(note === '' ? { id } : { id, note })
  }
  return { presets, source: seedStateMatches(file, dir) ? 'seeded' : 'edited' }
}

/** True when the file still matches the hash the seeder recorded. */
function seedStateMatches(file, dir) {
  try {
    const state = JSON.parse(fs.readFileSync(path.join(dir, STATE_FILE), 'utf8'))
    if (typeof state.seededHash !== 'string') return false
    const hash = crypto.createHash('sha256').update(fs.readFileSync(file, 'utf8'), 'utf8').digest('hex')
    return hash === state.seededHash
  } catch {
    return false
  }
}

function writePool(file, presets) {
  const text = `${JSON.stringify(presets, null, 2)}\n`
  const temporary = `${file}.tmp-${process.pid}`
  fs.writeFileSync(temporary, text)
  fs.renameSync(temporary, file)
}

const PARAMETERS = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: ['list', 'set'],
      description: 'list reads the current pool; set replaces the whole pool with `presets`.',
    },
    presets: {
      type: 'array',
      description:
        'For set: the complete new pool. Each entry is an id string or { id, note }. Ids are lowercase letters, digits, and hyphens; notes become routing hints in the Lead prompt (folded to one line, 160 characters). Ids you omit are removed from the pool; at least one id is required.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Preset id, e.g. worker or my-reviewer.' },
          note: { type: 'string', description: 'Optional one-line hint for when to use this preset.' },
        },
        required: ['id'],
        additionalProperties: false,
      },
    },
  },
  required: ['action'],
  additionalProperties: false,
}

const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    presets: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, note: { type: 'string' } },
        required: ['id'],
        additionalProperties: false,
      },
    },
    source: { type: 'string', enum: ['seeded', 'edited', 'missing'] },
    reloadRequired: { type: 'boolean' },
    message: { type: 'string' },
  },
  required: ['presets', 'source', 'reloadRequired', 'message'],
  additionalProperties: false,
}

const DESCRIPTION = [
  'Read or replace the pool of presets the Lead agent may assign to subagents.',
  'The pool lives in lead-presets.json in the DSH profile directory and is what the `agent_preset` parameter of the subagent tool offers.',
  'Use `list` to see the current ids and their routing notes; use `set` with the complete new list to add, retitle, or remove presets (ids you omit are removed).',
  'Writes take effect only after the bundle is reloaded (toggle it in Plugins or restart DSH) and a new conversation is started; tell the user that, and do not claim the change is live.',
].join(' ')

function poolSummary(label, presets, source) {
  const lines = presets.map((preset) => (preset.note === undefined ? `- ${preset.id}` : `- ${preset.id}: ${preset.note}`))
  return `${label} (${source}, ${presets.length}):\n${lines.join('\n')}`
}

/**
 * @param {{ tools: { register(definition: object): () => void } }} ctx host context
 * @param {{ profileDir?: unknown }} config the row's config
 */
export function apply(ctx, config = {}) {
  const dir = resolveProfileDir(config.profileDir)
  if (dir === undefined) return
  const definition = {
    name: 'preset_pool',
    description: DESCRIPTION,
    parameters: PARAMETERS,
    output: {
      schema: OUTPUT_SCHEMA,
      render(_args, value) {
        return [{ type: 'text', text: value.message }]
      },
    },
    async execute(args) {
      const action = args !== null && typeof args === 'object' ? args.action : undefined
      if (action === 'list') {
        const current = readPool(dir)
        if (current.error !== undefined) throw new Error(current.error)
        return {
          presets: current.presets,
          source: current.source,
          reloadRequired: false,
          message: poolSummary('Current pool', current.presets, current.source),
        }
      }
      if (action === 'set') {
        const normalized = normalizePool(args.presets)
        if ('error' in normalized) throw new Error(normalized.error)
        try {
          writePool(path.join(dir, POOL_FILE), normalized.presets)
        } catch (error) {
          throw new Error(`could not write ${POOL_FILE}: ${error.message}`)
        }
        return {
          presets: normalized.presets,
          source: 'edited',
          reloadRequired: true,
          message: `${poolSummary('Pool updated', normalized.presets, 'edited')}\n\nReload the bundle (toggle it in Plugins, or restart DSH) and start a new conversation for the change to take effect.`,
        }
      }
      throw new Error('action must be "list" or "set"')
    },
  }
  ctx.effect(() => ctx.tools.register(definition), 'subagent-preset-select: preset_pool tool')
}
