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
  getPipBattery,
  publishPipBattery,
  watchPipBattery,
  resetPipMoodBridge,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

test('PIP battery reuses internalState.energy: drains slowly when moving, recovers when still or charging', () => {
  const ctrl = new PipInternalStateController({ energy: 0.5 })

  // Moving drains slowly
  ctrl.tick(60, { isSleeping: false, isMoving: true, idleSec: 0 })
  const afterMove = ctrl.getState().energy
  assert.ok(afterMove < 0.5 && afterMove > 0.4, `expected gentle slow drain, got ${afterMove}`)

  // Standing still recovers gently
  ctrl.tick(60, { isSleeping: false, isMoving: false, idleSec: 10 })
  const afterStill = ctrl.getState().energy
  assert.ok(afterStill > afterMove, 'standing still should recover energy')

  // Charging / sleeping recovers much faster
  ctrl.tick(60, { isSleeping: true, isMoving: false, isCharging: true, idleSec: 30 })
  const afterCharge = ctrl.getState().energy
  assert.ok(afterCharge - afterStill > 0.25, 'charging/sleeping should recharge faster than standing still')
})

test('Returning after a long absence restores PIP battery to 100%', () => {
  const t0 = 1_000_000
  // 2 minutes away: partial recharge
  const partial = recoverOfflineEnergy(0.15, t0, t0 + 2 * 60_000)
  assert.ok(partial > 0.3 && partial < 0.5, `expected partial recovery, got ${partial}`)

  // 15 minutes away (long absence): fully charged to 1.0
  const full = recoverOfflineEnergy(0.05, t0, t0 + 15 * 60_000)
  assert.equal(full, 1)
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
