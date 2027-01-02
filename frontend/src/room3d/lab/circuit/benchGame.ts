import {
  ALL_HOLES,
  isHole,
  legsOf,
  type Hole,
  type PartKind,
  type Point,
} from '../../../shared/circuit/board'
import {
  connect,
  markDead,
  occupiedPoints,
  place,
  remove,
  replaceDead,
  type Bench,
  type Placed,
  type Wire,
  type WireColour,
} from '../../../shared/circuit/bench'
import {
  CIRCUIT_IDS,
  type CircuitId,
  type StepResult,
  type Symptom,
} from '../../../shared/circuit/circuits'
import {
  continuity,
  powerOn,
  probeVolts,
  type RunResult,
} from '../../../shared/circuit/run'
import type { Solution } from '../../../shared/circuit/solve'
import {
  BENCH_DATA_VERSION,
  readBenchSave,
  type BenchMode,
  type BenchSave,
} from './benchStore'
import { stepFrom, type Direction } from './layout'

/*
 * Pure state machine for the interactive circuit bench.
 * Every rule (hands, power lock, undo/redo with persistent deaths, step playback, held-step
 * measurement after death, multimeter probes, circuit unlocking, hints) lives here so tests
 * can play full circuits through `start` and `play` without a DOM.
 */

export const MAX_UNDO = 100
export const STEP_MS = 800

export type Tool = 'hand' | PartKind | 'probe-red' | 'probe-black'

export type MessageId =
  | 'power-on-locked'
  | 'taken'
  | 'does-not-fit'
  | 'same-point'
  | 'hole-only'
  | 'driver-row-e'
  | 'second-lead-too-far'
  | 'circuit-locked'

export type PointOwner =
  | { kind: 'part'; part: Placed; leg: string }
  | { kind: 'wire'; wire: Wire }

export interface MeterReading {
  mode: 'volts' | 'continuity'
  /** Volts when power is on (floating or unplaced probes read 0.00 V); null when power is off. */
  volts: number | null
  /** True when continuity beeps with power off; null when power is on. */
  beeps: boolean | null
  /** True when both red and black probes sit on points. */
  connected: boolean
}

export interface BenchGameState {
  circuitId: CircuitId
  passed: readonly CircuitId[]
  mode: BenchMode
  introSeen: boolean
  bench: Bench
  past: readonly Bench[]
  future: readonly Bench[]
  tool: Tool
  wireColour: WireColour
  turned: boolean
  pendingFrom: Point | null
  selectedId: string | null
  cursor: Point
  power: boolean
  playing: boolean
  stepIndex: number
  run: RunResult | null
  /** Post-death steady-state steps so the meter never measures a part or pin that already died. */
  heldSteps: readonly StepResult[]
  probes: { red: Point | null; black: Point | null }
  hintsShown: Readonly<Record<CircuitId, number>>
  lastPassed: CircuitId | null
  brainReady: boolean
  message: MessageId | null
}

export type BenchAction =
  | { type: 'pick-tool'; tool: Tool }
  | { type: 'wire-colour'; colour: WireColour }
  | { type: 'turn' }
  | { type: 'press-point'; point: Point }
  | { type: 'select'; id: string | null }
  | { type: 'remove'; id?: string }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'escape' }
  | { type: 'power-on' }
  | { type: 'power-off' }
  | { type: 'toggle-power' }
  | { type: 'step-tick' }
  | { type: 'hold-step'; index: number }
  | { type: 'replace-dead'; target?: string }
  | { type: 'select-circuit'; circuitId: CircuitId }
  | { type: 'reveal-hint' }
  | { type: 'clear-probes' }
  | { type: 'move-cursor'; direction: Direction }
  | { type: 'set-cursor'; point: Point }
  | { type: 'set-mode'; mode: BenchMode }
  | { type: 'dismiss-intro' }
  | { type: 'dismiss-brain-ready' }
  | { type: 'apply-guide-hand'; tool: Tool; wireColour?: WireColour; turned?: boolean }
  | { type: 'guide-remove'; id: string }
  | { type: 'guide-swap'; target?: string }
  | { type: 'sync-saved'; saved: unknown }

const EMPTY_HINTS: Readonly<Record<CircuitId, number>> = {
  power: 0,
  eyes: 0,
  wheels: 0,
  arms: 0,
  sense: 0,
}

