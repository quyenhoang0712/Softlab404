import {
  ALL_POINTS,
  bareNode,
  BOT_ROWS,
  COLUMNS,
  parseHole,
  TOP_ROWS,
  type Hole,
  type Point,
  type Row,
  type Terminal,
} from '../../../shared/circuit/board'

/*
 * Pure 2D bench geometry in SVG units (viewBox 0 0 1200 640): hole and terminal coordinates,
 * pointer hit lookup, arrow-key navigation across all 443 points, and curved jumper paths.
 */

export const BENCH_WIDTH = 1200
export const BENCH_HEIGHT = 640

export interface Coord {
  x: number
  y: number
}

export type Direction = 'up' | 'down' | 'left' | 'right'

/** Breadboard frame and grid pitch in SVG units. */
export const BOARD_RECT = { x: 266, y: 70, width: 640, height: 500 } as const
export const COL_START = 296
export const COL_STEP = 20
export const ROW_STEP = 24

export const BOARD_ROWS: readonly Row[] = [
  't+',
  't-',
  ...TOP_ROWS,
  ...BOT_ROWS,
  'b+',
  'b-',
]

export const ROW_Y: Readonly<Record<Row, number>> = {
  't+': 104,
  't-': 132,
  a: 198,
  b: 222,
  c: 246,
  d: 270,
  e: 294,
  f: 346,
  g: 370,
  h: 394,
  i: 418,
  j: 442,
  'b+': 508,
  'b-': 536,
}

export const LEFT_TERMINALS: readonly Terminal[] = [
  'psu.+',
  'psu.-',
  'mcu.5V',
  'mcu.3V3',
  'mcu.GND1',
  'mcu.D2',
  'mcu.D3',
  'mcu.D4',
  'mcu.D5',
  'mcu.D6',
  'mcu.D7',
  'mcu.D8',
  'mcu.D9',
  'mcu.GND2',
]

export const RIGHT_TERMINALS: readonly Terminal[] = [
  'motor.M1',
  'motor.M2',
  'servo.SIG',
  'servo.5V',
  'servo.GND',
  'sensor.VCC',
  'sensor.TRIG',
  'sensor.ECHO',
  'sensor.GND',
]

const TERMINAL_COORDS: Readonly<Record<Terminal, Coord>> = {
  'psu.+': { x: 216, y: 134 },
  'psu.-': { x: 216, y: 166 },
  'mcu.5V': { x: 216, y: 250 },
  'mcu.3V3': { x: 216, y: 280 },
  'mcu.GND1': { x: 216, y: 310 },
  'mcu.D2': { x: 216, y: 342 },
  'mcu.D3': { x: 216, y: 372 },
  'mcu.D4': { x: 216, y: 402 },
  'mcu.D5': { x: 216, y: 432 },
  'mcu.D6': { x: 216, y: 462 },
  'mcu.D7': { x: 216, y: 492 },
  'mcu.D8': { x: 216, y: 522 },
  'mcu.D9': { x: 216, y: 552 },
  'mcu.GND2': { x: 216, y: 582 },
  'motor.M1': { x: 958, y: 92 },
  'motor.M2': { x: 958, y: 136 },
  'servo.SIG': { x: 958, y: 274 },
  'servo.5V': { x: 958, y: 314 },
  'servo.GND': { x: 958, y: 354 },
  'sensor.VCC': { x: 958, y: 474 },
  'sensor.TRIG': { x: 958, y: 508 },
  'sensor.ECHO': { x: 958, y: 542 },
  'sensor.GND': { x: 958, y: 576 },
}

export function colX(col: number): number {
  return COL_START + (col - 1) * COL_STEP
}

const POINT_COORDS: ReadonlyMap<Point, Coord> = (() => {
  const map = new Map<Point, Coord>()
  for (const point of ALL_POINTS) {
    const hole = parseHole(point)
    if (hole) {
      map.set(point, { x: colX(hole.col), y: ROW_Y[hole.row] })
    } else {
      map.set(point, TERMINAL_COORDS[point as Terminal])
    }
  }
  return map
})()

