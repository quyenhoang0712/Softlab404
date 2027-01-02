import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BARE_METAL, findRobotPart, type RobotSlot } from '../../../shared/robot/robotParts'
import { Model, type Surface, type V3 } from '../geometry'
import type { AssemblyPart } from '../../lab/robot/workshop'

/**
 * The visitor's robot, out of plain three.js shapes: machined from bare silver metal and not painted yet, with cold white
 * light in its eyes and chest. Nothing of PIP's: no cream box, no screen of a face, no antenna.
 *
 * Every part is drawn in metres about the point it is fitted by, its front along +z, so any head goes on any body.
 */

/** Where each part's own origin sits on the finished robot, above the ground between its wheels. */
export const FIT_Y: Readonly<Record<AssemblyPart, number>> = { wheels: 0, body: 0.066, arms: 0.138, head: 0.158, brain: 0.222 }
/** How far over its origin a part is held by, and how high the origin is when the part lies ready on the bench. */
export const GRIP_Y: Readonly<Record<AssemblyPart, number>> = { wheels: 0.066, body: 0.092, arms: 0.014, head: 0.078, brain: 0.036 }
export const REST_Y: Readonly<Record<AssemblyPart, number>> = { wheels: 0, body: 0, arms: 0.078, head: 0, brain: 0 }
/** The finished robot, with the brain's edge showing on top: metres. */
export const ROBOT_HEIGHT = FIT_Y.brain + GRIP_Y.brain
/** How far it reaches round its middle, arms and all. */
export const ROBOT_RADIUS = 0.085
/** From its middle to a shoulder, on the robot; together, in the drawer. */
const SHOULDER = 0.055
const TOGETHER = 0.024

/**
 * Bare metal, as it left the workshop: nothing is painted yet. Four shades of the same silver tell a shell from a joint
 * and a machined edge; only what is a gap or a lens is dark.
 */
const SHELL = BARE_METAL, JOINT = '#a0a8b1', EDGE = '#e6ebf0', GAP = '#25282d'
const quarter = Math.PI / 2
/** Satin shells, polished joints, and gaps that take no light. */
const bareMetal = { clay: { roughness: 0.33, metalness: 0.8 }, metal: { roughness: 0.2, metalness: 0.88 }, soft: { roughness: 0.75, metalness: 0.3 } }
/** How much brighter than the room's own light the studio below is taken. */
const STUDIO = 1.5

let studioLight: T.DataTexture | null = null
/**
 * What the metal mirrors. The room's lights are all warm, and silver among them is bronze: so it has a studio of its own,
 * neutral and a little cold, with a soft box overhead and a strip on either side.
 */
function studio() {
  if (studioLight) return studioLight
  const w = 64, h = 32, data = new Uint16Array(w * h * 4)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const height = (j + 0.5) / h, round = (i + 0.5) / w
    let light = height < 0.47 ? 0.1 + height * 0.42 : 0.3 + (height - 0.47) * 0.9
    if (height > 0.8) light = 1.7
    if (height > 0.5 && height < 0.72 && [0.12, 0.42, 0.72].some(at => Math.abs(round - at) < 0.05)) light = 2.6
    ;[0.97, 1, 1.05, 1].forEach((tint, k) => { data[(j * w + i) * 4 + k] = T.DataUtils.toHalfFloat(k < 3 ? light * tint : 1) })
  }
  studioLight = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType, T.EquirectangularReflectionMapping)
  studioLight.minFilter = studioLight.magFilter = T.LinearFilter
  studioLight.needsUpdate = true
  return studioLight
}

/** The model's parts as bare metal; it dims with the room. */
function metal(m: Model) {
  const group = m.finish(bareMetal)
  for (const mesh of group.children as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]) {
    const { material } = mesh
    material.envMap = studio()
    mesh.onBeforeRender = (_renderer, scene) => { material.envMapIntensity = STUDIO * scene.environmentIntensity }
  }
  return group
}

export interface RobotPartModel {
  part: AssemblyPart
  object: T.Group
  /** The eyes of a head, the lamp in a chest, the one on the brain: 0 dark … 1 lit. */
  light?: (level: number) => void
  /** Arms: 0 side by side, as they lie in the drawer … 1 as wide as the body they go on. */
  spread?: (open: number) => void
  /** Arms: how far the right one is raised, 0 … 1. */
  wave?: (up: number) => void
  /** Wheels and tracks: distance rolled forwards in metres, 0 at rest. */
  roll?: (distance: number) => void
}

type Profile = readonly (readonly [number, number])[]
/** Adds something that shines, out of the one glass its part has. */
type Glow = (shape: T.BufferGeometry, at: V3, rotation?: V3, scale?: V3) => void

/** Turned on a lathe, [radius, height] from the foot up. Every corner is broken by a hair, so it catches the light as machined metal does. */
function turned(m: Model, profile: Profile, colour: string, at: V3 = [0, 0, 0], { rotation, surface, from = 0, sweep = Math.PI * 2, edge = 0.0009 }: { rotation?: V3; surface?: Surface; from?: number; sweep?: number; edge?: number } = {}) {
  const corners = profile.map(([r, y]) => new T.Vector2(r, y))
  const points = corners.flatMap((corner, i) => {
    const before = corners[i - 1], after = corners[i + 1]
    if (!before || !after) return [corner]
    return [before, after].map(next => corner.clone().lerp(next, Math.min(0.3, edge / Math.max(1e-6, corner.distanceTo(next)))))
  })
  m.add(new T.LatheGeometry(points, sweep < Math.PI * 2 ? 24 : Math.max(...profile.map(([r]) => r)) > 0.02 ? 44 : 26, from, sweep), colour, at, rotation, undefined, surface)
}