export function isProbeTool(tool: Tool): tool is 'probe-red' | 'probe-black' {
  return tool === 'probe-red' || tool === 'probe-black'
}

export function isTwoLeadTool(tool: Tool): tool is Exclude<PartKind, 'driver'> {
  return tool === 'r220' || tool === 'r1k' || tool === 'r2k' || tool === 'led' || tool === 'cap470'
}

export function isCircuitUnlocked(passed: readonly CircuitId[], id: CircuitId): boolean {
  const index = CIRCUIT_IDS.indexOf(id)
  if (index <= 0) return true
  return passed.includes(id) || passed.includes(CIRCUIT_IDS[index - 1])
}

export function nextCircuitId(id: CircuitId): CircuitId | null {
  const index = CIRCUIT_IDS.indexOf(id)
  if (index === -1 || index + 1 >= CIRCUIT_IDS.length) return null
  return CIRCUIT_IDS[index + 1]
}

function defaultCircuit(passed: readonly CircuitId[]): CircuitId {
  return CIRCUIT_IDS.find(id => !passed.includes(id)) ?? CIRCUIT_IDS[CIRCUIT_IDS.length - 1]
}

/** True when Esc should put down what is in hand (or clear selection) rather than closing the view. */
export function hasInHand(state: BenchGameState): boolean {
  return state.tool !== 'hand' || state.pendingFrom !== null || state.selectedId !== null
}

/** Finds which placed part or wire sits on `point`, if any. */
export function ownerAtPoint(bench: Bench, point: Point): PointOwner | null {
  for (const part of bench.parts) {
    for (const [leg, hole] of Object.entries(part.legs)) {
      if (hole === point) return { kind: 'part', part, leg }
    }
  }
  for (const wire of bench.wires) {
    if (wire.from === point || wire.to === point) return { kind: 'wire', wire }
  }
  return null
}

/** Free holes that can accept the second lead of the two-lead part currently anchored at `pendingFrom`. */
export function validSecondHoles(state: BenchGameState): ReadonlySet<Hole> | null {
  if (!isTwoLeadTool(state.tool) || !state.pendingFrom || !isHole(state.pendingFrom)) return null
  const taken = occupiedPoints(state.bench)
  const valid = new Set<Hole>()
  for (const hole of ALL_HOLES) {
    if (hole === state.pendingFrom || taken.has(hole)) continue
    if (legsOf(state.tool, [state.pendingFrom, hole], state.turned)) valid.add(hole)
  }
  return valid
}

/** Returns the surge snapshot when the servo inrush caused a brownout or CC trip, else the steady step solution. */
export function effectiveStepSolution(step: StepResult): Solution {
  if (step.surge && (step.surge.mcu.brownout || step.surge.supply.mode === 'cc')) {
    return step.surge
  }
  return step.solution
}

/** Held-step solution (post-death second run) used for multimeter voltage measurement. */
export function heldSolution(state: BenchGameState): Solution | null {
  if (!state.power || !state.heldSteps.length) return null
  const step = state.heldSteps[Math.min(state.stepIndex, state.heldSteps.length - 1)]
  return step ? effectiveStepSolution(step) : null
}

/** Solution shown visually on instruments and parts: plays the live run first, then holds the post-death state. */
export function displaySolution(state: BenchGameState): Solution | null {
  if (!state.power || !state.run) return null
  const list = state.playing ? state.run.steps : state.heldSteps
  const step = list[Math.min(state.stepIndex, list.length - 1)]
  return step ? effectiveStepSolution(step) : null
}

/** Current multimeter readout: DC volts of the held step when power is on, continuity when power is off. */
export function meterReading(state: BenchGameState): MeterReading {
  const { red, black } = state.probes
  const connected = red !== null && black !== null
  if (state.power) {
    const sol = heldSolution(state)
    const volts = red !== null && black !== null && sol !== null ? probeVolts(sol, red, black) : 0
    return { mode: 'volts', volts, beeps: null, connected }
  }
  const beeps = red !== null && black !== null ? continuity(state.bench, red, black) : false
  return { mode: 'continuity', volts: null, beeps, connected }
}

