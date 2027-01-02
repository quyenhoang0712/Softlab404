import { allChosen } from '../../../shared/robot/robotData'
import { finishRobot, getRobotData } from '../../../shared/robot/robotStore'
import { ROBOT_SLOTS, type RobotSlot } from '../../../shared/robot/robotParts'
import type { InteractiveId } from '../interactions'

/*
 * The robot workshop between the panel and the 3D room: whether the arm is at work, and on what. The robot itself is in
 * shared/robot.
 */

/** The arm fits them in this order: from the ground up, and the brain last of all. */
export const ASSEMBLY_ORDER = ['wheels', 'body', 'arms', 'head', 'brain'] as const
export type AssemblyPart = (typeof ASSEMBLY_ORDER)[number]

export const ROBOT_DRAWERS = {
  head: 'robot-head-drawer',
  body: 'robot-body-drawer',
  wheels: 'robot-wheels-drawer',
  arms: 'robot-arms-drawer',
} as const satisfies Record<RobotSlot, InteractiveId>

/** The drawer behind an object's id, or null. */
export function robotSlotOf(id: InteractiveId | null): RobotSlot | null {
  return ROBOT_SLOTS.find(slot => ROBOT_DRAWERS[slot] === id) ?? null
}

export const isRobotThing = (id: InteractiveId | null) => id === 'my-robot' || robotSlotOf(id) !== null

/** Where there is something to do next: the first drawer nothing was taken from, or the bench. */
export function nextRobotStop(): InteractiveId {
  const { chosen, robot } = getRobotData()
  const missing = robot ? undefined : ROBOT_SLOTS.find(slot => !chosen[slot])
  return missing ? ROBOT_DRAWERS[missing] : 'my-robot'
}

export interface WorkshopState {
  /** The arm is putting the robot together. */
  assembling: boolean
  /** The part it is at. */
  part: AssemblyPart
  /** Asked to get it over with. */
  hurry: boolean
}

const IDLE: WorkshopState = { assembling: false, part: ASSEMBLY_ORDER[0], hurry: false }
let state = IDLE
const listeners = new Set<() => void>()

function set(next: WorkshopState) {
  state = next
  for (const listener of [...listeners]) listener()
}

export const getWorkshop = () => state
export function watchWorkshop(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Has the arm put the chosen parts together; false while one is missing, or a robot stands there. */
export function startAssembly(): boolean {
  const { chosen, robot } = getRobotData()
  if (state.assembling || robot || !allChosen(chosen)) return false
  set({ ...IDLE, assembling: true })
  return true
}

export function hurryAssembly(): void {
  if (state.assembling) set({ ...state, hurry: true })
}

/** From the room: what the arm is at now. */
export function reportAssembly(part: AssemblyPart): void {
  if (state.assembling && state.part !== part) set({ ...state, part })
}

/** From the room: the brain is in. The robot is one from here on. */
export function endAssembly(): void {
  if (!state.assembling) return
  finishRobot()
  set(IDLE)
}

/** The room went away in the middle of it: what was chosen is still chosen. */
export function dropAssembly(): void {
  if (state.assembling) set(IDLE)
}
