/**
 * Host half of the subagent preset label unit.
 *
 * A bundle package serves its browser artifact from a Loader row named after the
 * package itself (`dsh.client` + `exports["./client"]`), so this row mounts that
 * half. The browser half groups child Sessions by their recorded `agentPreset`;
 * to report each child's real state it needs to know how the child's latest turn
 * ended. DSH's summary projections expose `subagentTiming.lastTurnCompleted`
 * only (a boolean), not the `turn/end` reason. This Host half registers one
 * small client-visible summary projection that keeps the real outcome:
 * `{ outcome, endedAt }` after the Session's own fork boundary, or `null`
 * before its first closed turn.
 *
 * The fork-inherited prefix length is kept in the state so an ancestor's
 * `turn/end` never sets a child's outcome; the wire view drops it.
 */
import { z } from 'zod'

/** Projection key the browser half reads from Session summary values. */
export const TURN_OUTCOME_KEY = 'presetSelectTurnOutcome'

const OUTCOMES = ['completed', 'aborted', 'blocked', 'error', 'other']

const turnOutcomeSchema = z.object({
  outcome: z.enum(OUTCOMES),
  endedAt: z.number().int().nonnegative(),
}).strict()

const stateSchema = z.object({
  inherited: z.number().int().nonnegative(),
  last: turnOutcomeSchema.nullable(),
}).strict()

/** Keep the known DSH turn-end kinds and fold future kinds into `other`. */
const outcomeOf = (kind) => (typeof kind === 'string' && OUTCOMES.includes(kind) ? kind : 'other')

/** The projection service must exist before a summary projection can register. */
export const inject = ['sessionProjections']

/**
 * Register the summary projection; the registration lives with this plugin's
 * fiber, so unloading the bundle removes the key.
 * @param {object} ctx - Host plugin context carrying `sessionProjections`.
 */
export async function apply(ctx) {
  await ctx.sessionProjections.register({
    key: TURN_OUTCOME_KEY,
    stateVersion: 1,
    stateSchema,
    init: (_header, inheritedEventCount) => ({ inherited: inheritedEventCount, last: null }),
    apply: (state, event) => {
      if (event.seq < state.inherited) return state
      if (event.type !== 'turn/end') return state
      const last = { outcome: outcomeOf(event.data.reason.kind), endedAt: event.time }
      return { ...state, last }
    },
    wire: {
      viewSchema: turnOutcomeSchema.nullable(),
      view: (state) => state.last,
      summary: true,
    },
  })
}
