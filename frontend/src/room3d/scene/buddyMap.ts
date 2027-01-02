import type { BuddyMoveId } from '../../pip/body/buddyMoves'
import type { V3 } from './geometry'
import {
  BOOKCASE, FLOOR_Y, WALL_H, backBookcaseX, backBookcaseZ, benchToWorld, bookcaseScale, floorPlantPosition, guitarPosition, labBenchMat, labBenchSize, ROBOT_BENCH_SPOT, TRAY_ASIDE,
  doorCenterX, glassBoardCenterY, glassBoardX, roomFloor, roomFloorCenter, rugPosition, rugSize, sideBookcasePosition, wallRack,
} from './architecture'
import { shelfLevels } from './props/library'
import {
  PIP_DOCK, PIP_DOCK_TIERS, buddyDeskStops, buddyYaw, chairWorldPosition, deskBack, deskFront, deskHeight, deskLeft, deskPieceScale, deskRight,
  deskToWorld, deskYaw, dockPosition, keyboardPosition, coffeePosition, laptopFoot, lampPosition, miniPosition, monitorPosition, notebookPosition,
  monitorWorldPosition, riserLeft, riserRight, roomViewYaw, speakerLeft, speakerRight,
} from './workstationLayout'

/**
 * Where PIP may go in 01 / lab, in world metres: the surfaces it stands on, the stops it strolls
 * between, the paths that join them (walked, or jumped from one surface to another) and the
 * footprints of what stands in its way. The room's floor runs x -3.725 → 1.075, z -2.82 → 1.98.
 */

/** PIP's footprint: half its 0.244 m arm span, rounded up. */
export const PIP_RADIUS = 0.125
/**
 * Daylight PIP keeps between itself and walls, open floor edges and furniture on the floor: 7 cm,
 * so it fits the two narrow floor passages (east of the chair, between the plant and the bench).
 */
export const PIP_CLEARANCE = 0.07

interface Rect { x0: number; x1: number; z0: number; z1: number }
/** A turned rectangle: centre, half its width (along its own x) and depth (along its own z), and its turn. */
interface Box { x: number; z: number; hw: number; hd: number; yaw: number }
type Footprint = { name: string } & ({ rect: Rect } | { circle: { x: number; z: number; r: number } } | { box: Box })

/** (x, z) in a box's own frame: x across it, z out of its front. */
export function inBox(b: Box, x: number, z: number): [number, number] {
  const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw)
  return [dx * c - dz * s, dx * s + dz * c]
}

/** The world rectangle around a box. */
function rectAroundBox(b: Box): Rect {
  const c = Math.abs(Math.cos(b.yaw)), s = Math.abs(Math.sin(b.yaw))
  const hx = b.hw * c + b.hd * s, hz = b.hw * s + b.hd * c
  return { x0: b.x - hx, x1: b.x + hx, z0: b.z - hz, z1: b.z + hz }
}

function rectAround([x, , z]: V3 | readonly [number, number, number], hx: number, hz: number): Rect {
  return { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz }
}
function rectOf(a: V3, b: V3): Rect {
  return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[2], b[2]), z1: Math.max(a[2], b[2]) }
}

const cvDeskRect = rectOf(deskToWorld([deskLeft, 0, deskBack]), deskToWorld([deskRight, 0, deskFront]))
const [benchEndA, benchEndB] = [benchToWorld(-labBenchSize.length / 2, -labBenchSize.depth / 2), benchToWorld(labBenchSize.length / 2, labBenchSize.depth / 2)]
const benchRect = rectOf([benchEndA[0], 0, benchEndA[1]], [benchEndB[0], 0, benchEndB[1]])
const [matEndA, matEndB] = [
  benchToWorld(labBenchMat.x - labBenchMat.length / 2, labBenchMat.z - labBenchMat.depth / 2),
  benchToWorld(labBenchMat.x + labBenchMat.length / 2, labBenchMat.z + labBenchMat.depth / 2),
]
const benchMatRect = rectOf([matEndA[0], 0, matEndA[1]], [matEndB[0], 0, matEndB[1]])
const rugRect = rectAround(rugPosition, rugSize.width / 2, rugSize.depth / 2)

const [dockX, , dockZ] = deskToWorld(dockPosition)
/** The charging dock on the CV desk, in the world: its whole footprint, the walnut foot and all. */
export const dockBox: Box = { x: dockX, z: dockZ, hw: PIP_DOCK.width / 2, hd: PIP_DOCK.depth / 2, yaw: roomViewYaw }

/** Real-world shelf top heights (metres) for the two bookcases and the wall rack. */
const SHELF_HEIGHTS = {
  sideLower: (shelfLevels[0] + 0.03) * bookcaseScale,
  sideUpper: (shelfLevels[2] + 0.03) * bookcaseScale,
  backMid: (shelfLevels[1] + 0.03) * bookcaseScale,
  wall: wallRack.shelf.top,
} as const

const sideShelfRect: Rect = {
  x0: roomFloor.x0,
  x1: sideBookcasePosition[0] + 0.245,
  z0: sideBookcasePosition[2] - BOOKCASE.width / 2,
  z1: sideBookcasePosition[2] + BOOKCASE.width / 2,
}
const backShelfRect: Rect = {
  x0: backBookcaseX - BOOKCASE.width / 2,
  x1: backBookcaseX + BOOKCASE.width / 2,
  z0: roomFloor.z0,
  z1: backBookcaseZ + 0.245,
}
const wallShelfRect: Rect = {
  x0: wallRack.x - wallRack.width / 2,
  x1: wallRack.x + wallRack.width / 2,
  z0: wallRack.face,
  z1: wallRack.face + wallRack.shelf.depth,
}

