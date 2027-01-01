/**
 * The teammate-facing `task_report` tool.
 *
 * Every teammate preset mounts this row so a child ends with a predictable,
 * structured report instead of an unstructured paragraph. The tool validates
 * and formats; the Session projection in `preset-label/index.js` reads the same
 * shape straight from `tool/call` events, so the panel can show the last report
 * without any extra storage.
 *
 * The definition is a plain object (no DSH imports), matching `pool/tool.js`.
 */
import { normalizeTaskReport, renderTaskReport } from './format.js'

/** Host services this plugin needs before `apply` runs. */
export const inject = ['tools']

const PARAMETERS = {
  type: 'object',
  properties: {
    status: {
      type: 'string',
      enum: ['completed', 'partial', 'blocked', 'failed'],
      description: 'completed: the task is done; partial: some work remains; blocked: cannot proceed; failed: the attempt failed.',
    },
    summary: {
      type: 'string',
      description: 'Concise outcome: what you did and what the result is. Not just a restatement of the request.',
    },
    changes: {
      type: 'array',
      items: { type: 'string' },
      description: 'Files created or modified, each with a short description; omit or [] when nothing changed.',
    },
    commands: {
      type: 'array',
      description: 'Commands you actually ran, with their real exit codes and a short output excerpt.',
      items: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Exact command line.' },
          exit_code: { type: 'integer', description: 'Process exit code (0 on success).' },
          output: { type: 'string', description: 'Short decisive output excerpt.' },
        },
        required: ['command', 'exit_code'],
        additionalProperties: false,
      },
    },
    evidence: {
      type: 'array',
      items: { type: 'string' },
      description: 'Concrete evidence: file paths with lines, URLs, test names, observed values.',
    },
    blockers: {
      type: 'array',
      items: { type: 'string' },
      description: 'What stopped you, when not completed.',
    },
    unverified: {
      type: 'array',
      items: { type: 'string' },
      description: 'Claims you could not check, or checks you could not run.',
    },
  },
  required: ['status', 'summary'],
  additionalProperties: false,
}

const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: ['completed', 'partial', 'blocked', 'failed'] },
    summary: { type: 'string' },
    changes: { type: 'array', items: { type: 'string' } },
    commands: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          command: { type: 'string' },
          exit_code: { type: 'integer' },
          output: { type: 'string' },
        },
        required: ['command', 'exit_code'],
        additionalProperties: false,
      },
    },
    evidence: { type: 'array', items: { type: 'string' } },
    blockers: { type: 'array', items: { type: 'string' } },
    unverified: { type: 'array', items: { type: 'string' } },
    message: { type: 'string' },
  },
  required: ['status', 'summary', 'changes', 'commands', 'evidence', 'blockers', 'unverified', 'message'],
  additionalProperties: false,
}

const DESCRIPTION = [
  'Submit your final structured report for this delegated task.',
  'Call this exactly once before you finish, after doing the work. Provide the real status and evidence: what you changed, the commands you ran with their exit codes, what you observed, what is blocked, and what you could not verify.',
  'The tool returns a formatted report, but the lead sees only your final answer, not this tool output. End your turn with that report as your final answer so the lead receives the same structured facts; do not pad it with extra claims.',
  'Use status "completed" only when the assigned task is done, "partial" when some work remains, "blocked" when you cannot proceed, and "failed" when the attempt failed.',
].join(' ')

/**
 * @param {{ tools: { register(definition: object): () => void } }} ctx host context
 * @param {{ role?: unknown }} [config] row config with the preset's role label
 */
export function apply(ctx, config = {}) {
  const role = typeof config.role === 'string' && config.role !== '' ? config.role : undefined
  const definition = {
    name: 'task_report',
    description: DESCRIPTION,
    parameters: PARAMETERS,
    output: {
      schema: OUTPUT_SCHEMA,
      render(_args, value) {
        return [{ type: 'text', text: value.message }]
      },
    },
    execute(args) {
      const report = normalizeTaskReport(args)
      return { ...report, message: renderTaskReport(report, role) }
    },
  }
  ctx.effect(() => {
    const dispose = ctx.tools.register(definition)
    return () => {
      if (typeof dispose === 'function') dispose()
    }
  }, 'subagent-preset-select: task_report tool')
}
