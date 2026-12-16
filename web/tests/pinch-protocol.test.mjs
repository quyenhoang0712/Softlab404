import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/camera/vision/hands'
      export * from './src/camera/vision/draw'
      export * from './src/camera/vision/electricDraw'
      export * from './src/camera/vision/gesture/index'
      export * from './src/core/index'
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  HandCounts,
  skeleton,
  drawElectricLink,
  computePinchRatio,
  PINCH_ACTIVATE_THRESHOLD,
  GestureProtocolRuntime,
  createCoreEngine,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

const poses = JSON.parse(await readFile(new URL('./hand-fixtures.json', import.meta.url), 'utf8'))

/**
 * Builds a deterministic hand fixture with exact landmark 4 <-> 8 gap normalized by palm width (5-17).
 * Uses `count2` (extended index) as base so POINTER vs PINCH conflict is exercised directly.
 */
function makePinchHand({
  label = 'Right',
  ratio = 0.14,
  scale = 1,
  aspect = 16 / 9,
  dx = 0,
  dy = 0,
  score = 0.96,
} = {}) {
  const pts = poses.count2.map(([x, y]) => ({
    x: 0.5 + dx + scale * (x - 0.5),
    y: 0.5 + dy + scale * (y - 0.5),
  }))
  // Compute palm width in aspect-scaled (frame-height) units, then place landmark 4 at exact ratio from landmark 8
  const p5 = { x: pts[5].x * aspect, y: pts[5].y }
  const p17 = { x: pts[17].x * aspect, y: pts[17].y }
  const palmWidth = Math.hypot(p5.x - p17.x, p5.y - p17.y)
  const p8 = { x: pts[8].x * aspect, y: pts[8].y }
  const targetDist = ratio * palmWidth
  pts[4] = { x: (p8.x - targetDist) / aspect, y: p8.y }
  return new HandCounts().read([{ points: pts, label, score }], aspect)[0]
}

test('SGP-004 PINCH is scale/aspect invariant and tracks Left, Right, and simultaneous dual-hand pinches independently', () => {
  for (const scale of [0.45, 1.0, 1.5]) {
    for (const aspect of [4 / 3, 16 / 9]) {
      const h = makePinchHand({ ratio: 0.18, scale, aspect })
      assert.ok(Math.abs(computePinchRatio(h) - 0.18) < 1e-4)
    }
  }

  const core = createCoreEngine()
  const started = []
  const ended = []
  core.events.on('gesture.pinch.started', e => started.push(e))
  core.events.on('gesture.pinch.ended', e => ended.push(e))

  const rt = new GestureProtocolRuntime({ core })
  const leftPinch = makePinchHand({ label: 'Left', ratio: 0.14, dx: -0.2 })
  const rightPinch = makePinchHand({ label: 'Right', ratio: 0.15, dx: 0.2 })

  // Hold both hands pinching for 150ms (> 100ms confirm)
  for (let t = 0; t <= 160; t += 20) {
    rt.observe([leftPinch, rightPinch], 16 / 9, t)
  }

  // Exactly 1 started event per hand (no per-frame flooding!)
  assert.equal(started.length, 2)
  assert.deepEqual(started.map(e => e.payload.handLabel).sort(), ['Left', 'Right'])
  assert.ok(rt.getPinchAnchor(leftPinch))
  assert.ok(rt.getPinchAnchor(rightPinch))
  // Anchor coordinates stay local (never leaked into Core event payload)
  assert.equal('position' in started[0].payload, false)

  // Release ONLY Left hand while Right hand remains pinched
  const leftOpen = makePinchHand({ label: 'Left', ratio: 0.48, dx: -0.2 })
  for (let t = 180; t <= 320; t += 20) {
    rt.observe([leftOpen, rightPinch], 16 / 9, t)
  }
  assert.equal(ended.length, 1)
  assert.equal(ended[0].payload.handLabel, 'Left')
  assert.equal(ended[0].payload.reason, 'released')
  assert.equal(rt.getPinchAnchor(leftOpen), null)
  assert.ok(rt.getPinchAnchor(rightPinch))
})

