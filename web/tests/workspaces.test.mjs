import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { INTERACTIVE_LIST, INTERACTIVE_REGISTRY } from '../src/rooms/node_01/vision/interactions.ts'
import {
  autocompleteDevCommand,
  executeDevCommand,
} from '../src/rooms/node_01/vision/workspaces/devTerminalEngine.ts'
import { musicEngine } from '../src/rooms/node_01/vision/workspaces/musicEngine.ts'
import { ROOM_01_RELEASES } from '../src/config/releases.ts'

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
    'bench-lamp', 'bench-notebook', 'bookshelf', 'clock', 'coffee', 'compute_node', 'desk-drawer', 'electric-guitar', 'hidden_archive', 'lab-door',
    'lighting_bar', 'lighting_lamp', 'macbook', 'main_computer', 'multimeter', 'notebook', 'office-chair', 'oscilloscope',
    'pcb-bench', 'pegboard', 'pip-dock', 'porsche-911', 'robot-arm', 'snake-plant', 'soldering-station', 'speakers',
    'turntable', 'whiteboard', 'window-blind',
  ])
  assert.equal(activeIds.length, 29)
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

test('dev terminal engine handles whitelisted commands, updated protocol outputs, and blocks arbitrary commands', () => {
  const snapshot = {
    cameraStatus: 'idle',
    modelStatus: 'idle',
    backend: 'idle',
    inferenceFps: 0,
    renderFps: 60,
    latencyMs: 0,
    stages: [{ label: 'Camera Input', detail: 'idle', state: 'idle' }],
  }

  assert.equal(autocompleteDevCommand('pip'), 'pipeline')
  assert.equal(executeDevCommand('clear', 'en', snapshot).type, 'clear')
  assert.equal(executeDevCommand('exit', 'vi', snapshot).type, 'exit')

  const models = executeDevCommand('models', 'en', snapshot)
  assert.equal(models.type, 'append')
  assert.ok(models.lines.some(l => l.text.includes('MediaPipe HandLandmarker')))
  assert.ok(models.lines.some(l => l.text.includes('PIP Local ML')))
  assert.ok(models.lines.some(l => l.text.includes('web/models/hand_landmarker.task')))
  assert.ok(!models.lines.some(l => /yolo/i.test(l.text)))

  const python = executeDevCommand('python', 'en', snapshot)
  assert.ok(python.lines.some(l => l.text.includes('ml/pip_tutor/')))
  assert.ok(python.lines.some(l => l.text.includes('desktop-final')))
  assert.ok(!python.lines.some(l => l.text.includes('desktop/')))

  const vision = executeDevCommand('vision', 'en', snapshot)
  assert.equal(vision.type, 'append')
  assert.ok(vision.lines.some(l => l.text.includes('DUAL_PINCH') && l.text.includes('ELECTRIC_LINK')))

  const blocked = executeDevCommand('rm -rf /', 'en', snapshot)
  assert.equal(blocked.type, 'append')
  assert.ok(blocked.lines[0].text.includes('not in sandbox whitelist'))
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

    musicEngine.toggleMute()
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

test('ROOM_01_RELEASES deployment manifest is reverse-chronological, deployed-only, and categorized', () => {
  const validCategories = new Set(['Added', 'Improved', 'Fixed', 'Removed'])
  assert.ok(ROOM_01_RELEASES.length >= 4)
  for (let i = 0; i < ROOM_01_RELEASES.length; i++) {
    const r = ROOM_01_RELEASES[i]
    assert.equal(r.status, 'deployed')
    assert.ok(r.title.en.length > 0 && r.title.vi.length > 0)
    assert.ok(r.changes.length > 0)
    for (const c of r.changes) {
      assert.ok(validCategories.has(c.category))
      assert.ok(c.text.en.length > 0 && c.text.vi.length > 0)
    }
    if (i > 0) {
      assert.ok(ROOM_01_RELEASES[i - 1].date >= r.date, 'releases must be reverse chronological')
    }
  }
})

test('deployment log groups post-baseline commits by date, skips merges and maps conventional types', async () => {
  const { buildAutoReleases, classifyCommit, collectDeploymentLog } = await import('../scripts/deployment-log.mjs')
  const { mergeReleases } = await import('../src/config/releases.ts')
  assert.deepEqual(classifyCommit('feat(room): add clock'), { category: 'Added', text: 'Add clock' })
  assert.equal(classifyCommit('fix: x').category, 'Fixed')
  for (const t of ['perf', 'refactor', 'style', 'docs', 'chore', 'build']) {
    assert.equal(classifyCommit(`${t}: x`).category, 'Improved')
  }
  assert.equal(classifyCommit('Plain message').category, 'Improved')

  const auto = buildAutoReleases([
    { sha: 'aaa1111', date: '2026-12-19', subject: 'feat: newest' },
    { sha: 'bbb2222', date: '2026-12-19', subject: "Merge branch 'x'" },
    { sha: 'ccc3333', date: '2026-12-18', subject: 'Merge pull request #1 from a/b' },
    { sha: 'ddd4444', date: '2026-12-18', subject: 'fix(pip): older' },
  ])
  assert.equal(auto.length, 2)
  assert.equal(auto[0].commit, 'aaa1111')
  assert.equal(auto[0].title.en, 'Latest Updates')
  assert.equal(auto[0].changes.length, 1)
  assert.equal(auto[1].changes[0].category, 'Fixed')

  const merged = mergeReleases(auto)
  assert.equal(merged.length, auto.length + ROOM_01_RELEASES.length)
  for (let i = 1; i < merged.length; i++) assert.ok(merged[i - 1].date >= merged[i].date)

  // No git repository: falls back to Vercel env vars, never throws.
  const dir = (await import('node:fs')).mkdtempSync((await import('node:path')).join((await import('node:os')).tmpdir(), 'nogit-'))
  assert.deepEqual(collectDeploymentLog({ cwd: dir, env: {} }), [])
  const fromEnv = collectDeploymentLog({
    cwd: dir,
    env: { VERCEL_GIT_COMMIT_SHA: '0123456789abcdef', VERCEL_GIT_COMMIT_MESSAGE: 'perf: faster\n\nbody' },
    now: new Date('2026-12-20T00:00:00Z'),
  })
  assert.equal(fromEnv.length, 1)
  assert.equal(fromEnv[0].commit, '0123456')
  assert.deepEqual(fromEnv[0].changes, [{ category: 'Improved', text: { en: 'Faster', vi: 'Faster' } }])
})
