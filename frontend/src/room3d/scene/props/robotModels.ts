import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BARE_METAL, findRobotPart, type RobotSlot } from '../../../shared/robot/robotParts'
import { Model, type Surface, type V3 } from '../geometry'
import type { WorkshopPart } from '../../lab/robot/workshop'

/**
 * The visitor's robot, out of plain three.js shapes: a box on wheels or tracks, in bare silver until it is painted. It is
 * PIP's kin, and its head says so: cut corners, a dark screen, two upright eyes with a nick, a small smile, short ears and
 * an aerial with a square tip.
 *
 * Every part is drawn about the point it is fitted by, its front along +z, so any head goes on any body. The drawing is in
 * tenths of a metre (`UNIT`); all that leaves this file is in metres.
 */
const UNIT = 0.1

/** Where each part's own origin sits on the finished robot, above the ground between its wheels. */
export const FIT_Y: Readonly<Record<WorkshopPart, number>> = { wheels: 0, body: 0.03, arms: 0.092, head: 0.126, brain: 0.2065 }
/** How far over its origin a part is held by, and how high the origin is when the part lies ready on the bench. */
export const GRIP_Y: Readonly<Record<WorkshopPart, number>> = { wheels: 0.066, body: 0.0955, arms: 0.022, head: 0.098, brain: 0.0405 }
export const REST_Y: Readonly<Record<WorkshopPart, number>> = { wheels: 0, body: 0, arms: 0.0225, head: 0.0035, brain: 0 }
/** The finished robot, with the brain's edge showing on top: metres. */
export const ROBOT_HEIGHT = FIT_Y.brain + GRIP_Y.brain
/** How far it reaches to either side of its middle, and ahead of it, arms and all. */
export const ROBOT_RADIUS = 0.09
export const ROBOT_FRONT = 0.108
/** From its middle to the side of the body, where an arm's rail is bolted on; back to back, in the drawer. */
const SIDE = 0.0535
const TOGETHER = 0.002

const quarter = Math.PI / 2
/** Satin shells, polished joints, and gaps that take no light. */
const bareMetal = { clay: { roughness: 0.34, metalness: 0.8 }, metal: { roughness: 0.2, metalness: 0.88 }, soft: { roughness: 0.78, metalness: 0.1 } }
/**
 * What a piece is made of. Four shades of the same silver tell a shell from a panel, a joint and a machined edge; only
 * rubber, gaps and the screen are dark.
 */
const MADE_OF = {
  shell: [BARE_METAL, 'clay'],
  panel: ['#9ea6af', 'clay'],
  joint: ['#a0a8b1', 'metal'],
  edge: ['#e6ebf0', 'metal'],
  rubber: ['#26282b', 'soft'],
  gap: ['#1b1d20', 'soft'],
  board: ['#1f6b47', 'soft'],
  gold: ['#e0b650', 'metal'],
} as const satisfies Record<string, readonly [string, Surface]>
type Made = keyof typeof MADE_OF
/** What is not metal: the screen, and what shines through it or by itself. */
type Clear = 'glass' | 'light' | 'amber'
const SCREEN = '#0b0d10'
/** PIP's own pale green, and the amber of an old valve. */
const LIGHT = [SCREEN, '#b4c9a7', 1.5] as const
const AMBER = ['#2a2018', '#ffb04a', 1.1] as const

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

/** Bare metal mirrors the studio, and dims with the room. */
function inStudio(mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>, share = 1) {
  const { material } = mesh
  material.envMap = studio()
  mesh.onBeforeRender = (_renderer, scene) => { material.envMapIntensity = STUDIO * share * scene.environmentIntensity }
}

