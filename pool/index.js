/**
 * Host half of the preset pool unit.
 *
 * `<profile>/lead-presets.json` is user state, but every install should start
 * with a file to edit. This unit seeds it on the first mount and afterwards keeps
 * it in sync only while it still matches exactly what the bundle wrote. The
 * moment a user (or an agent) edits it, the file belongs to the user: existing
 * entries are never rewritten, and a later plugin version only appends presets
 * that are new to the shipped template and not yet mentioned by the user. Any
 * preset the user changed, reordered, or removed stays exactly as the user left
 * it; the bundle's defaults stay reachable as the expressions' fallback in
 * `lead/preset.patch.yml`.
 *
 * A hidden sidecar records the sha256 of the seeded content, the version that
 * wrote it, and the ids the bundle shipped at that point (`knownIds`). Without
 * the sidecar the file is treated as user-owned, so deleting the sidecar (or the
 * pool file) can never cause a wrong overwrite. Before an automatic update or a
 * merge the previous file is kept as `lead-presets.json.bak`.
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { DEFAULT_POOL, POOL_FILE, STATE_FILE, serializePool, writeTextAtomic } from './format.js'

export { DEFAULT_POOL, POOL_FILE, STATE_FILE }
/** What a fresh install gets: the shipped defaults plus a routing hint each. */
export const SEED = [
  { id: 'worker', note: 'Writable implementation work: edits files, runs commands, and can search or fetch web docs' },
  { id: 'reader', note: 'Read-only investigation: no file edits, no shell' },
  { id: 'researcher', note: 'External docs and current information: searches and fetches the web, reads local files; cannot edit files or run commands' },
  { id: 'reviewer', note: 'Read-only review: findings by severity with file references; the lead supplies the diff; cannot edit files or run commands' },
  { id: 'verifier', note: 'Independent verification: runs tests, builds, or commands and reports real output; must not edit source, though commands may write artifacts' },
  { id: 'cordis', note: 'Creator mode: can modify DSH configuration and plugins' },
]

const { version: BUNDLE_VERSION } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex')
const serialize = (value) => `${JSON.stringify(value, null, 2)}\n`
/** Ids DSH accepts for presets. */
const ID_PATTERN = /^[a-z0-9-]+$/
/**
 * Defaults shipped before the role team (1.5–1.11). A sidecar from that era has
 * no `knownIds`, so these are the ids the user may already have seen or removed.
 */
export const LEGACY_KNOWN_IDS = ['worker', 'reader', 'cordis']

/** The valid preset id of one pool entry (string or `{ id, note }`), if any. */
const entryId = (entry) => {
  const id = typeof entry === 'string' ? entry : entry !== null && typeof entry === 'object' ? entry.id : undefined
  return typeof id === 'string' && ID_PATTERN.test(id) ? id : undefined
}