test('Hysteresis (0.22 / 0.32), temporal smoothing, and 100ms stability prevent flickering and brief false activations', () => {
  const core = createCoreEngine()
  const started = []
  const ended = []
  core.events.on('gesture.pinch.started', e => started.push(e))
  core.events.on('gesture.pinch.ended', e => ended.push(e))
  const rt = new GestureProtocolRuntime({ core })

  // Brief 60ms dip below 0.22 must NOT activate (< 100ms confirmation)
  for (let t = 0; t <= 60; t += 20) rt.observe([makePinchHand({ ratio: 0.15 })], 16 / 9, t)
  rt.observe([makePinchHand({ ratio: 0.45 })], 16 / 9, 80)
  assert.equal(started.length, 0)

  // Stable 120ms pinch activates
  for (let t = 200; t <= 340; t += 20) rt.observe([makePinchHand({ ratio: 0.14 })], 16 / 9, t)
  assert.equal(started.length, 1)

  // Hand jitter in hysteresis deadzone (0.24 - 0.30) must NOT release or re-trigger
  for (let t = 360; t <= 600; t += 20) {
    const jitter = t % 40 === 0 ? 0.24 : 0.30
    rt.observe([makePinchHand({ ratio: jitter })], 16 / 9, t)
  }
  assert.equal(started.length, 1)
  assert.equal(ended.length, 0)

  // Release past 0.32 ends pinch cleanly
  for (let t = 620; t <= 720; t += 20) rt.observe([makePinchHand({ ratio: 0.44 })], 16 / 9, t)
  assert.equal(ended.length, 1)
  assert.equal(ended[0].payload.reason, 'released')
})

test('PINCH takes priority over POINTER on the same hand while the other hand can remain in POINTER', () => {
  const core = createCoreEngine()
  const rt = new GestureProtocolRuntime({ core })

  const rightPinch = makePinchHand({ label: 'Right', ratio: 0.14, dx: 0.2 })
  const leftPointer = makePinchHand({ label: 'Left', ratio: 0.55, dx: -0.2 })

  for (let t = 0; t <= 160; t += 20) {
    rt.observe([leftPointer, rightPinch], 16 / 9, t)
  }

  // Right hand: PINCH wins over POINTER
  assert.ok(rt.getPinchAnchor(rightPinch))
  assert.equal(rt.isPointerHand(rightPinch), false)

  // Left hand: not pinching, stays eligible for POINTER
  assert.equal(rt.getPinchAnchor(leftPointer), null)
  assert.equal(rt.isPointerHand(leftPointer), true)
})

test('Tracking loss, camera shutdown, Room 01 exit, and spatial Anchor visual rendering work cleanly', () => {
  const core = createCoreEngine()
  const ended = []
  core.events.on('gesture.pinch.ended', e => ended.push(e))
  const rt = new GestureProtocolRuntime({ core })

  const hand = makePinchHand({ label: 'Right', ratio: 0.14 })
  for (let t = 0; t <= 140; t += 20) rt.observe([hand], 16 / 9, t)
  const anchor = rt.getPinchAnchor(hand)
  assert.ok(anchor)

  // Visual test: skeleton with Anchor draws white core + thin red ring + glow + 15% dim on unrelated fingers
  const alphas = []
  let arcs = 0
  let glows = 0
  const ctx = {
    globalAlpha: 1, strokeStyle: '', fillStyle: '', lineWidth: 1, lineJoin: 'round', lineCap: 'round',
    save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    stroke() {}, fill() {},
    arc() { arcs++; alphas.push(this.globalAlpha) },
    fillRect() { glows++ },
    createRadialGradient() { return { addColorStop() {} } },
  }
  skeleton(ctx, hand, false, anchor.position)
  assert.equal(arcs, 44) // 42 landmark arcs + red ring + white core
  assert.equal(glows, 1) // subtle anchor glow
  assert.ok(alphas.some(a => Math.abs(a - 0.15) < 1e-6))

  // Tracking loss > 260ms releases Anchor & emits tracking_loss
  rt.tick(500)
  assert.equal(rt.getPinchAnchor(hand), null)
  assert.equal(ended.length, 1)
  assert.equal(ended[0].payload.reason, 'tracking_loss')

  // Camera shutdown / Room 01 exit cleanly ends active pinch
  for (let t = 600; t <= 740; t += 20) rt.observe([hand], 16 / 9, t)
  assert.ok(rt.getPinchAnchor(hand))
  rt.reset(800, 'camera_stop')
  assert.equal(rt.getPinchAnchor(hand), null)
  assert.equal(ended.length, 2)
  assert.equal(ended[1].payload.reason, 'camera_stop')
})