/** Light that is lit by `level`: near black glass when dark. */
function lamp([off, on, brightness]: readonly [string, string, number]) {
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

export interface RobotPartModel {
  part: WorkshopPart
  object: T.Group
  /** The eyes of a head, the lamps in a chest, those on the brain: 0 dark … 1 lit. */
  light?: (level: number) => void
  /** Arms: 0 back to back, as they lie in the drawer … 1 as wide as the body they go on. */
  spread?: (open: number) => void
  /** Arms: how far the right one is raised, 0 … 1. */
  wave?: (up: number) => void
  /** Wheels and tracks: distance rolled forwards in metres, 0 at rest. */
  roll?: (distance: number) => void
}

type Point = readonly [number, number]

/** What one part is drawn with: every shape goes into one mesh per surface, wherever `within` has moved the pencil to. */
class Sketch {
  private metal = new Model()
  private clear: Record<Clear, T.BufferGeometry[]> = { glass: [], light: [], amber: [] }
  private frame = new T.Matrix4()

  add(shape: T.BufferGeometry, made: Made | Clear, at: V3 = [0, 0, 0], rotation: V3 = [0, 0, 0]) {
    shape.applyMatrix4(this.frame.clone().multiply(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rotation)), new T.Vector3(1, 1, 1))))
    if (made === 'glass' || made === 'light' || made === 'amber') {
      const loose = shape.index ? shape.toNonIndexed() : shape
      loose.deleteAttribute('uv')
      this.clear[made].push(loose)
      return
    }
    const [colour, surface] = MADE_OF[made]
    this.metal.add(shape, colour, [0, 0, 0], undefined, undefined, surface)
  }

  /** Draws something in a frame of its own. */
  within(at: V3, rotation: V3, draw: () => void) {
    const outer = this.frame
    this.frame = outer.clone().multiply(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rotation)), new T.Vector3(1, 1, 1)))
    draw()
    this.frame = outer
  }

  /** A box with round edges. */
  box(size: V3, made: Made | Clear, at: V3, radius = 0.03, rotation?: V3) {
    const thin = Math.min(...size)
    this.add(new RoundedBoxGeometry(...size, radius > 0.045 ? 4 : thin > 0.1 ? 2 : 1, Math.min(radius, thin * 0.49)), made, at, rotation)
  }

  /** PIP's shape: a box with its four corners cut, seen from the front, and every edge broken. */
  pipBox([w, h, d]: V3, cut: number, made: Made | Clear, at: V3, bevel = 0.035) {
    const x = w / 2 - bevel, y = h / 2 - bevel
    const shape = new T.Shape(([[-x + cut, -y], [x - cut, -y], [x, -y + cut], [x, y - cut], [x - cut, y], [-x + cut, y], [-x, y - cut], [-x, -y + cut]] as const).map(([a, b]) => new T.Vector2(a, b)))
    const geometry = new T.ExtrudeGeometry(shape, { depth: d - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4 })
    geometry.translate(0, 0, bevel - d / 2)
    this.add(geometry, made, at)
  }

  drum(top: number, bottom: number, height: number, made: Made | Clear, at: V3, rotation?: V3, sides = 36) {
    this.add(new T.CylinderGeometry(top, bottom, height, sides), made, at, rotation)
  }

  ring(radius: number, thick: number, made: Made, at: V3, rotation?: V3) {
    this.add(new T.TorusGeometry(radius, thick, 8, 40), made, at, rotation)
  }

  ball(radius: number, made: Made | Clear, at: V3) {
    this.add(new T.SphereGeometry(radius, radius > 0.05 ? 24 : 12, radius > 0.05 ? 16 : 8), made, at)
  }

  /** Turned on a lathe, [radius, height]. */
  turned(profile: readonly Point[], made: Made, rotation?: V3, at: V3 = [0, 0, 0]) {
    this.add(new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 40), made, at, rotation)
  }

  rod(from: V3, to: V3, radius: number, made: Made) {
    const a = new T.Vector3(...from), along = new T.Vector3(...to).sub(a), length = along.length()
    const { x, y, z } = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), along.normalize()))
    const mid = a.addScaledVector(along, length / 2)
    this.drum(radius, radius, length, made, [mid.x, mid.y, mid.z], [x, y, z], 20)
  }

  /** Cut from a plate `thick` along x: its outline in z and y. */
  plate(outline: readonly Point[], thick: number, made: Made, at: V3 = [0, 0, 0], { hole, bevel = 0 }: { hole?: readonly Point[]; bevel?: number } = {}) {
    const shape = new T.Shape(outline.map(([z, y]) => new T.Vector2(z, y)))
    if (hole) shape.holes.push(new T.Path(hole.map(([z, y]) => new T.Vector2(z, y))))
    const geometry = new T.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 })
    geometry.translate(0, 0, -thick / 2)
    geometry.rotateY(-quarter)
    this.add(geometry, made, at)
  }

  /** A socket-head screw, looking along +z unless turned. */
  screw(at: V3, rotation: V3 = FORWARD, radius = 0.018) {
    this.drum(radius, radius, 0.014, 'edge', at, rotation, 14)
    this.drum(radius * 0.5, radius * 0.5, 0.016, 'gap', at, rotation, 6)
  }

  /** All of it, in metres; `light` lights what shines. */
  finish(name: string): { object: T.Group; light: (level: number) => void } {
    const object = this.metal.finish(bareMetal)
    for (const mesh of object.children as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]) inStudio(mesh)
    const lamps = { light: lamp(LIGHT), amber: lamp(AMBER) }
    for (const kind of ['light', 'amber', 'glass'] as const) {
      const shapes = this.clear[kind]
      if (!shapes.length) continue
      const glass = kind === 'glass'
      const mesh = new T.Mesh(mergeGeometries(shapes)!, glass ? new T.MeshStandardMaterial({ color: SCREEN, roughness: 0.16, metalness: 0 }) : lamps[kind].material)
      // A whole studio in the screen would wash the face out.
      if (glass) inStudio(mesh, 0.35)
      shapes.forEach(shape => shape.dispose())
      object.add(mesh)
    }
    object.name = name
    for (const mesh of object.children as T.Mesh[]) mesh.geometry.scale(UNIT, UNIT, UNIT)
    return { object, light: level => { lamps.light.set(level); lamps.amber.set(level) } }
  }
}

