import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/rooms/node_01/vision/focusSession';
      export * from './src/rooms/node_01/vision/roomState';
      export * from './src/rooms/node_01/vision/popup/tasks';
      export * from './src/rooms/node_01/vision/popup/volume';
      export { musicEngine } from './src/rooms/node_01/vision/workspaces/musicEngine';
      export { OBJECT_PANELS } from './src/rooms/node_01/vision/interactions';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const {
  formatRemaining, isCounting, timeLeft, addTask, toggleTask, loadTasks, saveTasks, TASK_MAX_LENGTH, loadVolume, saveVolume,
  OBJECT_PANELS, getRoomState, loadRoomState, updateRoomState, settleLamps, startTimer, pauseTimer, resetTimer, setWorkMinutes, tickTimer, musicEngine, changeLighting,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

function useStorage(t, storage) {
  const before = globalThis.window
  globalThis.window = { localStorage: storage }
  t.after(() => { globalThis.window = before })
}

test('every panel is in the popup of some object', () => {
  assert.deepEqual([...new Set(Object.values(OBJECT_PANELS))].sort(), ['library', 'lights', 'music', 'pip', 'tasks'])
})

const MIN = 60_000

const memory = () => {
  const kept = new Map()
  return { getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value) } }
}

test('work changes the light and gives back what was there, and what is kept is never the session', t => {
  useStorage(t, memory())
  settleLamps('day')
  updateRoomState({ lighting: { ...getRoomState().lighting, benchLampOn: true, preset: 'day' } })
  const before = getRoomState().lighting
  startTimer(1000)
  assert.equal(getRoomState().timer.endsAt, 1000 + 25 * MIN)
  assert.equal(getRoomState().lighting.benchLampOn, false)
  // Started again while it runs: the same session.
  startTimer(9000)
  assert.equal(getRoomState().timer.endsAt, 1000 + 25 * MIN)

  const kept = loadRoomState()
  assert.equal(kept.focus, null)
  assert.equal(isCounting(kept.timer), false)
  assert.deepEqual(kept.lighting, before)
  assert.equal(kept.lampsDaypart, 'day')

  resetTimer()
  assert.deepEqual(getRoomState().lighting, before)
  assert.equal(getRoomState().focusMoment, 'stopped')
})

test('the timer pauses, goes on, and is reset to the length chosen', t => {
  useStorage(t, memory())
  resetTimer()
  setWorkMinutes(15)
  startTimer(0)
  // Chosen for the next one only.
  setWorkMinutes(50)
  assert.equal(getRoomState().timer.minutes, 15)
  pauseTimer(4 * MIN)
  assert.equal(timeLeft(getRoomState().timer, 99 * MIN), 11 * MIN)
  assert.equal(getRoomState().focus, null)
  tickTimer(99 * MIN)
  assert.equal(getRoomState().timer.phase, 'work')
  startTimer(100 * MIN)
  assert.equal(timeLeft(getRoomState().timer, 101 * MIN), 10 * MIN)
  resetTimer()
  assert.equal(timeLeft(getRoomState().timer), 15 * MIN)
  assert.equal(isCounting(getRoomState().timer), false)
  setWorkMinutes(25)
})

test('work runs into a five-minute break, and the break into a timer at rest', t => {
  useStorage(t, memory())
  startTimer(0)
  tickTimer(25 * MIN - 1)
  assert.equal(getRoomState().timer.phase, 'work')
  tickTimer(25 * MIN)
  assert.equal(getRoomState().timer.phase, 'break')
  assert.equal(getRoomState().focusMoment, 'done')
  assert.equal(getRoomState().focus, null)
  assert.equal(timeLeft(getRoomState().timer, 25 * MIN), 5 * MIN)
  tickTimer(30 * MIN)
  assert.equal(getRoomState().focusMoment, 'breakOver')
  assert.deepEqual([getRoomState().timer.phase, isCounting(getRoomState().timer)], ['work', false])
  assert.equal(timeLeft(getRoomState().timer), 25 * MIN)
})