interface BuddySurface extends Rect {
  name: string
  y: number
  /** A turned surface: (x, z) must be inside this box too, not just its world rectangle. */
  box?: Box
}
/** What PIP can stand on, highest first where they overlap. */
export const buddySurfaces: readonly BuddySurface[] = [
  // Shelves: wall-rack shelf, left bookcase Porsche & turntable shelves, back bookcase middle shelf.
  { name: 'wall-shelf', y: SHELF_HEIGHTS.wall, ...wallShelfRect },
  { name: 'side-shelf-upper', y: SHELF_HEIGHTS.sideUpper, ...sideShelfRect },
  { name: 'back-shelf', y: SHELF_HEIGHTS.backMid, ...backShelfRect },
  // The dock's tiers: the plinth's top step with the charging disc, 1.9 cm over the desk top, its
  // bottom step and the walnut foot. PIP steps down them on the way out.
  ...PIP_DOCK_TIERS.map(({ name, top, hw, hd }) => {
    const box: Box = { ...dockBox, hw, hd }
    return { name, y: deskHeight + top, ...rectAroundBox(box), box }
  }),
  { name: 'cv-desk', y: deskHeight, ...cvDeskRect },
  // The ESD mat on the bench, 3.5 mm proud of the walnut: PIP steps up onto it.
  { name: 'lab-mat', y: labBenchSize.height + labBenchMat.thickness, ...benchMatRect },
  { name: 'lab-bench', y: labBenchSize.height, ...benchRect },
  { name: 'side-shelf-lower', y: SHELF_HEIGHTS.sideLower, ...sideShelfRect },
  { name: 'rug', y: rugPosition[1] + rugSize.thickness / 2, ...rugRect },
  { name: 'floor', y: FLOOR_Y, ...roomFloor },
]

/** Whether (x, z) is on a surface, `inset` metres in from its edges. */
export function onSurface(s: BuddySurface, x: number, z: number, inset = 0): boolean {
  if (s.box) {
    const [u, v] = inBox(s.box, x, z)
    return Math.abs(u) <= s.box.hw - inset && Math.abs(v) <= s.box.hd - inset
  }
  return x >= s.x0 + inset && x <= s.x1 - inset && z >= s.z0 + inset && z <= s.z1 - inset
}

/** The height of the highest surface under (x, z) that is no higher than `below` (+2 cm). */
export function surfaceBelow(x: number, z: number, below = Infinity): number {
  let best = -Infinity
  for (const s of buddySurfaces) {
    if (onSurface(s, x, z) && s.y <= below + 0.02 && s.y > best) best = s.y
  }
  return best === -Infinity ? FLOOR_Y : best
}

// The tool cart stands square to the bench's left end (labGear): 0.36 × 0.48 m, measured generously.
const [cartX, cartZ] = benchToWorld(-labBenchSize.length / 2 - 0.24, 0)
// At PIP's height (0.22 m), measured from the bought models: the snake plant is its pot (its
// leaves, 0.49 m across, fan out above PIP's head) and the office chair its five-star base (its
// arms, 0.72 m across, are higher still).
const PLANT_RADIUS = 0.15
const CHAIR_RADIUS = 0.35

/** Everything standing on the floor that PIP walks around. Jumps cross only the two surfaces they join. */
export const floorObstacles: readonly Footprint[] = [
  { name: 'cv-desk', rect: cvDeskRect },
  { name: 'lab-bench', rect: benchRect },
  { name: 'chair', circle: { x: chairWorldPosition[0], z: chairWorldPosition[2], r: CHAIR_RADIUS } },
  { name: 'snake-plant', circle: { x: floorPlantPosition[0], z: floorPlantPosition[2], r: PLANT_RADIUS } },
  { name: 'left-bookcase', rect: { x0: roomFloor.x0, x1: sideBookcasePosition[0] + 0.245, z0: sideBookcasePosition[2] - BOOKCASE.width / 2, z1: sideBookcasePosition[2] + BOOKCASE.width / 2 } },
  { name: 'back-bookcase', rect: { x0: backBookcaseX - BOOKCASE.width / 2, x1: backBookcaseX + BOOKCASE.width / 2, z0: roomFloor.z0, z1: backBookcaseZ + 0.245 } },
  { name: 'guitar', rect: rectAround(guitarPosition, 0.22, 0.16) },
  { name: 'tool-cart', rect: rectAround([cartX, 0, cartZ], 0.24, 0.24) },
]

const K = deskPieceScale
const w = deskToWorld
/** What stands on the two table tops, generously: PIP's stops keep its footprint clear of these. */
export const topObstacles: readonly Footprint[] = [
  // The dock: PIP goes in and out only through its open front, along its middle (buddyMap's
  // home ─ dock-door path); the walk in and out is checked against its back lip, mesh by mesh.
  { name: 'pip-dock', box: dockBox },
  { name: 'mac-studio', rect: rectAround(w(miniPosition), (0.304 * K) / 2, (0.304 * K) / 2) },
  // The walnut riser under the display, as deep as it is built (workstation.ts).
  { name: 'riser', rect: rectOf(w([riserLeft, 0, monitorPosition[2] - 0.175]), w([riserRight, 0, monitorPosition[2] + 0.105])) },
  { name: 'speaker-right', rect: rectAround(w(speakerRight), 0.1, 0.1) },
  { name: 'speaker-left', rect: rectAround(w(speakerLeft), 0.1, 0.1) },
  // The keys and the mouse: the pad under them is flat cloth.
  { name: 'keyboard', rect: rectAround(w(keyboardPosition), 0.09, 0.34) },
  { name: 'mouse', rect: rectAround(w([keyboardPosition[0] + 0.62 * K, 0, keyboardPosition[2]]), 0.1, 0.07) },
  { name: 'coffee', circle: { x: w(coffeePosition)[0], z: w(coffeePosition)[2], r: 0.06 } },
  { name: 'macbook', rect: rectAround(w(laptopFoot), 0.16, 0.21) },
  { name: 'notebook', rect: rectAround(w(notebookPosition), 0.15, 0.15) },
  { name: 'desk-lamp', circle: { x: w(lampPosition)[0], z: w(lampPosition)[2], r: 0.13 } },
  // The bench, bench-local layout from labGear: arm (0.48 m tall, its base ~0.3 m), iron, meter,
  // boards, notebook and the lamp on the far edge.
  ...([
    ['robot-arm', [0.82, 0.05], 0.16],
    ['soldering-station', [-0.51, 0.21], 0.17],
    ['multimeter', [0.3, -0.26], 0.14],
    ['breadboards', [-0.38, -0.07], 0.14],
    ['pcb', [-0.02, -0.08], 0.11],
    ['bench-notebook', [-0.3, -0.29], 0.15],
    ['bench-lamp', [-0.1, 0.22], 0.13],
    // The small accessories (labGear's BENCH_ACCESSORIES): the solder reel and the parts tray on
    // the mat; the power supply and the Kapton tape on the walnut at the left end.
    ['solder-spool', [-0.575, -0.035], 0.08],
    ['parts-tray', [0.44, 0.05], 0.115],
    // The visitor's robot stands where the tray was, and the tray is pushed aside for it.
    ['my-robot', [ROBOT_BENCH_SPOT.x, ROBOT_BENCH_SPOT.z], 0.1],
    ['parts-tray-aside', [TRAY_ASIDE.x, TRAY_ASIDE.z], 0.115],
    ['power-supply', [-0.86, -0.2], 0.1],
    ['kapton-tape', [-0.79, 0.0], 0.04],
  ] as const).map(([name, [x, z], r]): Footprint => {
    const [wx, wz] = benchToWorld(x, z)
    return { name, circle: { x: wx, z: wz, r } }
  }),
]

