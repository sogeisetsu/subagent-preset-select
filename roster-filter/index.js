/**
 * Host half of the internal-role roster filter unit.
 *
 * The shipped new-session picker and the Settings → Agent presets roster both
 * read the `agentPresets/list` Remote, whose handler is
 * `AgentPresetRegistry.remoteExportList()`. DSH has no declaration field for a
 * "delegation-only" preset (#15234), so every healthy preset is offered. The
 * gateway resolves that handler from the service instance on every call
 * (`Reflect.get(callReceiver, implementation)`, `dsh-api-gateway/lib/index.js`),
 * so defining an own property on the service instance filters the wire answer
 * without touching `list()`, `resolve()`, `select()`, or subagent spawning.
 *
 * This is a selection-surface layer, not a permission: a hidden preset can still
 * be chosen programmatically as a root session until DSH adds a declaration
 * field. Remove this unit when `hidden`/`subagentOnly` lands upstream.
 *
 * `<profile>/subagent-only-presets.json` is the user's list: a JSON array of
 * preset ids that may only be used as subagents. A valid array replaces the
 * row's `config.hidden` default completely (an empty array hides nothing); the
 * file is seeded once with that default when missing, and malformed/unreadable
 * content falls back to it. A preset that is currently the default stays
 * visible so a fresh session never lands on a hidden preset.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Symbol the Cordis traceable service proxy uses to expose its real instance. */
export const ORIGINAL = Symbol.for('cordis.original')

/** The Remote implementation method that backs `agentPresets/list`. */
export const TARGET_METHOD = 'remoteExportList'

/** User-editable subagent-only list beside the profile's `cordis.patch.yml`. */
export const VISIBILITY_FILE = 'subagent-only-presets.json'

/** Ids DSH accepts for presets. */
const ID_PATTERN = /^[a-z0-9-]+$/

/**
 * Accept only well-formed, de-duplicated preset ids from the row config.
 * @param {unknown} value the row's `hidden` config
 * @returns {string[]} valid ids in order
 */
export function normalizeHidden(value) {
  if (!Array.isArray(value)) return []
  const ids = []
  const seen = new Set()
  for (const entry of value) {
    if (typeof entry !== 'string' || !ID_PATTERN.test(entry) || seen.has(entry)) continue
    seen.add(entry)
    ids.push(entry)
  }
  return ids
}

/**
 * Parse a visibility list. A valid JSON array is normalized into ids (possibly
 * empty); malformed JSON or a non-array value is `undefined`.
 * @param {string} text file content
 * @returns {string[]|undefined} ids, or undefined on an invalid file
 */
function parseVisibilityList(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return undefined
  }
  return Array.isArray(parsed) ? normalizeHidden(parsed) : undefined
}

/**
 * Resolve the profile directory given by this row's `profileDir` config.
 * @param {unknown} value a plain path or a `file:` URL
 * @returns {string|undefined} profile directory, when explicitly configured
 */
function profileDirectory(value) {
  if (typeof value !== 'string' || value === '') return undefined
  if (!value.startsWith('file:')) return value
  try {
    return fileURLToPath(value)
  } catch {
    return undefined
  }
}

/**
 * Read `<profile>/subagent-only-presets.json`, seeding it once with the row's
 * default when missing. A valid array replaces the defaults completely; a
 * missing, unreadable, or malformed file falls back to them.
 * @param {string} dir profile directory
 * @param {string[]} defaults ids from the row's `config.hidden`
 * @returns {string[]} ids to hide
 */
function readVisibilityList(dir, defaults) {
  const file = path.join(dir, VISIBILITY_FILE)
  let text
  try {
    text = fs.readFileSync(file, 'utf8')
  } catch (error) {
    if (error !== null && typeof error === 'object' && error.code === 'ENOENT' && defaults.length > 0) {
      try {
        fs.writeFileSync(file, `${JSON.stringify(defaults, null, 2)}\n`, { flag: 'wx' })
      } catch {
        // Seeding is best effort: a read-only profile must not fail the mount.
      }
    }
    return defaults
  }
  const parsed = parseVisibilityList(text)
  return parsed === undefined ? defaults : parsed
}

/**
 * Resolve the real service instance behind a Cordis traceable proxy.
 * @param {unknown} service the value `ctx.get('agentPresets')` returns
 * @returns {object|undefined} the service instance to define the wrapper on
 */
export function originalOf(service) {
  if (service === null || (typeof service !== 'object' && typeof service !== 'function')) return undefined
  try {
    const original = Reflect.get(service, ORIGINAL)
    if (original !== null && (typeof original === 'object' || typeof original === 'function')) return original
  } catch {
    // A non-proxy service has no original symbol; fall through to the value itself.
  }
  return service
}

/**
 * Remove the hidden presets from a roster answer while keeping the preset that
 * is currently the default visible, so a blank session never lands on a preset
 * the user cannot see. Anything unexpected is left unchanged.
 * @param {unknown} roster the `AgentPresetRoster` returned by the registry
 * @param {ReadonlySet<string>} hidden ids to hide
 * @returns {unknown} the roster, filtered when at least one row was removed
 */
export function filterRoster(roster, hidden) {
  if (roster === null || typeof roster !== 'object' || !Array.isArray(roster.presets)) return roster
  if (roster.presets.length === 0 || hidden.size === 0) return roster
  let removed = false
  const presets = []
  for (const row of roster.presets) {
    const hide = row !== null
      && typeof row === 'object'
      && hidden.has(row.id)
      && row.isDefault !== true
    if (hide) {
      removed = true
      continue
    }
    presets.push(row)
  }
  return removed ? { ...roster, presets } : roster
}

/** Host services this plugin needs before `apply` runs. */
export const inject = ['agentPresets']

/**
 * @param {{ get(name: string): unknown, effect?(callback: () => (() => void) | void, label?: string): unknown }} ctx host context
 * @param {{ hidden?: unknown, profileDir?: unknown }} [config] the row's config
 */
export function apply(ctx, config = {}) {
  const rowConfig = config !== null && typeof config === 'object' ? config : {}
  const defaults = normalizeHidden(rowConfig.hidden)
  const dir = profileDirectory(rowConfig.profileDir)
  const hidden = dir === undefined ? defaults : readVisibilityList(dir, defaults)
  if (hidden.length === 0) return
  if (ctx === null || typeof ctx !== 'object' || typeof ctx.effect !== 'function' || typeof ctx.get !== 'function') return
  const ids = new Set(hidden)
  return ctx.effect(() => {
    const service = ctx.get('agentPresets')
    const original = originalOf(service)
    if (original === undefined || typeof original.remoteExportList !== 'function') return
    const originalMethod = original[TARGET_METHOD]
    const previous = Object.getOwnPropertyDescriptor(original, TARGET_METHOD)
    const wrapper = async function (...args) {
      const roster = await originalMethod.apply(original, args)
      try {
        return filterRoster(roster, ids)
      } catch {
        // Fail open: an unexpected roster shape must not break the picker.
        return roster
      }
    }
    Object.defineProperty(original, TARGET_METHOD, {
      value: wrapper,
      configurable: true,
      writable: true,
      enumerable: false,
    })
    return () => {
      const current = Object.getOwnPropertyDescriptor(original, TARGET_METHOD)
      if (current === undefined || current.value !== wrapper) return
      if (previous === undefined) delete original[TARGET_METHOD]
      else Object.defineProperty(original, TARGET_METHOD, previous)
    }
  }, 'subagent-preset-select: hide internal presets from agentPresets/list')
}
