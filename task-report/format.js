/**
 * Structured final report for a delegated teammate task.
 *
 * The tool, its offline validator, and the Host Session projection all share
 * this module so the accepted shape never diverges from what the panel reads.
 */

/** Allowed final statuses, in display order. */
export const REPORT_STATUSES = ['completed', 'partial', 'blocked', 'failed']

const REPORT_KEYS = ['status', 'summary', 'changes', 'commands', 'evidence', 'blockers', 'unverified']
const COMMAND_KEYS = ['command', 'exit_code', 'output']

const MAX_SUMMARY = 4000
const MAX_ITEM = 1000
const MAX_ITEMS = 50
const MAX_OUTPUT = 2000

/** Trim one required or optional string, capping its length. */
function text(value, field, { required = false, max = MAX_ITEM } = {}) {
  if (value === undefined) {
    if (required) throw new Error(`${field} is required`)
    return undefined
  }
  if (typeof value !== 'string') throw new Error(`${field} must be a string`)
  const trimmed = value.trim()
  if (required && trimmed === '') throw new Error(`${field} must not be empty`)
  if (trimmed.length > max) throw new Error(`${field} is longer than ${max} characters`)
  return trimmed
}

/** Normalize an optional string list, dropping empty entries. */
function stringList(value, field) {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new Error(`${field} must be an array of strings`)
  if (value.length > MAX_ITEMS) throw new Error(`${field} has more than ${MAX_ITEMS} entries`)
  return value.map((entry, index) => {
    if (typeof entry !== 'string') throw new Error(`${field}[${index}] must be a string`)
    return entry.trim()
  }).filter((entry) => entry !== '')
}

/** Normalize the optional command list. */
function commandList(value) {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new Error('commands must be an array of command objects')
  if (value.length > MAX_ITEMS) throw new Error(`commands has more than ${MAX_ITEMS} entries`)
  return value.map((entry, index) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`commands[${index}] must be an object`)
    }
    for (const key of Object.keys(entry)) {
      if (!COMMAND_KEYS.includes(key)) throw new Error(`commands[${index}] has unexpected field ${JSON.stringify(key)}`)
    }
    const command = text(entry.command, `commands[${index}].command`, { required: true })
    if (!Number.isSafeInteger(entry.exit_code) || entry.exit_code < 0) {
      throw new Error(`commands[${index}].exit_code must be a non-negative integer`)
    }
    const output = text(entry.output, `commands[${index}].output`, { max: MAX_OUTPUT })
    return {
      command,
      exit_code: entry.exit_code,
      ...(output === undefined || output === '' ? {} : { output }),
    }
  })
}

/**
 * Validate and normalize a task report. Unknown fields are rejected so a
 * schema-invalid call also stays out of the Session projection.
 * @param {unknown} input raw tool arguments
 * @returns {{status:string,summary:string,changes:string[],commands:object[],evidence:string[],blockers:string[],unverified:string[]}}
 */
export function normalizeTaskReport(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('task report must be an object')
  }
  for (const key of Object.keys(input)) {
    if (!REPORT_KEYS.includes(key)) throw new Error(`unexpected field ${JSON.stringify(key)}`)
  }
  const status = input.status
  if (!REPORT_STATUSES.includes(status)) {
    throw new Error(`status must be one of: ${REPORT_STATUSES.join(', ')}`)
  }
  return {
    status,
    summary: text(input.summary, 'summary', { required: true, max: MAX_SUMMARY }),
    changes: stringList(input.changes, 'changes'),
    commands: commandList(input.commands),
    evidence: stringList(input.evidence, 'evidence'),
    blockers: stringList(input.blockers, 'blockers'),
    unverified: stringList(input.unverified, 'unverified'),
  }
}

/**
 * Render a normalized report as the text a teammate ends its turn with.
 * @param {ReturnType<typeof normalizeTaskReport>} report
 * @param {string|undefined} [role] preset id or role label
 * @returns {string}
 */
export function renderTaskReport(report, role) {
  const lines = [
    `Task report${typeof role === 'string' && role !== '' ? ` (${role})` : ''}`,
    `Status: ${report.status}`,
    `Summary: ${report.summary}`,
  ]
  if (report.changes.length > 0) {
    lines.push('Changes:', ...report.changes.map((entry) => `- ${entry}`))
  }
  if (report.commands.length > 0) {
    lines.push('Commands:', ...report.commands.map((entry) => (
      `- \`${entry.command}\` -> exit ${entry.exit_code}${entry.output === undefined ? '' : ` — ${entry.output.replace(/\s+/g, ' ')}`}`
    )))
  }
  if (report.evidence.length > 0) {
    lines.push('Evidence:', ...report.evidence.map((entry) => `- ${entry}`))
  }
  if (report.blockers.length > 0) {
    lines.push('Blockers:', ...report.blockers.map((entry) => `- ${entry}`))
  }
  if (report.unverified.length > 0) {
    lines.push('Unverified:', ...report.unverified.map((entry) => `- ${entry}`))
  }
  return lines.join('\n')
}
