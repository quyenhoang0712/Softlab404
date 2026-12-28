import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/scene/buddyFeelings';
      export { createDeskBuddy, createBuddyDriver, groundUnder } from './src/scene/deskBuddy';
      export {
        FEELINGS_PUBLISH_THRESHOLD,
        feelingsChangedVisibly,
        getPipMood,
        publishPipMood,
        resetPipMoodBridge,
        watchPipMood,
      } from './src/pip/moodBridge';
      export { FEELING_EMOTIONS } from './src/pip/feelings/feelingsModel';
      export * as map from './src/scene/buddyMap';
      export * as layout from './src/scene/workstationLayout';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  EMOTION_PROFILES,
  FACE_TAU,
  POSTURE_TAU,
  GESTURE_COOLDOWN_SEC,
  BUDDY_GESTURE_KINDS,
  UPBEAT_HIGH,
  UPBEAT_LOW,
  BLUSH_HIGH,
  BLUSH_LOW,
  blendFeelings,
  cloneProfile,
  easeProfile,
  hysteresisSwitch,
  pickFeelingGesture,
  createDeskBuddy,
  createBuddyDriver,
  groundUnder,
  FEELINGS_PUBLISH_THRESHOLD,
  feelingsChangedVisibly,
  publishPipMood,
  resetPipMoodBridge,
  watchPipMood,
  FEELING_EMOTIONS,
  map,
  layout,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

/** Builds a valid Feelings object from partial emotion probabilities. */
function makeFeelings(probs, { valence = 0, arousal = 0.5 } = {}) {
  const p = { happy: 0, sad: 0, sulky: 0, excited: 0, shy: 0, sleepy: 0, ...probs }
  const ranked = [...FEELING_EMOTIONS].sort((a, b) => p[b] - p[a])
  return { p, valence, arousal, top: ranked[0], second: ranked[1] }
}

function makeBuddy(seed = 1207) {
  return createDeskBuddy({
    stops: map.buddyStops,
    paths: map.buddyPaths,
    surfaceBelow: map.surfaceBelow,
    isWalkClear: map.isWalkClear,
    viewYaw: map.buddyViewYaw,
    height: layout.buddyHeight,
    dock: { reach: layout.buddyDockReach },
    seed,
  })
}

const part = (buddy, name) => buddy.object.getObjectByName(`pip-${name}`)

const NUMERIC_SCALARS = [
  'speedScale', 'stepScale', 'pitch', 'roll', 'bob', 'bobFreq', 'bobAmp',
  'arms', 'calm', 'antennaBase', 'antennaFreq', 'antennaAmp', 'eyeY', 'mouthY', 'blush', 'upbeat',
]

function assertProfilesClose(actual, expected, eps = 1e-9, label = '') {
  for (const k of NUMERIC_SCALARS) {
    assert.ok(
      Math.abs(actual[k] - expected[k]) <= eps,
      `${label}${k}: expected ${expected[k]}, got ${actual[k]}`,
    )
  }
  for (const pair of ['eyeL', 'eyeR', 'mouth']) {
    for (const idx of [0, 1]) {
      assert.ok(
        Math.abs(actual[pair][idx] - expected[pair][idx]) <= eps,
        `${label}${pair}[${idx}]: expected ${expected[pair][idx]}, got ${actual[pair][idx]}`,
      )
    }
  }
}

test('a pure feeling equals its profile and single labels match EMOTION_PROFILES', () => {
  for (const em of FEELING_EMOTIONS) {
    const blended = blendFeelings(makeFeelings({ [em]: 1 }, { valence: 0, arousal: 0.5 }))
    assertProfilesClose(blended, EMOTION_PROFILES[em], 1e-12, `pure ${em} `)
  }
  for (const label of ['happy', 'bored', 'tired', 'curious', 'sad', 'sulky', 'excited', 'shy', 'sleepy']) {
    const blended = blendFeelings(label)
    assertProfilesClose(blended, EMOTION_PROFILES[label], 1e-12, `label ${label} `)
  }
})

