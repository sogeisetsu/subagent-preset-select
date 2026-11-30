#!/usr/bin/env node
/**
 * Shared patch-file reader for the offline validators.
 *
 * The Loader gives patch files their own `!!js` scalar tag, which a plain YAML
 * parser does not know. Every expression this bundle writes is a single-line
 * value, so the reader swaps each `!!js ` occurrence for `!!str `, parses the
 * document, and keeps the original expressions for compilation. A `!!js`
 * occurrence that does not fit that shape is reported instead of being silently
 * dropped: `validate-patch.cjs` turns `unparsed` into a failure.
 *
 * `js-yaml` resolves from this package's own `node_modules` (run `npm install`),
 * and falls back to the DSH profile's copy inside a DSH-launched shell.
 */
'use strict'

const path = require('node:path')

function loadYaml() {
  try {
    return require('js-yaml')
  } catch {
    const profileDir = process.env.DSH_PROFILE_DIR
    if (!profileDir) {
      throw new Error('js-yaml not found: run `npm install` here, or run inside a DSH shell that sets DSH_PROFILE_DIR')
    }
    return require(path.join(profileDir, 'node_modules', 'js-yaml'))
  }
}

/**
 * Replace every inline `!!js` scalar with a plain string scalar.
 * @param {string} source raw patch file contents (CRLF is normalized)
 * @returns {{ yamlSource: string, expressions: string[], unparsed: string[] }}
 */
function substitutePatchJs(source) {
  const expressions = []
  const unparsed = []
  const yamlSource = source
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => {
      // A comment may mention `!!js` in prose; it is not a scalar.
      if (line.trimStart().startsWith('#') || !line.includes('!!js')) return line
      const match = /!!js\s+(.*)$/.exec(line)
      if (match === null) {
        unparsed.push(line.trim())
        return line
      }
      let expression = match[1].trim()
      // A block or flow scalar (`!!js |`, `!!js >`) is multi-line by design and
      // cannot be compiled from one line: report it instead of guessing.
      if (/^[|>][+-]?$/.test(expression)) {
        unparsed.push(line.trim())
        return line
      }
      if (expression.startsWith('"') && expression.endsWith('"')) {
        expression = expression.slice(1, -1).replace(/\\"/g, '"')
      }
      expressions.push(expression)
      return line.slice(0, match.index) + '!!str ' + JSON.stringify(expression)
    })
    .join('\n')
  return { yamlSource, expressions, unparsed }
}

module.exports = { loadYaml, substitutePatchJs }
