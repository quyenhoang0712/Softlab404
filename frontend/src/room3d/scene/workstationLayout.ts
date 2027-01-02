import type { RobotSlot } from '../../shared/robot/robotParts'
import type { V3 } from './geometry'

// Everything below is authored in the desk's own frame: local x runs along the desk to the seated
// user's right, local z points from the wall the desk stands against toward the user, and the wall
// face is at z = -2.82. `deskToWorld` turns the frame a quarter to the left so the desk stands along
// the window wall, under the window, with the displays facing into the room.
export const deskYaw = Math.PI / 2
const frameFrom = { x: 0, z: -2.82 }
const frameTo = { x: -3.725, z: -1.785 }

export function deskToWorld([x, y, z]: V3): V3 {
  const dx = x - frameFrom.x,
    dz = z - frameFrom.z
  const c = Math.cos(deskYaw),
    s = Math.sin(deskYaw)
  return [frameTo.x + dx * c + dz * s, y, frameTo.z - dx * s + dz * c]
}

/** The same transform as a column-major 4×4 matrix, for three.js. */
export function deskFrameElements(): number[] {
  const c = Math.cos(deskYaw),
    s = Math.sin(deskYaw)
  const [tx, , tz] = deskToWorld([0, 0, 0])
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, tx, 0, tz, 1]
}

/** The computer-vision desk, in metres. */
export const CV_DESK = { length: 3.35, depth: 0.78, height: 0.75, top: 0.05 } as const
/**
 * The small procedural desk pieces (keyboard, mug, clock, notebook…) were drawn a third over life
 * size; they are scaled by this to real size where they are placed.
 */
