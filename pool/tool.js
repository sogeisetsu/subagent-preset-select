/**
 * The agent-facing `preset_pool` and `preset_visibility` tools, mounted by the
 * Lead preset.
 *
 * Both profile files live outside the workspace the session file tools may
 * write, so the agent cannot edit them with `write` or a shell. This module
 * runs in the Host process (like the seeder) and owns exactly two files:
 * `<profile>/lead-presets.json` (preset_pool: add, rewrite, and remove pool
 * entries) and `<profile>/subagent-only-presets.json` (preset_visibility: the
 * ids hidden from the human pickers, read by roster-filter). It never touches
 * any other path.
 *
 * `list` reports the effective pool: when the file is missing, unreadable, or
 * has no usable entry, it shows the built-in fallback the Lead rows actually
 * use. `set` validates every id against the declared presets and requires each
 * preset to mount `tool-subagent-control`, because a child using a preset
 * without it could neither be reached nor reply in a team.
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
import {
  DEFAULT_POOL,
  NOTE_LINE_LIMIT,
  POOL_FILE,
  STATE_FILE,
  fallbackPool,
  normalizeEntries,
  normalizePool,
  serializePool,
  writeTextAtomic,
} from './format.js'
import { resolveProfileDir } from './index.js'
import { loadCapabilityMap } from '../capabilities/index.js'

/** Host services this plugin needs before `apply` runs. */
export const inject = ['tools']

/** Package that gives a child send_message / list_agents / wait_agent in a team. */
const CONTROL_PACKAGE = '@deepseek-ai/dsh-tool-subagent-control'

/** User-editable visibility list read by roster-filter; profile state only. */
export const VISIBILITY_FILE = 'subagent-only-presets.json'
/** Fallback ids when the visibility file is missing/invalid (matches roster-filter's row default). */
export const DEFAULT_SUBAGENT_ONLY = ['worker', 'reader', 'researcher', 'reviewer', 'verifier']

const VISIBILITY_ID_PATTERN = /^[a-z0-9-]+$/

/**
 * Normalize a visibility list (ids only, unlike pool entries).
 * @param {unknown} input a JSON value or agent-supplied array
 * @param {{ strict?: boolean }} [options] strict rejects the first invalid entry
 * @returns {{ ids: string[], issues: string[] } | { error: string }}
 */
function normalizeVisibilityList(input, { strict = false } = {}) {
  if (!Array.isArray(input)) {
    return strict
      ? { error: 'subagent_only must be a JSON array of preset ids' }
      : { ids: [], issues: ['the subagent-only list must be a JSON array'] }
  }
  const ids = []
  const issues = []
  const seen = new Set()
  for (const entry of input) {
    if (typeof entry !== 'string' || !VISIBILITY_ID_PATTERN.test(entry)) {
      if (strict) return { error: `invalid preset id: ${JSON.stringify(entry)} (lowercase letters, digits, and hyphens only)` }
      issues.push(`ignored invalid subagent-only entry: ${JSON.stringify(entry)}`)
      continue
    }
    if (seen.has(entry)) {
      issues.push(`ignored duplicate subagent-only entry: ${JSON.stringify(entry)}`)
      continue
    }
    seen.add(entry)
    ids.push(entry)
  }
  return { ids, issues }
}

/**
 * Read the visibility list like roster-filter does: a valid array is used
 * as-is (invalid entries dropped, possibly empty); missing/malformed content
 * falls back to the built-in five ids with an issue (the file is not modified).
 */
