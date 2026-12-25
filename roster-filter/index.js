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
 * `hidden` is configured by this unit's patch row and names only presets this
 * bundle declares (checked by `scripts/validate-roster-filter.cjs` against the
 * declared rows); a user's custom presets are never hidden automatically.
 */

/** Symbol the Cordis traceable service proxy uses to expose its real instance. */
export const ORIGINAL = Symbol.for('cordis.original')

/** The Remote implementation method that backs `agentPresets/list`. */
export const TARGET_METHOD = 'remoteExportList'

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
 * @param {{ hidden?: unknown }} [config] the row's config
 */
export function apply(ctx, config = {}) {
  const hidden = normalizeHidden(config !== null && typeof config === 'object' ? config.hidden : undefined)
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
