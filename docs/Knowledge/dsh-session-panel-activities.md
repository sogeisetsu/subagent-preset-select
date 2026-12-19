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
