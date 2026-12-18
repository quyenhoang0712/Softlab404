import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

// Regression guard: PIP froze because every anchor overlapped a no-go zone (see fix/pip-spatial-movement).
const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/spatial/terminalEnvironment';
      export * from './src/pip/spatial/movementEngine';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  measureTerminalEnvironment,
  isPointSafeFromNoGo,
  planEdgeRoute,
  SAFE_FALLBACK_ANCHORS,
  PipSpatialMovementEngine,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

// Host-relative DOM rects [x, y, width, height] measured from the real Terminal in Chromium.
const VIEWPORT_FIXTURES = {
  '1280x800': {
    host: [760, 547.8],
    chrome: [1, 1, 758, 47],
    footer: [1, 466, 758, 51],
    input: [154, 196.1, 523.8, 24.2],
    body: [1, 48, 758, 418],
    join: [622.8, 475, 122.2, 34],
    chips: [15, 476.5, 599.8, 31],
    help: [15, 476.5, 47.7, 30],
    bodyScroll: [418, 418],
  },
  '1600x900': {
    host: [760, 547.8],
    chrome: [1, 1, 758, 47],
    footer: [1, 466, 758, 51],
    input: [154, 196.1, 523.8, 24.2],
    body: [1, 48, 758, 418],
    join: [622.8, 475, 122.2, 34],
    chips: [15, 476.5, 599.8, 31],
    help: [15, 476.5, 47.7, 30],
    bodyScroll: [418, 418],
  },
}

// Minimal DOM stand-in exposing only what measureTerminalEnvironment reads.
function makeHost(fx) {
  const HOST_LEFT = 260
  const HOST_TOP = 120
  const el = ([x, y, w, h], extra = {}) => ({
    getBoundingClientRect: () => ({ left: HOST_LEFT + x, top: HOST_TOP + y, width: w, height: h }),
    ...extra,
  })
  const body = el(fx.body, { scrollHeight: fx.bodyScroll[0], clientHeight: fx.bodyScroll[1] })
  const bySelector = {
    '.terminal-chrome, .ws-head': el(fx.chrome),
    '.terminal-footer, .ws-dev-form': el(fx.footer),
    '#terminal-cmd, .ws-dev-input': el(fx.input),
    '.terminal-body, .ws-dev-log': body,
    '.enter-node-btn': el(fx.join),
    '.quick-commands, .ws-chip-row': el(fx.chips),
  }
  return {
    getBoundingClientRect: () => ({ left: HOST_LEFT, top: HOST_TOP, width: fx.host[0], height: fx.host[1] }),
    querySelector: sel => bySelector[sel] ?? null,
    querySelectorAll: sel =>
      sel.includes('chip') ? [el(fx.help, { textContent: 'help' })] : [],
  }
}

for (const [viewport, fx] of Object.entries(VIEWPORT_FIXTURES)) {
  test(`PIP spatial map at ${viewport}: anchors and fallbacks are safe, edges are traversable`, () => {
    const map = measureTerminalEnvironment(makeHost(fx))
    assert.ok(map.noGoZones.length >= 3, 'content no-go zones are still enforced')

    const ids = Object.keys(map.anchors)
    const safe = ids.filter(id => isPointSafeFromNoGo(map.anchors[id].x, map.anchors[id].y, map.noGoZones))
    assert.ok(safe.length >= Math.ceil(ids.length * 0.8), `most anchors safe (${safe.length}/${ids.length})`)
    for (const id of ['top_right', 'top_center', 'top_left']) {
      assert.ok(safe.includes(id), `fallback anchor ${id} must be safe`)
    }
    assert.ok(SAFE_FALLBACK_ANCHORS.some(id => safe.includes(id)))

    let total = 0
    let ok = 0
    const reachableFrom = new Set(['top_right'])
    for (const [from, list] of Object.entries(map.neighbors)) {
      for (const to of list) {
        total += 1
        if (planEdgeRoute(map.anchors[from], map.anchors[to], map.noGoZones) !== null) ok += 1
      }
    }
    assert.ok(ok >= Math.ceil(total * 0.8), `most edges traversable (${ok}/${total})`)

    // Every safe anchor must be reachable from the starting perch over traversable edges.
    const queue = ['top_right']
    while (queue.length) {
      const cur = queue.shift()
      for (const next of map.neighbors[cur]) {
        if (reachableFrom.has(next)) continue
        if (planEdgeRoute(map.anchors[cur], map.anchors[next], map.noGoZones) === null) continue
        reachableFrom.add(next)
        queue.push(next)
      }
    }
    for (const id of safe) assert.ok(reachableFrom.has(id), `${id} reachable from top_right`)
  })

  test(`PIP actually travels between anchors at ${viewport}`, () => {
    const map = measureTerminalEnvironment(makeHost(fx))
    const engine = new PipSpatialMovementEngine()
    engine.syncMap(map)
    const start = engine.getSnapshot()
    let arrived = false
    engine.navigateTo('left_mid', map, { reducedMotion: false, onArrive: () => { arrived = true } })
    assert.equal(engine.isMoving(), true, 'navigation starts a real movement')
    for (let i = 0; i < 600 && !arrived; i++) engine.step(1 / 60, map, false)
    assert.equal(arrived, true, 'onArrive fires after travel')
    assert.equal(engine.getCurrentAnchor(), 'left_mid')
    const end = engine.getSnapshot()
    assert.ok(Math.hypot(end.x - start.x, end.y - start.y) > 100, 'position changed substantially')
  })
}

test('navigateTo still resolves onArrive when every destination is blocked', () => {
  const fx = VIEWPORT_FIXTURES['1280x800']
  const map = measureTerminalEnvironment(makeHost(fx))
  // Cover the whole stage so no anchor can be safe.
  const blocked = { ...map, noGoZones: [{ x: -500, y: -500, width: 2000, height: 2000, label: 'all' }] }
  const engine = new PipSpatialMovementEngine()
  engine.syncMap(map)
  let calls = 0
  engine.navigateTo('help_btn', blocked, { reducedMotion: false, onArrive: () => { calls += 1 } })
  assert.equal(calls, 1, 'onArrive called exactly once even when blocked')
  assert.equal(engine.isMoving(), false)
})
