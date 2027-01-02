import {
  ALL_POINTS,
  bareNode,
  CAPACITOR_UF,
  GPIO_PINS,
  isResistorKind,
  RESISTOR_OHMS,
  TERMINALS,
  type GpioPin,
  type PartKind,
  type Point,
} from './board'
import type { Bench, DeadThing, Placed } from './bench'

/*
 * DC modified nodal analysis over the breadboard.
 * Union-find collapses bare-board strips, rails and wires into single nodes; piecewise-linear parts
 * (supply CV/CC, controller, LEDs, polarised capacitors, driver, servo, sensor) iterate until their
 * states settle or 60 rounds pass. Every active node gets 1 Gohm to psu.- so the matrix is strictly
 * diagonally dominant and never singular.
 */

export const PSU_VOLTS = 5.0
export const PSU_LIMIT_AMPS = 0.8
export const PSU_LEAD_OHMS = 1.0

export const MCU_AMPS = 0.08
export const MCU_START_VOLTS = 4.5
export const MCU_BROWNOUT_VOLTS = 4.35
export const MCU_LOGIC_VOLTS = 3.3
export const MCU_PIN_OUT_OHMS = 25
export const MCU_PIN_IN_OHMS = 1e7
export const MCU_3V3_OHMS = 0.5
export const MCU_3V3_LIMIT_AMPS = 0.3

export const LED_VF = 2.0
export const LED_ON_OHMS = 10
export const LED_LIT_AMPS = 0.001
export const LED_BURN_AMPS = 0.03

export const CAP_VENT_VOLTS = 1.0
export const CAP_SHORT_OHMS = 0.5
export const CAP_SURGE_MIN_UF = 100

export const DRIVER_MIN_VM = 4.0
export const DRIVER_HIGH_VOLTS = 2.0
export const DRIVER_OUT_OHMS = 0.4
export const DRIVER_BIAS_OHMS = 1e4

export const MOTOR_OHMS = 33

export const SERVO_MIN_VOLTS = 4.5
export const SERVO_HOLD_VOLTS = 4.35
export const SERVO_HIGH_VOLTS = 2.0
export const SERVO_WORK_AMPS = 0.2
export const SERVO_SURGE_AMPS = 0.65
export const SERVO_BIAS_OHMS = 1e4

export const SENSOR_MIN_VOLTS = 4.5
export const SENSOR_HIGH_VOLTS = 2.0
export const SENSOR_AMPS = 0.015
export const SENSOR_ECHO_OHMS = 470

const SINK_SAT_VOLTS = 3.0
const LOGIC_IN_OHMS = 1e7
const BLEED_CONDUCTANCE = 1e-9
const MAX_ROUNDS = 60
const EPS = 1e-6
const SINK_EPS = 1e-7

export type PinMode = 'off' | 'low' | 'high' | 'in'
export type PinLevels = Partial<Readonly<Record<GpioPin, PinMode>>>
export type SupplyMode = 'cv' | 'cc'

export interface SolveOptions {
  pins?: PinLevels
  /** True when the controller was already running before this step (4.35 V brownout threshold). */
  mcuWasOn?: boolean
  /** True during the servo's starting-surge snapshot (0.65 A unless buffered by >= 100 uF). */
  surge?: boolean
  /** Extra dead parts or pins accumulated earlier in the same power-on run. */
  dead?: readonly DeadThing[]
}

export interface SupplyReading {
  /** Voltage at the supply's output before the 1 ohm leads (5.0 V in CV; drops in CC). */
  volts: number
  amps: number
  mode: SupplyMode
}

export interface McuReading {
  volts: number
  amps: number
  running: boolean
  brownout: boolean
  v3v3: number
  i3v3: number
  v3v3Limited: boolean
  pinVolts: Readonly<Record<GpioPin, number>>
  /** Current leaving each GPIO pin (positive = sourcing, negative = sinking). */
  pinAmps: Readonly<Record<GpioPin, number>>
  pinModes: Readonly<Record<GpioPin, PinMode>>
}

export interface PartReading {
  id: string
  kind: PartKind
  volts: number
  amps: number
  lit?: boolean
  vented?: boolean
  /** Reverse voltage seen just before venting, for symptom reporting. */
  ventedVolts?: number
  powered?: boolean
  out1High?: boolean
  out2High?: boolean
}

