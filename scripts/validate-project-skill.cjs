#!/usr/bin/env node
/**
 * Repository-state guard for the tracked project skill.
 *
 * The project skill `.agents/skills/bilingual-sync/SKILL.md` has repeatedly
 * vanished from the working tree on Windows without a commit. When a process
 * (here, DSH's skill-root watcher) still holds the directory open while a
 * delete is requested, Windows marks the entry delete-pending and refuses
 * every open until the last handle closes; `git status` then reports the
 * tracked file as deleted and restore attempts fail with an access error.
 *
 * `npm run validate` runs this check first so a missing or unreadable skill
 * fails immediately with the recovery path instead of surfacing only as a
 * dirty working tree.
 *
 *   node scripts/validate-project-skill.cjs
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const relative = path.join('.agents', 'skills', 'bilingual-sync', 'SKILL.md')
const shown = relative.split(path.sep).join('/')
const file = path.join(root, relative)
const problems = []
const fail = (message) => problems.push(message)

let stat
try {
  stat = fs.statSync(file)
} catch (error) {
  fail(`${shown} cannot be opened (${error.code ?? 'UNKNOWN'}); it may be delete-pending`)
}

if (stat !== undefined) {
  if (!stat.isFile()) {
    fail(`${shown} is not a regular file`)
  } else {
    let text
    try {
      text = fs.readFileSync(file, 'utf8')
    } catch (error) {
      fail(`${shown} cannot be read (${error.code ?? 'UNKNOWN'})`)
    }
    if (typeof text === 'string' && text.trim().length === 0) {
      fail(`${shown} is empty`)
    } else if (typeof text === 'string' && !/^---\r?\n/.test(text)) {
      fail(`${shown} does not start with YAML frontmatter`)
    }
  }
}

if (problems.length > 0) {
  console.error('FAIL')
  for (const problem of problems) console.error(` - ${problem}`)
  console.error(`   Restore ${shown} from HEAD:`)
  console.error('     git checkout -- .agents/skills')
  console.error('   If that reports "Permission denied", quit DeepSeek Harness completely')
  console.error('   so the skill-directory watcher releases its handle, then run it again.')
  console.error('   Do not change ACLs and do not commit the deletion.')
  process.exit(1)
}

console.log(`OK ${shown}`)
