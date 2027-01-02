# The Session panel activity API (where the subagent popup went)

Recorded 2026-12-13 on DSH 0.3.0-rc.1 Desktop. The popup this repository used to
extend no longer exists — see the "Superseded" note in
[`dsh-subagent-catalog-ui.md`](dsh-subagent-catalog-ui.md).

## What replaced it

DSH 0.2.2-rc.3 moved the header's background-jobs, subagent and forge entries into
the Session panel opened by the header toggle
(`docs/upgrade-guide/v0.2.2-rc.3/session-panel-entries`). The subagent catalog
popup and its footer slot `conversation.session.header.actions.subagent.footer`
were removed with it: on 0.3.0-rc.1 the shipped client bundles contain no such
string, so a registration on that slot is inert — no error, nothing renders.

## The extension point now

`ctx.sessionPanelActivities.register(activity)`, a client service provided by
`@deepseek-ai/dsh-client-ui-session-panel`:

```js
scope.sessionPanelActivities.register({
  id: 'subagent-presets',   // panel section id, and the key of the item slots
  order: 210,               // the shipped subagents activity is 200
  showOnIsland: false,      // keep it out of the header activity island
  title: () => '…',         // called while rendering
  observe: (sessionId) => ({ getSnapshot, subscribe }),  // ObservableSnapshot
})
```

Items are `{ id, status, text, time?, details?, action?, weight? }`. A row renders
`text` only; `details.description` lines go to the row's hover card, and
`time: null` suppresses the trailing time. An activity with no items renders no
section at all. Per-item React slots exist under
`conversation.session.panel.activity.item.{status,details,content,actions}`, keyed
by the activity id.

Recorded 2026-12-19 on DSH 0.3.0-rc.4: the shipped `ActivitySection` renders
`item.text` directly with no slot, and the shipped `subagentActivities` composes
that text from the catalog entry label / Session title, so an inline preset
still needs an upstream change. The `item.details` slot's key domain is open and
the shipped packages occupy only `background-jobs`, leaving `subagents` free for
this bundle: its owner prop `itemId` is the child Session id for a subagent row,
the component also receives the session-scoped standard props (`useSessions`,
`sessionId`, ...), and `t` when the registration passes a registered locale
namespace as `locale`. `preset-label/client.js` uses that slot to put the child's
`agentPreset` in each subagent row's hover card.

## Evidence

- `.../dsh-client-ui-session-panel/src/client/activities.ts` — the contract, plus
  the per-Session snapshot caching an `observe` implementation must respect.
- `.../dsh-client-ui-subagent/src/client/index.ts` — registers the `subagents`
  activity (order 200), the closest working example.
- `.../dsh-client-ui-session-panel/src/client/ActivitySection.tsx` — the row
  markup: only `item.details`/`item.status`/`item.content`/`item.actions` have
  slots; `item.text` is rendered directly.
- Live `Slots.listSubTree` (`conversation.session.panel.activity.item.details`):
  key domain "already taken: `background-jobs`"; `subagents` is not occupied.
- `.../dsh-client-ui-jobs/src/client/index.ts` + `JobActivityViews.tsx` — the
  shipped example of a keyed `item.details` registration and component props.
- `scripts/validate-client.cjs` mounts our artifact against a stub context and
  asserts the contract offline.

## Activity status is rendered by the panel (0.4.0-rc.1, unchanged on 0.4.0-rc.2)

Recorded 2026-12-27 from the installed `dsh-client-ui-session-panel/lib/client.js`
and `dsh-client-ui-session-status` sources:

- Re-checked 2026-12-29 on 0.4.0-rc.2: `activities.ts`, `slots.ts` and the shipped
  `subagents` activity are unchanged; `ui-subagent` still occupies only
  `item.actions`/`item.icon`, so the `details` slot keyed `subagents` remains free.
- Item `status` is one of `running`, `attention`, `waiting`, `done`, `failed`,
  `canceled`, `inactive`; icons differ and the default label is
  `activity.status.<status>` (`inactive` = 「未运行」 / “Not running”). A custom
  `details.statusText` overrides that label, `details.title` overrides the hover
  title, and `details.description` is an array of lines. Hard-coding `inactive`
  for a group whose children are running is what showed「未运行」under running
  subagents.
- Live state for a child: `ctx.uiSession.sessionStatus.getSnapshot()` (inject
  `uiSession` and the colon service key `uiSession:sessionStatus`) is a Map keyed
  by session id with `{ running, pendingInteraction, completionUnread,
  completionFailed }`. Timing/completion comes from the child summary's
  `projectionValues.subagentTiming` (`active.since`, `lastTurnCompleted` boolean,
  `lastTurnEndedAt`). `lastTurnCompleted` only says whether the last turn ended
  `completed`; it cannot distinguish an error from an abort/block, and
  `completionFailed` is gated by unread.
