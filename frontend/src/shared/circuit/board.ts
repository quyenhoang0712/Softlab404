/*
 * The physical layout of the breadboard, the terminals around it, and the parts that fit into its holes.
 * Everything electrical builds on these point ids and bare-board connections.
 */

export const COLUMNS = 30

export const TOP_ROWS = ['a', 'b', 'c', 'd', 'e'] as const
export const BOT_ROWS = ['f', 'g', 'h', 'i', 'j'] as const
export const MAIN_ROWS = [...TOP_ROWS, ...BOT_ROWS] as const
export const RAILS = ['t+', 't-', 'b+', 'b-'] as const

export type TopRow = (typeof TOP_ROWS)[number]
export type BotRow = (typeof BOT_ROWS)[number]
export type MainRow = (typeof MAIN_ROWS)[number]
export type Rail = (typeof RAILS)[number]
export type Row = MainRow | Rail
export type Hole = `${Row}${number}`

export const GPIO_PINS = [
  'mcu.D2',
  'mcu.D3',
  'mcu.D4',
  'mcu.D5',
  'mcu.D6',
  'mcu.D7',
  'mcu.D8',
  'mcu.D9',
] as const
export type GpioPin = (typeof GPIO_PINS)[number]

export const TERMINALS = [
  'psu.+',
  'psu.-',
  'mcu.5V',
  'mcu.3V3',
  'mcu.GND1',
  'mcu.GND2',
  ...GPIO_PINS,
  'motor.M1',
  'motor.M2',
  'servo.SIG',
  'servo.5V',
  'servo.GND',
  'sensor.VCC',
  'sensor.TRIG',
  'sensor.ECHO',
  'sensor.GND',
] as const
export type Terminal = (typeof TERMINALS)[number]
export type Point = Hole | Terminal

export const PART_KINDS = ['r220', 'r1k', 'r2k', 'led', 'cap470', 'driver'] as const
export type PartKind = (typeof PART_KINDS)[number]
export type ResistorKind = 'r220' | 'r1k' | 'r2k'

export const RESISTOR_OHMS: Readonly<Record<ResistorKind, number>> = {
  r220: 220,
  r1k: 1000,
  r2k: 2000,
}

export const CAPACITOR_UF = 470
export const RESISTOR_MAX_SPAN = 10
export const POLARISED_MAX_SPAN = 2

export const PART_LEGS: Readonly<Record<PartKind, readonly string[]>> = {
  r220: ['a', 'b'],
  r1k: ['a', 'b'],
  r2k: ['a', 'b'],
  led: ['anode', 'cathode'],
  cap470: ['+', '-'],
  driver: ['IN1', 'IN2', 'GND', 'OUT1', 'OUT2', 'VM'],
}

/** A single anchor hole (default footprint) or two explicit holes for a two-lead part. */
export type Placement = Hole | readonly [Hole, Hole]

export interface ParsedHole {
  row: Row
  col: number
}

const HOLE_RE = /^(t\+|t-|b\+|b-|[a-j])([1-9]|[12][0-9]|30)$/
const TERMINAL_SET: ReadonlySet<string> = new Set(TERMINALS)
const GPIO_SET: ReadonlySet<string> = new Set(GPIO_PINS)
const PART_KIND_SET: ReadonlySet<string> = new Set(PART_KINDS)
const TOP_ROW_SET: ReadonlySet<string> = new Set(TOP_ROWS)

const OPPOSITE_RAIL: Readonly<Record<Rail, Rail>> = {
  't+': 't-',
  't-': 't+',
  'b+': 'b-',
  'b-': 'b+',
}

export const ALL_HOLES: readonly Hole[] = (() => {
  const holes: Hole[] = []
  for (const row of [...RAILS, ...MAIN_ROWS]) {
    for (let col = 1; col <= COLUMNS; col += 1) holes.push(`${row}${col}` as Hole)
  }
  return holes
})()

export const ALL_POINTS: readonly Point[] = [...ALL_HOLES, ...TERMINALS]

export function parseHole(value: unknown): ParsedHole | null {
  if (typeof value !== 'string') return null
  const match = HOLE_RE.exec(value)
  if (!match) return null
  return { row: match[1] as Row, col: Number(match[2]) }
}

export function isHole(value: unknown): value is Hole {
  return parseHole(value) !== null
}

export function isTerminal(value: unknown): value is Terminal {
  return typeof value === 'string' && TERMINAL_SET.has(value)
}