export interface MotorReading {
  volts: number
  /** Positive = forwards (M1 -> M2), negative = backwards (M2 -> M1). */
  amps: number
}

export interface ServoReading {
  volts: number
  sigVolts: number
  amps: number
  active: boolean
  buffered: boolean
}

export interface SensorReading {
  volts: number
  trigVolts: number
  echoVolts: number
  amps: number
  powered: boolean
  triggered: boolean
}

export interface Solution {
  volts: Readonly<Record<Point, number>>
  /** Points with no real conductive path to psu.- (held to 0 V only by the 1 Gohm bleed). */
  floating: ReadonlySet<Point>
  supply: SupplyReading
  mcu: McuReading
  parts: Readonly<Record<string, PartReading>>
  motor: MotorReading
  servo: ServoReading
  sensor: SensorReading
  /** Capacitors that vented during this solve (not already dead before it). */
  newlyVented: readonly string[]
  rounds: number
  converged: boolean
}

type SinkRegion = 'off' | 'linear' | 'sat'
type RegMode = 'off' | 'cv' | 'cc' | 'reverse'

/** Disjoint-set over bare-board node names. */
export class UnionFind {
  private readonly parent = new Map<string, string>()

  find(key: string): string {
    let cur = key
    while (true) {
      const next = this.parent.get(cur)
      if (next === undefined || next === cur) break
      cur = next
    }
    let p = key
    while (p !== cur) {
      const next = this.parent.get(p)!
      this.parent.set(p, cur)
      p = next
    }
    return cur
  }

  union(a: string, b: string): void {
    const ra = this.find(a)
    const rb = this.find(b)
    if (ra !== rb) this.parent.set(ra, rb)
  }
}

/** Dense Gaussian elimination with partial pivoting for small conductance matrices. */
function solveLinear(A: Float64Array, b: Float64Array, n: number, out: Float64Array): void {
  for (let k = 0; k < n; k += 1) {
    let pivotRow = k
    let pivotAbs = Math.abs(A[k * n + k])
    for (let r = k + 1; r < n; r += 1) {
      const candidate = Math.abs(A[r * n + k])
      if (candidate > pivotAbs) {
        pivotAbs = candidate
        pivotRow = r
      }
    }

    if (pivotRow !== k) {
      const rowK = k * n
      const rowP = pivotRow * n
      for (let c = k; c < n; c += 1) {
        const tmp = A[rowK + c]
        A[rowK + c] = A[rowP + c]
        A[rowP + c] = tmp
      }
      const tmpB = b[k]
      b[k] = b[pivotRow]
      b[pivotRow] = tmpB
    }

    const pivot = A[k * n + k]
    if (Math.abs(pivot) < 1e-18) continue

    for (let r = k + 1; r < n; r += 1) {
      const factor = A[r * n + k] / pivot
      if (factor === 0) continue
      const rowR = r * n
      const rowK = k * n
      for (let c = k + 1; c < n; c += 1) {
        A[rowR + c] -= factor * A[rowK + c]
      }
      b[r] -= factor * b[k]
    }
  }

  for (let r = n - 1; r >= 0; r -= 1) {
    let sum = b[r]
    const rowR = r * n
    for (let c = r + 1; c < n; c += 1) {
      sum -= A[rowR + c] * out[c]
    }
    const diag = A[rowR + r]
    out[r] = Math.abs(diag) < 1e-18 ? 0 : sum / diag
  }
}

function nextSinkRegion(current: SinkRegion, volts: number): SinkRegion {
  if (current === 'off') {
    if (volts > SINK_SAT_VOLTS + SINK_EPS) return 'sat'
    return volts > SINK_EPS ? 'linear' : 'off'
  }
  if (current === 'linear') {
    if (volts < -SINK_EPS) return 'off'
    if (volts > SINK_SAT_VOLTS + SINK_EPS) return 'sat'
    return 'linear'
  }
  if (volts < -SINK_EPS) return 'off'
  if (volts < SINK_SAT_VOLTS - SINK_EPS) return 'linear'
  return 'sat'
}

function sinkCurrent(region: SinkRegion, volts: number, amps: number): number {
  if (region === 'off') return 0
  if (region === 'sat') return amps
  return (volts * amps) / SINK_SAT_VOLTS
}

