/**
 * Host half of the preset pool unit.
 *
 * `<profile>/lead-presets.json` is user state, but every install should start
 * with a file to edit. This unit seeds it on the first mount and afterwards keeps
 * it in sync only while it still matches exactly what the bundle wrote. The
 * moment a user (or an agent) edits it, the file belongs to the user and is never
 * overwritten again; the bundle's defaults stay reachable as the expressions'
 * fallback in `lead/preset.patch.yml`.
 *
 * A hidden sidecar records the sha256 of the seeded content and the version that
 * wrote it. Without the sidecar the file is treated as user-owned, so deleting
 * the sidecar (or the pool file) can never cause a wrong overwrite. Before an
 * automatic update the previous file is kept as `lead-presets.json.bak`.
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { DEFAULT_POOL, POOL_FILE, STATE_FILE, serializePool, writeTextAtomic } from './format.js'

export { DEFAULT_POOL, POOL_FILE, STATE_FILE }
/** What a fresh install gets: the shipped defaults plus a routing hint each. */
export const SEED = [
  { id: 'worker', note: '可写实现类任务：能改文件、跑命令' },
  { id: 'reader', note: '只读调研：不能改文件，没有 shell' },
  { id: 'researcher', note: '查外部文档与最新资料：可搜索抓取网页、读本地文件，不能改文件或跑命令' },
  { id: 'reviewer', note: '只读审查改动或方案：按严重程度给出带文件与理由的意见，不能改文件或跑命令' },
  { id: 'verifier', note: '独立验证：读代码并跑测试、构建或命令核对结论，不改源码' },
  { id: 'cordis', note: '创造模式：可以修改 DSH 配置与插件' },
]

const { version: BUNDLE_VERSION } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex')
const serialize = (value) => `${JSON.stringify(value, null, 2)}\n`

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
 * Create the pool file when missing, and update it only while untouched.
 * @param {{ dir: string, template?: unknown[], version?: string, backup?: boolean }} options
 * @returns {{ action: 'created'|'updated'|'kept', reason: string }}
 */
export function ensurePoolFile({ dir, template = SEED, version = BUNDLE_VERSION, backup = true }) {
  const poolPath = path.join(dir, POOL_FILE)
  const statePath = path.join(dir, STATE_FILE)
  const seedText = serializePool(template)
  const seedHash = sha256(seedText)
  if (!fs.existsSync(poolPath)) {
    writeTextAtomic(poolPath, seedText)
    writeTextAtomic(statePath, serialize({ seededHash: seedHash, version }))
    return { action: 'created', reason: 'missing' }
  }
  const currentText = fs.readFileSync(poolPath, 'utf8')
  const state = readState(statePath)
  if (state === undefined) return { action: 'kept', reason: 'no seed state' }
  if (sha256(currentText) !== state.seededHash) return { action: 'kept', reason: 'user-edited' }
  if (sha256(currentText) === seedHash) {
    if (state.version !== version) writeTextAtomic(statePath, serialize({ seededHash: seedHash, version }))
    return { action: 'kept', reason: 'current' }
  }
  if (backup) fs.copyFileSync(poolPath, `${poolPath}.bak`)
  writeTextAtomic(poolPath, seedText)
  writeTextAtomic(statePath, serialize({ seededHash: seedHash, version }))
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
