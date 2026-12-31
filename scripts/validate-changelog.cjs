#!/usr/bin/env node
/**
 * Offline structural check for `CHANGELOG.md`.
 *
 * The changelog is edited by scripts and by hand, and one earlier scripted
 * replacement matched the literal `## [未发布]` inside the "how to write this
 * log" instructions, pushing a released version heading into a prose line and
 * leaving its entries under 未发布. This check makes that class of mistake fail:
 *
 *   - the first heading is `## [未发布]`, and there is exactly one;
 *   - every heading is only a version and a date (a heading must not carry prose
 *     after it, which is how a misplaced heading looks);
 *   - released versions are strictly descending;
 *   - the newest released heading equals package.json `version`;
 *   - every heading has a `compare/...` reference link, and `[未发布]` does too.
 *
 *   node scripts/validate-changelog.cjs
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const file = path.join(root, 'CHANGELOG.md')
const problems = []
const fail = (message) => problems.push(message)

const lines = fs.readFileSync(file, 'utf8').split('\n')
const headings = []
for (let index = 0; index < lines.length; index += 1) {
  if (/^## \[/.test(lines[index])) headings.push({ index, line: lines[index] })
}

if (headings.length === 0) fail('CHANGELOG.md has no version headings')
if (headings.length > 0 && headings[0].line !== '## [未发布]') {
  fail(`the first heading must be ## [未发布], found ${JSON.stringify(headings[0].line)}`)
}
if (headings.filter((heading) => heading.line === '## [未发布]').length > 1) {
  fail('## [未发布] appears more than once')
}

const released = []
for (const heading of headings) {
  if (heading.line === '## [未发布]') continue
  const match = /^## \[(\d+)\.(\d+)\.(\d+)\] - (\d{4}-\d{2}-\d{2})$/.exec(heading.line)
  if (match === null) {
    fail(`line ${heading.index + 1}: malformed heading ${JSON.stringify(heading.line)} (a version heading must contain only the version and date)`)
    continue
  }
  released.push({ label: `[${match[1]}.${match[2]}.${match[3]}]`, parts: [Number(match[1]), Number(match[2]), Number(match[3])] })
}

for (let i = 1; i < released.length; i += 1) {
  const [a, b] = [released[i - 1].parts, released[i].parts]
  const descending = a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])))
  if (!descending) fail(`version headings are not strictly descending: ${released[i - 1].label} then ${released[i].label}`)
}

if (released.length > 0) {
  const packageVersion = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version
  const newest = released[0].label.slice(1, -1)
  if (newest !== packageVersion) {
    fail(`the newest released heading (${newest}) must equal package.json version (${packageVersion})`)
  }
}

// `1.0.0`/`1.1.0` predate the first tag; `1.2.0` is that tag, so neither side of a
// compare URL exists. Every later version must carry a compare link.
const NO_COMPARE_LINK = new Set(['1.0.0', '1.1.0', '1.2.0'])

const source = lines.join('\n')
const linkLine = (label) => new RegExp(`^\\${label}: https://github\\.com/`, 'm').test(source)
for (const { label } of released) {
  if (NO_COMPARE_LINK.has(label.slice(1, -1))) continue
  if (!linkLine(label)) fail(`missing compare link for ${label}`)
}
if (!/^\[未发布\]: https:\/\/github\.com\//m.test(source)) fail('missing [未发布] compare link')

if (problems.length > 0) {
  console.error('FAIL')
  for (const problem of problems) console.error(` - ${problem}`)
  process.exit(1)
}
console.log('OK CHANGELOG.md (headings, order, links)')
console.log(` - ${released.length} released versions, 1 unreleased section`)