/** The valid, de-duplicated ids of a shipped template, in template order. */
const templateIds = (template) => {
  const ids = []
  const seen = new Set()
  for (const entry of Array.isArray(template) ? template : []) {
    const id = entryId(entry)
    if (id === undefined || seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  return ids
}

/** Write the seed sidecar; `seededHash` is the hash of the untouched seed template. */
function writeState(file, seededHash, version, knownIds) {
  writeTextAtomic(file, serialize({ seededHash, version, knownIds }))
}

function readState(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (parsed === null || typeof parsed !== 'object') return undefined
    return typeof parsed.seededHash === 'string' ? parsed : undefined
  } catch {
    return undefined
  }
}

/**
 * Resolve the row's `profileDir`: the Loader passes the root include base, which
 * is the profile directory as a plain path or a `file:` URL.
 * @param {unknown} value the row's config value
 * @returns {string|undefined} absolute profile directory
 */
export function resolveProfileDir(value) {
  if (typeof value === 'string' && value.startsWith('file:')) return fileURLToPath(value)
  if (typeof value === 'string' && value !== '') return value
  const fallback = process.env.DSH_PROFILE_DIR
  return typeof fallback === 'string' && fallback !== '' ? fallback : undefined
}

/**
 * Create the pool file when missing, replace it while untouched, and merge only
 * newly shipped ids into a user-edited file without rewriting any existing entry.
 * @param {{ dir: string, template?: unknown[], version?: string, backup?: boolean }} options
 * @returns {{ action: 'created'|'updated'|'kept', reason: string }}
 */
export function ensurePoolFile({ dir, template = SEED, version = BUNDLE_VERSION, backup = true }) {
  const poolPath = path.join(dir, POOL_FILE)
  const statePath = path.join(dir, STATE_FILE)
  const seedText = serializePool(template)
  const seedHash = sha256(seedText)
  const shippedIds = templateIds(template)
  if (!fs.existsSync(poolPath)) {
    writeTextAtomic(poolPath, seedText)
    writeState(statePath, seedHash, version, shippedIds)
    return { action: 'created', reason: 'missing' }
  }
  const currentText = fs.readFileSync(poolPath, 'utf8')
  const state = readState(statePath)
  if (state === undefined) return { action: 'kept', reason: 'no seed state' }
  if (sha256(currentText) !== state.seededHash) {
    // User-edited pool: keep every existing entry byte-for-byte in content and
    // order; only append shipped defaults the user has not seen and does not
    // mention. They are "new" relative to the ids the bundle shipped last time.
    let parsed
    try {
      parsed = JSON.parse(currentText)
    } catch {
      return { action: 'kept', reason: 'user-edited' }
    }
    if (!Array.isArray(parsed)) return { action: 'kept', reason: 'user-edited' }
    const known = new Set(Array.isArray(state.knownIds)
      ? state.knownIds.filter((id) => typeof id === 'string')
      : LEGACY_KNOWN_IDS)
    const present = new Set(parsed.map(entryId).filter((id) => id !== undefined))
    const additions = (Array.isArray(template) ? template : []).filter((entry) => {
      const id = entryId(entry)
      return id !== undefined && !known.has(id) && !present.has(id)
    })
    if (additions.length === 0) {
      const recordedKnown = Array.isArray(state.knownIds) ? state.knownIds : LEGACY_KNOWN_IDS
      if (state.version !== version || JSON.stringify(recordedKnown) !== JSON.stringify(shippedIds)) {
        writeState(statePath, state.seededHash, version, shippedIds)
      }
      return { action: 'kept', reason: 'user-edited' }
    }
    if (backup) fs.copyFileSync(poolPath, `${poolPath}.bak`)
    writeTextAtomic(poolPath, serializePool([...parsed, ...additions]))
    // Keep the old seededHash: the file still differs from the seed template, so
    // it stays user-owned and future upgrades continue to merge instead of replace.
    writeState(statePath, state.seededHash, version, shippedIds)
    return { action: 'updated', reason: 'user-edited, appended new defaults' }
  }
  if (sha256(currentText) === seedHash) {
    if (state.version !== version || !Array.isArray(state.knownIds)
      || JSON.stringify(state.knownIds) !== JSON.stringify(shippedIds)) {
      writeState(statePath, seedHash, version, shippedIds)
    }
    return { action: 'kept', reason: 'current' }
  }
  if (backup) fs.copyFileSync(poolPath, `${poolPath}.bak`)
  writeTextAtomic(poolPath, seedText)
  writeState(statePath, seedHash, version, shippedIds)
  return { action: 'updated', reason: 'untouched, template changed' }
}

/**
 * @param {{ logger?: { info?: Function, warn?: Function } }} ctx host plugin context
 * @param {{ profileDir?: unknown }} config the row's config
 */
export function apply(ctx, config = {}) {
  const dir = resolveProfileDir(config.profileDir)
  if (dir === undefined) return
  try {
    const outcome = ensurePoolFile({ dir })
    if (outcome.action !== 'kept' && typeof ctx?.logger?.info === 'function') {
      ctx.logger.info(`dsh-subagent-preset-select: ${POOL_FILE} ${outcome.action}`)
    }
  } catch (error) {
    // Seeding is best effort: a read-only profile must not fail the mount.
    if (typeof ctx?.logger?.warn === 'function') {
      ctx.logger.warn(`dsh-subagent-preset-select: could not seed ${POOL_FILE}: ${error.message}`)
    }
  }
}
