import * as T from 'three'
import { floorboards, shadowMap, texture, wallPlasterTextures } from './props/artwork'
import { picture, type V3 } from './geometry'
import { Interior, halfPi, walnut } from './interior'
import { doorLeaf } from './props/door'
import { windowBlind } from './roomEffects'
import { paintView } from './props/sideWindow'
import {
  CV_DESK, chairWorldPosition, deskBack, deskFront, deskLeft, deskRight, deskToWorld, deskYaw,
} from './workstationLayout'
import type { Daypart } from './lighting'

// Real metres throughout: 1 unit = 1 m. Two walls meet in the back-left corner: wall A, the window
// wall (inner face x = -3.725), and wall B, the door wall (inner face z = -2.82). The other two
// sides are open, like a cut-away model. The floor inside the walls is ROOM_W × ROOM_D.
export const ROOM_W = 4.8
export const ROOM_D = 4.8
export const WALL_H = 2.75
const wallA = -3.725
const wallB = -2.82
const roomBounds = { x0: wallA - 0.175, x1: wallA + ROOM_W, z0: wallB - 0.18, z1: wallB + ROOM_D } as const
/** The ROOM_W × ROOM_D floor between the walls' inner faces and the two open edges. */
export const roomFloor = { x0: wallA, x1: wallA + ROOM_W, z0: wallB, z1: wallB + ROOM_D } as const
/** The floorboards' face: the rug and everything standing on the floor rest on it. */
export const FLOOR_Y = 0.006
const width = roomBounds.x1 - roomBounds.x0,
  depth = roomBounds.z1 - roomBounds.z0,
  height = WALL_H
export const roomFloorCenter: V3 = [(roomBounds.x0 + roomBounds.x1) / 2, 0, (roomBounds.z0 + roomBounds.z1) / 2]
const [floorX, , floorZ] = roomFloorCenter
const postWidth = 0.09
const backPostStart = roomBounds.x1 - postWidth
const windowPostStart = roomBounds.z1 - postWidth

/** The two one-bay bookcases, symmetrical: wall A's open end and wall B's open end, behind the door. */
export const BOOKCASE = { width: 0.72, depth: 0.42, height: 2.15 } as const
// `bookcase()` is drawn in its own joinery units (3.37 tall, 0.555 deep); its frame scales it to size.
export const bookcaseScale = BOOKCASE.height / 3.37
export const bookcaseDepthScale = BOOKCASE.depth / 0.555
/** The width to hand `bookcase()` so that, with its end uprights, it scales to BOOKCASE.width. */
export const bookcaseDrawnWidth = BOOKCASE.width / bookcaseScale - 0.065
const bookcaseBackDepth = 0.235 * bookcaseDepthScale + 0.004
export const backBookcaseX = backPostStart - 0.01 - BOOKCASE.width / 2
export const backBookcaseZ = wallB + bookcaseBackDepth
export const sideBookcasePosition: V3 = [wallA + bookcaseBackDepth, 0, windowPostStart - 0.01 - BOOKCASE.width / 2]

/** The door, just left of the back bookcase: clear opening and head height. */
const DOOR = { width: 0.9, height: 2.1 } as const
const casing = 0.068
export const doorCenterX = backBookcaseX - BOOKCASE.width / 2 - 0.02 - casing / 2 - DOOR.width / 2
const doorCasingLeft = doorCenterX - DOOR.width / 2 - casing / 2

/** The night window on wall A, centred over the desk. */
const WINDOW = { width: 2.35, height: 1.35, sill: 0.95 } as const
const windowCenterZ = deskToWorld([(deskLeft + deskRight) / 2, 0, 0])[2]

/** The glass board on wall B, left of the plant. */
export const glassBoardSize = { width: 1.45, height: 1.0 } as const
export const glassBoardCenterY = 1.5
// The snake plant (about 0.5 m across at 1.05 m tall) stands between the board and the door casing.
export const floorPlantPosition: V3 = [doorCasingLeft - 0.03 - 0.25, 0, wallB + 0.3]
/**
 * The guitar on its stand, by the record shelf: in front of the 0.27 m of wall left between the desk's end and
 * the bookcase, its back to the desk's end. In that gap itself the bookcase would hide it from the room view.
 */
