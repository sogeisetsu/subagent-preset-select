#!/usr/bin/env node
/**
 * Guards for the coding-agent documentation.
 *
 * AGENTS.md is auto-loaded into every session, so it has to stay short, keep
 * its required sections, and never drift from facts other files state. This
 * check enforces:
 *
 *   - docs/verified-dsh.json is the single source for the verified DSH runtimes:
 *     a sorted, duplicate-free list whose minimum equals package.json
 *     `engines.dsh`, with the peer range kept in step;
 *   - AGENTS.md, README.md, README-zh.md and CONTRIBUTING.md state every
 *     verified runtime, and both verification reports record one;
 *   - AGENTS.md keeps its required sections, stays within the size budget, and
 *     every relative markdown link resolves;
 *   - AGENTS.md never pins an installed registry version, and any
 *     `dsh-subagent-preset-select@x.y.z` example matches package.json `version`.
 *
 *   node scripts/validate-agents-doc.cjs
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const problems = []
const fail = (message) => problems.push(message)
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8')
const exists = (relative) => fs.existsSync(path.join(root, relative))

const MAX_AGENTS_LINES = 300
const MAX_AGENTS_BYTES = 30000
const REQUIRED_HEADINGS = [
  'Commands',
  'Architecture',
  'Decoupling',
  'Git workflow',
  'Versioning',
  'Conventions',
  'Knowledge base',
  'Upstream submissions',
  'Environment and gotchas',
  'More instructions',
  'Do not',
]

const parseVersion = (value) => {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?$/.exec(value)
  if (match === null) return null
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    rc: match[4] === undefined ? null : Number(match[4]),
  }
}

const compareVersions = (a, b) => {
  for (let i = 0; i < 3; i += 1) {
    if (a.core[i] !== b.core[i]) return a.core[i] - b.core[i]
  }
  if (a.rc === b.rc) return 0
  if (a.rc === null) return 1
  if (b.rc === null) return -1
  return a.rc - b.rc
}

const packageJson = JSON.parse(read('package.json'))

let verified = []
try {
  const document = JSON.parse(read('docs/verified-dsh.json'))
  if (!Array.isArray(document.verified) || document.verified.length === 0) {
    fail('docs/verified-dsh.json must hold a non-empty "verified" array')
  } else {
    for (const value of document.verified) {
      if (typeof value !== 'string' || parseVersion(value) === null) {
        fail(`docs/verified-dsh.json: ${JSON.stringify(value)} is not a runtime version like 0.4.0-rc.1`)
      }
    }
    const seen = new Set()
    for (const value of document.verified) {
      if (seen.has(value)) fail(`docs/verified-dsh.json lists ${value} twice`)
      seen.add(value)
    }
    const parsed = document.verified.map(parseVersion)
    if (parsed.every((entry) => entry !== null)) {
      for (let i = 1; i < parsed.length; i += 1) {
        if (compareVersions(parsed[i - 1], parsed[i]) >= 0) {
          fail(`docs/verified-dsh.json must be sorted ascending: ${document.verified[i - 1]} before ${document.verified[i]}`)
        }
      }
      verified = document.verified
    }
  }
} catch (error) {
  fail(`docs/verified-dsh.json cannot be read as JSON (${error.message})`)
}

const floorMatch = /^>=(.+)$/.exec(packageJson.engines?.dsh ?? '')
if (floorMatch === null) {
  fail(`package.json engines.dsh must be ">=<version>", found ${JSON.stringify(packageJson.engines?.dsh)}`)
} else if (verified.length > 0 && floorMatch[1] !== verified[0]) {
  fail(`package.json engines.dsh floor (${floorMatch[1]}) must equal the first verified runtime in docs/verified-dsh.json (${verified[0]})`)
}
if (packageJson.peerDependencies?.['@deepseek-ai/dsh-agent-preset'] !== packageJson.engines?.dsh) {
  fail(`the @deepseek-ai/dsh-agent-preset peer range (${packageJson.peerDependencies?.['@deepseek-ai/dsh-agent-preset']}) must match package.json engines.dsh (${packageJson.engines?.dsh})`)
}

if (verified.length > 0) {
  const claimDocs = ['AGENTS.md', 'README.md', 'README-zh.md', 'CONTRIBUTING.md']
  for (const relative of claimDocs) {
    let text
    try {
      text = read(relative)
    } catch (error) {
      fail(`${relative} cannot be read (${error.code ?? 'UNKNOWN'})`)
      continue
    }
    const missing = verified.filter((value) => !text.includes(value))
    if (missing.length > 0) {
      fail(`${relative} does not state verified DSH runtime(s) ${missing.join(', ')} (source: docs/verified-dsh.json)`)
    }
  }
  const reportDocs = ['docs/verification.md', 'docs/verification.zh.md']
  for (const relative of reportDocs) {
    let text
    try {
      text = read(relative)
    } catch (error) {
      fail(`${relative} cannot be read (${error.code ?? 'UNKNOWN'})`)
      continue
    }
    const missing = verified.filter((value) => !text.includes(value))
    if (missing.length > 0) {
      fail(`${relative} has no acceptance record mentioning ${missing.join(', ')} (source: docs/verified-dsh.json)`)
    }
  }
}

const agents = read('AGENTS.md')
const agentsLines = agents.split('\n').length
const agentsBytes = Buffer.byteLength(agents, 'utf8')
if (agentsLines > MAX_AGENTS_LINES) {
  fail(`AGENTS.md has ${agentsLines} lines (budget ${MAX_AGENTS_LINES}); move detail to CONTRIBUTING.md or docs/Knowledge/ and link it`)
}
if (agentsBytes > MAX_AGENTS_BYTES) {
  fail(`AGENTS.md is ${agentsBytes} bytes (budget ${MAX_AGENTS_BYTES}); move detail to CONTRIBUTING.md or docs/Knowledge/ and link it`)
}
for (const heading of REQUIRED_HEADINGS) {
  if (!new RegExp(`^## ${heading}$`, 'm').test(agents)) {
    fail(`AGENTS.md is missing the required "## ${heading}" section`)
  }
}
for (const target of ['CONTRIBUTING.md', 'docs/Knowledge/README.md', 'docs/verified-dsh.json']) {
  if (!agents.includes(`](${target})`)) fail(`AGENTS.md must link ${target}`)
}

const links = [...agents.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1])
for (const raw of links) {
  const target = raw.replace(/^<|>$/g, '')
  if (/^(?:https?:|mailto:|#)/.test(target)) continue
  const file = target.split('#')[0]
  if (file.length === 0) continue
  if (!exists(file)) fail(`AGENTS.md links ${target}, which does not exist`)
}

if (/npm registry\s*\(?\s*\d+\.\d+\.\d+/.test(agents)) {
  fail('AGENTS.md must not pin the installed registry version (it goes stale); describe the layout instead')
}
for (const match of agents.matchAll(/dsh-subagent-preset-select@(\d+\.\d+\.\d+)/g)) {
  if (match[1] !== packageJson.version) {
    fail(`AGENTS.md pins dsh-subagent-preset-select@${match[1]}, but package.json version is ${packageJson.version}`)
  }
}

if (problems.length > 0) {
  console.error('FAIL')
  for (const problem of problems) console.error(` - ${problem}`)
  process.exit(1)
}
console.log('OK AGENTS.md (structure, links, size)')
console.log(` - ${agentsLines} lines, ${agentsBytes} bytes`)
console.log(` - verified DSH runtimes: ${verified.join(', ')} (docs/verified-dsh.json)`)
