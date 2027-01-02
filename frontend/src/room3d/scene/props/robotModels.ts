import * as T from 'three'
import { findRobotPart, type RobotSlot } from '../../../shared/robot/robotParts'
import { Model, type V3 } from '../geometry'
import type { AssemblyPart } from '../../lab/robot/workshop'

/**
 * The visitor's robot, out of plain three.js shapes: bright enamel over dark steel with brass rivets, bare round lenses for
 * eyes, something to roll on and hands that hang. Nothing of PIP's: no cream box, no dark screen of a face, no antenna.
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

const STEEL = '#3a3d42', DARK = '#232427', BRASS = '#c79a4b', PALE = '#efe4cd', RUBBER = '#26262a'
const quarter = Math.PI / 2
const enamel = { clay: { roughness: 0.42, metalness: 0.04 }, metal: { roughness: 0.4, metalness: 0.5 } }

export interface RobotPartModel {
  part: AssemblyPart
  object: T.Group
  /** The lenses of a head, the lamp of the brain: 0 dark … 1 lit. */
  light?: (level: number) => void
  /** Arms: 0 side by side, as they lie in the drawer … 1 as wide as the body they go on. */
  spread?: (open: number) => void
  /** Arms: how far the right one is raised, 0 … 1. */
  wave?: (up: number) => void
}

function lathe(m: Model, profile: readonly (readonly [number, number])[], colour: string, at: V3 = [0, 0, 0]) {
  m.add(new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), 32), colour, at)
}

/** A ring of brass rivets round a part. */
function rivets(m: Model, y: number, radius: number, count: number) {
  for (let i = 0; i < count; i++) {
    const a = (i + 0.5) / count * Math.PI * 2
    m.ball([Math.cos(a) * radius, y, Math.sin(a) * radius], [0.0022, 0.0022, 0.0022], BRASS, undefined, 'metal')
  }
}

const darker = (colour: string, k = 0.72) => `#${new T.Color(colour).multiplyScalar(k).getHexString()}`

// ---------------------------------------------------------------- heads

/** A lens in a steel ring, looking along +z; what it shines is its own, so a head lights up by itself. */
function lens(m: Model, holder: T.Group, glass: T.Material, [x, y, z]: V3, r: number) {
  m.cylinder([x, y, z], r * 1.28, r * 1.28, 0.008, STEEL, 'metal', [quarter, 0, 0])
  m.cylinder([x, y, z + 0.003], r * 1.1, r * 1.1, 0.006, DARK, 'clay', [quarter, 0, 0])
  const eye = new T.Mesh(new T.SphereGeometry(r, 20, 12), glass)
  eye.position.set(x, y, z + 0.005)
  eye.scale.z = 0.42
  holder.add(eye)
}

/** The slot on top that the brain goes into. */
function slot(m: Model, y = GRIP_Y.head) {
  m.box([0, y - 0.004, 0], [0.046, 0.008, 0.015], STEEL, 0.002, undefined, 'metal')
  m.box([0, y + 0.0003, 0], [0.036, 0.0008, 0.006], '#0d0d0e', 0)
}

const neck = (m: Model) => m.cylinder([0, 0.006, 0], 0.018, 0.022, 0.012, STEEL, 'metal')