test('SGP-005 DUAL_PINCH supports IDLE -> SINGLE_PINCH -> DUAL_PINCH -> SINGLE_PINCH -> IDLE and local geometry without per-frame events', () => {
  const core = createCoreEngine()
  const dualStarted = []
  const dualEnded = []
  core.events.on('gesture.dualPinch.started', e => dualStarted.push(e))
  core.events.on('gesture.dualPinch.ended', e => dualEnded.push(e))

  const rt = new GestureProtocolRuntime({ core })
  assert.equal(rt.getDualPinchPhase(), 'IDLE')

  // 1) IDLE -> SINGLE_PINCH (Left only)
  const left = makePinchHand({ label: 'Left', ratio: 0.14, dx: -0.25, dy: 0 })
  for (let t = 0; t <= 140; t += 20) rt.observe([left], 16 / 9, t)
  assert.equal(rt.getDualPinchPhase(), 'SINGLE_PINCH')
  assert.equal(dualStarted.length, 0)
  assert.equal(rt.getDualPinchMetrics(), null)

  // 2) SINGLE_PINCH -> DUAL_PINCH (Right joins)
  const right = makePinchHand({ label: 'Right', ratio: 0.14, dx: 0.25, dy: 0 })
  for (let t = 160; t <= 360; t += 20) rt.observe([left, right], 16 / 9, t)
  assert.equal(rt.getDualPinchPhase(), 'DUAL_PINCH')
  assert.equal(dualStarted.length, 1) // exactly once, no per-frame spam!
  assert.equal(core.state.getState().activeGesture, 'SGP-005')
  assert.equal('distance' in dualStarted[0].payload, false)

  const metrics = rt.getDualPinchMetrics()
  assert.ok(metrics)
  assert.equal(metrics.left.handLabel, 'Left')
  assert.equal(metrics.right.handLabel, 'Right')
  assert.ok(metrics.distance > 0.5)
  assert.ok(Math.abs(metrics.angleDeg) < 5) // horizontal left -> right (~0 deg)

  // 3) DUAL_PINCH -> SINGLE_PINCH (Right releases independently, Left stays pinched)
  const rightOpen = makePinchHand({ label: 'Right', ratio: 0.48, dx: 0.25, dy: 0 })
  for (let t = 380; t <= 500; t += 20) rt.observe([left, rightOpen], 16 / 9, t)
  assert.equal(rt.getDualPinchPhase(), 'SINGLE_PINCH')
  assert.equal(dualEnded.length, 1)
  assert.equal(dualEnded[0].payload.reason, 'released')
  assert.equal(dualEnded[0].payload.remainingHand, 'Left')
  assert.equal(core.state.getState().activeGesture, 'SGP-004')

  // 4) SINGLE_PINCH -> IDLE (Left releases -> hands still in index pose seamlessly resume SGP-001 POINTER; removing hands -> null)
  const leftOpen = makePinchHand({ label: 'Left', ratio: 0.48, dx: -0.25, dy: 0 })
  for (let t = 520; t <= 640; t += 20) rt.observe([leftOpen, rightOpen], 16 / 9, t)
  assert.equal(rt.getDualPinchPhase(), 'IDLE')
  assert.equal(dualEnded.length, 1)
  assert.equal(core.state.getState().activeGesture, 'SGP-001')
  rt.observe([], 16 / 9, 660)
  assert.equal(core.state.getState().activeGesture, null)
})

