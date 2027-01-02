import {
  isGpioPin,
  isHole,
  isHolePair,
  isPartKind,
  isPoint,
  legsOf,
  type GpioPin,
  type Hole,
  type PartKind,
  type Placement,
  type Point,
} from './board'

/*
 * Pure bench state and moves: parts on the breadboard, wires between points, and anything that has died.
 * Rejected moves return the exact same state object with a reason so the UI can explain without diffing.
 */

export type MoveReason = 'taken' | 'does-not-fit' | 'same-point'

export const WIRE_COLOURS = ['red', 'black', 'yellow', 'blue', 'green', 'orange', 'white'] as const
export type WireColour = (typeof WIRE_COLOURS)[number]

export interface Placed {
  id: string
  kind: PartKind
  at: Placement
  turned: boolean
  legs: Readonly<Record<string, Hole>>
}

export interface Wire {
  id: string
  from: Point
  to: Point
  colour: WireColour
}

export type DeadThing =
  | { kind: 'part'; id: string; reason: 'burnt' | 'vented' }
  | { kind: 'pin'; pin: GpioPin; reason: 'overcurrent' | 'overvoltage' }

export interface Bench {
  parts: readonly Placed[]
  wires: readonly Wire[]
  dead: readonly DeadThing[]
}

export type MoveResult =
  | { ok: true; bench: Bench; id: string }
  | { ok: false; bench: Bench; reason: MoveReason }

const COLOUR_SET: ReadonlySet<string> = new Set(WIRE_COLOURS)
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function emptyBench(): Bench {
  return { parts: [], wires: [], dead: [] }
}

/** Every hole or terminal currently held by a part leg or wire end. */
export function occupiedPoints(bench: Bench): Set<Point> {
  const taken = new Set<Point>()
  for (const part of bench.parts) {
    for (const hole of Object.values(part.legs)) taken.add(hole)
  }
  for (const wire of bench.wires) {
    taken.add(wire.from)
    taken.add(wire.to)
  }
  return taken
}

function nextId(prefix: string, items: readonly { id: string }[]): string {
  const pattern = new RegExp(`^${prefix}(\\d+)$`)
  let max = 0
  for (const item of items) {
    const match = pattern.exec(item.id)
    if (match) max = Math.max(max, Number(match[1]))
  }
  return `${prefix}${max + 1}`
}

function clonePlacement(at: Placement): Placement {
  return isHolePair(at) ? [at[0], at[1]] as const : at
}

function deadKey(item: DeadThing): string {
  return item.kind === 'part' ? `part:${item.id}` : `pin:${item.pin}`
}

export function isPartDead(bench: Bench, partId: string): boolean {
  return bench.dead.some(item => item.kind === 'part' && item.id === partId)
}

export function isPinDead(bench: Bench, pin: GpioPin): boolean {
  return bench.dead.some(item => item.kind === 'pin' && item.pin === pin)
}

export function place(bench: Bench, kind: PartKind, at: Placement, turned = false): MoveResult {
  if (!isPartKind(kind)) return { ok: false, bench, reason: 'does-not-fit' }
  if (isHolePair(at) && at[0] === at[1]) {
    return { ok: false, bench, reason: 'same-point' }
  }
  const legs = legsOf(kind, at, turned)
  if (!legs) return { ok: false, bench, reason: 'does-not-fit' }

  const taken = occupiedPoints(bench)
  for (const hole of Object.values(legs)) {
    if (taken.has(hole)) return { ok: false, bench, reason: 'taken' }
  }

  const id = nextId('p', bench.parts)
  const placed: Placed = { id, kind, at: clonePlacement(at), turned, legs }
  return { ok: true, id, bench: { ...bench, parts: [...bench.parts, placed] } }
}

export function connect(bench: Bench, from: Point, to: Point, colour: WireColour = 'yellow'): MoveResult {
  if (!isPoint(from) || !isPoint(to)) return { ok: false, bench, reason: 'does-not-fit' }
  if (from === to) return { ok: false, bench, reason: 'same-point' }

  const taken = occupiedPoints(bench)
  if (taken.has(from) || taken.has(to)) return { ok: false, bench, reason: 'taken' }

  const id = nextId('w', bench.wires)
  const wire: Wire = { id, from, to, colour: COLOUR_SET.has(colour) ? colour : 'yellow' }
  return { ok: true, id, bench: { ...bench, wires: [...bench.wires, wire] } }
}

/** Removes a placed part or a wire by id; leaves the state untouched if the id is not on the bench. */
export function remove(bench: Bench, id: string): Bench {
  if (bench.parts.some(part => part.id === id)) {
    return {
      ...bench,
      parts: bench.parts.filter(part => part.id !== id),
      dead: bench.dead.filter(item => !(item.kind === 'part' && item.id === id)),
    }
  }
  if (bench.wires.some(wire => wire.id === id)) {
    return {
      ...bench,
      wires: bench.wires.filter(wire => wire.id !== id),
    }
  }
  return bench
}

