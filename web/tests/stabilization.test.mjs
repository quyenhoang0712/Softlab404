import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

import { ROOM_REGISTRY as SHARED_ROOMS } from '../../shared/rooms.mjs'
import { TOOL_REGISTRY as SHARED_TOOLS } from '../../shared/tools.mjs'
import { TOP_LEVEL_COMMANDS as SHARED_CMDS } from '../../shared/commandNames.mjs'
import { ROOM_REGISTRY as WEB_ROOMS } from '../src/rooms/registry.ts'
import { TOOL_REGISTRY as WEB_TOOLS } from '../src/config/system.ts'
import { TOP_LEVEL_COMMANDS as WEB_CMDS } from '../src/config/commandNames.ts'
import { musicEngine } from '../src/rooms/node_01/vision/workspaces/musicEngine.ts'
import { PipSpatialMovementEngine } from '../src/pip/spatial/movementEngine.ts'
import { isPointSafeFromNoGo } from '../src/pip/spatial/terminalEnvironment.ts'

test('Shared Core registries are single source of truth with zero web/src imports in server/', () => {
  assert.deepEqual(WEB_ROOMS, SHARED_ROOMS)
  assert.deepEqual(WEB_TOOLS, SHARED_TOOLS)
  assert.deepEqual(WEB_CMDS, SHARED_CMDS)

  const serverDir = path.resolve(import.meta.dirname, '../../server')
  for (const file of fs.readdirSync(serverDir)) {
    if (!file.endsWith('.mjs')) continue
    const content = fs.readFileSync(path.join(serverDir, file), 'utf8')
    assert.equal(content.includes('web/src'), false, `server/${file} must not import web/src`)
  }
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
    musicEngine.addLocalFiles([{ name: 'track1.mp3' }, { name: 'track2.mp3' }], 'local')
    const baseLen = musicEngine.getSnapshot().tracks.length
    // Start track1 (its play() promise is pending)
    musicEngine.selectTrack(baseLen - 2, true)
    assert.equal(musicEngine.getSnapshot().playing, true)
    // Rapidly switch to track2 (which resolves)
    musicEngine.selectTrack(baseLen - 1, true)
    assert.equal(musicEngine.getSnapshot().playing, true)
    // Now track1's stale play() rejects with AbortError
    rejectFirstPlay?.(new Error('AbortError'))
    await new Promise(r => setTimeout(r, 10))
    // Track2 must STILL be playing!
    assert.equal(musicEngine.getSnapshot().playing, true)
    assert.equal(musicEngine.getSnapshot().index, baseLen - 1)
  } finally {
    musicEngine.stopAndCleanup()
    globalThis.Audio = origAudio
    globalThis.window = origWindow
    globalThis.URL = origURL
  }
})

test('PipSpatialMovementEngine avoids destinations and paths overlapping terminal no-go zones', () => {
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
  assert.equal(isPointSafeFromNoGo(snap.x, snap.y, noGoZones), true, `Expected PIP outside no-go zone, got (${snap.x}, ${snap.y})`)
})