/** What stands on the shelves: checked only at each shelf's own surface so stacked shelves don't block each other. */
export const shelfObstacles: readonly (Footprint & { surface: string })[] = [
  { surface: 'wall-shelf', name: 'oscilloscope', rect: rectAround([wallRack.x + wallRack.scope.x, 0, wallRack.face + 0.11], 0.15, 0.1) },
  { surface: 'wall-shelf', name: 'bench-psu', rect: rectAround([wallRack.x + 0.2, 0, wallRack.face + 0.1], 0.08, 0.085) },
  { surface: 'side-shelf-lower', name: 'turntable-deck', rect: rectAround([sideBookcasePosition[0] + 0.04, 0, sideBookcasePosition[2]], 0.11, 0.12) },
  { surface: 'side-shelf-upper', name: 'porsche-car', rect: rectAround([sideBookcasePosition[0] + 0.04, 0, sideBookcasePosition[2]], 0.11, 0.12) },
  { surface: 'back-shelf', name: 'jersey-frame', rect: { x0: backBookcaseX - 0.12, x1: backBookcaseX + 0.12, z0: roomFloor.z0, z1: roomFloor.z0 + 0.14 } },
]

/** The heading that faces the default room view: the way the dock opens, too. */
export const buddyViewYaw = roomViewYaw

/**
 * What PIP does when it reaches a point of interest: it turns to the thing and plays with it for a
 * few seconds. `dock` is home, where it charges.
 */
export type BuddyActivity =
  | 'dock' | 'cv-screen' | 'macbook' | 'robot-arm' | 'pcb-solder' | 'turntable-shelf' | 'whiteboard-wall' | 'rug' | 'door-plant'

interface BuddyPoi {
  kind: BuddyActivity
  /** What PIP looks at; for door-plant, then `also` (the plant). */
  look?: V3
  also?: V3
}

/** The four levels of the room PIP strolls: the CV desk top, the lab bench top, the shelves, and the floor. */
export type BuddyZone = 'desk' | 'bench' | 'floor' | 'shelf'

export interface BuddyStop {
  name: string
  zone: BuddyZone
  at: V3
  /** The heading PIP takes while it waits here; the room view otherwise. */
  yaw?: number
  /** A point of interest: a stroll's destination, with something to do there. */
  poi?: BuddyPoi
  /** The moves that go with what stands here. PIP's feelings still have the last word. */
  moves?: readonly BuddyMoveId[]
}

function stop(name: string, x: number, z: number, level: number, yaw?: number, poi?: BuddyPoi, zoneOverride?: BuddyZone): BuddyStop {
  // At a point of interest PIP faces what it came for.
  const face = poi?.look ? Math.atan2(poi.look[0] - x, poi.look[2] - z) : yaw
  const zone: BuddyZone = zoneOverride ?? (level < 0.5 ? 'floor' : x > (cvDeskRect.x1 + benchRect.x0) / 2 ? 'bench' : 'desk')
  return { name, zone, at: [x, surfaceBelow(x, z, level), z], yaw: face, poi }
}
const shelfStop = (name: string, x: number, z: number, level: number, yaw?: number, poi?: BuddyPoi) =>
  stop(name, x, z, level, yaw, poi, 'shelf')
const desk = (name: string, local: V3, yaw?: number, poi?: BuddyPoi) => {
  const [x, , z] = deskToWorld(local)
  return stop(name, x, z, deskHeight, yaw, poi)
}
const bench = labBenchSize.height
const onBench = (x: number, z: number, h: number): V3 => {
  const [wx, wz] = benchToWorld(x, z)
  return [wx, bench + h, wz]
}

/**
 * The stops, home first: three levels joined by eight jumps (┆), each level a graph with more than
 * one way round. Points of interest are starred.
 *
 *   CV desk     *home ─ dock-door ─ desk-front ─ mac-studio ─ *cv-screen          *macbook
 *                           └─────────────────────┘                ┆                  ┆
 *                                       ┆ (desk-front)             ┆                  ┆
 *   floor       aisle-south ─────────── aisle-desk ─────── aisle-bench ─ aisle-east ─ aisle-middle ─ aisle-north ─ north-west ─ *bookcase
 *                 │                                            ┆                                       └───────────┘  │
 *               *glass-board ─ bench-south ─ plant-west          ┆                                                  behind-cart
 *                 └───────────────────┴─────────┘ │              ┆                                                      │
 *                                     plant-east ─ *door         ┆                                                  north-east
 *                                          └── rug-south ──┴── open-floor                                               │
 *                                               │    └─ *rug-middle ─┘─ rug-north ──────────────────────────────────────┘
 *                                           rug-west ──┘            └─ rug-bench ──┘
 *                                               ┆                        ┆
 *   lab bench   bench-west ─ bench-end ─ *robot-arm ─ bench-east ─ *bench-middle   *bench-solder
 *               (jumps: bench-end ┆ bench-south, bench-west ┆ aisle-bench, robot-arm ┆ rug-south,
 *                bench-middle ┆ rug-west, bench-solder ┆ rug-bench)
 */