/** A smooth skin through a few points, [radius, height] from the foot up. */
function skin(m: Model, profile: Profile, colour: string) {
  const curve = new T.SplineCurve(profile.map(([r, y]) => new T.Vector2(r, y)))
  m.add(new T.LatheGeometry(curve.getPoints(28).map(({ x, y }) => new T.Vector2(Math.max(0.0001, x), y)), 48), colour, [0, 0, 0])
}

/** Milled from a plate: an outline in x and y, `depth` thick about the middle, its edges chamfered. */
function plate(m: Model, outline: Profile, depth: number, colour: string, at: V3 = [0, 0, 0], { rotation, surface, chamfer = 0.0014 }: { rotation?: V3; surface?: Surface; chamfer?: number } = {}) {
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)))
  const inner = Math.max(0.0002, depth - 2 * chamfer)
  const geometry = new T.ExtrudeGeometry(shape, { depth: inner, bevelEnabled: true, bevelSize: chamfer, bevelOffset: -chamfer, bevelThickness: chamfer, bevelSegments: 2, curveSegments: 10 })
  geometry.translate(0, 0, -inner / 2)
  m.add(geometry, colour, at, rotation, undefined, surface)
}

const mirrored = (half: Profile): Profile => [...half, ...[...half].reverse().map(([x, y]) => [-x, y] as const)]

/** A body with round edges, finer than the room's own boxes: it is looked at from close by. */
function block(m: Model, at: V3, size: V3, colour: string, radius: number, rotation?: V3, surface?: Surface) {
  m.add(new RoundedBoxGeometry(...size, 3, Math.min(radius, Math.min(...size) * 0.48)), colour, at, rotation, undefined, surface)
}

const groove = (m: Model, y: number, radius: number, thick = 0.0011) => m.add(new T.TorusGeometry(radius, thick, 6, 48), GAP, [0, y, 0], [quarter, 0, 0], undefined, 'soft')

/** A socket-head screw, seen from `facing`: 1 the front, -1 the back. */
function screw(m: Model, [x, y, z]: V3, facing = 1) {
  m.cylinder([x, y, z], 0.0024, 0.0024, 0.0016, EDGE, 'metal', [quarter, 0, 0])
  m.add(new T.CylinderGeometry(0.0012, 0.0012, 0.0004, 6), GAP, [x, y, z + facing * 0.0008], [quarter, 0, 0], undefined, 'soft')
}

/** Turns what was made along y to point along ±x. */
const sideways = (s: number): V3 => [0, 0, -s * quarter]
/** … and along +z, its top to the front. */
const forward: V3 = [quarter, 0, 0]

// ---------------------------------------------------------------- heads

/** A camera for an eye: a stepped barrel round dark glass, and the iris that shines in it. Its middle at `at`, looking along +z. */
function camera(m: Model, glow: Glow, at: V3, r: number, length: number) {
  turned(m, [[0.0001, -length], [r * 1.12, -length], [r * 1.12, -length * 0.62], [r * 1.3, -length * 0.56], [r * 1.3, -0.001], [r * 1.18, 0.0022], [r * 1.02, 0.0022], [r * 0.96, -0.002], [r * 0.5, -0.003], [0.0001, -0.003]], SHELL, at, { rotation: forward })
  const [x, y, z] = at
  m.add(new T.TorusGeometry(r * 1.3, 0.0007, 6, 40), GAP, [x, y, z - length * 0.3], undefined, undefined, 'soft')
  m.cylinder([x, y, z - 0.0016], r * 0.97, r * 0.97, 0.002, GAP, 'soft', forward)
  m.add(new T.TorusGeometry(r * 0.78, r * 0.07, 6, 32), JOINT, [x, y, z - 0.0004], undefined, undefined, 'metal')
  glow(new T.SphereGeometry(r * 0.56, 24, 12), [x, y, z - 0.0006], undefined, [1, 1, 0.34])
  glow(new T.TorusGeometry(r * 0.9, r * 0.045, 6, 40), [x, y, z - 0.0002])
}

/** The slot on top that the brain goes into. */
function slot(m: Model, y = GRIP_Y.head) {
  block(m, [0, y - 0.004, 0], [0.046, 0.008, 0.016], JOINT, 0.0022, undefined, 'metal')
  m.box([0, y + 0.0003, 0], [0.037, 0.0008, 0.006], GAP, 0, undefined, 'soft')
}

/** What the head turns on: a bearing between two rings. */
function neck(m: Model) {
  turned(m, [[0.0001, 0], [0.023, 0], [0.023, 0.0035], [0.0185, 0.0045], [0.0185, 0.0085], [0.0215, 0.0095], [0.0215, 0.013], [0.0001, 0.013]], JOINT, undefined, { surface: 'metal' })
  groove(m, 0.0065, 0.0185, 0.0009)
}

/** What is at either side of a head: a flat pod with a ring let into it. */
function pod(m: Model, x: number, y: number, r: number) {
  for (const s of [-1, 1]) {
    turned(m, [[r * 0.9, -0.004], [r, 0], [r, 0.0035], [r * 0.84, 0.0052], [r * 0.56, 0.0052], [r * 0.5, 0.0036], [0.0001, 0.0036]], JOINT, [s * x, y, 0], { rotation: sideways(s), surface: 'metal' })
    m.cylinder([s * (x + 0.0038), y, 0], r * 0.26, r * 0.26, 0.0022, EDGE, 'metal', sideways(s))
  }
}

