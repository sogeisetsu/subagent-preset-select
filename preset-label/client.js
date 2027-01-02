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
 *   `sessionPanelActivities` service and shows one row per preset. Each row
 *   aggregates its children's real states (from the Session status service and
 *   the child's `subagentTiming` / preset-label turn-outcome projections):
 *   `running`, `failed`, `interrupted` (`canceled` in the panel), `done`, or
 *   `inactive`. The row's icon follows the highest-priority state, its inline
 *   text spells out the state counts so an icon is never the only signal, and
 *   its hover card lists every child with its own state and label.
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
 * Data comes from three shipped Session sources: every Session's
 * `subagentCatalog` (its children and their labels, traversed across reachable
 * descendants), each child's `agentPreset` / `subagentTiming` summary
 * projections, and the live Session status map (`uiSession:sessionStatus`). The
 * Host half of this unit adds one summary projection,
 * `presetSelectTurnOutcome`, so error endings are distinguishable from
 * interrupted or normally completed turns. Subscribing to the panel triggers
 * one refresh of the parent's projections, so a first open may briefly render
 * nothing and fill in on the next state update.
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
    /** Shipped subagents activity id; also the keyed slot entry for its rows. */
    const SUBAGENTS_ACTIVITY_ID = 'subagents'
    /** Shipped slot for one activity item's custom hover-card body. */
    const ROW_DETAILS_SLOT = 'conversation.session.panel.activity.item.details'
    /** Locale namespace of this activity's dictionaries and hover-card copy. */
    const HOVER_NS = 'subagent-preset-select'
    /** Hover-card line naming one subagent row's preset. */
    const HOVER_PRESET_KEY = 'hover.preset'
    /** Summary projection key registered by this unit's Host half. */
    const TURN_OUTCOME_KEY = 'presetSelectTurnOutcome'
    /** Latest valid task_report projection key registered by the Host half. */
    const TASK_REPORT_KEY = 'presetSelectTaskReport'
    /** Whether the child's request header exposes the task_report tool. */
    const TASK_REPORT_TOOL_KEY = 'presetSelectTaskReportTool'
    /** Capability projection key registered by the Host half. */
    const CAPABILITIES_KEY = 'presetSelectCapabilities'
    /** Capability keys in display order (mirrors the Host projection). */
    const CAPABILITY_KEYS = ['read', 'write', 'shell', 'web', 'team', 'delegate']
    /** Statuses a task report projection may carry. */
    const REPORT_STATUSES = ['completed', 'partial', 'blocked', 'failed']
    /** State kinds in priority order (first present kind drives the row icon). */
    const KIND_ORDER = ['running', 'failed', 'interrupted', 'done', 'inactive']
    /** Map our state kinds onto the Session panel's activity status vocabulary. */
    const PANEL_STATUS = {
      running: 'running',
      failed: 'failed',
      interrupted: 'canceled',
      done: 'done',
      inactive: 'inactive',
    }
    /**
     * English and Chinese dictionaries for the activity section and the
     * hover-card line. Every count phrase names the state, so a row is readable
     * without decoding its icon; `inactive` explains that no run is recorded yet.
     */
    const HOVER_DICTS = {
      en: {
        'section.title': 'Subagent presets',
        [HOVER_PRESET_KEY]: 'Preset: {preset}',
        'hover.report': 'Report: {status}',
        'hover.reportStale': 'Report: {status} (earlier turn; no report for the latest turn)',
        'hover.reportMissing': 'Report: no report for the latest turn',
        'report.summary': 'Summary: {summary}',
        'report.changes': 'Changes:',
        'report.commands': 'Commands:',
        'report.evidence': 'Evidence:',
        'report.blockers': 'Blockers:',
        'report.unverified': 'Unverified:',
        'report.bullet': '- {item}',
        'report.commandLine': '- {command} -> exit {exit_code}',
        'report.outputLine': '  Output: {output}',
        'report.status.completed': 'completed',
        'report.status.partial': 'partial',
        'report.status.blocked': 'blocked',
        'report.status.failed': 'failed',
        'capability.line': 'Capabilities: {list}',
        'capability.separator': ', ',
        'cap.read': 'Read',
        'cap.write': 'Write',
        'cap.shell': 'Shell',
        'cap.web': 'Web',
        'cap.team': 'Team',
        'cap.delegate': 'Delegate',
        'row.label': '{preset} ×{count} · {summary}',
        'card.title': '{preset} ×{count}',
        'summary.separator': ', ',
        'summary.count.running': '{count} running',
        'summary.count.failed': '{count} failed',
        'summary.count.interrupted': '{count} interrupted',
        'summary.count.done': '{count} done',
        'summary.count.unrecorded': '{count} with no run recorded yet',
        'summary.inactiveOnly': '{count} not running (no run recorded yet)',
        'state.running': 'Running',
        'state.failed': 'Failed',
        'state.interrupted': 'Interrupted',
        'state.done': 'Done',
        'state.inactive': 'Not running (no run recorded yet)',
        'detail.line': '{state} · {label}',
      },
      zh: {
        'section.title': '子智能体预设',
        [HOVER_PRESET_KEY]: '预设：{preset}',
        'hover.report': '回报：{status}',
        'hover.reportStale': '回报：{status}（较早一轮，最近一轮未回报）',
        'hover.reportMissing': '回报：最近一轮未回报',
        'report.summary': '摘要：{summary}',
        'report.changes': '改动：',
        'report.commands': '命令：',
        'report.evidence': '证据：',
        'report.blockers': '阻塞：',
        'report.unverified': '未验证：',
        'report.bullet': '- {item}',
        'report.commandLine': '- {command} → 退出码 {exit_code}',
        'report.outputLine': '  输出：{output}',
        'report.status.completed': '已完成',
        'report.status.partial': '部分完成',
        'report.status.blocked': '受阻',
        'report.status.failed': '失败',
        'capability.line': '能力：{list}',
        'capability.separator': '、',
        'cap.read': '读取',
        'cap.write': '写入',
        'cap.shell': '命令',
        'cap.web': '联网',
        'cap.team': '团队',
        'cap.delegate': '委派',
        'row.label': '{preset} ×{count} · {summary}',
        'card.title': '{preset} ×{count}',
        'summary.separator': '，',
        'summary.count.running': '{count} 个运行中',
        'summary.count.failed': '{count} 个失败',
        'summary.count.interrupted': '{count} 个已中断',
        'summary.count.done': '{count} 个已完成',
        'summary.count.unrecorded': '{count} 个尚无运行记录',
        'summary.inactiveOnly': '{count} 个未运行（尚无运行记录）',
        'state.running': '运行中',
        'state.failed': '失败',
        'state.interrupted': '已中断',
        'state.done': '已完成',
        'state.inactive': '未运行（尚无运行记录）',
        'detail.line': '{state} · {label}',
      },
    }
    /** Shared empty result: an activity with no rows renders no section. */
    const EMPTY = Object.freeze([])

    /** Capability keys whose flag is true on a projection value. */
    function presentCapabilities(capabilities) {
      if (capabilities === null || typeof capabilities !== 'object') return EMPTY
      return CAPABILITY_KEYS.filter((key) => capabilities[key] === true)
    }

    /** Label of one report status, falling back to the raw value. */
    function reportStatusLabel(status, t) {
      return REPORT_STATUSES.includes(status) ? t(`report.status.${status}`) : String(status)
    }

    /** Read a string array, dropping non-string and empty entries. */
    function strings(value) {
      return Array.isArray(value)
        ? value.filter((entry) => typeof entry === 'string' && entry !== '')
        : EMPTY
    }

    /** Read a command array, keeping entries that carry a command and exit code. */
    function commandsOf(value) {
      return Array.isArray(value)
        ? value.filter((entry) => entry !== null
          && typeof entry === 'object'
          && typeof entry.command === 'string'
          && entry.command !== ''
          && Number.isSafeInteger(entry.exit_code)
          && entry.exit_code >= 0)
        : EMPTY
    }

    /**
     * Compare the latest report's turn with the last ended turn. A report from
     * an earlier turn is stale; a child that exposes task_report and has ended a
     * turn without any report is missing one. Unknown turn numbers never mark
     * a report stale.
     * @param {object|null} report the latest valid report view, or null.
     * @param {unknown} outcome the turn-outcome projection value.
     * @param {unknown} hasTool whether the request header exposes task_report.
     * @returns {{ stale: boolean, missing: boolean }}
     */
    function reportFreshness(report, outcome, hasTool) {
      if (hasTool !== true) return { stale: false, missing: false }
      const outcomeObject = outcome !== null && typeof outcome === 'object' ? outcome : null
      if (report === null) {
        return { stale: false, missing: outcomeObject !== null }
      }
      const reportTurn = Number.isSafeInteger(report.turn) ? report.turn : null
      const endedTurn = outcomeObject !== null && Number.isSafeInteger(outcomeObject.turn)
        ? outcomeObject.turn
        : null
      return {
        stale: endedTurn !== null && reportTurn !== null && reportTurn < endedTurn,
        missing: false,
      }
    }

    /** Muted text style shared by the report lines in the hover card. */
    const REPORT_TEXT_STYLE = {
      color: 'var(--dsw-alias-label-secondary)',
      fontSize: '12px',
      lineHeight: '16px',
      overflowWrap: 'anywhere',
      whiteSpace: 'pre-wrap',
    }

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
     * Read one Session's status record from the status snapshot map.
     * @param {Map|object|undefined} statuses - `uiSession.sessionStatus.getSnapshot()`.
     * @param {string} id - Session id.
     * @returns {object|undefined} `{ running, completionFailed, ... }` when present.
     */
    function statusOf(statuses, id) {
      if (statuses === null || statuses === undefined) return undefined
      if (typeof statuses.get === 'function') return statuses.get(id)
      return typeof statuses === 'object' ? statuses[id] : undefined
    }

    /**
     * Classify one child Session from the facts the client can observe.
     *
     * Priority: live running status; then the Host `presetSelectTurnOutcome`
     * projection (`completed` → done, `error` → failed, anything else → an
     * interrupted/blocked turn); then the shipped `subagentTiming` fallback
     * (`lastTurnCompleted` boolean, with `completionFailed` used only when the
     * outcome projection is unavailable); otherwise the child has no recorded
     * completed or open turn.
     * @param {object} entry - `subagentCatalog` entry.
     * @param {object|undefined} summary - Session summary for the entry.
     * @param {Map|object|undefined} statuses - live Session status snapshot.
     * @returns {{ kind: string, time?: number }} state kind and relevant epoch ms.
     */
    function childState(entry, summary, statuses) {
      const record = statusOf(statuses, entry.id)
      const running = (record?.running ?? summary?.running) === true
      const timing = summary?.projectionValues?.subagentTiming
      if (running) {
        const since = timing?.active?.since
        const time = Number.isFinite(since)
          ? since
          : (Number.isFinite(entry.createdAt) ? entry.createdAt : undefined)
        return { kind: 'running', time }
      }
      const rawOutcome = summary?.projectionValues?.[TURN_OUTCOME_KEY]
      const outcome = rawOutcome !== null && typeof rawOutcome === 'object' ? rawOutcome : undefined
      let kind
      if (outcome !== undefined) {
        if (outcome.outcome === 'completed') kind = 'done'
        else if (outcome.outcome === 'error') kind = 'failed'
        else kind = 'interrupted'
      } else if (timing?.lastTurnCompleted === true) {
        kind = 'done'
      } else if (timing?.lastTurnCompleted === false) {
        kind = record?.completionFailed === true ? 'failed' : 'interrupted'
      } else {
        kind = 'inactive'
      }
      let time
      if (kind !== 'inactive') {
        if (outcome !== undefined && Number.isFinite(outcome.endedAt)) time = outcome.endedAt
        else if (Number.isFinite(timing?.lastTurnEndedAt)) time = timing.lastTurnEndedAt
        else if (Number.isFinite(summary?.updatedAt)) time = summary.updatedAt
      }
      return time === undefined ? { kind } : { kind, time }
    }

    /**
     * Group one Session's reachable descendants by the preset each child
     * recorded, with each group's real aggregate state.
     *
     * The traversal is pre-order and cycle-safe; an `external` entry is neither
     * counted nor descended into. Children that record no preset are skipped as
     * rows but their descendants still belong to the catalog.
     * @param {object} list - `ctx.sessions.list` snapshot.
     * @param {Map|object|undefined} statuses - live Session status snapshot.
     * @param {string} sessionId - parent Session id.
     * @param {Function} t - locale translator for this unit's namespace.
     * @returns {readonly object[]} one activity item per preset, in first-seen order.
     */
    function itemsFor(list, statuses, sessionId, t) {
      /** Preset id -> children with their classified state, in discovery order. */
      const groups = new Map()
      const visited = new Set([sessionId])
      const visit = (parentId) => {
        const entries = list?.projectionsBySession?.[parentId]?.values?.subagentCatalog
        if (!Array.isArray(entries)) return
        for (const entry of entries) {
          if (entry === null || entry === undefined) continue
          if (entry.mode === 'external') continue
          if (visited.has(entry.id)) continue
          visited.add(entry.id)
          const summary = list?.byId?.[entry.id]
          const preset = summary?.projectionValues?.agentPreset
          if (typeof preset === 'string' && preset !== '') {
            const label = labelFor(entry, summary)
            if (typeof label === 'string' && label !== '') {
              const state = childState(entry, summary, statuses)
              const capabilities = summary?.projectionValues?.[CAPABILITIES_KEY]
              let children = groups.get(preset)
              if (children === undefined) {
                children = []
                groups.set(preset, children)
              }
              children.push({ label, kind: state.kind, time: state.time, order: children.length, capabilities })
            }
          }
          visit(entry.id)
        }
      }
      visit(sessionId)
      if (groups.size === 0) return EMPTY
      const items = []
      for (const [preset, children] of groups) {
        const counts = { running: 0, failed: 0, interrupted: 0, done: 0, inactive: 0 }
        for (const child of children) counts[child.kind] += 1
        const groupKind = KIND_ORDER.find((kind) => counts[kind] > 0) ?? 'inactive'
        const parts = []
        for (const kind of KIND_ORDER) {
          const count = counts[kind]
          if (count === 0) continue
          if (kind === 'inactive') {
            parts.push(t(
              children.length === count ? 'summary.inactiveOnly' : 'summary.count.unrecorded',
              { count },
            ))
          } else {
            parts.push(t(`summary.count.${kind}`, { count }))
          }
        }
        const summaryText = parts.join(t('summary.separator'))
        // A running group shows time since its earliest live child started; a
        // settled group shows when its latest child settled; an all-inactive
        // group has no event time to show.
        let time
        if (groupKind === 'running') {
          const times = children
            .filter((child) => child.kind === 'running' && Number.isFinite(child.time))
            .map((child) => child.time)
          if (times.length > 0) time = Math.min.apply(null, times)
        } else {
          const times = children
            .filter((child) => child.kind !== 'inactive' && Number.isFinite(child.time))
            .map((child) => child.time)
          if (times.length > 0) time = Math.max.apply(null, times)
        }
        const lines = children
          .slice()
          .sort((left, right) => KIND_ORDER.indexOf(left.kind) - KIND_ORDER.indexOf(right.kind)
            || left.order - right.order)
          .map((child) => t('detail.line', { state: t(`state.${child.kind}`), label: child.label }))
        const groupCapabilities = children.find((child) => child.capabilities !== null
          && typeof child.capabilities === 'object')?.capabilities
        const description = []
        const capabilityKeys = presentCapabilities(groupCapabilities)
        if (capabilityKeys.length > 0) {
          description.push(t('capability.line', {
            list: capabilityKeys.map((key) => t(`cap.${key}`)).join(t('capability.separator')),
          }))
        }
        description.push(...lines)
        items.push({
          id: preset,
          status: PANEL_STATUS[groupKind],
          text: t('row.label', { preset, count: children.length, summary: summaryText }),
          time: time ?? null,
          details: {
            title: t('card.title', { preset, count: children.length }),
            statusText: summaryText,
            description,
          },
        })
      }
      return items
    }

    /**
     * Build the activity's per-Session snapshot: the item list is recomputed
     * only when the Session store, live Session statuses, or locale revision
     * changes. Subscribing listens to all three sources.
     * @param {object} ctx - browser plugin context.
     * @param {string} sessionId - Session whose reachable descendants to report.
     * @param {Function} t - locale translator for this unit's namespace.
     * @returns {{ getSnapshot: () => readonly object[], subscribe: (fn: () => void) => () => void }}
     */
    function observeSession(ctx, sessionId, t) {
      const statusSource = () => ctx.uiSession.sessionStatus
      let cachedList
      let cachedStatuses
      let cachedRevision = -1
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
          const statuses = statusSource().getSnapshot()
          const revision = typeof ctx.locale.getSnapshot === 'function'
            ? (ctx.locale.getSnapshot().revision ?? 0)
            : 0
          if (list !== cachedList || statuses !== cachedStatuses || revision !== cachedRevision) {
            cachedList = list
            cachedStatuses = statuses
            cachedRevision = revision
            cachedItems = itemsFor(list, statuses, sessionId, t)
          }
          return cachedItems
        },
        subscribe(listener) {
          const offs = [ctx.sessions.list.subscribe(listener), statusSource().subscribe(listener)]
          if (typeof ctx.locale.subscribe === 'function') offs.push(ctx.locale.subscribe(listener))
          refresh()
          return () => {
            for (const off of offs) {
              if (typeof off === 'function') off()
            }
          }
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
      const capabilities = useSessions(
        (state) => state.byId[itemId]?.projectionValues?.[CAPABILITIES_KEY],
      )
      const report = useSessions(
        (state) => state.byId[itemId]?.projectionValues?.[TASK_REPORT_KEY],
      )
      const hasTaskReportTool = useSessions(
        (state) => state.byId[itemId]?.projectionValues?.[TASK_REPORT_TOOL_KEY],
      )
      const outcome = useSessions(
        (state) => state.byId[itemId]?.projectionValues?.[TURN_OUTCOME_KEY],
      )
      if (typeof preset !== 'string' || preset === '') return null
      const children = [
        h('div', {
          key: 'preset',
          'data-subagent-preset': preset,
          style: {
            color: 'var(--dsw-alias-label-secondary)',
            fontSize: '12px',
            lineHeight: '16px',
            overflowWrap: 'anywhere',
          },
        }, t(HOVER_PRESET_KEY, { preset })),
      ]
      const capabilityKeys = presentCapabilities(capabilities)
      if (capabilityKeys.length > 0) {
        children.push(h('div', {
          key: 'capabilities',
          style: {
            display: 'flex',
            flexWrap: 'wrap',
            gap: '4px',
            marginTop: '4px',
          },
        }, ...capabilityKeys.map((key) => h('span', {
          key,
          'data-subagent-capability': key,
          style: {
            color: 'var(--dsw-alias-label-secondary)',
            border: '1px solid currentColor',
            borderRadius: '8px',
            padding: '0 5px',
            fontSize: '11px',
            lineHeight: '16px',
            opacity: 0.85,
          },
        }, t(`cap.${key}`)))))
      }
      const validReport = report !== null
        && typeof report === 'object'
        && typeof report.status === 'string'
        && typeof report.summary === 'string'
        ? report
        : null
      const freshness = reportFreshness(validReport, outcome, hasTaskReportTool)
      if (validReport === null) {
        if (freshness.missing) {
          children.push(h('div', {
            key: 'report-missing',
            'data-subagent-report': 'missing',
            style: REPORT_TEXT_STYLE,
          }, t('hover.reportMissing')))
        }
      } else {
        const status = reportStatusLabel(validReport.status, t)
        children.push(h('div', {
          key: 'report',
          'data-subagent-report': validReport.status,
          'data-subagent-report-stale': freshness.stale ? 'true' : undefined,
          style: REPORT_TEXT_STYLE,
        }, freshness.stale
          ? t('hover.reportStale', { status })
          : t('hover.report', { status })))
        children.push(h('div', {
          key: 'report-summary',
          style: REPORT_TEXT_STYLE,
        }, t('report.summary', { summary: String(validReport.summary) })))
        const section = (key, headingKey) => {
          const items = strings(validReport[key])
          if (items.length === 0) return null
          return h('div', {
            key,
            'data-subagent-report-section': key,
            style: REPORT_TEXT_STYLE,
          },
          h('div', { key: 'heading' }, t(headingKey)),
          ...items.map((item, index) => h('div', { key: `item-${index}` }, t('report.bullet', { item }))))
        }
        children.push(section('changes', 'report.changes'))
        const commands = commandsOf(validReport.commands)
        if (commands.length > 0) {
          children.push(h('div', {
            key: 'commands',
            'data-subagent-report-section': 'commands',
            style: REPORT_TEXT_STYLE,
          },
          h('div', { key: 'heading' }, t('report.commands')),
          ...commands.flatMap((entry, index) => {
            const lines = [h('div', {
              key: `command-${index}`,
            }, t('report.commandLine', {
              command: entry.command,
              exit_code: entry.exit_code,
            }))]
            if (typeof entry.output === 'string' && entry.output !== '') {
              lines.push(h('div', {
                key: `output-${index}`,
              }, t('report.outputLine', { output: entry.output })))
            }
            return lines
          })))
        }
        children.push(section('evidence', 'report.evidence'))
        children.push(section('blockers', 'report.blockers'))
        children.push(section('unverified', 'report.unverified'))
      }
      return h('div', {
        'data-subagent-preset': preset,
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        },
      }, ...children)
    }

    return {
      // All are read lazily inside `apply`/`observe`/`title`, but must exist
      // for the plugin to load at all: without sessions or the status service
      // there is no state to report.
      inject: ['sessions', 'locale', 'slots', 'uiSession', 'uiSession:sessionStatus'],
      /**
       * Register the preset activity. `ctx.inject` waits for the Session panel
       * service, so load order against `dsh-client-ui-session-panel` does not
       * matter and the activity disappears with its plugin.
       * @param {object} ctx - browser plugin context.
       */
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(HOVER_NS, HOVER_DICTS),
          'subagent-preset-select: locale',
        )
        const t = ctx.locale.bind(HOVER_NS)
        ctx.inject(['sessionPanelActivities'], (scope) => {
          scope.effect(() => scope.sessionPanelActivities.register({
            id: ACTIVITY_ID,
            order: SECTION_ORDER,
            // The header island reports ongoing work; this roster is reference
            // information and already has a live ongoing count in the shipped
            // subagents activity.
            showOnIsland: false,
            title: () => t('section.title'),
            observe: (sessionId) => observeSession(ctx, sessionId, t),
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