/** Turns what was made along y to point along ±x … */
const sideways = (s: number): V3 => [0, 0, -s * quarter]
const ACROSS = sideways(-1)
/** … and along +z, its top to the front. */
const FORWARD: V3 = [quarter, 0, 0]
const SIDES = [-1, 1] as const

// ---------------------------------------------------------------- heads

/** How high the slot for the brain sits on every head. */
const SLOT_Y = 0.945

/** What the head turns on, in rubber bellows. */
function neck(s: Sketch) {
  s.drum(0.15, 0.18, 0.07, 'joint', [0, 0, 0])
  for (let i = 0; i < 3; i++) s.ring(0.125, 0.022, 'gap', [0, 0.05 + i * 0.038, 0], [quarter, 0, 0])
}

/** The slot on top that the brain goes into, over the middle of the robot. */
function slot(s: Sketch) {
  s.box([0.46, 0.07, 0.12], 'joint', [0, SLOT_Y, 0], 0.025)
  s.box([0.39, 0.03, 0.04], 'gap', [0, SLOT_Y + 0.022, 0], 0.006)
}

/** PIP's eye: upright, with a nick out of its upper corner. */
function eye(s: Sketch, x: number, y: number, z: number, size: number) {
  const w = 0.065 * size, h = 0.1 * size, nick = w * 0.16, step = h * 0.4
  const shape = new T.Shape(([[-w, -h], [w, -h], [w, h], [-nick, h], [-nick, step], [-w, step]] as const).map(([a, b]) => new T.Vector2(a, b)))
  s.add(new T.ExtrudeGeometry(shape, { depth: 0.008, bevelEnabled: false }), 'light', [x, y, z])
}

function smile(s: Sketch, y: number, z: number, size: number) {
  s.box([0.13 * size, 0.028 * size, 0.008], 'light', [0, y, z], 0.002)
  for (const k of SIDES) s.box([0.028 * size, 0.03 * size, 0.008], 'light', [k * 0.078 * size, y + 0.028 * size, z], 0.002)
}

function aerial(s: Sketch, at: V3, lean: number) {
  s.within(at, [0, 0, lean], () => {
    s.drum(0.035, 0.045, 0.04, 'joint', [0, 0, 0])
    s.rod([0, 0, 0], [0, 0.2, 0], 0.016, 'edge')
    s.box([0.085, 0.085, 0.085], 'amber', [0, 0.24, 0], 0.014)
  })
}

const heads: Record<string, (s: Sketch) => void> = {
  // Two eyes, each in a housing of its own that droops a little to its side, on a long neck.
  goggles(s) {
    s.drum(0.07, 0.08, 0.3, 'joint', [0, 0.24, 0])
    s.within([0, 0, 0.08], [0, 0, 0], () => {
      s.box([0.3, 0.12, 0.24], 'joint', [0, 0.39, -0.04], 0.03)
      s.drum(0.05, 0.05, 0.5, 'edge', [0, 0.46, -0.05], ACROSS)
      for (const k of SIDES) s.within([k * 0.285, 0.64, 0], [-0.03, k * 0.04, -k * 0.12], () => {
        s.pipBox([0.53, 0.52, 0.56], 0.1, 'shell', [0, 0, 0])
        s.pipBox([0.49, 0.48, 0.1], 0.1, 'panel', [0, 0, 0.25])
        s.pipBox([0.4, 0.39, 0.06], 0.07, 'glass', [0, 0, 0.285], 0.012)
        eye(s, 0, 0, 0.318, 1.15)
        s.box([0.56, 0.05, 0.3], 'panel', [0, 0.265, 0.2], 0.02)
        s.box([0.07, 0.16, 0.2], 'panel', [k * 0.285, 0, 0.02], 0.03)
        for (let i = 0; i < 3; i++) s.box([0.02, 0.2, 0.022], 'gap', [k * 0.262, 0, -0.22 + i * 0.05], 0.004)
      })
      s.box([0.16, 0.16, 0.3], 'joint', [0, 0.64, -0.05], 0.03)
      aerial(s, [0.45, 0.9, -0.14], -0.12)
    })
    s.box([0.2, 0.28, 0.14], 'joint', [0, 0.8, 0], 0.03)
  },
  // One screen for a face: PIP's own.
  screen(s) {
    s.within([0, 0, 0.03], [0, 0, 0], () => {
      s.pipBox([1.12, 0.8, 0.6], 0.14, 'shell', [0, 0.53, 0])
      s.pipBox([0.98, 0.66, 0.08], 0.12, 'panel', [0, 0.53, 0.295])
      s.pipBox([0.86, 0.54, 0.06], 0.09, 'glass', [0, 0.53, 0.32], 0.012)
      for (const k of SIDES) {
        eye(s, k * 0.19, 0.58, 0.352, 1.2)
        s.box([0.1, 0.26, 0.26], 'panel', [k * 0.585, 0.5, 0], 0.04)
        s.box([0.05, 0.15, 0.15], 'joint', [k * 0.64, 0.5, 0], 0.03)
      }
      smile(s, 0.41, 0.352, 1.15)
      for (let i = 0; i < 5; i++) s.box([0.5, 0.02, 0.02], 'gap', [0, 0.36 + i * 0.075, -0.3], 0.004)
      aerial(s, [-0.38, 0.93, -0.07], 0.1)
    })
  },
  // A round helmet with its visor up, and headphones on.
  dome(s) {
    s.within([0, 0, 0.03], [0, 0, 0], () => {
      s.box([1.06, 0.76, 0.66], 'shell', [0, 0.51, 0], 0.3)
      s.box([0.9, 0.46, 0.2], 'panel', [0, 0.5, 0.27], 0.095)
      s.box([0.82, 0.38, 0.2], 'glass', [0, 0.5, 0.292], 0.09)
      for (const k of SIDES) {
        eye(s, k * 0.17, 0.53, 0.39, 1.05)
        s.drum(0.2, 0.22, 0.1, 'panel', [k * 0.55, 0.49, 0], sideways(k))
        s.drum(0.14, 0.14, 0.06, 'joint', [k * 0.61, 0.49, 0], ACROSS)
        s.drum(0.06, 0.06, 0.05, 'amber', [k * 0.63, 0.49, 0], ACROSS)
      }
      smile(s, 0.395, 0.39, 0.95)
      const band = new T.TorusGeometry(0.52, 0.035, 10, 48, Math.PI)
      band.scale(1.06, 0.86, 1)
      s.add(band, 'joint', [0, 0.47, 0])
      s.box([0.72, 0.05, 0.16], 'panel', [0, 0.75, 0.28], 0.02, [0.25, 0, 0])
      aerial(s, [0.36, 0.86, -0.13], -0.16)
    })
  },
}

