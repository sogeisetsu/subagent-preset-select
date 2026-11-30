#!/usr/bin/env node
/**
 * Shared patch-file reader for the offline validators.
 *
 * The Loader gives patch files their own `!!js` scalar tag, which a plain YAML
 * parser does not know. This reader keeps the scalar exactly as YAML sees it:
 * it swaps the tag for `!!str` (so the document parses) and parses the value
 * itself with the same YAML scalar rules the Loader applies, so escapes such as
 * `\n` and `\s` reach the compiled expression exactly as they do at mount time.
 *
 * Every expression this bundle writes is a single-line value. A block or flow
 * scalar (`!!js |`, `!!js >`) cannot be handled line by line and is reported as
 * `unparsed` instead of being silently dropped.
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
 * Swap every inline `!!js` scalar for a plain string scalar, keeping the value.
 * @param {string} source raw patch file contents (CRLF is normalized)
 * @param {object} yaml the loaded `js-yaml` module
 * @returns {{ yamlSource: string, expressions: string[], unparsed: string[] }}
 */
function substitutePatchJs(source, yaml) {
  const expressions = []
  const unparsed = []
  const yamlSource = source
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => {
      // A comment may mention `!!js` in prose; it is not a scalar.
      if (line.trimStart().startsWith('#')) return line
      const match = /!!js\s+(.*)$/.exec(line)
      if (match === null) {
        if (line.includes('!!js')) unparsed.push(line.trim())
        return line
      }
      const scalarText = match[1].trim()
      // A block/flow scalar spans lines; only single-line values are supported.
      if (/^[|>][+-]?\s*$/.test(scalarText)) {
        unparsed.push(line.trim())
        return line
      }
      let expression
      try {
        expression = yaml.load(`value: ${scalarText}`).value
      } catch (error) {
        unparsed.push(`${line.trim()} (${error.message})`)
        return line
      }
      if (typeof expression !== 'string') {
        unparsed.push(line.trim())
        return line
      }
      expressions.push(expression)
      return line.slice(0, match.index) + '!!str ' + scalarText
    })
    .join('\n')
  return { yamlSource, expressions, unparsed }
}

module.exports = { loadYaml, substitutePatchJs }