/** Records parts or pins that died during a power-on run without duplicating entries. */
export function markDead(bench: Bench, died: readonly DeadThing[]): Bench {
  if (!died.length) return bench
  const existing = new Set(bench.dead.map(deadKey))
  const partIds = new Set(bench.parts.map(part => part.id))
  const added: DeadThing[] = []
  for (const item of died) {
    const key = deadKey(item)
    if (existing.has(key)) continue
    if (item.kind === 'part' && !partIds.has(item.id)) continue
    existing.add(key)
    added.push(item)
  }
  return added.length ? { ...bench, dead: [...bench.dead, ...added] } : bench
}

/** Swaps out one dead part or pin (by part id or pin name), or everything dead when no target is given. */
export function replaceDead(bench: Bench, target?: string): Bench {
  if (!bench.dead.length) return bench
  if (target === undefined) return { ...bench, dead: [] }
  const next = bench.dead.filter(item =>
    item.kind === 'part' ? item.id !== target : item.pin !== target,
  )
  return next.length === bench.dead.length ? bench : { ...bench, dead: next }
}

function readPlacement(value: unknown): Placement | null {
  if (isHole(value)) return value
  if (Array.isArray(value) && value.length === 2) {
    const first: unknown = value[0]
    const second: unknown = value[1]
    if (isHole(first) && isHole(second)) return [first, second] as const
  }
  return null
}

/** Reads any saved value into a valid bench without throwing: unreadable or colliding entries are left out. */
export function readBench(saved: unknown): Bench {
  if (!isObject(saved)) return emptyBench()

  const parts: Placed[] = []
  const wires: Wire[] = []
  const dead: DeadThing[] = []
  const taken = new Set<Point>()
  const partById = new Map<string, Placed>()
  const usedIds = new Set<string>()

  if (Array.isArray(saved.parts)) {
    for (const raw of saved.parts) {
      if (!isObject(raw)) continue
      if (typeof raw.id !== 'string' || !raw.id || usedIds.has(raw.id)) continue
      if (!isPartKind(raw.kind)) continue
      const at = readPlacement(raw.at)
      if (!at) continue
      const turned = raw.turned === true
      const legs = legsOf(raw.kind, at, turned)
      if (!legs) continue
      const legHoles = Object.values(legs)
      if (legHoles.some(hole => taken.has(hole))) continue
      for (const hole of legHoles) taken.add(hole)
      const placed: Placed = { id: raw.id, kind: raw.kind, at, turned, legs }
      partById.set(raw.id, placed)
      usedIds.add(raw.id)
      parts.push(placed)
    }
  }

  if (Array.isArray(saved.wires)) {
    for (const raw of saved.wires) {
      if (!isObject(raw)) continue
      if (typeof raw.id !== 'string' || !raw.id || usedIds.has(raw.id)) continue
      if (!isPoint(raw.from) || !isPoint(raw.to) || raw.from === raw.to) continue
      if (taken.has(raw.from) || taken.has(raw.to)) continue
      taken.add(raw.from)
      taken.add(raw.to)
      usedIds.add(raw.id)
      const colour: WireColour = typeof raw.colour === 'string' && COLOUR_SET.has(raw.colour)
        ? (raw.colour as WireColour)
        : 'yellow'
      wires.push({ id: raw.id, from: raw.from, to: raw.to, colour })
    }
  }

  if (Array.isArray(saved.dead)) {
    const seen = new Set<string>()
    for (const raw of saved.dead) {
      if (!isObject(raw)) continue
      if (raw.kind === 'part' && typeof raw.id === 'string') {
        const part = partById.get(raw.id)
        if (!part) continue
        if (part.kind === 'led' && raw.reason === 'burnt') {
          const entry: DeadThing = { kind: 'part', id: raw.id, reason: 'burnt' }
          const key = deadKey(entry)
          if (!seen.has(key)) {
            seen.add(key)
            dead.push(entry)
          }
        } else if (part.kind === 'cap470' && raw.reason === 'vented') {
          const entry: DeadThing = { kind: 'part', id: raw.id, reason: 'vented' }
          const key = deadKey(entry)
          if (!seen.has(key)) {
            seen.add(key)
            dead.push(entry)
          }
        }
      } else if (raw.kind === 'pin' && isGpioPin(raw.pin)) {
        if (raw.reason === 'overcurrent' || raw.reason === 'overvoltage') {
          const entry: DeadThing = { kind: 'pin', pin: raw.pin, reason: raw.reason }
          const key = deadKey(entry)
          if (!seen.has(key)) {
            seen.add(key)
            dead.push(entry)
          }
        }
      }
    }
  }

  return { parts, wires, dead }
}
