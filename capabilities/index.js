/**
 * Derive a preset's capabilities from its active composition and declared
 * plugin rows.
 *
 * The pool tool and the Session panel both need the same answer to "what can
 * this preset actually do?", and the only trustworthy source is what mounted.
 * `agentPresets.compositionInventory()` supplies the active rows, while
 * `agentPresets.readDocument(id)` supplies each row's declared config (used
 * for the read-only `tool-fs` flags, which inventory rows do not carry).
 *
 * This module is pure apart from those two remote reads, so tests can call
 * `deriveCapabilities` with fixed documents and rows.
 */
import yaml from 'js-yaml'

/** Capability keys in display order. */
export const CAPABILITY_KEYS = ['read', 'write', 'shell', 'web', 'team', 'delegate']

const TOOL_FS = '@deepseek-ai/dsh-tool-fs'
const TOOL_FS_SEARCH = '@deepseek-ai/dsh-tool-fs-search'
const TOOL_BASH = '@deepseek-ai/dsh-tool-bash'
const TOOL_PWSH = '@deepseek-ai/dsh-tool-pwsh'
const TOOL_WEB = '@deepseek-ai/dsh-tool-web'
const TOOL_CONTROL = '@deepseek-ai/dsh-tool-subagent-control'
const TOOL_SUBAGENT = '@deepseek-ai/dsh-tool-subagent'

/** Keep a `!!js` scalar parseable without executing it. */
const jsExpression = new yaml.Type('tag:yaml.org,2002:js', {
  kind: 'scalar',
  construct: (data) => ({ js: data }),
})
const YAML_SCHEMA = yaml.DEFAULT_SCHEMA.extend([jsExpression])

/** True when a row names `pkg` itself or one of its subpath exports. */
function isModuleNamed(moduleName, pkg) {
  return moduleName === pkg || (typeof moduleName === 'string' && moduleName.startsWith(`${pkg}/`))
}

/**
 * A row is active only when the Loader enabled it and its fiber either is not
 * reported (declared-only inventory) or reached the active state (2).
 */
function isActiveRow(row) {
  return row !== null
    && typeof row === 'object'
    && row.enabled === true
    && (row.fiberState === undefined || row.fiberState === 2)
}

/**
 * Parse a preset's declared plugin rows from `readDocument` content.
 * @param {unknown} text YAML returned by `agentPresets.readDocument(id).content`
 * @returns {unknown[]|undefined} declared rows, or undefined when unreadable
 */
export function parsePresetDocument(text) {
  if (typeof text !== 'string' || text.trim() === '') return undefined
  try {
    const parsed = yaml.load(text, { schema: YAML_SCHEMA })
    return Array.isArray(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

/**
 * A `tool-fs` row writes when any of its write/edit/applyPatch switches is on;
 * DSH defaults all three to enabled, so only an explicit `false` turns one off.
 */
function configAllowsWrite(config) {
  const value = config !== null && typeof config === 'object' && !Array.isArray(config) ? config : {}
  const flag = (entry) => entry !== false
  return flag(value.write) || flag(value.edit) || flag(value.applyPatch)
}

/**
 * Capabilities of one inventory entry.
 * @param {unknown} entry an entry from `agentPresets.compositionInventory()`
 * @param {unknown} documentText the entry's `readDocument` YAML, when available
 * @returns {{read:boolean,write:boolean,shell:boolean,web:boolean,team:boolean,delegate:boolean}|undefined}
 */
export function deriveCapabilities(entry, documentText) {
  if (entry === null || typeof entry !== 'object' || !Array.isArray(entry.rows)) return undefined
  const rows = entry.rows.filter(isActiveRow)
  const has = (pkg) => rows.some((row) => isModuleNamed(row.moduleName, pkg))
  const documentRows = parsePresetDocument(documentText)
  const writable = has(TOOL_FS)
    && Array.isArray(documentRows)
    && documentRows.some((row) => row !== null
      && typeof row === 'object'
      && isModuleNamed(row.name, TOOL_FS)
      && configAllowsWrite(row.config))
  return {
    read: has(TOOL_FS) || has(TOOL_FS_SEARCH),
    write: writable,
    shell: has(TOOL_BASH) || has(TOOL_PWSH),
    web: has(TOOL_WEB),
    team: has(TOOL_CONTROL),
    delegate: has(TOOL_SUBAGENT),
  }
}

/**
 * Build the preset-id -> capabilities map. Entries without rows are skipped.
 * Errors in one `readDocument` call only make that preset's write badge
 * conservative (false); they do not drop the other capabilities.
 * @param {object|undefined} agentPresets the Host agentPresets service
 * @param {unknown[]|undefined} [entries] an already-read composition inventory
 * @returns {Promise<Map<string, object>>}
 */
export async function loadCapabilityMap(agentPresets, entries) {
  const map = new Map()
  if (agentPresets === null || typeof agentPresets !== 'object') return map
  let inventory = entries
  if (inventory === undefined && typeof agentPresets.compositionInventory === 'function') {
    inventory = await agentPresets.compositionInventory()
  }
  if (!Array.isArray(inventory)) return map
  const readDocument = typeof agentPresets.readDocument === 'function'
    ? agentPresets.readDocument.bind(agentPresets)
    : undefined
  await Promise.all(inventory.map(async (entry) => {
    if (entry === null || typeof entry !== 'object' || typeof entry.id !== 'string') return
    if (!Array.isArray(entry.rows)) return
    let documentText
    if (readDocument !== undefined) {
      try {
        const document = await readDocument(entry.id)
        if (document !== null && typeof document === 'object' && typeof document.content === 'string') {
          documentText = document.content
        }
      } catch {
        // A preset without a readable document still exposes the row-derived capabilities.
      }
    }
    const caps = deriveCapabilities(entry, documentText)
    if (caps !== undefined) map.set(entry.id, caps)
  }))
  return map
}