function symptomPriority(symptom: Symptom): number {
  switch (symptom.id) {
    case 'pin-dead':
    case 'led-burnt':
    case 'cap-vented':
    case 'pin-already-dead':
    case 'part-already-dead':
      return 0
    case 'pin-overload':
      return 1
    case 'supply-cc':
    case 'mcu-brownout':
    case 'mcu-unpowered':
      return 2
    default:
      return 3
  }
}

/** Orders symptoms for the bench log with deaths and pin trouble first while preserving relative order. */
export function orderedSymptoms(symptoms: readonly Symptom[]): readonly Symptom[] {
  return [...symptoms].sort((a, b) => symptomPriority(a) - symptomPriority(b))
}

export function start(saved?: unknown): BenchGameState {
  const data = readBenchSave(saved)
  return {
    circuitId: defaultCircuit(data.passed),
    passed: data.passed,
    mode: data.mode,
    introSeen: data.introSeen,
    bench: data.bench,
    past: [],
    future: [],
    tool: 'hand',
    wireColour: 'red',
    turned: false,
    pendingFrom: null,
    selectedId: null,
    cursor: 'a1',
    power: false,
    playing: false,
    stepIndex: 0,
    run: null,
    heldSteps: [],
    probes: { red: null, black: null },
    hintsShown: { ...EMPTY_HINTS },
    lastPassed: null,
    brainReady: false,
    message: null,
  }
}

export function toSave(state: BenchGameState, now = Date.now()): BenchSave {
  return {
    version: BENCH_DATA_VERSION,
    bench: state.bench,
    passed: state.passed,
    at: now,
    mode: state.mode,
    introSeen: state.introSeen,
  }
}

function pushBench(state: BenchGameState, nextBench: Bench): BenchGameState {
  const past = [...state.past, state.bench]
  if (past.length > MAX_UNDO) past.shift()
  return {
    ...state,
    bench: nextBench,
    past,
    future: [],
    pendingFrom: null,
    selectedId: null,
    message: null,
  }
}

function runPowerOn(state: BenchGameState): BenchGameState {
  const run = powerOn(state.bench, state.circuitId)
  const nextBench = markDead(state.bench, run.died)
  // Persist deaths into undo/redo snapshots so undoing a wire never resurrects a burnt part or dead pin.
  const past = run.died.length ? state.past.map(b => markDead(b, run.died)) : state.past
  const future = run.died.length ? state.future.map(b => markDead(b, run.died)) : state.future
  const heldSteps = run.died.length ? powerOn(nextBench, state.circuitId).steps : run.steps
  const newlyPassed = run.passed && !state.passed.includes(state.circuitId) ? state.circuitId : null
  const passed = newlyPassed
    ? CIRCUIT_IDS.filter(id => id === state.circuitId || state.passed.includes(id))
    : state.passed
  const brainReady = newlyPassed !== null && passed.length === CIRCUIT_IDS.length
  const keepProbe = isProbeTool(state.tool)

  return {
    ...state,
    bench: nextBench,
    past,
    future,
    passed,
    lastPassed: newlyPassed,
    brainReady,
    power: true,
    run,
    heldSteps,
    stepIndex: 0,
    playing: run.steps.length > 1 || run.died.length > 0,
    tool: keepProbe ? state.tool : 'hand',
    pendingFrom: null,
    selectedId: null,
    message: null,
  }
}

