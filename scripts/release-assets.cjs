#!/usr/bin/env node
/**
 * Build the assets attached to a GitHub release.
 *
 * It reads `version` from `package.json`, packs the tarball with `npm pack`,
 * extracts it, builds a browsing `.zip` with the same file layout, writes a
 * `SHA256SUMS.txt`, and prints the tarball contents for the release-note tree.
 *
 *   node scripts/release-assets.cjs [--out <dir>]
 *
 * Default output is `verification/release/v<version>/` (git-ignored). Build from a
 * clean checkout of the release commit. The script does not touch `version`,
 * `CHANGELOG.md`, tags, or GitHub: those stay manual and reviewed.
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { execFileSync } = require('node:child_process')

const root = path.resolve(__dirname, '..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const version = manifest.version
const outArg = process.argv.indexOf('--out')
const outValue = outArg >= 0 ? process.argv[outArg + 1] : undefined
if (outArg >= 0 && outValue === undefined) {
  console.error('error: --out needs a directory')
  process.exit(2)
}
const outDir = path.resolve(root, outValue === undefined ? path.join('verification', 'release', `v${version}`) : outValue)
const scratch = path.join(root, 'verification', '.release-assets')
const cacheDir = path.join(root, 'verification', 'npm-cache')

fs.mkdirSync(outDir, { recursive: true })
fs.rmSync(scratch, { recursive: true, force: true })
fs.mkdirSync(scratch, { recursive: true })

const isWindows = process.platform === 'win32'
const run = (command, args, options = {}) =>
  execFileSync(command, args, { cwd: root, stdio: 'inherit', ...options })
const scratchRel = path.relative(root, scratch).split(path.sep).join('/')

// A direct spawn of npm.cmd fails under the DSH sandbox on Windows (EINVAL), so
// run the relative, space-free command line through cmd.exe there.
if (isWindows) {
  run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `npm pack --pack-destination ${scratchRel} --loglevel=error`], {
    env: { ...process.env, npm_config_cache: cacheDir },
  })
} else {
  run('npm', ['pack', '--pack-destination', scratchRel, '--loglevel=error'], {
    env: { ...process.env, npm_config_cache: cacheDir },
  })
}

const packedName = fs.readdirSync(scratch).find((name) => name.endsWith('.tgz'))
if (!packedName) throw new Error('npm pack produced no .tgz')
const packedPath = path.join(scratch, packedName)
const tgzOut = path.join(outDir, packedName)
fs.copyFileSync(packedPath, tgzOut)

const unpack = path.join(scratch, 'package')
run('tar', ['-xzf', packedPath, '-C', scratch])

const zipName = `${path.basename(packedName, '.tgz')}.zip`
const zipOut = path.join(outDir, zipName)
if (isWindows) {
  const psQuote = (value) => `'${value.replace(/'/g, "''")}'`
  run('powershell.exe', ['-NoProfile', '-Command', `Compress-Archive -Path ${psQuote(unpack + '/*')} -DestinationPath ${psQuote(zipOut)} -Force`])
} else {
  run('zip', ['-qr', zipOut, '.'], { cwd: unpack })
}

const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const sums = [
  `${sha256(tgzOut)}  ${path.basename(tgzOut)}`,
  `${sha256(zipOut)}  ${path.basename(zipOut)}`,
]
fs.writeFileSync(path.join(outDir, 'SHA256SUMS.txt'), `${sums.join('\n')}\n`, 'utf8')

const entries = []
const walk = (directory) => {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) walk(full)
    else entries.push(path.relative(unpack, full).split(path.sep).join('/'))
  }
}
walk(unpack)
entries.sort()

console.log(`built ${path.relative(root, outDir)} for ${manifest.name}@${version}`)
console.log(`  ${path.basename(tgzOut)}  ${fs.statSync(tgzOut).size} B`)
console.log(`  ${zipName}  ${fs.statSync(zipOut).size} B`)
console.log('  SHA256SUMS.txt')
console.log(`\ntarball contents (${entries.length} files):`)
for (const entry of entries) console.log(`  ${entry}`)
console.log('\nSHA256SUMS.txt:')
console.log(sums.join('\n'))