function readVisibility(dir) {
  const file = path.join(dir, VISIBILITY_FILE)
  const fallbackMessage = `using the built-in fallback list (${DEFAULT_SUBAGENT_ONLY.join(', ')})`
  if (!fs.existsSync(file)) {
    return {
      ids: [...DEFAULT_SUBAGENT_ONLY],
      source: 'missing',
      issues: [`${VISIBILITY_FILE} was not found; ${fallbackMessage}`],
    }
  }
  let parsed
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    return {
      ids: [...DEFAULT_SUBAGENT_ONLY],
      source: 'invalid',
      issues: [`${VISIBILITY_FILE} is not valid JSON (${error.message}); ${fallbackMessage}`],
    }
  }
  if (!Array.isArray(parsed)) {
    return {
      ids: [...DEFAULT_SUBAGENT_ONLY],
      source: 'invalid',
      issues: [`${VISIBILITY_FILE} must be a JSON array; ${fallbackMessage}`],
    }
  }
  const normalized = normalizeVisibilityList(parsed)
  return { ids: normalized.ids, source: 'current', issues: normalized.issues }
}

/**
 * Warn (never block) when a listed id is not currently declared. A visibility
 * id may name a custom preset whose bundle is not installed/enabled yet, and it
 * still has to be removable later.
 */
function inspectVisibility(inventory, ids) {
  if (!inventory.available) {
    return [`could not verify the subagent-only list against declared presets (${inventory.detail})`]
  }
  const known = new Set(inventory.entries.map((entry) => entry.id))
  const issues = []
  for (const id of ids) {
    if (!known.has(id)) {
      issues.push(`unknown preset id "${id}" in the subagent-only list: it is not declared in this DSH profile (it is ignored until such a preset is declared)`)
    }
  }
  return issues
}

/**
 * Read the file leniently and resolve the effective pool exactly as the Lead
 * patch expressions do: invalid entries are skipped first-occurrence-wins, and
 * no usable id falls back to the built-in ids with an issue explaining why.
 */
function readPool(dir) {
  const file = path.join(dir, POOL_FILE)
  if (!fs.existsSync(file)) {
    return {
      presets: fallbackPool(),
      source: 'missing',
      issues: [`${POOL_FILE} was not found; using the built-in fallback pool (${DEFAULT_POOL.join(', ')})`],
    }
  }
  let parsed
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    return {
      presets: fallbackPool(),
      source: 'invalid',
      issues: [`${POOL_FILE} is not valid JSON (${error.message}); using the built-in fallback pool (${DEFAULT_POOL.join(', ')})`],
    }
  }
  if (!Array.isArray(parsed)) {
    return {
      presets: fallbackPool(),
      source: 'invalid',
      issues: [`${POOL_FILE} must be a JSON array; using the built-in fallback pool (${DEFAULT_POOL.join(', ')})`],
    }
  }
  const normalized = normalizeEntries(parsed)
  if (normalized.presets.length === 0) {
    return {
      presets: fallbackPool(),
      source: 'invalid',
      issues: [
        `${POOL_FILE} contains no usable preset id; using the built-in fallback pool (${DEFAULT_POOL.join(', ')})`,
        ...normalized.issues,
      ],
    }
  }
  const issues = [...normalized.issues]
  const noted = normalized.presets.filter((preset) => preset.note !== undefined).length
  if (noted > NOTE_LINE_LIMIT) {
    issues.push(`only the first ${NOTE_LINE_LIMIT} notes are injected into the Lead prompt; all ${normalized.presets.length} ids remain assignable`)
  }
  return { presets: normalized.presets, source: seedStateMatches(file, dir) ? 'seeded' : 'edited', issues }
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

/**
 * Read the preset inventory without requiring a specific service version.
 * `compositionInventory()` supplies mountability and composition rows; `list()`
 * is the fallback for a DSH that lacks it (existence only, no row data).
 */
async function readPresetInventory(ctx) {
  const agentPresets = typeof ctx?.get === 'function' ? ctx.get('agentPresets') : undefined
  if (agentPresets === undefined) {
    return { available: false, entries: undefined, composition: false, detail: 'the agentPresets service is unavailable' }
  }
  try {
    if (typeof agentPresets.compositionInventory === 'function') {
      const entries = await agentPresets.compositionInventory()
      if (Array.isArray(entries)) return { available: true, entries, composition: true }
    }
  } catch {
    // Fall through to the roster listing when the composition inventory fails.
  }
  try {
    if (typeof agentPresets.list === 'function') {
      const rows = await agentPresets.list()
      if (Array.isArray(rows)) {
        return {
          available: true,
          composition: false,
          entries: rows.map((row) => ({
            id: row.id,
            ...(row.broken === undefined ? {} : { broken: row.broken }),
          })),
        }
      }
    }
  } catch {
    // The caller reports the service as unverified below.
  }
  return { available: false, entries: undefined, composition: false, detail: 'could not read the declared presets' }
}

