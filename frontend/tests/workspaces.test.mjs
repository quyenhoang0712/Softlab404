import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { INTERACTIVE_LIST, INTERACTIVE_REGISTRY } from '../src/room3d/lab/interactions.ts'
import { musicEngine } from '../src/room3d/lab/music/musicEngine.ts'

const { outputFiles } = await build({
  entryPoints: ['./src/pip/autonomy/memory.ts'],
  bundle: true,
  write: false,
  format: 'esm',
})
const { PipLongTermMemory } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)

test('interactive registry contains the active studio’s bilingual objects with valid workspaces', () => {
  const activeIds = INTERACTIVE_LIST.map(item => item.id).sort()
  assert.deepEqual(activeIds, [
    'bench-lamp', 'bench-notebook', 'bookshelf', 'clock', 'coffee', 'compute_node', 'desk-drawer', 'electric-guitar', 'hidden_archive', 'keyboard', 'lab-door',
    'lighting_bar', 'lighting_lamp', 'macbook', 'main_computer', 'multimeter', 'my-robot', 'notebook', 'office-chair', 'oscilloscope',
    'pcb-bench', 'pegboard', 'pip-dock', 'porsche-911', 'robot-arm', 'robot-arms-drawer', 'robot-body-drawer', 'robot-head-drawer', 'robot-wheels-drawer', 'snake-plant', 'soldering-station', 'speakers',
    'turntable', 'whiteboard', 'window-blind',
  ])
  assert.equal(activeIds.length, 35)
  for (const item of INTERACTIVE_LIST) {
    assert.equal(INTERACTIVE_REGISTRY[item.id], item)
    assert.ok(item.name.en.length > 0 && item.name.vi.length > 0)
    assert.ok(item.tooltip.en.length > 0 && item.tooltip.vi.length > 0)
    assert.equal(item.anchor.length, 3)
  }
  assert.equal(INTERACTIVE_REGISTRY.hidden_archive.workspace, 'hidden_archive')
  assert.equal(INTERACTIVE_REGISTRY.compute_node.workspace, 'vehicle_vision')
  assert.equal(INTERACTIVE_REGISTRY.turntable.workspace, 'music_player')
})

test('musicEngine preserves playlist state, track selection, volume, and cleans up on stop', async () => {
  const origAudio = globalThis.Audio
  const origURL = globalThis.URL
  globalThis.Audio = class {
    addEventListener() {}
    removeEventListener() {}
    pause() {}
    play() { return Promise.resolve() }
  }
  globalThis.URL = { createObjectURL: () => 'blob:fake', revokeObjectURL: () => {} }
  try {
    musicEngine.stopAndCleanup()
    const initial = musicEngine.getSnapshot()
    assert.equal(initial.tracks.length, 0)
    assert.equal(initial.index, -1)
    assert.equal(initial.playing, false)

    await musicEngine.addLocalFiles([
      { name: 'FKJ - Ylang Ylang.mp3' },
      { name: 'FKJ - Skyline.mp3' },
      { name: 'Toshiki Soejima - Life.mp3' },
    ])
    assert.equal(musicEngine.getSnapshot().tracks.length, 3)

    musicEngine.selectTrack(2, false)
    assert.equal(musicEngine.getSnapshot().index, 2)

    musicEngine.setVolume(0.75)
    assert.equal(musicEngine.getSnapshot().volume, 0.75)
    assert.equal(musicEngine.getSnapshot().muted, false)

    musicEngine.setMuted(true)
    assert.equal(musicEngine.getSnapshot().muted, true)

    musicEngine.stopAndCleanup()
    assert.equal(musicEngine.getSnapshot().tracks.length, 0)
    assert.equal(musicEngine.getSnapshot().index, -1)
    assert.equal(musicEngine.getSnapshot().playing, false)
  } finally {
    globalThis.Audio = origAudio
    globalThis.URL = origURL
  }
})

test('PipLongTermMemory learns Room 01 workspace visits, durations, transitions, gestures, preferences, and migrates legacy payloads', () => {
  const mem = new PipLongTermMemory(1000)
  // Legacy schema v2 payload without room01 slice must migrate non-destructively
  assert.equal(mem.importState({ memorySchemaVersion: 2, anchorVisits: { top_right: 5 } }), true)
  assert.equal(mem.getState().anchorVisits.top_right, 5)
  assert.equal(mem.getState().room01.totalObservations, 0)

  mem.recordRoom01WorkspaceOpen('cv_library', 2000)
  mem.recordRoom01WorkspaceClose('cv_library', 4200, 6200)
  mem.recordRoom01WorkspaceOpen('vehicle_vision', 7000)
  mem.recordRoom01GestureOutcome('SGP-004', 'started', 0, undefined, 8000)
  mem.recordRoom01GestureOutcome('SGP-004', 'ended', 1200, 'released', 9200)
  mem.recordRoom01Preference('clock24h', false, 9500)

  const state = mem.getState().room01
  assert.equal(state.totalObservations, 6)
  assert.equal(state.workspaceVisits.cv_library, 1)
  assert.equal(state.workspaceDurationMs.cv_library, 4200)
  assert.equal(state.transitionCounts['cv_library->vehicle_vision'], 1)
  assert.equal(state.gestureOutcomes['SGP-004'].started, 1)
  assert.equal(state.gestureOutcomes['SGP-004'].completed, 1)
  assert.equal(state.preferences.clock24h, false)
  assert.equal(state.recentObservations.length, 6)
})