// ---------------------------------------------------------------- bodies: each a box 1.06 wide, standing on 0

/** The collar the head turns on. */
function collar(s: Sketch) {
  s.drum(0.2, 0.24, 0.05, 'joint', [0, 0.93, 0])
  s.ring(0.19, 0.016, 'gap', [0, 0.956, 0], [quarter, 0, 0])
}

/** How much charge it has: three bars of four. */
function gauge(s: Sketch, x: number, y: number, z: number) {
  s.box([0.2, 0.12, 0.02], 'gap', [x, y, z], 0.02)
  for (let i = 0; i < 4; i++) s.box([0.026, 0.07, 0.014], i < 3 ? 'amber' : 'joint', [x - 0.06 + i * 0.04, y, z + 0.01], 0.006)
}

const bodies: Record<string, (s: Sketch) => void> = {
  // A plain box with a hatch in front: what it picks up goes in there.
  crate(s) {
    s.pipBox([1.06, 0.92, 0.86], 0.1, 'shell', [0, 0.47, 0])
    s.pipBox([0.86, 0.4, 0.07], 0.07, 'panel', [0, 0.3, 0.42], 0.02)
    s.box([0.84, 0.02, 0.02], 'gap', [0, 0.535, 0.428], 0.004)
    s.box([0.3, 0.05, 0.06], 'joint', [0, 0.44, 0.46], 0.02)
    for (const k of SIDES) for (const y of [0.16, 0.44]) s.screw([k * 0.37, y, 0.456])
    gauge(s, -0.28, 0.72, 0.43)
    s.drum(0.075, 0.075, 0.03, 'joint', [0.3, 0.72, 0.43], FORWARD)
    s.drum(0.05, 0.05, 0.04, 'light', [0.3, 0.72, 0.43], FORWARD)
    for (let i = 0; i < 4; i++) s.box([0.18, 0.014, 0.02], 'gap', [0.02, 0.67 + i * 0.033, 0.424], 0.004)
    for (const k of SIDES) {
      s.box([0.03, 0.62, 0.6], 'panel', [k * 0.525, 0.47, -0.02], 0.014)
      for (const z of [-0.25, 0.2]) for (const y of [0.24, 0.7]) s.screw([k * 0.541, y, z], ACROSS)
    }
    for (let i = 0; i < 7; i++) s.box([0.05, 0.56, 0.07], 'joint', [-0.3 + i * 0.1, 0.48, -0.44], 0.015)
  },
  // A travelling case: round corners, two straps, a handle behind.
  suitcase(s) {
    s.box([1.06, 0.9, 0.82], 'shell', [0, 0.47, 0], 0.2)
    for (const k of SIDES) {
      s.box([0.1, 0.93, 0.86], 'panel', [k * 0.28, 0.47, 0], 0.049)
      s.box([0.13, 0.1, 0.05], 'edge', [k * 0.28, 0.6, 0.43], 0.02)
      s.screw([k * 0.28, 0.3, 0.432])
      s.rod([k * 0.16, 0.8, -0.36], [k * 0.16, 0.8, -0.5], 0.025, 'joint')
    }
    s.rod([-0.18, 0.8, -0.5], [0.18, 0.8, -0.5], 0.03, 'rubber')
    s.ring(0.13, 0.02, 'joint', [0, 0.42, 0.405])
    s.drum(0.115, 0.115, 0.03, 'gap', [0, 0.42, 0.4], FORWARD)
    for (let i = 0; i < 5; i++) s.drum(0.012, 0.012, 0.04, 'joint', [Math.cos(i * 1.2566) * 0.06, 0.42 + Math.sin(i * 1.2566) * 0.06, 0.41], FORWARD, 10)
    s.drum(0.03, 0.03, 0.04, 'light', [0, 0.42, 0.41], FORWARD)
    gauge(s, 0, 0.7, 0.412)
  },
  // A tool chest: two drawers below, its lid on top.
  toolbox(s) {
    s.box([1.06, 0.62, 0.84], 'shell', [0, 0.33, 0], 0.06)
    s.box([0.94, 0.34, 0.74], 'shell', [0, 0.77, 0], 0.09)
    for (const y of [0.18, 0.44]) {
      s.box([0.92, 0.22, 0.05], 'panel', [0, y, 0.42], 0.024)
      s.box([0.34, 0.035, 0.05], 'edge', [0, y + 0.03, 0.46], 0.015)
      s.box([0.14, 0.05, 0.01], 'gap', [-0.33, y + 0.03, 0.447], 0.004)
    }
    gauge(s, -0.2, 0.77, 0.375)
    s.drum(0.06, 0.06, 0.05, 'light', [0.24, 0.77, 0.37], FORWARD)
    s.ring(0.065, 0.012, 'joint', [0.24, 0.77, 0.39])
    for (const k of SIDES) {
      s.box([0.04, 0.2, 0.16], 'edge', [k * 0.52, 0.6, 0.3], 0.015)
      for (const z of [-0.25, 0, 0.25]) s.screw([k * 0.532, 0.2, z], ACROSS)
    }
    for (let i = 0; i < 5; i++) s.box([0.6, 0.03, 0.05], 'joint', [0, 0.2 + i * 0.09, -0.42], 0.01)
  },
}