/**
 * Derive preset capabilities from the inventory already read, when possible.
 * A missing service or inventory degrades to no capability data, not an error.
 * @returns {Promise<Map<string, object>|undefined>}
 */
async function readCapabilities(ctx, inventory) {
  const agentPresets = typeof ctx?.get === 'function' ? ctx.get('agentPresets') : undefined
  if (agentPresets === undefined || inventory.composition !== true) return undefined
  try {
    return await loadCapabilityMap(agentPresets, inventory.entries)
  } catch {
    return undefined
  }
}

/**
 * Check pool ids against the preset inventory.
 * @returns {{ hard: string[], issues: string[] }} `hard` blocks a write; `issues` are diagnostics for `list` and warnings for a write.
 */
function inspectPresets(inventory, presets) {
  const hard = []
  const issues = []
  if (!inventory.available) {
    issues.push(`could not verify the pool against declared presets (${inventory.detail})`)
    return { hard, issues }
  }
  const byId = new Map(inventory.entries.map((entry) => [entry.id, entry]))
  for (const preset of presets) {
    const entry = byId.get(preset.id)
    if (entry === undefined) {
      hard.push(`unknown preset id "${preset.id}": it is not declared in this DSH profile`)
      continue
    }
    if (entry.broken !== undefined) {
      hard.push(`preset "${preset.id}" cannot be mounted: ${entry.broken}`)
      continue
    }
    if (Array.isArray(entry.rows)) {
      const control = entry.rows.some((row) => row
        && typeof row.moduleName === 'string'
        && (row.moduleName === CONTROL_PACKAGE || row.moduleName.startsWith(`${CONTROL_PACKAGE}/`))
        && row.enabled === true
        && (row.fiberState === undefined || row.fiberState === 2))
      if (!control) {
        hard.push(`preset "${preset.id}" does not mount ${CONTROL_PACKAGE}; a child using it could not send_message, list_agents, or wait_agent`)
      }
    } else {
      issues.push(`could not verify that preset "${preset.id}" mounts tool-subagent-control (composition inventory is unavailable)`)
    }
  }
  return { hard, issues }
}

const PARAMETERS = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: ['list', 'set'],
      description: 'list reads the current effective pool; set replaces the whole pool with `presets`.',
    },
    presets: {
      type: 'array',
      description:
        'For set: the complete new pool. Each entry is an id string or { id, note }. Ids are lowercase letters, digits, and hyphens; notes become routing hints in the Lead prompt (folded to one line, 160 characters, at most 12 injected). Omitted ids are removed; at least one id is required, and every id must name a declared, mountable preset that mounts tool-subagent-control.',
      items: {
        oneOf: [
          { type: 'string', description: 'Preset id, e.g. worker or my-reviewer.' },
          {
            type: 'object',
            properties: {
              id: { type: 'string', description: 'Preset id, e.g. worker or my-reviewer.' },
              note: { type: 'string', description: 'Optional one-line hint for when to use this preset.' },
            },
            required: ['id'],
            additionalProperties: false,
          },
        ],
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
        properties: {
          id: { type: 'string' },
          note: { type: 'string' },
          capabilities: {
            type: 'object',
            properties: {
              read: { type: 'boolean' },
              write: { type: 'boolean' },
              shell: { type: 'boolean' },
              web: { type: 'boolean' },
              team: { type: 'boolean' },
              delegate: { type: 'boolean' },
            },
            required: ['read', 'write', 'shell', 'web', 'team', 'delegate'],
            additionalProperties: false,
          },
        },
        required: ['id'],
        additionalProperties: false,
      },
    },
    source: { type: 'string', enum: ['seeded', 'edited', 'missing', 'invalid'] },
    reloadRequired: { type: 'boolean' },
    message: { type: 'string' },
    issues: { type: 'array', items: { type: 'string' } },
  },
  required: ['presets', 'source', 'reloadRequired', 'message', 'issues'],
  additionalProperties: false,
}

