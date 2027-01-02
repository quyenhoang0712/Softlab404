import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/shared/circuit/board';
      export * from './src/shared/circuit/bench';
      export * from './src/shared/circuit/solve';
      export * from './src/shared/circuit/circuits';
      export * from './src/shared/circuit/run';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const m = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))

function mustPlace(bench, kind, at, turned = false) {
  const res = m.place(bench, kind, at, turned)
  assert.equal(res.ok, true, `place ${kind} at ${JSON.stringify(at)} failed: ${res.ok ? '' : res.reason}`)
  return res
}

function mustConnect(bench, from, to, colour = 'yellow') {
  const res = m.connect(bench, from, to, colour)
  assert.equal(res.ok, true, `connect ${from} -> ${to} failed: ${res.ok ? '' : res.reason}`)
  return res
}

function wireList(bench, wires) {
  let b = bench
  for (const [from, to, colour] of wires) b = mustConnect(b, from, to, colour).bench
  return b
}

function hasSymptom(run, id, extra = null) {
  return run.symptoms.some(s => s.id === id && (!extra || Object.entries(extra).every(([k, v]) => s[k] === v)))
}

function withinPct(actual, expected, pct = 1) {
  const rel = Math.abs(actual - expected) / Math.abs(expected)
  assert.ok(rel <= pct / 100, `expected ${actual} to be within ${pct}% of ${expected} (off by ${(rel * 100).toFixed(3)}%)`)
}

// --- Build 1: canonical cumulative wiring of all five circuits ---

function wirePower1(bench = m.emptyBench()) {
  return wireList(bench, [
    ['psu.+', 't+1', 'red'],
    ['psu.-', 't-1', 'black'],
    ['t+30', 'b+30', 'red'],
    ['t-30', 'b-30', 'black'],
    ['t+2', 'mcu.5V', 'red'],
    ['t-2', 'mcu.GND1', 'black'],
  ])
}

function addEyes1(bench) {
  let b = mustConnect(bench, 'mcu.D2', 'a3', 'yellow').bench
  b = mustPlace(b, 'r220', ['b3', 'b7']).bench
  b = mustPlace(b, 'led', 'c7').bench
  b = mustConnect(b, 'a8', 't-8', 'black').bench
  return b
}

function addWheels1(bench) {
  let b = mustPlace(bench, 'driver', 'e12').bench
  b = wireList(b, [
    ['mcu.D3', 'a12', 'blue'],
    ['mcu.D4', 'a13', 'green'],
    ['a14', 't-14', 'black'],
    ['j12', 'motor.M1', 'orange'],
    ['j13', 'motor.M2', 'white'],
    ['j14', 'b+14', 'red'],
  ])
  return b
}

function addArms1(bench, withCap = true) {
  let b = wireList(bench, [
    ['servo.5V', 't+18', 'red'],
    ['servo.GND', 't-18', 'black'],
    ['servo.SIG', 'mcu.D5', 'yellow'],
  ])
  if (withCap) b = mustPlace(b, 'cap470', 't+20').bench
  return b
}

function addSense1(bench) {
  let b = wireList(bench, [
    ['sensor.VCC', 'b+22', 'red'],
    ['sensor.GND', 'b-22', 'black'],
    ['sensor.TRIG', 'mcu.D6', 'blue'],
    ['sensor.ECHO', 'a24', 'green'],
  ])
  b = mustPlace(b, 'r1k', ['b24', 'b26']).bench
  b = mustPlace(b, 'r2k', ['c26', 't-26']).bench
  b = mustConnect(b, 'a26', 'mcu.D7', 'white').bench
  return b
}

// --- Build 2: a completely different cumulative wiring of all five circuits ---

function wirePower2(bench = m.emptyBench()) {
  // Feeds the bottom rail first and links top/bottom ground through the controller's internal GND1-GND2 plane.
  return wireList(bench, [
    ['psu.+', 'b+5', 'red'],
    ['psu.-', 'b-5', 'black'],
    ['b+6', 't+6', 'red'],
    ['b-6', 'mcu.GND1', 'black'],
    ['mcu.GND2', 't-6', 'black'],
    ['t+5', 'mcu.5V', 'red'],
  ])
}

function addEyes2(bench) {
  // Turned LED with the 220 ohm resistor on the cathode side down to the bottom rail.
  let b = mustConnect(bench, 'mcu.D2', 'g10', 'yellow').bench
  b = mustPlace(b, 'led', 'h9', true).bench
  b = mustPlace(b, 'r220', ['i9', 'b-9']).bench
  return b
}

