import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

import { ROOM_REGISTRY as SHARED_ROOMS } from '../../shared/rooms.mjs'
import { TOOL_REGISTRY as SHARED_TOOLS } from '../../shared/tools.mjs'
import { TOP_LEVEL_COMMANDS as SHARED_CMDS } from '../../shared/commandNames.mjs'
import { ROOM_REGISTRY as WEB_ROOMS } from '../src/room3d/registry.ts'
import { TOOL_REGISTRY as WEB_TOOLS } from '../src/shared/config/system.ts'
import { TOP_LEVEL_COMMANDS as WEB_CMDS } from '../src/shared/config/commandNames.ts'
import { musicEngine } from '../src/room3d/lab/music/musicEngine.ts'
import { PipSpatialMovementEngine, segmentIntersectsExpandedBox } from '../src/pip/spatial/movementEngine.ts'
import { isPointSafeFromNoGo } from '../src/pip/spatial/terminalEnvironment.ts'
import { copyTextSafely } from '../src/shared/utils/clipboard.ts'
import { detectRuntimeEnvironment } from '../src/web/terminal/runtimeEnv.ts'

test('Shared Core registries are single source of truth with zero frontend/src imports in backend/', () => {
  assert.deepEqual(WEB_ROOMS, SHARED_ROOMS)
  assert.deepEqual(WEB_TOOLS, SHARED_TOOLS)
  assert.deepEqual(WEB_CMDS, SHARED_CMDS)

  const backendDir = path.resolve(import.meta.dirname, '../../backend')
  for (const file of fs.readdirSync(backendDir)) {
    if (!file.endsWith('.mjs')) continue
    const content = fs.readFileSync(path.join(backendDir, file), 'utf8')
    assert.equal(content.includes('frontend/src'), false, `backend/${file} must not import frontend/src`)
  }
})

test('detectRuntimeEnvironment separates local, preview, and production strictly by hostname', () => {
  assert.equal(detectRuntimeEnvironment('localhost'), 'local')
  assert.equal(detectRuntimeEnvironment('127.0.0.1'), 'local')
  assert.equal(detectRuntimeEnvironment('ai-realtime-camera-detection-abc123.vercel.app'), 'preview')
  assert.equal(detectRuntimeEnvironment('softlab404.vercel.app'), 'production')
})

test('copyTextSafely reports copied only on fulfilled promise and error on rejection or missing API', async () => {
  let written = ''
  const ok = await copyTextSafely('https://softlab404.vercel.app/', {
    writeText: async (v) => { written = v },
  })
  assert.equal(ok, 'copied')
  assert.equal(written, 'https://softlab404.vercel.app/')

  const rejected = await copyTextSafely('https://softlab404.vercel.app/', {
    writeText: async () => { throw new Error('Permission denied') },
  })
  assert.equal(rejected, 'error')

  const unavailable = await copyTextSafely('https://softlab404.vercel.app/', undefined)
  assert.equal(unavailable, 'error')
})

test('musicEngine prevents stale play() rejection from overwriting newer track state on rapid switch', async () => {
  const origAudio = globalThis.Audio
  const origWindow = globalThis.window
  const origURL = globalThis.URL
  let rejectFirstPlay = null

  class FakeAudio {
    constructor(src) {
      this.src = src
      this.volume = 1
      this.loop = false
      this.currentTime = 0
      this.duration = 120
      this.listeners = new Map()
    }
    addEventListener(ev, fn) { this.listeners.set(ev, fn) }
    removeEventListener(ev) { this.listeners.delete(ev) }
    pause() {}
    play() {
      if (!rejectFirstPlay) {
        return new Promise((_res, rej) => { rejectFirstPlay = rej })
      }
      return Promise.resolve()
    }
  }

  globalThis.Audio = FakeAudio
  globalThis.window = {
    AudioContext: undefined,
    setInterval: globalThis.setInterval,
    clearInterval: globalThis.clearInterval,
  }
  globalThis.URL = {
    createObjectURL: () => 'blob:fake-track',
    revokeObjectURL: () => {},
  }

  try {
    musicEngine.stopAndCleanup()
    await musicEngine.addLocalFiles([{ name: 'FKJ - Ylang Ylang.mp3' }, { name: 'Toshiki Soejima - Life.mp3' }])
    const baseLen = musicEngine.getSnapshot().tracks.length
    assert.equal(baseLen, 2)
    musicEngine.selectTrack(baseLen - 2, true)
    assert.equal(musicEngine.getSnapshot().playing, true)
    musicEngine.selectTrack(baseLen - 1, true)
    assert.equal(musicEngine.getSnapshot().playing, true)
    rejectFirstPlay?.(new Error('AbortError'))
    await new Promise(r => setTimeout(r, 10))
    assert.equal(musicEngine.getSnapshot().playing, true)
    assert.equal(musicEngine.getSnapshot().index, baseLen - 1)
  } finally {
    musicEngine.stopAndCleanup()
    globalThis.Audio = origAudio
    globalThis.window = origWindow
    globalThis.URL = origURL
  }
})

