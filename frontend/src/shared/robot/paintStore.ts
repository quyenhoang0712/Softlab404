import { ROBOT_SLOTS, type RobotSlot } from './robotParts'

/*
 * The paint on the visitor's robot: one picture for each of its four parts. Apart from the robot's own record, which is
 * read at every step and must stay small.
 */

export const PAINT_KEY = 'softlab.robot.paint'
const VERSION = 1

export interface RobotPaint {
  /** The robot it is on, by when it was built: paint never goes over to another. */
  builtAt: number
  /** Pictures as data addresses; a part without one is bare. */
  parts: Partial<Record<RobotSlot, string>>
}

const listeners = new Set<() => void>()
let paint: RobotPaint | null | undefined

export function readRobotPaint(saved: unknown): RobotPaint | null {
  if (typeof saved !== 'object' || saved === null) return null
  const { version, builtAt, parts } = saved as Record<string, unknown>
  if (version !== VERSION || typeof builtAt !== 'number' || typeof parts !== 'object' || parts === null) return null
  const pictures = ROBOT_SLOTS.map(slot => [slot, (parts as Record<string, unknown>)[slot]] as const)
  return { builtAt, parts: Object.fromEntries(pictures.filter(([, picture]) => typeof picture === 'string' && picture.startsWith('data:image/'))) }
}

function load(): RobotPaint | null {
  try {
    return readRobotPaint(JSON.parse(window.localStorage.getItem(PAINT_KEY) ?? 'null'))
  } catch {
    return null
  }
}

/** The paint on the robot that was built then, or null. */
export function getRobotPaint(builtAt: number | undefined): RobotPaint | null {
  if (paint === undefined) paint = load()
  return paint && paint.builtAt === builtAt ? paint : null
}

/** Keeps it, or with null takes it all off. Without room to store it, it lasts until the page is closed. */
export function saveRobotPaint(next: RobotPaint | null): void {
  paint = next
  try {
    if (next) window.localStorage.setItem(PAINT_KEY, JSON.stringify({ version: VERSION, ...next }))
    else window.localStorage.removeItem(PAINT_KEY)
  } catch { /* full or blocked */ }
  for (const listener of [...listeners]) listener()
}

export function watchRobotPaint(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