const heads: Record<string, (m: Model, glow: Glow) => void> = {
  // A smooth helmet, two dashes of light in the slit across its front.
  dome(m, glow) {
    neck(m)
    skin(m, [[0.03, 0.012], [0.041, 0.0155], [0.0465, 0.026], [0.0475, 0.04], [0.043, 0.056], [0.03, 0.0685], [0.012, 0.0735], [0, 0.074]], SHELL)
    groove(m, 0.0225, 0.0452)
    // The slit, its frame, and the light in it.
    turned(m, [[0.0455, 0.0335], [0.0494, 0.0335], [0.0494, 0.0505], [0.0445, 0.0505]], EDGE, undefined, { surface: 'metal', from: -1.02, sweep: 2.04 })
    turned(m, [[0.0455, 0.0355], [0.0498, 0.0355], [0.0498, 0.0485], [0.0445, 0.0485]], GAP, undefined, { surface: 'soft', from: -0.96, sweep: 1.92 })
    for (const s of [-1, 1]) glow(new T.CylinderGeometry(0.0502, 0.0502, 0.0048, 16, 1, true, s * 0.42 - 0.26, 0.52), [0, 0.042, 0])
    pod(m, 0.0442, 0.04, 0.0125)
    // The ridge over the crown, front to back.
    for (const s of [-1, 1]) block(m, [0, 0.0655, s * 0.019], [0.009, 0.007, 0.022], JOINT, 0.002, [s * 0.5, 0, 0], 'metal')
  },
  // Two cameras side by side under one brow, on a yoke.
  goggles(m, glow) {
    neck(m)
    for (const s of [-1, 1]) {
      plate(m, [[-0.007, 0], [0.007, 0], [0.0045, 0.034], [-0.0045, 0.034]], 0.004, JOINT, [s * 0.0125, 0.012, -0.008], { rotation: [0, quarter, 0], surface: 'metal' })
      m.cylinder([s * 0.0155, 0.04, -0.008], 0.005, 0.005, 0.003, EDGE, 'metal', sideways(s))
    }
    block(m, [0, 0.048, -0.011], [0.074, 0.03, 0.03], SHELL, 0.006)
    for (const s of [-1, 1]) {
      camera(m, glow, [s * 0.0212, 0.046, 0.0275], 0.0152, 0.03)
      // Cooling fins down the sides.
      for (let i = 0; i < 4; i++) m.box([s * 0.0374, 0.048, -0.021 + i * 0.006], [0.0016, 0.019, 0.0022], GAP, 0, undefined, 'soft')
    }
    plate(m, mirrored([[0.036, 0], [0.041, 0.0045], [0.03, 0.0085]]), 0.034, SHELL, [0, 0.0625, 0.0075], { rotation: [0.1, 0, 0] })
    block(m, [0, 0.068, -0.004], [0.05, 0.012, 0.022], JOINT, 0.003, undefined, 'metal')
  },
  // One great eye in a smooth shell, parted down its sides.
  bell(m, glow) {
    neck(m)
    skin(m, [[0.028, 0.012], [0.0385, 0.016], [0.0445, 0.028], [0.0455, 0.041], [0.0405, 0.0565], [0.028, 0.0685], [0.011, 0.0735], [0, 0.074]], SHELL)
    const seam = new T.CatmullRomCurve3([[0.0385, 0.016], [0.0445, 0.028], [0.0455, 0.041], [0.0405, 0.0565], [0.028, 0.0685]].map(([r, y]) => new T.Vector3(r, y, 0)))
    for (const s of [-1, 1]) for (const z of [-0.008, 0.008]) m.add(new T.TubeGeometry(seam, 20, 0.0008, 5), GAP, [0, 0, z * 0.94], [0, s < 0 ? Math.PI : 0, 0], [0.985, 1, 1], 'soft')
    camera(m, glow, [0, 0.0425, 0.0485], 0.0205, 0.022)
    for (const a of [0.25, 0.75, 1.25, 1.75]) screw(m, [Math.cos(a * Math.PI) * 0.0237, 0.0425 + Math.sin(a * Math.PI) * 0.0237, 0.0486])
    pod(m, 0.0445, 0.042, 0.0105)
  },
}

// ---------------------------------------------------------------- bodies

/** The face of a joint, which shows while nothing stands on it: a socket for the cable, and a ring of bolts. */
function coupling(m: Model, y: number, r: number) {
  m.add(new T.TorusGeometry(r * 0.86, 0.0006, 5, 40), GAP, [0, y, 0], [quarter, 0, 0], undefined, 'soft')
  m.add(new T.CylinderGeometry(r * 0.34, r * 0.34, 0.0008, 24), GAP, [0, y, 0], undefined, undefined, 'soft')
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2
    m.add(new T.CylinderGeometry(0.0019, 0.0019, 0.0016, 10), EDGE, [Math.sin(a) * r * 0.62, y, Math.cos(a) * r * 0.62], undefined, undefined, 'metal')
    if (i % 2) m.add(new T.CylinderGeometry(0.0009, 0.0009, 0.0016, 8), EDGE, [Math.sin(a) * r * 0.18, y + 0.0004, Math.cos(a) * r * 0.18], undefined, undefined, 'metal')
  }
}