export const guitarPosition: V3 = [-3.1, FLOOR_Y, 1.06]
export const guitarYaw = 0
export const glassBoardX = floorPlantPosition[0] - 0.25 - glassBoardSize.width / 2
/**
 * The wall rack (pegboard, shelf and oscilloscope) between the corner and the board: its middle's
 * x on wall B's face; the shelf's top and depth; the scope's middle along it, and its two probe jacks
 * (x along from the scope's middle, height above the shelf, out from the wall).
 */
export const wallRack = {
  width: 0.95,
  x: glassBoardX - glassBoardSize.width / 2 - 0.03 - 0.95 / 2,
  face: -2.82,
  shelf: { top: 1.2325, depth: 0.22 },
  scope: { x: -0.14, jacks: [0.08, 0.12], jackY: 0.03, jackZ: 0.188 },
} as const

/** The computer-vision desk along wall A, between the left bookcase and the slatted corner. */
export { CV_DESK }
const cvDeskFront = deskToWorld([0, 0, deskFront])[0]

// The hardware bench stands in the middle of the floor, parallel to wall A, exactly 1.15 m from
// the desk's front edge: room for the desk chair to turn.
// Bench-local x runs along its length (toward the back wall), local z across it (toward the door side).
export const labBenchSize = { length: 2.55, depth: 0.9, height: 0.75, top: 0.05 } as const
export const labBenchYaw = Math.PI / 2
export const labBenchPosition: V3 = [cvDeskFront + 1.15 + labBenchSize.depth / 2, 0, -0.62]
/**
 * The blue ESD cutting mat on the bench (bench-local, centred at x, z): 1.88 × 0.82 m, 3.5 mm of
 * rubber with 2 cm corners. It takes in the breadboard, the green board, the notebook, the meter, the
 * bench lamp's foot and the whole of the robot arm's base plate, and leaves an even band of walnut
 * round it: 4 cm (4.4 %) front and back, 11 cm (4.3 %) at the arm's end. The soldering station
 * stands in its near left corner; past the mat's left edge, the bare walnut at the bench's end is
 * PIP's (and the tool cart's side).
 */
export const labBenchMat = { x: 0.225, z: 0, length: 1.88, depth: 0.82, thickness: 0.0035, radius: 0.02 } as const
/** Whether bench-local (x, z) is on the mat, `inset` metres in from its edge. */
export function onLabBenchMat(x: number, z: number, inset = 0) {
  return Math.abs(x - labBenchMat.x) <= labBenchMat.length / 2 - inset && Math.abs(z - labBenchMat.z) <= labBenchMat.depth / 2 - inset
}
/** The height things stand at on the bench at bench-local (x, z): the mat's top, or the walnut's. */
export function labBenchSurface(x: number, z: number) {
  return labBenchSize.height + (onLabBenchMat(x, z) ? labBenchMat.thickness : 0)
}
/** Bench-local [x, z] to world [x, z]. */
export function benchToWorld(x: number, z: number): [number, number] {
  const c = Math.cos(labBenchYaw), s = Math.sin(labBenchYaw)
  return [labBenchPosition[0] + x * c + z * s, labBenchPosition[2] - x * s + z * c]
}
/** Where the visitor's robot stands on the bench (bench-local): under the arm's gripper, where the parts tray was. */
export const ROBOT_BENCH_SPOT = { x: 0.44, z: 0.05 } as const
/** Where the parts tray is pushed to meanwhile: between the bench lamp and the meter. */
export const TRAY_ASIDE = { x: 0.165, z: 0.045 } as const
// The woven rug lies in front of the bench, on the door side where one stands to work, clear of
// its legs. width runs along world x, depth along world z; 10 mm thick, its y the centre of that,
// lying on the floorboards (their face at FLOOR_Y).
export const rugSize = { width: 1.15, depth: 2.25, thickness: 0.01 } as const
export const rugPosition: V3 = [
  labBenchPosition[0] + labBenchSize.depth / 2 + 0.08 + rugSize.width / 2, 0.0065 + rugSize.thickness / 2, labBenchPosition[2],
]

function plate(scene: Interior, at: V3, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const map = texture(512, 96, draw)
  const mesh = picture(scene.root, [w, h], at, [0, 0, 0], new T.MeshStandardMaterial({ map, roughness: 0.67 }))
  mesh.raycast = () => {}
}

function createWallPlasterMaterial(): T.MeshStandardMaterial {
  const { map, bumpMap } = wallPlasterTextures()
  return new T.MeshStandardMaterial({
    color: '#D3C7B3',
    map,
    bumpMap,
    bumpScale: 0.0022,
    roughness: 0.93,
    metalness: 0,
  })
}

