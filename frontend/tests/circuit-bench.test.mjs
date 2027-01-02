import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'

const storage = new Map()
const storageListeners = new Map()
globalThis.window = {
  localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
  },
  addEventListener: (type, listener) => storageListeners.set(type, listener),
  removeEventListener: type => storageListeners.delete(type),
}

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/shared/circuit/board';
      export * from './src/shared/circuit/bench';
      export * from './src/shared/circuit/circuits';
      export * from './src/shared/circuit/run';
      export * from './src/room3d/lab/circuit/layout';
      export * from './src/room3d/lab/circuit/benchStore';
      export * from './src/room3d/lab/circuit/benchGame';
      export * from './src/room3d/lab/circuit/words';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const m = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))

beforeEach(() => {
  storage.clear()
})

function pressWire(state, from, to, colour = 'red') {
  let s = m.play(state, { type: 'wire-colour', colour })
  s = m.play(s, { type: 'press-point', point: from })
  s = m.play(s, { type: 'press-point', point: to })
  assert.equal(s.message, null, `wiring ${from} -> ${to} failed: ${s.message}`)
  return s
}

function wirePowerByPlay(state) {
  let s = pressWire(state, 'psu.+', 't+1', 'red')
  s = pressWire(s, 'psu.-', 't-1', 'black')
  s = pressWire(s, 't+30', 'b+30', 'red')
  s = pressWire(s, 't-30', 'b-30', 'black')
  s = pressWire(s, 't+2', 'mcu.5V', 'red')
  s = pressWire(s, 't-2', 'mcu.GND1', 'black')
  return s
}

test('every point sits inside the viewBox at least 16 units from any other, and nearestPoint resolves every one', () => {
  assert.equal(m.ALL_POINTS.length, 443)
  const coords = m.ALL_POINTS.map(point => ({ point, ...m.pointAt(point) }))

  for (const { point, x, y } of coords) {
    assert.ok(x >= 0 && x <= m.BENCH_WIDTH, `${point} x=${x} out of viewBox`)
    assert.ok(y >= 0 && y <= m.BENCH_HEIGHT, `${point} y=${y} out of viewBox`)
    assert.equal(m.nearestPoint(x, y), point, `nearestPoint failed at ${point}`)
  }

  let minDistance = Infinity
  for (let i = 0; i < coords.length; i += 1) {
    for (let j = i + 1; j < coords.length; j += 1) {
      const dist = Math.hypot(coords[i].x - coords[j].x, coords[i].y - coords[j].y)
      if (dist < minDistance) minDistance = dist
      assert.ok(
        dist >= 16,
        `${coords[i].point} and ${coords[j].point} are only ${dist.toFixed(2)} units apart`,
      )
    }
  }
  assert.ok(minDistance >= 16)
  assert.equal(m.nearestPoint(2, 2, 15), null)

  // Bare-board internal node groups match physical breadboard strips and rails.
  assert.equal(m.bareNodePoints('c10').length, 5)
  assert.equal(m.bareNodePoints('t+4').length, 30)
  assert.deepEqual(m.bareNodePoints('mcu.GND1'), ['mcu.GND1', 'mcu.GND2'])

  // Wire paths are valid cubic Beziers for every orientation.
  for (const [a, b] of [['psu.+', 't+1'], ['t+30', 'b+30'], ['a3', 'a10'], ['j12', 'motor.M1']]) {
    const path = m.wirePath(a, b)
    assert.match(path, /^M -?\d+(?:\.\d+)? -?\d+(?:\.\d+)? C /)
  }
})

test('arrow keys reach every point on the bench from a1', () => {
  const dirs = ['up', 'down', 'left', 'right']
  const visited = new Set(['a1'])
  const queue = ['a1']

  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head]
    for (const dir of dirs) {
      const next = m.stepFrom(current, dir)
      if (!visited.has(next)) {
        visited.add(next)
        queue.push(next)
      }
    }
  }

  assert.equal(visited.size, m.ALL_POINTS.length)
  for (const point of m.ALL_POINTS) {
    assert.ok(visited.has(point), `point ${point} unreachable from a1 by arrows`)
  }

  let s = m.start()
  assert.equal(s.cursor, 'a1')
  s = m.play(s, { type: 'move-cursor', direction: 'right' })
  assert.equal(s.cursor, 'a2')
  s = m.play(s, { type: 'move-cursor', direction: 'left' })
  s = m.play(s, { type: 'move-cursor', direction: 'left' })
  assert.ok(m.LEFT_TERMINALS.includes(s.cursor))
})