/** The collar the head turns on, and a socket at either side for an arm. */
function trunk(m: Model) {
  turned(m, [[0.0001, 0.08], [0.03, 0.08], [0.03, 0.0855], [0.0255, 0.0875], [0.0255, 0.092], [0.0001, 0.092]], JOINT, undefined, { surface: 'metal' })
  coupling(m, 0.092, 0.0255)
  for (const s of [-1, 1]) turned(m, [[0.0145, -0.012], [0.0145, 0.0015], [0.0125, 0.0032], [0.0001, 0.0032]], JOINT, [s * 0.0405, 0.072, 0], { rotation: sideways(s), surface: 'metal' })
}

const bodies: Record<string, (m: Model, glow: Glow) => void> = {
  // A pressure hull: three sleeves with a gap between them, a ring of light in front.
  barrel(m, glow) {
    m.cylinder([0, 0.04, 0], 0.0385, 0.0375, 0.052, GAP, 'soft')
    turned(m, [[0.0001, 0], [0.034, 0], [0.0385, 0.004], [0.0405, 0.0195], [0.0001, 0.0195]], SHELL)
    turned(m, [[0.0001, 0.0215], [0.041, 0.0215], [0.0425, 0.03], [0.0425, 0.057], [0.0415, 0.0625], [0.0001, 0.0625]], SHELL)
    turned(m, [[0.0001, 0.0645], [0.041, 0.0645], [0.0385, 0.078], [0.0325, 0.0835], [0.0001, 0.0835]], SHELL)
    // Air comes in low down, all the way round.
    for (let i = 0; i < 28; i++) {
      const a = (i + 0.5) / 28 * Math.PI * 2
      m.box([Math.sin(a) * 0.0394, 0.0115, Math.cos(a) * 0.0394], [0.0026, 0.0095, 0.0022], GAP, 0, [0, a, 0], 'soft')
    }
    turned(m, [[0.0165, -0.004], [0.0165, 0.0018], [0.0148, 0.0034], [0.0115, 0.0034], [0.0108, 0.0018], [0.0001, 0.0018]], EDGE, [0, 0.043, 0.0418], { rotation: forward, surface: 'metal' })
    glow(new T.TorusGeometry(0.0085, 0.0013, 8, 40), [0, 0.043, 0.044])
    m.cylinder([0, 0.043, 0.0436], 0.0045, 0.0045, 0.0026, JOINT, 'metal', forward)
    trunk(m)
  },
  // A housing with armour bolted on.
  crate(m, glow) {
    block(m, [0, 0.0425, 0], [0.078, 0.085, 0.06], JOINT, 0.007)
    plate(m, mirrored([[0.018, 0.0445], [0.0345, 0.0445], [0.039, 0.0505], [0.039, 0.0745], [0.033, 0.0815]]), 0.009, SHELL, [0, 0, 0.0305])
    plate(m, mirrored([[0.0255, 0.004], [0.034, 0.011], [0.034, 0.0345], [0.0305, 0.0385]]), 0.008, SHELL, [0, 0, 0.0302])
    for (const s of [-1, 1]) {
      screw(m, [s * 0.0315, 0.075, 0.0352])
      screw(m, [s * 0.0265, 0.0118, 0.0344])
      plate(m, [[-0.022, 0.006], [0.022, 0.006], [0.025, 0.012], [0.025, 0.044], [0.018, 0.052], [-0.018, 0.052], [-0.025, 0.044], [-0.025, 0.012]], 0.005, SHELL, [s * 0.0395, 0, 0], { rotation: [0, quarter, 0] })
    }
    m.box([0, 0.0415, 0.0305], [0.06, 0.0042, 0.0016], GAP, 0, undefined, 'soft')
    glow(new T.BoxGeometry(0.034, 0.0017, 0.0014), [0, 0.0415, 0.0312])
    // The heat sink at its back.
    for (let i = 0; i < 9; i++) m.box([-0.026 + i * 0.0065, 0.045, -0.0325], [0.0022, 0.055, 0.007], SHELL, 0.0008, undefined, 'metal')
    m.box([0, 0.045, -0.0301], [0.06, 0.06, 0.001], GAP, 0, undefined, 'soft')
    trunk(m)
  },
  // Broad at the shoulders, narrow at a waist that bends.
  pear(m, glow) {
    turned(m, [[0.0001, 0], [0.031, 0], [0.031, 0.006], [0.027, 0.0085], [0.0001, 0.0085]], JOINT, undefined, { surface: 'metal' })
    m.cylinder([0, 0.02, 0], 0.0205, 0.0215, 0.03, GAP, 'soft')
    for (let i = 0; i < 3; i++) turned(m, [[0.0001, 0], [0.0242, 0], [0.0256, 0.002], [0.0242, 0.0052], [0.0001, 0.0052]], JOINT, [0, 0.0102 + i * 0.0073, 0], { surface: 'metal' })
    plate(m, mirrored([[0.0215, 0.0315], [0.028, 0.036], [0.0425, 0.0605], [0.0425, 0.078], [0.036, 0.0845]]), 0.05, SHELL, undefined, { chamfer: 0.005 })
    for (const s of [-1, 1]) {
      plate(m, [[0.0035, 0.0405], [0.0195, 0.0405], [0.0345, 0.0645], [0.0345, 0.0745], [0.03, 0.0788], [0.0035, 0.0788]].map(([x, y]) => [s * x, y] as const), 0.006, EDGE, [0, 0, 0.0245])
      for (let i = 0; i < 3; i++) m.box([s * 0.015, 0.047 + i * 0.009, -0.0252], [0.02, 0.0034, 0.0014], GAP, 0, [0, 0, s * 0.25], 'soft')
    }
    m.box([0, 0.0596, 0.0252], [0.0056, 0.0384, 0.001], GAP, 0, undefined, 'soft')
    glow(new T.BoxGeometry(0.0022, 0.03, 0.0016), [0, 0.06, 0.0258])
    trunk(m)
  },
}