test('halfway mixtures lie strictly between their parents, 45/35 sulky+happy differs from 90% sulky, and <0.08 noise is dropped', () => {
  const half = blendFeelings(makeFeelings({ happy: 0.5, sulky: 0.5 }))
  const h = EMOTION_PROFILES.happy
  const s = EMOTION_PROFILES.sulky

  for (const k of NUMERIC_SCALARS) {
    const lo = Math.min(h[k], s[k])
    const hi = Math.max(h[k], s[k])
    assert.ok(half[k] >= lo - 1e-9 && half[k] <= hi + 1e-9, `${k} out of bounds: ${half[k]} not in [${lo}, ${hi}]`)
    if (Math.abs(hi - lo) > 1e-6) {
      assert.ok(half[k] > lo && half[k] < hi, `${k} not strictly between: ${half[k]}`)
    }
  }
  for (const pair of ['eyeL', 'eyeR', 'mouth']) {
    for (const idx of [0, 1]) {
      const lo = Math.min(h[pair][idx], s[pair][idx])
      const hi = Math.max(h[pair][idx], s[pair][idx])
      if (Math.abs(hi - lo) > 1e-6) {
        assert.ok(half[pair][idx] > lo && half[pair][idx] < hi, `${pair}[${idx}] not strictly between`)
      }
    }
  }

  // 45% sulky + 35% happy vs 90% sulky (both with trace noise under 0.08)
  const mixed = blendFeelings(makeFeelings({ sulky: 0.45, happy: 0.35, sad: 0.05, excited: 0.05, shy: 0.05, sleepy: 0.05 }))
  const mostlySulky = blendFeelings(makeFeelings({ sulky: 0.9, happy: 0.02, sad: 0.02, excited: 0.02, shy: 0.02, sleepy: 0.02 }))
  assertProfilesClose(mostlySulky, EMOTION_PROFILES.sulky, 1e-12, 'sub-0.08 noise ignored ')
  assert.ok(mixed.pitch < mostlySulky.pitch - 0.04, 'mixed sulky+happy should slouch less than 90% sulky')
  assert.ok(mixed.speedScale > mostlySulky.speedScale + 0.1, 'mixed sulky+happy should move faster than 90% sulky')
  assert.ok(mixed.blush === 0, '0.05 shy trace should be excluded below 0.08')

  // Arousal scales tempo 0.8..1.2; valence biases only mouth and antenna base
  const lowA = blendFeelings(makeFeelings({ happy: 1 }, { arousal: 0, valence: 0 }))
  const highA = blendFeelings(makeFeelings({ happy: 1 }, { arousal: 1, valence: 0 }))
  for (const k of ['speedScale', 'stepScale', 'bobFreq', 'bobAmp', 'antennaFreq']) {
    assert.ok(Math.abs(lowA[k] / h[k] - 0.8) < 1e-9, `low arousal ${k}`)
    assert.ok(Math.abs(highA[k] / h[k] - 1.2) < 1e-9, `high arousal ${k}`)
  }
  assert.equal(lowA.pitch, h.pitch)
  assert.equal(highA.eyeY, h.eyeY)

  const negV = blendFeelings(makeFeelings({ sad: 1 }, { arousal: 0.5, valence: -1 }))
  const posV = blendFeelings(makeFeelings({ sad: 1 }, { arousal: 0.5, valence: 1 }))
  assert.ok(posV.mouthY > negV.mouthY && posV.mouth[0] > negV.mouth[0])
  assert.ok(posV.antennaBase < negV.antennaBase, 'positive valence perks antenna slightly')
  assert.equal(posV.pitch, negV.pitch, 'valence must not alter torso pitch')
  assert.equal(posV.speedScale, negV.speedScale, 'valence must not alter walk speed')
  assert.equal(posV.eyeY, negV.eyeY, 'valence must not alter eye height')
})