// ---------------------------------------------------------------- what it rolls on

/** The bed the body is set down on, with the battery that ends up inside it: that is also what the arm holds it by. */
function chassis(s: Sketch, length: number, axleY: number, axleZ: number) {
  s.box([1.08, 0.13, length], 'joint', [0, 0.255, 0], 0.03)
  // A cheek at either side, outside the body, carries the axle.
  for (const k of SIDES) {
    s.box([0.02, axleY - 0.14, 0.2], 'joint', [k * 0.542, axleY / 2 + 0.15, axleZ], 0.008)
    s.drum(0.06, 0.06, 0.12, 'joint', [k * 0.61, axleY, axleZ], ACROSS)
  }
  s.box([0.5, 0.26, 0.34], 'panel', [0, 0.45, 0], 0.03)
  s.box([0.52, 0.05, 0.36], 'gap', [0, 0.5, 0], 0.01)
  for (const k of SIDES) s.box([0.05, 0.08, 0.1], 'joint', [k * 0.16, 0.6, 0], 0.015)
  s.box([0.37, 0.04, 0.1], 'rubber', [0, 0.64, 0], 0.015)
}

/** A pair on one axle, left and right, in a group of their own that turns about it. */
interface Axle { object: T.Object3D; radius: number }
function axle(radius: number, y: number, z: number, draw: (s: Sketch, side: number) => void): Axle {
  const s = new Sketch()
  for (const k of SIDES) draw(s, k)
  const { object } = s.finish('robot-wheel')
  object.position.set(0, y * UNIT, z * UNIT)
  return { object, radius: radius * UNIT }
}
const turnAll = (axles: readonly Axle[]) => (distance: number) => { for (const { object, radius } of axles) object.rotation.x = distance / radius }

/** What a tyre or a track runs on, its dish to the outside. */
function hub(s: Sketch, side: number, x: number, r: number, width: number) {
  const half = width / 2
  s.turned([[0.0001, -half], [r * 0.95, -half], [r, 0.02 - half], [r, half - 0.02], [r * 0.9, half], [r * 0.74, half], [r * 0.66, half - 0.03], [r * 0.3, half - 0.03], [r * 0.26, half + 0.01], [0.0001, half + 0.01]], 'panel', sideways(side), [side * x, 0, 0])
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2
    s.drum(r * 0.1, r * 0.1, 0.03, 'gap', [side * (x + half - 0.03), Math.sin(a) * r * 0.48, Math.cos(a) * r * 0.48], ACROSS, 12)
  }
  s.screw([side * (x + half + 0.012), 0, 0], ACROSS, r * 0.12)
}