function addWheels2(bench) {
  // Motor driver turned 180 degrees across the channel and wired on swapped channels (D3->IN2, OUT2->M1).
  let b = mustPlace(bench, 'driver', 'e15', true).bench
  b = wireList(b, [
    ['mcu.D3', 'h16', 'blue'],
    ['mcu.D4', 'h17', 'green'],
    ['h15', 'b-15', 'black'],
    ['c16', 'motor.M1', 'orange'],
    ['c17', 'motor.M2', 'white'],
    ['c15', 't+15', 'red'],
  ])
  return b
}

function addArms2(bench) {
  // Servo fed from bottom rails, signal routed via a breadboard strip, capacitor mounted in the main area.
  let b = wireList(bench, [
    ['servo.5V', 'b+20', 'red'],
    ['servo.GND', 'b-20', 'black'],
    ['servo.SIG', 'a22', 'yellow'],
    ['b22', 'mcu.D5', 'yellow'],
  ])
  b = mustPlace(b, 'cap470', 'c20').bench
  b = wireList(b, [
    ['a20', 't+20', 'red'],
    ['a21', 't-21', 'black'],
  ])
  return b
}

function addSense2(bench) {
  // Different voltage divider: 220 ohm top over 1 kohm bottom (4.90 V * 1000 / (470 + 220 + 1000) = 2.90 V).
  let b = wireList(bench, [
    ['sensor.VCC', 't+25', 'red'],
    ['sensor.GND', 't-25', 'black'],
    ['sensor.TRIG', 'f25', 'blue'],
    ['g25', 'mcu.D6', 'blue'],
    ['sensor.ECHO', 'f27', 'green'],
  ])
  b = mustPlace(b, 'r220', ['g27', 'g29']).bench
  b = mustPlace(b, 'r1k', ['h29', 'b-29']).bench
  b = mustConnect(b, 'i29', 'mcu.D7', 'white').bench
  return b
}

test('board geometry, leg footprints and pure bench moves', () => {
  assert.equal(m.ALL_HOLES.length, 420)
  assert.equal(m.sameBareNode('a5', 'e5'), true)
  assert.equal(m.sameBareNode('e5', 'f5'), false)
  assert.equal(m.sameBareNode('t+1', 't+30'), true)
  assert.equal(m.sameBareNode('t+1', 'b+1'), false)
  assert.equal(m.sameBareNode('mcu.GND1', 'mcu.GND2'), true)

  // Driver fits across e/f columns 1..28 only.
  assert.deepEqual(m.legsOf('driver', 'e1'), { IN1: 'e1', IN2: 'e2', GND: 'e3', OUT1: 'f1', OUT2: 'f2', VM: 'f3' })
  assert.deepEqual(m.legsOf('driver', 'e28', true), { IN1: 'f30', IN2: 'f29', GND: 'f28', OUT1: 'e30', OUT2: 'e29', VM: 'e28' })
  assert.equal(m.legsOf('driver', 'a5'), null)
  assert.equal(m.legsOf('driver', 'e29'), null)

  // Resistors span any two holes up to 10 columns apart, not 11.
  assert.deepEqual(m.legsOf('r1k', ['a1', 'j11']), { a: 'a1', b: 'j11' })
  assert.equal(m.legsOf('r1k', ['a1', 'a12']), null)

  // Polarised parts span across rail pairs when anchored on a rail.
  assert.deepEqual(m.legsOf('cap470', 't+5', false), { '+': 't+5', '-': 't-5' })
  assert.deepEqual(m.legsOf('cap470', 't+5', true), { '+': 't-5', '-': 't+5' })

  // Invalid moves return the exact same state object with a reason.
  let b = m.emptyBench()
  const sameWire = m.connect(b, 'a1', 'a1')
  assert.equal(sameWire.ok, false)
  assert.equal(sameWire.reason, 'same-point')
  assert.equal(sameWire.bench, b)

  const badPart = m.place(b, 'driver', 'b10')
  assert.equal(badPart.ok, false)
  assert.equal(badPart.reason, 'does-not-fit')
  assert.equal(badPart.bench, b)

  const samePart = m.place(b, 'r220', ['c5', 'c5'])
  assert.equal(samePart.ok, false)
  assert.equal(samePart.reason, 'same-point')
  assert.equal(samePart.bench, b)

  const p1 = mustPlace(b, 'led', 'c5')
  b = p1.bench
  const overlap = m.connect(b, 'c5', 't-5')
  assert.equal(overlap.ok, false)
  assert.equal(overlap.reason, 'taken')
  assert.equal(overlap.bench, b)

  const w1 = mustConnect(b, 'psu.+', 't+1', 'red')
  b = w1.bench
  const secondTermWire = m.connect(b, 'psu.+', 't+2', 'red')
  assert.equal(secondTermWire.ok, false)
  assert.equal(secondTermWire.reason, 'taken')
  assert.equal(secondTermWire.bench, b)

  // Removing frees the holes and clears any dead record on that part.
  const bDead = m.markDead(b, [{ kind: 'part', id: p1.id, reason: 'burnt' }])
  assert.equal(m.isPartDead(bDead, p1.id), true)
  const bRemoved = m.remove(bDead, p1.id)
  assert.equal(bRemoved.parts.length, 0)
  assert.equal(bRemoved.dead.length, 0)
  assert.equal(m.connect(bRemoved, 'c5', 't-5').ok, true)
})