test('no jump over 0.03 rad or 0.3 units at 60 fps when feelings flip from happy to sulky, including late at nowSec = 5000', () => {
  for (const startSec of [0, 4990]) {
    const buddy = makeBuddy(77)
    buddy.setRoutine('stay')
    buddy.setFeelings(makeFeelings({ happy: 1 }, { valence: 0.7, arousal: 0.7 }))
    // Move PIP out onto the desk (stop 2, clear of dock so posture is active) and settle there.
    buddy.visit(2, startSec)
    let t = startSec
    const dt = 1 / 60
    const flipAt = startSec === 0 ? 12 : 5000
    while (t < flipAt) {
      t += dt
      buddy.update(t)
      // Keep PIP out at stop 2 rather than wandering home during the flip window.
      if (buddy.standingAt() === 2) buddy.attend(t)
    }
    assert.equal(buddy.standingAt(), 2, `expected PIP at stop 2 before flip at ${flipAt}`)

    const torso = part(buddy, 'torso')
    const antenna = part(buddy, 'antenna')
    const armL = part(buddy, 'arm-l')
    const armR = part(buddy, 'arm-r')
    const eyeL = part(buddy, 'eye-l')
    const mouth = part(buddy, 'mouth')

    const snapshot = () => ({
      torsoY: torso.position.y,
      torsoRx: torso.rotation.x,
      torsoRz: torso.rotation.z,
      antRx: antenna.rotation.x,
      antRz: antenna.rotation.z,
      armLx: armL.rotation.x,
      armRx: armR.rotation.x,
      eyeY: eyeL.position.y,
      mouthY: mouth.position.y,
      mouthSx: mouth.scale.x,
      mouthSy: mouth.scale.y,
    })

    // Flip abruptly from high-arousal happy to low-arousal sulky right at flipAt (including nowSec = 5000).
    let prev = snapshot()
    buddy.setFeelings(makeFeelings({ sulky: 1 }, { valence: -0.8, arousal: 0.1 }))

    let maxRotJump = 0
    let maxUnitJump = 0
    for (let i = 0; i < 60 * 5; i++) {
      t += dt
      buddy.attend(t)
      buddy.update(t)
      const cur = snapshot()
      for (const k of ['torsoRx', 'torsoRz', 'antRx', 'antRz', 'armLx', 'armRx']) {
        maxRotJump = Math.max(maxRotJump, Math.abs(cur[k] - prev[k]))
      }
      for (const k of ['torsoY', 'eyeY', 'mouthY', 'mouthSx', 'mouthSy']) {
        maxUnitJump = Math.max(maxUnitJump, Math.abs(cur[k] - prev[k]))
      }
      prev = cur
    }

    assert.ok(maxRotJump <= 0.03, `start=${startSec}: rotation jump ${maxRotJump.toFixed(4)} rad exceeded 0.03`)
    assert.ok(maxUnitJump <= 0.3, `start=${startSec}: position/scale jump ${maxUnitJump.toFixed(4)} units exceeded 0.3`)
  }
})

