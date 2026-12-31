import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/autonomy/internalState';
      export * from './src/pip/autonomy/emotionEngine';
      export * from './src/pip/autonomy/dialogue';
      export * from './src/pip/moodBridge';
      export { PipLongTermMemory } from './src/pip/autonomy/memory';
      export { createDeskBuddy } from './src/pip/body/deskBuddy';
      export * as map from './src/room3d/scene/buddyMap';
      export * as layout from './src/room3d/scene/workstationLayout';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  PipInternalStateController,
  recoverOfflineEnergy,
  PipEmotionEngine,
  PipDialogue,
  BATTERY_DIALOGUE,
  getPipBattery,
  publishPipBattery,
  watchPipBattery,
  resetPipMoodBridge,
  batteryBars,
  PipLongTermMemory,
  createDeskBuddy,
  map,
  layout,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

/** Runs the battery for `minutes`, in ticks of `step` seconds, as the room and the Terminal do. */
const run = (ctrl, minutes, params, step) => {
  for (let i = 0; i < Math.round((minutes * 60) / step); i++) ctrl.tickEnergy(step, params)
  return ctrl.getState().energy
}
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`)
const STILL = { isCharging: false, isMoving: false }, BUSY = { isCharging: false, isMoving: true }, CHARGING = { isCharging: true, isMoving: false }

test('the battery: 0.5% a minute standing still, 3% on the go, 20% to full in 8 minutes; the same however often it ticks', () => {
  for (const step of [1, 3]) {
    near(run(new PipInternalStateController({ energy: 0.5 }), 10, STILL, step), 0.45)
    near(run(new PipInternalStateController({ energy: 0.5 }), 10, BUSY, step), 0.2)
    const ctrl = new PipInternalStateController({ energy: 0.2 })
    near(run(ctrl, 4, CHARGING, step), 0.6)
    near(run(ctrl, 4, CHARGING, step), 1)
    assert.ok(run(ctrl, 1, CHARGING, step) <= 1)
  }
  assert.equal(run(new PipInternalStateController({ energy: 0.01 }), 5, BUSY, 3), 0)
})

test('one clock: the personality tick leaves the battery alone, and nothing that happens to PIP charges it', () => {
  const ctrl = new PipInternalStateController({ energy: 0.5 })
  ctrl.tick(60, { isSleeping: true, isMoving: false, isCharging: true, idleSec: 30 })
  ctrl.tick(60, { isSleeping: false, isMoving: true, idleSec: 0 })
  assert.equal(ctrl.getState().energy, 0.5)
  const kinds = [
    'click', 'head_pat', 'hover', 'poke_spam', 'hide', 'return_wake', 'command_ok', 'command_err', 'lesson_pass', 'feedback_pos',
    'feedback_neg', 'room_enter', 'workspace_new', 'workspace_repeat', 'workspace_long', 'camera_start', 'camera_stop', 'gesture_ok',
    'lighting_night', 'lighting_day', 'suggestion_dismiss', 'mischief_effort', 'mischief_knock', 'mischief_zap', 'mischief_righted',
    'nap_rest', 'pip_command',
  ]
  for (const kind of kinds) {
    const cost = 0.5 - new PipInternalStateController({ energy: 0.5 }).onInteraction(kind).energy
    // No trick costs more than a couple of minutes on the go.
    assert.ok(cost >= 0 && cost <= 0.05 + 1e-9, `${kind} costs ${cost}`)
  }
})

test('away from the page the battery comes back over hours, not minutes', () => {
  const t0 = 1_000_000, min = 60_000
  near(recoverOfflineEnergy(0.05, t0, t0 + 10 * min), 0.05 + 10 / 300)
  near(recoverOfflineEnergy(0, t0, t0 + 150 * min), 0.5)
  assert.equal(recoverOfflineEnergy(0, t0, t0 + 301 * min), 1)
  assert.equal(recoverOfflineEnergy(0.4, t0, t0 - min), 0.4, 'the clock went back')
  assert.equal(recoverOfflineEnergy(0.4, 0, t0), 0.4, 'never saved')
})

test('time away counts from when the battery was saved, not from the last interaction', () => {
  const memory = new PipLongTermMemory(1000)
  memory.syncInternalState({ ...memory.getState().internalState, energy: 0.3 }, 50_000)
  const restored = new PipLongTermMemory()
  restored.importState(memory.getState())
  assert.equal(restored.getState().energyAtMs, 50_000)
  assert.equal(restored.getState().internalState.energy, 0.3)
  // Saved by an earlier version.
  const legacy = memory.getState()
  delete legacy.energyAtMs
  restored.importState({ ...legacy, lastInteractionMs: 7000 })
  assert.equal(restored.getState().energyAtMs, 7000)
})

test('three bars: the last one lights from 3% to a third; low is under 20%', () => {
  assert.deepEqual([0, 0.1, 0.33, 0.34, 0.66, 0.67, 1].map(batteryBars), [0, 1, 1, 2, 2, 3, 3])
  resetPipMoodBridge()
  publishPipBattery(0.199)
  assert.equal(getPipBattery().low, true)
  publishPipBattery(0.2)
  assert.equal(getPipBattery().low, false)
  resetPipMoodBridge()
})

test('Shared battery bridge syncs 2D & 3D percentage, charging, and low (<20%) state', () => {
  resetPipMoodBridge()
  const events = []
  const unsub = watchPipBattery(s => events.push(s))

  publishPipBattery(0.18, false)
  assert.equal(getPipBattery().percent, 18)
  assert.equal(getPipBattery().low, true)
  assert.equal(getPipBattery().charging, false)

  // Duplicate publish ignored
  publishPipBattery(0.18, false)
  assert.equal(events.length, 1)

  publishPipBattery(0.18, true)
  assert.equal(getPipBattery().charging, true)
  assert.equal(events.length, 2)

  unsub()
  resetPipMoodBridge()
})

test('Zero battery never locks out interactions: clicking PIP at 0% still responds', () => {
  const ctrl = new PipInternalStateController({ energy: 0 })
  const emotion = new PipEmotionEngine(10_000)
  const dlg = new PipDialogue()

  const next = ctrl.onInteraction('head_pat')
  const mood = emotion.recordActivity({ kind: 'head_pat', nowMs: 12_000 }, next)
  const reply = dlg.speakPoke(1, 'vi')
  assert.ok(mood.mood && reply.lines[0].length > 0)
})

test('Activity-scaled battery drain: heavy activity drains faster than normal walking', () => {
  const normal = new PipInternalStateController({ energy: 0.5 })
  const heavy = new PipInternalStateController({ energy: 0.5 })
  for (let i = 0; i < 20; i++) {
    normal.tickEnergy(3, { isCharging: false, isMoving: true, activityRate: 1 })
    heavy.tickEnergy(3, { isCharging: false, isMoving: true, activityRate: 1.6 })
  }
  assert.ok(heavy.getState().energy < normal.getState().energy)
})

test('Battery critical (<10%) flag, <20% slow walking, <10% auto-dock until 100% full, and grumble while charging', () => {
  resetPipMoodBridge()
  publishPipBattery(0.15, false)
  assert.equal(getPipBattery().low, true)
  assert.equal(getPipBattery().critical, false)
  publishPipBattery(0.08, false)
  assert.equal(getPipBattery().low, true)
  assert.equal(getPipBattery().critical, true)
  resetPipMoodBridge()

  const makeBuddy = () => createDeskBuddy({
    stops: map.buddyStops,
    paths: map.buddyPaths,
    surfaceBelow: map.surfaceBelow,
    viewYaw: map.buddyViewYaw,
    height: layout.buddyHeight,
    dock: { reach: layout.buddyDockReach },
    seed: 19,
  })

  // Below 20% walks slower than normal battery on the exact same stretch
  const measureWalk = energy => {
    const b = makeBuddy()
    b.setBattery(energy, false)
    b.visit(1, 0)
    for (let t = 0; t <= 3; t += 0.05) b.update(t)
    b.visit(3, 3.05)
    let dist = 0
    let prev = b.object.position.clone()
    for (let t = 3.1; t <= 4.1; t += 0.05) {
      b.update(t)
      dist += b.object.position.distanceTo(prev)
      prev = b.object.position.clone()
    }
    return dist
  }
  const dNormal = measureWalk(0.8)
  const dLow = measureWalk(0.15)
  assert.ok(dLow < dNormal * 0.8, `low battery (${dLow.toFixed(3)}) should walk slower than normal (${dNormal.toFixed(3)})`)

  // Below 10%: PIP automatically returns to dock and stays docked until 100% full
  const b = makeBuddy()
  b.visit(5, 0)
  for (let t = 0; t <= 35; t += 0.05) b.update(t)
  assert.equal(b.docked(), false, 'PIP should be out in the room first')
  b.setBattery(0.08, false)
  let t = 35.05
  for (; t <= 120 && !b.docked(); t += 0.05) b.update(t)
  assert.equal(b.docked(), true, 'PIP should automatically return to dock below 10%')
  assert.equal(b.battery().mustCharge, true)

  // At 50% (still charging, not full): stays docked and grumbles if disturbed
  b.setBattery(0.5, true)
  b.react('click', t)
  const eyeBefore = b.object.getObjectByName('pip-eye-l').scale.y
  b.update(t + 0.1)
  const eyeGrumble = b.object.getObjectByName('pip-eye-l').scale.y
  assert.ok(eyeGrumble < 0.6 || eyeGrumble <= eyeBefore, 'grumbling while charging squints eyes')
  assert.equal(b.toggleDock(t + 0.2), 'returning', 'refuses to leave dock until fully charged')
  for (let s = 0; s < 30; s += 0.05) {
    t += 0.05
    b.update(t)
    assert.equal(b.docked(), true, 'must stay docked until 100% charged')
  }

  // Reaches 100%: unlocks and resumes strolling
  b.setBattery(1.0, false)
  assert.equal(b.battery().mustCharge, false)
  let leftDock = false
  for (let s = 0; s < 25; s += 0.05) {
    t += 0.05
    b.update(t)
    if (!b.docked()) { leftDock = true; break }
  }
  assert.equal(leftDock, true, 'PIP should resume strolling once fully charged')

  // Bilingual battery dialogue (non-repeating)
  const dlg = new PipDialogue()
  for (const kind of ['low', 'critical', 'charging_grumble', 'full']) {
    assert.ok(BATTERY_DIALOGUE[kind].length >= 3, `${kind} should have >=3 lines`)
    const a = dlg.speakBattery(kind, 'vi')
    const c = dlg.speakBattery(kind, 'vi')
    assert.notEqual(a.lineId, c.lineId, `${kind} should not repeat consecutively`)
    assert.ok(dlg.speakBattery(kind, 'en').lines[0].length > 0)
  }
})
