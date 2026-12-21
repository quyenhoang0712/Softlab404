import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/camera/vision/hands'
      export * from './src/camera/vision/gesture/index'
      export * from './src/core/index'
      export { executeDevCommand } from './src/rooms/node_01/vision/workspaces/devTerminalEngine'
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  HandCounts,
  GestureProtocolRuntime,
  GestureRegistry,
  createDefaultGestureRegistry,
  isPointerPose,
  isOpenPalmPose,
  createCoreEngine,
  executeDevCommand,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

const poses = JSON.parse(await readFile(new URL('./hand-fixtures.json', import.meta.url), 'utf8'))

function makeHand(name = 'count2', { label = 'Right', score = 0.96, dx = 0, dy = 0, scale = 1 } = {}) {
  const points = poses[name].map(([x, y]) => ({
    x: 0.5 + dx + scale * (x - 0.5),
    y: 0.5 + dy + scale * (y - 0.5),
  }))
  return new HandCounts().read([{ points, label, score }], 1)[0]
}

test('Default registry preserves SGP-001 POINTER (active), omits SGP-002, and reserves SGP-003 HELLO', () => {
  const core = createCoreEngine()
  const rt = new GestureProtocolRuntime({ core })

  assert.ok(rt.registry.get('SGP-001')?.enabled)
  assert.equal(rt.registry.get('SGP-002'), undefined)
  assert.equal(rt.registry.get('SGP-003')?.enabled, false)

  const pointerHand = makeHand('count2')
  const snap = rt.observe([pointerHand], 1, 1000)
  assert.equal(snap.activeId, 'SGP-001')
  assert.equal(snap.phase, 'DETECTED')
  assert.equal(rt.isPointerHand(pointerHand), true)
  assert.equal(rt.getActiveGesture(), 'SGP-001')

  // Incorrect poses & low confidence are rejected cleanly
  for (const bad of [makeHand('count0'), makeHand('count3'), makeHand('count5'), makeHand('count2', { score: 0.4 })]) {
    const s = rt.observe([bad], 1, 1100)
    assert.equal(s.activeId, null)
    assert.equal(s.phase, 'IDLE')
    assert.equal(rt.isPointerHand(bad), false)
  }
})

test('GestureStateMachine handles full hold lifecycle, frame-rate invariance (15/30/60 FPS), interruption, and tracking loss', () => {
  const makeHoldRegistry = () => {
    const reg = new GestureRegistry()
    reg.register({
      id: 'TEST-HOLD',
      name: 'TEST_HOLD',
      enabled: true,
      requiredHands: 1,
      requiredPose: hands => hands.find(isOpenPalmPose) ?? null,
      holdDurationMs: 1000,
      confidenceThreshold: 0.6,
      cooldownMs: 450,
      maxGapMs: 350,
      priority: 80,
      targetCommand: { id: 'vision.test', payload: { ok: true } },
    })
    return reg
  }

  // 1) Frame-rate invariance across 15, 30, 60 FPS
  for (const dt of [1000 / 15, 1000 / 30, 1000 / 60]) {
    const core = createCoreEngine()
    let ran = 0
    const rt = new GestureProtocolRuntime({ core, registry: makeHoldRegistry(), onCommand: target => { if (target.id === 'vision.test') ran++ } })
    let confirmedAt = -1
    for (let t = 0; t <= 1200; t += dt) {
      const s = rt.observe([makeHand('count5')], 1, t)
      if (s.lastConfirmedId === 'TEST-HOLD' && confirmedAt < 0) confirmedAt = t
    }
    assert.equal(ran, 1)
    assert.ok(confirmedAt >= 1000 && confirmedAt <= 1000 + dt + 1)
  }

  // 2) Interrupted hold & tracking loss reset cleanly
  const core = createCoreEngine()
  const rt = new GestureProtocolRuntime({ core, registry: makeHoldRegistry() })
  for (let t = 0; t <= 700; t += 100) rt.observe([makeHand('count5')], 1, t)
  assert.equal(rt.getSnapshot(700).phase, 'CHARGING')
  rt.observe([makeHand('count0')], 1, 800)
  assert.equal(rt.getSnapshot(800).activeId, null)

  rt.reset()
  for (let t = 0; t <= 600; t += 100) rt.observe([makeHand('count5')], 1, t)
  rt.tick(1000)
  assert.equal(rt.getSnapshot(1000).activeId, null)
})

test('Repeated activation requires cooldown and pose release; gesture conflict resolves by priority', () => {
  const core = createCoreEngine()
  let runs = 0
  const reg = createDefaultGestureRegistry()
  reg.register({
    id: 'TEST-HIGH',
    name: 'HIGH_PRIORITY',
    enabled: true,
    requiredHands: 1,
    requiredPose: hands => hands.find(isPointerPose) ?? null,
    holdDurationMs: 500,
    confidenceThreshold: 0.6,
    cooldownMs: 300,
    maxGapMs: 350,
    priority: 90,
    targetCommand: { id: 'vision.test', payload: {} },
  })

  // Priority conflict: TEST-HIGH (90) wins over SGP-001 (10)
  assert.equal(reg.listEnabled()[0].id, 'TEST-HIGH')

  const rt = new GestureProtocolRuntime({ core, registry: reg, onCommand: target => { if (target.id === 'vision.test') runs++ } })
  for (let t = 0; t <= 500; t += 100) rt.observe([makeHand('count2')], 1, t)
  assert.equal(runs, 1)

  // Continuous hold without release does not re-trigger
  for (let t = 600; t <= 2000; t += 100) rt.observe([makeHand('count2')], 1, t)
  assert.equal(runs, 1)

  // Release to re-arm, then hold again -> triggers 2nd time
  rt.observe([], 1, 2100)
  for (let t = 2500; t <= 3000; t += 100) rt.observe([makeHand('count2')], 1, t)
  assert.equal(runs, 2)
})

test('Camera shutdown, Room exit/re-entry, and DevTerminal gesture diagnostics work cleanly', () => {
  const info = executeDevCommand('gesture', 'en', {
    cameraStatus: 'live',
    modelStatus: 'ready',
    backend: 'worker · wasm/cpu',
    inferenceFps: 24,
    renderFps: 60,
    latencyMs: 18,
    stages: [],
  })
  assert.equal(info.type, 'append')
  assert.ok(info.lines.some(l => l.text.includes('SGP-001 POINTER')))
  assert.ok(info.lines.some(l => l.text.includes('SGP-003 HELLO')))

  const core = createCoreEngine()
  const rt = new GestureProtocolRuntime({ core })
  for (let cycle = 1; cycle <= 5; cycle++) {
    core.events.emit('room.enter', 'room', { roomId: 'node_01', attempt: cycle }, { timestamp: cycle * 2000 })
    core.events.emit('camera.started', 'vision', { facing: 'user', width: 1280, height: 720 }, { timestamp: cycle * 2000 + 10 })
    rt.observe([makeHand('count2')], 1, cycle * 2000 + 50)
    assert.equal(rt.getSnapshot(cycle * 2000 + 50).activeId, 'SGP-001')
    core.events.emit('camera.stopped', 'vision', { reason: 'exit' }, { timestamp: cycle * 2000 + 100 })
    core.events.emit('room.exit', 'room', { roomId: 'node_01' }, { timestamp: cycle * 2000 + 110 })
    rt.reset()
    assert.equal(rt.getSnapshot(cycle * 2000 + 120).phase, 'IDLE')
    assert.equal(rt.getActiveGesture(), null)
  }
})