test('easeProfile and DeskBuddy produce the same result at 30 fps and 120 fps within 2%', () => {
  // 1. Pure easeProfile frame-rate independence across face (0.6 s) and posture (1.2 s) time constants.
  const runEase = fps => {
    const cur = cloneProfile(EMOTION_PROFILES.happy)
    const tgt = blendFeelings(makeFeelings({ sulky: 0.7, sad: 0.3 }, { valence: -0.5, arousal: 0.2 }))
    const steps = Math.round(fps * 1.0)
    const dt = 1 / fps
    for (let i = 0; i < steps; i++) easeProfile(cur, tgt, dt)
    return cur
  }
  const e30 = runEase(30)
  const e120 = runEase(120)
  assert.ok(FACE_TAU < POSTURE_TAU, 'face should react faster than posture')
  for (const k of NUMERIC_SCALARS) {
    const denom = Math.max(0.1, Math.abs(e120[k]))
    assert.ok(Math.abs(e30[k] - e120[k]) / denom < 0.02, `easeProfile ${k}: 30fps=${e30[k]} vs 120fps=${e120[k]}`)
  }
  for (const pair of ['eyeL', 'eyeR', 'mouth']) {
    for (const idx of [0, 1]) {
      const denom = Math.max(0.1, Math.abs(e120[pair][idx]))
      assert.ok(Math.abs(e30[pair][idx] - e120[pair][idx]) / denom < 0.02, `easeProfile ${pair}[${idx}] diverged`)
    }
  }

  // 2. Full DeskBuddy pose (eased posture, face, and integrated phase) matches at 30 fps vs 120 fps.
  const runBuddyAt = fps => {
    const b = makeBuddy(19)
    b.setFeelings(makeFeelings({ happy: 1 }, { valence: 0.6, arousal: 0.8 }))
    b.visit(2, 0)
    b.update(0)
    let t = 0
    const dt = 1 / fps
    for (let i = 0; i < fps * 10; i++) {
      t += dt
      if (b.standingAt() === 2) b.attend(t)
      b.update(t)
    }
    b.setFeelings(makeFeelings({ sad: 0.6, shy: 0.4 }, { valence: -0.4, arousal: 0.25 }))
    for (let i = 0; i < fps * 1.0; i++) {
      t += dt
      b.attend(t)
      b.update(t)
    }
    const torso = part(b, 'torso')
    const armL = part(b, 'arm-l')
    const eyeL = part(b, 'eye-l')
    const mouth = part(b, 'mouth')
    return {
      pitch: torso.rotation.x,
      roll: torso.rotation.z,
      armX: armL.rotation.x,
      eyeY: eyeL.position.y,
      mouthY: mouth.position.y,
      mouthX: mouth.scale.x,
    }
  }
  const b30 = runBuddyAt(30)
  const b120 = runBuddyAt(120)
  for (const k of Object.keys(b120)) {
    const denom = Math.max(0.1, Math.abs(b120[k]))
    assert.ok(Math.abs(b30[k] - b120[k]) / denom < 0.02, `DeskBuddy ${k}: 30fps=${b30[k]} vs 120fps=${b120[k]}`)
  }
})

test('easeProfile and blendFeelings(input, out) reuse objects with zero per-frame allocations', () => {
  const cur = cloneProfile(EMOTION_PROFILES.happy)
  const tgt = cloneProfile(EMOTION_PROFILES.sulky)
  const eyeLRef = cur.eyeL
  const eyeRRef = cur.eyeR
  const mouthRef = cur.mouth
  const tgtEyeLRef = tgt.eyeL
  const tgtEyeRRef = tgt.eyeR
  const tgtMouthRef = tgt.mouth

  const mix = makeFeelings({ sulky: 0.6, shy: 0.4 }, { valence: -0.3, arousal: 0.4 })
  const returned = blendFeelings(mix, tgt)
  assert.equal(returned, tgt, 'blendFeelings with out must return the same object')
  assert.equal(tgt.eyeL, tgtEyeLRef)
  assert.equal(tgt.eyeR, tgtEyeRRef)
  assert.equal(tgt.mouth, tgtMouthRef)

  let stillMoving = true
  for (let i = 0; i < 900; i++) {
    stillMoving = easeProfile(cur, tgt, 1 / 60)
    assert.equal(cur.eyeL, eyeLRef)
    assert.equal(cur.eyeR, eyeRRef)
    assert.equal(cur.mouth, mouthRef)
  }
  assert.equal(stillMoving, false, 'easeProfile should settle and stop requesting frames')

  // Repeated easing on settled state should stay false and allocate nothing.
  for (let i = 0; i < 5000; i++) {
    assert.equal(easeProfile(cur, tgt, 1 / 60), false)
  }
})