test('the whole of power and eyes is played through play alone, press by press, to a pass', () => {
  let s = m.start()
  assert.equal(s.circuitId, 'power')
  assert.equal(m.isCircuitUnlocked(s.passed, 'eyes'), false)

  // Locked circuit cannot be opened early.
  const locked = m.play(s, { type: 'select-circuit', circuitId: 'eyes' })
  assert.equal(locked.circuitId, 'power')
  assert.equal(locked.message, 'circuit-locked')

  // Escape puts down what is in hand, and with nothing in hand reports nothing left to put down.
  assert.equal(m.hasInHand(s), false)
  let held = m.play(s, { type: 'pick-tool', tool: 'r220' })
  assert.equal(m.hasInHand(held), true)
  held = m.play(held, { type: 'escape' })
  assert.equal(m.hasInHand(held), false)
  assert.equal(held.tool, 'hand')

  // Wire circuit 1 (power) press by press and switch on.
  s = wirePowerByPlay(s)
  s = m.play(s, { type: 'toggle-power' })
  assert.equal(s.power, true)
  assert.equal(s.run.passed, true)
  assert.deepEqual(s.passed, ['power'])
  assert.equal(m.isCircuitUnlocked(s.passed, 'eyes'), true)

  // Move to circuit 2 (eyes): power switches off, existing power wiring stays on the board.
  s = m.play(s, { type: 'select-circuit', circuitId: 'eyes' })
  assert.equal(s.circuitId, 'eyes')
  assert.equal(s.power, false)
  assert.equal(s.bench.wires.length, 6)

  // Place 220 ohm resistor across b3 -> b7, checking validSecondHoles range dimming.
  s = m.play(s, { type: 'pick-tool', tool: 'r220' })
  s = m.play(s, { type: 'press-point', point: 'b3' })
  const resTargets = m.validSecondHoles(s)
  assert.ok(resTargets.has('b7'))
  assert.equal(resTargets.has('b20'), false)
  s = m.play(s, { type: 'press-point', point: 'b7' })
  assert.equal(s.message, null)
  assert.equal(s.tool, 'hand')

  // Place red LED across c7 (anode) -> c8 (cathode), checking polarised 2-col span.
  s = m.play(s, { type: 'pick-tool', tool: 'led' })
  s = m.play(s, { type: 'press-point', point: 'c7' })
  const ledTargets = m.validSecondHoles(s)
  assert.ok(ledTargets.has('c8'))
  assert.equal(ledTargets.has('c12'), false)
  s = m.play(s, { type: 'press-point', point: 'c8' })
  assert.equal(s.message, null)
  assert.equal(s.tool, 'hand')

  // Wire D2 -> a3 and a8 -> t-8, then flip power ON.
  s = pressWire(s, 'mcu.D2', 'a3', 'yellow')
  s = pressWire(s, 'a8', 't-8', 'black')
  s = m.play(s, { type: 'toggle-power' })
  assert.equal(s.run.passed, true)
  assert.deepEqual(s.passed, ['power', 'eyes'])
  assert.equal(m.isCircuitUnlocked(s.passed, 'wheels'), true)

  // Playback ticks through both steps and settles into held mode.
  assert.equal(s.playing, true)
  assert.equal(s.stepIndex, 0)
  s = m.play(s, { type: 'step-tick' })
  assert.equal(s.stepIndex, 1)
  s = m.play(s, { type: 'step-tick' })
  assert.equal(s.playing, false)
  s = m.play(s, { type: 'hold-step', index: 0 })
  assert.equal(s.stepIndex, 0)
})

test('nothing moves with the power on, while probes and step hold stay usable', () => {
  let s = wirePowerByPlay(m.start())
  s = m.play(s, { type: 'power-on' })
  const frozen = s.bench

  for (const action of [
    { type: 'pick-tool', tool: 'r220' },
    { type: 'press-point', point: 'a10' },
    { type: 'select', id: frozen.wires[0].id },
    { type: 'remove', id: frozen.wires[0].id },
    { type: 'undo' },
    { type: 'redo' },
    { type: 'turn' },
    { type: 'replace-dead' },
  ]) {
    const next = m.play(s, action)
    assert.equal(next.bench, frozen, `bench mutated on ${action.type} while power was on`)
    assert.equal(next.message, 'power-on-locked', `missing lock message on ${action.type}`)
  }

  // Probing works while live.
  s = m.play(s, { type: 'pick-tool', tool: 'probe-red' })
  s = m.play(s, { type: 'press-point', point: 't+1' })
  s = m.play(s, { type: 'pick-tool', tool: 'probe-black' })
  s = m.play(s, { type: 'press-point', point: 't-1' })
  assert.equal(s.message, null)
  assert.ok(m.meterReading(s).volts > 4.7)
})

