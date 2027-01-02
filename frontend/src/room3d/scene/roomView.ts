import * as T from 'three'
import { ROBOT_SLOTS, type RobotSlot } from '../../shared/robot/robotParts'
import type { InteractiveId } from '../lab/interactions'
import { ROBOT_DRAWERS } from '../lab/robot/workshop'
import type { ReconstructionStage } from '../../shared/transition'
import type { InteractiveTarget } from './hitbox'
import { monitorScale, monitorWorldPosition as monitorPosition, monitorWorldYaw as monitorYaw, roomFloorCenter } from './room'
import { ROBOT_DRAWER_TRAVEL } from './props/robotDrawers'
import { deskHeight, robotDrawerFront } from './workstationLayout'
import { benchToWorld, guitarPosition, labBenchSize, ROBOT_BENCH_SPOT, WALL_H } from './architecture'

// The room scene's shared vocabulary: its views and reactions, the camera's fixed poses, and the lamps' constants.

export type View = 'room' | 'focusing' | 'focused' | 'returning'
export type RoomCommand = 'closer' | 'farther' | 'reset' | { zoomBy: number }

/** What a click did in the room, for the toast that says so. */
export type SceneReaction =
  /** PIP, from its dock: off for a stroll, on its way home, or at rest (reduced motion, paused). */
  | { kind: 'pip'; status: 'leaving' | 'returning' | 'resting' }
  | { kind: 'blind'; closure: number }
  | { kind: 'chair'; pose: number }
  | { kind: 'drawer'; open: boolean }
  | { kind: 'plant' }
  | { kind: 'car' }
  | { kind: 'arm' }
  | { kind: 'solder'; on: boolean }
  | { kind: 'pcb'; on: boolean }
  /** The door swings open: leave after `delayMs`. */
  | { kind: 'door'; delayMs: number }

/** Sets off what `id` does in the room itself; null when it does nothing there. */
export type SceneReact = (id: InteractiveId) => SceneReaction | null

export interface ReconstructionProgressState {
  stage: ReconstructionStage
  progress: number
}

/** CSS pixels covered by the HUD at the canvas's top and bottom edges. */
export interface FrameInsets { top: number; bottom: number }
export const NO_INSETS: FrameInsets = { top: 0, bottom: 0 }

export interface PipScreenMeta {
  obs: number
  rewards: number
  anim: string
}

// Orbit around the middle of the enlarged floor, not the old origin.
export const roomCenter = new T.Vector3(roomFloorCenter[0], 1.2, roomFloorCenter[2])
export const homePosition = roomCenter.clone().add(new T.Vector3(8.8, 7.6, 10.8))
export const entrancePosition = roomCenter.clone().add(new T.Vector3(10.1, 8.6, 12.2))
export const displayCenter = new T.Vector3(...monitorPosition).add(new T.Vector3(Math.sin(monitorYaw) * .046 * monitorScale, 0, Math.cos(monitorYaw) * .046 * monitorScale))
export const closePosition = displayCenter.clone().add(new T.Vector3(Math.sin(monitorYaw) * 1.12, .014, Math.cos(monitorYaw) * 1.12))
/** Where the camera stands to look at something up close, and the size in metres it frames there. */
export interface CloseUp { eye: T.Vector3; target: T.Vector3; width: number; height: number }
const guitarMiddle = new T.Vector3(guitarPosition[0], 0.57, guitarPosition[2])
export const closeUps: Partial<Record<InteractiveId, CloseUp>> = {
  // From its front, a little to its left as one faces it: clear of the bookcase.
  'electric-guitar': { target: guitarMiddle, eye: guitarMiddle.clone().add(new T.Vector3(2.6, 1.2, 4.2)), width: 0.62, height: 1.24 },
  ...Object.fromEntries(ROBOT_SLOTS.map(slot => [ROBOT_DRAWERS[slot], intoDrawer(slot)])),
  'my-robot': onTheBench(),
}
/** Over the work desk, steeply down into one of its drawers, pulled out. Aimed short of it, for the panel below to stay clear. */
function intoDrawer(slot: RobotSlot): CloseUp {
  const target = new T.Vector3(...robotDrawerFront(slot)).add(new T.Vector3(ROBOT_DRAWER_TRAVEL - 0.05, 0, 0))
  return { target, eye: target.clone().add(new T.Vector3(1.4, 2.1, 0)), width: 0.58, height: 0.6 }
}
/** At the lab bench, where the arm puts the robot together: low enough to see its face. */
function onTheBench(): CloseUp {
  const [x, z] = benchToWorld(ROBOT_BENCH_SPOT.x + 0.1, ROBOT_BENCH_SPOT.z + 0.04)
  const target = new T.Vector3(x, labBenchSize.height + 0.08, z)
  return { target, eye: target.clone().add(new T.Vector3(3.2, 1.7, 2.6)), width: 0.94, height: 0.74 }
}
export const coarsePointer = () => window.matchMedia('(hover: none), (pointer: coarse)').matches

