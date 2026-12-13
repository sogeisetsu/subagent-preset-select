# The subagent catalog popup (parent session header)

Recorded 2026-12-01 on DSH 0.2.2-rc.5 Desktop.

**Superseded (2026-12-13).** The popup and its footer slot were removed in DSH
0.2.2-rc.3, when the header's subagent entry moved into the Session panel
(`docs/upgrade-guide/v0.2.2-rc.3/session-panel-entries`). Everything below still
describes the projection shapes correctly, but the slot no longer exists: today's
extension point is the Session panel activity API —
[`dsh-session-panel-activities.md`](dsh-session-panel-activities.md). A footer
registration on 0.2.2-rc.3+ is inert (no error, nothing renders).

## What it is

The parent Session's header shows `N 个子智能体`; hovering it opens a popup with
one row per **direct** child. Those rows are rendered by the shipped
`@deepseek-ai/dsh-client-ui-subagent` (`SubagentHeaderLineage.tsx`): status dot,
`label`, `name`, token count, duration. The markup is hard-coded — **no per-row
slot**.

## The one extension point

`conversation.session.header.actions.subagent.footer` — a `list` slot, scope
`session`, purpose "Content below the root Session's subagent tree". It renders
inside the popup, below the tree, and only while it has a contributor. Live slot
inspection (`cordis_inspect_list` → client `Slots.listSubTree`) shows it as the
only child slot of `conversation.session.header.actions`.

## Data the footer can read

- Parent: `state.projectionsBySession[parentSessionId].values.subagentCatalog` —
  a **plain array** of `{ id, createdAt, mode, label?, name? }` (the shipped
  TeamBoard footer counts it with `.length`; it is not a `{ entries }` object).
- Child: `state.byId[childId].projectionValues.agentPreset` — the preset id the
  child was started with, or `null` when it records none.
- Child session title: `state.byId[childId].title` (the shipped row uses
  `entry.label || summary?.title`, so the label is the display text).

Slot props are `{ sessionId, useSessions }`; `useSessions` is a selector hook over
the client store.

## Consequences

- A bundle can only label children in the footer; a preset **on the row** needs an
  upstream change (data in the projection or a per-row slot). Draft:
  `docs/upstream/subagent-catalog-row-preset.md`.
- `label` is the `description` argument passed to `subagent`; `name` is the
  addressing id used by `send_message` / `list_agents` (defaults to `agent-1`, …).
  They are not translations of each other.
- The child's own conversation header already shows its preset via the shipped
  `AgentPresetLabel`, so the footer is for scanning a team at a glance.

## Evidence

- Our `preset-label/client.js` reads exactly these two projections and fills the
  footer; a user-verified screenshot shows `worker ×1 …` / `reader ×1 …` lines.
- `cordis_inspect_query`'s optional `input` is not forwarded in this harness, so
  call `Slots.listSubTree` without a root and read the printed tree.