test('one good wiring of every circuit passes cumulatively on the same board', () => {
  let b = wirePower1()
  for (const [id, extend] of [
    ['power', x => x],
    ['eyes', addEyes1],
    ['wheels', addWheels1],
    ['arms', addArms1],
    ['sense', addSense1],
  ]) {
    b = extend(b)
    const run = m.powerOn(b, id)
    assert.equal(run.passed, true, `${id} failed: ${JSON.stringify(run.symptoms)}`)
    assert.deepEqual(run.died, [], id)
    assert.deepEqual(run.symptoms, [], id)
  }

  // Every earlier circuit still passes once all five sit on the board together.
  for (const id of m.CIRCUIT_IDS) {
    const run = m.powerOn(b, id)
    assert.equal(run.passed, true, `${id} broke after later circuits: ${JSON.stringify(run.symptoms)}`)
  }
})

test('a different good wiring of every circuit also passes cumulatively', () => {
  let b = wirePower2()
  for (const [id, extend] of [
    ['power', x => x],
    ['eyes', addEyes2],
    ['wheels', addWheels2],
    ['arms', addArms2],
    ['sense', addSense2],
  ]) {
    b = extend(b)
    const run = m.powerOn(b, id)
    assert.equal(run.passed, true, `alternate ${id} failed: ${JSON.stringify(run.symptoms)}`)
    assert.deepEqual(run.died, [], id)
    assert.deepEqual(run.symptoms, [], id)
  }

  for (const id of m.CIRCUIT_IDS) {
    const run = m.powerOn(b, id)
    assert.equal(run.passed, true, `alternate ${id} broke on full board: ${JSON.stringify(run.symptoms)}`)
  }
})