/** The tightest belt round some rollers, each [z, y, radius]: counter-clockwise, seen from the robot's left. */
function belt(rollers: readonly (readonly [number, number, number])[]): Point[] {
  const points = rollers.flatMap(([z, y, r]) => Array.from({ length: 60 }, (_, i): Point => [z + Math.cos(i / 30 * Math.PI) * r, y + Math.sin(i / 30 * Math.PI) * r]))
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (sorted: readonly Point[]) => {
    const kept: Point[] = []
    for (const p of sorted) {
      while (kept.length > 1) {
        const [a, b] = [kept[kept.length - 2], kept[kept.length - 1]]
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-9) break
        kept.pop()
      }
      kept.push(p)
    }
    return kept.slice(0, -1)
  }
  return [...half(points), ...half([...points].reverse())]
}

const TRACK_X = 0.71
/** They stand on the lugs: those reach 2 hundredths further out than the belt. */
const ROLLERS = [[-0.36, 0.182, 0.125], [0.4, 0.182, 0.125], [-0.1, 0.57, 0.15]] as const

/** The rubber lugs of both tracks, in one instanced mesh: `roll(distance)` sends them round. */
function trackLinks(path: readonly Point[]) {
  const ends = path.map((from, i) => {
    const to = path[(i + 1) % path.length]
    return { from, to, length: Math.hypot(to[0] - from[0], to[1] - from[1]) }
  })
  const round = ends.reduce((sum, { length }) => sum + length, 0), count = Math.round(round / 0.082)
  const [colour, surface] = MADE_OF.rubber
  const geometry = new RoundedBoxGeometry(0.32 * UNIT, 0.045 * UNIT, 0.042 * UNIT, 1, 0.01 * UNIT)
  const mesh = new T.InstancedMesh(geometry, new T.MeshStandardMaterial({ ...bareMetal[surface], color: colour }), count * 2)
  mesh.name = 'robot-track-links'
  const link = new T.Object3D()
  const roll = (distance: number) => {
    for (let i = 0; i < count; i++) {
      // On the ground the track stays where it is while the robot goes on: under it, the lugs run backwards.
      let left = (((i / count) * round - distance / UNIT) % round + round) % round, k = 0
      while (k < ends.length - 1 && left > ends[k].length) left -= ends[k++].length
      const { from, to, length } = ends[k], share = left / length
      link.rotation.x = -Math.atan2(to[1] - from[1], to[0] - from[0])
      SIDES.forEach((side, j) => {
        link.position.set(side * TRACK_X, from[1] + (to[1] - from[1]) * share, from[0] + (to[0] - from[0]) * share).multiplyScalar(UNIT)
        link.updateMatrix()
        mesh.setMatrixAt(i * 2 + j, link.matrix)
      })
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  roll(0)
  mesh.computeBoundingBox()
  mesh.computeBoundingSphere()
  return { object: mesh, roll }
}

const undercarriages: Record<string, (s: Sketch) => { moving: T.Object3D[]; roll: (distance: number) => void }> = {
  // Rubber tracks round three rollers each, high at the back.
  tracks(s) {
    chassis(s, 0.6, 0.38, -0.05)
    const inner = belt(ROLLERS), outer = belt(ROLLERS.map(([z, y, r]) => [z, y, r + 0.035] as const))
    const guard = belt([[-0.3, 0.22, 0.03], [0.33, 0.22, 0.03], [-0.09, 0.51, 0.04]])
    for (const k of SIDES) {
      s.plate(outer, 0.3, 'rubber', [k * TRACK_X, 0, 0], { hole: inner })
      s.plate(guard, 0.16, 'shell', [k * TRACK_X, 0, 0], { bevel: 0.012 })
      for (const z of [-0.17, 0.02, 0.21]) s.within([0, 0.129, z], [0, 0, 0], () => hub(s, k, TRACK_X, 0.07, 0.25))
    }
    const axles = ROLLERS.map(([z, y, r]) => axle(r, y, z, (w, k) => hub(w, k, TRACK_X, r - 0.005, 0.27)))
    const links = trackLinks(outer), turn = turnAll(axles)
    return { moving: [links.object, ...axles.map(({ object }) => object)], roll: distance => { links.roll(distance); turn(distance) } }
  },
  // Two great tyres under mudguards, and a small wheel behind that keeps it upright.
  duo(s) {
    chassis(s, 0.56, 0.43, 0.03)
    const arc = (r: number, from: number, to: number) => Array.from({ length: 25 }, (_, i): Point => {
      const a = from + (to - from) * i / 24
      return [0.03 + Math.cos(a) * r, 0.43 + Math.sin(a) * r]
    })
    for (const k of SIDES) {
      s.plate([...arc(0.53, 0.72, 2.42), ...arc(0.512, 2.42, 0.72)], 0.31, 'shell', [k * 0.72, 0, 0], { bevel: 0.006 })
    }
    s.drum(0.1, 0.1, 0.1, 'rubber', [0, 0.1, -0.36], ACROSS)
    s.box([0.16, 0.14, 0.06], 'joint', [0, 0.18, -0.3], 0.02)
    const wheels = axle(0.45, 0.45, 0.03, (w, k) => {
      w.turned([[0.26, -0.15], [0.36, -0.16], [0.415, -0.13], [0.43, -0.06], [0.43, 0.06], [0.415, 0.13], [0.36, 0.16], [0.26, 0.15]], 'rubber', ACROSS, [k * 0.72, 0, 0])
      for (let i = 0; i < 22; i++) for (const row of SIDES) {
        const a = i / 22 * Math.PI * 2 + row * 0.07
        w.box([0.15, 0.04, 0.05], 'rubber', [k * 0.72 + row * 0.075, Math.sin(a) * 0.43, Math.cos(a) * 0.43], 0.012, [quarter - a, 0, 0])
      }
      hub(w, k, 0.72, 0.265, 0.28)
    })
    return { moving: [wheels.object], roll: turnAll([wheels]) }
  },
  // Six small wheels on rocking arms, as on a rover.
  rover(s) {
    chassis(s, 0.62, 0.5, 0.14)
    for (const k of SIDES) {
      const x = k * 0.6
      for (const [from, to, r] of [
        [[x, 0.21, -0.42], [x, 0.4, -0.18], 0.032], [[x, 0.21, 0.02], [x, 0.4, -0.18], 0.032],
        [[x, 0.4, -0.18], [x, 0.5, 0.14], 0.036], [[x, 0.5, 0.14], [x, 0.21, 0.46], 0.032],
      ] as const) s.rod([...from], [...to], r, 'edge')
      s.ball(0.045, 'joint', [x, 0.4, -0.18])
    }
    const axles = [-0.42, 0.02, 0.46].map(z => axle(0.21, 0.21, z, (w, k) => {
      w.turned([[0.11, -0.12], [0.17, -0.13], [0.195, -0.1], [0.2, 0], [0.195, 0.1], [0.17, 0.13], [0.11, 0.12]], 'rubber', ACROSS, [k * 0.73, 0, 0])
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * Math.PI * 2
        w.box([0.23, 0.026, 0.03], 'rubber', [k * 0.73, Math.sin(a) * 0.197, Math.cos(a) * 0.197], 0.008, [quarter - a, 0, 0])
      }
      hub(w, k, 0.73, 0.12, 0.23)
    }))
    return { moving: axles.map(({ object }) => object), roll: turnAll(axles) }
  },
}

// ---------------------------------------------------------------- arms

/** Where the shoulder is, out from the side of the body and ahead of its middle. */
const SHOULDER: V3 = [0.155, 0, 0.14]
/** From the shoulder: down to the elbow and up again to the wrist, both to the front. */
const ELBOW = [0.03, -0.12, 0.28] as const
const WRIST = [-0.03, -0.1, 0.56] as const

/** What is at the end of an arm, drawn from the wrist to the front; `k` is the side it is on. */
const hands: Record<string, (s: Sketch, k: number) => void> = {
  // Two broad jaws.
  claw(s) {
    s.box([0.27, 0.15, 0.09], 'panel', [0, 0, 0.05], 0.035)
    for (const j of SIDES) {
      s.box([0.065, 0.13, 0.17], 'shell', [j * 0.115, 0, 0.15], 0.025, [0, j * 0.2, 0])
      s.box([0.055, 0.12, 0.14], 'shell', [j * 0.1, 0, 0.27], 0.022, [0, -j * 0.4, 0])
      s.screw([j * 0.11, 0.07, 0.1], [0, 0, 0], 0.02)
    }
  },
  // Three fingers and a thumb, each with its joints.
  mitten(s) {
    s.box([0.19, 0.13, 0.1], 'panel', [0, 0, 0.055], 0.035)
    for (const [x, y] of [[-0.062, 0.03], [0, 0.04], [0.062, 0.03]] as const) {
      const joint: V3 = [x * 1.15, y + 0.015, 0.2]
      s.rod([x, y, 0.1], joint, 0.024, 'edge')
      s.ball(0.028, 'joint', joint)
      s.rod(joint, [x * 1.1, y - 0.05, 0.27], 0.024, 'shell')
    }
    s.rod([0, -0.05, 0.08], [0, -0.085, 0.17], 0.026, 'edge')
    s.ball(0.028, 'joint', [0, -0.085, 0.17])
    s.rod([0, -0.085, 0.17], [0, -0.045, 0.25], 0.026, 'shell')
  },
  // Three thin fingers round a ring, and the hose that works them.
  tripod(s, k) {
    s.drum(0.075, 0.05, 0.07, 'panel', [0, 0, 0.05], FORWARD)
    for (let i = 0; i < 3; i++) {
      const a = quarter + i / 3 * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), joint: V3 = [x * 0.1, y * 0.1, 0.16]
      s.rod([x * 0.05, y * 0.05, 0.08], joint, 0.02, 'edge')
      s.ball(0.024, 'joint', joint)
      s.rod(joint, [x * 0.035, y * 0.035, 0.25], 0.022, 'shell')
    }
    const hose = new T.CatmullRomCurve3([[k * 0.03, 0.16, -0.56], [k * 0.12, 0.14, -0.35], [k * 0.06, 0.1, -0.15], [0, 0.05, 0]].map(([x, y, z]) => new T.Vector3(x, y, z)))
    s.add(new T.TubeGeometry(hose, 28, 0.012, 8), 'rubber')
  },
}