test('speaking label wins while speaking, then the blend returns, and hysteresis avoids switch chatter', () => {
  // Hysteresis check
  let up = false
  up = hysteresisSwitch(up, 0.5, UPBEAT_HIGH, UPBEAT_LOW)
  assert.equal(up, false)
  up = hysteresisSwitch(up, 0.56, UPBEAT_HIGH, UPBEAT_LOW)
  assert.equal(up, true)
  up = hysteresisSwitch(up, 0.45, UPBEAT_HIGH, UPBEAT_LOW)
  assert.equal(up, true, 'must stay upbeat above low threshold')
  up = hysteresisSwitch(up, 0.39, UPBEAT_HIGH, UPBEAT_LOW)
  assert.equal(up, false)

  let bl = false
  bl = hysteresisSwitch(bl, 0.3, BLUSH_HIGH, BLUSH_LOW)
  assert.equal(bl, false)
  bl = hysteresisSwitch(bl, 0.36, BLUSH_HIGH, BLUSH_LOW)
  assert.equal(bl, true)
  bl = hysteresisSwitch(bl, 0.25, BLUSH_HIGH, BLUSH_LOW)
  assert.equal(bl, true)
  bl = hysteresisSwitch(bl, 0.19, BLUSH_HIGH, BLUSH_LOW)
  assert.equal(bl, false)

  // Speaking override on DeskBuddy
  const b = makeBuddy(5)
  b.setFeelings(makeFeelings({ shy: 0.85, sad: 0.15 }))
  b.visit(2, 0)
  let t = 0
  for (let i = 0; i < 60 * 10; i++) {
    t += 1 / 60
    if (b.standingAt() === 2) b.attend(t)
    b.update(t)
  }
  const blushL = part(b, 'blush-l')
  const torso = part(b, 'torso')
  assert.equal(blushL.visible, true, 'shy blend should show blush')
  const shyPitch = torso.rotation.x

  // Speaking an excited line wins for that line
  b.setSpeaking(true)
  b.setEmotion('excited')
  for (let i = 0; i < 60 * 5; i++) {
    t += 1 / 60
    b.attend(t)
    b.update(t)
  }
  assert.equal(blushL.visible, false, 'excited speaking label should clear blush')
  assert.ok(torso.rotation.x < shyPitch - 0.12, 'excited speaking label should lift posture')

  // Line ends -> shy blend returns
  b.setSpeaking(false)
  b.setEmotion(null)
  for (let i = 0; i < 60 * 5; i++) {
    t += 1 / 60
    b.attend(t)
    b.update(t)
  }
  assert.equal(blushL.visible, true, 'shy blend should return after speaking ends')
  assert.ok(Math.abs(torso.rotation.x - shyPitch) < 0.05)
})

test('moodBridge publishes feelings only on a change of 0.04 in any value (including cumulative drift)', () => {
  resetPipMoodBridge()
  const baseFeelings = makeFeelings({ sulky: 0.5, happy: 0.5 }, { valence: 0, arousal: 0.5 })
  const baseMood = {
    mood: 'happy',
    intensity: 0.5,
    scores: { happy: 0.5, bored: 0.3, tired: 0.1, curious: 0.4 },
    reason: { vi: 'Bình thường', en: 'Steady' },
    sinceMs: 1000,
    emotion3d: { emotion: 'sulky', reason: { vi: 'Dỗi', en: 'Sulky' }, sinceMs: 1000 },
    feelings: baseFeelings,
  }
  assert.equal(FEELINGS_PUBLISH_THRESHOLD, 0.04)

  const events = []
  const unsub = watchPipMood(state => events.push(state))
  publishPipMood(baseMood)
  assert.equal(events.length, 1)

  // Small 0.02 drift -> suppressed
  const driftSmall = makeFeelings({ sulky: 0.52, happy: 0.48 }, { valence: 0.01, arousal: 0.51 })
  assert.equal(feelingsChangedVisibly(baseFeelings, driftSmall), false)
  publishPipMood({ ...baseMood, feelings: driftSmall })
  assert.equal(events.length, 1, 'sub-0.04 drift must not publish')

  // Another 0.02 drift (total 0.04 from last published) -> publishes!
  const driftVisible = makeFeelings({ sulky: 0.54, happy: 0.46 }, { valence: 0.01, arousal: 0.51 })
  assert.equal(feelingsChangedVisibly(baseFeelings, driftVisible), true)
  publishPipMood({ ...baseMood, feelings: driftVisible })
  assert.equal(events.length, 2, 'cumulative 0.04 drift must publish')

  // Arousal-only change of 0.05 -> publishes!
  const arousalJump = makeFeelings({ sulky: 0.54, happy: 0.46 }, { valence: 0.01, arousal: 0.56 })
  publishPipMood({ ...baseMood, feelings: arousalJump })
  assert.equal(events.length, 3, 'arousal change >= 0.04 must publish')

  unsub()
  resetPipMoodBridge()
})