const DESCRIPTION = [
  'Read or replace the pool of presets the Lead agent may assign to subagents.',
  'The pool lives in lead-presets.json in the DSH profile directory and is what the `agent_preset` parameter of the subagent tool offers.',
  '`list` reports the effective pool: when the file is missing or unreadable it shows the built-in fallback (worker, reader, researcher, reviewer, verifier, cordis) and lists issues; issues also flag ids that are undeclared, broken, or lack tool-subagent-control.',
  'Use `set` with the complete new list to add, retitle, or remove presets (ids you omit are removed). Each id must be a declared, mountable preset that mounts tool-subagent-control; notes are folded to one line and cut at 160 characters, and only the first 12 notes are added to the Lead prompt.',
  'When the Host composition inventory is available, each preset also reports derived capabilities (read, write, shell, web, team, delegate) from its active rows.',
  'Writes take effect only after the bundle is reloaded (toggle it in Plugins or restart DSH) and a new conversation is started; tell the user that, and do not claim the change is live.',
].join(' ')

const VISIBILITY_PARAMETERS = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: ['list', 'set'],
      description: 'list reads the current effective subagent-only list; set replaces it with `subagent_only`.',
    },
    subagent_only: {
      type: 'array',
      description:
        'For set: the complete new list of preset ids that may only be used as subagents. Listed ids are hidden from the new-session preset picker and the Settings → Agent preset roster but remain assignable by Lead through agent_preset; unlisted presets (including custom presets) can start main-agent sessions. Pass [] to show every preset. Ids are lowercase letters, digits, and hyphens; duplicates are dropped; unknown ids are allowed with a warning so stale or not-yet-declared ids can be removed or pre-listed.',
      items: { type: 'string', description: 'Preset id, e.g. worker or my-reviewer.' },
    },
  },
  required: ['action'],
  additionalProperties: false,
}

const VISIBILITY_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    subagentOnly: { type: 'array', items: { type: 'string' } },
    source: { type: 'string', enum: ['current', 'missing', 'invalid'] },
    reloadRequired: { type: 'boolean' },
    message: { type: 'string' },
    issues: { type: 'array', items: { type: 'string' } },
  },
  required: ['subagentOnly', 'source', 'reloadRequired', 'message', 'issues'],
  additionalProperties: false,
}

const VISIBILITY_DESCRIPTION = [
  'Read or replace the subagent-only preset list that controls which presets can start a main-agent session.',
  'The list lives in subagent-only-presets.json in the DSH profile directory. Listed preset ids are hidden from the new-session preset picker and the Settings → Agent preset roster, but Lead can still assign them through the agent_preset parameter of the subagent tool; unlisted presets (including custom presets) can start a main-agent session.',
  '`list` reports the effective list: when the file is missing or unreadable it shows the built-in fallback (worker, reader, researcher, reviewer, verifier) and lists issues; issues also flag entries that are not declared presets or that were ignored.',
  'Use `set` with the complete new id list; pass [] to show every preset. Ids must be lowercase letters, digits, and hyphens; duplicates are dropped. A preset that is currently the default stays visible even when listed.',
  'Writes take effect only after the bundle is reloaded (toggle it in Plugins or restart DSH) and a new conversation is started; tell the user that, and do not claim the change is live.',
  'This is a selection-surface filter, not a host-level permission.',
].join(' ')

const CAPABILITY_ORDER = ['read', 'write', 'shell', 'web', 'team', 'delegate']

function capabilityLine(capabilities) {
  if (capabilities === undefined || capabilities === null) return ''
  const names = CAPABILITY_ORDER.filter((key) => capabilities[key] === true)
  return `  capabilities: ${names.length === 0 ? 'none' : names.join(', ')}`
}

