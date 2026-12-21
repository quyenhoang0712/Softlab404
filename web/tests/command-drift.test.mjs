import assert from 'node:assert/strict'
import test from 'node:test'
import { commandDrift, loadCommandDriftInput } from '../scripts/command-drift.mjs'

test('command drift lists commands PIP was not taught and taught commands that are gone', () => {
  const report = commandDrift({
    top: ['help', 'join', 'pip', 'status'],
    pip: ['help', 'ml', 'tutor'],
    knowledge: { public_top_level_commands: ['help', 'joinroom', 'pip'], pip_subcommands: ['help', 'tutor', 'learn'] },
    targets: ['help', 'joinroom 01', 'pip tutor', 'pip learn'],
  })
  assert.deepEqual(report.newCommands, ['join', 'status'])
  assert.deepEqual(report.newPipSubcommands, ['ml'])
  assert.deepEqual(report.removedCommands, ['joinroom'])
  assert.deepEqual(report.removedPipSubcommands, ['learn'])
  assert.deepEqual(report.staleTargets, ['joinroom 01', 'pip learn'])
  assert.deepEqual(report.untaughtCommands, ['join', 'status'])
  assert.deepEqual(report.untaughtPipSubcommands, ['help', 'ml'])
  assert.equal(report.drift, true)
})

test('no drift when the data matches the Terminal', () => {
  const report = commandDrift({
    top: ['help', 'pip'],
    pip: ['tutor'],
    knowledge: { public_top_level_commands: ['help', 'pip'], pip_subcommands: ['tutor'] },
    targets: ['help', 'pip', 'pip tutor'],
  })
  assert.equal(report.drift, false)
})

test('the drift check reads the repository: shared commands, the PIP registry and ml/pip_tutor/data', async () => {
  const input = await loadCommandDriftInput()
  assert.ok(input.top.includes('help') && input.top.includes('pip') && !input.top.includes('secret'))
  assert.ok(input.pip.includes('help'))
  assert.ok(input.knowledge.public_top_level_commands.length > 0)
  assert.ok(input.targets.length > 100)
  // A warning, not a failure: the report is computed whatever it finds.
  assert.equal(typeof commandDrift(input).drift, 'boolean')
})