export function isGpioPin(value: unknown): value is GpioPin {
  return typeof value === 'string' && GPIO_SET.has(value)
}

export function isPoint(value: unknown): value is Point {
  return isTerminal(value) || isHole(value)
}

export function isPartKind(value: unknown): value is PartKind {
  return typeof value === 'string' && PART_KIND_SET.has(value)
}

export function isResistorKind(kind: PartKind): kind is ResistorKind {
  return kind === 'r220' || kind === 'r1k' || kind === 'r2k'
}

function isRail(row: Row): row is Rail {
  return row === 't+' || row === 't-' || row === 'b+' || row === 'b-'
}

export function isHolePair(at: Placement): at is readonly [Hole, Hole] {
  return Array.isArray(at) && at.length === 2
}

/** Which electrical node a point belongs to before any wires or parts are added. */
export function bareNode(point: Point): string {
  const hole = parseHole(point)
  if (hole) {
    if (isRail(hole.row)) return `rail:${hole.row}`
    return TOP_ROW_SET.has(hole.row) ? `strip:top:${hole.col}` : `strip:bot:${hole.col}`
  }
  // Both ground pins on the controller board sit on the same ground plane.
  if (point === 'mcu.GND1' || point === 'mcu.GND2') return 'mcu:gnd'
  return `term:${point}`
}

export function sameBareNode(a: Point, b: Point): boolean {
  return bareNode(a) === bareNode(b)
}

function pairLegs(
  firstLeg: string,
  secondLeg: string,
  h1: Hole,
  h2: Hole,
  turned: boolean,
): Readonly<Record<string, Hole>> {
  return turned
    ? { [firstLeg]: h2, [secondLeg]: h1 }
    : { [firstLeg]: h1, [secondLeg]: h2 }
}

/**
 * Holes each leg of a part goes into, or null if the part does not fit there.
 * Two-lead parts accept either an explicit [from, to] hole pair or a single anchor hole:
 * on a rail they span across the rail pair; on the main area they sit horizontally (or across the channel for a turned resistor).
 */
export function legsOf(kind: PartKind, at: Placement, turned = false): Readonly<Record<string, Hole>> | null {
  if (kind === 'driver') {
    if (Array.isArray(at)) return null
    const parsed = parseHole(at)
    if (!parsed || parsed.row !== 'e' || parsed.col > COLUMNS - 2) return null
    const c = parsed.col
    if (!turned) {
      return {
        IN1: `e${c}`,
        IN2: `e${c + 1}`,
        GND: `e${c + 2}`,
        OUT1: `f${c}`,
        OUT2: `f${c + 1}`,
        VM: `f${c + 2}`,
      }
    }
    return {
      IN1: `f${c + 2}`,
      IN2: `f${c + 1}`,
      GND: `f${c}`,
      OUT1: `e${c + 2}`,
      OUT2: `e${c + 1}`,
      VM: `e${c}`,
    }
  }

  const [firstLeg, secondLeg] = PART_LEGS[kind]

  if (isHolePair(at)) {
    if (at[0] === at[1]) return null
    const p1 = parseHole(at[0])
    const p2 = parseHole(at[1])
    if (!p1 || !p2) return null
    const maxSpan = isResistorKind(kind) ? RESISTOR_MAX_SPAN : POLARISED_MAX_SPAN
    if (Math.abs(p1.col - p2.col) > maxSpan) return null
    return pairLegs(firstLeg, secondLeg, at[0], at[1], turned)
  }

  const parsed = parseHole(at)
  if (!parsed) return null

  if (isRail(parsed.row)) {
    const across: Hole = `${OPPOSITE_RAIL[parsed.row]}${parsed.col}`
    return pairLegs(firstLeg, secondLeg, at, across, turned)
  }

  if (isResistorKind(kind)) {
    if (!turned) {
      if (parsed.col + 4 > COLUMNS) return null
      return { a: at, b: `${parsed.row}${parsed.col + 4}` }
    }
    const topIndex = TOP_ROWS.indexOf(parsed.row as TopRow)
    if (topIndex === -1) return null
    return { a: at, b: `${BOT_ROWS[topIndex]}${parsed.col}` }
  }

  if (parsed.col + 1 > COLUMNS) return null
  const next: Hole = `${parsed.row}${parsed.col + 1}`
  return pairLegs(firstLeg, secondLeg, at, next, turned)
}
