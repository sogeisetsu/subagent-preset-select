/**
 * Shared vocabulary for the pool unit: the file name and the normalization rules
 * the seed, the reader expressions, and the agent tool all agree on.
 *
 * `lead/preset.patch.yml` repeats the id filter inline because a config
 * expression cannot import; `scripts/validate-pool-tool.cjs` and
 * `scripts/validate-preset-pool.cjs` pin both copies to these rules.
 */
export const POOL_FILE = 'lead-presets.json'

/** Preset ids DSH accepts, and the order/id shape the pool file documents. */
const ID_PATTERN = /^[a-z0-9-]+$/
const NOTE_LIMIT = 160

/**
 * Normalize an agent-supplied or file-supplied pool.
 * @param {unknown} input array of ids or of `{ id, note? }` objects
 * @returns {{ presets: { id: string, note?: string }[] } | { error: string }}
 */
export function normalizePool(input) {
  if (!Array.isArray(input)) return { error: 'the pool must be a JSON array' }
  const presets = []
  const seen = new Set()
  for (const entry of input) {
    const id = typeof entry === 'string' ? entry : entry !== null && typeof entry === 'object' ? entry.id : undefined
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
      return { error: `invalid preset id: ${JSON.stringify(entry)} (lowercase letters, digits, and hyphens only)` }
    }
    if (seen.has(id)) continue
    seen.add(id)
    const preset = { id }
    const note = entry !== null && typeof entry === 'object' && typeof entry.note === 'string'
      ? entry.note.replace(/\s+/g, ' ').trim().slice(0, NOTE_LIMIT)
      : ''
    if (note !== '') preset.note = note
    presets.push(preset)
  }
  if (presets.length === 0) return { error: 'the pool needs at least one preset id' }
  return { presets }
}