const BARE_NODE_GROUPS: ReadonlyMap<string, readonly Point[]> = (() => {
  const groups = new Map<string, Point[]>()
  for (const point of ALL_POINTS) {
    const key = bareNode(point)
    const list = groups.get(key)
    if (list) list.push(point)
    else groups.set(key, [point])
  }
  return groups
})()

export function pointAt(point: Point): Coord {
  const found = POINT_COORDS.get(point)
  if (!found) throw new Error(`Unknown bench point: ${String(point)}`)
  return found
}

/** Every point joined internally to `point` on the bare board (5-hole strip, full rail, or shared MCU GND). */
export function bareNodePoints(point: Point): readonly Point[] {
  return BARE_NODE_GROUPS.get(bareNode(point)) ?? [point]
}

/** Closest point within `within` SVG units, or null when the pointer is over open mat. */
export function nearestPoint(x: number, y: number, within = 15): Point | null {
  let best: Point | null = null
  let bestSq = within * within
  for (const point of ALL_POINTS) {
    const p = POINT_COORDS.get(point)!
    const dx = p.x - x
    const dy = p.y - y
    const dSq = dx * dx + dy * dy
    if (dSq <= bestSq) {
      bestSq = dSq
      best = point
    }
  }
  return best
}

/** Closest row-e anchor column (1..28) for placing the 6-pin motor driver under the pointer, or null if off the centre strip. */
export function driverAnchorNear(x: number, y: number): Hole | null {
  if (y < ROW_Y.d - 12 || y > ROW_Y.g + 12) return null
  if (x < COL_START - 14 || x > colX(COLUMNS) + 14) return null
  const raw = Math.round((x - COL_START) / COL_STEP) + 1
  const col = Math.min(COLUMNS - 2, Math.max(1, raw))
  return `e${col}` as Hole
}

function closestByY<T extends Point>(candidates: readonly T[], targetY: number): T {
  let best = candidates[0]
  let bestDiff = Math.abs(pointAt(best).y - targetY)
  for (let i = 1; i < candidates.length; i += 1) {
    const diff = Math.abs(pointAt(candidates[i]).y - targetY)
    if (diff < bestDiff) {
      bestDiff = diff
      best = candidates[i]
    }
  }
  return best
}