// ---------------------------------------------------------------- what it rolls on

/** The turntable the body stands on: what every kind has in common. */
function turntable(m: Model) {
  turned(m, [[0.0001, 0.053], [0.033, 0.053], [0.033, 0.058], [0.03, 0.06], [0.03, 0.066], [0.0001, 0.066]], JOINT, undefined, { surface: 'metal' })
  groove(m, 0.0592, 0.031, 0.0008)
  coupling(m, 0.066, 0.03)
}

interface Spinner { object: T.Group; radius: number }

/** A wheel cut from one billet, on the x axle: its own group at `(x, r, z)` so it turns about x when the robot rolls. */
function wheelGroup([x, z]: readonly [number, number], r: number, width: number, spokes: number): Spinner {
  const m = new Model()
  const s = Math.sign(x), half = width / 2
  const tread = r - 0.0016
  turned(m, [[r * 0.72, -half], [tread * 0.95, -half], [tread, -half + 0.0016], [tread, half - 0.0016], [tread * 0.95, half], [r * 0.76, half], [r * 0.7, half - 0.0035], [r * 0.7, -half]], SHELL, [0, 0, 0], { rotation: sideways(s) })
  const ribs = Math.round(r * 900)
  for (let i = 0; i < ribs; i++) {
    const a = i / ribs * Math.PI * 2
    m.box([0, Math.cos(a) * (r - 0.0015), Math.sin(a) * (r - 0.0015)], [width * 0.86, 0.003, 0.0036], JOINT, 0, [a, 0, 0], 'metal')
  }
  m.cylinder([-s * half * 0.5, 0, 0], r * 0.71, r * 0.71, half, GAP, 'soft', sideways(s))
  for (let i = 0; i < spokes; i++) {
    const a = i / spokes * Math.PI * 2, mid = r * 0.45
    m.box([s * half * 0.35, Math.cos(a) * mid, Math.sin(a) * mid], [half * 0.9, r * 0.56, r * 0.15], EDGE, 0.0012, [a, 0, 0], 'metal')
  }
  turned(m, [[r * 0.3, 0], [r * 0.3, half * 0.9], [r * 0.24, half * 1.25], [r * 0.1, half * 1.25], [r * 0.08, half], [0.0001, half]], JOINT, [0, 0, 0], { rotation: sideways(s), surface: 'metal' })
  const object = metal(m)
  object.name = 'robot-wheel'
  object.position.set(x, r, z)
  return { object, radius: r }
}

const TRACK_STRAIGHT = 0.06
const TRACK_RADIUS = 0.0202
const TRACK_ARC = Math.PI * TRACK_RADIUS
const TRACK_PERIMETER = 2 * TRACK_STRAIGHT + 2 * TRACK_ARC
const TRACK_LINKS = 30