test('every mistake in the table fails with its symptom and kills what it should kill', () => {
  // 1. power: rails not joined (both rails missing, and only + joined with - left floating).
  const unjoined = wireList(m.emptyBench(), [
    ['psu.+', 't+1', 'red'],
    ['psu.-', 't-1', 'black'],
    ['t+2', 'mcu.5V', 'red'],
    ['t-2', 'mcu.GND1', 'black'],
  ])
  const rUnjoined = m.powerOn(unjoined, 'power')
  assert.equal(rUnjoined.passed, false)
  assert.deepEqual(rUnjoined.died, [])
  assert.ok(hasSymptom(rUnjoined, 'rail-unpowered', { rail: 'bottom' }))
  assert.equal(m.probeVolts(rUnjoined.steps[0].solution, 'b+1', 'b-1'), 0)

  const halfJoined = mustConnect(unjoined, 't+30', 'b+30', 'red').bench
  const rHalf = m.powerOn(halfJoined, 'power')
  assert.equal(rHalf.passed, false)
  assert.ok(hasSymptom(rHalf, 'rail-unpowered', { rail: 'bottom' }))
  assert.equal(m.probeVolts(rHalf.steps[0].solution, 'b+1', 'b-1'), 0)

  // 2. power: + to - short goes to CC at 0.80 A.
  const shorted = mustConnect(wirePower1(), 't+10', 't-10', 'yellow').bench
  const rShort = m.powerOn(shorted, 'power')
  assert.equal(rShort.passed, false)
  assert.equal(rShort.steps[0].solution.supply.mode, 'cc')
  assert.ok(Math.abs(rShort.steps[0].solution.supply.amps - 0.8) < 1e-6)
  assert.ok(Math.abs(rShort.steps[0].solution.supply.volts - 0.8) < 1e-3)
  assert.equal(m.probeVolts(rShort.steps[0].solution, 't+1', 't-1'), 0)
  assert.ok(hasSymptom(rShort, 'supply-cc'))

  // 3. eyes: no resistor burns the LED (> 30 mA); burnt LED stays dead until swapped.
  let noRes = wirePower1()
  const ledPlace = mustPlace(noRes, 'led', 'c5')
  noRes = wireList(ledPlace.bench, [['mcu.D2', 'a5', 'yellow'], ['a6', 't-6', 'black']])
  const rNoRes = m.powerOn(noRes, 'eyes')
  assert.equal(rNoRes.passed, false)
  assert.deepEqual(rNoRes.died, [{ kind: 'part', id: ledPlace.id, reason: 'burnt' }])
  assert.ok(hasSymptom(rNoRes, 'led-burnt', { partId: ledPlace.id }))
  assert.ok(hasSymptom(rNoRes, 'pin-overload', { pin: 'mcu.D2' }))

  // Persist the death, fix the wiring with a resistor, and confirm the burnt LED stays dark until replaced.
  let burntBench = m.markDead(noRes, rNoRes.died)
  burntBench = m.remove(burntBench, burntBench.wires.find(w => w.from === 'mcu.D2').id)
  burntBench = mustConnect(burntBench, 'mcu.D2', 'a2', 'yellow').bench
  burntBench = mustPlace(burntBench, 'r220', ['b2', 'b5']).bench
  const rStillDead = m.powerOn(burntBench, 'eyes')
  assert.equal(rStillDead.passed, false)
  assert.equal(rStillDead.steps[0].solution.parts[ledPlace.id].amps, 0)
  assert.ok(hasSymptom(rStillDead, 'part-already-dead', { partId: ledPlace.id }))
  assert.ok(hasSymptom(rStillDead, 'led-dark', { partId: ledPlace.id }))
  const rSwapped = m.powerOn(m.replaceDead(burntBench, ledPlace.id), 'eyes')
  assert.equal(rSwapped.passed, true)

  // 4. eyes: backwards LED is dark (0.0 mA), nothing dies.
  let backwardsLed = wirePower1()
  backwardsLed = mustConnect(backwardsLed, 'mcu.D2', 'a3', 'yellow').bench
  backwardsLed = mustPlace(backwardsLed, 'r220', ['b3', 'b7']).bench
  backwardsLed = mustPlace(backwardsLed, 'led', 'c7', true).bench
  backwardsLed = mustConnect(backwardsLed, 'a8', 't-8', 'black').bench
  const rBackLed = m.powerOn(backwardsLed, 'eyes')
  assert.equal(rBackLed.passed, false)
  assert.deepEqual(rBackLed.died, [])
  assert.ok(hasSymptom(rBackLed, 'led-dark'))

  // 5. wheels: motor straight on a pin (D3 to GND -> 3.3 / (25 + 33) = 56.9 mA > 40 mA) kills D3.
  const motorOnPin = wireList(wirePower1(), [
    ['mcu.D3', 'motor.M1', 'blue'],
    ['motor.M2', 't-10', 'black'],
  ])
  const rMotorPin = m.powerOn(motorOnPin, 'wheels')
  assert.equal(rMotorPin.passed, false)
  assert.deepEqual(rMotorPin.died, [{ kind: 'pin', pin: 'mcu.D3', reason: 'overcurrent' }])
  assert.ok(hasSymptom(rMotorPin, 'pin-dead', { pin: 'mcu.D3', reason: 'overcurrent' }))

  // Motor across D3 and D4 (3.3 / (25 + 33 + 25) = 39.8 mA) trips the 12 mA pin spec and fails.
  const motorBetweenPins = wireList(wirePower1(), [
    ['mcu.D3', 'motor.M1', 'blue'],
    ['motor.M2', 'mcu.D4', 'green'],
  ])
  const rMotor2Pin = m.powerOn(motorBetweenPins, 'wheels')
  assert.equal(rMotor2Pin.passed, false)
  assert.ok(hasSymptom(rMotor2Pin, 'pin-overload', { pin: 'mcu.D3' }))

  // 6. wheels: motor driver without a common ground does nothing.
  let noDriverGnd = mustPlace(wirePower1(), 'driver', 'e12').bench
  noDriverGnd = wireList(noDriverGnd, [
    ['mcu.D3', 'a12', 'blue'],
    ['mcu.D4', 'a13', 'green'],
    ['j12', 'motor.M1', 'orange'],
    ['j13', 'motor.M2', 'white'],
    ['j14', 'b+14', 'red'],
  ])
  const rNoGnd = m.powerOn(noDriverGnd, 'wheels')
  assert.equal(rNoGnd.passed, false)
  assert.deepEqual(rNoGnd.died, [])
  assert.ok(Math.abs(rNoGnd.steps[0].solution.motor.amps) < 1e-4)
  assert.ok(hasSymptom(rNoGnd, 'driver-unpowered'))
  assert.ok(hasSymptom(rNoGnd, 'motor-stalled'))

  // 7. arms: without the bulk capacitor, the 0.65 A servo surge sags the rail to 4.27 V -> brownout.
  const noCap = addArms1(wirePower1(), false)
  const rNoCap = m.powerOn(noCap, 'arms')
  assert.equal(rNoCap.passed, false)
  assert.deepEqual(rNoCap.died, [])
  assert.ok(rNoCap.steps[1].surge, 'surge step should have run')
  assert.equal(rNoCap.steps[1].surge.mcu.brownout, true)
  assert.equal(rNoCap.steps[1].surge.mcu.running, false)
  withinPct(rNoCap.steps[1].surge.mcu.volts, 4.27, 0.5)
  assert.ok(hasSymptom(rNoCap, 'mcu-brownout'))

  // 8. arms: capacitor backwards vents (> 1 V reverse) and shorts the rail into CC.
  const backCapPlace = mustPlace(noCap, 'cap470', 't+20', true)
  const rBackCap = m.powerOn(backCapPlace.bench, 'arms')
  assert.equal(rBackCap.passed, false)
  assert.deepEqual(rBackCap.died, [{ kind: 'part', id: backCapPlace.id, reason: 'vented' }])
  assert.ok(hasSymptom(rBackCap, 'cap-vented', { partId: backCapPlace.id }))
  assert.ok(hasSymptom(rBackCap, 'supply-cc'))
  assert.equal(rBackCap.steps[0].solution.supply.mode, 'cc')
  assert.equal(m.continuity(m.markDead(backCapPlace.bench, rBackCap.died), 't+1', 't-1'), true)

  // 9. sense: 5 V echo straight into 3.3 V input D7 kills D7 (overvoltage > 3.6 V).
  const directEcho = wireList(wirePower1(), [
    ['sensor.VCC', 'b+22', 'red'],
    ['sensor.GND', 'b-22', 'black'],
    ['sensor.TRIG', 'mcu.D6', 'blue'],
    ['sensor.ECHO', 'mcu.D7', 'green'],
  ])
  const rDirectEcho = m.powerOn(directEcho, 'sense')
  assert.equal(rDirectEcho.passed, false)
  assert.deepEqual(rDirectEcho.died, [{ kind: 'pin', pin: 'mcu.D7', reason: 'overvoltage' }])
  assert.ok(hasSymptom(rDirectEcho, 'pin-dead', { pin: 'mcu.D7', reason: 'overvoltage' }))

  // 5 V on a pin the program does not use kills it all the same.
  const strayRail = mustConnect(wirePower1(), 'mcu.D9', 't+12', 'red').bench
  assert.deepEqual(m.powerOn(strayRail, 'power').died, [{ kind: 'pin', pin: 'mcu.D9', reason: 'overvoltage' }])

  // Upside-down divider (2k top over 1k bottom) protects D7 but reads ~1.41 V < 2.0 V.
  let flippedDiv = wireList(wirePower1(), [
    ['sensor.VCC', 'b+22', 'red'],
    ['sensor.GND', 'b-22', 'black'],
    ['sensor.TRIG', 'mcu.D6', 'blue'],
    ['sensor.ECHO', 'a24', 'green'],
  ])
  flippedDiv = mustPlace(flippedDiv, 'r2k', ['b24', 'b26']).bench
  flippedDiv = mustPlace(flippedDiv, 'r1k', ['c26', 't-26']).bench
  flippedDiv = mustConnect(flippedDiv, 'a26', 'mcu.D7', 'white').bench
  const rFlippedDiv = m.powerOn(flippedDiv, 'sense')
  assert.equal(rFlippedDiv.passed, false)
  assert.deepEqual(rFlippedDiv.died, [])
  assert.ok(hasSymptom(rFlippedDiv, 'echo-low'))
})

