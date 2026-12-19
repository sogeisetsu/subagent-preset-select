# Upstream draft: show a child's Agent preset in the subagent catalog rows

Discussion draft for `deepseek-ai/deepseek-harness` (Discussions only — the
repository does not accept external pull requests). Not shipped with the bundle;
this file is repository-internal.

> Submitted 2026-12-12 to Ideas: https://github.com/deepseek-ai/deepseek-harness/discussions/15411

> **Status 2026-12-13 (DSH 0.3.0-rc.1):** the catalog popup and its footer slot
> described below were removed in 0.2.2-rc.3 — the subagent entry moved into the
> Session panel. The gap is the same, in a new place: the panel's subagent rows
> (`sessionPanelActivities`, activity `subagents`) still show no preset, and a
> bundle can only add a hover-card line through
> `conversation.session.panel.activity.item.details` (keyed by the activity id),
> because the row's `text` is composed by the shipped package. Our current
> workaround registers its own section instead — see
> `docs/Knowledge/dsh-session-panel-activities.md`.
>
> **Status 2026-12-19 (DSH 0.3.0-rc.4):** the inline ask is still open — the
> row's `text` is still rendered directly with no slot. The bundle now uses that
> hover-card slot for the `subagents` key (unoccupied by the shipped package) so
> each subagent row's hover card names its preset, beside its own preset section.

## Summary

A root Session's header renders a subagent catalog popup
(`@deepseek-ai/dsh-client-ui-subagent`). Each row names the child and its
activity, tokens, and duration, but not the **Agent preset the child was started
with** — the fact that matters most when a parent composes children with
different presets.

## Current state (DSH 0.2.2-rc.5)

- The child's preset is a Session projection: `agentPreset`
  (`@deepseek-ai/dsh-agent-preset-registry`).
- The session header label shows it for the Session being viewed
  (`AgentPresetLabel`, an entry of `conversation.session.header.actions`).
- The catalog popup's rows are hard-coded markup in
  `dsh-client-ui-subagent/src/client/SubagentHeaderLineage.tsx`: `label /
  secondaryLabel / token / duration`, no `renderSlot` per row.
- The popup's only extension point is
  `conversation.session.header.actions.subagent.footer`, rendered once below the
  whole tree.

A bundle therefore cannot put the preset on the row itself. The workaround
(`dsh-subagent-preset-select`) fills the footer with one line per preset
(`<preset id> ×<count>` followed by that group's child labels); it works, but it
still repeats the tree's names and cannot label nested levels in place.

## Proposal (either is enough)

1. **Data**: include the child's preset in the `subagentCatalog` projection entry
   (`{ id, mode, activity, label, name, agentPreset }`) or let the row read the
   child's `agentPreset` projection, and render it in the row's secondary line
   (`label · mode · preset`). This needs no new slot and fixes every consumer.
2. **Extension point**: add a per-row slot such as
   `conversation.session.header.actions.subagent.row` (scope `session`, injected
   with `childSessionId`) so bundles can decorate one row without replacing the
   tree.

Option 1 is the smaller change and keeps the popup's layout under the shipped
package's control.

## Evidence

- Slot catalog (`@deepseek-ai/dsh-cordis-client-runner` slot catalog): the only
  subagent-related extension is `conversation.session.header.actions.subagent.footer`
  ("Content below the root Session's subagent tree").
- `SubagentHeaderLineage.tsx`: `CatalogRows` builds each row from
  `entry.label || summary.title`, `entry.mode`, `entry.activity`,
  `projectionValues.tokenUsage`, and `subagentTiming`; no slot call.
- Sessions record `agentPreset` per child (visible in session headers and in the
  Session projection), so the data is already available client-side.

## AI-assistance disclosure

Drafted with AI assistance while building the bundle named above; the analysis
was done against the installed 0.2.2-rc.5 sources. No local paths, session ids, or
credentials are included.