const heads: Record<string, (m: Model, colour: string, eye: (at: V3, r: number) => void) => void> = {
  // A half dome on a pale band, two lenses wide apart.
  dome(m, colour, eye) {
    neck(m)
    m.cylinder([0, 0.018, 0], 0.045, 0.045, 0.014, PALE)
    rivets(m, 0.018, 0.0452, 12)
    m.add(new T.SphereGeometry(0.044, 32, 14, 0, Math.PI * 2, 0, quarter), colour, [0, 0.025, 0], undefined, [1, 1.1, 1])
    for (const s of [-1, 1]) {
      eye([s * 0.018, 0.041, 0.037], 0.0115)
      m.cylinder([s * 0.046, 0.03, 0], 0.009, 0.009, 0.008, darker(colour), 'clay', [0, 0, quarter])
    }
  },
  // A pair of field glasses on a stalk, with brows.
  goggles(m, colour, eye) {
    neck(m)
    m.cylinder([0, 0.02, 0], 0.01, 0.012, 0.022, STEEL, 'metal')
    m.box([0, 0.048, -0.004], [0.03, 0.03, 0.036], darker(colour), 0.005)
    m.box([0, 0.066, -0.002], [0.05, 0.014, 0.022], darker(colour), 0.004)
    for (const s of [-1, 1]) {
      m.cylinder([s * 0.0225, 0.045, 0.002], 0.0215, 0.019, 0.05, colour, 'clay', [quarter, 0, 0])
      m.cylinder([s * 0.0225, 0.045, -0.024], 0.0165, 0.0165, 0.006, PALE, 'clay', [quarter, 0, 0])
      eye([s * 0.0225, 0.045, 0.026], 0.0145)
      m.box([s * 0.0225, 0.0655, 0.024], [0.03, 0.005, 0.012], PALE, 0.002, [0, 0, s * -0.22])
    }
  },
  // A bell with one great eye.
  bell(m, colour, eye) {
    neck(m)
    lathe(m, [[0.0001, 0.012], [0.05, 0.012], [0.05, 0.017], [0.043, 0.026], [0.038, 0.044], [0.032, 0.06], [0.02, 0.07], [0.0001, 0.0725]], colour)
    m.cylinder([0, 0.0145, 0], 0.0512, 0.0512, 0.006, PALE)
    rivets(m, 0.0225, 0.0455, 10)
    eye([0, 0.042, 0.039], 0.0185)
  },
}

// ---------------------------------------------------------------- bodies

/** A dial on the chest, and the collar the head goes on. */
function trunk(m: Model, front: number, colour: string) {
  m.cylinder([0, 0.088, 0], 0.024, 0.027, 0.008, STEEL, 'metal')
  m.cylinder([0, 0.05, front], 0.0145, 0.0145, 0.005, STEEL, 'metal', [quarter, 0, 0])
  m.cylinder([0, 0.05, front + 0.002], 0.012, 0.012, 0.004, PALE, 'clay', [quarter, 0, 0])
  m.box([0.002, 0.053, front + 0.0045], [0.0016, 0.009, 0.001], '#b5342b', 0, [0, 0, -0.6])
  for (const x of [-0.011, 0, 0.011]) m.cylinder([x, 0.0265, front - 0.0005], 0.0032, 0.0032, 0.005, x ? BRASS : darker(colour), 'metal', [quarter, 0, 0])
  for (const s of [-1, 1]) m.cylinder([s * 0.045, 0.072, 0], 0.0125, 0.0125, 0.012, STEEL, 'metal', [0, 0, quarter])
}

const bodies: Record<string, (m: Model, colour: string) => void> = {
  barrel(m, colour) {
    lathe(m, [[0.0001, 0], [0.036, 0], [0.041, 0.02], [0.043, 0.044], [0.041, 0.068], [0.035, 0.086], [0.0001, 0.086]], colour)
    for (const [y, r] of [[0.013, 0.0402], [0.0775, 0.0388]] as const) {
      m.cylinder([0, y, 0], r + 0.001, r + 0.001, 0.007, PALE)
      rivets(m, y, r + 0.0012, 14)
    }
    trunk(m, 0.0425, colour)
  },
  crate(m, colour) {
    m.box([0, 0.043, 0], [0.084, 0.086, 0.068], colour, 0.009)
    m.box([0, 0.009, 0], [0.088, 0.008, 0.072], PALE, 0.003)
    m.box([0, 0.078, 0], [0.088, 0.008, 0.072], PALE, 0.003)
    for (const x of [-1, 1]) for (const y of [0.021, 0.066]) m.ball([x * 0.034, y, 0.0345], [0.0025, 0.0025, 0.0018], BRASS, undefined, 'metal')
    for (let i = 0; i < 4; i++) m.box([0, 0.026 + i * 0.011, -0.0345], [0.045, 0.004, 0.002], DARK, 0.0005)
    trunk(m, 0.0345, colour)
  },
  pear(m, colour) {
    lathe(m, [[0.0001, 0], [0.034, 0], [0.0445, 0.012], [0.0475, 0.028], [0.044, 0.046], [0.0355, 0.064], [0.029, 0.08], [0.027, 0.086], [0.0001, 0.086]], colour)
    m.cylinder([0, 0.004, 0], 0.0385, 0.0375, 0.008, PALE)
    rivets(m, 0.0745, 0.0315, 10)
    trunk(m, 0.0425, colour)
  },
}