test('divider and LED-with-resistor match hand calculations within 1 %', () => {
  /*
   * Hand calculation 1 — 1 kohm over 2 kohm divider on the 5.0 V supply (1.0 ohm leads):
   *   R_total = 1 + 1000 + 2000 = 3001 ohm
   *   I       = 5.0 / 3001      = 1.66611 mA
   *   V_mid   = 5.0 * 2000 / 3001 = 3.33222 V
   */
  let divBench = wireList(m.emptyBench(), [['psu.+', 't+1', 'red'], ['psu.-', 't-1', 'black']])
  divBench = mustPlace(divBench, 'r1k', ['t+5', 'a5']).bench
  divBench = mustPlace(divBench, 'r2k', ['b5', 't-5']).bench
  const divSol = m.solve(divBench)
  withinPct(m.probeVolts(divSol, 'a5', 't-1'), 3.33222, 1)
  withinPct(divSol.supply.amps, 5.0 / 3001, 1)

  /*
   * Hand calculation 2 — Sensor ECHO (VCC behind 470 ohm) through 1 kohm / 2 kohm divider into D7 (10 Mohm):
   *   R_bot_eff = 2000 || 10e6 = 1999.6 ohm
   *   R_div     = 470 + 1000 + 1999.6 = 3469.6 ohm
   *   MCU (80 mA) + sensor (15 mA) + divider current through 1.0 ohm supply lead:
   *   V_rail * (1 + 1/3469.6) = 5.0 - 0.095 = 4.905  =>  V_rail = 4.90359 V
   *   V_D7   = 4.90359 * 1999.6 / 3469.6 = 2.8260 V
   */
  const senseBench = addSense1(wirePower1())
  const senseRun = m.powerOn(senseBench, 'sense')
  assert.equal(senseRun.passed, true)
  withinPct(senseRun.steps[1].solution.mcu.pinVolts['mcu.D7'], 2.826, 1)

  /*
   * Hand calculation 3 — Red LED (Vf = 2.0 V, R_on = 10 ohm) + 220 ohm on the 5.0 V supply (1.0 ohm leads):
   *   I     = (5.0 - 2.0) / (1 + 220 + 10) = 3.0 / 231 = 12.9870 mA
   *   V_led = 2.0 + 10 * 0.0129870 = 2.12987 V
   */
  let led5v = wireList(m.emptyBench(), [['psu.+', 't+1', 'red'], ['psu.-', 't-1', 'black']])
  led5v = mustPlace(led5v, 'r220', ['t+5', 'a5']).bench
  const led5vPart = mustPlace(led5v, 'led', 'b5')
  led5v = mustConnect(led5vPart.bench, 'a6', 't-6', 'black').bench
  const led5vSol = m.solve(led5v)
  withinPct(led5vSol.parts[led5vPart.id].amps, 3.0 / 231, 1)
  withinPct(m.probeVolts(led5vSol, 'b5', 'b6'), 2.12987, 1)

  /*
   * Hand calculation 4 — Red LED + 220 ohm driven by mcu.D2 (3.3 V behind 25 ohm):
   *   I     = (3.3 - 2.0) / (25 + 220 + 10) = 1.3 / 255 = 5.09804 mA
   *   V_led = 2.0 + 10 * 0.00509804 = 2.05098 V
   *   V_D2  = 3.3 - 25 * 0.00509804 = 3.17255 V
   */
  const eyesBench = addEyes1(wirePower1())
  const eyesRun = m.powerOn(eyesBench, 'eyes')
  assert.equal(eyesRun.passed, true)
  const eyeLed = eyesBench.parts.find(p => p.kind === 'led')
  withinPct(eyesRun.steps[0].solution.parts[eyeLed.id].amps, 1.3 / 255, 1)
  withinPct(eyesRun.steps[0].solution.parts[eyeLed.id].volts, 2.05098, 1)
  withinPct(eyesRun.steps[0].solution.mcu.pinVolts['mcu.D2'], 3.17255, 1)
})