function decoratedPresets(presets, capabilities) {
  return presets.map((preset) => {
    const caps = capabilities?.get(preset.id)
    return caps === undefined ? preset : { ...preset, capabilities: caps }
  })
}

function poolSummary(label, presets, source, capabilities) {
  const lines = presets.map((preset) => {
    const head = preset.note === undefined ? `- ${preset.id}` : `- ${preset.id}: ${preset.note}`
    const caps = capabilities?.get(preset.id)
    return caps === undefined ? head : `${head}\n${capabilityLine(caps)}`
  })
  return `${label} (${source}, ${presets.length}):\n${lines.join('\n')}`
}

function messageWithIssues(label, presets, source, issues, capabilities) {
  const parts = [poolSummary(label, presets, source, capabilities)]
  if (issues.length > 0) parts.push(`Issues:\n${issues.map((issue) => `- ${issue}`).join('\n')}`)
  return parts.join('\n\n')
}

function visibilitySummary(label, ids, source) {
  const lines = ids.length === 0
    ? ['- (none — every preset can start a main-agent session)']
    : ids.map((id) => `- ${id}`)
  return `${label} (${source}, ${ids.length}):\n${lines.join('\n')}`
}

function visibilityMessage(label, ids, source, issues) {
  const parts = [visibilitySummary(label, ids, source)]
  if (issues.length > 0) parts.push(`Issues:\n${issues.map((issue) => `- ${issue}`).join('\n')}`)
  return parts.join('\n\n')
}