/** One instanced set of steel links around both tracks; `roll(distance)` advances them along the belt. */
function trackLinks() {
  const geometry = new T.BoxGeometry(0.0186, 0.0018, 0.0046)
  const material = new T.MeshStandardMaterial({ ...bareMetal.metal, color: EDGE, envMap: studio() })
  const mesh = new T.InstancedMesh(geometry, material, TRACK_LINKS * 2)
  mesh.name = 'robot-track-links'
  mesh.onBeforeRender = (_renderer, scene) => { material.envMapIntensity = STUDIO * scene.environmentIntensity }
  const dummy = new T.Object3D()
  const roll = (distance: number) => {
    let index = 0
    for (const s of [-1, 1]) {
      const x = s * 0.0395
      for (let i = 0; i < TRACK_LINKS; i++) {
        const raw = (i / TRACK_LINKS) * TRACK_PERIMETER + distance
        const u = ((raw % TRACK_PERIMETER) + TRACK_PERIMETER) % TRACK_PERIMETER
        let y: number
        let z: number
        let rx: number
        if (u < TRACK_STRAIGHT) {
          y = 0.021 + TRACK_RADIUS
          z = -0.03 + u
          rx = 0
        } else if (u < TRACK_STRAIGHT + TRACK_ARC) {
          const phi = (u - TRACK_STRAIGHT) / TRACK_RADIUS
          y = 0.021 + Math.cos(phi) * TRACK_RADIUS
          z = 0.03 + Math.sin(phi) * TRACK_RADIUS
          rx = phi
        } else if (u < 2 * TRACK_STRAIGHT + TRACK_ARC) {
          y = 0.021 - TRACK_RADIUS
          z = 0.03 - (u - TRACK_STRAIGHT - TRACK_ARC)
          rx = Math.PI
        } else {
          const phi = Math.PI + (u - 2 * TRACK_STRAIGHT - TRACK_ARC) / TRACK_RADIUS
          y = 0.021 + Math.cos(phi) * TRACK_RADIUS
          z = -0.03 + Math.sin(phi) * TRACK_RADIUS
          rx = phi
        }
        dummy.position.set(x, y, z)
        dummy.rotation.set(rx, 0, 0)
        dummy.updateMatrix()
        mesh.setMatrixAt(index++, dummy.matrix)
      }
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  roll(0)
  mesh.computeBoundingBox()
  mesh.computeBoundingSphere()
  return { object: mesh, roll }
}

/** Along z, the outline of a belt round two rollers `reach` from the middle. */
function belt(reach: number, r: number, steps = 14): [number, number][] {
  return [1, -1].flatMap(side => Array.from({ length: steps + 1 }, (_, i) => {
    const a = quarter * -side + i / steps * Math.PI
    return [side * reach + Math.cos(a) * r, r + Math.sin(a) * r] as [number, number]
  }))
}

const undercarriages: Record<string, (m: Model) => { extras: T.Object3D[]; roll: (distance: number) => void }> = {
  // Two large wheels, and a ball behind to keep it upright.
  duo(m) {
    const spinners: Spinner[] = []
    plate(m, mirrored([[0.019, 0.026], [0.0285, 0.035], [0.0285, 0.0505], [0.022, 0.056]]), 0.052, SHELL, undefined, { chamfer: 0.003 })
    for (const s of [-1, 1]) {
      spinners.push(wheelGroup([s * 0.0415, 0], 0.036, 0.015, 5))
      m.cylinder([s * 0.03, 0.036, 0], 0.014, 0.014, 0.01, JOINT, 'metal', sideways(s))
      screw(m, [s * 0.021, 0.046, 0.0262])
    }
    m.box([0, 0.041, 0.0262], [0.028, 0.0026, 0.0012], GAP, 0, undefined, 'soft')
    plate(m, [[-0.006, 0.014], [0.006, 0.014], [0.009, 0.034], [-0.009, 0.034]], 0.014, JOINT, [0, 0, -0.027], { surface: 'metal' })
    m.ball([0, 0.009, -0.027], [0.009, 0.009, 0.009], EDGE, undefined, 'metal')
    turntable(m)
    return {
      extras: spinners.map(spinner => spinner.object),
      roll: distance => { for (const spinner of spinners) spinner.object.rotation.x = distance / spinner.radius },
    }
  },
  // Steel belts under angular guards.
  tracks(m) {
    block(m, [0, 0.038, 0], [0.062, 0.032, 0.07], SHELL, 0.005)
    for (const s of [-1, 1]) {
      const outline = belt(0.03, 0.021), x = s * 0.0395
      const ring = new T.Shape(outline.map(([z, y]) => new T.Vector2(z, y)))
      ring.holes.push(new T.Path(belt(0.03, 0.021).map(([z, y]) => new T.Vector2(z * 0.945, 0.021 + (y - 0.021) * 0.84)).reverse()))
      const band = new T.ExtrudeGeometry(ring, { depth: 0.018, bevelEnabled: false })
      band.translate(0, 0, -0.009)
      // Drawn in z and y: turned so that its depth lies along x.
      m.add(band, JOINT, [x, 0, 0], [0, -quarter, 0], undefined, 'metal')
      m.box([x - s * 0.003, 0.021, 0], [0.01, 0.03, 0.084], GAP, 0, undefined, 'soft')
      for (const [z, r] of [[-0.03, 0.0145], [0.03, 0.0145], [0, 0.0085]] as const) {
        turned(m, [[r, -0.004], [r, 0.0045], [r * 0.82, 0.0062], [r * 0.5, 0.0062], [r * 0.42, 0.0042], [0.0001, 0.0042]], SHELL, [x + s * 0.0035, z ? 0.021 : 0.0135, z], { rotation: sideways(s) })
        m.cylinder([x + s * 0.0082, z ? 0.021 : 0.0135, z], r * 0.26, r * 0.26, 0.003, EDGE, 'metal', sideways(s))
      }
      plate(m, [[-0.05, 0.0435], [-0.038, 0.0515], [0.034, 0.0515], [0.05, 0.0435], [0.05, 0.041], [0.034, 0.0462], [-0.038, 0.0462], [-0.05, 0.041]], 0.021, SHELL, [x - s * 0.001, 0, 0], { rotation: [0, -quarter, 0], chamfer: 0.0008 })
    }
    for (let i = 0; i < 3; i++) m.box([0, 0.031 + i * 0.006, 0.0352], [0.036, 0.0026, 0.0012], GAP, 0, undefined, 'soft')
    turntable(m)
    const links = trackLinks()
    return { extras: [links.object], roll: links.roll }
  },
  // A rover: each wheel on an arm of its own.
  quad(m) {
    const spinners: Spinner[] = []
    plate(m, [[-0.041, 0.039], [-0.03, 0.031], [0.03, 0.031], [0.043, 0.04], [0.039, 0.049], [0.024, 0.0555], [-0.026, 0.0555], [-0.039, 0.05]], 0.05, SHELL, undefined, { rotation: [0, -quarter, 0], chamfer: 0.003 })
    for (const s of [-1, 1]) {
      for (const z of [-0.0335, 0.0335]) {
        spinners.push(wheelGroup([s * 0.0415, z], 0.023, 0.0145, 6))
        // From the pivot amidships out to the hub.
        m.rod([s * 0.0285, 0.041, z * 0.18], [s * 0.0285, 0.0235, z], 0.0036, JOINT)
        m.rod([s * 0.0285, 0.0465, z * 0.62], [s * 0.0285, 0.027, z * 0.93], 0.002, EDGE)
        m.cylinder([s * 0.0305, 0.023, z], 0.0075, 0.0075, 0.009, JOINT, 'metal', sideways(s))
      }
      turned(m, [[0.0085, -0.004], [0.0085, 0.003], [0.007, 0.0045], [0.0001, 0.0045]], EDGE, [s * 0.0275, 0.041, 0], { rotation: sideways(s), surface: 'metal' })
    }
    block(m, [0, 0.04, 0.0445], [0.044, 0.007, 0.005], JOINT, 0.002, undefined, 'metal')
    m.box([0, 0.0478, 0.0398], [0.03, 0.002, 0.0016], GAP, 0, [-0.35, 0, 0], 'soft')
    turntable(m)
    return {
      extras: spinners.map(spinner => spinner.object),
      roll: distance => { for (const spinner of spinners) spinner.object.rotation.x = distance / spinner.radius },
    }
  },
}

// ---------------------------------------------------------------- arms

const up = new T.Vector3(0, 1, 0)
/** Turned about the line from `a` to `b`, [radius, metres along it]. */
function limb(m: Model, a: V3, b: V3, profile: Profile, colour: string, surface?: Surface) {
  const along = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
  const { x, y, z } = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(up, along))
  turned(m, profile, colour, a, { rotation: [x, y, z], surface })
}

/** What is at the end of an arm that hangs 5 cm from its shoulder; `s` is the side it is on. */
const hands: Record<string, (m: Model, s: number) => void> = {
  // Two jaws on a slide, as on the arm that builds it.
  claw(m) {
    block(m, [0, -0.0555, 0.006], [0.012, 0.007, 0.025], SHELL, 0.002)
    m.box([0, -0.0592, 0.006], [0.006, 0.0008, 0.021], GAP, 0, undefined, 'soft')
    for (const k of [-1, 1]) {
      plate(m, [[0.003, 0], [0.0105, 0], [0.0115, -0.009], [0.0055, -0.0195], [0.0022, -0.0195], [0.0022, -0.0155], [0.0062, -0.0085]].map(([z, y]) => [k * z, y] as const), 0.008, EDGE, [0, -0.0585, 0.006], { rotation: [0, -quarter, 0], surface: 'metal', chamfer: 0.0009 })
      m.cylinder([0, -0.0625, 0.006 + k * 0.0072], 0.0016, 0.0016, 0.0094, JOINT, 'metal', [0, 0, quarter])
    }
  },
  // Three fingers and a thumb, each with its joints.
  mitten(m, s) {
    block(m, [0, -0.0585, 0.006], [0.0095, 0.0125, 0.0185], SHELL, 0.0028)
    for (const [z, long] of [[-0.0005, 0.9], [0.0058, 1], [0.0121, 0.92]] as const) {
      const knuckle: V3 = [0, -0.0655, z], joint: V3 = [s * 0.0006, -0.0655 - 0.0068 * long, z], tip: V3 = [s * -0.0022, -0.0655 - 0.0118 * long, z]
      m.ball(knuckle, [0.0027, 0.0027, 0.0027], JOINT, undefined, 'metal')
      m.rod(knuckle, joint, 0.0023, EDGE)
      m.ball(joint, [0.0025, 0.0025, 0.0025], JOINT, undefined, 'metal')
      m.rod(joint, tip, 0.0021, EDGE)
      m.ball(tip, [0.0021, 0.0021, 0.0021], EDGE, undefined, 'metal')
    }
    m.ball([s * -0.003, -0.0575, 0.0155], [0.0028, 0.0028, 0.0028], JOINT, undefined, 'metal')
    m.rod([s * -0.003, -0.0575, 0.0155], [s * -0.0055, -0.0655, 0.0185], 0.0023, EDGE)
    m.ball([s * -0.0055, -0.0655, 0.0185], [0.0023, 0.0023, 0.0023], EDGE, undefined, 'metal')
  },
  // A lifting magnet, its winding showing between the poles.
  magnet(m) {
    m.cylinder([0, -0.0545, 0.006], 0.0055, 0.0065, 0.006, JOINT, 'metal')
    m.add(new T.TorusGeometry(0.0098, 0.0042, 12, 28, Math.PI), SHELL, [0, -0.0665, 0.006], [0, quarter, 0])
    for (const k of [-1, 1]) {
      const z = 0.006 + k * 0.0098
      m.cylinder([0, -0.0692, z], 0.0038, 0.0038, 0.0056, JOINT, 'metal')
      for (let i = 0; i < 3; i++) m.add(new T.TorusGeometry(0.0039, 0.0006, 6, 20), EDGE, [0, -0.0676 - i * 0.0016, z], [quarter, 0, 0], undefined, 'metal')
      turned(m, [[0.0001, 0], [0.0044, 0], [0.0044, 0.0045], [0.0038, 0.0052], [0.0001, 0.0052]], EDGE, [0, -0.0772, z], { surface: 'metal', edge: 0.0005 })
    }
  },
}

function arm(hand: string, s: number) {
  const m = new Model()
  const shoulder: V3 = [0, 0, 0], elbow: V3 = [s * 0.004, -0.0275, -0.002], wrist: V3 = [0, -0.051, 0.005]
  // A round pauldron over the joint, and the cap it turns on.
  m.add(new T.SphereGeometry(0.0128, 28, 18), SHELL, shoulder)
  m.add(new T.TorusGeometry(0.0128, 0.0008, 6, 36), GAP, shoulder, [0, 0, 0], undefined, 'soft')
  turned(m, [[0.0078, -0.002], [0.0078, 0.0016], [0.0064, 0.0028], [0.0036, 0.0028], [0.003, 0.0016], [0.0001, 0.0016]], EDGE, [s * 0.0112, 0, 0], { rotation: sideways(s), surface: 'metal' })
  limb(m, shoulder, elbow, [[0.0001, 0.009], [0.0062, 0.009], [0.0072, 0.0125], [0.0072, 0.018], [0.0052, 0.0205], [0.0052, 0.026], [0.0001, 0.026]], JOINT, 'metal')
  m.cylinder(elbow, 0.0078, 0.0078, 0.0115, SHELL, 'clay', [0, 0, quarter])
  for (const k of [-1, 1]) m.cylinder([elbow[0] + k * 0.006, elbow[1], elbow[2]], 0.0048, 0.0048, 0.0016, EDGE, 'metal', [0, 0, quarter])
  // The forearm's sleeve, and a cable's worth of gap before the wrist.
  limb(m, elbow, wrist, [[0.0001, 0.005], [0.0068, 0.005], [0.0082, 0.0085], [0.0074, 0.0165], [0.006, 0.0185], [0.0001, 0.0185]], SHELL)
  limb(m, elbow, wrist, [[0.0001, 0.018], [0.0046, 0.018], [0.0046, 0.021], [0.0062, 0.0215], [0.0062, 0.0245], [0.0001, 0.0245]], JOINT, 'metal')
  hands[hand](m, s)
  return metal(m)
}

// ---------------------------------------------------------------- each, ready to use

/** Light that is lit by `level`: near black glass when dark. */
function lamp(off: string, on: string, brightness: number) {
  const material = new T.MeshStandardMaterial({ color: off, emissive: on, emissiveIntensity: 0, roughness: 0.18, metalness: 0 })
  const dark = new T.Color(off), lit = new T.Color(on)
  return {
    material,
    set(level: number) {
      material.emissiveIntensity = brightness * level
      material.color.lerpColors(dark, lit, Math.min(1, Math.max(0, level * 0.6)))
    },
  }
}
/** Cold and clear, as from a white diode. */
const LIGHT = ['#15191d', '#a9e4ff', 1.5] as const

function tidy(object: T.Group, name: string) {
  object.name = name
  object.userData.reconEdges = 'bbox'
  object.traverse(o => {
    const mesh = o as T.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = mesh.receiveShadow = true
    // The boxes round them take the pointer.
    mesh.raycast = () => {}
  })
  return object
}

/** One of the twelve parts from the drawers. */
export function robotPartModel(slotName: RobotSlot, id: string): RobotPartModel {
  if (!findRobotPart(slotName, id)) throw new Error(`No robot part ${slotName}/${id}`)
  const name = `robot-${slotName}-${id}`
  if (slotName === 'arms') {
    const object = new T.Group()
    const [left, right] = [-1, 1].map(s => arm(id, s))
    object.add(left, right)
    const spread = (open: number) => {
      const x = TOGETHER + (SHOULDER - TOGETHER) * open
      left.position.x = -x
      right.position.x = x
      left.rotation.z = -0.16 * open
      right.rotation.z = 0.16 * open
      // In the drawer each shows the side of its hand, by which one tells it from the others.
      left.rotation.y = -quarter * (1 - open)
      right.rotation.y = quarter * (1 - open)
    }
    spread(0)
    return {
      part: slotName, object: tidy(object, name), spread,
      wave: up => {
        right.rotation.x = up ? -2.5 * up : 0
      },
    }
  }
  const m = new Model()
  if (slotName === 'wheels') {
    const { extras, roll } = undercarriages[id](m)
    const object = metal(m)
    object.add(...extras)
    return { part: slotName, object: tidy(object, name), roll }
  }
  // What shines is a mesh of its own, all of it in one glass: a part lights up by itself.
  const glass = lamp(...LIGHT)
  const shining: T.BufferGeometry[] = []
  const glow: Glow = (shape, at, rotation = [0, 0, 0], scale = [1, 1, 1]) => {
    shining.push(shape.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rotation)), new T.Vector3(...scale))))
  }
  ;(slotName === 'head' ? heads : bodies)[id](m, glow)
  if (slotName === 'head') slot(m)
  const object = metal(m)
  object.add(new T.Mesh(mergeGeometries(shining)!, glass.material))
  shining.forEach(shape => shape.dispose())
  return { part: slotName, object: tidy(object, name), light: glass.set }
}