test('feeling gestures are spaced at least 25 s apart, skipped when speaking/hidden/asleep/held, and stay on surface', () => {
  // Pure cooldown check
  const lastAt = { sulky: -Infinity, shy: -Infinity, sad: -Infinity, excited: -Infinity, sleepy: -Infinity }
  const probs = makeFeelings({ sulky: 0.9, happy: 0.1 }).p
  assert.equal(pickFeelingGesture(probs, 10, lastAt, () => 0.1), 'sulky')
  lastAt.sulky = 10
  assert.equal(pickFeelingGesture(probs, 10 + GESTURE_COOLDOWN_SEC - 0.1, lastAt, () => 0.1), null)
  assert.equal(pickFeelingGesture(probs, 10 + GESTURE_COOLDOWN_SEC, lastAt, () => 0.1), 'sulky')

  // End-to-end on DeskBuddy across all 5 gesture feelings
  for (const kind of BUDDY_GESTURE_KINDS) {
    const b = makeBuddy(31)
    b.setRoutine('stay')
    b.setFeelings(makeFeelings({ [kind]: 0.9, happy: 0.1 }))
    const starts = []
    let prev = null
    let sawHopLift = false
    let maxPosShift = 0
    const homePos = b.object.position.clone()

    for (let t = 0; t <= 90; t += 0.05) {
      b.update(t)
      const g = b.gesture()
      if (g && g !== prev) starts.push({ kind: g, t })
      prev = g
      if (g === 'excited' && b.object.position.y > homePos.y + 0.01) sawHopLift = true
      // Gestures must never slide PIP laterally off its surface.
      maxPosShift = Math.max(maxPosShift, Math.hypot(b.object.position.x - homePos.x, b.object.position.z - homePos.z))
    }

    assert.ok(starts.length >= 2, `${kind}: expected at least 2 gestures in 90 s, saw ${starts.length}`)
    assert.ok(starts.every(s => s.kind === kind), `${kind}: unexpected gesture kind`)
    for (let i = 1; i < starts.length; i++) {
      assert.ok(
        starts[i].t - starts[i - 1].t >= GESTURE_COOLDOWN_SEC - 1e-6,
        `${kind}: gesture repeated after ${(starts[i].t - starts[i - 1].t).toFixed(2)} s (< ${GESTURE_COOLDOWN_SEC} s)`,
      )
    }
    assert.ok(maxPosShift < 1e-9, `${kind}: gesture moved PIP laterally by ${maxPosShift}`)
    if (kind === 'excited') assert.ok(sawHopLift, 'excited gesture should produce a small hop')
  }

  // Skipped when speaking, held (pointer attention), asleep, or hidden
  for (const reason of ['speaking', 'held', 'asleep', 'hidden']) {
    const b = makeBuddy(17)
    b.setRoutine(reason === 'asleep' ? 'sleep' : reason === 'hidden' ? 'away' : 'stay')
    b.setFeelings(makeFeelings({ sad: 0.95, happy: 0.05 }))
    if (reason === 'speaking') b.setSpeaking(true)
    let sawGesture = false
    for (let t = 0; t <= 40; t += 0.05) {
      if (reason === 'held') b.attend(t)
      b.update(t)
      if (b.gesture() !== null) sawGesture = true
    }
    assert.equal(sawGesture, false, `gesture must be skipped while ${reason}`)
  }

  // Out in the room: gestures still keep PIP on its surface
  const walker = makeBuddy(44)
  walker.setFeelings(makeFeelings({ sulky: 0.55, sad: 0.45 }))
  for (let t = 0; t <= 65; t += 0.05) {
    walker.update(t)
    const { x, y, z } = walker.object.position
    const g = groundUnder(map.surfaceBelow, x, z, walker.object.rotation.y, walker.object.scale.x, y)
    if (walker.gesture() && walker.gesture() !== 'excited') {
      assert.ok(Math.abs(y - g) < 0.005, `gesture ${walker.gesture()} lifted PIP off surface: y=${y} vs g=${g}`)
    }
  }
})

