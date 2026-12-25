/**
 * Shared vocabulary for the pool unit: the file name, the canonical pool rules,
 * the effective-pool fallback, and the atomic writer used by the seeder and the
 * agent tool.
 *
 * `lead/preset.patch.yml` repeats the id filter inline because a config
 * expression cannot import; `scripts/validate-preset-pool.cjs` and
 * `scripts/validate-pool-tool.cjs` pin both copies to these rules.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'

export const POOL_FILE = 'lead-presets.json'
export const STATE_FILE = '.dsh-subagent-preset-select.pool-state.json'

/** Preset ids used when the file is missing, unreadable, or has no usable entry. */
export const DEFAULT_POOL = ['worker', 'reader', 'researcher', 'reviewer', 'verifier', 'cordis']

/** Preset ids DSH accepts, and the order/id shape the pool file documents. */
const ID_PATTERN = /^[a-z0-9-]+$/
export const NOTE_LIMIT = 160
/** Notes beyond this count stay assignable but are not injected into the prompt. */
export const NOTE_LINE_LIMIT = 12

/** Fold a note to one trimmed line capped at {@link NOTE_LIMIT} characters. */
export function normalizeNote(value) {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, NOTE_LIMIT)
}

/** Serialize a pool exactly as the seeder and the tool write it. */
export const serializePool = (presets) => `${JSON.stringify(presets, null, 2)}\n`

/**
 * Write through a uniquely named temporary file so a crash cannot leave half a
 * JSON document, and so two writes in one process cannot collide on the temp
 * name. A failed rename removes the temporary file before rethrowing.
 */
export function writeTextAtomic(file, text) {
  const temporary = `${file}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`
  try {
    fs.writeFileSync(temporary, text)
    fs.renameSync(temporary, file)
  } catch (error) {
    try { fs.unlinkSync(temporary) } catch {}
    throw error
  }
}

/**
 * Normalize a file- or agent-supplied pool with the canonical rules:
 * ids are lowercase letters, digits, and hyphens; the first occurrence of an id
 * wins (its note, if any, is the one kept); notes are folded to one line and
 * cut at 160 characters; duplicates and invalid entries are ignored.
 * @param {unknown} input array of ids or of `{ id, note? }` objects
 * @param {{ strict?: boolean }} [options] `strict` rejects the first invalid id
 * @returns {{ presets: { id: string, note?: string }[], issues: string[] } | { error: string }}
 */
export function normalizeEntries(input, { strict = false } = {}) {
  if (!Array.isArray(input)) {
    return strict ? { error: 'the pool must be a JSON array' } : { presets: [], issues: ['the pool must be a JSON array'] }
  }
  const presets = []
  const issues = []
  const seen = new Set()
  for (const entry of input) {
    const id = typeof entry === 'string' ? entry : entry !== null && typeof entry === 'object' ? entry.id : undefined
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
      if (strict) return { error: `invalid preset id: ${JSON.stringify(entry)} (lowercase letters, digits, and hyphens only)` }
      issues.push(`ignored invalid pool entry: ${JSON.stringify(entry)}`)
      continue
    }
    if (seen.has(id)) {
      issues.push(`ignored duplicate pool entry: ${JSON.stringify(id)}`)
      continue
    }
    seen.add(id)
    const preset = { id }
    const note = entry !== null && typeof entry === 'object' ? normalizeNote(entry.note) : ''
    if (note !== '') preset.note = note
    presets.push(preset)
  }
  return { presets, issues }
}

/**
 * Normalize an agent-supplied pool. Unlike a file read, an invalid id or an
 * empty result is an error rather than a silently dropped entry.
 * @param {unknown} input array of ids or of `{ id, note? }` objects
 * @returns {{ presets: { id: string, note?: string }[] } | { error: string }}
 */
export function normalizePool(input) {
  const normalized = normalizeEntries(input, { strict: true })
  if ('error' in normalized) return normalized
  if (normalized.presets.length === 0) return { error: 'the pool needs at least one preset id' }
  return { presets: normalized.presets }
}

/** The built-in fallback presented as a pool (ids only, no notes). */
export function fallbackPool() {
  return DEFAULT_POOL.map((id) => ({ id }))
}
