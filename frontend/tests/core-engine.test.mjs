import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `export * from './src/shared/core/index'`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const { createCoreEngine } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

test('Core EventBus dispatches typed events, supports subscribe/unsubscribe, and isolates listener errors', () => {
  const core = createCoreEngine()
  const received = []
  let errorsCaught = 0
  const coreWithErr = createCoreEngine({ onError: () => { errorsCaught++ } })

  const unsub = core.events.on('system.ready', e => received.push(e))
  const emitted = core.events.emit('system.ready', 'system', { version: '2.0', mode: 'native' }, { timestamp: 1000 })
  assert.equal(emitted.type, 'system.ready')
  assert.equal(emitted.source, 'system')
  assert.equal(emitted.timestamp, 1000)
  assert.equal(received.length, 1)

  unsub()
  core.events.emit('system.ready', 'system', { version: '2.0', mode: 'native' }, { timestamp: 2000 })
  assert.equal(received.length, 1)

  const healthy = []
  coreWithErr.events.on('room.enter', () => { throw new Error('boom') })
  coreWithErr.events.on('room.enter', e => healthy.push(e.payload.roomId))
  coreWithErr.events.emit('room.enter', 'room', { roomId: 'node_01', attempt: 1 })
  assert.equal(errorsCaught, 1)
  assert.deepEqual(healthy, ['node_01'])
})

test('Core EventBus enforces duplicate suppression, recursion guard, flood cap, and privacy sanitization', () => {
  const core = createCoreEngine({ maxLogEntries: 20 })

  const first = core.events.emit('camera.started', 'vision', { facing: 'user', width: 1280, height: 720 }, { dedupeKey: 'cam:start', dedupeWindowMs: 500, timestamp: 1000 })
  const dup = core.events.emit('camera.started', 'vision', { facing: 'user', width: 1280, height: 720 }, { dedupeKey: 'cam:start', dedupeWindowMs: 500, timestamp: 1200 })
  const afterWindow = core.events.emit('camera.started', 'vision', { facing: 'user', width: 1280, height: 720 }, { dedupeKey: 'cam:start', dedupeWindowMs: 500, timestamp: 1600 })
  assert.ok(first)
  assert.equal(dup, null)
  assert.ok(afterWindow)

  let depthRuns = 0
  core.events.on('terminal.command.executed', () => {
    depthRuns++
    core.events.emit('terminal.command.executed', 'terminal', { command: 'loop', ok: true, source: 'root' }, { timestamp: 2000 })
  })
  core.events.emit('terminal.command.executed', 'terminal', { command: 'loop', ok: true, source: 'root' }, { timestamp: 2000 })
  assert.ok(depthRuns <= 6)

  const dirtyPayload = { goal: 'observe', action: 'look', animation: 'idle', landmarks: [1, 2, 3], bitmap: 'raw' }
  const logged = core.events.emit('pip.action.selected', 'pip', dirtyPayload, { timestamp: 3000 })
  assert.equal('landmarks' in logged.payload, false)
  assert.equal('bitmap' in logged.payload, false)
  assert.ok(core.logger.size() <= 20)

  assert.equal('emit' in core.readOnlyEvents, false)
})

test('Lifecycle cleanup prevents listener accumulation across 10 repeated Room 01 enter/exit cycles', () => {
  const core = createCoreEngine()
  const baseListeners = core.events.listenerCount()

  for (let i = 1; i <= 10; i++) {
    core.events.emit('room.enter', 'room', { roomId: 'node_01', attempt: i }, { timestamp: i * 1000 })
    core.lifecycle.track('room:node_01', core.events.on('gesture.detected', () => {}))
    core.lifecycle.track('room:node_01', core.events.on('camera.started', () => {}))
    assert.equal(core.lifecycle.scopeSize('room:node_01'), 2)
    assert.equal(core.events.listenerCount(), baseListeners + 2)

    core.events.emit('room.exit', 'room', { roomId: 'node_01' }, { timestamp: i * 1000 + 500 })
    assert.equal(core.lifecycle.disposeScope('room:node_01'), 2)
    assert.equal(core.lifecycle.scopeSize('room:node_01'), 0)
    assert.equal(core.events.listenerCount(), baseListeners)
  }
})

test('A tracked cleanup run early leaves the scope, and reset clears listeners and the log', () => {
  const core = createCoreEngine()
  let disposed = 0
  const early = core.lifecycle.track('room:node_01', () => { disposed++ })
  core.lifecycle.track('room:node_01', () => { throw new Error('cleanup failure is isolated') })
  early()
  assert.equal(disposed, 1)
  assert.equal(core.lifecycle.scopeSize('room:node_01'), 1)
  assert.equal(core.lifecycle.disposeScope('room:node_01'), 1)
  assert.equal(disposed, 1)

  core.events.on('room.enter', () => {})
  core.events.emit('room.enter', 'room', { roomId: 'node_01', attempt: 1 })
  assert.ok(core.logger.size() > 0)
  core.reset()
  assert.equal(core.events.listenerCount(), 0)
  assert.equal(core.logger.size(), 0)
})
