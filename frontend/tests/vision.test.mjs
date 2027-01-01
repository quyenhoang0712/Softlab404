import assert from 'node:assert/strict'
import { access, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import { build } from 'esbuild'
import {
  createCanvasSlots,
  resolveCanvasTarget,
  setCanvasSlot,
} from '../src/room3d/lab/canvasRouter.ts'

// Replay the landmark fixtures from the Python suite through the browser implementation.
const poses = JSON.parse(await readFile(new URL('./hand-fixtures.json', import.meta.url), 'utf8'))
const { outputFiles } = await build({
  stdin: {
    contents: `export * from './src/room3d/camera/hands'; export * from './src/room3d/camera/draw'; export * from './src/room3d/camera/handOverlay'`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const { HandCounts, skeleton, updateOverlay, opacityAt } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

const raw = (pose, mirror = false, xOffset = 0) => ({
  label: 'Right',
  score: 0.96,
  points: poses[pose].map(([x, y]) => ({ x: (mirror ? 1 - x : x) + xOffset, y })),
})
const hands = (inputs, aspect = 1) => new HandCounts().read(inputs, aspect)

function createMockDrawEnv() {
  const counts = { stroke: 0, fill: 0, arc: 0, fillRect: 0 }
  const alphas = []
  const ctx = {
    globalAlpha: 1,
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineJoin: 'round',
    lineCap: 'round',
    shadowColor: '',
    shadowBlur: 0,
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    stroke() { counts.stroke++ },
    fill() { counts.fill++ },
    arc() { counts.arc++; alphas.push(this.globalAlpha) },
    fillRect() { counts.fillRect++ },
    createRadialGradient() {
      return { addColorStop() {} }
    },
  }
  return { ctx, counts, alphas }
}

test('counts 0–5, mirrored, unknown and two same-label hands', () => {
  for (let n = 0; n <= 5; n++) for (const mirror of [false, true]) assert.equal(hands([raw('count' + n, mirror)])[0].count, n)
  const counts = new HandCounts()
  const a = raw('count2', false, -0.1), b = raw('count5', false, 0.1)
  for (const list of [[a, b], [b, a], [a, b]]) assert.deepEqual(counts.read(list, 1).map(h => h.count), list.map(h => h === a ? 2 : 5))
  assert.equal(hands([{ ...a, score: 0.15 }])[0].count, null)
  assert.deepEqual(hands([{ ...a, points: [] }]), [])
})

test('canvas router prevents CameraTab vs WorkspaceModal race conditions across open, expand, return, and tracking toggle', () => {
  const slots = createCanvasSlots()
  const monitorCanvas1 = { id: 'monitor-1' }
  const monitorCanvas2 = { id: 'monitor-2' }
  const studioOverlay1 = { id: 'studio-overlay-1' }
  const studioOverlay2 = { id: 'studio-overlay-2' }
  const studioOverlay3 = { id: 'studio-overlay-3' }

  setCanvasSlot(slots, 'overlay', studioOverlay1)
  assert.deepEqual(resolveCanvasTarget(slots, { expanded: true, activeTab: 'camera' }), {
    canvas: studioOverlay1,
    mode: 'overlay',
  })

  setCanvasSlot(slots, 'overlay', null, studioOverlay1)
  setCanvasSlot(slots, 'composite', monitorCanvas1)
  assert.deepEqual(resolveCanvasTarget(slots, { expanded: false, activeTab: 'camera' }), {
    canvas: monitorCanvas1,
    mode: 'composite',
  })
  setCanvasSlot(slots, 'overlay', studioOverlay2)
  setCanvasSlot(slots, 'composite', null, monitorCanvas1)
  assert.deepEqual(resolveCanvasTarget(slots, { expanded: true, activeTab: 'camera' }), {
    canvas: studioOverlay2,
    mode: 'overlay',
  })

  setCanvasSlot(slots, 'overlay', null, studioOverlay2)
  setCanvasSlot(slots, 'composite', monitorCanvas2)
  assert.deepEqual(resolveCanvasTarget(slots, { expanded: false, activeTab: 'camera' }), {
    canvas: monitorCanvas2,
    mode: 'composite',
  })
  setCanvasSlot(slots, 'overlay', studioOverlay2)
  setCanvasSlot(slots, 'composite', null, monitorCanvas2)
  assert.deepEqual(resolveCanvasTarget(slots, { expanded: true, activeTab: 'camera' }), {
    canvas: studioOverlay2,
    mode: 'overlay',
  })

  setCanvasSlot(slots, 'overlay', null, studioOverlay2)
  assert.equal(resolveCanvasTarget(slots, { expanded: true, activeTab: 'camera' }).canvas, null)
  setCanvasSlot(slots, 'overlay', studioOverlay3)
  setCanvasSlot(slots, 'overlay', null, studioOverlay2)
  assert.deepEqual(resolveCanvasTarget(slots, { expanded: true, activeTab: 'camera' }), {
    canvas: studioOverlay3,
    mode: 'overlay',
  })
})

test('skeleton draws 21 hand landmarks, highlights index finger, and dims non-index fingers to 15% when SGP-001 POINTER is active', () => {
  const hand = hands([raw('count2')])[0]

  const base = createMockDrawEnv()
  skeleton(base.ctx, hand, false)
  assert.equal(base.counts.arc, 42)
  assert.equal(base.counts.fillRect, 0)

  const pointer = createMockDrawEnv()
  skeleton(pointer.ctx, hand, true)
  assert.equal(pointer.counts.arc, 42) // no countdown ring
  assert.equal(pointer.counts.fillRect, 1) // landmark 8 pointer glow
  assert.ok(pointer.alphas.some(a => Math.abs(a - 0.15) < 1e-6))
})

test('overlay filters jitter per hand, preserves identity across model reordering and fades missing tracks', () => {
  const initial = hands([raw('count5', false, -.2), raw('count3', false, .2)])
  const tracks = updateOverlay([], initial, 1000)
  const moved = hands([raw('count3', false, .203), raw('count5', false, -.197)])
  const next = updateOverlay(tracks, moved, 1033)
  for (const [index, old] of [initial[1], initial[0]].entries()) {
    assert.ok(next[index].hand.p[0].x > old.p[0].x)
    assert.ok(next[index].hand.p[0].x < moved[index].p[0].x)
  }
  const lost = updateOverlay(next, [moved[0]], 1066)
  assert.equal(lost.length, 2)
  assert.equal(opacityAt(lost[1], 1136), .5)
  assert.equal(opacityAt(lost[1], 1207), 0)
  assert.equal(updateOverlay(lost, [], 1500).length, 0)
})

test('hand-vision assets stay lazy (never imported eagerly) and prepare-vision outputs only the 8 runtime files', async t => {
  const sessionSrc = await readFile(new URL('../src/room3d/camera/session.ts', import.meta.url), 'utf8')
  const pipelineSrc = await readFile(new URL('../src/room3d/lab/useVisionPipeline.ts', import.meta.url), 'utf8')
  // Main-thread MediaPipe SDK is only loaded via dynamic import inside mainFallback.
  assert.doesNotMatch(sessionSrc, /^\s*import\s+(?!type\b).*['"](\.\/detector|@mediapipe\/tasks-vision)['"]/m)
  assert.match(sessionSrc, /import\('\.\/detector'\)/)
  // Tracking starts only once the camera panel is expanded and a live stream is playing.
  assert.match(pipelineSrc, /if\s*\(!expanded\s*\|\|\s*!stream\s*\|\|\s*!videoPlaying\s*\|\|\s*!video\)/)

  const dir = new URL('../public/hand-vision/', import.meta.url)
  try {
    await access(dir)
  } catch {
    t.skip('public/hand-vision not generated yet (run scripts/prepare-vision.mjs)')
    return
  }
  const files = []
  async function walk(at, prefix = '') {
    for (const e of await readdir(at, { withFileTypes: true })) {
      const rel = prefix ? `${prefix}/${e.name}` : e.name
      if (e.isDirectory()) await walk(join(at.pathname ?? at, e.name), rel)
      else if (e.isFile()) files.push(rel)
    }
  }
  await walk(dir.pathname)
  assert.deepEqual(files.sort(), [
    'hand_landmarker.task',
    'phone.js',
    'phone_detector.tflite',
    'tracker.js',
    'wasm/vision_wasm_internal.js',
    'wasm/vision_wasm_internal.wasm',
    'wasm/vision_wasm_nosimd_internal.js',
    'wasm/vision_wasm_nosimd_internal.wasm',
  ])
})
