import { CIRCUIT_IDS, type CircuitId } from '../../../shared/circuit/circuits'
import { allChosen, type Robot } from '../../../shared/robot/robotData'
import { finishRobot, getRobotData, updateRobot } from '../../../shared/robot/robotStore'
import { ROBOT_SLOTS, type RobotSlot } from '../../../shared/robot/robotParts'
import { getBenchSave } from '../circuit/benchStore'
import type { InteractiveId } from '../interactions'

/*
 * The robot workshop between the panel and the 3D room: whether the arm is at work, and on what. The robot itself is in
 * shared/robot.
 */

/** The arm fits the shell in this order: from the ground up, without its brain. */
export const ASSEMBLY_ORDER = ['wheels', 'body', 'arms', 'head'] as const
export type AssemblyPart = (typeof ASSEMBLY_ORDER)[number]
/** Everything the arm fits onto the robot: the four shell parts, and the brain last. */
export type WorkshopPart = AssemblyPart | 'brain'
export type WorkshopJob = 'assembly' | 'brain'
export type BrainWait = 'paint' | 'circuits'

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

/** What still stands between this robot and its brain, or null once nothing does. */
export function brainWaitsFor(robot: Robot, passed: readonly CircuitId[]): BrainWait | null {
  if (robot.brain) return null
  if (!robot.painted) return 'paint'
  return CIRCUIT_IDS.every(id => passed.includes(id)) ? null : 'circuits'
}

export interface WorkshopState {
  /** The arm is at work, putting the shell together or fitting the brain. */
  assembling: boolean
  /** Which job the arm is on, or null while idle. */
  job: WorkshopJob | null
  /** The part it is at. */
  part: WorkshopPart
  /** Asked to get it over with. */
  hurry: boolean
}

const IDLE: WorkshopState = { assembling: false, job: null, part: ASSEMBLY_ORDER[0], hurry: false }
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

/** Has the arm put the chosen shell parts together; false while one is missing, or a robot stands there. */
export function startAssembly(): boolean {
  const { chosen, robot } = getRobotData()
  if (state.assembling || robot || !allChosen(chosen)) return false
  set({ assembling: true, job: 'assembly', part: ASSEMBLY_ORDER[0], hurry: false })
  return true
}

/** Has the arm fit the brain into the standing robot; false while none stands, it has one, or something still waits. */
export function startBrain(passed: readonly CircuitId[] = getBenchSave().passed): boolean {
  const { robot } = getRobotData()
  if (state.assembling || !robot || robot.brain || brainWaitsFor(robot, passed) !== null) return false
  set({ assembling: true, job: 'brain', part: 'brain', hurry: false })
  return true
}

export function hurryAssembly(): void {
  if (state.assembling) set({ ...state, hurry: true })
}

/** From the room: what the arm is at now. */
export function reportAssembly(part: WorkshopPart): void {
  if (state.assembling && state.part !== part) set({ ...state, part })
}

/** From the room: the arm is done. The shell is a robot now, or its brain is in. */
export function endAssembly(): void {
  if (state.job === 'assembly') finishRobot()
  else if (state.job === 'brain') updateRobot({ brain: true })
  else return
  set(IDLE)
}

/** The room went away in the middle of it: nothing half-done is saved. */
export function dropAssembly(): void {
  if (state.assembling) set(IDLE)
}
