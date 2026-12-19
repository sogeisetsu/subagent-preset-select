/**
 * Browser artifact of the subagent preset label unit.
 *
 * Where the preset is shown and why:
 * - A Session's own Agent preset is already named in its conversation header by
 *   the shipped `@deepseek-ai/dsh-client-ui-agent-preset` entry, so a child
 *   opened in the main view needs nothing from this bundle.
 * - The place the user looks while the parent stays on screen is the **Session
 *   panel**, the list the header toggle opens. It replaced the header's subagent
 *   catalog popup and that popup's footer slot
 *   (`conversation.session.header.actions.subagent.footer`) in DSH 0.2.2-rc.3
 *   (`docs/upgrade-guide/v0.2.2-rc.3/session-panel-entries`), so a footer
 *   registration is silently dead on every later release: the slot no longer
 *   exists, nothing throws, and the preset line never renders.
 * - This module therefore registers its own activity on the shipped
 *   `sessionPanelActivities` service and shows one row per preset:
 *   `<preset id> ×<count>`, with the labels of the children running it in the
 *   row's hover card (the panel owns row markup, so a row carries one line and
 *   the rest moves into its details card).
 * - The row text of the shipped `subagents` activity is composed by that
 *   package and has no slot, so this module also fills the shipped per-row
 *   hover-card body slot for the `subagents` activity (keyed by the activity
 *   id, owner prop `itemId` = the child Session id): hovering one subagent row
 *   names the preset that child recorded. The slot is unoccupied by the
 *   shipped package, so the registration is additive and replaces no UI.
 * - Reporting nothing is a valid state: a preset section with no rows renders
 *   nothing at all, so the panel looks exactly as shipped until a child records
 *   a preset.
 *
 * Data comes from two Session projections the Host already computes: every
 * Session's `subagentCatalog` (its children and their labels, traversed across
 * all reachable descendants) and each child's `agentPreset`. Subscribing to the
 * panel triggers one refresh of the parent's projections, so a first open may
 * briefly render nothing and fill in on the next state update.
 */