test('reduced motion disables gestures and oscillation while still updating face and still posture', () => {
  // 1. Out of dock with setReducedMotion(true): still posture and face change, zero oscillation, no gestures.
  const b = makeBuddy(21)
  b.visit(2, 0)
  let t = 0
  for (; t <= 8; t += 0.05) {
    if (b.standingAt() === 2) b.attend(t)
    b.update(t)
  }
  assert.equal(b.standingAt(), 2)

  b.setReducedMotion(true)
  b.setFeelings(makeFeelings({ happy: 1 }, { valence: 0.5, arousal: 0.8 }))
  const torso = part(b, 'torso')
  const antenna = part(b, 'antenna')
  const eyeL = part(b, 'eye-l')
  const mouth = part(b, 'mouth')

  const happyPose = {
    pitch: torso.rotation.x,
    torsoY: torso.position.y,
    antZ: antenna.rotation.z,
    eyeScaleY: eyeL.scale.y,
    mouthScaleX: mouth.scale.x,
  }

  // Running frames under reduced motion must produce zero oscillation and zero gestures.
  for (let i = 0; i < 60 * 30; i++) {
    t += 1 / 60
    b.attend(t)
    b.update(t)
    assert.equal(b.gesture(), null, 'no gesture under reduced motion')
    assert.equal(torso.position.y, happyPose.torsoY, 'no bob oscillation under reduced motion')
    assert.equal(antenna.rotation.z, happyPose.antZ, 'no antenna oscillation under reduced motion')
    assert.equal(torso.scale.y, 1, 'no breathing oscillation under reduced motion')
  }

  // Changing feelings under reduced motion still updates face and still posture.
  b.setFeelings(makeFeelings({ sad: 1 }, { valence: -0.6, arousal: 0.2 }))
  assert.ok(torso.rotation.x > happyPose.pitch + 0.15, 'still posture should change to sad slouch')
  assert.ok(eyeL.scale.y < happyPose.eyeScaleY - 0.1, 'face eyes should change to sad')
  assert.ok(mouth.scale.x < happyPose.mouthScaleX - 0.4, 'face mouth should change to sad')

  // 2. Via createBuddyDriver with reducedMotion: true: stays docked, moving is false, face still updates.
  const docked = makeBuddy(22)
  const driver = createBuddyDriver(docked)
  docked.setFeelings(makeFeelings({ happy: 1 }))
  const f1 = driver.frame(1, { running: true, revealed: true, reducedMotion: true })
  assert.equal(f1.mode, 'rest')
  assert.equal(f1.moving, false)
  const happyMouthX = part(docked, 'mouth').scale.x

  docked.setFeelings(makeFeelings({ shy: 1 }))
  const f2 = driver.frame(2, { running: true, revealed: true, reducedMotion: true })
  assert.equal(f2.mode, 'rest')
  assert.equal(f2.moving, false)
  assert.equal(part(docked, 'blush-l').visible, true, 'shy blush should show in reduced motion')
  assert.ok(part(docked, 'mouth').scale.x < happyMouthX - 0.4, 'mouth should update in reduced motion')
})