const stopList: BuddyStop[] = [
  desk('home', buddyDeskStops.home, buddyYaw + deskYaw, { kind: 'dock' }),
  // Straight out of the dock's open front: PIP leaves home walking forward and comes back in
  // reversing, so it never turns inside.
  desk('dock-door', buddyDeskStops.doorstep),
  desk('desk-front', buddyDeskStops.front),
  desk('mac-studio', buddyDeskStops.macStudio),
  // In front of the right speaker, the main display half-turned to it; and the free strip between
  // the mug and the MacBook, at the desk's other end, reached only from the floor.
  stop('cv-screen', -3.0, -1.5, deskHeight, undefined, { kind: 'cv-screen', look: monitorWorldPosition }),
  stop('macbook', -3.0, -0.1, deskHeight, undefined, { kind: 'macbook', look: [...deskToWorld(laptopFoot)].map((v, i) => (i === 1 ? deskHeight + 0.12 : v)) as V3 }),

  // The floor, south: the aisle's end under the wall rack, the glass board, the gap between the
  // bench's end and the plant (the two leave a passage at z -2.13), and the door.
  stop('aisle-south', -2.45, -2.15, FLOOR_Y),
  stop('glass-board', -2.0, -2.35, FLOOR_Y, undefined, { kind: 'whiteboard-wall', look: [glassBoardX, glassBoardCenterY, roomFloor.z0] }),
  stop('bench-south', -1.6, -2.25, FLOOR_Y),
  stop('plant-west', -1.45, -2.13, FLOOR_Y),
  stop('plant-east', -0.62, -2.13, FLOOR_Y),
  stop('door', -0.35, -2.2, FLOOR_Y, undefined, {
    kind: 'door-plant', look: [doorCenterX, 1.1, roomFloor.z0], also: [floorPlantPosition[0], 0.45, floorPlantPosition[2]],
  }),
  // Further out from the back bookcase so the jump arc up to shelf 1 clears both shelf 1 and shelf 2's underside.
  stop('back-bookcase-floor', backBookcaseX - 0.135, -1.96, FLOOR_Y),
  // The rug in front of the bench, and the open floor round it.
  stop('rug-south', -0.5, -1.6, FLOOR_Y),
  stop('rug-west', -0.55, -0.95, FLOOR_Y),
  stop('rug-middle', -0.15, -0.7, FLOOR_Y, buddyViewYaw, { kind: 'rug' }),
  stop('open-floor', 0.45, -1.05, FLOOR_Y),
  stop('rug-bench', -0.5, 0.05, FLOOR_Y),
  stop('rug-north', -0.3, 0.3, FLOOR_Y),
  // The north of the room: round the tool cart to the left bookcase and its turntable.
  stop('north-east', -0.4, 1.5, FLOOR_Y),
  stop('behind-cart', -1.3, 1.52, FLOOR_Y),
  stop('north-west', -2.3, 1.5, FLOOR_Y),
  stop('bookcase', -2.75, 1.45, FLOOR_Y, undefined, { kind: 'turntable-shelf', look: [sideBookcasePosition[0], 0.3, sideBookcasePosition[2]] }),
  stop('north-bookcase', -2.96, 1.68, FLOOR_Y),
  // The aisle between the desks: north of the chair, then down its east side (a passage at x -1.94
  // between the chair's base and the bench), then south of it.
  stop('aisle-north', -2.3, 0.4, FLOOR_Y),
  stop('aisle-middle', -2.45, -0.06, FLOOR_Y),
  stop('aisle-east', -1.94, -0.3, FLOOR_Y),
  stop('aisle-bench', -1.94, -1.3, FLOOR_Y),
  stop('aisle-desk', -2.5, -1.45, FLOOR_Y),

  // The lab bench: round the robot arm at its south end, and by the PCB in its middle; its north
  // end, on the bare walnut beside the mat where PIP looks across at the soldering station in the
  // mat's corner, is cut off by the lamp and the boards and reached by a jump.
  stop('bench-end', -1.55, -1.79, bench),
  stop('bench-west', -1.64, -1.3, bench),
  stop('robot-arm', -0.95, -1.77, bench, undefined, { kind: 'robot-arm', look: onBench(0.82, 0.05, 0.4) }),
  stop('bench-east', -0.95, -1.15, bench),
  // By the protractor at the mat's near edge (2 cm further from the parts tray so turning to jump stays clear),
  // looking at the green board, then round at the robot arm's gripper.
  stop('bench-middle', ...benchToWorld(0.28, 0.31), bench, undefined, {
    kind: 'pcb-solder', look: onBench(-0.02, -0.08, 0.03), also: onBench(0.56, 0.05, 0.16),
  }),
  stop('bench-solder', ...benchToWorld(-0.95, 0.25), bench, undefined, { kind: 'pcb-solder', look: onBench(-0.51, 0.21, 0.1) }),

  // Back bookcase middle shelf: clear of the side panels, the framed jersey, and the upper board during the jump.
  // Left bookcase props (turntable, Porsche) are reached from floor stops in front; the wall shelf has no room past the PSU.
  shelfStop('back-shelf-left', backBookcaseX - 0.155, -2.515, SHELF_HEIGHTS.backMid, buddyViewYaw),
  shelfStop('back-shelf-right', backBookcaseX + 0.155, -2.515, SHELF_HEIGHTS.backMid, buddyViewYaw),
  // Nothing to look at here: PIP only comes to show a move (MOVE_STOP).
  desk('desk-stage', buddyDeskStops.stage),
]
export const MOVES_AT: Readonly<Record<string, readonly BuddyMoveId[]>> = {
  // The speakers and the screen with the camera.
  'cv-screen': ['robot_dance', 'hum', 'wiggle', 'look_out'],
  'mac-studio': ['robot_dance', 'scratch_head'],
  macbook: ['clap', 'scratch_head', 'big_stretch'],
  // What is done is clapped for, what is left is scratched at.
  'glass-board': ['clap', 'victory', 'scratch_head', 'slump'],
  'plant-west': ['sneeze', 'peekaboo'],
  'plant-east': ['sneeze', 'kick_pebble'],
  door: ['look_out', 'peekaboo', 'kick_pebble', 'hmph'],
  'rug-middle': ['backflip', 'jumping_jacks', 'twirl', 'stomp'],
  'open-floor': ['backflip', 'jumping_jacks', 'twirl', 'kick_pebble'],
  // The Porsche and the guitar, then the turntable.
  bookcase: ['victory', 'hum', 'toe_circle'],
  'north-bookcase': ['twirl', 'wiggle', 'hum', 'robot_dance'],
  'behind-cart': ['peekaboo', 'hmph'],
  'robot-arm': ['robot_dance', 'clap', 'hmph'],
  // The green board, and the lamp PIP dozes under.
  'bench-middle': ['scratch_head', 'look_out', 'big_stretch', 'slump'],
  'bench-solder': ['sneeze', 'look_out'],
  'back-shelf-left': ['peekaboo', 'look_out'],
  'back-shelf-right': ['look_out', 'big_stretch'],
}
for (const s of stopList) s.moves = MOVES_AT[s.name]
export const buddyStops: readonly BuddyStop[] = stopList

