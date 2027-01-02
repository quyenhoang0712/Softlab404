import { saveRobotPaint } from './paintStore'
import { allChosen, cleanRobotName, emptyRobotData, newRobot, readRobotData, ROBOT_DATA_VERSION, ROBOT_KEY, type Robot, type RobotData } from './robotData'
import { findRobotPart, type RobotSlot } from './robotParts'

// The record as it is now, for React (useSyncExternalStore) and the 3D room alike; each change is saved at once.

let data: RobotData | null = null
const listeners = new Set<() => void>()

function load(): RobotData {
  try {
    return readRobotData(JSON.parse(window.localStorage.getItem(ROBOT_KEY) ?? 'null'))
  } catch {
    return emptyRobotData()
  }
}

/** A robot saved by a later softlab (this tab is an old one): it is not to be written over. */
function savedByLater(): boolean {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(ROBOT_KEY) ?? 'null')
    return typeof saved === 'object' && saved !== null && Number((saved as { version?: unknown }).version) > ROBOT_DATA_VERSION
  } catch {
    return false
  }
}

function tell() {
  for (const listener of [...listeners]) listener()
}

function save(next: RobotData) {
  data = next
  try {
    if (!savedByLater()) window.localStorage.setItem(ROBOT_KEY, JSON.stringify(next))
  } catch {
    // Private mode: the robot is there until the page is closed.
  }
  tell()
}

export function getRobotData(): RobotData {
  return data ??= load()
}

/** Changed in another tab: this one follows. */
function fromElsewhere(event: StorageEvent) {
  if (event.key !== ROBOT_KEY && event.key !== null) return
  data = load()
  tell()
}

export function watchRobotData(listener: () => void): () => void {
  if (!listeners.size) window.addEventListener('storage', fromElsewhere)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (!listeners.size) window.removeEventListener('storage', fromElsewhere)
  }
}

/** Takes a part out of its drawer for the robot to come; the same one again puts it back. Not while a robot stands. */
export function chooseRobotPart(slot: RobotSlot, id: string): void {
  const now = getRobotData()
  if (now.robot || !findRobotPart(slot, id)) return
  const chosen = { ...now.chosen }
  if (chosen[slot] === id) delete chosen[slot]
  else chosen[slot] = id
  save({ ...now, chosen })
}

/** The chosen parts are one robot now. */
export function finishRobot(now = Date.now()): Robot | null {
  const before = getRobotData()
  const chosen = allChosen(before.chosen)
  if (!chosen || before.robot) return before.robot
  const robot = newRobot(chosen, now)
  save({ ...before, chosen: {}, robot })
  return robot
}

/** Changes what stands on the bench: its name now; what it learns, is like and suffers from later. */
export function updateRobot(change: Partial<Omit<Robot, 'name'>>): void {
  const now = getRobotData()
  if (now.robot) save({ ...now, robot: { ...now.robot, ...change } })
}

/** False if there is nothing in the name. */
export function nameRobot(name: string): boolean {
  const clean = cleanRobotName(name)
  const now = getRobotData()
  if (!clean || !now.robot) return false
  save({ ...now, robot: { ...now.robot, name: clean } })
  return true
}

/** Takes the robot apart: its parts are back in their drawers, and what it was is gone. */
export function takeRobotApart(): void {
  saveRobotPaint(null)
  save(emptyRobotData())
}
