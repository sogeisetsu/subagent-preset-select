# Subagent-to-parent messaging in DSH 0.4.0-rc.2

Recorded 2027-01-02 while checking whether `task_report` could deliver its
report to the parent Session directly.

## What exists

- The Host `subagents` service (its contract was read with `cordis_inspect`
  `host/Service listService`, service `subagents`) exposes:
  - `sendMessage(sender, targetId, content, { signal }): Promise<MessageId>` —
    "Steer one model-authored message to another member of the same subagent
    tree. A running target receives it at its next step; an idle target starts a
    turn." The sender must be an exact live root or resident continuable Agent;
    it throws when the target is outside the tree, cannot resume, or rejects
    input.
  - `namesOf(agent): { self, parent? }` and
    `resolveName(caller, name, signal): Promise<SessionId>` — resolve `lead`,
    a slash-separated path, or a Session id within the caller's tree.
- `@deepseek-ai/dsh-tool-subagent-control`'s `send_message` tool wraps this:
  `resolveName(sender, args.agent, exec.signal)` yields the target id, then
  `sendMessage(sender, targetId, [{ type: 'text', text: args.message }],
  { signal: exec.signal })` delivers it.
- A tool's `execute(args, exec)` receives `exec.agent` (the exact calling
  Agent) and `exec.signal`. `task_report`'s current `execute(args)` uses
  neither. A child Session header carries top-level `parentSession`, and
  `request/header` data carries `header.tools`; both were observed in the
  worker session log.

## Feasibility for auto-delivering `task_report`

- A teammate can send its rendered report to the parent from
  `task_report.execute` if the plugin injects `subagents` and resolves the
  parent: `namesOf(exec.agent).parent` gives the parent's model-facing name
  (`lead` for the root), and `resolveName(exec.agent, parentName, exec.signal)`
  yields the target Session id.
- Caveats: the sender must be live and continuable; the target must stay in the
  same subagent tree; an idle parent starts a new turn on delivery (cost and
  duplicate turns); the child's final answer already reaches the parent as the
  task result, so auto-push duplicates content unless the prompt/team protocol
  changes. When `agentTeams.isEnabled(agent)` is true, the shipped control
  plugin skips its "send the final result via send_message" guidance, so an
  auto-push should respect that mode. A root session has no parent and must
  skip the send.
- Decision (2027-01-02): not implemented yet; the hover-card report view comes
  first. Re-check this contract before adding auto-delivery.