function worldScaledBox(sx: number, sy: number, sz: number): T.BoxGeometry {
  const geo = new T.BoxGeometry(sx, sy, sz)
  const pos = geo.getAttribute('position')
  const norm = geo.getAttribute('normal')
  const uv = geo.getAttribute('uv')
  // Project UVs in world meters so plaster micro-grain tiles uniformly across every wall pier.
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i))
    const ny = Math.abs(norm.getY(i))
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    if (nx > 0.5) uv.setXY(i, z, y)
    else if (ny > 0.5) uv.setXY(i, x, z)
    else uv.setXY(i, x, y)
  }
  uv.needsUpdate = true
  return geo
}

function windowWall(scene: Interior, wallMaterial: T.MeshStandardMaterial) {
  // Centred over the desk, its sill 0.2 m above the desk top.
  const x = -3.81,
    z = windowCenterZ,
    w = WINDOW.width,
    h = WINDOW.height,
    cy = WINDOW.sill + h / 2
  const edge = (za: number, zb: number, bottom: number, top: number) =>
    scene.mesh(
      worldScaledBox(0.17, top - bottom, zb - za),
      wallMaterial,
      [x, (bottom + top) / 2, (za + zb) / 2],
    )
  edge(roomBounds.z0, z - w / 2, 0, height)
  edge(z + w / 2, windowPostStart, 0, height)
  edge(z - w / 2, z + w / 2, 0, cy - h / 2)
  edge(z - w / 2, z + w / 2, cy + h / 2, height)

  // The view is painted at 1.5× its 600 × 400 design size so the moon and skyline stay crisp.
  const viewScale = 1.5
  const view = texture(600 * viewScale, 400 * viewScale, (ctx) => {
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0)
    paintView(ctx, 'day')
  })
  const ctx = (view.image as HTMLCanvasElement).getContext('2d')!
  picture(scene.root, [w, h], [x - 0.048, cy, z], [0, halfPi, 0], new T.MeshBasicMaterial({ map: view, toneMapped: false }))
  const trim = (y: number, zz: number, sy: number, sz: number, thick: number, color: string) =>
    scene.part('board', 'wood', color, [-3.72, y, zz], [thick, sy, sz])
  // Dark walnut frame and a 4 × 3 grid of glazing bars.
  const frame = '#4e3324'
  for (const side of [-1, 1]) {
    trim(cy, z + (side * w) / 2, h + 0.1, 0.075, 0.17, frame)
    trim(cy + (side * h) / 2, z, 0.075, w + 0.1, 0.17, frame)
  }
  // The sill stays shallow (12 cm into the room) so nothing on the desk runs into it.
  trim(cy - h / 2 - 0.045, z, 0.07, w + 0.22, 0.24, frame)
  for (const off of [-w / 4, 0, w / 4]) trim(cy, z + off, h, 0.034, 0.07, frame)
  for (const off of [-h / 6, h / 6]) trim(cy + off, z, 0.034, w, 0.07, frame)
  // A charcoal roller blind, smooth matte cloth, on its roller under the head of the frame, with a
  // slim black metal hem bar. It rolls down in three stops (see RoomMotion); open, a strip shows.
  const charcoal = '#2c2e33'
  const top = cy + h / 2 - 0.038,
    span = w - 0.08
  scene.rod([-3.645, top - 0.022, z - span / 2 - 0.02], [-3.645, top - 0.022, z + span / 2 + 0.02], 0.044, charcoal, undefined, 'matte')
  const blind = windowBlind({ x: -3.655, top: top - 0.03, z, span, height: top - 0.03 - (cy - h / 2) })
  scene.root.add(blind.group)
  const update = (part: Daypart, timeSec = 0) => {
    paintView(ctx, part, timeSec)
    view.needsUpdate = true
  }
  return { update, blind }
}