export const NO_TARGET: InteractiveTarget = { id: null, pip: false }

/** Ms after pressing on PIP that a click still counts as on PIP, even if it walked out from under the pointer. */
export const PIP_PRESS_MS = 700
export type RoomPointerEvent = {
  pointerType?: string
  delta: number
  object: T.Object3D
  intersections: { object: T.Object3D }[]
  stopPropagation: () => void
}

export type MonitorPointerEvent = { pointerType?: string; delta: number; object: T.Object3D; point: T.Vector3; stopPropagation: () => void }

export interface Pose { eye: T.Vector3; target: T.Vector3; zoom: number }
export interface Move { from: Pose; to: Pose; start: number; duration: number; arrival?: 'room' | 'focused' }

export const NEUTRAL_WARM = new T.Color('#fff4e2')
export const AMBER_WARM = new T.Color('#ffb879')
export const LAMP_BULB_GLOW = new T.Color('#ffd28a')
/** A lit bulb's glow, and the bench lamp's spot (candela). */
export const BULB_GLOW = 2.4
export const BENCH_SPOT = 1.7
/** How far (metres) the desk lamp, the light bar and the bench lamp reach by day; further at night. */
export const LAMP_REACH = { lamp: 1.7, bar: 1.9, bench: 1.5 } as const
/**
 * The sun's shadow camera looks at the middle of the room, from the daypart's direction as before
 * (it used to look at the world origin, 1.5 m off to one side, and needed a 13.8 m square to cover
 * the room). The room fits in a 3.8 m sphere, so a 8.4 m square does, from any direction: with a
 * 2048 map its texels are 4 mm, not 13.5. The shadows are baked once per daypart, so the size costs
 * only memory. The blur is counted in texels: `softness` widens it so the edges stay soft.
 */
export const SUN_TARGET = new T.Vector3(roomFloorCenter[0], WALL_H / 2, roomFloorCenter[2])
export const SUN_SHADOW = { reach: 4.2, mapSize: 2048, coarseMapSize: 512, softness: 1.6 } as const

/**
 * The most device pixels per CSS pixel the room draws at: 1.25 on touch devices; on a desktop up to
 * 2 (sharp text on the glass board and the monitors on a retina screen), less on very large screens
 * where 2 would mean over 9 million pixels a frame, but never under the 1.7 it had.
 */
export function maxPixelRatio(coarse: boolean, width = window.innerWidth, height = window.innerHeight) {
  if (coarse) return 1.25
  return Math.min(2, Math.max(1.7, Math.sqrt(9e6 / Math.max(1, width * height))))
}

/** The desk lamp's cone (radians from its axis) and soft edge: wide enough to spill softly onto the wall above the desk. */
export const LAMP_CONE = { angle: 1.15, penumbra: 0.75 } as const

/**
 * Puts the desk lamp's spot in its shade and points it at the desk top under it, a little toward the
 * chair (world +x). A point light there lit the window wall 0.44 m behind it as hard as the desk
 * 0.4 m below, and the pale plaster burned white; the cone keeps the light on the desk.
 */
export function aimDeskLamp(light: T.SpotLight, head: T.Vector3) {
  light.position.copy(head)
  light.target.position.set(head.x + 0.08, deskHeight, head.z)
  // The target is not in the scene: its world matrix is set here, once per move.
  light.target.updateMatrixWorld()
}