test('what is set by hand during a session outlives it, and a lamp’s brightness is kept', t => {
  const store = memory()
  useStorage(t, store)
  startTimer()
  changeLighting({ benchLampOn: true, benchLampLevel: 0.4 })
  assert.equal(loadRoomState().lighting.benchLampLevel, 0.4)
  resetTimer()
  const { benchLampOn, benchLampLevel } = getRoomState().lighting
  assert.deepEqual([benchLampOn, benchLampLevel], [true, 0.4])
  store.setItem('softlab.room.settings.v1', '{"lighting":{"benchLampLevel":40,"deskLampLevel":0}}')
  assert.equal(loadRoomState().lighting.benchLampLevel, 1)
  assert.equal(loadRoomState().lighting.deskLampLevel, 0)
})

class FakeAudio {
  volume = 1
  loop = false
  currentTime = 0
  duration = 120
  addEventListener() {}
  removeEventListener() {}
  pause() {}
  play() { return Promise.resolve() }
}

test('work puts music on and off again when tracks exist, and leaves alone what was playing before it', async t => {
  useStorage(t, memory())
  const origAudio = globalThis.Audio
  const origURL = globalThis.URL
  globalThis.Audio = FakeAudio
  globalThis.URL = { createObjectURL: () => 'blob:focus-track', revokeObjectURL: () => {} }
  t.after(() => {
    musicEngine.stopAndCleanup()
    globalThis.Audio = origAudio
    globalThis.URL = origURL
  })

  const playing = () => musicEngine.getSnapshot().playing
  // Empty playlist: focus session does not flip playing on.
  musicEngine.stopAndCleanup()
  startTimer()
  assert.equal(playing(), false)
  resetTimer()

  await musicEngine.addLocalFiles([{ name: 'FKJ - Ylang Ylang.mp3' }])
  startTimer()
  assert.equal(playing(), true)
  resetTimer()
  assert.equal(playing(), false)

  musicEngine.togglePlay()
  startTimer()
  resetTimer()
  assert.equal(playing(), true)
})

test('a daypart that turns during a session sets the lamps it goes back to', t => {
  useStorage(t, memory())
  settleLamps('day')
  startTimer(0)
  const during = getRoomState().lighting
  settleLamps('night')
  assert.equal(getRoomState().lighting, during)
  resetTimer()
  const { deskLampOn, lightBarOn, benchLampOn } = getRoomState().lighting
  assert.deepEqual([deskLampOn, lightBarOn, benchLampOn], [true, true, true])
})

test('the volume is kept, and a damaged one ignored', t => {
  const store = memory()
  useStorage(t, store)
  assert.equal(loadVolume(), null)
  saveVolume(0.3)
  assert.equal(loadVolume(), 0.3)
  store.setItem('softlab.room.volume.v1', '7')
  assert.equal(loadVolume(), null)
})

test('the countdown reads 25:00 down to 00:00', () => {
  assert.equal(formatRemaining(25 * MIN), '25:00')
  assert.equal(formatRemaining(25 * MIN - 1000), '24:59')
  assert.equal(formatRemaining(400), '00:01')
  assert.equal(formatRemaining(-5000), '00:00')
})

test('tasks are added trimmed, ticked, and kept', t => {
  const kept = new Map()
  useStorage(t, { getItem: key => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value) } })
  assert.deepEqual(loadTasks(), [])
  assert.deepEqual(addTask([], '   ', 'a'), [])
  const tasks = toggleTask(addTask(addTask([], '  hàn mạch ', 'a'), 'x'.repeat(500), 'b'), 'a')
  assert.deepEqual(tasks[0], { id: 'a', text: 'hàn mạch', done: true })
  assert.equal(tasks[1].text.length, TASK_MAX_LENGTH)
  assert.equal(tasks[1].done, false)
  saveTasks(tasks)
  assert.deepEqual(loadTasks(), tasks)
})

test('a damaged or blocked store is an empty list, not a crash', t => {
  let saved = '{not json'
  useStorage(t, { getItem: () => saved, setItem: () => { throw new Error('blocked') } })
  assert.deepEqual(loadTasks(), [])
  saved = '{"a":1}'
  assert.deepEqual(loadTasks(), [])
  saved = '[null, 3, {"id":"a","text":"ok","done":false}, {"id":"b"}]'
  assert.deepEqual(loadTasks(), [{ id: 'a', text: 'ok', done: false }])
  saveTasks([])
})