window.__ModuleLoader__.load({
  id: 'dsh-subagent-preset-select',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    /** Activity id; it is also the panel section id and the item key scope. */
    const ACTIVITY_ID = 'subagent-presets'
    /** Section order: directly after the shipped subagents activity (200). */
    const SECTION_ORDER = 210
    /** Section title, resolved through the client locale fallback chain. */
    const SECTION_TITLE = { en: 'Subagent presets', zh: '子智能体预设' }
    /** Shipped subagents activity id; also the keyed slot entry for its rows. */
    const SUBAGENTS_ACTIVITY_ID = 'subagents'
    /** Shipped slot for one activity item's custom hover-card body. */
    const ROW_DETAILS_SLOT = 'conversation.session.panel.activity.item.details'
    /** Locale namespace of the hover-card copy passed to the slot seat. */
    const HOVER_NS = 'subagent-preset-select'
    /** Hover-card line naming one subagent row's preset. */
    const HOVER_PRESET_KEY = 'hover.preset'
    /** English and Chinese dictionaries for the hover-card line. */
    const HOVER_DICTS = {
      en: { [HOVER_PRESET_KEY]: 'Preset: {preset}' },
      zh: { [HOVER_PRESET_KEY]: '预设：{preset}' },
    }
    /** Separator between two child labels inside one preset group. */
    const JOIN = '\u3001'
    /** Multiplication sign of the `×<count>` heading. */
    const TIMES = '\u00d7'
    /** Shared empty result: an activity with no rows renders no section. */
    const EMPTY = Object.freeze([])

    /**
     * Display label for one catalog entry, mirroring the shipped
     * `describeCatalogEntry`: `label`, then the Session title, then the entry
     * name for continuable/external entries or the id for the other modes.
     * @param {object} entry - `subagentCatalog` entry.
     * @param {object|undefined} summary - Session summary for the entry.
     * @returns {string|undefined} display label, if any.
     */
    function labelFor(entry, summary) {
      const description = entry.label || summary?.title
      const name = entry.mode === 'continuable' || entry.mode === 'external'
        ? (entry.name ?? entry.id)
        : entry.id
      return description || name
    }

    /**
     * Group one Session's reachable descendants by the preset each child
     * recorded. The traversal is pre-order and cycle-safe; an `external` entry
     * is neither counted nor descended into.
     * @param {object} list - `ctx.sessions.list` snapshot.
     * @param {string} sessionId - parent Session id.
     * @returns {readonly object[]} one activity item per preset, in first-seen order.
     */
    function itemsFor(list, sessionId) {
      /** Preset id -> child labels, in the order the children were found. */
      const groups = new Map()
      const visited = new Set([sessionId])
      const visit = (parentId) => {
        const entries = list.projectionsBySession[parentId]?.values?.subagentCatalog
        if (!Array.isArray(entries)) return
        for (const entry of entries) {
          if (entry === null || entry === undefined) continue
          if (entry.mode === 'external') continue
          if (visited.has(entry.id)) continue
          visited.add(entry.id)
          const summary = list.byId[entry.id]
          const preset = summary?.projectionValues?.agentPreset
          if (typeof preset === 'string' && preset !== '') {
            const label = labelFor(entry, summary)
            if (typeof label === 'string' && label !== '') {
              const labels = groups.get(preset)
              if (labels === undefined) groups.set(preset, [label])
              else labels.push(label)
            }
          }
          // A child that records no preset is skipped as a row, but its own
          // descendants still belong to this catalog.
          visit(entry.id)
        }
      }
      visit(sessionId)
      if (groups.size === 0) return EMPTY
      const items = []
      for (const [preset, labels] of groups) {
        items.push({
          id: preset,
          // Presets are configuration, not work in progress, so they show no
          // live timer; `null` keeps the panel from inventing one.
          status: 'inactive',
          text: preset + ' ' + TIMES + labels.length,
          time: null,
          details: { description: [labels.join(JOIN)] },
        })
      }
      return items
    }

    /**
     * Build the activity's per-Session snapshot: the item list is recomputed
     * only when the Session store publishes a new snapshot.
     * @param {object} ctx - browser plugin context.
     * @param {string} sessionId - Session whose reachable descendants to report.
     * @returns {{ getSnapshot: () => readonly object[], subscribe: (fn: () => void) => () => void }}
     */
    function observeSession(ctx, sessionId) {
      let cachedList
      let cachedItems = EMPTY
      let refreshed = false
      /** Refresh the parent's projections once, without an unhandled rejection. */
      const refresh = () => {
        if (refreshed) return
        refreshed = true
        if (typeof ctx.sessions.refreshProjections !== 'function') return
        try {
          void Promise.resolve(ctx.sessions.refreshProjections(sessionId)).catch(() => {})
        } catch {
          // A synchronous throw is treated like a rejected refresh.
        }
      }
      return {
        getSnapshot() {
          const list = ctx.sessions.list.getSnapshot()
          if (list !== cachedList) {
            cachedList = list
            cachedItems = itemsFor(list, sessionId)
          }
          return cachedItems
        },
        subscribe(listener) {
          const off = ctx.sessions.list.subscribe(listener)
          refresh()
          return off
        },
      }
    }

    /**
     * Hover-card body of one shipped `subagents` row: the preset its child
     * Session recorded. The owner prop `itemId` is the child Session id, and
     * the component reads the shipped `agentPreset` projection so a late
     * projection update re-renders the card. Rows without a recorded preset
     * (external tasks, unread children) render nothing.
     * @param {object} props - slot props: `itemId`, the sessions selector hook, and `t`.
     * @returns {object|null} the hover-card line, or null when no preset is recorded.
     */
    function SubagentRowPreset({ itemId, useSessions, t }) {
      const preset = useSessions(
        (state) => state.byId[itemId]?.projectionValues?.agentPreset,
      )
      if (typeof preset !== 'string' || preset === '') return null
      return h('div', {
        'data-subagent-preset': preset,
        style: {
          color: 'var(--dsw-alias-label-secondary)',
          fontSize: '12px',
          lineHeight: '16px',
          overflowWrap: 'anywhere',
        },
      }, t(HOVER_PRESET_KEY, { preset }))
    }

    return {
      // Both are read lazily inside `observe`/`title`, but they must exist for
      // the plugin to load at all: without `sessions` there is nothing to group.
      inject: ['sessions', 'locale', 'slots'],
      /**
       * Register the preset activity. `ctx.inject` waits for the Session panel
       * service, so load order against `dsh-client-ui-session-panel` does not
       * matter and the activity disappears with its plugin.
       * @param {object} ctx - browser plugin context.
       */
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(HOVER_NS, HOVER_DICTS),
          'subagent-preset-select: hover locale',
        )
        ctx.inject(['sessionPanelActivities'], (scope) => {
          scope.effect(() => scope.sessionPanelActivities.register({
            id: ACTIVITY_ID,
            order: SECTION_ORDER,
            // The header island reports ongoing work; a preset roster is static
            // reference information and has no business there.
            showOnIsland: false,
            title: () => ctx.locale.resolveText(SECTION_TITLE),
            observe: (sessionId) => observeSession(ctx, sessionId),
          }), 'subagent-preset-select: preset activity')
        })
        ctx.slots.inject(
          ROW_DETAILS_SLOT,
          () => ctx.slots.register({
            name: ROW_DETAILS_SLOT,
            key: SUBAGENTS_ACTIVITY_ID,
            locale: HOVER_NS,
          }, SubagentRowPreset),
        )
      },
    }
  },
})