test('SGP-005 DUAL_PINCH keeps two independent anchors when hands overlap, touch, or cross, and handles tracking loss', () => {
  const core = createCoreEngine()
  const dualEnded = []
  core.events.on('gesture.dualPinch.ended', e => dualEnded.push(e))
  const rt = new GestureProtocolRuntime({ core })

  // 1) Overlapping / touching anchors at exact same (dx=0, dy=0)
  const leftOverlap = makePinchHand({ label: 'Left', ratio: 0.14, dx: 0, dy: 0 })
  const rightOverlap = makePinchHand({ label: 'Right', ratio: 0.14, dx: 0, dy: 0 })
  for (let t = 0; t <= 160; t += 20) rt.observe([leftOverlap, rightOverlap], 16 / 9, t)
  assert.equal(rt.getDualPinchPhase(), 'DUAL_PINCH')
  const overlapMetrics = rt.getDualPinchMetrics()
  assert.ok(overlapMetrics)
  // Two distinct anchors with stable hand IDs — never merged!
  assert.equal(overlapMetrics.left.handLabel, 'Left')
  assert.equal(overlapMetrics.right.handLabel, 'Right')
  assert.ok(overlapMetrics.distance < 0.01)

  // 2) Crossing hands (Left moves right of Right) -> stable IDs preserved, angle flips to ~±180 deg
  const leftCrossed = makePinchHand({ label: 'Left', ratio: 0.14, dx: 0.22, dy: 0 })
  const rightCrossed = makePinchHand({ label: 'Right', ratio: 0.14, dx: -0.22, dy: 0 })
  for (let t = 180; t <= 420; t += 20) rt.observe([leftCrossed, rightCrossed], 16 / 9, t)
  const crossedMetrics = rt.getDualPinchMetrics()
  assert.ok(crossedMetrics)
  assert.equal(crossedMetrics.left.handLabel, 'Left')
  assert.equal(crossedMetrics.right.handLabel, 'Right')
  assert.ok(crossedMetrics.left.position.x > crossedMetrics.right.position.x)
  assert.ok(Math.abs(crossedMetrics.angleDeg) > 170)

  // 3) Tracking loss of Left hand transitions DUAL_PINCH -> SINGLE_PINCH with Right remaining
  for (let t = 440; t <= 760; t += 40) rt.observe([rightCrossed], 16 / 9, t)
  assert.equal(rt.getDualPinchPhase(), 'SINGLE_PINCH')
  assert.equal(dualEnded.length, 1)
  assert.equal(dualEnded[0].payload.reason, 'tracking_loss')
  assert.equal(dualEnded[0].payload.remainingHand, 'Right')
})

