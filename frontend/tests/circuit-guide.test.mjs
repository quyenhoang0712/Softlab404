import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/shared/circuit/board';
      export * from './src/shared/circuit/bench';
      export * from './src/shared/circuit/circuits';
      export * from './src/shared/circuit/run';
      export * from './src/room3d/lab/circuit/benchGame';
      export * from './src/room3d/lab/circuit/guide';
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
  return res.bench
}

function mustConnect(bench, from, to, colour = 'yellow') {
  const res = m.connect(bench, from, to, colour)
  assert.equal(res.ok, true, `connect ${from} -> ${to} failed: ${res.ok ? '' : res.reason}`)
  return res.bench
}

function wireList(bench, wires) {
  let b = bench
  for (const [from, to, colour] of wires) b = mustConnect(b, from, to, colour)
  return b
}

/** Plays a single circuit purely by obeying `currentStep(bench, circuitId)` until it asks to switch power on. */
function followGuide(bench, circuitId) {
  let b = bench
  for (let guard = 0; guard < 30; guard += 1) {
    assert.equal(m.findWrongWire(b, circuitId), null, `${circuitId} flagged false wrong wire at step ${guard}`)
    assert.equal(m.findWrongPart(b, circuitId), null, `${circuitId} flagged false wrong part at step ${guard}`)
    const step = m.currentStep(b, circuitId)
    assert.ok(step, `missing step for ${circuitId}`)
    if (step.hand?.kind === 'power') return b

    const taken = m.occupiedPoints(b)
    assert.ok(step.from, `${circuitId}/${step.id} missing from point`)
    assert.equal(taken.has(step.from), false, `${circuitId}/${step.id} suggested taken from=${step.from}`)

    if (step.hand?.kind === 'wire') {
      assert.ok(step.to, `${circuitId}/${step.id} missing to point`)
      assert.equal(taken.has(step.to), false, `${circuitId}/${step.id} suggested taken to=${step.to}`)
      b = mustConnect(b, step.from, step.to, step.hand.colour)
    } else if (step.hand?.kind === 'part') {
      if (step.hand.part === 'driver') {
        const legs = m.legsOf('driver', step.from, Boolean(step.hand.turned))
        assert.ok(legs, `${circuitId}/${step.id} driver does not fit at ${step.from}`)
        for (const hole of Object.values(legs)) {
          assert.equal(taken.has(hole), false, `${circuitId}/${step.id} driver leg ${hole} is taken`)
        }
        b = mustPlace(b, 'driver', step.from, Boolean(step.hand.turned))
      } else {
        assert.ok(step.to, `${circuitId}/${step.id} missing second lead hole`)
        assert.equal(taken.has(step.to), false, `${circuitId}/${step.id} suggested taken to=${step.to}`)
        b = mustPlace(b, step.hand.part, [step.from, step.to], Boolean(step.hand.turned))
      }
    } else {
      assert.fail(`unexpected hand kind in ${circuitId}/${step.id}: ${JSON.stringify(step.hand)}`)
    }
  }
  assert.fail(`guide for ${circuitId} did not reach power-on within 30 steps`)
}

// Alternate ("Build 2") wirings from circuit.test.mjs to verify electrical recognition and point adaptation.
function wirePowerAlt(bench = m.emptyBench()) {
  return wireList(bench, [
    ['psu.+', 'b+5', 'red'],
    ['psu.-', 'b-5', 'black'],
    ['b+6', 't+6', 'red'],
    ['b-6', 'mcu.GND1', 'black'],
    ['mcu.GND2', 't-6', 'black'],
    ['t+5', 'mcu.5V', 'red'],
  ])
}

function addEyesAlt(bench) {
  let b = mustConnect(bench, 'mcu.D2', 'g10', 'yellow')
  b = mustPlace(b, 'led', 'h9', true)
  b = mustPlace(b, 'r220', ['i9', 'b-9'])
  return b
}