/** The robot's brain: a board on edge under a silver shield, its pins down, a lamp at its upper corner. */
export function robotBrainModel(): RobotPartModel {
  const m = new Model()
  m.box([0, 0.02, 0], [0.034, 0.032, 0.0022], JOINT, 0.0006, undefined, 'metal')
  for (const z of [-1, 1]) {
    block(m, [-0.002, 0.0175, z * 0.002], [0.025, 0.02, 0.0026], SHELL, 0.0008)
    for (let i = 0; i < 5; i++) m.box([-0.002, 0.0105 + i * 0.0035, z * 0.0034], [0.02, 0.0013, 0.0007], GAP, 0, undefined, 'soft')
  }
  for (let i = 0; i < 7; i++) m.box([-0.0135 + i * 0.0045, 0.003, 0], [0.0022, 0.006, 0.003], EDGE, 0, undefined, 'metal')
  for (const x of [-0.011, -0.0055, 0]) m.box([x, 0.0315, 0.0014], [0.0035, 0.0035, 0.002], EDGE, 0.0005, undefined, 'metal')
  const glow = lamp('#15191d', '#a9e4ff', 1.8)
  const object = new T.Group()
  const led = new T.Mesh(new T.SphereGeometry(0.003, 12, 8), glow.material)
  led.position.set(0.0115, 0.0312, 0.0016)
  object.add(metal(m), led)
  return { part: 'brain', object: tidy(object, 'robot-brain'), light: glow.set }
}