/** One arm: a rail for the side of the body, and the limb that turns on it. */
function arm(hand: string, k: number) {
  const rail = new Sketch()
  rail.box([0.05, 0.44, 0.13], 'joint', [k * 0.025, 0, 0.12], 0.02)
  rail.box([0.03, 0.38, 0.04], 'gap', [k * 0.05, 0, 0.12], 0.01)
  rail.box([0.11, 0.16, 0.17], 'panel', [k * 0.075, 0, 0.12], 0.035)
  rail.screw([k * 0.133, 0, 0.12], ACROSS, 0.03)

  const limb = new Sketch()
  const elbow: V3 = [k * ELBOW[0], ELBOW[1], ELBOW[2]], wrist: V3 = [k * WRIST[0], WRIST[1], WRIST[2]]
  limb.ball(0.088, 'joint', [0, 0, 0])
  limb.rod([0, 0, 0], elbow, 0.062, 'joint')
  limb.ball(0.088, 'shell', elbow)
  if (hand === 'tripod') {
    limb.rod(elbow, wrist, 0.05, 'edge')
    limb.rod(elbow, [k * 0.004, -0.11, 0.41], 0.085, 'shell')
  } else limb.rod(elbow, wrist, 0.085, 'shell')
  limb.drum(0.082, 0.082, 0.06, 'joint', wrist, FORWARD)
  limb.within(wrist, [0, 0, 0], () => hands[hand](limb, k))

  const object = new T.Group()
  const turning = limb.finish(k < 0 ? 'robot-left-limb' : 'robot-right-limb').object
  turning.position.set(k * SHOULDER[0], SHOULDER[1], SHOULDER[2]).multiplyScalar(UNIT)
  object.add(rail.finish('robot-arm-rail').object, turning)
  return { object, turning }
}