/** How close to a stop PIP counts as being there, passing by included. */
const STOP_REACH = 0.3

/** The stop PIP is at or walking past, standing at `p`; null between stops. */
export function buddyStopNear(p: { x: number; y: number; z: number }): string | null {
  let name: string | null = null
  let best = STOP_REACH
  for (const s of stopList) {
    const d = Math.hypot(p.x - s.at[0], p.y - s.at[1], p.z - s.at[2])
    if (d < best) {
      best = d
      name = s.name
    }
  }
  return name
}

/** Where PIP would come out of hiding unseen: in its dock, on a back shelf, behind the robot arm, or on the floor behind the bench and the chair. */
const REVEAL_SKIP = new Set([
  'home', 'dock-door', 'back-shelf-left', 'back-shelf-right', 'bench-end',
  'glass-board', 'bench-south', 'plant-west', 'aisle-south', 'aisle-desk', 'aisle-bench', 'aisle-east', 'behind-cart',
])

/** Nearest visible walkable stop on PIP's map to a 3D world anchor. */
export function nearestBuddyStop(anchor: readonly [number, number, number]): number {
  let bestIdx = 1
  let bestDist = Infinity
  for (let i = 0; i < stopList.length; i++) {
    const s = stopList[i]
    if (REVEAL_SKIP.has(s.name)) continue
    // Weight vertical gap lightly so tall wall objects (bookshelf, whiteboard, scope) pick the floor or desk stop right in front of them.
    const d = Math.hypot(anchor[0] - s.at[0], (anchor[1] - s.at[1]) * 0.45, anchor[2] - s.at[2])
    if (d < bestDist) {
      bestDist = d
      bestIdx = i
    }
  }
  return bestIdx
}

const at = (name: string) => {
  const i = stopList.findIndex(s => s.name === name)
  if (i < 0) throw new Error(`no stop ${name}`)
  return i
}
/** Home and the dock's doorstep: the only path through the dock's open front. */
export const DOCK_DOOR = at('dock-door')

export type BuddyPathKind = 'walk' | 'jump'
export interface BuddyPath { a: number; b: number; kind: BuddyPathKind }

const walk = (a: string, b: string): BuddyPath => ({ a: at(a), b: at(b), kind: 'walk' })
const jump = (a: string, b: string): BuddyPath => ({ a: at(a), b: at(b), kind: 'jump' })
export const buddyPaths: readonly BuddyPath[] = [
  // The CV desk.
  walk('home', 'dock-door'), walk('dock-door', 'desk-front'), walk('dock-door', 'mac-studio'), walk('desk-front', 'mac-studio'),
  walk('mac-studio', 'cv-screen'), walk('mac-studio', 'desk-stage'),
  // Down and up between the CV desk and the floor.
  jump('desk-front', 'aisle-south'), jump('cv-screen', 'aisle-desk'), jump('macbook', 'aisle-middle'),
  // The floor.
  walk('aisle-south', 'glass-board'), walk('aisle-south', 'aisle-desk'), walk('aisle-desk', 'aisle-bench'),
  walk('aisle-bench', 'aisle-east'), walk('aisle-east', 'aisle-middle'), walk('aisle-middle', 'aisle-north'),
  walk('aisle-north', 'north-west'), walk('aisle-north', 'bookcase'), walk('north-west', 'bookcase'),
  walk('bookcase', 'north-bookcase'), walk('north-west', 'north-bookcase'),
  walk('north-west', 'behind-cart'), walk('behind-cart', 'north-east'), walk('north-east', 'rug-north'),
  walk('glass-board', 'bench-south'), walk('glass-board', 'plant-west'), walk('bench-south', 'plant-west'),
  walk('plant-west', 'plant-east'), walk('plant-east', 'door'), walk('plant-east', 'rug-south'),
  walk('plant-east', 'open-floor'),
  walk('door', 'rug-south'), walk('door', 'open-floor'),
  walk('door', 'back-bookcase-floor'), walk('open-floor', 'back-bookcase-floor'),
  walk('rug-south', 'rug-west'), walk('rug-south', 'rug-middle'), walk('rug-south', 'open-floor'),
  walk('rug-west', 'rug-middle'), walk('rug-west', 'rug-bench'), walk('rug-west', 'open-floor'), walk('rug-west', 'rug-north'),
  walk('rug-middle', 'open-floor'), walk('rug-middle', 'rug-north'), walk('rug-middle', 'rug-bench'),
  walk('rug-bench', 'rug-north'), walk('rug-north', 'open-floor'), walk('north-east', 'open-floor'),
  // Up and down between the floor and the lab bench.
  jump('bench-south', 'bench-end'), jump('aisle-bench', 'bench-west'), jump('rug-south', 'robot-arm'),
  jump('rug-west', 'bench-middle'), jump('rug-bench', 'bench-solder'),
  // The lab bench.
  // Round the arm's base and along the mat's near edge; the space between the lamp and the arm
  // (the parts tray, under the gripper) is not walked through.
  walk('bench-end', 'bench-west'), walk('bench-end', 'robot-arm'), walk('robot-arm', 'bench-east'), walk('bench-east', 'bench-middle'),
  // Up onto and along the back bookcase shelf (left bookcase props launch from floor stops; wall shelf is blocked by its PSU).
  jump('back-bookcase-floor', 'back-shelf-left'), walk('back-shelf-left', 'back-shelf-right'),
]