test('undo and redo give back the same bench', () => {
  let s = m.start()
  const snapshots = [s.bench]

  s = pressWire(s, 'psu.+', 't+1', 'red')
  snapshots.push(s.bench)

  s = pressWire(s, 'psu.-', 't-1', 'black')
  snapshots.push(s.bench)

  s = m.play(s, { type: 'pick-tool', tool: 'r220' })
  s = m.play(s, { type: 'press-point', point: 'a4' })
  s = m.play(s, { type: 'press-point', point: 'a8' })
  snapshots.push(s.bench)

  s = m.play(s, { type: 'select', id: s.bench.wires[0].id })
  s = m.play(s, { type: 'remove' })
  snapshots.push(s.bench)

  for (let i = snapshots.length - 2; i >= 0; i -= 1) {
    s = m.play(s, { type: 'undo' })
    assert.deepEqual(s.bench, snapshots[i])
  }

  for (let i = 1; i < snapshots.length; i += 1) {
    s = m.play(s, { type: 'redo' })
    assert.deepEqual(s.bench, snapshots[i])
  }

  // A new edit after undo discards the redo branch.
  s = m.play(s, { type: 'undo' })
  assert.equal(s.future.length, 1)
  s = pressWire(s, 'a1', 'a2', 'blue')
  assert.equal(s.future.length, 0)
  assert.equal(m.play(s, { type: 'redo' }).bench, s.bench)
})

test('a burnt LED stays burnt through undo, save and load, until it is swapped, and the held step measures the dead LED', () => {
  // Pass power first so eyes is open.
  let s = wirePowerByPlay(m.start())
  s = m.play(s, { type: 'power-on' })
  assert.equal(s.run.passed, true)
  s = m.play(s, { type: 'select-circuit', circuitId: 'eyes' })

  // Place LED without a resistor and wire directly from D2 to GND.
  s = m.play(s, { type: 'pick-tool', tool: 'led' })
  s = m.play(s, { type: 'press-point', point: 'c5' })
  s = m.play(s, { type: 'press-point', point: 'c6' })
  const ledId = s.bench.parts[0].id
  s = pressWire(s, 'mcu.D2', 'a5', 'yellow')
  s = pressWire(s, 'a6', 't-6', 'black')

  // Power ON burns the LED immediately, persists it into bench.dead, and orders deaths first.
  s = m.play(s, { type: 'power-on' })
  assert.equal(s.run.passed, false)
  assert.equal(m.isPartDead(s.bench, ledId), true)
  assert.equal(m.orderedSymptoms(s.run.symptoms)[0].id, 'led-burnt')

  // Held-step voltage across the burnt LED reads the post-death open circuit (~3.30 V), not the pre-death 2.37 V.
  s = m.play(s, { type: 'hold-step', index: 0 })
  s = m.play(s, { type: 'pick-tool', tool: 'probe-red' })
  s = m.play(s, { type: 'press-point', point: 'a5' })
  s = m.play(s, { type: 'pick-tool', tool: 'probe-black' })
  s = m.play(s, { type: 'press-point', point: 't-6' })
  const openVolts = m.meterReading(s).volts
  assert.ok(openVolts > 3.25 && openVolts < 3.35, `expected post-death open-circuit ~3.3 V, got ${openVolts}`)

  // Power OFF, undo last wire, redo last wire: the LED stays burnt through both.
  s = m.play(s, { type: 'power-off' })
  s = m.play(s, { type: 'undo' })
  assert.equal(m.isPartDead(s.bench, ledId), true)
  s = m.play(s, { type: 'redo' })
  assert.equal(m.isPartDead(s.bench, ledId), true)

  // Save to localStorage and reload from raw serialized JSON into a fresh game state: still burnt.
  m.saveBenchSave(m.toSave(s, 1000))
  const rawSaved = JSON.parse(storage.get(m.BENCH_STORAGE_KEY))
  let reloaded = m.start(m.readBenchSave(rawSaved))
  assert.equal(reloaded.circuitId, 'eyes')
  assert.equal(m.isPartDead(reloaded.bench, ledId), true)

  // Fix the wiring by adding a 220 ohm resistor in series; without swapping the burnt LED it still fails.
  const directWire = reloaded.bench.wires.find(w => w.from === 'mcu.D2' || w.to === 'mcu.D2')
  reloaded = m.play(reloaded, { type: 'remove', id: directWire.id })
  reloaded = m.play(reloaded, { type: 'pick-tool', tool: 'r220' })
  reloaded = m.play(reloaded, { type: 'press-point', point: 'b2' })
  reloaded = m.play(reloaded, { type: 'press-point', point: 'b5' })
  reloaded = pressWire(reloaded, 'mcu.D2', 'a2', 'yellow')

  reloaded = m.play(reloaded, { type: 'power-on' })
  assert.equal(reloaded.run.passed, false)
  assert.ok(reloaded.run.symptoms.some(sym => sym.id === 'part-already-dead'))

  // Swap the burnt LED with power off, then power on: passes.
  reloaded = m.play(reloaded, { type: 'power-off' })
  reloaded = m.play(reloaded, { type: 'replace-dead', target: ledId })
  assert.equal(m.isPartDead(reloaded.bench, ledId), false)
  reloaded = m.play(reloaded, { type: 'power-on' })
  assert.equal(reloaded.run.passed, true)
})