function handlePressPoint(state: BenchGameState, point: Point): BenchGameState {
  const withCursor = { ...state, cursor: point }

  if (state.tool === 'probe-red') {
    return {
      ...withCursor,
      probes: { ...state.probes, red: point },
      message: null,
    }
  }
  if (state.tool === 'probe-black') {
    return {
      ...withCursor,
      probes: { ...state.probes, black: point },
      message: null,
    }
  }

  if (state.power) {
    return { ...withCursor, message: 'power-on-locked' }
  }

  if (state.tool === 'hand') {
    if (state.pendingFrom === null) {
      const owner = ownerAtPoint(state.bench, point)
      if (owner) {
        const id = owner.kind === 'part' ? owner.part.id : owner.wire.id
        return { ...withCursor, selectedId: id, message: null }
      }
      return { ...withCursor, pendingFrom: point, selectedId: null, message: null }
    }

    if (state.pendingFrom === point) {
      return { ...withCursor, pendingFrom: null, message: null }
    }

    const res = connect(state.bench, state.pendingFrom, point, state.wireColour)
    if (!res.ok) {
      return {
        ...withCursor,
        message: res.reason,
        pendingFrom: res.reason === 'taken' ? state.pendingFrom : null,
      }
    }
    return pushBench(withCursor, res.bench)
  }

  if (state.tool === 'driver') {
    if (!isHole(point)) return { ...withCursor, message: 'driver-row-e' }
    const res = place(state.bench, 'driver', point, state.turned)
    if (!res.ok) {
      return {
        ...withCursor,
        message: res.reason === 'does-not-fit' ? 'driver-row-e' : res.reason,
      }
    }
    return { ...pushBench(withCursor, res.bench), tool: 'hand', turned: false }
  }

  // Two-lead parts: resistors, LED, 470 uF capacitor.
  if (!isHole(point)) return { ...withCursor, message: 'hole-only' }

  if (state.pendingFrom === null) {
    if (occupiedPoints(state.bench).has(point)) {
      return { ...withCursor, message: 'taken' }
    }
    return { ...withCursor, pendingFrom: point, selectedId: null, message: null }
  }

  if (state.pendingFrom === point) {
    return { ...withCursor, pendingFrom: null, message: null }
  }

  const first = state.pendingFrom as Hole
  const res = place(state.bench, state.tool, [first, point], state.turned)
  if (!res.ok) {
    return {
      ...withCursor,
      message: res.reason === 'does-not-fit' ? 'second-lead-too-far' : res.reason,
    }
  }
  return { ...pushBench(withCursor, res.bench), tool: 'hand', turned: false }
}

