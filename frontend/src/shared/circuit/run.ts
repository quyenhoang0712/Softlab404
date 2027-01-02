import { bareNode, GPIO_PINS, isPoint, type GpioPin, type Point } from './board'
import type { Bench, DeadThing } from './bench'
import { getCircuit, type CircuitId, type StepResult, type Symptom } from './circuits'
import { LED_BURN_AMPS, solve, UnionFind, type Solution } from './solve'

/*
 * Power-on runner and multimeter probes.
 * `powerOn` steps through a circuit's test program without mutating the bench, triggers the servo's
 * starting surge whenever the servo transitions into motion, and gathers deaths and symptoms.
 */

export const PIN_WARN_AMPS = 0.012
export const PIN_KILL_AMPS = 0.04
export const PIN_KILL_VOLTS = 3.6

const EPS = 1e-6

export interface RunResult {
  circuitId: CircuitId
  steps: readonly StepResult[]
  died: readonly DeadThing[]
  symptoms: readonly Symptom[]
  passed: boolean
}

function deadKey(item: DeadThing): string {
  return item.kind === 'part' ? `part:${item.id}` : `pin:${item.pin}`
}

function symptomKey(symptom: Symptom): string {
  switch (symptom.id) {
    case 'supply-cc':
    case 'mcu-unpowered':
    case 'mcu-brownout':
    case 'led-missing':
    case 'motor-stalled':
    case 'motor-reversed':
    case 'servo-unpowered':
    case 'servo-no-signal':
    case 'servo-stays-on':
    case 'sensor-unpowered':
    case 'sensor-no-trigger':
    case 'echo-low':
    case 'echo-high':
    case 'echo-stays-high':
      return symptom.id
    case 'rail-unpowered':
    case 'rail-reversed':
      return `${symptom.id}:${symptom.rail}`
    case 'pin-overload':
    case 'pin-dead':
    case 'pin-already-dead':
      return `${symptom.id}:${symptom.pin}`
    case 'led-dark':
    case 'led-dim':
    case 'led-too-bright':
    case 'led-stays-on':
    case 'led-burnt':
    case 'part-already-dead':
    case 'cap-vented':
    case 'driver-unpowered':
      return `${symptom.id}:${symptom.partId}`
    case 'motor-one-way':
      return `${symptom.id}:${symptom.direction}`
  }
}