function addWheelsAlt(bench) {
  let b = mustPlace(bench, 'driver', 'e15', true)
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

function addArmsAlt(bench) {
  let b = wireList(bench, [
    ['servo.5V', 'b+20', 'red'],
    ['servo.GND', 'b-20', 'black'],
    ['servo.SIG', 'a22', 'yellow'],
    ['b22', 'mcu.D5', 'yellow'],
  ])
  b = mustPlace(b, 'cap470', 'c20')
  b = wireList(b, [
    ['a20', 't+20', 'red'],
    ['a21', 't-21', 'black'],
  ])
  return b
}

function addSenseAlt(bench) {
  let b = wireList(bench, [
    ['sensor.VCC', 't+25', 'red'],
    ['sensor.GND', 't-25', 'black'],
    ['sensor.TRIG', 'f25', 'blue'],
    ['g25', 'mcu.D6', 'blue'],
    ['sensor.ECHO', 'f27', 'green'],
  ])
  b = mustPlace(b, 'r220', ['g27', 'g29'])
  b = mustPlace(b, 'r1k', ['h29', 'b-29'])
  b = mustConnect(b, 'i29', 'mcu.D7', 'white')
  return b
}

test('following the guide passes all five circuits one after the other on the same board', () => {
  let bench = m.emptyBench()
  for (const id of m.CIRCUIT_IDS) {
    bench = followGuide(bench, id)
    const run = m.powerOn(bench, id)
    assert.equal(run.passed, true, `${id} failed after following guide: ${JSON.stringify(run.symptoms)}`)
    assert.deepEqual(run.died, [], `${id} killed something: ${JSON.stringify(run.died)}`)
    const watch = m.currentStep(bench, id, { power: true, passed: true })
    assert.equal(watch.hand?.kind, 'watch', `${id} missing watch step after pass`)
  }

  // Every earlier circuit still passes once all five have been built on the same board.
  for (const id of m.CIRCUIT_IDS) {
    const run = m.powerOn(bench, id)
    assert.equal(run.passed, true, `${id} broke after later guided circuits`)
  }
})

test('a player starting from a board wired another way also passes every circuit without ever suggesting a taken point', () => {
  // 1. Completely wired alternate board skips straight to power-on for every circuit.
  const fullAlt = addSenseAlt(addArmsAlt(addWheelsAlt(addEyesAlt(wirePowerAlt()))))
  for (const id of m.CIRCUIT_IDS) {
    const step = m.currentStep(fullAlt, id)
    assert.equal(step.hand?.kind, 'power', `alternate ${id} should already be done, got ${step.id}`)
    assert.equal(m.powerOn(fullAlt, id).passed, true, `alternate ${id} should pass`)
  }

  // 2. Starting each circuit from the alternate wiring of all earlier circuits passes via the guide.
  const prefixes = [
    ['eyes', wirePowerAlt()],
    ['wheels', addEyesAlt(wirePowerAlt())],
    ['arms', addWheelsAlt(addEyesAlt(wirePowerAlt()))],
    ['sense', addArmsAlt(addWheelsAlt(addEyesAlt(wirePowerAlt())))],
  ]
  for (const [id, startBench] of prefixes) {
    const done = followGuide(startBench, id)
    const run = m.powerOn(done, id)
    assert.equal(run.passed, true, `${id} failed from alternate prefix: ${JSON.stringify(run.symptoms)}`)
  }

  // 3. Partial alternate wirings mid-circuit (e.g. turned driver on e15, cathode-side LED on g10, 220 ohm top divider) finish cleanly.
  let partialEyes = wirePowerAlt()
  partialEyes = mustConnect(partialEyes, 'mcu.D2', 'g10', 'yellow')
  partialEyes = mustPlace(partialEyes, 'led', 'h9', true)
  const finishedEyes = followGuide(partialEyes, 'eyes')
  assert.equal(m.powerOn(finishedEyes, 'eyes').passed, true)

  let partialWheels = addEyesAlt(wirePowerAlt())
  partialWheels = mustPlace(partialWheels, 'driver', 'e15', true)
  partialWheels = mustConnect(partialWheels, 'mcu.D3', 'h16', 'blue')
  const finishedWheels = followGuide(partialWheels, 'wheels')
  assert.equal(m.powerOn(finishedWheels, 'wheels').passed, true)

  let partialSense = addArmsAlt(addWheelsAlt(addEyesAlt(wirePowerAlt())))
  partialSense = mustConnect(partialSense, 'sensor.ECHO', 'f27', 'green')
  partialSense = mustPlace(partialSense, 'r220', ['g27', 'g29'])
  const finishedSense = followGuide(partialSense, 'sense')
  assert.equal(m.powerOn(finishedSense, 'sense').passed, true)

  // 4. Crowding default preferred holes forces the guide to pick the next free hole on the same node.
  let crowded = m.emptyBench()
  crowded = mustConnect(crowded, 't+1', 't+2', 'red')
  crowded = mustConnect(crowded, 't-1', 't-2', 'black')
  crowded = mustConnect(crowded, 't+30', 'b+30', 'red')
  crowded = mustConnect(crowded, 't-30', 'b-30', 'black')
  const step1 = m.currentStep(crowded, 'power')
  assert.equal(step1.id, 'power-psu-plus')
  assert.equal(m.occupiedPoints(crowded).has(step1.from), false)
  assert.equal(m.occupiedPoints(crowded).has(step1.to), false)
  const finishedCrowded = followGuide(crowded, 'power')
  assert.equal(m.powerOn(finishedCrowded, 'power').passed, true)
})

test('the guide never says a step is done on an empty board', () => {
  const empty = m.emptyBench()
  for (const id of m.CIRCUIT_IDS) {
    const steps = m.guideSteps(empty, id)
    assert.ok(steps.length >= 2, `${id} should have build steps and power-on`)
    for (const step of steps) {
      assert.equal(step.done(empty), false, `${id}/${step.id} reported done on empty board`)
    }
    assert.equal(m.watchStep(id).done(empty), false, `${id} watch step reported done on empty board`)
  }
})

test('wrong wires, backwards parts, and dead parts are diagnosed cleanly', () => {
  const powered = followGuide(m.emptyBench(), 'power')

  // Short circuit (+ to -)
  const shorted = mustConnect(powered, 't+10', 't-10', 'yellow')
  const shortDiag = m.findWrongWire(shorted, 'power')
  assert.ok(shortDiag, 'should flag short wire')
  assert.equal(shortDiag.wire.from, 't+10')
  assert.equal(m.findWrongWire(m.remove(shorted, shortDiag.wire.id), 'power'), null)

  // Reversed rail (+ on -)
  const revRail = mustConnect(m.emptyBench(), 'psu.+', 't-1', 'red')
  assert.ok(m.findWrongWire(revRail, 'power'))

  // 5 V echo straight into 3.3 V D7
  const directEcho = mustConnect(powered, 'sensor.ECHO', 'mcu.D7', 'green')
  assert.ok(m.findWrongWire(directEcho, 'sense'))

  // Motor straight on D3
  const directMotor = mustConnect(powered, 'mcu.D3', 'motor.M1', 'blue')
  assert.ok(m.findWrongWire(directMotor, 'wheels'))

  // Backwards LED
  let backLed = mustConnect(powered, 'mcu.D2', 'a3', 'yellow')
  backLed = mustPlace(backLed, 'r220', ['b3', 'b7'])
  backLed = mustPlace(backLed, 'led', 'c7', true)
  const ledDiag = m.findWrongPart(backLed, 'eyes')
  assert.ok(ledDiag, 'should flag backwards LED')
  assert.equal(ledDiag.part.kind, 'led')

  // Backwards capacitor
  const backCap = mustPlace(powered, 'cap470', 't+20', true)
  const capDiag = m.findWrongPart(backCap, 'arms')
  assert.ok(capDiag, 'should flag backwards capacitor')
  assert.equal(capDiag.part.kind, 'cap470')

  // Dead things all have bilingual single-sentence explanations
  const rawIdPattern = /\b(?:psu|mcu|motor|servo|sensor)\.[A-Za-z0-9+-]+/
  for (const item of [
    { kind: 'part', id: 'p1', reason: 'burnt' },
    { kind: 'part', id: 'p2', reason: 'vented' },
    { kind: 'pin', pin: 'mcu.D3', reason: 'overcurrent' },
    { kind: 'pin', pin: 'mcu.D7', reason: 'overvoltage' },
  ]) {
    const info = m.describeDeadGuide(item)
    assert.ok(info.say.en && info.say.vi && info.say.en !== info.say.vi)
    assert.doesNotMatch(info.say.en, rawIdPattern)
    assert.doesNotMatch(info.say.vi, rawIdPattern)
    assert.doesNotMatch(info.say.en, /—/)
    assert.doesNotMatch(info.say.vi, /—/)
  }
})

test('every guide word exists in English and Vietnamese, holds no raw terminal ids or em dashes, and guide.ts stays pure', () => {
  const rawIdPattern = /\b(?:psu|mcu|motor|servo|sensor)\.[A-Za-z0-9+-]+/
  const empty = m.emptyBench()

  for (const id of m.CIRCUIT_IDS) {
    const all = [...m.guideSteps(empty, id), m.watchStep(id)]
    for (const step of all) {
      for (const pair of [step.say, step.why]) {
        assert.ok(pair.en && pair.vi && pair.en !== pair.vi, `${id}/${step.id} missing bilingual text`)
        assert.doesNotMatch(pair.en, rawIdPattern, `${id}/${step.id} en leaks raw terminal id`)
        assert.doesNotMatch(pair.vi, rawIdPattern, `${id}/${step.id} vi leaks raw terminal id`)
        assert.doesNotMatch(pair.en, /—/, `${id}/${step.id} en contains em dash`)
        assert.doesNotMatch(pair.vi, /—/, `${id}/${step.id} vi contains em dash`)
      }
    }
  }

  const src = readFileSync('src/room3d/lab/circuit/guide.ts', 'utf8')
  assert.doesNotMatch(src, /from '[^']*(?:react|three|\/web\/)/, 'guide.ts must stay pure')
  assert.doesNotMatch(src, /\b(window|document|HTMLElement)\b/, 'guide.ts must not touch DOM')
  assert.doesNotMatch(src, /(?::\s*any\b|\bas\s+any\b|<any>)/, 'guide.ts must not use any')
})
