import * as T from 'three'
import { buddyStops } from './buddyMap'
import { MUG_FALL_TURN } from './deskObjects'
import type { KnockItem, KnockPose, KnockStyle } from './knockOver'

/** How one item moves when it is knocked, in its parent's frame. */
export interface KnockRigSpec {
  object: T.Object3D
  /** A point on the edge it tips over. */
  pivot: T.Vector3
  /** The edge's direction (unit): a positive turn about it tips the item over. */
  axis: T.Vector3
  /** Radians about `axis` at tip 1. */
  angle: number
  /** Where a shove carries it, at slide 1. */
  slide?: T.Vector3
  /** Radians it spins about its own up on the way, at slide 1. */
  spin?: number
  /** Hidden while it is tipped over (the mug's steam). */
  hide?: T.Object3D[]
}

/** Puts an item in a pose: tipped about its edge, shoved and spun, from where it was built. */
export function knockRig({ object, pivot, axis, angle, slide, spin = 0, hide = [] }: KnockRigSpec) {
  const homePosition = object.position.clone()
  const homeQuaternion = object.quaternion.clone()
  const up = new T.Vector3(0, 1, 0)
  const tilt = new T.Quaternion(), turn = new T.Quaternion(), v = new T.Vector3()
  return ({ tip, slide: carried }: KnockPose) => {
    tilt.setFromAxisAngle(axis, tip * angle)
    turn.setFromAxisAngle(up, spin * carried)
    object.quaternion.copy(tilt).multiply(turn).multiply(homeQuaternion)
    v.copy(homePosition).sub(pivot).applyQuaternion(tilt).add(pivot)
    if (slide) v.addScaledVector(slide, carried)
    object.position.copy(v)
    // A rattle on its foot keeps the steam; over it goes, the steam goes.
    const upright = Math.abs(tip) < 0.1 && carried < 0.05
    for (const o of hide) o.visible = upright
  }
}

/** How each item goes over. */
export const KNOCK_STYLES: Record<KnockItem, KnockStyle> = { mug: 'topple', tape: 'shove' }

/**
 * Where PIP stands to knock each one: the free strip between the mug and the MacBook; the walnut
 * at the bench's left end, beside the tape.
 */
export const KNOCK_STOPS: Record<KnockItem, number> = {
  mug: buddyStops.findIndex(s => s.name === 'macbook'),
  tape: buddyStops.findIndex(s => s.name === 'bench-solder'),
}

/** Where PIP runs off to hide afterwards: behind the tool cart at the bench's end. */
export const KNOCK_HIDE = buddyStops.findIndex(s => s.name === 'behind-cart')
/** How far each reaches round its middle, for PIP stepping up to it (metres). */
export const KNOCK_REACH: Record<KnockItem, number> = { mug: 0.05, tape: 0.035 }

/** The mug's foot: radius and height of its rim in the coaster's frame (deskObjects' buildCoffeeMug). */
const MUG_FOOT = { radius: 0.058, y: 0.012 }
/**
 * Over onto its side, a little past a right angle: its lip comes down on the desk beyond the
 * coaster (0.112 m of mug, 6 mm wider at the lip than at its foot, the foot 12 mm up).
 */
export const MUG_TIP = Math.PI / 2 + 0.054
/** The roll of tape: radius, half its width; how far it skids and spins. */
const TAPE = { radius: 0.033, half: 0.0125, skid: 0.05, spin: 1.3, lift: 1 }

/**
 * The spilt coffee for a pose: the drops fly out from the lip as it lands and run into the puddle,
 * which spreads from the lip (and dries back to nothing as the mug is stood up). The coffee in the
 * mug is gone while any lies on the desk.
 */