function backWallWithDoor(scene: Interior, wallMaterial: T.MeshStandardMaterial) {
  const cx = doorCenterX, jamb = 0.047, opening = DOOR.width, head = DOOR.height
  const left = cx - opening / 2, right = cx + opening / 2
  const wall = new T.Shape()
  wall.moveTo(roomBounds.x0, 0)
  wall.lineTo(left, 0)
  wall.lineTo(left, head)
  wall.lineTo(right, head)
  wall.lineTo(right, 0)
  wall.lineTo(backPostStart, 0)
  wall.lineTo(backPostStart, height)
  wall.lineTo(roomBounds.x0, height)
  wall.closePath()
  scene.mesh(new T.ExtrudeGeometry(wall, { depth: 0.18, bevelEnabled: false }),
    wallMaterial, [0, 0, roomBounds.z0])

  // Seat the jamb inside the opening, with the architrave slightly proud of the plaster.
  for (const side of [-1, 1]) {
    const edge = cx + side * opening / 2
    scene.part('block', 'wood', walnut, [edge - side * jamb / 2, head / 2, -2.91], [jamb, head, 0.18])
    scene.part('board', 'wood', walnut, [edge, head / 2, -2.812], [0.068, head, 0.032])
  }
  scene.part('block', 'wood', walnut, [cx, head - jamb / 2, -2.91], [opening - 2 * jamb, jamb, 0.18])
  scene.part('board', 'wood', walnut, [cx, head, -2.812], [opening + 0.068, 0.068, 0.032])
  for (const [start, end] of [[-3.725, left - 0.034], [right + 0.034, backPostStart]]) {
    scene.part('block', 'wood', '#b8a184', [(start + end) / 2, 0.055, -2.797], [end - start, 0.1, 0.046])
  }

  // A frame-and-panel walnut-oak leaf with its name plate and lever; its front face sits behind
  // the casing.
  const face = -2.853
  scene.root.add(doorLeaf({ x0: left + jamb + 0.006, x1: right - jamb - 0.006, bottom: 0.021, top: head - jamb - 0.007, face }))
  // Behind the leaf, seen only while it swings open: a dim, warm corridor.
  const corridor = texture(64, 128, (ctx, w, h) => {
    const fall = ctx.createLinearGradient(0, 0, 0, h)
    fall.addColorStop(0, '#2b2219')
    fall.addColorStop(0.45, '#5b4631')
    fall.addColorStop(1, '#1d1712')
    ctx.fillStyle = fall
    ctx.fillRect(0, 0, w, h)
    const sides = ctx.createLinearGradient(0, 0, w, 0)
    sides.addColorStop(0, 'rgba(0,0,0,0.45)')
    sides.addColorStop(0.5, 'rgba(0,0,0,0)')
    sides.addColorStop(1, 'rgba(0,0,0,0.45)')
    ctx.fillStyle = sides
    ctx.fillRect(0, 0, w, h)
  })
  const beyond = picture(scene.root, [opening, head], [cx, head / 2, roomBounds.z0 - 0.02], [0, 0, 0], new T.MeshBasicMaterial({ map: corridor }))
  beyond.name = 'door-corridor'
  beyond.raycast = () => {}
  beyond.userData.recon = 'skip'
  // The light switch on the wall beside the casing.
  scene.part('board', 'matte', '#eeebe4', [left - 0.12, 1.1, -2.812], [0.08, 0.115, 0.012])
  scene.part('board', 'matte', '#d9d5cc', [left - 0.12, 1.1, -2.804], [0.026, 0.046, 0.008])
}