export const deskPieceScale = 0.76
export const deskHeight = CV_DESK.height
// The desk runs along wall A between the left bookcase and the slatted corner, with 0.25 m of
// open wall at each end (the bookcase ends at world z 1.16, the corner is at z -2.82).
// Local x grows toward the corner, so deskLeft is the bookcase end.
export const deskLeft = -2.925 + 0.25
export const deskRight = deskLeft + CV_DESK.length
export const deskBack = -2.765
export const deskFront = deskBack + CV_DESK.depth
/** The desk's two pedestals, left and right of the seated user: how wide, and the heights of their three drawers. */
export const PEDESTAL = { width: 0.42, rows: [0.17, 0.37, 0.57] } as const
export const pedestalX = [deskLeft + PEDESTAL.width / 2 + 0.03, deskRight - PEDESTAL.width / 2 - 0.03] as const
/** The drawers that hold the visitor's robot, in parts (the left top one is the desk drawer, the right bottom one stays shut). */
export const ROBOT_DRAWER_AT: Readonly<Record<RobotSlot, { pedestal: 0 | 1; row: 0 | 1 | 2 }>> = {
  head: { pedestal: 1, row: 2 },
  body: { pedestal: 1, row: 1 },
  wheels: { pedestal: 0, row: 1 },
  arms: { pedestal: 0, row: 0 },
}
/** The middle of such a drawer's front, in the room. */
export function robotDrawerFront(slot: RobotSlot): V3 {
  const { pedestal, row } = ROBOT_DRAWER_AT[slot]
  return deskToWorld([pedestalX[pedestal], PEDESTAL.rows[row], deskFront - 0.035])
}
// One 0.82 m display on a short walnut riser, square to the keyboard and the chair, centred on
// the window. monitorScale turns the display's drawn units (1.71 wide) into metres.
export const monitorScale = 0.82 / 1.71
export const riserTop = deskHeight + 0.1
// Screen centre above the riser: where the .glb monitor's own stand holds its glass.
export const monitorPosition: V3 = [-1.0, riserTop + 0.328, -2.56]
export const monitorYaw = 0
const halfScreen = 1.71 * monitorScale / 2
export const riserLeft = monitorPosition[0] - halfScreen - 0.05
export const riserRight = monitorPosition[0] + halfScreen + 0.05
/** Keyboard and chair sit square to the display. */
const pairCenterX = monitorPosition[0]
export const keyboardPosition: V3 = [pairCenterX, deskHeight, deskFront - 0.2]
/** The desk pad's top: the keyboard and the mouse stand on it. */
export const deskPadTop = deskHeight + 0.018 * deskPieceScale
export const mousePosition: V3 = [keyboardPosition[0] + 0.62 * deskPieceScale, deskPadTop, keyboardPosition[2]]
export const mouseYaw = -0.035
export const chairPosition: V3 = [pairCenterX, 0.0025, deskFront + 0.4]
// Back-left corner, by the bookcase: a 0.48 m architect lamp leaning over the notebook and laptop.
export const lampPosition: V3 = [deskLeft + 0.12, deskHeight, deskBack + 0.16]
// Turns the bought lamp's head (measured: it sits off its base, toward the base's -x/-z at yaw 0.5)
// diagonally over the notebook and laptop.
export const lampYaw = -0.68
// Where the lamp's head throws its light: over the notebook, in front of the laptop.
const lampLightPosition: V3 = [lampPosition[0] + 0.3, deskHeight + 0.4, lampPosition[2] + 0.22]
// The 0.27 m speakers stand 7 cm clear of the riser's ends.
const speakerHalf = 0.135
export const speakerLeft: V3 = [riserLeft - speakerHalf - 0.07, deskHeight, -2.52]
export const speakerRight: V3 = [riserRight + speakerHalf + 0.07, deskHeight, -2.52]
// Second screen on a low stand 5 cm left of the left speaker, turned 15° toward the chair, and
// pulled forward so its lid stands clear of the window sill. The desk in front of it stays clear
// for typing.
export const laptopYaw = (15 * Math.PI) / 180
const laptopHalf = 0.19 * Math.cos(laptopYaw) + 0.137 * Math.sin(laptopYaw)
// 0.11 m clear of the window sill, at typing reach from the chair.
export const laptopFoot: V3 = [speakerLeft[0] - speakerHalf - 0.05 - laptopHalf, deskHeight, -2.31]
export const laptopRise = 0.05
// The notebook and pen lie to the laptop's left, between it and the lamp, upright to the user.
export const notebookPosition: V3 = [laptopFoot[0] - laptopHalf - 0.15, deskHeight, deskFront - 0.19]
export const notebookYaw = 0.1
// On the desk pad, 8 cm in from its end: a knocked-over mug spills onto the pad, where it shows.
export const coffeePosition: V3 = [pairCenterX - 0.42, deskHeight, deskFront - 0.15]
// Under the riser, below the display.
export const clockPosition: V3 = [pairCenterX, deskHeight, -2.5]
export const clockYaw = 0
export const clockScale = 0.55
// Right of the display, on the desk top: the Mac Studio, then the corner end, where PIP's charging
// dock stands.
export const miniPosition: V3 = [speakerRight[0] + 0.33, deskHeight, -2.55]

/** The heading, in the world, that faces the default room view (RoomScene's home camera sits at +8.8 x, +10.8 z). */
export const roomViewYaw = Math.atan2(8.8, 10.8)

/**
 * PIP's charging dock: a low Japandi plinth, in metres. `width` × `depth` is its footprint (the
 * walnut foot under it); `floor` is the height PIP stands at, on the charging disc set into its top;
 * `height` is the top of the low lip round its back. The disc's middle, home, is `seat` in front of
 * the footprint's middle: far enough off the lip for PIP to look round (its turned body swings 0.1 m
 * back). Its two arms (0.244 m across) clear the lip, which is lower than they are.
 */
export const PIP_DOCK = { width: 0.28, depth: 0.25, height: 0.054, floor: 0.019, seat: 0.015 } as const
/**
 * The dock's three tiers, top first, as half-sizes about the footprint's middle: the plinth's top
 * step (PIP's charging surface), its wider bottom step and the walnut foot on the desk top.
 */