export function spillRig(spill: T.Object3D, coffee: T.Object3D | null) {
  const anchor = spill.getObjectByName('coffee-puddle-anchor')
  const puddle = spill.getObjectByName('coffee-puddle') as T.Mesh | undefined
  const material = puddle?.material as T.MeshStandardMaterial | undefined
  const sheen = (spill.getObjectByName('coffee-sheen') as T.Mesh | undefined)?.material as T.MeshStandardMaterial | undefined
  const drops = spill.children.filter(o => o.name === 'coffee-drop')
  // Each drop's flight, seeded: from the lip, out and away from the mug, up and down onto the desk.
  const flights = drops.map((_, i) => {
    const a = -Math.PI / 2 + ((i / Math.max(1, drops.length - 1)) - 0.5) * 2.1 + Math.sin(i * 12.9898) * 0.15
    const speed = 0.3 + 0.18 * Math.abs(Math.sin(i * 78.233))
    return { vx: Math.cos(a) * speed, vz: Math.sin(a) * speed, vy: 0.42 + 0.3 * Math.abs(Math.sin(i * 3.7)) }
  })
  const LIP = { y: 0.03, z: -0.16 }
  const FLIGHT = 0.45
  /** Where a drop comes down: up from the lip and back to the desk (y = 0.002). */
  const landing = flights.map(({ vx, vy, vz }) => {
    const t = (vy + Math.sqrt(vy * vy + 4 * 4.9 * (LIP.y - 0.002))) / (2 * 4.9)
    return { t, x: vx * t, z: LIP.z + vz * t }
  })
  return ({ spill: spread, splash }: KnockPose) => {
    spill.visible = spread > 0 || splash >= 0
    if (coffee) coffee.visible = spread <= 0 && splash < 0
    if (anchor && material) {
      anchor.visible = spread > 0
      anchor.scale.set(0.2 + 0.7 * spread, 1, 0.2 + 0.7 * spread)
      material.opacity = 0.9 * Math.min(1, spread * 5)
      if (sheen) sheen.opacity = 0.28 * Math.min(1, spread * 5)
    }
    drops.forEach((drop, i) => {
      const { vx, vy, vz } = flights[i]
      const t = splash < 0 ? Infinity : splash * FLIGHT
      if (t < landing[i].t) {
        // In the air.
        drop.visible = true
        drop.position.set(vx * t, LIP.y + vy * t - 4.9 * t * t, LIP.z + vz * t)
        drop.scale.setScalar(1)
        return
      }
      // Down: a flat splatter where it landed, for as long as the puddle lies there.
      drop.visible = splash >= 0 || spread > 0
      drop.position.set(landing[i].x, 0.0015, landing[i].z)
      const k = splash >= 0 ? 1 : spread
      drop.scale.set(1.8 * k, 0.15, 1.8 * k)
    })
  }
}

export interface KnockableParts {
  /** The mug (its group on the coaster), the coaster's group, the steam's holder and the spill. */
  mug: { cup: T.Object3D; mug: T.Object3D; steam: T.Object3D; spill?: T.Object3D }
  /** The roll of Kapton tape among the bench's accessories. */
  tape: T.Object3D | null
}

/**
 * The rigs for the room's knockable things. The mug falls across the room view, beside where PIP
 * stands, so its spilt coffee shows (in the coaster's frame: over its foot toward -z turned by
 * MUG_FALL_TURN, the handle, on +x, turning up). The tape skids toward the chair (bench-local -z),
 * away from PIP.
 */
export function knockRigs({ mug, tape }: KnockableParts) {
  const up = new T.Vector3(0, 1, 0)
  const toward = new T.Vector3(0, 0, -1)
  const falls = toward.clone().applyAxisAngle(up, MUG_FALL_TURN)
  const mugRig = knockRig({
    object: mug.mug,
    pivot: new T.Vector3(0, MUG_FOOT.y, 0).addScaledVector(falls, MUG_FOOT.radius).add(mug.mug.position),
    axis: up.clone().cross(falls).normalize(),
    angle: MUG_TIP,
    hide: [mug.steam],
  })
  const spilt = mug.spill ? spillRig(mug.spill, mug.mug.getObjectByName('coffee-surface') ?? null) : () => {}
  const tapeRig = tape
    ? knockRig({
        object: tape,
        // Its leading edge, on the bench, ahead of it as it skids.
        pivot: tape.position.clone().add(new T.Vector3(0, -TAPE.half, 0)).addScaledVector(toward, TAPE.radius),
        axis: new T.Vector3(0, 1, 0).cross(toward).normalize(),
        angle: TAPE.lift,
        slide: toward.clone().multiplyScalar(TAPE.skid),
        spin: TAPE.spin,
      })
    : () => {}
  return (item: KnockItem, pose: KnockPose) => {
    if (item === 'mug') {
      mugRig(pose)
      spilt(pose)
    } else tapeRig(pose)
  }
}