// ------------------------------------------------------------------ PIP's antics

/**
 * The chair's seat, measured off its model (1.12 m tall): its cushion's top 0.44 m up, its middle
 * 0.12 m ahead of the base's (toward the front edge, off the backrest; there PIP shows past the back
 * from the room view).
 */
export const CHAIR_SEAT = { height: 0.44, forward: 0.12 } as const

/** The seat for the chair standing at (x, z), facing `yaw` (forward = (sin, cos)), the floor under it at `floor`. */
export function chairSeatAt(x: number, z: number, yaw: number, floor = chairWorldPosition[1]): { at: V3; yaw: number } {
  return { at: [x + Math.sin(yaw) * CHAIR_SEAT.forward, floor + CHAIR_SEAT.height, z + Math.cos(yaw) * CHAIR_SEAT.forward], yaw }
}

/** How far from the seat PIP jumps up from (and down to); how far from the base's middle it keeps. */
export const NAP_REACH = 0.45
const CHAIR_BASE = 0.38

/** How far (x, z) is outside a footprint: negative inside it. */
export function gapTo(f: Footprint, x: number, z: number) {
  if ('circle' in f) return Math.hypot(x - f.circle.x, z - f.circle.z) - f.circle.r
  if ('rect' in f) {
    const dx = Math.max(f.rect.x0 - x, 0, x - f.rect.x1), dz = Math.max(f.rect.z0 - z, 0, z - f.rect.z1)
    return dx || dz ? Math.hypot(dx, dz) : -Math.min(x - f.rect.x0, f.rect.x1 - x, z - f.rect.z0, f.rect.z1 - z)
  }
  const [u, v] = inBox(f.box, x, z)
  const du = Math.abs(u) - f.box.hw, dv = Math.abs(v) - f.box.hd
  return du > 0 || dv > 0 ? Math.hypot(Math.max(du, 0), Math.max(dv, 0)) : Math.max(du, dv)
}

/**
 * Where PIP jumps onto the seat from, coming from `from` (a stop): beside the seat on the side
 * nearer the stop, else ahead of it, else on its far side; never from behind (over its back). It
 * takes the first that is open floor (nothing over it: not under the desk or the bench), clear of
 * what stands on the floor, and that PIP can walk straight to from `from` without crossing the
 * chair's base or anything else. Null if there is none.
 */
export function napSpot(seat: { at: V3; yaw: number }, from: V3): V3 | null {
  const [sx, sy, sz] = seat.at
  const fx = Math.sin(seat.yaw), fz = Math.cos(seat.yaw)
  const cx = sx - fx * CHAIR_SEAT.forward, cz = sz - fz * CHAIR_SEAT.forward
  let ux = fz, uz = -fx
  if ((from[0] - sx) * ux + (from[2] - sz) * uz < 0) {
    ux = -ux
    uz = -uz
  }
  const others = floorObstacles.filter(f => f.name !== 'chair')
  const clear = (x: number, z: number) => surfaceBelow(x, z) < 0.3 && others.every(f => gapTo(f, x, z) > PIP_CLEARANCE)
  for (const [dx, dz] of [[ux, uz], [fx, fz], [-ux, -uz]]) {
    const x = sx + dx * NAP_REACH, z = sz + dz * NAP_REACH
    let ok = clear(x, z)
    // The walk there, every 2 cm.
    const steps = Math.ceil(Math.hypot(x - from[0], z - from[2]) / 0.02)
    for (let i = 0; ok && i <= steps; i++) {
      const px = from[0] + ((x - from[0]) * i) / steps, pz = from[2] + ((z - from[2]) * i) / steps
      ok = Math.hypot(px - cx, pz - cz) >= CHAIR_BASE && others.every(f => gapTo(f, px, pz) > PIP_CLEARANCE)
    }
    if (ok) return [x, surfaceBelow(x, z, sy - 0.05), z]
  }
  return null
}

/** Whether (x, z) is a safe walking point on `zone` (inside edges and clear of all obstacles). */
export function isWalkClear(x: number, z: number, zone: BuddyZone, y?: number): boolean {
  if (zone === 'floor') {
    const need = PIP_RADIUS + PIP_CLEARANCE
    if (x < roomFloor.x0 + need || x > roomFloor.x1 - need || z < roomFloor.z0 + need || z > roomFloor.z1 - need) {
      return false
    }
    return floorObstacles.every(f => gapTo(f, x, z) >= need)
  }
  if (zone === 'shelf') {
    const shelf = buddySurfaces
      .filter(s => ['wall-shelf', 'side-shelf-lower', 'side-shelf-upper', 'back-shelf'].includes(s.name))
      .find(s => (y === undefined || Math.abs(s.y - y) < 0.05) && onSurface(s, x, z, s.name === 'wall-shelf' ? 0.075 : 0.095))
    if (!shelf) return false
    return shelfObstacles.filter(o => o.surface === shelf.name).every(o => gapTo(o, x, z) >= PIP_RADIUS)
  }
  const surf = buddySurfaces.find(s => s.name === (zone === 'desk' ? 'cv-desk' : 'lab-bench'))
  if (!surf || !onSurface(surf, x, z, PIP_RADIUS)) return false
  return topObstacles.every(f => gapTo(f, x, z) >= PIP_RADIUS)
}

