import * as T from 'three'
import { buddyStops } from './buddyMap'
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

/** The mug's foot: radius and height of its rim in the coaster's frame (deskObjects' buildCoffeeMug). */
const MUG_FOOT = { radius: 0.058, y: 0.012 }
/**
 * Over onto its side, a little past a right angle: its lip comes down on the desk beyond the
 * coaster (0.112 m of mug, 6 mm wider at the lip than at its foot, the foot 12 mm up).
 */
export const MUG_TIP = Math.PI / 2 + 0.054
/** The roll of tape: radius, half its width; how far it skids and spins. */
const TAPE = { radius: 0.033, half: 0.0125, skid: 0.05, spin: 1.3, lift: 1 }

export interface KnockableParts {
  /** The mug (its group on the coaster), the coaster's group and the steam's holder. */
  mug: { cup: T.Object3D; mug: T.Object3D; steam: T.Object3D }
  /** The roll of Kapton tape among the bench's accessories. */
  tape: T.Object3D | null
}

/**
 * The rigs for the room's knockable things. The mug falls toward the back of the desk, away from
 * where PIP stands, its handle level to one side (in the coaster's frame: over its foot toward -z,
 * the handle on +x). The tape skids toward the chair (bench-local -z), away from PIP.
 */
export function knockRigs({ mug, tape }: KnockableParts) {
  const toward = new T.Vector3(0, 0, -1)
  const mugRig = knockRig({
    object: mug.mug,
    pivot: new T.Vector3(0, MUG_FOOT.y, 0).addScaledVector(toward, MUG_FOOT.radius).add(mug.mug.position),
    axis: new T.Vector3(0, 1, 0).cross(toward).normalize(),
    angle: MUG_TIP,
    hide: [mug.steam],
  })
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
  return (item: KnockItem, pose: KnockPose) => (item === 'mug' ? mugRig(pose) : tapeRig(pose))
}