test('continuity and probeVolts behave like a bench multimeter', () => {
  const b = wirePower1()
  assert.equal(m.continuity(b, 'a10', 'e10'), true)
  assert.equal(m.continuity(b, 'e10', 'f10'), false)
  assert.equal(m.continuity(b, 't+1', 'b+15'), true)
  assert.equal(m.continuity(b, 't-1', 'mcu.GND2'), true)
  assert.equal(m.continuity(b, 'psu.+', 'psu.-'), false)

  // A resistor does not trigger a continuity beep.
  const withRes = mustPlace(b, 'r220', ['t+10', 't-10']).bench
  assert.equal(m.continuity(withRes, 't+1', 't-1'), false)

  const sol = m.solve(b)
  withinPct(m.probeVolts(sol, 't+1', 't-1'), 4.92, 0.5)
  withinPct(m.probeVolts(sol, 't-1', 't+1'), -4.92, 0.5)
  assert.equal(m.probeVolts(sol, 't+1', 'j29'), 0, 'floating probe reads 0 V')
})

test('a hundred seeded random benches never throw, never produce NaN, and solve in under 20 ms', () => {
  // Deterministic Mulberry32 PRNG.
  let seed = 0x50f71ab
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const pick = arr => arr[Math.floor(rand() * arr.length)]
  const modes = ['off', 'low', 'high', 'in']

  // Warm up JIT once before measuring per-bench solve times.
  m.solve(addSense1(addArms1(addWheels1(addEyes1(wirePower1())))))

  const hotPoints = [
    ...m.TERMINALS,
    't+1', 't+2', 't+3', 't+4', 't-1', 't-2', 't-3', 't-4',
    'b+1', 'b+2', 'b-1', 'b-2',
    'a1', 'a2', 'a3', 'a4', 'a5', 'b1', 'b2', 'b3', 'b4', 'b5',
    'c1', 'c2', 'c3', 'c4', 'c5', 'e1', 'e2', 'e3', 'f1', 'f2', 'f3',
    'g1', 'g2', 'g3', 'j1', 'j2', 'j3',
  ]

  const times = []
  for (let i = 0; i < 100; i += 1) {
    let b = m.emptyBench()
    const numParts = Math.floor(rand() * 9)
    for (let p = 0; p < numParts; p += 1) {
      const kind = pick(m.PART_KINDS)
      const turned = rand() < 0.5
      let at
      if (kind === 'driver') {
        at = `e${1 + Math.floor(rand() * 28)}`
      } else if (m.isResistorKind(kind) && rand() < 0.5) {
        const h1 = pick(m.ALL_HOLES)
        const h2 = pick(m.ALL_HOLES)
        at = [h1, h2]
      } else {
        at = pick(m.ALL_HOLES)
      }
      const res = m.place(b, kind, at, turned)
      if (res.ok) b = res.bench
    }

    const numWires = Math.floor(rand() * 22)
    for (let w = 0; w < numWires; w += 1) {
      const from = rand() < 0.7 ? pick(hotPoints) : pick(m.ALL_POINTS)
      const to = rand() < 0.7 ? pick(hotPoints) : pick(m.ALL_POINTS)
      const res = m.connect(b, from, to, pick(m.WIRE_COLOURS))
      if (res.ok) b = res.bench
    }

    const pins = {}
    for (const pin of m.GPIO_PINS) pins[pin] = pick(modes)

    const start = performance.now()
    const sol = m.solve(b, { pins, surge: i % 5 === 0, mcuWasOn: i % 3 === 0 })
    const elapsed = performance.now() - start

    times.push(elapsed)
    assert.ok(Number.isFinite(sol.supply.volts) && Number.isFinite(sol.supply.amps), `bench #${i} supply NaN`)
    assert.ok(Number.isFinite(sol.mcu.volts) && Number.isFinite(sol.mcu.amps), `bench #${i} mcu NaN`)
    assert.ok(Number.isFinite(sol.motor.amps) && Number.isFinite(sol.servo.amps) && Number.isFinite(sol.sensor.amps), `bench #${i} peripheral NaN`)
    for (const point of m.ALL_POINTS) {
      assert.ok(Number.isFinite(sol.volts[point]), `bench #${i} non-finite voltage at ${point}`)
    }
    for (const pin of m.GPIO_PINS) {
      assert.ok(Number.isFinite(sol.mcu.pinVolts[pin]) && Number.isFinite(sol.mcu.pinAmps[pin]), `bench #${i} pin ${pin} NaN`)
    }
    for (const reading of Object.values(sol.parts)) {
      assert.ok(Number.isFinite(reading.volts) && Number.isFinite(reading.amps), `bench #${i} part ${reading.id} NaN`)
    }

    // Running powerOn on a random bench must never throw either.
    const run = m.powerOn(b, m.CIRCUIT_IDS[i % m.CIRCUIT_IDS.length])
    assert.equal(typeof run.passed, 'boolean')
  }
  // Ninety of a hundred: a busy machine may hold up any single one.
  times.sort((x, y) => x - y)
  assert.ok(times[90] < 20, `a bench took ${times[90].toFixed(2)} ms`)
})