test('segmentIntersectsExpandedBox catches thin obstacles between safe endpoints (continuous swept-AABB)', () => {
  const thinObstacle = { x: 200, y: 100, width: 4, height: 120, label: 'thin-divider' }
  // Direct horizontal path from (50, 150) to (400, 150) crosses thinObstacle
  assert.equal(segmentIntersectsExpandedBox(50, 150, 400, 150, thinObstacle, 28, 28), true)
  // Path cleanly above obstacle (y = 20, expanded minY = 72) does NOT intersect
  assert.equal(segmentIntersectsExpandedBox(50, 20, 400, 20, thinObstacle, 28, 28), false)
})

test('PipSpatialMovementEngine refuses unsafe destination fallback when all anchors are blocked', () => {
  const fullBlock = [{ x: -100, y: -100, width: 1200, height: 800, label: 'all-occupied' }]
  const anchor = (id, x, y, surface = 'top') => ({ id, x, y, surface, safeRest: true })
  const map = {
    width: 820,
    height: 520,
    isCompact: false,
    noGoZones: fullBlock,
    anchors: {
      top_left: anchor('top_left', 64, -22),
      top_center: anchor('top_center', 410, -22),
      top_right: anchor('top_right', 720, -22),
      behind_edge: anchor('behind_edge', 790, -18),
      input_edge: anchor('input_edge', 220, 220, 'inside'),
    },
    neighbors: {
      top_right: ['top_center', 'behind_edge', 'input_edge'],
      top_center: ['top_left', 'top_right'],
      top_left: ['top_center'],
      behind_edge: ['top_right'],
      input_edge: ['top_right'],
    },
  }
  const engine = new PipSpatialMovementEngine()
  engine.syncMap(map)
  const res = engine.navigateTo('input_edge', map, { reducedMotion: false })
  assert.equal(res.animationHint, 'idle')
  assert.equal(engine.isMoving(), false)
})

test('PipSpatialMovementEngine avoids destinations overlapping terminal no-go zones when safe roof exists', () => {
  const noGoZones = [{ x: 10, y: 40, width: 800, height: 440, label: 'terminal-text' }]
  const anchor = (id, x, y, surface = 'top') => ({ id, x, y, surface, safeRest: true })
  const map = {
    width: 820,
    height: 520,
    isCompact: false,
    noGoZones,
    anchors: {
      top_left: anchor('top_left', 64, -22),
      top_center: anchor('top_center', 410, -22),
      top_right: anchor('top_right', 720, -22),
      behind_edge: anchor('behind_edge', 790, -18),
      input_edge: anchor('input_edge', 220, 220, 'inside'),
    },
    neighbors: {
      top_right: ['top_center', 'behind_edge', 'input_edge'],
      top_center: ['top_left', 'top_right'],
      top_left: ['top_center'],
      behind_edge: ['top_right'],
      input_edge: ['top_right'],
    },
  }
  const engine = new PipSpatialMovementEngine()
  engine.syncMap(map)
  engine.navigateTo('input_edge', map, { reducedMotion: true })
  const snap = engine.getSnapshot()
  assert.equal(isPointSafeFromNoGo(snap.x, snap.y, noGoZones), true)
})
