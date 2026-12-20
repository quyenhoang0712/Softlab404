import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { detectInAppBrowser } from '../src/camera/useWebcam.ts'
import { computeInferenceProfile } from '../src/camera/vision/session.ts'
import { buildMobileDockItems, INTERACTIVE_LIST } from '../src/rooms/node_01/vision/interactions.ts'

const { outputFiles } = await build({
  entryPoints: ['./src/terminal/commands.ts'],
  bundle: true,
  write: false,
  format: 'esm',
})
const { QUICK_TERMINAL_COMMANDS, runTerminalCommand, TOP_LEVEL_COMMANDS } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

test('detectInAppBrowser identifies Instagram and social WebViews without false positives on Safari/Chrome', () => {
  const igIphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 Instagram 334.0.0.21.92 (iPhone15,3; iOS 17_5; en_US; scale=3.00)'
  const igAndroid = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.179 Mobile Safari/537.36 Instagram 330.0.0.40.92'
  const fbIos = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 [FBAN/FBIOS;FBAV/460.0.0]'
  const safariIos = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
  const chromeDesktop = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

  assert.equal(detectInAppBrowser(igIphone), true)
  assert.equal(detectInAppBrowser(igAndroid), true)
  assert.equal(detectInAppBrowser(fbIos), true)
  assert.equal(detectInAppBrowser(safariIos), false)
  assert.equal(detectInAppBrowser(chromeDesktop), false)
})

test('computeInferenceProfile scales down resolution and inference rate cleanly for mobile and high-latency devices', () => {
  const desktopWorker = computeInferenceProfile({
    usingMain: false,
    isMobile: false,
    latencyMs: 28,
    hardwareConcurrency: 8,
  })
  assert.deepEqual(desktopWorker, { maxInputEdge: 640, minIntervalMs: 30 })

  const mobileWorker = computeInferenceProfile({
    usingMain: false,
    isMobile: true,
    latencyMs: 35,
    hardwareConcurrency: 6,
  })
  assert.deepEqual(mobileWorker, { maxInputEdge: 480, minIntervalMs: 75 })

  const mobileThrottled = computeInferenceProfile({
    usingMain: false,
    isMobile: true,
    latencyMs: 92,
    hardwareConcurrency: 4,
  })
  assert.deepEqual(mobileThrottled, { maxInputEdge: 480, minIntervalMs: 100 })

  const mobileMainFallback = computeInferenceProfile({
    usingMain: true,
    isMobile: true,
    latencyMs: 85,
    hardwareConcurrency: 4,
  })
  assert.deepEqual(mobileMainFallback, { maxInputEdge: 480, minIntervalMs: 140 })
})

test('QUICK_TERMINAL_COMMANDS are the front-Terminal set, backed by real TOP_LEVEL_COMMANDS and execute cleanly', () => {
  assert.deepEqual([...QUICK_TERMINAL_COMMANDS], ['join room', 'help', 'pip intro', 'lang'])
  for (const cmd of QUICK_TERMINAL_COMMANDS) {
    const head = cmd.split(' ')[0]
    assert.ok(TOP_LEVEL_COMMANDS.includes(head), `${head} missing from TOP_LEVEL_COMMANDS`)
    const result = runTerminalCommand(cmd, 'en', false)
    assert.ok(['output', 'pip', 'enter'].includes(result.kind), `${cmd} → ${result.kind}`)
    if (result.kind === 'output') assert.ok(!result.lines.some(l => l.tone === 'error'), cmd)
  }
})

test('buildMobileDockItems exposes Enter Computer, Inspect Monitor, and every 3D interactive object with EN/VI labels', () => {
  const dock = buildMobileDockItems()
  assert.equal(dock[0].kind, 'studio')
  assert.equal(dock[1].kind, 'focus')
  const dockObjectIds = dock.filter(item => item.kind === 'object').map(item => item.objectId)
  for (const meta of INTERACTIVE_LIST) {
    if (meta.id !== 'main_computer') {
      assert.ok(dockObjectIds.includes(meta.id), `${meta.id} missing from mobile interaction dock`)
    }
  }
  for (const item of dock) {
    assert.ok(item.label.en.length > 0 && item.label.vi.length > 0)
    assert.ok(item.icon.length > 0)
  }
})