- To distinguish failure from interruption, register a client-visible
  `sessionProjections` unit in the package-root Host half:
  `register({ key, stateVersion, stateSchema: z.object(...), apply, wire: {
  viewSchema, view, summary: true } })` (needs `zod`). `summaryKeys()`
  automatically includes every registered key whose wire summary is not false,
  so the value arrives in each list summary's `projectionValues[key]`. Ignore
  events with `seq < inheritedEventCount` for forked Sessions. Our key is
  `presetSelectTurnOutcome` (`{ outcome, endedAt }`; outcome `completed` /
  `aborted` / `blocked` / `error` / `other`).
- The shipped `subagentActivities` still maps any non-running non-completed
  child to `inactive` (「未运行」) in its own section; that is upstream behavior,
  not this bundle's custom section.
- Evidence: installed `dsh-client-ui-session-panel/lib/client.js`
  (`STATUS_LABEL_KEY`, `ActivityStatusIcon`, `buildHoverDetails`),
  `dsh-client-ui-session-status/lib/index.js` (`uiSession:sessionStatus`),
  `dsh-session-projection/src/index.ts` (`summaryKeys`, `register`),
  `preset-label/index.js`, `scripts/validate-client.cjs`.

## Task report and capability projections (2027-01-01; report details/freshness 2027-01-02)

- `preset-label/index.js` registers four summary projections:
  - `presetSelectTurnOutcome`: state `{ inherited, last }` (`stateVersion: 2`);
    on `turn/end`, `last = { outcome, endedAt, turn }` where `turn` comes from
    `data.turn` and is `null` when absent. Outcomes are `completed` / `aborted` /
    `blocked` / `error` / `other`.
  - `presetSelectTaskReport`: state `{ inherited, last }` (`stateVersion: 2`);
    on `tool/call` with `data.name === 'task_report'` it parses `data.arguments`
    (JSON string) with `normalizeTaskReport` and keeps the latest valid full
    report plus `at` and `turn`. Inherited calls before the fork boundary and
    malformed calls are ignored. The tool has no other failure mode, so a
    schema-valid call is a successful report.
  - `presetSelectTaskReportTool`: state `{ inherited, hasTool }`
    (`stateVersion: 1`); on `request/header` it records whether
    `data.header.tools` contains `task_report` (a string or an object with
    `name`). `null` until a live header is seen.
  - `presetSelectCapabilities`: state `{ inherited, preset, capabilities }`
    (`stateVersion: 1`), initialized from `header.agentPreset` and updated on
    `agent-preset/selected`; the wire view is the capability object or `null`.
    The preset-id map is fixed when the projection registers after activation.
- The browser half reads `projectionValues.presetSelectCapabilities` to add a
  `Capabilities: ...` line above the children in a group's hover card, and
  `projectionValues.presetSelectTaskReport` for a compact `Report:` block
  (status line with stale/missing markers plus a summary capped at 100 chars,
  collapsed whitespace, two-line CSS clamp). The `subagents` row hover slot
  renders the capability badges and that block under `Preset: ...`; full report
  details are never rendered into the hover card. Reason: shipped compact
  `HoverCard` (`.KGxpjW_card`, 0.4.0-rc.2) is 244px wide, positioned with CSS
  anchor positioning and has no `max-height` / `overflow-y`, while
  `PanelDetails` only line-clamps `details.description`, not the slot `body`.
  Unbounded report details overflow the viewport with no scrollbar. A report
  is stale when both the report and turn outcome carry
  turn numbers and `report.turn < outcome.turn`; a report is missing when
  `hasTool === true`, a turn ended, and no report exists. Unknown turn numbers
  never mark a report stale; `hasTool` absent/false never shows a missing marker.
- Live event shapes used by the projections (Desktop 0.4.0-rc.2): `tool/call`
  is `{ type, seq, time, data: { turn, step, callId, name, arguments } }` with
  `arguments` a JSON string; `turn/end` carries `{ turn, reason: { kind } }`;
  `request/header` exposes tools as `{ name, ... }` objects under
  `data.header.tools`; the session header carries top-level `agentPreset`.
- Evidence: `preset-label/index.js`, `preset-label/client.js`,
  `scripts/validate-client.cjs` (projection state/view/schema, turn tracking,
  tool availability, capability switching, compact report rendering with
  truncated summary and clamp/scroll fallback, and stale / missing markers in
  en and zh).