test('2D curious mood passed separately restores curious wandering even when 6D feelings are happy', () => {
  const objectPoiCount = visits => visits.filter(name => {
    const s = map.buddyStops.find(x => x.name === name)
    return Boolean(s?.poi && s.poi.kind !== 'dock' && s.poi.kind !== 'rug')
  }).length

  const collect = (wanderMood, feelings) => {
    const visited = []
    for (const seed of [7, 42, 99]) {
      const b = makeBuddy(seed)
      b.setFeelings(feelings)
      b.setWanderMood(wanderMood)
      assert.equal(b.emotion(), wanderMood)
      let prev = b.standingAt()
      for (let t = 0; t <= 220; t += 0.05) {
        b.update(t)
        const cur = b.standingAt()
        if (cur !== null && cur !== prev) {
          visited.push(map.buddyStops[cur].name)
          prev = cur
        }
      }
    }
    return visited
  }

  const happyFeelings = makeFeelings({ happy: 0.7, excited: 0.3 }, { valence: 0.6, arousal: 0.7 })
  const curiousVisits = collect('curious', happyFeelings)
  const boredVisits = collect('bored', happyFeelings)

  const curiousPois = objectPoiCount(curiousVisits)
  const curiousShare = curiousPois / Math.max(1, curiousVisits.length)
  const boredShare = objectPoiCount(boredVisits) / Math.max(1, boredVisits.length)

  assert.ok(curiousPois >= 8, `expected curious PIP to visit many object POIs, saw ${curiousPois}`)
  assert.ok(curiousShare > boredShare, `curious POI share (${curiousShare.toFixed(2)}) should exceed bored (${boredShare.toFixed(2)})`)
})

test('a gesture broken off by speech lets go in a few frames, and the head comes round again', () => {
  const dt = 1 / 60

  // In the dock, sulky looks sharply away. Speaking must not leave the head turned.
  const docked = makeBuddy(31)
  docked.setRoutine('stay')
  docked.setFeelings(makeFeelings({ sulky: 0.9, happy: 0.1 }))
  let t = 0
  while (t < 60 && !(docked.gesture() === 'sulky' && Math.abs(part(docked, 'torso').rotation.y) > 0.4)) docked.update((t += dt))
  assert.equal(docked.gesture(), 'sulky', 'expected PIP to look away first')
  docked.setSpeaking(true)
  let straightest = Infinity
  for (let i = 0; i < 90; i++) {
    docked.update((t += dt))
    straightest = Math.min(straightest, Math.abs(part(docked, 'torso').rotation.y))
  }
  assert.ok(straightest < 0.05, `head stayed turned by ${straightest.toFixed(2)} rad`)

  // Out in the room, a nodding PIP leans far forward: it must not snap upright in one frame.
  const walker = makeBuddy(44)
  walker.setFeelings(makeFeelings({ sleepy: 0.9, sad: 0.1 }))
  const torso = part(walker, 'torso')
  t = 0
  let since = 0
  while (t < 400 && since < 1.5) {
    walker.update((t += dt))
    since = walker.gesture() === 'sleepy' && walker.standingAt() !== 0 ? since + dt : 0
  }
  assert.ok(since >= 1.5, 'expected PIP to nod off somewhere outside the dock')
  const before = torso.rotation.x
  walker.setSpeaking(true)
  let prev = before
  let jump = 0
  for (let i = 0; i < 40; i++) {
    walker.attend((t += dt))
    walker.update(t)
    jump = Math.max(jump, Math.abs(torso.rotation.x - prev))
    prev = torso.rotation.x
  }
  assert.ok(before - prev > 0.15, 'expected PIP to straighten up')
  assert.ok(jump < 0.05, `posture jumped by ${jump.toFixed(3)} rad in one frame`)
})