test('the meter reads what probeVolts and continuity say', () => {
  let s = wirePowerByPlay(m.start())
  s = m.play(s, { type: 'pick-tool', tool: 'r1k' })
  s = m.play(s, { type: 'press-point', point: 't+5' })
  s = m.play(s, { type: 'press-point', point: 'a5' })
  s = m.play(s, { type: 'pick-tool', tool: 'r2k' })
  s = m.play(s, { type: 'press-point', point: 'b5' })
  s = m.play(s, { type: 'press-point', point: 't-5' })

  // Power off: continuity matches continuity(bench, a, b).
  for (const [a, b] of [['a10', 'e10'], ['e10', 'f10'], ['t+1', 'b+20'], ['t+5', 'a5'], ['t-1', 'mcu.GND2']]) {
    s = m.play(s, { type: 'pick-tool', tool: 'probe-red' })
    s = m.play(s, { type: 'press-point', point: a })
    s = m.play(s, { type: 'pick-tool', tool: 'probe-black' })
    s = m.play(s, { type: 'press-point', point: b })
    const r = m.meterReading(s)
    assert.equal(r.mode, 'continuity')
    assert.equal(r.beeps, m.continuity(s.bench, a, b), `continuity mismatch for ${a} - ${b}`)
  }

  // Power on: volts matches probeVolts(solution, a, b), including polarity and floating 0.00 V.
  s = m.play(s, { type: 'power-on' })
  const sol = m.heldSolution(s)
  for (const [a, b] of [['a5', 't-1'], ['t-1', 'a5'], ['t+1', 't-1'], ['t+1', 'j29']]) {
    s = m.play(s, { type: 'pick-tool', tool: 'probe-red' })
    s = m.play(s, { type: 'press-point', point: a })
    s = m.play(s, { type: 'pick-tool', tool: 'probe-black' })
    s = m.play(s, { type: 'press-point', point: b })
    const r = m.meterReading(s)
    assert.equal(r.mode, 'volts')
    assert.equal(r.volts, m.probeVolts(sol, a, b), `voltage mismatch for ${a} - ${b}`)
  }

  // Lifting probes resets readings to 0.00 V (power on) and OL (power off).
  s = m.play(s, { type: 'clear-probes' })
  assert.equal(m.meterReading(s).volts, 0)
  s = m.play(s, { type: 'power-off' })
  assert.equal(m.meterReading(s).beeps, false)
})

