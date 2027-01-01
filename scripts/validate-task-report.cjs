#!/usr/bin/env node
/**
 * Offline check for the teammate `task_report` tool (`task-report/`).
 *
 * Runs the plugin against a fake tools service and pins its registration,
 * schema, accepted/rejected reports, normalized output, rendered text, and the
 * role label passed through the preset row config.
 *
 *   node scripts/validate-task-report.cjs
 */
'use strict'

const path = require('node:path')
const { pathToFileURL } = require('node:url')

const root = path.resolve(__dirname, '..')
const problems = []
const fail = (message) => problems.push(message)

const expectReject = async (action, message) => {
  try {
    await action()
    fail(`expected rejection: ${message}`)
  } catch {
    // expected
  }
}

async function main() {
  const unit = await import(pathToFileURL(path.join(root, 'task-report', 'index.js')).href)
  const format = await import(pathToFileURL(path.join(root, 'task-report', 'format.js')).href)
  if (!Array.isArray(unit.inject) || !unit.inject.includes('tools')) {
    fail('task-report does not inject the tools service')
  }
  if (typeof unit.apply !== 'function') fail('task-report does not export apply')
  if (JSON.stringify(format.REPORT_STATUSES) !== JSON.stringify(['completed', 'partial', 'blocked', 'failed'])) {
    fail(`REPORT_STATUSES is ${JSON.stringify(format.REPORT_STATUSES)}`)
  }

  let definition
  let disposed = false
  let effective = false
  unit.apply({
    effect(callback) {
      effective = true
      callback()
    },
    tools: {
      register(candidate) {
        definition = candidate
        return () => { disposed = true }
      },
    },
  }, { role: 'worker' })
  if (!effective) fail('task_report must register inside ctx.effect')
  if (definition === undefined) {
    fail('task_report was not registered')
    return
  }
  if (definition.name !== 'task_report') fail(`tool name is ${JSON.stringify(definition.name)}`)
  if (typeof definition.description !== 'string'
    || !definition.description.includes('task_report')
    || !definition.description.includes('final')) {
    fail('task_report description is missing its final-report contract')
  }
  const props = definition.parameters?.properties ?? {}
  if (definition.parameters?.required?.join(',') !== 'status,summary') {
    fail(`required parameters are ${JSON.stringify(definition.parameters?.required)}`)
  }
  for (const key of ['status', 'summary', 'changes', 'commands', 'evidence', 'blockers', 'unverified']) {
    if (props[key] === undefined) fail(`parameters missing ${key}`)
  }
  if (JSON.stringify(props.status?.enum) !== JSON.stringify(format.REPORT_STATUSES)) {
    fail('status enum does not match REPORT_STATUSES')
  }
  if (definition.parameters?.additionalProperties !== false) fail('parameters must reject additionalProperties')
  if (typeof definition.output?.render !== 'function' || typeof definition.output?.schema !== 'object') {
    fail('task_report has no output schema/renderer')
  }
  if (typeof definition.execute !== 'function') {
    fail('task_report has no execute')
    return
  }

  const base = {
    status: 'completed',
    summary: '  implemented the change  ',
    changes: ['src/a.js — added the check', '  '],
    commands: [{ command: 'npm test', exit_code: 0, output: 'all tests passed\nclean run' }],
    evidence: ['src/a.js:42'],
    blockers: [],
    unverified: ['browser check'],
  }
  const result = await definition.execute(base)
  if (result.status !== 'completed' || result.summary !== 'implemented the change') {
    fail(`normalized status/summary are ${JSON.stringify({ status: result.status, summary: result.summary })}`)
  }
  if (JSON.stringify(result.changes) !== JSON.stringify(['src/a.js — added the check'])) {
    fail(`normalized changes are ${JSON.stringify(result.changes)}`)
  }
  if (result.commands?.[0]?.command !== 'npm test' || result.commands?.[0]?.exit_code !== 0) {
    fail('commands were not preserved')
  }
  if (typeof result.message !== 'string' || !result.message.includes('Task report (worker)')) {
    fail('renderer did not include the role label')
  }
  if (!result.message.includes('Summary: implemented the change')
    || !result.message.includes('npm test')
    || !result.message.includes('exit 0')
    || !result.message.includes('Unverified:')) {
    fail(`rendered report is missing sections: ${JSON.stringify(result.message)}`)
  }
  const rendered = definition.output.render(base, result)
  if (!Array.isArray(rendered) || rendered[0]?.type !== 'text' || rendered[0]?.text !== result.message) {
    fail('output.render must return the message as one text part')
  }

  for (const status of format.REPORT_STATUSES) {
    await definition.execute({ status, summary: 'ok' })
  }
  await expectReject(() => definition.execute({ status: 'done', summary: 'ok' }), 'unknown status')
  await expectReject(() => definition.execute({ status: 'completed', summary: '   ' }), 'empty summary')
  await expectReject(() => definition.execute({ status: 'completed', summary: 'ok', extra: 1 }), 'unknown field')
  await expectReject(() => definition.execute({ status: 'completed', summary: 'ok', changes: 'a.js' }), 'changes not an array')
  await expectReject(() => definition.execute({ status: 'completed', summary: 'ok', commands: [{ command: 'x', exit_code: 1.5 }] }), 'non-integer exit code')
  await expectReject(() => definition.execute({ status: 'completed', summary: 'ok', commands: [{ command: 'x', exit_code: 0, extra: true }] }), 'unknown command field')
  await expectReject(() => definition.execute({ status: 'completed', summary: 'x'.repeat(4001) }), 'overlong summary')

  const minimal = format.normalizeTaskReport({ status: 'partial', summary: 'still working' })
  if (minimal.changes.length !== 0 || minimal.commands.length !== 0 || minimal.evidence.length !== 0) {
    fail('omitted optional lists must normalize to empty arrays')
  }
  const withoutRole = format.renderTaskReport(minimal, undefined)
  if (withoutRole.startsWith('Task report (')) fail('an absent role must not render parentheses')
  if (disposed !== false) fail('dispose flag changed before disposal')
  console.log('OK task-report')
  console.log(' - registered task_report with status/summary and optional structured fields')
  console.log(' - accepted completed/partial/blocked/failed, rejected malformed calls, and rendered the role-labelled report')
}

main().catch((error) => {
  console.error('FAIL')
  console.error(` - validator crashed: ${error && error.stack ? error.stack : error}`)
  process.exit(1)
})