export const PIP_DOCK_TIERS = [
  { name: 'pip-dock', top: PIP_DOCK.floor, hw: 0.123, hd: 0.108, corner: 0.04 },
  { name: 'pip-dock-step', top: 0.013, hw: 0.135, hd: 0.12, corner: 0.05 },
  { name: 'pip-dock-foot', top: 0.005, hw: PIP_DOCK.width / 2, hd: PIP_DOCK.depth / 2, corner: 0.054 },
] as const
/** The dock's turn in the desk frame: its open front faces the room view. */
export const dockYaw = roomViewYaw - deskYaw
const dockSin = Math.sin(dockYaw), dockCos = Math.cos(dockYaw)
/** A point given in the dock's own frame (x right, z out of the open front), in the desk frame. */
export function dockToDesk([x, y, z]: V3): V3 {
  return [dockPosition[0] + x * dockCos + z * dockSin, dockPosition[1] + y, dockPosition[2] - x * dockSin + z * dockCos]
}
/** A point in the desk frame, in the dock's own frame. */
export function deskToDock([x, y, z]: V3): V3 {
  const dx = x - dockPosition[0], dz = z - dockPosition[2]
  return [dx * dockCos - dz * dockSin, y - dockPosition[1], dx * dockSin + dz * dockCos]
}
// Turned, the dock covers ±0.19 m each way: it stands 3 cm in from the desk's right end and 4.5 cm
// in from its back edge, clear of the window sill (which reaches 7 cm over the desk, left of x 0.29)
// and 0.16 m right of the Mac Studio.
const dockSpanX = (PIP_DOCK.width / 2) * Math.abs(dockCos) + (PIP_DOCK.depth / 2) * Math.abs(dockSin)
const dockSpanZ = (PIP_DOCK.width / 2) * Math.abs(dockSin) + (PIP_DOCK.depth / 2) * Math.abs(dockCos)
/** The middle of the dock's footprint, on the desk top. */
export const dockPosition: V3 = [deskRight - 0.03 - dockSpanX, deskHeight, deskBack + 0.045 + dockSpanZ]

/** PIP: home is on the charging pad, against the dock's backrest, facing out of its open front. */
export const buddyHeight = 0.22
export const buddyPosition: V3 = dockToDesk([0, PIP_DOCK.floor, PIP_DOCK.seat])
export const buddyYaw = dockYaw
/** From home to 3 cm past the dock's open front: inside this PIP keeps its arms in. */
export const buddyDockReach = PIP_DOCK.depth / 2 - PIP_DOCK.seat + 0.03
/**
 * PIP's stops on the desk top, in the desk frame: home, the dock's doorstep straight out of its
 * open front (far enough out to turn without touching it), then two along the front edge, 0.11 m in
 * from it. The front stop is where PIP jumps down to the floor; the other stands in front of the
 * Mac Studio. Further along, the desk pad (1.38 m, flush with the front edge), the keyboard, the mug
 * and the MacBook leave no gap for PIP, so its stroll on this desk ends here.
 */
export const buddyDeskStops = {
  home: buddyPosition,
  doorstep: dockToDesk([0, 0, PIP_DOCK.depth / 2 + 0.14]),
  front: [deskRight - 0.34, deskHeight, deskFront - 0.11] as V3,
  macStudio: [miniPosition[0] + 0.04, deskHeight, deskFront - 0.11] as V3,
  /** Far enough in from the desk's edge for PIP to turn over backwards. */
  stage: [miniPosition[0] + 0.06, deskHeight, deskFront - 0.19] as V3,
} as const
const barPosition: V3 = [monitorPosition[0], monitorPosition[1] + 0.511 * monitorScale, monitorPosition[2] + 0.057 * monitorScale]

// World-space values for code outside the desk frame (camera, lights, shadows, the main display).
export const monitorWorldPosition = deskToWorld(monitorPosition)
export const monitorWorldYaw = monitorYaw + deskYaw
export const barWorldPosition = deskToWorld(barPosition)
export const lampLightWorldPosition = deskToWorld(lampLightPosition)
export const chairWorldPosition = deskToWorld(chairPosition)

export function offset([x, y, z]: V3, dx: number, dy: number, dz: number): V3 {
  return [x + dx, y + dy, z + dz]
}