test('a broken saved bench is read for what it is and never throws', () => {
  for (const bad of [null, undefined, 0, 'x', [], {}, { parts: 'bad', wires: 1, dead: true }]) {
    assert.deepEqual(m.readBench(bad), m.emptyBench())
  }

  const mixed = m.readBench({
    parts: [
      null,
      { id: '', kind: 'led', at: 'a1' },
      { id: 'p1', kind: 'led', at: 'c5', turned: false },
      { id: 'p1', kind: 'r220', at: ['a1', 'a5'] }, // duplicate id
      { id: 'p2', kind: 'unknown', at: 'a1' },
      { id: 'p3', kind: 'driver', at: 'a10' }, // driver off row e
      { id: 'p4', kind: 'r1k', at: ['a1', 'a15'] }, // span > 10
      { id: 'p5', kind: 'r220', at: ['c5', 'c8'] }, // collides with p1 on c5
      { id: 'p6', kind: 'cap470', at: 't+10', turned: true },
      { id: 'p7', kind: 'r220', at: ['b1', 'b4'] },
    ],
    wires: [
      123,
      { id: 'p1', from: 'psu.+', to: 't+1', colour: 'red' }, // id collides with part p1
      { id: 'w1', from: 'psu.+', to: 't+1', colour: 'red' },
      { id: 'w2', from: 'a1', to: 'a1', colour: 'blue' }, // same point
      { id: 'w3', from: 't+1', to: 't+2', colour: 'green' }, // t+1 already taken
      { id: 'w4', from: 'psu.-', to: 't-1', colour: 'ultraviolet' }, // unknown colour falls back to yellow
      { id: 'w5', from: 'z99', to: 'a2', colour: 'black' }, // invalid hole
    ],
    dead: [
      { kind: 'part', id: 'p1', reason: 'burnt' },
      { kind: 'part', id: 'p1', reason: 'burnt' }, // duplicate
      { kind: 'part', id: 'p6', reason: 'vented' },
      { kind: 'part', id: 'p7', reason: 'burnt' }, // resistor cannot be burnt
      { kind: 'part', id: 'ghost', reason: 'burnt' }, // missing part
      { kind: 'pin', pin: 'mcu.D3', reason: 'overcurrent' },
      { kind: 'pin', pin: 'mcu.5V', reason: 'overvoltage' }, // not a GPIO pin
    ],
  })

  assert.deepEqual(mixed.parts.map(p => p.id), ['p1', 'p6', 'p7'])
  assert.deepEqual(mixed.wires.map(w => [w.id, w.colour]), [['w1', 'red'], ['w4', 'yellow']])
  assert.deepEqual(mixed.dead, [
    { kind: 'part', id: 'p1', reason: 'burnt' },
    { kind: 'part', id: 'p6', reason: 'vented' },
    { kind: 'pin', pin: 'mcu.D3', reason: 'overcurrent' },
  ])
})