export function architecture(scene: Interior) {
  // A pale grey shell: plinth, wall ends and caps, like a cut-away model.
  scene.part('board', 'matte', '#a8a39a', [floorX, -0.27, floorZ], [width + 0.11, 0.245, depth + 0.12])
  scene.part('board', 'matte', '#c4bfb6', [floorX, -0.157, floorZ], [width + 0.12, 0.023, depth + 0.14])
  scene.part('board', 'matte', '#dcd8d0', [floorX, -0.074, floorZ], [width + 0.16, 0.15, depth + 0.18])
  // About 0.2 m planks.
  const boards = floorboards(Math.round(depth / 0.2))
  const floor = picture(
    scene.root,
    [width, depth],
    [floorX, FLOOR_Y, floorZ],
    [-halfPi, 0, 0],
    new T.MeshStandardMaterial({ map: boards, color: '#f6ece0', roughness: 0.62 }),
  )
  floor.raycast = () => {}
  const wallMaterial = createWallPlasterMaterial()
  backWallWithDoor(scene, wallMaterial)
  const { update: updateWindow, blind } = windowWall(scene, wallMaterial)
  // The plaster and skirting end at the inside face of each solid end post.
  // Run the grain up the posts and carry them from the slab to the underside of the cap.
  const shell = '#e2ded6'
  scene.part('block', 'matte', shell, [backPostStart + postWidth / 2, height / 2, -2.887],
    [height, postWidth, 0.226], [0, 0, halfPi])
  scene.part('block', 'matte', shell, [-3.783, height / 2, windowPostStart + postWidth / 2],
    [height, 0.224, postWidth], [0, 0, halfPi])
  scene.part('block', 'matte', shell, [floorX, height + 0.0325, -2.887], [width + 0.055, 0.065, 0.25])
  const capStart = -2.762, capEnd = roomBounds.z1 + 0.018
  scene.part('block', 'matte', shell, [-3.783, height + 0.0325, (capStart + capEnd) / 2], [0.25, 0.065, capEnd - capStart])
  const skirtingStart = -2.82
  scene.part('block', 'wood', '#b8a184', [-3.698, 0.055, (skirtingStart + windowPostStart) / 2],
    [0.054, 0.1, windowPostStart - skirtingStart])

  // Floor-to-ceiling walnut slats: on wall A in the corner behind the desk's end, and behind each
  // bookcase, where they rise above it.
  const slatsAlongBack = (from: number, to: number) => {
    scene.part('block', 'wood', '#3a2619', [(from + to) / 2, height / 2, -2.814], [to - from, height, 0.012])
    for (let x = from + 0.03; x < to - 0.02; x += 0.088) {
      scene.part('block', 'wood', '#5c3c28', [x + 0.024, height / 2, -2.792], [0.048, height - 0.01, 0.032])
    }
  }
  const slatsAlongWindowWall = (from: number, to: number) => {
    scene.part('block', 'wood', '#3a2619', [-3.719, height / 2, (from + to) / 2], [0.012, height, to - from])
    for (let z = from + 0.03; z < to - 0.02; z += 0.088) {
      scene.part('block', 'wood', '#5c3c28', [-3.697, height / 2, z + 0.024], [0.032, height - 0.01, 0.048])
    }
  }
  slatsAlongWindowWall(wallB, windowCenterZ - WINDOW.width / 2 - 0.12)
  slatsAlongBack(backBookcaseX - BOOKCASE.width / 2, backPostStart)
  slatsAlongWindowWall(sideBookcasePosition[2] - BOOKCASE.width / 2, windowPostStart)

  plate(scene, [floorX, -0.243, roomBounds.z1 + 0.066], 1.1, 0.111, (ctx) => {
    ctx.fillStyle = '#443b2e'
    ctx.fillRect(0, 0, 512, 96)
    ctx.strokeStyle = '#a18a63'
    ctx.strokeRect(5, 5, 502, 86)
    ctx.fillStyle = '#edddba'
    ctx.font = '500 38px monospace'
    ctx.textAlign = 'center'
    ctx.fillText('SOFTLAB  ·  01 / lab', 256, 61)
  })
  return { updateWindow, blind }
}

export function shadows(scene: Interior) {
  const texture = shadowMap()
  const mat = new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0.78 })
  // Shadows are axis-aligned; a footprint in the desk frame swaps its sides when the frame turns a quarter.
  const ground = (at: V3, w: number, d: number, yaw = 0) => {
    const quarter = Math.abs(Math.sin(yaw)) > 0.5
    const p = picture(scene.root, quarter ? [d, w] : [w, d], at, [-halfPi, 0, 0], mat)
    p.raycast = () => {}
    return p
  }
  // The chair's moves with it (RoomMotion).
  const chair = ground([chairWorldPosition[0], 0.01, chairWorldPosition[2]], 1.0, 0.95, deskYaw)
  chair.name = 'chair-shadow'
  const deskShadow = deskToWorld([(deskLeft + deskRight) / 2, 0.011, (deskFront + deskBack) / 2 + 0.2])
  ground(deskShadow, deskRight - deskLeft + 0.3, 1.3, deskYaw)
  ground([sideBookcasePosition[0] + 0.08, 0.011, sideBookcasePosition[2]], 0.6, BOOKCASE.width + 0.2) // window-wall bookcase
  ground([backBookcaseX, 0.011, backBookcaseZ + 0.08], BOOKCASE.width + 0.2, 0.6) // back bookcase contact shadow
  ground([floorPlantPosition[0], 0.012, floorPlantPosition[2]], 0.75, 0.65) // floor plant contact shadow
  ground([labBenchPosition[0], 0.011, labBenchPosition[2]], labBenchSize.length + 0.4, labBenchSize.depth + 0.4, labBenchYaw)
  // The slab's soft drop shadow, about a metre past its edges.
  ground([floorX + 0.2, -0.405, floorZ + 0.22], width + 2.0, depth + 1.8)
  return { chair }
}
