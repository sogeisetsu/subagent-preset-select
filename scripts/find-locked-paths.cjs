#!/usr/bin/env node
/**
 * Report directory entries that exist but cannot be opened.
 *
 * On Windows this is the signature of a *delete pending* ghost entry: a delete
 * request reached the object while another process still held it open, so the
 * name stays in the parent directory and `stat` keeps succeeding, while every
 * open — a normal user's, an administrator's, even one bypassing the permission
 * list with backup/restore privileges — returns EACCES. Symptoms seen elsewhere:
 * `git status` reports the tracked content as deleted, and a skill/plugin loader
 * fails with `cannot resolve "<path>": permission denied`.
 *
 * This is not a permission-list problem, so rewriting permissions cannot fix it
 * and doing so wastes the very evidence needed to diagnose it. The handle has to
 * be released first; on a DSH workspace that means quitting DeepSeek Harness.
 *
 *   node scripts/find-locked-paths.cjs [root] [--max-depth <n>]
 *
 * root defaults to the repository root. `.git` and `node_modules` are skipped.
 * Exit code 0 when every entry opens (and for `--help`), 1 when at least one does
 * not, 2 on usage errors. Read-only: it never writes, deletes, or changes
 * permissions.
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')

const repoRoot = path.resolve(__dirname, '..')
const SKIP = new Set(['.git', 'node_modules'])

function usage(message, code = 2) {
  if (message) console.error(`error: ${message}`)
  console.error('usage: node scripts/find-locked-paths.cjs [root] [--max-depth <n>]')
  process.exit(code)
}

let root = repoRoot
let maxDepth = 12
const argv = process.argv.slice(2)
for (let i = 0; i < argv.length; i += 1) {
  const arg = argv[i]
  if (arg === '--max-depth') {
    const value = Number(argv[i + 1])
    if (!Number.isInteger(value) || value < 1) usage('--max-depth needs a positive integer')
    maxDepth = value
    i += 1
  } else if (arg === '-h' || arg === '--help') {
    usage(undefined, 0)
  } else if (arg.startsWith('-')) {
    usage(`unknown option ${arg}`)
  } else {
    root = path.resolve(arg)
  }
}

if (!fs.existsSync(root)) usage(`no such directory: ${root}`)

const unreadable = []
const stats = { dirs: 0, files: 0, skipped: 0, unstatable: 0 }

function probe(target, isDirectory) {
  try {
    if (isDirectory) {
      const handle = fs.opendirSync(target)
      handle.closeSync()
    } else {
      const fd = fs.openSync(target, 'r')
      fs.closeSync(fd)
    }
    return null
  } catch (error) {
    return error
  }
}

function walk(directory, depth) {
  let entries
  try {
    entries = fs.readdirSync(directory, { withFileTypes: true })
  } catch (error) {
    unreadable.push({ path: directory, kind: 'dir', code: error.code || 'unknown' })
    return
  }
  for (const entry of entries) {
    if (SKIP.has(entry.name)) {
      stats.skipped += 1
      continue
    }
    const target = path.join(directory, entry.name)
    let stat
    try {
      stat = fs.lstatSync(target)
    } catch (error) {
      stats.unstatable += 1
      unreadable.push({ path: target, kind: 'unknown', code: error.code || 'unknown' })
      continue
    }
    if (stat.isSymbolicLink()) continue
    const isDirectory = stat.isDirectory()
    if (isDirectory) stats.dirs += 1
    else stats.files += 1
    const error = probe(target, isDirectory)
    if (error) unreadable.push({ path: target, kind: isDirectory ? 'dir' : 'file', code: error.code || 'unknown' })
    if (isDirectory && depth + 1 <= maxDepth) walk(target, depth + 1)
  }
}

console.log(`scanning ${root}  (max depth ${maxDepth}, skipping ${[...SKIP].join(', ')})`)
walk(root, 0)
console.log(
  `checked ${stats.dirs} directories and ${stats.files} files` +
    (stats.skipped ? ` (${stats.skipped} skipped)` : '') +
    (stats.unstatable ? ` (${stats.unstatable} entries could not be stat-ed)` : ''),
)

if (unreadable.length === 0) {
  console.log('OK: every entry opened; no ghost or locked path found.')
  process.exit(0)
}

console.log('')
console.log('UNREADABLE (the entry exists but every open is denied):')
for (const item of unreadable) {
  const relative = path.relative(root, item.path) || '.'
  console.log(`  [${item.kind.padEnd(4)}] ${relative}  ${item.code}`)
}
console.log('')
console.log('What this means on Windows:')
console.log('  A permission-list problem is NOT the first suspect. With a broken list, an')
console.log('  administrator token (and one with backup/restore privileges) still opens the')
console.log('  object. When nothing opens it, the entry is most likely stuck in "delete')
console.log('  pending": the delete request is queued behind a handle that was never')
console.log('  closed — commonly a watching process, e.g. a DSH session holding the path.')
console.log('')
console.log('How to clear it:')
console.log('  1. name the holder:  pwsh -NoProfile -File scripts/find-handle-holder.ps1 -Path <path>')
console.log('     (run it outside the DSH sandbox: a confined shell cannot open other')
console.log('      processes, so every foreign process reports OPEN_FAILED err=5)')
console.log('  2. close that process; for a DSH workspace, quit DeepSeek Harness fully')
console.log('  3. confirm the entry is gone (this script again), then restore tracked')
console.log('     content with:  git checkout -- <path>')
console.log('')
console.log(`FOUND ${unreadable.length} unreadable path(s).`)
process.exit(1)