test('all five circuits and symptoms have complete English and Vietnamese text, and the folder stays pure TypeScript', () => {
  assert.equal(m.CIRCUITS.length, 5)
  for (const circuit of m.CIRCUITS) {
    for (const words of [circuit.name, circuit.goal, circuit.lesson, ...circuit.hints]) {
      assert.ok(words.en && words.vi && words.en !== words.vi, circuit.id)
    }
    assert.equal(circuit.hints.length, 3, circuit.id)
    assert.ok(circuit.pinMap.length > 0 && circuit.program.length > 0, circuit.id)
  }

  const samples = [
    { id: 'supply-cc', volts: 0.8, amps: 0.8 },
    { id: 'mcu-unpowered', volts: 0 },
    { id: 'mcu-brownout', volts: 4.27 },
    { id: 'rail-unpowered', rail: 'bottom', volts: 0 },
    { id: 'rail-reversed', rail: 'top', volts: -4.9 },
    { id: 'pin-overload', pin: 'mcu.D3', milliamps: 39.8 },
    { id: 'pin-dead', pin: 'mcu.D3', reason: 'overcurrent', value: 56.9 },
    { id: 'pin-dead', pin: 'mcu.D7', reason: 'overvoltage', value: 4.9 },
    { id: 'pin-already-dead', pin: 'mcu.D7' },
    { id: 'led-missing' },
    { id: 'led-dark', partId: 'p1', milliamps: 0 },
    { id: 'led-dim', partId: 'p1', milliamps: 1.3 },
    { id: 'led-too-bright', partId: 'p1', milliamps: 25 },
    { id: 'led-stays-on', partId: 'p1', milliamps: 5.1 },
    { id: 'led-burnt', partId: 'p1', milliamps: 37.1 },
    { id: 'part-already-dead', partId: 'p1', kind: 'led' },
    { id: 'part-already-dead', partId: 'p2', kind: 'cap470' },
    { id: 'cap-vented', partId: 'p2', volts: 4.9 },
    { id: 'driver-unpowered', partId: 'p3', volts: 0, gndVolts: 4.9 },
    { id: 'motor-stalled', milliamps: 0 },
    { id: 'motor-reversed', milliamps: -141.4 },
    { id: 'motor-one-way', direction: 'reverse', milliamps: 0 },
    { id: 'servo-unpowered', volts: 3.3 },
    { id: 'servo-no-signal', sigVolts: 0 },
    { id: 'servo-stays-on', sigVolts: 3.3 },
    { id: 'sensor-unpowered', volts: 0 },
    { id: 'sensor-no-trigger', trigVolts: 0 },
    { id: 'echo-low', volts: 1.41 },
    { id: 'echo-high', volts: 4.9 },
    { id: 'echo-stays-high', volts: 3.3 },
  ]
  for (const sample of samples) {
    const en = m.describeSymptom(sample, 'en')
    const vi = m.describeSymptom(sample, 'vi')
    assert.ok(en.length > 0 && vi.length > 0 && en !== vi, sample.id)
    assert.doesNotMatch(en.toLowerCase(), /wrong hole/)
  }

  for (const file of ['board', 'bench', 'solve', 'circuits', 'run']) {
    const src = readFileSync(`src/shared/circuit/${file}.ts`, 'utf8')
    const imports = [...src.matchAll(/from\s+'([^']+)'/g)].map(match => match[1])
    for (const target of imports) {
      assert.ok(
        target.startsWith('./') || target === '../i18n',
        `${file}.ts has disallowed import '${target}'`,
      )
    }
    assert.doesNotMatch(src, /\b(window|document|HTMLElement)\b/, `${file}.ts touches DOM`)
  }
})