// ---------------------------------------------------------------- what it rolls on

/** The axle box under the body: what every kind has in common. */
function deck(m: Model, colour: string, size: V3) {
  m.box([0, 0.046, 0], size, colour, 0.005)
  m.cylinder([0, 0.0605, 0], 0.028, 0.031, 0.011, STEEL, 'metal')
}

/** A wheel on the x axle: a tyre, its rim and a hub cap on the outside. */
function wheel(m: Model, [x, z]: readonly [number, number], r: number, width: number, colour: string) {
  const side = Math.sign(x)
  m.cylinder([x, r, z], r, r, width, RUBBER, 'clay', [0, 0, quarter])
  m.cylinder([x + side * 0.001, r, z], r * 0.72, r * 0.72, width + 0.0015, colour, 'clay', [0, 0, quarter])
  m.cylinder([x + side * 0.002, r, z], r * 0.3, r * 0.3, width + 0.003, PALE, 'clay', [0, 0, quarter])
}

const undercarriages: Record<string, (m: Model, colour: string) => void> = {
  // Two large wheels, and a ball behind to keep it upright.
  duo(m, colour) {
    deck(m, darker(colour, 0.85), [0.062, 0.022, 0.05])
    for (const s of [-1, 1]) wheel(m, [s * 0.041, 0], 0.036, 0.015, colour)
    m.cylinder([0, 0.024, -0.026], 0.008, 0.008, 0.024, STEEL, 'metal')
    m.ball([0, 0.009, -0.026], [0.009, 0.009, 0.009], PALE)
  },
  tracks(m, colour) {
    deck(m, colour, [0.06, 0.02, 0.07])
    for (const s of [-1, 1]) {
      // The belt: two half rounds and what is between them, and its cleats.
      for (const z of [-0.032, 0.032]) m.cylinder([s * 0.04, 0.021, z], 0.021, 0.021, 0.018, RUBBER, 'clay', [0, 0, quarter])
      m.box([s * 0.04, 0.021, 0], [0.018, 0.042, 0.064], RUBBER, 0)
      for (let i = 0; i < 7; i++) for (const y of [0.0008, 0.0412]) m.box([s * 0.04, y, -0.033 + i * 0.011], [0.0184, 0.0024, 0.004], '#3b3b40', 0)
      m.box([s * 0.0495, 0.021, 0], [0.002, 0.018, 0.07], colour, 0.001)
      for (const z of [-0.032, 0, 0.032]) m.cylinder([s * 0.05, 0.021, z], 0.0095, 0.0095, 0.003, PALE, 'clay', [0, 0, quarter])
    }
  },
  quad(m, colour) {
    deck(m, colour, [0.058, 0.02, 0.084])
    for (const z of [-0.031, 0.031]) {
      m.rod([-0.04, 0.023, z], [0.04, 0.023, z], 0.004, STEEL)
      m.box([0, 0.032, z], [0.014, 0.02, 0.01], STEEL, 0.002, undefined, 'metal')
      for (const s of [-1, 1]) wheel(m, [s * 0.041, z], 0.023, 0.014, colour)
    }
    m.box([0, 0.044, 0.044], [0.046, 0.009, 0.006], PALE, 0.002)
  },
}

// ---------------------------------------------------------------- arms