interface DriverState {
  powered: boolean
  out1High: boolean
  out2High: boolean
}

export function solve(bench: Bench, options: SolveOptions = {}): Solution {
  const uf = new UnionFind()
  for (const wire of bench.wires) {
    uf.union(bareNode(wire.from), bareNode(wire.to))
  }

  const gndRoot = uf.find(bareNode('psu.-'))
  const nodeIndex = new Map<string, number>()

  // Only roots touched by a wire, terminal or part need rows; untouched strips sit at 0 V and float.
  const ensureNode = (point: Point): number => {
    const root = uf.find(bareNode(point))
    if (root === gndRoot) return -1
    let idx = nodeIndex.get(root)
    if (idx === undefined) {
      idx = nodeIndex.size
      nodeIndex.set(root, idx)
    }
    return idx
  }

  for (const terminal of TERMINALS) ensureNode(terminal)
  for (const wire of bench.wires) {
    ensureNode(wire.from)
    ensureNode(wire.to)
  }
  for (const part of bench.parts) {
    for (const hole of Object.values(part.legs)) ensureNode(hole)
  }

  const n = nodeIndex.size

  const deadParts = new Set<string>()
  const deadPins = new Set<GpioPin>()
  for (const item of bench.dead) {
    if (item.kind === 'part') deadParts.add(item.id)
    else deadPins.add(item.pin)
  }
  if (options.dead) {
    for (const item of options.dead) {
      if (item.kind === 'part') deadParts.add(item.id)
      else deadPins.add(item.pin)
    }
  }

  const nPsuPlus = ensureNode('psu.+')
  const nMcu5v = ensureNode('mcu.5V')
  const nMcu3v3 = ensureNode('mcu.3V3')
  const nMcuGnd = ensureNode('mcu.GND1')
  const nMotor1 = ensureNode('motor.M1')
  const nMotor2 = ensureNode('motor.M2')
  const nServoSig = ensureNode('servo.SIG')
  const nServo5v = ensureNode('servo.5V')
  const nServoGnd = ensureNode('servo.GND')
  const nSensorVcc = ensureNode('sensor.VCC')
  const nSensorTrig = ensureNode('sensor.TRIG')
  const nSensorEcho = ensureNode('sensor.ECHO')
  const nSensorGnd = ensureNode('sensor.GND')

  const nGpio = Object.fromEntries(GPIO_PINS.map(pin => [pin, ensureNode(pin)])) as Record<GpioPin, number>
  const pinModes = Object.fromEntries(
    GPIO_PINS.map(pin => [pin, options.pins?.[pin] ?? 'off']),
  ) as Record<GpioPin, PinMode>

  const partNodes = bench.parts.map((part: Placed) => {
    const map: Record<string, number> = {}
    for (const [leg, hole] of Object.entries(part.legs)) map[leg] = ensureNode(hole)
    return map
  })

  // Piecewise-linear states across iterations.
  let supplyMode: SupplyMode = 'cv'
  let mcuSink: SinkRegion = 'linear'
  let mcuRunning = Boolean(options.mcuWasOn)
  let mcuEverOn = mcuRunning
  let mcuBrownout = false
  let v3v3Mode: RegMode = mcuRunning ? 'cv' : 'off'
  let mcuExtraAmps = 0

  const ledOn = bench.parts.map(() => false)
  const capVented = bench.parts.map(part => part.kind === 'cap470' && deadParts.has(part.id))
  const capVentVolts = bench.parts.map(() => 0)
  const newlyVentedSet = new Set<string>()
  const driverStates: DriverState[] = bench.parts.map(() => ({
    powered: false,
    out1High: false,
    out2High: false,
  }))

  let servoWork = Boolean(options.surge)
  let servoSink: SinkRegion = 'linear'
  let sensorSink: SinkRegion = 'linear'
  let sensorPowered = false
  let sensorTriggered = false

  const A = new Float64Array(n * n)
  const b = new Float64Array(n)
  const x = new Float64Array(n)

  // Undirected adjacency over active nodes + ground (index n) for real-path reachability on the final round.
  const adj: number[][] = Array.from({ length: n + 1 }, () => [])
  let recordEdges = false

  const addEdge = (u: number, v: number) => {
    if (!recordEdges || u === v) return
    const iu = u < 0 ? n : u
    const iv = v < 0 ? n : v
    adj[iu].push(iv)
    adj[iv].push(iu)
  }

  const stampResistor = (u: number, v: number, ohms: number) => {
    if (u === v) return
    addEdge(u, v)
    const g = 1 / ohms
    if (u >= 0) A[u * n + u] += g
    if (v >= 0) A[v * n + v] += g
    if (u >= 0 && v >= 0) {
      A[u * n + v] -= g
      A[v * n + u] -= g
    }
  }

  const stampCurrent = (from: number, to: number, amps: number) => {
    if (from === to) return
    addEdge(from, to)
    if (from >= 0) b[from] -= amps
    if (to >= 0) b[to] += amps
  }

  const stampThevenin = (pos: number, neg: number, volts: number, ohms: number) => {
    stampResistor(pos, neg, ohms)
    stampCurrent(neg, pos, volts / ohms)
  }

  const stampSaturatedSink = (pos: number, neg: number, amps: number, region: SinkRegion) => {
    if (amps <= 0 || region === 'off') return
    if (region === 'linear') stampResistor(pos, neg, SINK_SAT_VOLTS / amps)
    else stampCurrent(pos, neg, amps)
  }

  const vAt = (idx: number): number => (idx < 0 ? 0 : x[idx])

  const isServoBuffered = (): boolean => {
    if (nServo5v === nServoGnd) return false
    let totalUf = 0
    for (let i = 0; i < bench.parts.length; i += 1) {
      const part = bench.parts[i]
      if (part.kind !== 'cap470' || capVented[i]) continue
      const nodes = partNodes[i]
      if (nodes['+'] === nServo5v && nodes['-'] === nServoGnd) totalUf += CAPACITOR_UF
    }
    return totalUf >= CAP_SURGE_MIN_UF
  }

  const stampCircuit = (buffered: boolean) => {
    A.fill(0)
    b.fill(0)
    for (let i = 0; i < n; i += 1) A[i * n + i] = BLEED_CONDUCTANCE

    // Supply: ideal CV/CC source before its 1 ohm leads.
    if (supplyMode === 'cv') {
      stampThevenin(nPsuPlus, -1, PSU_VOLTS, PSU_LEAD_OHMS)
    } else {
      addEdge(nPsuPlus, -1)
      stampCurrent(-1, nPsuPlus, PSU_LIMIT_AMPS)
    }

    // Controller 5 V draw (quiescent + sourced 3.3 V / GPIO load).
    stampSaturatedSink(nMcu5v, nMcuGnd, MCU_AMPS + mcuExtraAmps, mcuSink)

    // Controller 3.3 V LDO output.
    if (!mcuRunning || v3v3Mode === 'off' || v3v3Mode === 'reverse') {
      stampResistor(nMcu3v3, nMcuGnd, LOGIC_IN_OHMS)
    } else if (v3v3Mode === 'cv') {
      stampThevenin(nMcu3v3, nMcuGnd, MCU_LOGIC_VOLTS, MCU_3V3_OHMS)
    } else {
      stampCurrent(nMcuGnd, nMcu3v3, MCU_3V3_LIMIT_AMPS)
    }

    // Controller GPIO pins.
    for (const pin of GPIO_PINS) {
      const nPin = nGpio[pin]
      const mode = pinModes[pin]
      if (!mcuRunning || deadPins.has(pin) || mode === 'off' || mode === 'in') {
        stampResistor(nPin, nMcuGnd, MCU_PIN_IN_OHMS)
      } else if (mode === 'high') {
        stampThevenin(nPin, nMcuGnd, MCU_LOGIC_VOLTS, MCU_PIN_OUT_OHMS)
      } else {
        stampResistor(nPin, nMcuGnd, MCU_PIN_OUT_OHMS)
      }
    }

    // Board parts.
    for (let i = 0; i < bench.parts.length; i += 1) {
      const part = bench.parts[i]
      const nodes = partNodes[i]
      if (isResistorKind(part.kind)) {
        stampResistor(nodes.a, nodes.b, RESISTOR_OHMS[part.kind])
      } else if (part.kind === 'led') {
        if (!deadParts.has(part.id) && ledOn[i]) {
          stampThevenin(nodes.anode, nodes.cathode, LED_VF, LED_ON_OHMS)
        }
      } else if (part.kind === 'cap470') {
        if (capVented[i]) {
          stampResistor(nodes['+'], nodes['-'], CAP_SHORT_OHMS)
        }
      } else if (part.kind === 'driver') {
        stampResistor(nodes.VM, nodes.GND, DRIVER_BIAS_OHMS)
        stampResistor(nodes.IN1, nodes.GND, LOGIC_IN_OHMS)
        stampResistor(nodes.IN2, nodes.GND, LOGIC_IN_OHMS)
        const state = driverStates[i]
        if (state.powered) {
          stampResistor(nodes.OUT1, state.out1High ? nodes.VM : nodes.GND, DRIVER_OUT_OHMS)
          stampResistor(nodes.OUT2, state.out2High ? nodes.VM : nodes.GND, DRIVER_OUT_OHMS)
        }
      }
    }

    // Off-board motor.
    stampResistor(nMotor1, nMotor2, MOTOR_OHMS)

    // Off-board arm servo.
    stampResistor(nServoSig, nServoGnd, LOGIC_IN_OHMS)
    if (options.surge) {
      const target = buffered ? SERVO_WORK_AMPS : SERVO_SURGE_AMPS
      stampSaturatedSink(nServo5v, nServoGnd, target, servoSink)
    } else if (servoWork) {
      stampSaturatedSink(nServo5v, nServoGnd, SERVO_WORK_AMPS, servoSink)
    } else {
      stampResistor(nServo5v, nServoGnd, SERVO_BIAS_OHMS)
    }

    // Off-board distance sensor.
    stampResistor(nSensorTrig, nSensorGnd, LOGIC_IN_OHMS)
    stampSaturatedSink(nSensorVcc, nSensorGnd, SENSOR_AMPS, sensorSink)
    if (sensorTriggered) {
      stampResistor(nSensorEcho, nSensorVcc, SENSOR_ECHO_OHMS)
    } else if (sensorPowered) {
      stampResistor(nSensorEcho, nSensorGnd, SENSOR_ECHO_OHMS)
    } else {
      stampResistor(nSensorEcho, nSensorGnd, LOGIC_IN_OHMS)
    }
  }

  let rounds = 0
  let converged = false
  let buffered = isServoBuffered()

  for (let round = 1; round <= MAX_ROUNDS; round += 1) {
    rounds = round
    buffered = isServoBuffered()
    stampCircuit(buffered)
    solveLinear(A, b, n, x)

    let changed = false
    let powerChanged = false
    const wasMcuRunning = mcuRunning

    // Supply CV <-> CC.
    if (supplyMode === 'cv') {
      const iPsu = (PSU_VOLTS - vAt(nPsuPlus)) / PSU_LEAD_OHMS
      if (iPsu > PSU_LIMIT_AMPS + EPS) {
        supplyMode = 'cc'
        changed = true
        powerChanged = true
      }
    } else {
      const vSrc = vAt(nPsuPlus) + PSU_LIMIT_AMPS * PSU_LEAD_OHMS
      if (vSrc > PSU_VOLTS + EPS) {
        supplyMode = 'cv'
        changed = true
        powerChanged = true
      }
    }

    // Load sink regions settle before deciding controller brownout so Round 1's linear start cannot trip it.
    const vMcu = vAt(nMcu5v) - vAt(nMcuGnd)
    const nextMcuSink = nextSinkRegion(mcuSink, vMcu)
    if (nextMcuSink !== mcuSink) {
      mcuSink = nextMcuSink
      changed = true
      powerChanged = true
    }

    const vServo = vAt(nServo5v) - vAt(nServoGnd)
    const vServoSig = vAt(nServoSig) - vAt(nServoGnd)
    if (options.surge) {
      const nextServoSink = nextSinkRegion(servoSink, vServo)
      if (nextServoSink !== servoSink) {
        servoSink = nextServoSink
        changed = true
        powerChanged = true
      }
    } else {
      const minV = servoWork ? SERVO_HOLD_VOLTS : SERVO_MIN_VOLTS
      const nextWork = vServo >= minV - EPS && vServoSig > SERVO_HIGH_VOLTS + EPS
      if (nextWork !== servoWork) {
        servoWork = nextWork
        changed = true
        powerChanged = true
      }
      if (servoWork) {
        const nextServoSink = nextSinkRegion(servoSink, vServo)
        if (nextServoSink !== servoSink) {
          servoSink = nextServoSink
          changed = true
          powerChanged = true
        }
      }
    }

    const vSensor = vAt(nSensorVcc) - vAt(nSensorGnd)
    const vSensorTrig = vAt(nSensorTrig) - vAt(nSensorGnd)
    const nextSensorSink = nextSinkRegion(sensorSink, vSensor)
    if (nextSensorSink !== sensorSink) {
      sensorSink = nextSensorSink
      changed = true
      powerChanged = true
    }
    const nextSensorPowered = vSensor >= SENSOR_MIN_VOLTS - EPS
    const nextSensorTriggered = nextSensorPowered && vSensorTrig > SENSOR_HIGH_VOLTS + EPS
    if (nextSensorPowered !== sensorPowered || nextSensorTriggered !== sensorTriggered) {
      sensorPowered = nextSensorPowered
      sensorTriggered = nextSensorTriggered
      changed = true
    }

    // Controller running / brownout hysteresis.
    if (!powerChanged) {
      if (mcuRunning) {
        if (vMcu < MCU_BROWNOUT_VOLTS - EPS) {
          mcuRunning = false
          if (mcuEverOn) mcuBrownout = true
          changed = true
        }
      } else if (!mcuBrownout && vMcu >= MCU_START_VOLTS - EPS) {
        mcuRunning = true
        mcuEverOn = true
        changed = true
      }
    }

    // MCU 3.3 V regulator state and sourced current accounting (from the state actually stamped this round).
    const v3v3 = vAt(nMcu3v3) - vAt(nMcuGnd)
    let i3v3Now = 0
    if (!mcuRunning) {
      if (v3v3Mode !== 'off') {
        v3v3Mode = 'off'
        changed = true
      }
    } else if (!wasMcuRunning || v3v3Mode === 'off') {
      v3v3Mode = v3v3 > MCU_LOGIC_VOLTS + EPS ? 'reverse' : 'cv'
      changed = true
    } else if (v3v3Mode === 'cv') {
      const rawI3 = (MCU_LOGIC_VOLTS - v3v3) / MCU_3V3_OHMS
      i3v3Now = Math.min(rawI3, MCU_3V3_LIMIT_AMPS)
      if (rawI3 > MCU_3V3_LIMIT_AMPS + EPS) {
        v3v3Mode = 'cc'
        changed = true
      } else if (v3v3 > MCU_LOGIC_VOLTS + EPS) {
        v3v3Mode = 'reverse'
        changed = true
      }
    } else if (v3v3Mode === 'cc') {
      i3v3Now = MCU_3V3_LIMIT_AMPS
      if (v3v3 > MCU_LOGIC_VOLTS + EPS) {
        v3v3Mode = 'cv'
        changed = true
      }
    } else if (v3v3 < MCU_LOGIC_VOLTS - EPS) {
      v3v3Mode = 'cv'
      changed = true
    }

    let nextExtra = 0
    if (wasMcuRunning && mcuRunning) {
      if (i3v3Now > 0) nextExtra += i3v3Now
      for (const pin of GPIO_PINS) {
        if (deadPins.has(pin) || pinModes[pin] !== 'high') continue
        const iPin = (MCU_LOGIC_VOLTS - (vAt(nGpio[pin]) - vAt(nMcuGnd))) / MCU_PIN_OUT_OHMS
        if (iPin > 0) nextExtra += iPin
      }
    }
    if (Math.abs(nextExtra - mcuExtraAmps) > EPS) {
      mcuExtraAmps = nextExtra
      changed = true
    }

    // Board parts.
    for (let i = 0; i < bench.parts.length; i += 1) {
      const part = bench.parts[i]
      const nodes = partNodes[i]
      if (part.kind === 'led' && !deadParts.has(part.id)) {
        const vd = vAt(nodes.anode) - vAt(nodes.cathode)
        if (ledOn[i]) {
          if ((vd - LED_VF) / LED_ON_OHMS < -EPS) {
            ledOn[i] = false
            changed = true
          }
        } else if (vd > LED_VF + EPS) {
          ledOn[i] = true
          changed = true
        }
      } else if (part.kind === 'cap470' && !capVented[i]) {
        const vRev = vAt(nodes['-']) - vAt(nodes['+'])
        if (vRev > CAP_VENT_VOLTS + EPS) {
          capVented[i] = true
          capVentVolts[i] = vRev
          newlyVentedSet.add(part.id)
          changed = true
        }
      } else if (part.kind === 'driver') {
        const vVm = vAt(nodes.VM) - vAt(nodes.GND)
        const gndOk = Math.abs(vAt(nodes.GND)) <= 0.5
        const nextPowered = vVm >= DRIVER_MIN_VM - EPS && gndOk
        const nextOut1 = nextPowered && vAt(nodes.IN1) - vAt(nodes.GND) > DRIVER_HIGH_VOLTS + EPS
        const nextOut2 = nextPowered && vAt(nodes.IN2) - vAt(nodes.GND) > DRIVER_HIGH_VOLTS + EPS
        const cur = driverStates[i]
        if (cur.powered !== nextPowered || cur.out1High !== nextOut1 || cur.out2High !== nextOut2) {
          cur.powered = nextPowered
          cur.out1High = nextOut1
          cur.out2High = nextOut2
          changed = true
        }
      }
    }

    if (!changed) {
      converged = true
      break
    }
  }

  // Record the real conductive graph of the final state (and re-solve if round 60 mutated state).
  buffered = isServoBuffered()
  recordEdges = true
  stampCircuit(buffered)
  recordEdges = false
  if (!converged) solveLinear(A, b, n, x)

  const reachable = new Uint8Array(n + 1)
  const queue: number[] = [n]
  reachable[n] = 1
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head]
    for (const next of adj[cur]) {
      if (!reachable[next]) {
        reachable[next] = 1
        queue.push(next)
      }
    }
  }

  const volts = {} as Record<Point, number>
  const floating = new Set<Point>()
  for (const point of ALL_POINTS) {
    const root = uf.find(bareNode(point))
    if (root === gndRoot) {
      volts[point] = 0
      continue
    }
    const idx = nodeIndex.get(root)
    if (idx === undefined) {
      volts[point] = 0
      floating.add(point)
    } else {
      volts[point] = x[idx]
      if (!reachable[idx]) floating.add(point)
    }
  }

  const supplyAmps = supplyMode === 'cv'
    ? (PSU_VOLTS - vAt(nPsuPlus)) / PSU_LEAD_OHMS
    : PSU_LIMIT_AMPS
  const supplyVolts = supplyMode === 'cv'
    ? PSU_VOLTS
    : vAt(nPsuPlus) + PSU_LIMIT_AMPS * PSU_LEAD_OHMS

  const vMcu = vAt(nMcu5v) - vAt(nMcuGnd)
  const mcuAmps = sinkCurrent(mcuSink, vMcu, MCU_AMPS + mcuExtraAmps)
  const v3v3 = vAt(nMcu3v3) - vAt(nMcuGnd)
  let i3v3 = 0
  if (mcuRunning && v3v3Mode === 'cv') i3v3 = (MCU_LOGIC_VOLTS - v3v3) / MCU_3V3_OHMS
  else if (mcuRunning && v3v3Mode === 'cc') i3v3 = MCU_3V3_LIMIT_AMPS
  else i3v3 = -v3v3 / LOGIC_IN_OHMS

  const pinVolts = {} as Record<GpioPin, number>
  const pinAmps = {} as Record<GpioPin, number>
  for (const pin of GPIO_PINS) {
    const vp = vAt(nGpio[pin]) - vAt(nMcuGnd)
    pinVolts[pin] = vp
    const mode = pinModes[pin]
    if (!mcuRunning || deadPins.has(pin) || mode === 'off' || mode === 'in') {
      pinAmps[pin] = -vp / MCU_PIN_IN_OHMS
    } else if (mode === 'high') {
      pinAmps[pin] = (MCU_LOGIC_VOLTS - vp) / MCU_PIN_OUT_OHMS
    } else {
      pinAmps[pin] = -vp / MCU_PIN_OUT_OHMS
    }
  }

  const parts: Record<string, PartReading> = {}
  for (let i = 0; i < bench.parts.length; i += 1) {
    const part = bench.parts[i]
    const nodes = partNodes[i]
    if (isResistorKind(part.kind)) {
      const vp = vAt(nodes.a) - vAt(nodes.b)
      parts[part.id] = { id: part.id, kind: part.kind, volts: vp, amps: vp / RESISTOR_OHMS[part.kind] }
    } else if (part.kind === 'led') {
      const vp = vAt(nodes.anode) - vAt(nodes.cathode)
      const ip = !deadParts.has(part.id) && ledOn[i] ? (vp - LED_VF) / LED_ON_OHMS : 0
      parts[part.id] = {
        id: part.id,
        kind: part.kind,
        volts: vp,
        amps: ip,
        lit: ip >= LED_LIT_AMPS - EPS,
      }
    } else if (part.kind === 'cap470') {
      const vp = vAt(nodes['+']) - vAt(nodes['-'])
      const ip = capVented[i] ? vp / CAP_SHORT_OHMS : 0
      parts[part.id] = {
        id: part.id,
        kind: part.kind,
        volts: vp,
        amps: ip,
        vented: capVented[i],
        ...(capVentVolts[i] > 0 ? { ventedVolts: capVentVolts[i] } : {}),
      }
    } else {
      const vp = vAt(nodes.VM) - vAt(nodes.GND)
      const state = driverStates[i]
      let vmAmps = vp / DRIVER_BIAS_OHMS
      if (state.powered) {
        if (state.out1High) vmAmps += (vAt(nodes.VM) - vAt(nodes.OUT1)) / DRIVER_OUT_OHMS
        if (state.out2High) vmAmps += (vAt(nodes.VM) - vAt(nodes.OUT2)) / DRIVER_OUT_OHMS
      }
      parts[part.id] = {
        id: part.id,
        kind: part.kind,
        volts: vp,
        amps: vmAmps,
        powered: state.powered,
        out1High: state.out1High,
        out2High: state.out2High,
      }
    }
  }

  const motorVolts = vAt(nMotor1) - vAt(nMotor2)
  const motorAmps = motorVolts / MOTOR_OHMS

  const servoVolts = vAt(nServo5v) - vAt(nServoGnd)
  const servoSigVolts = vAt(nServoSig) - vAt(nServoGnd)
  const servoAmps = options.surge
    ? sinkCurrent(servoSink, servoVolts, buffered ? SERVO_WORK_AMPS : SERVO_SURGE_AMPS)
    : servoWork
      ? sinkCurrent(servoSink, servoVolts, SERVO_WORK_AMPS)
      : servoVolts / SERVO_BIAS_OHMS
  const servoActive = options.surge
    ? servoVolts >= SERVO_HOLD_VOLTS - EPS && servoSigVolts > SERVO_HIGH_VOLTS + EPS
    : servoWork && servoVolts >= SERVO_HOLD_VOLTS - EPS && servoSigVolts > SERVO_HIGH_VOLTS + EPS

  const sensorVolts = vAt(nSensorVcc) - vAt(nSensorGnd)
  const sensorTrigVolts = vAt(nSensorTrig) - vAt(nSensorGnd)
  const sensorEchoVolts = vAt(nSensorEcho) - vAt(nSensorGnd)
  const sensorAmps = sinkCurrent(sensorSink, sensorVolts, SENSOR_AMPS)
    + (sensorTriggered ? (vAt(nSensorVcc) - vAt(nSensorEcho)) / SENSOR_ECHO_OHMS : 0)

  return {
    volts,
    floating,
    supply: { volts: supplyVolts, amps: supplyAmps, mode: supplyMode },
    mcu: {
      volts: vMcu,
      amps: mcuAmps,
      running: mcuRunning,
      brownout: mcuBrownout,
      v3v3,
      i3v3,
      v3v3Limited: mcuRunning && v3v3Mode === 'cc',
      pinVolts,
      pinAmps,
      pinModes,
    },
    parts,
    motor: { volts: motorVolts, amps: motorAmps },
    servo: {
      volts: servoVolts,
      sigVolts: servoSigVolts,
      amps: servoAmps,
      active: servoActive,
      buffered,
    },
    sensor: {
      volts: sensorVolts,
      trigVolts: sensorTrigVolts,
      echoVolts: sensorEchoVolts,
      amps: sensorAmps,
      powered: sensorPowered,
      triggered: sensorTriggered,
    },
    newlyVented: [...newlyVentedSet],
    rounds,
    converged,
  }
}