/** Arrow-key navigation between all breadboard holes and instrument terminals. */
export function stepFrom(point: Point, direction: Direction): Point {
  const leftIdx = LEFT_TERMINALS.indexOf(point as Terminal)
  if (leftIdx !== -1) {
    if (direction === 'up') return LEFT_TERMINALS[Math.max(0, leftIdx - 1)]
    if (direction === 'down') return LEFT_TERMINALS[Math.min(LEFT_TERMINALS.length - 1, leftIdx + 1)]
    if (direction === 'right') {
      const y = pointAt(point).y
      const col1 = BOARD_ROWS.map(row => `${row}1` as Hole)
      return closestByY(col1, y)
    }
    return point
  }

  const rightIdx = RIGHT_TERMINALS.indexOf(point as Terminal)
  if (rightIdx !== -1) {
    if (direction === 'up') return RIGHT_TERMINALS[Math.max(0, rightIdx - 1)]
    if (direction === 'down') return RIGHT_TERMINALS[Math.min(RIGHT_TERMINALS.length - 1, rightIdx + 1)]
    if (direction === 'left') {
      const y = pointAt(point).y
      const col30 = BOARD_ROWS.map(row => `${row}${COLUMNS}` as Hole)
      return closestByY(col30, y)
    }
    return point
  }

  const hole = parseHole(point)
  if (!hole) return point
  const rowIdx = BOARD_ROWS.indexOf(hole.row)

  if (direction === 'up') {
    return `${BOARD_ROWS[Math.max(0, rowIdx - 1)]}${hole.col}` as Hole
  }
  if (direction === 'down') {
    return `${BOARD_ROWS[Math.min(BOARD_ROWS.length - 1, rowIdx + 1)]}${hole.col}` as Hole
  }
  if (direction === 'left') {
    if (hole.col > 1) return `${hole.row}${hole.col - 1}` as Hole
    return closestByY(LEFT_TERMINALS, ROW_Y[hole.row])
  }
  if (hole.col < COLUMNS) return `${hole.row}${hole.col + 1}` as Hole
  return closestByY(RIGHT_TERMINALS, ROW_Y[hole.row])
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

function resolveCoord(endpoint: Point | Coord): Coord {
  return typeof endpoint === 'string' ? pointAt(endpoint) : endpoint
}

/** Smooth jumper-wire SVG path between two points (or a point and the live pointer). */
export function wirePath(from: Point | Coord, to: Point | Coord): string {
  const a = resolveCoord(from)
  const b = resolveCoord(to)
  const dx = b.x - a.x
  const dy = b.y - a.y
  const dist = Math.hypot(dx, dy)
  if (dist < 1) return `M ${a.x} ${a.y} L ${b.x} ${b.y}`

  const fromLeft = a.x <= 240
  const fromRight = a.x >= 930
  const toLeft = b.x <= 240
  const toRight = b.x >= 930

  // Terminals on left and right devices leave horizontally toward the board so headers stay readable.
  if (fromLeft || fromRight || toLeft || toRight) {
    const lead = clamp(dist * 0.28, 28, 96)
    const c1x = clamp(fromLeft ? a.x + lead : fromRight ? a.x - lead : a.x + dx * 0.3, 10, BENCH_WIDTH - 10)
    const c2x = clamp(toLeft ? b.x + lead : toRight ? b.x - lead : b.x - dx * 0.3, 10, BENCH_WIDTH - 10)
    const arch = Math.min(26, dist * 0.08)
    const bowY = a.y + b.y > BENCH_HEIGHT ? arch : -arch
    const c1y = clamp(fromLeft || fromRight ? a.y : a.y + dy * 0.2 + bowY, 10, BENCH_HEIGHT - 10)
    const c2y = clamp(toLeft || toRight ? b.y : b.y - dy * 0.2 + bowY, 10, BENCH_HEIGHT - 10)
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
  }

  const arch = clamp(dist * 0.24, 14, 68)
  const midX = (a.x + b.x) / 2
  const midY = (a.y + b.y) / 2

  // Nearly vertical breadboard jumpers bow gently sideways so intermediate holes in the column remain visible.
  if (Math.abs(dx) < 16) {
    const side = midX >= BOARD_RECT.x + BOARD_RECT.width / 2 ? 1 : -1
    const cx = clamp(midX + side * arch, 10, BENCH_WIDTH - 10)
    const c1y = clamp(a.y + dy * 0.25, 10, BENCH_HEIGHT - 10)
    const c2y = clamp(a.y + dy * 0.75, 10, BENCH_HEIGHT - 10)
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} C ${cx.toFixed(1)} ${c1y.toFixed(1)}, ${cx.toFixed(1)} ${c2y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
  }

  // Horizontal and diagonal jumpers bow clear of the centre channel (up on the top half, down on bottom rails).
  const bowDir = midY >= ROW_Y['b+'] - 6 ? 1 : -1
  const c1x = clamp(a.x + dx * 0.26, 10, BENCH_WIDTH - 10)
  const c2x = clamp(a.x + dx * 0.74, 10, BENCH_WIDTH - 10)
  const c1y = clamp(a.y + dy * 0.16 + bowDir * arch, 10, BENCH_HEIGHT - 10)
  const c2y = clamp(a.y + dy * 0.84 + bowDir * arch, 10, BENCH_HEIGHT - 10)
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
}