/** What is at the end of an arm that hangs 5.5 cm from its shoulder; `s` is the side it is on. */
const hands: Record<string, (m: Model, colour: string, s: number) => void> = {
  claw(m, colour) {
    m.cylinder([0, -0.055, 0.006], 0.0085, 0.0085, 0.009, colour)
    for (const k of [-1, 1]) {
      m.rod([0, -0.057, 0.006 + k * 0.004], [0, -0.066, 0.006 + k * 0.011], 0.0036, colour, 'clay')
      m.rod([0, -0.066, 0.006 + k * 0.011], [0, -0.0765, 0.006 + k * 0.0045], 0.0032, colour, 'clay')
    }
  },
  mitten(m, colour, s) {
    m.cylinder([0, -0.05, 0.005], 0.0095, 0.008, 0.007, PALE)
    m.ball([0, -0.064, 0.007], [0.0095, 0.0135, 0.0115], colour)
    m.ball([s * -0.004, -0.058, 0.0175], [0.0045, 0.0085, 0.005], colour, [-0.5, 0, 0])
  },
  magnet(m, colour) {
    m.cylinder([0, -0.052, 0.006], 0.0065, 0.0065, 0.007, STEEL, 'metal')
    m.add(new T.TorusGeometry(0.0095, 0.004, 10, 20, Math.PI), colour, [0, -0.0655, 0.006], [0, quarter, 0])
    for (const k of [-1, 1]) {
      m.cylinder([0, -0.068, 0.006 + k * 0.0095], 0.004, 0.004, 0.006, colour)
      m.cylinder([0, -0.0745, 0.006 + k * 0.0095], 0.004, 0.004, 0.007, PALE, 'metal')
    }
  },
}

function arm(hand: string, colour: string, s: number) {
  const m = new Model()
  m.ball([0, 0, 0], [0.0125, 0.0125, 0.0125], colour)
  m.cylinder([s * 0.011, 0, 0], 0.005, 0.005, 0.004, BRASS, 'metal', [0, 0, quarter])
  m.rod([0, 0, 0], [s * 0.004, -0.026, -0.002], 0.0055, STEEL)
  m.ball([s * 0.004, -0.027, -0.002], [0.0075, 0.0075, 0.0075], darker(colour))
  m.rod([s * 0.004, -0.027, -0.002], [0, -0.051, 0.005], 0.005, STEEL)
  hands[hand](m, colour, s)
  return m.finish(enamel)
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
      material.color.lerpColors(dark, lit, level * 0.6)
    },
  }
}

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
  const choice = findRobotPart(slotName, id)
  if (!choice) throw new Error(`No robot part ${slotName}/${id}`)
  const { colour } = choice
  const name = `robot-${slotName}-${id}`
  if (slotName === 'arms') {
    const object = new T.Group()
    const [left, right] = [-1, 1].map(s => arm(id, colour, s))
    object.add(left, right)
    const spread = (open: number) => {
      const x = TOGETHER + (SHOULDER - TOGETHER) * open
      left.position.x = -x
      right.position.x = x
      left.rotation.z = -0.16 * open
      right.rotation.z = 0.16 * open
    }
    spread(0)
    return {
      part: slotName, object: tidy(object, name), spread,
      wave: up => {
        right.rotation.x = -2.5 * up
      },
    }
  }
  const m = new Model()
  if (slotName === 'head') {
    const glass = lamp('#15191c', '#ffe08a', 1.5)
    const object = new T.Group()
    heads[id](m, colour, (at, r) => lens(m, object, glass.material, at, r))
    slot(m)
    object.add(m.finish(enamel))
    return { part: slotName, object: tidy(object, name), light: glass.set }
  }
  ;(slotName === 'body' ? bodies : undercarriages)[id](m, colour)
  return { part: slotName, object: tidy(m.finish(enamel), name) }
}

/** The robot's brain: a little green board on edge, its pins down, a lamp at its upper corner. */
export function robotBrainModel(): RobotPartModel {
  const m = new Model()
  m.box([0, 0.02, 0], [0.034, 0.032, 0.0024], '#1f7a45', 0.0006)
  for (const z of [-0.0016, 0.0016]) m.box([0, 0.014, z], [0.013, 0.012, 0.0016], '#141416', 0.0005)
  for (let i = 0; i < 7; i++) m.box([-0.0135 + i * 0.0045, 0.003, 0], [0.0022, 0.006, 0.003], BRASS, 0, undefined, 'metal')
  for (const [x, c] of [[-0.011, '#e2b733'], [-0.0055, '#c9b48a']] as const) m.box([x, 0.0285, 0.0016], [0.0035, 0.0055, 0.002], c, 0.0005)
  const glow = lamp('#3a1512', '#7dff9a', 1.6)
  const object = new T.Group()
  const led = new T.Mesh(new T.SphereGeometry(0.003, 10, 8), glow.material)
  led.position.set(0.011, 0.0295, 0.0018)
  object.add(m.finish(enamel), led)
  return { part: 'brain', object: tidy(object, 'robot-brain'), light: glow.set }
}