/** Vertical headroom (metres above PIP's feet) required for leaps and overhead moves. */
export const MOVE_HEADROOM = 0.65
/** Extra horizontal ring checked around PIP when a move needs free space (twirl, backflip, etc.). */
const MOVE_SPACE_RING = 0.045

/** Bookcase boards (underside heights) so headroom checks catch shelves directly above PIP. */
const overheadShelves: readonly (Rect & { bottom: number })[] = [
  ...[0, 2, 3, 4, 5].map(i => ({ ...sideShelfRect, bottom: (shelfLevels[i] - 0.03) * bookcaseScale })),
  ...[0, 1, 2, 3, 4, 5].map(i => ({ ...backShelfRect, bottom: (shelfLevels[i] - 0.03) * bookcaseScale })),
]

/** Vertical clearance (metres) from `y` to the lowest shelf or surface directly above PIP at (x, z). */
export function overheadClearance(x: number, y: number, z: number): number {
  let ceiling = WALL_H
  const pad = PIP_RADIUS
  for (const s of buddySurfaces) {
    if (s.y <= y + 0.05) continue
    if (onSurface(s, x, z, -pad)) {
      ceiling = Math.min(ceiling, s.y - 0.04)
    }
  }
  for (const b of overheadShelves) {
    if (b.bottom <= y + 0.05) continue
    if (x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad) {
      ceiling = Math.min(ceiling, b.bottom)
    }
  }
  return Math.max(0, ceiling - y)
}

/**
 * Whether PIP standing at (x, y, z) on `zone` has enough free space and/or overhead headroom
 * for roomy moves (`backflip`, `jumping_jacks`, `twirl`, `victory`).
 */
export function hasMoveRoom(
  x: number,
  y: number,
  z: number,
  zone: BuddyZone,
  opts?: {
    needsSpace?: boolean
    needsHeadroom?: boolean
    isWalkClear?: (x: number, z: number, zone: BuddyZone, y?: number) => boolean
  },
): boolean {
  if (opts?.needsHeadroom && overheadClearance(x, y, z) < MOVE_HEADROOM) return false
  if (opts?.needsSpace) {
    if (zone === 'shelf') return false
    const check = opts.isWalkClear ?? isWalkClear
    if (!check(x, z, zone, y)) return false
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      if (!check(x + Math.cos(a) * MOVE_SPACE_RING, z + Math.sin(a) * MOVE_SPACE_RING, zone, y)) {
        return false
      }
    }
  }
  return true
}

/**
 * Where PIP goes to show a move its dock is too narrow for: room for every one of them, near the dock,
 * and in plain view (the floor stops close by are hidden behind the bench).
 */
export const MOVE_STOP = at('desk-stage')

/** The floor stops by the chair (in any of its poses): on a stroll there, now and then, PIP takes a nap on it. */
export const NAP_STOPS: readonly number[] = ['aisle-east', 'aisle-middle', 'aisle-desk', 'aisle-bench'].map(at)
/** The one beside the chair. */
export const NAP_STOP = at('aisle-east')

/**
 * The shock: from the CV desk's front stop PIP goes to the desk's corner under the wall rack, leaps,
 * catches the shelf's front edge (its hands just over it, its front 5 mm off it) and touches the
 * blue probe's live jack on the scope; flung off, it comes down on its back on the desk a little
 * further out. All on the desk's top, clear of the dock.
 */
const shelfEdge = wallRack.face + wallRack.shelf.depth
const jackX = wallRack.x + wallRack.scope.x + wallRack.scope.jacks[1]
export const BUDDY_ZAP = {
  stop: at('desk-front'),
  spot: [-3.1, deskHeight, -2.38] as V3,
  grab: [jackX, wallRack.shelf.top - 0.15, shelfEdge + 0.07] as V3,
  contact: [jackX, wallRack.shelf.top + wallRack.scope.jackY, wallRack.face + wallRack.scope.jackZ] as V3,
  land: [-3.04, deskHeight, -2.3] as V3,
} as const

// ------------------------------------------------------------------ hiding behind furniture

/** The room objects PIP can run behind and peek out from. Not the window blind: nothing on the desk under it leaves PIP room to stand. */
export type BuddyHideKind = 'shelf' | 'chair' | 'plant'
export const HIDE_KINDS: readonly BuddyHideKind[] = ['shelf', 'chair', 'plant']

export interface BuddyHideSpot {
  kind: BuddyHideKind
  /** Nearest graph stop PIP runs to before tucking behind the object. */
  stop: number
  /** Where PIP crouches behind the object (clear of solid furniture cores, on a real surface). */
  at: V3
  /** Small lateral offset (world metres) PIP leans toward when peeking its head out. */
  peekOffset: V3
  /** The object hiding PIP (in world space). */
  cover: V3
  /** Direction PIP faces while peeking out toward the visitor. */
  peekYaw: number
}

/**
 * True when (x, z) is in the open centre of the room/screen (around the middle rug & central bench
 * area). PIP must never pick a hiding spot here.
 */
export function isInRoomCenter(atPos: V3): boolean {
  const dx = atPos[0] - roomFloorCenter[0]
  const dz = atPos[2] - roomFloorCenter[2]
  return Math.hypot(dx, dz) < 0.9
}

const STATIC_HIDE_SPOTS: Record<Exclude<BuddyHideKind, 'chair'>, BuddyHideSpot> = {
  // Behind the left bookcase's far north-west corner, away from screen centre.
  shelf: {
    kind: 'shelf',
    stop: at('bookcase'),
    at: [-3.09, surfaceBelow(-3.09, 1.73, FLOOR_Y), 1.73],
    peekOffset: [0.065, 0, -0.055],
    cover: [sideBookcasePosition[0], 0.5, sideBookcasePosition[2]],
    peekYaw: buddyViewYaw,
  },
  // Tucked behind the snake plant's leafy canopy on the back wall.
  plant: {
    kind: 'plant',
    stop: at('plant-west'),
    at: [-1.29, surfaceBelow(-1.29, -2.56, FLOOR_Y), -2.56],
    peekOffset: [0.045, 0, 0.065],
    cover: [floorPlantPosition[0], 0.45, floorPlantPosition[2]],
    peekYaw: buddyViewYaw,
  },
}