export function play(state: BenchGameState, action: BenchAction): BenchGameState {
  switch (action.type) {
    case 'pick-tool': {
      if (state.power && action.tool !== 'hand' && !isProbeTool(action.tool)) {
        return { ...state, message: 'power-on-locked' }
      }
      const nextTool = state.tool === action.tool ? 'hand' : action.tool
      return {
        ...state,
        tool: nextTool,
        pendingFrom: null,
        selectedId: null,
        turned: false,
        message: null,
      }
    }

    case 'wire-colour':
      return {
        ...state,
        wireColour: action.colour,
        // Choosing a wire colour puts down any part/probe so the next press wires in that colour.
        tool: state.power ? state.tool : 'hand',
        pendingFrom: state.tool === 'hand' ? state.pendingFrom : null,
        message: null,
      }

    case 'turn':
      if (state.power) return { ...state, message: 'power-on-locked' }
      return { ...state, turned: !state.turned, message: null }

    case 'press-point':
      return handlePressPoint(state, action.point)

    case 'select':
      if (state.power) return { ...state, message: 'power-on-locked' }
      return {
        ...state,
        tool: 'hand',
        pendingFrom: null,
        selectedId: action.id,
        message: null,
      }

    case 'remove': {
      if (state.power) return { ...state, message: 'power-on-locked' }
      const target = action.id ?? state.selectedId
      if (!target) return state
      const nextBench = remove(state.bench, target)
      if (nextBench === state.bench) return { ...state, selectedId: null }
      return pushBench(state, nextBench)
    }

    case 'undo': {
      if (state.power) return { ...state, message: 'power-on-locked' }
      if (!state.past.length) return state
      const prev = state.past[state.past.length - 1]
      return {
        ...state,
        bench: prev,
        past: state.past.slice(0, -1),
        future: [state.bench, ...state.future],
        pendingFrom: null,
        selectedId: null,
        message: null,
      }
    }

    case 'redo': {
      if (state.power) return { ...state, message: 'power-on-locked' }
      if (!state.future.length) return state
      const [next, ...rest] = state.future
      return {
        ...state,
        bench: next,
        past: [...state.past, state.bench],
        future: rest,
        pendingFrom: null,
        selectedId: null,
        message: null,
      }
    }

    case 'escape':
      return {
        ...state,
        tool: 'hand',
        pendingFrom: null,
        selectedId: null,
        turned: false,
        message: null,
      }

    case 'power-on':
      return state.power ? state : runPowerOn(state)

    case 'power-off':
      return state.power ? { ...state, power: false, playing: false, lastPassed: null, brainReady: false, message: null } : state

    case 'toggle-power':
      return state.power
        ? { ...state, power: false, playing: false, lastPassed: null, brainReady: false, message: null }
        : runPowerOn(state)

    case 'step-tick': {
      if (!state.power || !state.playing || !state.run) return state
      if (state.stepIndex + 1 < state.run.steps.length) {
        return { ...state, stepIndex: state.stepIndex + 1 }
      }
      return { ...state, playing: false }
    }

    case 'hold-step': {
      if (!state.power || !state.heldSteps.length) return state
      const index = Math.min(state.heldSteps.length - 1, Math.max(0, action.index))
      return { ...state, stepIndex: index, playing: false, message: null }
    }

    case 'replace-dead': {
      if (state.power) return { ...state, message: 'power-on-locked' }
      const nextBench = replaceDead(state.bench, action.target)
      if (nextBench === state.bench) return state
      return {
        ...state,
        bench: nextBench,
        past: state.past.map(b => replaceDead(b, action.target)),
        future: state.future.map(b => replaceDead(b, action.target)),
        message: null,
      }
    }

    case 'select-circuit': {
      if (!isCircuitUnlocked(state.passed, action.circuitId)) {
        return { ...state, message: 'circuit-locked' }
      }
      if (action.circuitId === state.circuitId) return { ...state, message: null }
      return {
        ...state,
        circuitId: action.circuitId,
        power: false,
        playing: false,
        stepIndex: 0,
        run: null,
        heldSteps: [],
        lastPassed: null,
        brainReady: false,
        pendingFrom: null,
        selectedId: null,
        message: null,
      }
    }

    case 'reveal-hint': {
      const shown = state.hintsShown[state.circuitId]
      if (shown >= 3) return state
      return {
        ...state,
        hintsShown: { ...state.hintsShown, [state.circuitId]: shown + 1 },
        message: null,
      }
    }

    case 'clear-probes':
      return {
        ...state,
        probes: { red: null, black: null },
        tool: isProbeTool(state.tool) ? 'hand' : state.tool,
        message: null,
      }

    case 'move-cursor':
      return { ...state, cursor: stepFrom(state.cursor, action.direction) }

    case 'set-cursor':
      return { ...state, cursor: action.point }

    case 'set-mode':
      if (state.mode === action.mode) return state
      return {
        ...state,
        mode: action.mode,
        pendingFrom: null,
        selectedId: null,
        message: null,
      }

    case 'dismiss-intro':
      return state.introSeen ? state : { ...state, introSeen: true }

    case 'dismiss-brain-ready':
      return state.brainReady ? { ...state, brainReady: false } : state

    case 'apply-guide-hand': {
      if (state.power) return state
      const wireColour = action.wireColour ?? state.wireColour
      const turned = action.turned ?? false
      if (state.tool === action.tool && state.wireColour === wireColour && state.turned === turned) {
        return state
      }
      return {
        ...state,
        tool: action.tool,
        wireColour,
        turned,
        pendingFrom: null,
        selectedId: null,
        message: null,
      }
    }

    case 'guide-remove': {
      const offState: BenchGameState = state.power
        ? { ...state, power: false, playing: false, message: null }
        : state
      const nextBench = remove(offState.bench, action.id)
      if (nextBench === offState.bench) return offState
      return pushBench(offState, nextBench)
    }

    case 'guide-swap': {
      const offState: BenchGameState = state.power
        ? { ...state, power: false, playing: false, message: null }
        : state
      const nextBench = replaceDead(offState.bench, action.target)
      if (nextBench === offState.bench) return offState
      return {
        ...offState,
        bench: nextBench,
        past: offState.past.map(b => replaceDead(b, action.target)),
        future: offState.future.map(b => replaceDead(b, action.target)),
        message: null,
      }
    }

    case 'sync-saved': {
      const data = readBenchSave(action.saved)
      const circuitId = isCircuitUnlocked(data.passed, state.circuitId)
        ? state.circuitId
        : defaultCircuit(data.passed)
      return {
        ...state,
        circuitId,
        passed: data.passed,
        mode: data.mode,
        introSeen: data.introSeen,
        bench: data.bench,
        past: [],
        future: [],
        power: false,
        playing: false,
        run: null,
        heldSteps: [],
        lastPassed: null,
        brainReady: false,
        pendingFrom: null,
        selectedId: null,
        message: null,
      }
    }
  }
}
