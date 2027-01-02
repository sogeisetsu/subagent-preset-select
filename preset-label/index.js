/**
 * Host half of the subagent preset label unit.
 *
 * A bundle package serves its browser artifact from a Loader row named after the
 * package itself (`dsh.client` + `exports["./client"]`), so this row mounts that
 * half. The browser half groups child Sessions by their recorded `agentPreset`;
 * to report each child's real state it needs to know how the child's latest turn
 * ended. DSH's summary projections expose `subagentTiming.lastTurnCompleted`
 * only (a boolean), not the `turn/end` reason. This Host half registers the
 * small client-visible summary projections the panel reads:
 *
 * - `presetSelectTurnOutcome`: `{ outcome, endedAt }` after the Session's own
 *   fork boundary, or `null` before its first closed turn.
 * - `presetSelectTaskReport`: the latest valid `task_report` call in this
 *   Session (the normalized report plus `at` and the `turn` it was submitted
 *   in), read straight from the tool-call event so no second copy of the
 *   report is stored.
 * - `presetSelectTaskReportTool`: whether the Session's latest request header
 *   exposes the `task_report` tool, so the panel can tell a teammate that never
 *   reported from a preset that never had the tool.
 * - `presetSelectCapabilities`: the active capability flags of this Session's
 *   preset, derived from the live composition rows and declared `tool-fs`
 *   flags, or `null` when the preset or its inventory is unavailable.
 *
 * The fork-inherited prefix length is kept in each state so an ancestor's
 * events never become a child's outcome or report; wire views drop it.
 *
 * The capability projection is registered after activation (composition
 * inventory waits for the Loader to settle) and stays optional: a Host without
 * `agentPresets` still gets the outcome and report projections.
 */
import { z } from 'zod'
import { loadCapabilityMap } from '../capabilities/index.js'
import { REPORT_STATUSES, normalizeTaskReport } from '../task-report/format.js'

/** Projection key the browser half reads from Session summary values. */
export const TURN_OUTCOME_KEY = 'presetSelectTurnOutcome'
/** Latest valid teammate task report, exposed to the panel. */
export const TASK_REPORT_KEY = 'presetSelectTaskReport'
/** Whether the Session's latest request header exposes `task_report`. */
export const TASK_REPORT_TOOL_KEY = 'presetSelectTaskReportTool'
/** Capability flags of the Session's preset, exposed to the panel. */
export const CAPABILITIES_KEY = 'presetSelectCapabilities'

const OUTCOMES = ['completed', 'aborted', 'blocked', 'error', 'other']

const turnOutcomeSchema = z.object({
  outcome: z.enum(OUTCOMES),
  endedAt: z.number().int().nonnegative(),
  turn: z.number().int().nonnegative().nullable(),
}).strict()

const turnOutcomeStateSchema = z.object({
  inherited: z.number().int().nonnegative(),
  last: turnOutcomeSchema.nullable(),
}).strict()

const taskReportCommandSchema = z.object({
  command: z.string(),
  exit_code: z.number().int().nonnegative(),
  output: z.string().optional(),
}).strict()

const taskReportViewSchema = z.object({
  status: z.enum(REPORT_STATUSES),
  summary: z.string(),
  changes: z.array(z.string()),
  commands: z.array(taskReportCommandSchema),
  evidence: z.array(z.string()),
  blockers: z.array(z.string()),
  unverified: z.array(z.string()),
  at: z.number().int().nonnegative(),
  turn: z.number().int().nonnegative().nullable(),
}).strict()

const taskReportStateSchema = z.object({
  inherited: z.number().int().nonnegative(),
  last: taskReportViewSchema.nullable(),
}).strict()

const taskReportToolSchema = z.boolean().nullable()

const taskReportToolStateSchema = z.object({
  inherited: z.number().int().nonnegative(),
  hasTool: z.boolean().nullable(),
}).strict()

const capabilitySchema = z.object({
  read: z.boolean(),
  write: z.boolean(),
  shell: z.boolean(),
  web: z.boolean(),
  team: z.boolean(),
  delegate: z.boolean(),
}).strict()

const capabilityStateSchema = z.object({
  inherited: z.number().int().nonnegative(),
  preset: z.string().nullable(),
  capabilities: capabilitySchema.nullable(),
}).strict()

/** Keep the known DSH turn-end kinds and fold future kinds into `other`. */
const outcomeOf = (kind) => (typeof kind === 'string' && OUTCOMES.includes(kind) ? kind : 'other')

/** Read a non-negative integer event time, falling back to 0. */
function eventTime(event) {
  return typeof event?.time === 'number' && Number.isSafeInteger(event.time) && event.time >= 0 ? event.time : 0
}

/** Read the event's turn number, or null when it is absent or invalid. */
function eventTurn(event) {
  const turn = event?.data?.turn
  return typeof turn === 'number' && Number.isSafeInteger(turn) && turn >= 0 ? turn : null
}

/** Whether a request header's tool list contains `task_report`, or null if unreadable. */
function headerHasTaskReport(tools) {
  if (!Array.isArray(tools)) return null
  return tools.some((tool) => (
    typeof tool === 'string'
      ? tool === 'task_report'
      : tool !== null && typeof tool === 'object' && tool.name === 'task_report'
  ))
}

/** The projection service must exist before a summary projection can register. */
export const inject = ['sessionProjections']

/**
 * Build the turn-outcome projection definition.
 * @returns {object} a `sessionProjections.register()` definition
 */