/** Computes a safe hiding spot directly behind the office chair relative to the default camera. */
function hideSpotBehindChair(chairSeat?: { at: V3; yaw: number } | null): BuddyHideSpot {
  const cx = chairSeat ? chairSeat.at[0] - Math.sin(chairSeat.yaw) * CHAIR_SEAT.forward : chairWorldPosition[0]
  const cz = chairSeat ? chairSeat.at[2] - Math.cos(chairSeat.yaw) * CHAIR_SEAT.forward : chairWorldPosition[2]
  // Camera looks from (+8.8, +10.8): hide on the (-x, -z) far side of the chair, clamped clear of desk & bench.
  const camLen = Math.hypot(8.8, 10.8)
  const bx = -8.8 / camLen, bz = -10.8 / camLen
  const candidates: [number, number][] = [
    [cx + bx * 0.52, cz + bz * 0.52],
    [cx - 0.16, cz - 0.49],
    [cx + 0.14, cz - 0.50],
    [-2.50, -1.45],
  ]
  const others = floorObstacles.filter(f => f.name !== 'chair')
  let chosen: [number, number] = [-2.50, -1.45]
  for (const [x, z] of candidates) {
    const ok =
      x >= roomFloor.x0 + PIP_RADIUS + PIP_CLEARANCE &&
      x <= roomFloor.x1 - PIP_RADIUS - PIP_CLEARANCE &&
      z >= roomFloor.z0 + PIP_RADIUS + PIP_CLEARANCE &&
      z <= roomFloor.z1 - PIP_RADIUS - PIP_CLEARANCE &&
      surfaceBelow(x, z) < 0.3 &&
      Math.hypot(x - cx, z - cz) >= CHAIR_RADIUS + PIP_RADIUS - 0.01 &&
      others.every(f => gapTo(f, x, z) >= PIP_RADIUS + PIP_CLEARANCE) &&
      !isInRoomCenter([x, FLOOR_Y, z])
    if (ok) {
      chosen = [x, z]
      break
    }
  }
  return {
    kind: 'chair',
    stop: at('aisle-desk'),
    at: [chosen[0], surfaceBelow(chosen[0], chosen[1], FLOOR_Y), chosen[1]],
    peekOffset: [0.06, 0, 0.055],
    cover: [cx, 0.45, cz],
    peekYaw: buddyViewYaw,
  }
}

/** Returns the hiding spot behind `kind` (shelf, chair or plant). */
export function hideSpotFor(kind: BuddyHideKind, chairSeat?: { at: V3; yaw: number } | null): BuddyHideSpot {
  return kind === 'chair' ? hideSpotBehindChair(chairSeat) : STATIC_HIDE_SPOTS[kind]
}

/** Picks a hiding spot behind an object, avoiding `avoid` and never choosing the centre of the room. */
export function pickHideSpot(
  rand: () => number,
  chairSeat?: { at: V3; yaw: number } | null,
  avoid?: BuddyHideKind | null,
): BuddyHideSpot {
  const pool = HIDE_KINDS.filter(k => k !== avoid)
  const kind = pool[Math.floor(rand() * pool.length)] ?? 'plant'
  return hideSpotFor(kind, chairSeat)
}

// ------------------------------------------------------------------ interactive room props

/** The six room props with dedicated PIP reactions. */
export type BuddyPropKind = 'turntable' | 'speakers' | 'lamp' | 'plant' | 'porsche' | 'guitar'
export const BUDDY_PROP_KINDS: readonly BuddyPropKind[] = ['turntable', 'speakers', 'lamp', 'plant', 'porsche', 'guitar']

export interface BuddyPropSpec {
  kind: BuddyPropKind
  /** Graph stop PIP approaches before starting the prop interaction. */
  stop: number
  /** Optional perch position on the prop itself (e.g. vinyl platter or Porsche roof). */
  perch?: V3
  /** World point PIP faces during the interaction. */
  lookAt: V3
  /** Duration of the reaction in seconds. */
  duration: number
}

const speakerRightWorld = deskToWorld(speakerRight)
const benchLampWorld = benchToWorld(-0.1, 0.22)

export const BUDDY_PROPS: Record<BuddyPropKind, BuddyPropSpec> = {
  turntable: {
    kind: 'turntable',
    stop: at('north-bookcase'),
    // Front half of the vinyl record (centre x -3.4565, z 1.562, top y 0.589), clear of the open dust cover and tonearm.
    perch: [-3.345, 0.589, 1.585],
    lookAt: [-3.4565, 0.589, 1.562],
    duration: 7.2,
  },
  speakers: {
    kind: 'speakers',
    stop: at('cv-screen'),
    lookAt: [speakerRightWorld[0], deskHeight + 0.14, speakerRightWorld[2]],
    duration: 4.8,
  },
  lamp: {
    kind: 'lamp',
    stop: at('bench-middle'),
    lookAt: [benchLampWorld[0], bench + 0.22, benchLampWorld[1]],
    duration: 5.5,
  },
  plant: {
    kind: 'plant',
    stop: at('plant-west'),
    lookAt: [floorPlantPosition[0], 0.45, floorPlantPosition[2]],
    duration: 8.0,
  },
  porsche: {
    kind: 'porsche',
    stop: at('bookcase'),
    // Front bonnet of the 911 (z 1.39, y 1.242) so seated PIP stays well under the upper board ceiling (y 1.448).
    perch: [-3.42, 1.242, 1.39],
    lookAt: [-2.7, 1.24, 1.85],
    duration: 6.2,
  },
  guitar: {
    kind: 'guitar',
    stop: at('bookcase'),
    lookAt: [guitarPosition[0], 0.55, guitarPosition[2]],
    duration: 1.5,
  },
}
