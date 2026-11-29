/**
 * Browser artifact of the subagent preset label unit.
 *
 * The shipped UI already names a session's Agent preset in the conversation
 * header ({@link AgentPresetLabel} of `@deepseek-ai/dsh-client-ui-agent-preset`,
 * an entry of `conversation.session.header.actions`), so a child opened in the
 * main conversation area is covered. What is not covered is the way a child is
 * usually watched while the parent stays on screen: the right Sidebar or a
 * floating panel, whose tab chip only shows the child's label.
 *
 * That chip is a keyed slot: `sidebar.right.pane.tab.title` entries are
 * dispatched by the tab type id, and the subagent chat type
 * (`@deepseek-ai/dsh-client-ui-subagent`, kind `subagentchat`) registers no
 * title, so the chip falls back to the registry's `title(address)` — the child
 * label alone. This module claims that exact key and renders
 * `<child label> · <preset id>`, reading the child's `agentPreset` Session
 * projection and its `subagent.label` projection. Returning `null` instead
 * would blank the chip, so every render keeps the shipped label.
 *
 * The preset is the id rather than the roster's display name on purpose: the
 * chip is one line, a roster read would trigger a Host round-trip per tab
 * open, and the id is the value the session header label falls back to.
 */
window.__ModuleLoader__.load({
  id: 'dsh-subagent-preset-select',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Tab type id the subagent chat registers its body under. */
    const SUBAGENT_CHAT_TYPE = '@deepseek-ai/dsh-client-ui-subagent'
    /** Resource address prefix of an embedded Session chat. */
    const CHAT_ADDRESS_PREFIX = 'dsh-resource://subagentchat/session/'

    /**
     * Read the child Session id out of a chat resource address.
     * @param {unknown} address - the tab's contentId.
     * @returns {string | undefined} the child session id, or undefined for another resource.
     */
    function childSessionIdOf(address) {
      if (typeof address !== 'string' || !address.startsWith(CHAT_ADDRESS_PREFIX)) return undefined
      let url
      try {
        url = new URL(address)
      } catch {
        return undefined
      }
      if (url.protocol !== 'dsh-resource:' || url.hostname.toLowerCase() !== 'subagentchat') return undefined
      const parts = url.pathname.split('/').filter(Boolean)
      if (parts.length !== 2 || parts[0] !== 'session' || parts[1] === undefined) return undefined
      try {
        const id = decodeURIComponent(parts[1])
        return id === '' ? undefined : id
      } catch {
        return undefined
      }
    }

    /**
     * The tab chip for one subagent chat: the shipped child label, plus the
     * preset the child was started with once its projections are loaded.
     * @param {object} props - slot props (tab info and the session store hook).
     * @returns {unknown} the chip content.
     */
    function SubagentPresetTitle(props) {
      const { useTabInfo, useSessions } = props
      const { tab } = useTabInfo()
      const contentId = tab === undefined || tab === null ? undefined : tab.contentId
      const childId = useSessions(() => childSessionIdOf(contentId))
      const label = useSessions((state) => {
        if (childId === undefined) return undefined
        const value = state.byId[childId]?.projectionValues?.subagent?.label
        return typeof value === 'string' && value !== '' ? value : childId
      })
      const preset = useSessions((state) => {
        if (childId === undefined) return undefined
        const value = state.byId[childId]?.projectionValues?.agentPreset
        return typeof value === 'string' && value !== '' ? value : undefined
      })
      if (childId === undefined) return null
      const name = label ?? childId
      if (preset === undefined) return h('span', null, name)
      return h('span', { title: name + ' · ' + preset }, name, h('span', { className: 'dsh-subagent-preset-select__preset', style: { opacity: 0.65, marginLeft: '0.35em' } }, '· ' + preset))
    }

    return {
      inject: ['slots'],
      /**
       * Register the chip. `inject` on the slot defers registration until the
       * keyed slot exists, so load order against ui-subagent does not matter.
       * @param {object} ctx - browser plugin context.
       */
      apply(ctx) {
        ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
          name: 'sidebar.right.pane.tab.title',
          key: SUBAGENT_CHAT_TYPE,
        }, SubagentPresetTitle)), 'subagent-preset-select: chat tab preset label')
      },
    }
  },
})