export function turnOutcomeProjection() {
  return {
    key: TURN_OUTCOME_KEY,
    stateVersion: 2,
    stateSchema: turnOutcomeStateSchema,
    init: (_header, inheritedEventCount) => ({ inherited: inheritedEventCount, last: null }),
    apply: (state, event) => {
      if (event.seq < state.inherited) return state
      if (event.type !== 'turn/end') return state
      const last = {
        outcome: outcomeOf(event.data.reason.kind),
        endedAt: event.time,
        turn: eventTurn(event),
      }
      return { ...state, last }
    },
    wire: {
      viewSchema: turnOutcomeSchema.nullable(),
      view: (state) => state.last,
      summary: true,
    },
  }
}

/**
 * Build the task-report projection definition. It records only valid
 * `task_report` tool calls, so a malformed call that the tool would reject
 * never shows up as the Session's report.
 * @returns {object} a `sessionProjections.register()` definition
 */
export function taskReportProjection() {
  return {
    key: TASK_REPORT_KEY,
    stateVersion: 2,
    stateSchema: taskReportStateSchema,
    init: (_header, inheritedEventCount) => ({ inherited: inheritedEventCount, last: null }),
    apply: (state, event) => {
      if (event.seq < state.inherited) return state
      if (event.type !== 'tool/call') return state
      const data = event.data
      if (data === null || typeof data !== 'object' || data.name !== 'task_report') return state
      let raw
      try {
        raw = typeof data.arguments === 'string' ? JSON.parse(data.arguments) : data.arguments
      } catch {
        return state
      }
      let report
      try {
        report = normalizeTaskReport(raw)
      } catch {
        return state
      }
      return {
        ...state,
        last: { ...report, at: eventTime(event), turn: eventTurn(event) },
      }
    },
    wire: {
      viewSchema: taskReportViewSchema.nullable(),
      view: (state) => state.last,
      summary: true,
    },
  }
}

/**
 * Track whether the Session's latest request header exposes `task_report`.
 * The Session panel uses this to show a missing report only for teammate
 * Sessions that could have submitted one.
 * @returns {object} a `sessionProjections.register()` definition
 */
export function taskReportToolProjection() {
  return {
    key: TASK_REPORT_TOOL_KEY,
    stateVersion: 1,
    stateSchema: taskReportToolStateSchema,
    init: (_header, inheritedEventCount) => ({ inherited: inheritedEventCount, hasTool: null }),
    apply: (state, event) => {
      if (event.seq < state.inherited) return state
      if (event.type !== 'request/header') return state
      const hasTool = headerHasTaskReport(event.data?.header?.tools)
      if (hasTool === null || hasTool === state.hasTool) return state
      return { ...state, hasTool }
    },
    wire: {
      viewSchema: taskReportToolSchema,
      view: (state) => state.hasTool,
      summary: true,
    },
  }
}

/**
 * Build the capability projection definition for one capability map.
 * @param {Map<string, object>} capabilities preset id -> capability flags
 * @returns {object} a `sessionProjections.register()` definition
 */
export function capabilityProjection(capabilities) {
  const lookup = (preset) => (typeof preset === 'string' && capabilities instanceof Map
    ? capabilities.get(preset) ?? null
    : null)
  return {
    key: CAPABILITIES_KEY,
    stateVersion: 1,
    stateSchema: capabilityStateSchema,
    init: (header, inheritedEventCount) => {
      const preset = header !== null
        && typeof header === 'object'
        && typeof header.agentPreset === 'string'
        ? header.agentPreset
        : null
      return { inherited: inheritedEventCount, preset, capabilities: lookup(preset) }
    },
    apply: (state, event) => {
      if (event.seq < state.inherited) return state
      if (event.type !== 'agent-preset/selected') return state
      const preset = event.data !== null
        && typeof event.data === 'object'
        && typeof event.data.agentPreset === 'string'
        ? event.data.agentPreset
        : null
      if (preset === state.preset) return state
      return { ...state, preset, capabilities: lookup(preset) }
    },
    wire: {
      viewSchema: capabilitySchema.nullable(),
      view: (state) => state.capabilities,
      summary: true,
    },
  }
}

/**
 * Register the projections. The capability map is loaded after activation
 * because `compositionInventory()` waits for the Loader to settle; a failure
 * still leaves the outcome/report projections and the client-side null path.
 * @param {object} ctx - Host plugin context carrying `sessionProjections`
 */
export async function apply(ctx) {
  await ctx.sessionProjections.register(turnOutcomeProjection())
  await ctx.sessionProjections.register(taskReportProjection())
  await ctx.sessionProjections.register(taskReportToolProjection())
  const lifecycle = { active: true }
  const setupCapabilities = async () => {
    let capabilities = new Map()
    const service = typeof ctx.get === 'function' ? ctx.get('agentPresets') : undefined
    if (service !== undefined) {
      try {
        capabilities = await loadCapabilityMap(service)
      } catch {
        capabilities = new Map()
      }
    }
    if (!lifecycle.active) return
    await ctx.sessionProjections.register(capabilityProjection(capabilities))
  }
  if (typeof ctx.effect === 'function') {
    ctx.effect(() => {
      const timer = setTimeout(() => {
        if (!lifecycle.active) return
        void setupCapabilities().catch(() => {})
      }, 0)
      if (timer !== null && typeof timer === 'object' && typeof timer.unref === 'function') timer.unref()
      return () => {
        lifecycle.active = false
        clearTimeout(timer)
      }
    }, 'subagent-preset-select: preset capability projection')
  }
}