test('SGP-006 ELECTRIC_LINK activates on anchor contact, renders burst & fractal arcs when separated, and fades smoothly on release', () => {
  const core = createCoreEngine()
  const linkStarted = []
  const linkEnded = []
  core.events.on('gesture.electricLink.started', e => linkStarted.push(e))
  core.events.on('gesture.electricLink.ended', e => linkEnded.push(e))

  const rt = new GestureProtocolRuntime({ core })

  // 1) Dual pinch FAR APART does NOT activate ELECTRIC_LINK yet
  const leftFar = makePinchHand({ label: 'Left', ratio: 0.14, dx: -0.25, dy: 0 })
  const rightFar = makePinchHand({ label: 'Right', ratio: 0.14, dx: 0.25, dy: 0 })
  for (let t = 0; t <= 160; t += 20) rt.observe([leftFar, rightFar], 16 / 9, t)
  assert.equal(rt.getDualPinchPhase(), 'DUAL_PINCH')
  assert.equal(linkStarted.length, 0)
  assert.equal(rt.getElectricLinkRenderState(160), null)

  // 2) Anchors TOUCH -> ELECTRIC_LINK activates with outward contact discharge burst
  const leftTouch = makePinchHand({ label: 'Left', ratio: 0.14, dx: -0.005, dy: 0 })
  const rightTouch = makePinchHand({ label: 'Right', ratio: 0.14, dx: 0.005, dy: 0 })
  for (let t = 180; t <= 260; t += 20) rt.observe([leftTouch, rightTouch], 16 / 9, t)
  assert.equal(linkStarted.length, 1) // emitted once, no per-frame spam
  assert.equal(core.state.getState().activeGesture, 'SGP-006')
  const burstState = rt.getElectricLinkRenderState(260)
  assert.ok(burstState && burstState.phase === 'LINKED' && burstState.burstProgress < 1)

  // 3) Separate hands -> remains LINKED with higher intensity & fractal arcs drawn locally
  for (let t = 280; t <= 560; t += 20) rt.observe([leftFar, rightFar], 16 / 9, t)
  assert.equal(linkStarted.length, 1)
  const stretched = rt.getElectricLinkRenderState(560)
  assert.ok(stretched && stretched.phase === 'LINKED')
  assert.ok(stretched.distance > 0.5)
  assert.ok(stretched.intensity > burstState.intensity)

  // Render test (contact burst + stretched fractal arcs + outward branches)
  let strokes = 0
  let glows = 0
  const ctx = {
    globalAlpha: 1, strokeStyle: '', fillStyle: '', lineWidth: 1, lineJoin: 'round', lineCap: 'round',
    save() {}, restore() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    stroke() { strokes++ }, fill() {}, fillRect() { glows++ },
    createRadialGradient() { return { addColorStop() {} } },
  }
  drawElectricLink(ctx, burstState, 260)
  const burstStrokes = strokes
  drawElectricLink(ctx, stretched, 560)
  assert.ok(burstStrokes > 0 && strokes > burstStrokes && glows >= 2)

  // 4) Release one pinch -> transitions to FADING (fadeAlpha 1 -> 0 over 320ms) then IDLE
  const rightOpen = makePinchHand({ label: 'Right', ratio: 0.48, dx: 0.25, dy: 0 })
  for (let t = 580; t <= 700; t += 20) rt.observe([leftFar, rightOpen], 16 / 9, t)
  assert.equal(linkEnded.length, 1)
  assert.equal(linkEnded[0].payload.reason, 'released')
  const fading = rt.getElectricLinkRenderState(740)
  assert.ok(fading && fading.phase === 'FADING' && fading.fadeAlpha > 0 && fading.fadeAlpha < 1)
  assert.equal(rt.getElectricLinkRenderState(1100), null)
})

test('Pinch handles side-angle foreshortening, rejects closed fists, and Pointer filters single-frame flicker', () => {
  const core = createCoreEngine()
  const rt = new GestureProtocolRuntime({ core })

  // 1) Side-angle foreshortened palm (width 5-17 collapsed to 0.03 while palm length 0-9 remains intact)
  const sidePinch = makePinchHand({ label: 'Right', ratio: 0.10 })
  sidePinch.p[17] = { x: sidePinch.p[5].x + 0.03, y: sidePinch.p[5].y + 0.01 }
  sidePinch.width = Math.hypot(sidePinch.p[5].x - sidePinch.p[17].x, sidePinch.p[5].y - sidePinch.p[17].y)
  assert.ok(computePinchRatio(sidePinch) < PINCH_ACTIVATE_THRESHOLD)

  // 2) Closed fist (index tip folded behind/at index MCP radius) must NOT trigger Pinch
  const fist = makePinchHand({ label: 'Left', ratio: 0.10 })
  fist.p[8] = { x: fist.p[5].x, y: fist.p[5].y + 0.01 }
  fist.p[4] = { x: fist.p[5].x + 0.005, y: fist.p[5].y + 0.01 }
  for (let t = 0; t <= 160; t += 20) rt.observe([fist], 16 / 9, t)
  assert.equal(rt.getPinchAnchor(fist), null)

  // 3) Marginal-confidence single-frame noisy pointer does not flicker ON; sustained (>60ms) activates
  const ptr = makePinchHand({ label: 'Right', ratio: 0.48, score: 0.72 })
  rt.observe([ptr], 16 / 9, 200)
  assert.equal(rt.isPointerHand(ptr), false)
  rt.observe([ptr], 16 / 9, 240)
  rt.observe([ptr], 16 / 9, 280)
  assert.equal(rt.isPointerHand(ptr), true)
})
