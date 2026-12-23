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
  /** Hidden while it is tipped over (the mug's steam). */
  hide?: T.Object3D[]
}

/** Puts an item in a pose: tipped about its edge, from where it was built. */
export function knockRig({ object, pivot, axis, angle, hide = [] }: KnockRigSpec) {
  const homePosition = object.position.clone()
  const homeQuaternion = object.quaternion.clone()
  const tilt = new T.Quaternion(), v = new T.Vector3()
  return ({ tip }: KnockPose) => {
    tilt.setFromAxisAngle(axis, tip * angle)
    object.quaternion.copy(tilt).multiply(homeQuaternion)
    v.copy(homePosition).sub(pivot).applyQuaternion(tilt).add(pivot)
    object.position.copy(v)
    // A rattle on its foot keeps the steam; over it goes, the steam goes.
    const upright = Math.abs(tip) < 0.1
    for (const o of hide) o.visible = upright
  }
}

/** How each item goes over. */
export const KNOCK_STYLES: Record<KnockItem, KnockStyle> = { mug: 'topple', tape: 'roll' }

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
/**
 * The roll of tape: its radius and half its width, and how far it rolls (bench-local -x, along the
 * walnut toward the bench's end: past PIP's toes, clear of the power supply and off the mat).
 */
export const TAPE_ROLL = { radius: 0.033, half: 0.0125, distance: 0.28 } as const

/**
 * The roll for a pose: flipped up onto its edge (about the way it rolls), rolling along on it (its
 * turn about its own axis just what the distance takes), and flat again where it stops. Its loose
 * end stays stuck where it lay: the strip runs from there to where the roll touches the bench, and
 * winds back up as it is put back.
 */
export function tapeRig(tape: T.Object3D, strip: T.Object3D | null) {
  const home = tape.position.clone()
  const homeQuaternion = tape.quaternion.clone()
  const { radius, half, distance } = TAPE_ROLL
  const way = new T.Vector3(-1, 0, 0)
  const edge = new T.Vector3(1, 0, 0)
  const own = new T.Vector3(0, 1, 0)
  const tilt = new T.Quaternion(), turn = new T.Quaternion()
  if (strip) strip.rotation.y = Math.atan2(-way.z, way.x)
  return ({ tip, slide }: KnockPose) => {
    const up = (tip * Math.PI) / 2
    tilt.setFromAxisAngle(edge, up)
    turn.setFromAxisAngle(own, (slide * distance) / radius)
    tape.quaternion.copy(tilt).multiply(turn).multiply(homeQuaternion)
    tape.position.copy(home).addScaledVector(way, slide * distance)
    // Resting on the bench: on its face, its edge, or between.
    tape.position.y = home.y - half + half * Math.cos(up) + radius * Math.abs(Math.sin(up))
    if (strip) {
      strip.visible = slide > 0.002
      strip.scale.x = Math.max(1e-4, slide * distance)
    }
  }
}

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
 * MUG_FALL_TURN, the handle, on +x, turning up). The tape rolls off along the walnut, unspooling.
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
  const rolled = tape ? tapeRig(tape, tape.parent?.getObjectByName('bench-kapton-strip') ?? null) : () => {}
  return (item: KnockItem, pose: KnockPose) => {
    if (item === 'mug') {
      mugRig(pose)
      spilt(pose)
    } else rolled(pose)
  }
}
