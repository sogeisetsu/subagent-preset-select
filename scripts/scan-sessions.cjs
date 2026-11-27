#!/usr/bin/env node
/**
 * Host-side evidence scan for the acceptance run.
 *
 * Decodes the zstd-compressed session logs of ONE DSH workspace and writes a
 * compact JSON report into `verification/raw/` (git-ignored):
 *   - every session's header (recorded agentPreset, delegation depth, parent),
 *   - the tool list and the `subagent` tool schema from its first request,
 *   - every `subagent`, `list_agents`, and `team_task_*` call with arguments,
 *   - the matching `list_agents` tool results.
 *
 * Read-only: it never writes into the session store.
 *
 *   node scripts/scan-sessions.cjs <encoded-workspace-dir>
 *
 * The encoded directory name is the one under `<dshHome>/sessions/`; DSH encodes
 * the workspace path (for example `--E-DSH~0020some~0020plugin-...--`).
 */
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')

const workspaceDirName = process.argv[2]
const sessionsRoot = path.join(process.env.DSH_HOME ?? path.join(process.env.USERPROFILE ?? process.env.HOME ?? '.', '.dsh'), 'sessions')

if (workspaceDirName === undefined) {
  const available = fs.existsSync(sessionsRoot)
    ? fs.readdirSync(sessionsRoot).filter((name) => fs.existsSync(path.join(sessionsRoot, name)))
    : []
  console.error('usage: node scripts/scan-sessions.cjs <encoded-workspace-dir>')
  console.error(`available under ${sessionsRoot}:`)
  for (const name of available) console.error(`  ${name}`)
  process.exit(2)
}

const outFile = path.resolve(__dirname, '..', 'verification', 'raw', 'host-session-scan.json')
const sessionRoot = path.join(sessionsRoot, workspaceDirName)

const ZSTD_MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])

/** Decode every concatenated zstd frame of one session log. */
function decodeSessionLog(file) {
  const buffer = fs.readFileSync(file)
  const starts = []
  for (let i = 0; i + 4 <= buffer.length; i += 1) {
    if (buffer.compare(ZSTD_MAGIC, 0, 4, i, i + 4) === 0) starts.push(i)
  }
  let text = ''
  for (let k = 0; k < starts.length; k += 1) {
    const start = starts[k]
    const end = k + 1 < starts.length ? starts[k + 1] : buffer.length
    try {
      text += zlib.zstdDecompressSync(buffer.subarray(start, end)).toString('utf8')
    } catch {
      // A partially written trailing frame is normal while a session is live.
    }
  }
  return text.split('\n').filter(Boolean)
}

/** Parse tool-result text content, which the log stores as content blocks. */
function resultText(event) {
  const blocks = event.data?.message?.content
  if (!Array.isArray(blocks)) return undefined
  return blocks.filter((block) => block.type === 'text').map((block) => block.text).join('\n')
}

const report = { workspace: workspaceDirName, scannedAt: new Date().toISOString(), sessions: [] }

const sessionDirs = fs.readdirSync(sessionRoot).filter((name) => {
  const candidate = path.join(sessionRoot, name, 'session.v4.jsonl.zstd')
  return fs.existsSync(candidate)
})

for (const dir of sessionDirs) {
  const file = path.join(sessionRoot, dir, 'session.v4.jsonl.zstd')
  const events = decodeSessionLog(file).map((line) => {
    try { return JSON.parse(line) } catch { return null }
  }).filter(Boolean)

  const header = events.find((event) => event.type === 'session')
  const firstRequest = events.find((event) => event.type === 'request/header')
  const tools = firstRequest?.data?.header?.tools ?? []
  const subagentTool = tools.find((tool) => tool.name === 'subagent')
  const descriptor = events.find((event) => event.type === 'subagent/descriptor')

  const toolCalls = events.filter((event) => event.type === 'tool/call')
  const results = new Map()
  for (const event of events) {
    if (event.type === 'tool/result') {
      const id = event.data?.toolCallId ?? event.data?.message?.toolCallId
      if (id !== undefined) results.set(id, event)
    }
  }
  const interesting = toolCalls.filter((call) =>
    call.data?.name === 'subagent' || call.data?.name === 'list_agents' || String(call.data?.name).startsWith('team_task_'))
  const calls = interesting.map((call) => {
    let args
    try { args = JSON.parse(call.data?.arguments) } catch { args = call.data?.arguments }
    const result = results.get(call.data?.callId)
    return {
      name: call.data?.name,
      args,
      ...(result === undefined ? {} : { result: resultText(result)?.slice(0, 4000) }),
    }
  })

  const presetSelections = events
    .filter((event) => event.type === 'agent-preset/selected')
    .map((event) => event.data?.agentPreset)
  const teamMode = events.find((event) => event.type === 'team/mode')
  const lastAssistant = [...events].reverse().find((event) => event.type === 'assistant/message')

  report.sessions.push({
    dir,
    id: header?.id,
    recordedPresetAtCreation: header?.agentPreset,
    presetSelections,
    delegationDepth: header?.delegationDepth ?? 0,
    parentSession: header?.parentSession,
    origin: header?.origin,
    createdAt: header?.createdAt === undefined ? undefined : new Date(header.createdAt).toISOString(),
    subagentLabel: descriptor?.data?.label,
    teamMode: teamMode?.data?.enabled,
    sessionTitle: [...events].reverse().find((event) => event.type === 'session/title')?.title,
    toolNames: tools.map((tool) => tool.name),
    subagentTool: subagentTool === undefined ? null : {
      description: subagentTool.description,
      hasAgentPreset: subagentTool.parameters?.properties?.agent_preset !== undefined,
      agentPresetEnum: subagentTool.parameters?.properties?.agent_preset?.enum,
      agentPresetDescription: subagentTool.parameters?.properties?.agent_preset?.description,
    },
    calls,
    lastAssistantText: lastAssistant === undefined
      ? undefined
      : (lastAssistant.data?.message?.content ?? []).filter((block) => block.type === 'text').map((block) => block.text).join('\n').slice(0, 2000),
  })
}

report.sessions.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
fs.mkdirSync(path.dirname(outFile), { recursive: true })
fs.writeFileSync(outFile, JSON.stringify(report, null, 2))

for (const session of report.sessions) {
  console.log(`${session.dir}  preset=${session.recordedPresetAtCreation} (selected: ${session.presetSelections.join(',') || '-'})  depth=${session.delegationDepth}  subagentTool=${session.subagentTool === null ? 'none' : session.subagentTool.hasAgentPreset ? JSON.stringify(session.subagentTool.agentPresetEnum) : 'no-agent_preset'}  calls=${session.calls.map((call) => call.name).join(',')}`)
}
console.log(`\nwrote ${path.relative(process.cwd(), outFile)}`)
