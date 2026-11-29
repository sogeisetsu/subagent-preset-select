/**
 * Browser artifact of the subagent preset label unit.
 *
 * Where the preset is shown and why:
 * - A Session's own Agent preset is already named in its conversation header by
 *   the shipped `@deepseek-ai/dsh-client-ui-agent-preset` entry, so a child
 *   opened in the main view needs nothing from this bundle.
 * - The place the user actually looks while the parent stays on screen is the
 *   **subagent catalog popup** in the parent's header (`dsh-client-ui-subagent`).
 *   Its per-child rows are hard-coded markup with no per-row extension slot, so
 *   a bundle cannot add text to a row; the popup's one extension point is its
 *   footer (`conversation.session.header.actions.subagent.footer`, rendered
 *   below the tree by the same package). This module fills that footer with one
 *   line per direct child: `<child label> · <preset id>`.
 * - Rendering nothing is a valid state: the footer renders only while it has a
 *   contributor, so `null` leaves the popup exactly as shipped.
 *
 * Data comes from two Session projections the Host already computes: the
 * parent's `subagentCatalog` (direct children and their labels) and each child's
 * `agentPreset`. Projections of children are refreshed when the catalog opens,
 * so a first open may briefly render nothing and fill in on the next state
 * update; that is why the component renders nothing instead of a placeholder.
 */
window.__ModuleLoader__.load({
  id: 'dsh-subagent-preset-select',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /**
     * One line per direct child: the label the catalog row shows, then the
     * preset id the child was started with.
     * @param {object} props - slot props (the parent session and the store hook).
     * @returns {unknown} the footer content, or null when nothing is known yet.
     */
    function SubagentPresetFooter(props) {
      const { sessionId, useSessions } = props
      /**
       * Direct children of this Session. The Host projects `subagentCatalog` as
       * a plain array of catalog entries (see the shipped TeamBoard footer,
       * which counts it with `.length`), not the client-side snapshot object.
       */
      const entries = useSessions((state) => {
        const values = state.projectionsBySession[sessionId] === undefined
          ? undefined
          : state.projectionsBySession[sessionId].values
        return values === undefined ? undefined : values.subagentCatalog
      })
      /** Session summaries, for each child's own preset projection. */
      const summaries = useSessions((state) => state.byId)
      if (!Array.isArray(entries) || entries.length === 0) return null
      const rows = []
      for (const entry of entries) {
        if (entry === undefined || entry === null) continue
        const preset = summaries[entry.id]?.projectionValues?.agentPreset
        if (typeof preset !== 'string' || preset === '') continue
        const label = typeof entry.label === 'string' && entry.label !== ''
          ? entry.label
          : typeof entry.name === 'string' && entry.name !== '' ? entry.name : entry.id
        rows.push({ id: entry.id, label, preset })
      }
      if (rows.length === 0) return null
      return h('div', {
        className: 'dsh-subagent-preset-select__footer',
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: '2px',
          marginTop: '6px',
          paddingTop: '6px',
          borderTop: '1px solid var(--dsh-color-border-subtle, rgba(128,128,128,0.25))',
          fontSize: '0.78em',
          lineHeight: 1.4,
          opacity: 0.85,
        },
      }, rows.map((row) => h('div', {
        key: row.id,
        title: row.label + ' · ' + row.preset,
        className: 'dsh-subagent-preset-select__row',
        style: { display: 'flex', gap: '0.35em', justifyContent: 'space-between' },
      }, h('span', { className: 'dsh-subagent-preset-select__label' }, row.label), h('span', { className: 'dsh-subagent-preset-select__preset', style: { opacity: 0.75 } }, row.preset))))
    }

    return {
      inject: ['slots'],
      /**
       * Register the catalog footer. `slots.inject` defers registration until
       * the slot exists, so load order against ui-subagent does not matter.
       * @param {object} ctx - browser plugin context.
       */
      apply(ctx) {
        ctx.effect(() => ctx.slots.inject('conversation.session.header.actions.subagent.footer', () => ctx.slots.register({
          name: 'conversation.session.header.actions.subagent.footer',
          id: 'subagent-preset-label',
          order: 10,
          label: 'Subagent presets',
        }, SubagentPresetFooter)), 'subagent-preset-select: catalog preset footer')
      },
    }
  },
})