export function powerOn(bench: Bench, circuitId: CircuitId): RunResult {
  const circuit = getCircuit(circuitId)
  const allDead: DeadThing[] = [...bench.dead]
  const deadKeys = new Set(bench.dead.map(deadKey))
  const died: DeadThing[] = []
  const symptoms: Symptom[] = []
  const symptomKeys = new Set<string>()
  const steps: StepResult[] = []

  const addSymptom = (symptom: Symptom) => {
    const key = symptomKey(symptom)
    if (symptomKeys.has(key)) return
    symptomKeys.add(key)
    symptoms.push(symptom)
  }

  const recordDead = (item: DeadThing) => {
    const key = deadKey(item)
    if (deadKeys.has(key)) return
    deadKeys.add(key)
    allDead.push(item)
    died.push(item)
  }

  const inspectFaults = (sol: Solution) => {
    if (sol.supply.mode === 'cc') {
      addSymptom({ id: 'supply-cc', volts: sol.supply.volts, amps: sol.supply.amps })
    }

    for (const partId of sol.newlyVented) {
      recordDead({ kind: 'part', id: partId, reason: 'vented' })
      const reading = sol.parts[partId]
      const volts = reading?.ventedVolts ?? Math.abs(reading?.volts ?? 0)
      addSymptom({ id: 'cap-vented', partId, volts })
    }

    for (const part of bench.parts) {
      if (part.kind !== 'led') continue
      if (deadKeys.has(`part:${part.id}`)) continue
      const reading = sol.parts[part.id]
      if (reading && reading.amps > LED_BURN_AMPS + EPS) {
        recordDead({ kind: 'part', id: part.id, reason: 'burnt' })
        addSymptom({ id: 'led-burnt', partId: part.id, milliamps: reading.amps * 1000 })
      }
    }

    for (const pin of GPIO_PINS) {
      if (deadKeys.has(`pin:${pin}`)) continue
      const mode = sol.mcu.pinModes[pin]
      const amps = Math.abs(sol.mcu.pinAmps[pin])
      const volts = sol.mcu.pinVolts[pin]
      if ((mode === 'high' || mode === 'low') && sol.mcu.running) {
        if (amps > PIN_KILL_AMPS + EPS) {
          recordDead({ kind: 'pin', pin, reason: 'overcurrent' })
          addSymptom({ id: 'pin-dead', pin, reason: 'overcurrent', value: amps * 1000 })
        } else if (amps > PIN_WARN_AMPS + EPS) {
          addSymptom({ id: 'pin-overload', pin, milliamps: amps * 1000 })
        }
      } else if (volts > PIN_KILL_VOLTS + EPS) {
        // A pin that is not being driven is an input, whether the program uses it or not.
        recordDead({ kind: 'pin', pin, reason: 'overvoltage' })
        addSymptom({ id: 'pin-dead', pin, reason: 'overvoltage', value: volts })
      }
    }
  }

  let mcuWasOn = false
  let servoWasActive = false

  for (const step of circuit.program) {
    const solution = solve(bench, {
      pins: step.pins,
      mcuWasOn,
      surge: false,
      dead: allDead,
    })
    inspectFaults(solution)

    let surge: Solution | undefined
    if (!servoWasActive && solution.servo.active) {
      surge = solve(bench, {
        pins: step.pins,
        mcuWasOn: solution.mcu.running,
        surge: true,
        dead: allDead,
      })
      if (surge.mcu.brownout) {
        addSymptom({ id: 'mcu-brownout', volts: surge.mcu.volts })
      }
      inspectFaults(surge)
    }

    if (surge) {
      mcuWasOn = surge.mcu.running
      servoWasActive = surge.mcu.running && solution.servo.active
    } else {
      mcuWasOn = solution.mcu.running
      servoWasActive = solution.servo.active
    }

    steps.push({
      stepId: step.id,
      pins: step.pins,
      solution,
      ...(surge ? { surge } : {}),
    })
  }

  // Surface pre-existing dead pins used by this program, or dead parts that matter right now.
  const usedPins = new Set<GpioPin>()
  for (const step of circuit.program) {
    for (const pin of Object.keys(step.pins) as GpioPin[]) usedPins.add(pin)
  }

  const verdict = circuit.check(bench, steps, died)
  const passed = verdict.passed && died.length === 0

  for (const item of bench.dead) {
    if (item.kind === 'pin') {
      if (usedPins.has(item.pin)) addSymptom({ id: 'pin-already-dead', pin: item.pin })
    } else {
      const part = bench.parts.find(p => p.id === item.id)
      if (part?.kind === 'cap470') {
        addSymptom({ id: 'part-already-dead', partId: part.id, kind: 'cap470' })
      } else if (part?.kind === 'led' && (circuitId === 'eyes' || !passed)) {
        addSymptom({ id: 'part-already-dead', partId: part.id, kind: 'led' })
      }
    }
  }

  for (const symptom of verdict.symptoms) addSymptom(symptom)

  return { circuitId, steps, died, symptoms, passed }
}

/** Multimeter voltage reading (volts of a minus b) with power on; floating probes read 0 V. */
export function probeVolts(solution: Solution, a: Point, b: Point): number {
  if (!isPoint(a) || !isPoint(b)) return 0
  if (solution.floating.has(a) || solution.floating.has(b)) return 0
  return solution.volts[a] - solution.volts[b]
}

/** Multimeter continuity beep with power off: bare-board nodes, wires, and shorted (vented) capacitors. */
export function continuity(bench: Bench, a: Point, b: Point): boolean {
  if (!isPoint(a) || !isPoint(b)) return false
  if (a === b) return true

  const uf = new UnionFind()
  for (const wire of bench.wires) {
    uf.union(bareNode(wire.from), bareNode(wire.to))
  }
  const deadParts = new Set(bench.dead.filter(d => d.kind === 'part').map(d => d.id))
  for (const part of bench.parts) {
    if (part.kind === 'cap470' && deadParts.has(part.id)) {
      uf.union(bareNode(part.legs['+']), bareNode(part.legs['-']))
    }
  }

  return uf.find(bareNode(a)) === uf.find(bareNode(b))
}