test('a broken save opens an empty bench, a later schema version is left alone, and storage syncs across tabs', () => {
  for (const broken of [
    null,
    undefined,
    0,
    'not-json',
    [],
    {},
    { version: 99, bench: { parts: [], wires: [], dead: [] }, passed: ['power'], at: 1 },
    { version: 1, bench: 'corrupt', passed: ['bogus', 123], at: -5 },
  ]) {
    const s = m.start(broken)
    assert.deepEqual(s.bench, m.emptyBench())
    assert.deepEqual(s.passed, [])
    assert.equal(s.circuitId, 'power')
  }

  // A newer schema version in localStorage must not be overwritten.
  const future = JSON.stringify({ version: m.BENCH_DATA_VERSION + 1, bench: { newer: true }, passed: ['power'], at: 9 })
  storage.set(m.BENCH_STORAGE_KEY, future)
  // What is saved comes back as the same objects: otherwise the view takes its own save for another tab's and starts over.
  const mine = { bench: m.emptyBench(), passed: ['power'] }
  assert.equal(m.saveBenchSave(mine).passed, mine.passed)
  assert.equal(m.getBenchSave().bench, mine.bench)

  m.saveBenchSave({ bench: m.emptyBench(), passed: ['power'], at: 10 })
  assert.equal(storage.get(m.BENCH_STORAGE_KEY), future)
  storage.delete(m.BENCH_STORAGE_KEY)

  // Changes from another browser tab wake subscribers.
  let notified = 0
  const unwatch = m.watchBenchSave(() => { notified += 1 })
  const remote = m.toSave(wirePowerByPlay(m.start()), 2000)
  storage.set(m.BENCH_STORAGE_KEY, JSON.stringify(remote))
  storageListeners.get('storage')({ key: m.BENCH_STORAGE_KEY })
  assert.equal(notified, 1)
  assert.equal(m.getBenchSave().bench.wires.length, 6)
  unwatch()
  assert.equal(storageListeners.has('storage'), false)

  // Switching play mode keeps every wire and is remembered across saves, while old v1 saves stay readable.
  let modeState = wirePowerByPlay(m.start())
  assert.equal(modeState.mode, 'guide')
  assert.equal(modeState.introSeen, false)
  modeState = m.play(modeState, { type: 'dismiss-intro' })
  modeState = m.play(modeState, { type: 'set-mode', mode: 'free' })
  assert.equal(modeState.mode, 'free')
  assert.equal(modeState.introSeen, true)
  assert.equal(modeState.bench.wires.length, 6)
  m.saveBenchSave(m.toSave(modeState, 3000))
  const reloadedMode = m.start(m.readBenchSave(JSON.parse(storage.get(m.BENCH_STORAGE_KEY))))
  assert.equal(reloadedMode.mode, 'free')
  assert.equal(reloadedMode.introSeen, true)
  assert.equal(reloadedMode.bench.wires.length, 6)

  // Live v1 save without mode or introSeen reads cleanly and skips the first-time intro when progress exists.
  const legacy = m.readBenchSave({ version: 1, passed: ['power', 'eyes'], at: 500 })
  assert.deepEqual(legacy.passed, ['power', 'eyes'])
  assert.equal(legacy.mode, 'guide')
  assert.equal(legacy.introSeen, true)
})

test('printed names replace internal ids in all circuit wording, both languages are complete, and pure modules stay pure', () => {
  const rawIdPattern = /\b(?:psu|mcu|motor|servo|sensor)\.[A-Za-z0-9+-]+/
  for (const circuit of m.CIRCUITS) {
    for (const words of [circuit.name, circuit.goal, circuit.lesson, ...circuit.hints]) {
      assert.doesNotMatch(words.en, rawIdPattern, `${circuit.id} en leaks raw terminal id`)
      assert.doesNotMatch(words.vi, rawIdPattern, `${circuit.id} vi leaks raw terminal id`)
    }
  }

  for (const [key, pair] of Object.entries(m.MESSAGES)) {
    assert.ok(pair.en && pair.vi && pair.en !== pair.vi, `message ${key}`)
  }
  for (const [key, pair] of Object.entries(m.UI_WORDS)) {
    assert.ok(pair.en && pair.vi, `UI_WORDS.${key}`)
  }

  for (const file of ['layout', 'benchGame']) {
    const src = readFileSync(`src/room3d/lab/circuit/${file}.ts`, 'utf8')
    assert.doesNotMatch(src, /from '[^']*(?:react|three|\/web\/)/, `${file}.ts must stay pure`)
    assert.doesNotMatch(src, /\b(window|document|HTMLElement)\b/, `${file}.ts must not touch DOM`)
  }
  for (const file of ['layout.ts', 'benchGame.ts', 'benchStore.ts', 'guide.ts', 'words.ts', 'BrainBoard.tsx', 'Breadboard.tsx', 'Devices.tsx', 'FirstTimeIntro.tsx', 'Meter.tsx', 'RobotDevice.tsx', 'CircuitView.tsx']) {
    const src = readFileSync(`src/room3d/lab/circuit/${file}`, 'utf8')
    assert.doesNotMatch(src, /from '[^']*\/web\//, `${file} must not import from web/`)
    assert.doesNotMatch(src, /(?::\s*any\b|\bas\s+any\b|<any>)/, `${file} must not use any`)
  }
})