// ---------------------------------------------------------------- each, ready to use

function tidy(object: T.Object3D, name: string) {
  object.name = name
  object.userData.reconEdges = 'bbox'
  object.traverse(o => {
    const mesh = o as T.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = mesh.receiveShadow = true
    // The boxes round them take the pointer.
    mesh.raycast = () => {}
  })
}

/** One of the twelve parts from the drawers. */
export function robotPartModel(slotName: RobotSlot, id: string): RobotPartModel {
  if (!findRobotPart(slotName, id)) throw new Error(`No robot part ${slotName}/${id}`)
  const name = `robot-${slotName}-${id}`
  if (slotName === 'arms') {
    const object = new T.Group()
    const [left, right] = SIDES.map(k => arm(id, k))
    object.add(left.object, right.object)
    tidy(object, name)
    const spread = (open: number) => {
      const x = TOGETHER + (SIDE - TOGETHER) * open
      left.object.position.x = -x
      right.object.position.x = x
    }
    spread(0)
    // Up and still ahead of it: straight up, the hand would be in its ear.
    return { part: slotName, object, spread, wave: up => { right.turning.rotation.x = up ? -1.2 * up : 0 } }
  }
  const s = new Sketch()
  if (slotName === 'wheels') {
    const { moving, roll } = undercarriages[id](s)
    const { object } = s.finish(name)
    object.add(...moving)
    const names = moving.map(o => o.name)
    tidy(object, name)
    moving.forEach((o, i) => { o.name = names[i] })
    return { part: slotName, object, roll }
  }
  if (slotName === 'head') {
    neck(s)
    heads[id](s)
    slot(s)
  } else {
    bodies[id](s)
    collar(s)
  }
  const { object, light } = s.finish(name)
  tidy(object, name)
  return { part: slotName, object, light }
}

/** The robot's brain: the green board made on the circuit bench, its gold contacts down, a grip along its upper edge. */
export function robotBrainModel(): RobotPartModel {
  const s = new Sketch()
  s.box([0.34, 0.36, 0.022], 'board', [0, 0.18, 0], 0.01)
  for (let i = 0; i < 9; i++) s.box([0.02, 0.06, 0.026], 'gold', [-0.13 + i * 0.0325, 0.035, 0], 0.002)
  s.box([0.38, 0.07, 0.05], 'panel', [0, 0.37, 0], 0.02)
  s.box([0.13, 0.13, 0.03], 'gap', [-0.04, 0.2, 0.01], 0.008)
  for (const y of [0.25, 0.19, 0.13]) s.box([0.05, 0.035, 0.03], 'joint', [0.1, y, 0.01], 0.005)
  // One lamp for each of its five circuits.
  for (let i = 0; i < 5; i++) s.ball(0.012, 'light', [-0.13 + i * 0.065, 0.315, 0.014])
  const { object, light } = s.finish('robot-brain')
  tidy(object, 'robot-brain')
  return { part: 'brain', object, light }
}
