import type { V3 } from './geometry'
import {
  BOOKCASE, FLOOR_Y, backBookcaseX, backBookcaseZ, benchToWorld, floorPlantPosition, labBenchMat, labBenchSize,
  doorCenterX, glassBoardCenterY, glassBoardX, roomFloor, rugPosition, rugSize, sideBookcasePosition,
} from './architecture'
import {
  PIP_DOCK, PIP_DOCK_TIERS, buddyDeskStops, buddyYaw, chairWorldPosition, deskBack, deskFront, deskHeight, deskLeft, deskPieceScale, deskRight,
  deskToWorld, deskYaw, dockPosition, keyboardPosition, coffeePosition, laptopFoot, lampPosition, miniPosition, notebookPosition,
  monitorWorldPosition, roomViewYaw, speakerLeft, speakerRight,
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

export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** A turned rectangle: centre, half its width (along its own x) and depth (along its own z), and its turn. */
export interface Box { x: number; z: number; hw: number; hd: number; yaw: number }
export type Footprint = { name: string } & ({ rect: Rect } | { circle: { x: number; z: number; r: number } } | { box: Box })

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

export interface BuddySurface extends Rect {
  name: string
  y: number
  /** A turned surface: (x, z) must be inside this box too, not just its world rectangle. */
  box?: Box
}
/** What PIP can stand on, highest first where they overlap. */
export const buddySurfaces: readonly BuddySurface[] = [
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
    ['power-supply', [-0.86, -0.2], 0.1],
    ['kapton-tape', [-0.79, 0.0], 0.04],
  ] as const).map(([name, [x, z], r]): Footprint => {
    const [wx, wz] = benchToWorld(x, z)
    return { name, circle: { x: wx, z: wz, r } }
  }),
]

/** The heading that faces the default room view: the way the dock opens, too. */
export const buddyViewYaw = roomViewYaw

/**
 * What PIP does when it reaches a point of interest: it turns to the thing and plays with it for a
 * few seconds. `dock` is home, where it charges.
 */
export type BuddyActivity =
  | 'dock' | 'cv-screen' | 'macbook' | 'robot-arm' | 'pcb-solder' | 'turntable-shelf' | 'whiteboard-wall' | 'rug' | 'door-plant'

export interface BuddyPoi {
  kind: BuddyActivity
  /** What PIP looks at; for door-plant, then `also` (the plant). */
  look?: V3
  also?: V3
}

/** The three parts of the room PIP strolls: the CV desk top, the lab bench top and the floor. */
export type BuddyZone = 'desk' | 'bench' | 'floor'

export interface BuddyStop {
  name: string
  zone: BuddyZone
  at: V3
  /** The heading PIP takes while it waits here; the room view otherwise. */
  yaw?: number
  /** A point of interest: a stroll's destination, with something to do there. */
  poi?: BuddyPoi
}

function stop(name: string, x: number, z: number, level: number, yaw?: number, poi?: BuddyPoi): BuddyStop {
  // At a point of interest PIP faces what it came for.
  const face = poi?.look ? Math.atan2(poi.look[0] - x, poi.look[2] - z) : yaw
  const zone: BuddyZone = level < 0.5 ? 'floor' : x > (cvDeskRect.x1 + benchRect.x0) / 2 ? 'bench' : 'desk'
  return { name, zone, at: [x, surfaceBelow(x, z, level), z], yaw: face, poi }
}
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
  stop('macbook', -3.0, -0.08, deskHeight, undefined, { kind: 'macbook', look: [...deskToWorld(laptopFoot)].map((v, i) => (i === 1 ? deskHeight + 0.12 : v)) as V3 }),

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
  // By the protractor at the mat's near edge, looking at the green board, then
  // round at the robot arm's gripper.
  stop('bench-middle', ...benchToWorld(0.3, 0.3), bench, undefined, {
    kind: 'pcb-solder', look: onBench(-0.02, -0.08, 0.03), also: onBench(0.56, 0.05, 0.16),
  }),
  stop('bench-solder', ...benchToWorld(-0.95, 0.25), bench, undefined, { kind: 'pcb-solder', look: onBench(-0.51, 0.21, 0.1) }),
]
export const buddyStops: readonly BuddyStop[] = stopList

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
  walk('mac-studio', 'cv-screen'),
  // Down and up between the CV desk and the floor.
  jump('desk-front', 'aisle-south'), jump('cv-screen', 'aisle-desk'), jump('macbook', 'aisle-middle'),
  // The floor.
  walk('aisle-south', 'glass-board'), walk('aisle-south', 'aisle-desk'), walk('aisle-desk', 'aisle-bench'),
  walk('aisle-bench', 'aisle-east'), walk('aisle-east', 'aisle-middle'), walk('aisle-middle', 'aisle-north'),
  walk('aisle-north', 'north-west'), walk('aisle-north', 'bookcase'), walk('north-west', 'bookcase'),
  walk('north-west', 'behind-cart'), walk('behind-cart', 'north-east'), walk('north-east', 'rug-north'),
  walk('glass-board', 'bench-south'), walk('glass-board', 'plant-west'), walk('bench-south', 'plant-west'),
  walk('plant-west', 'plant-east'), walk('plant-east', 'door'), walk('plant-east', 'rug-south'),
  walk('door', 'rug-south'), walk('door', 'open-floor'),
  walk('rug-south', 'rug-west'), walk('rug-south', 'rug-middle'), walk('rug-south', 'open-floor'),
  walk('rug-west', 'rug-middle'), walk('rug-west', 'rug-bench'), walk('rug-middle', 'open-floor'),
  walk('rug-middle', 'rug-north'), walk('rug-bench', 'rug-north'),
  // Up and down between the floor and the lab bench.
  jump('bench-south', 'bench-end'), jump('aisle-bench', 'bench-west'), jump('rug-south', 'robot-arm'),
  jump('rug-west', 'bench-middle'), jump('rug-bench', 'bench-solder'),
  // The lab bench.
  // Round the arm's base and along the mat's near edge; the space between the lamp and the arm
  // (the parts tray, under the gripper) is not walked through.
  walk('bench-end', 'bench-west'), walk('bench-end', 'robot-arm'), walk('robot-arm', 'bench-east'), walk('bench-east', 'bench-middle'),
]