/**
 * @param {{ tools: { register(definition: object): () => void }, get?: (name: string) => unknown }} ctx host context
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
        const pool = readPool(dir)
        const inventory = await readPresetInventory(ctx)
        const checked = inspectPresets(inventory, pool.presets)
        const capabilities = await readCapabilities(ctx, inventory)
        const issues = [...pool.issues, ...checked.issues, ...checked.hard]
        const label = pool.source === 'missing' || pool.source === 'invalid'
          ? 'Effective pool (built-in fallback)'
          : 'Current pool'
        return {
          presets: decoratedPresets(pool.presets, capabilities),
          source: pool.source,
          reloadRequired: false,
          issues,
          message: messageWithIssues(label, pool.presets, pool.source, issues, capabilities),
        }
      }
      if (action === 'set') {
        const normalized = normalizePool(args.presets)
        if ('error' in normalized) throw new Error(normalized.error)
        const inventory = await readPresetInventory(ctx)
        const checked = inspectPresets(inventory, normalized.presets)
        if (checked.hard.length > 0) {
          throw new Error(`cannot write ${POOL_FILE}: ${checked.hard.join('; ')}`)
        }
        try {
          writeTextAtomic(path.join(dir, POOL_FILE), serializePool(normalized.presets))
        } catch (error) {
          throw new Error(`could not write ${POOL_FILE}: ${error.message}`)
        }
        const capabilities = await readCapabilities(ctx, inventory)
        const message = `${messageWithIssues('Pool updated', normalized.presets, 'edited', checked.issues, capabilities)}\n\nReload the bundle (toggle it in Plugins, or restart DSH) and start a new conversation for the change to take effect.`
        return {
          presets: decoratedPresets(normalized.presets, capabilities),
          source: 'edited',
          reloadRequired: true,
          issues: checked.issues,
          message,
        }
      }
      throw new Error('action must be "list" or "set"')
    },
  }
  const visibilityDefinition = {
    name: 'preset_visibility',
    description: VISIBILITY_DESCRIPTION,
    parameters: VISIBILITY_PARAMETERS,
    output: {
      schema: VISIBILITY_OUTPUT_SCHEMA,
      render(_args, value) {
        return [{ type: 'text', text: value.message }]
      },
    },
    async execute(args) {
      const action = args !== null && typeof args === 'object' ? args.action : undefined
      if (action === 'list') {
        const visibility = readVisibility(dir)
        const inventory = await readPresetInventory(ctx)
        const issues = [...visibility.issues, ...inspectVisibility(inventory, visibility.ids)]
        const label = visibility.source === 'missing' || visibility.source === 'invalid'
          ? 'Effective subagent-only list (built-in fallback)'
          : 'Current subagent-only list'
        return {
          subagentOnly: visibility.ids,
          source: visibility.source,
          reloadRequired: false,
          issues,
          message: visibilityMessage(label, visibility.ids, visibility.source, issues),
        }
      }
      if (action === 'set') {
        const normalized = normalizeVisibilityList(args.subagent_only, { strict: true })
        if ('error' in normalized) throw new Error(normalized.error)
        try {
          writeTextAtomic(path.join(dir, VISIBILITY_FILE), `${JSON.stringify(normalized.ids, null, 2)}\n`)
        } catch (error) {
          throw new Error(`could not write ${VISIBILITY_FILE}: ${error.message}`)
        }
        const inventory = await readPresetInventory(ctx)
        const issues = [...normalized.issues, ...inspectVisibility(inventory, normalized.ids)]
        const message = `${visibilityMessage('Subagent-only list updated', normalized.ids, 'current', issues)}\n\nReload the bundle (toggle it in Plugins, or restart DSH) and start a new conversation for the change to take effect.`
        return {
          subagentOnly: normalized.ids,
          source: 'current',
          reloadRequired: true,
          issues,
          message,
        }
      }
      throw new Error('action must be "list" or "set"')
    },
  }
  ctx.effect(() => {
    const disposePool = ctx.tools.register(definition)
    const disposeVisibility = ctx.tools.register(visibilityDefinition)
    return () => {
      if (typeof disposeVisibility === 'function') disposeVisibility()
      if (typeof disposePool === 'function') disposePool()
    }
  }, 'subagent-preset-select: preset_pool and preset_visibility tools')
  // A set on either tool changes future Lead prompts/visibility, so ask the user
  // before the Host dispatches it. The Host pipeline turns an ask into a real
  // approval request and denies when no approval channel exists.
  ctx.on('tools/pre-execute', async (exec, next) => {
    const args = exec?.arguments
    if (exec?.name === 'preset_visibility') {
      if (args === null || typeof args !== 'object' || args.action !== 'set') return next()
      const requested = Array.isArray(args.subagent_only)
        ? args.subagent_only.filter((id) => typeof id === 'string')
        : []
      const summary = requested.length === 0
        ? '(none — every preset will be visible)'
        : requested.slice(0, 8).join(', ') + (requested.length > 8 ? ', …' : '')
      return {
        kind: 'ask',
        reason: `Replace the subagent-only preset list ${VISIBILITY_FILE} with: ${summary}. Listed presets will be hidden from the human new-session and Settings pickers for future sessions.`,
        displayReason: {
          en: `Allow the agent to replace the subagent-only preset list (${summary})? Listed presets are hidden from the new-session and Settings preset pickers.`,
          zh: `允许 Agent 替换仅作 subagent 的预设名单（${summary}）吗？名单中的预设会从新建会话与设置页预设选择器隐藏。`,
        },
      }
    }
    if (exec?.name !== 'preset_pool') return next()
    if (args === null || typeof args !== 'object' || args.action !== 'set') return next()
    const requested = Array.isArray(args.presets)
      ? args.presets
        .map((entry) => (typeof entry === 'string' ? entry : entry !== null && typeof entry === 'object' ? entry.id : undefined))
        .filter((id) => typeof id === 'string')
      : []
    const summary = requested.length === 0
      ? '(no usable ids)'
      : requested.slice(0, 8).join(', ') + (requested.length > 8 ? ', …' : '')
    return {
      kind: 'ask',
      reason: `Replace the assignable preset pool file ${POOL_FILE} with: ${summary}. Notes written there become routing hints in the Lead system prompt for future sessions.`,
      displayReason: {
        en: `Allow the agent to replace the assignable preset pool (${summary})? Notes in the pool become part of the Lead system prompt.`,
        zh: `允许 Agent 替换可指派的预设池（${summary}）吗？池中的 note 会成为 Lead 系统提示的一部分。`,
      },
    }
  })
}
