// What an activity or a jump adds to the pose of PIP's body.

/** Single gravity (m/s^2) for every jump arc so flight time follows height consistently. */
export const JUMP_GRAVITY = 5.5

/** What an activity adds to PIP's pose. Angles in radians; `bob` in drawn units, `lift` in metres. */
export interface PlayPose {
  /** Torso lean: + forward, - back (looking up). */
  pitch: number
  /** Head tilt to one side. */
  roll: number
  bob: number
  lift: number
  antenna: number
  /** Forward (+) or back (-) antenna pitch (radians). */
  antennaPitch: number
  /** Extra forward swing of the arms, + left / - right alternating for a groove. */
  arms: number
  /** Independent arm rotations (added on top of walk/jump/reach). */
  armLX: number
  armLZ: number
  armRX: number
  armRZ: number
  /** Symmetric floating arm reach offsets in torso drawn units (used when grabbing shelf edges). */
  armOffY: number
  armOffZ: number
  /** Extra torso squash/stretch scale deltas. */
  torsoScaleX: number
  torsoScaleY: number
  /** Independent foot offsets & pitch (drawn units / radians) for sitting, kicking, and air tuck. */
  footLY: number
  footLZ: number
  footLPitch: number
  footRY: number
  footRZ: number
  footRPitch: number
  /** Extra yaw applied to the torso (head turn / shake). */
  headYaw: number
  /** Optional expression boosts. */
  smile: number
  cheek: number
  /** Allows torso & feet to drop below pos.y (sitting on the Porsche bonnet with legs over the side). */
  allowLowTorso: boolean
  /** At most this open. */
  eyes: number
  /** 0 to 1: slower, deeper breaths. */
  calm: number
  /** Both arms up in front (radians): hands to its face. */
  reach: number
  /** The right arm alone swung forward (radians): a swipe. */
  swipe: number
  /** Eyes this much bigger: 1 as ever, more when startled. */
  wide: number
  /** 0 … 1: lying down on its side (asleep), or on its back (knocked flat). */
  side: number
  back: number
}

export const STILL: PlayPose = {
  pitch: 0, roll: 0, bob: 0, lift: 0, antenna: 0, antennaPitch: 0, arms: 0,
  armLX: 0, armLZ: 0, armRX: 0, armRZ: 0, armOffY: 0, armOffZ: 0,
  torsoScaleX: 0, torsoScaleY: 0,
  footLY: 0, footLZ: 0, footLPitch: 0, footRY: 0, footRZ: 0, footRPitch: 0,
  headYaw: 0, smile: 0, cheek: 0, allowLowTorso: false,
  eyes: 1, calm: 0, reach: 0, swipe: 0, wide: 1, side: 0, back: 0,
}

export function resetPlayPose(out: PlayPose): void {
  out.pitch = 0; out.roll = 0; out.bob = 0; out.lift = 0; out.antenna = 0; out.antennaPitch = 0
  out.arms = 0; out.armLX = 0; out.armLZ = 0; out.armRX = 0; out.armRZ = 0
  out.armOffY = 0; out.armOffZ = 0; out.torsoScaleX = 0; out.torsoScaleY = 0
  out.footLY = 0; out.footLZ = 0; out.footLPitch = 0; out.footRY = 0; out.footRZ = 0; out.footRPitch = 0
  out.headYaw = 0; out.smile = 0; out.cheek = 0; out.allowLowTorso = false
  out.eyes = 1; out.calm = 0; out.reach = 0; out.swipe = 0; out.wide = 1; out.side = 0; out.back = 0
}

/** Computes constant-gravity flight time, parabola rise, and apex fraction in place. */
export function computeJumpArc(y0: number, y1: number, apexClearance: number, out: { flight: number; rise: number; pPeak: number }): void {
  const yPeak = Math.max(y0, y1) + Math.max(0.01, apexClearance)
  const tUp = Math.sqrt((2 * Math.max(0.005, yPeak - y0)) / JUMP_GRAVITY)
  const tDown = Math.sqrt((2 * Math.max(0.005, yPeak - y1)) / JUMP_GRAVITY)
  const flight = tUp + tDown
  out.flight = flight
  out.rise = 0.125 * JUMP_GRAVITY * flight * flight
  out.pPeak = tUp / flight
}

/** Smooth crouch-then-spring anticipation envelope (peaks at k ~ 0.65, springs out toward takeoff). */
export function crouchEnvelope(k: number): number {
  const c = Math.min(1, Math.max(0, k))
  if (c < 0.7) return Math.sin((c / 0.7) * (Math.PI / 2))
  return 1 - 0.55 * smoothstep((c - 0.7) / 0.3)
}

/** Writes stretch-on-ascent, tuck-at-apex, and reach-on-descent into `out` (zero allocation). */
export function fillJumpAirPose(p: number, pPeak: number, out: PlayPose): void {
  const peak = Math.max(0.1, Math.min(0.9, pPeak))
  const ascent = p < peak ? Math.sin((Math.PI * p) / peak) : 0
  const stretch = ascent * (1 - 0.45 * (p / peak))
  const dPeak = (p - peak) / 0.22
  const tuck = Math.exp(-dPeak * dPeak) * Math.sin(Math.PI * p)
  const descent = p > peak ? Math.sin((Math.PI * (p - peak)) / (1 - peak)) : 0
  // Residual spring from the end of crouch fades cleanly over the first 12% of flight.
  const launchFade = p < 0.12 ? 1 - smoothstep(p / 0.12) : 0
  out.torsoScaleY = 0.09 * stretch - 0.05 * tuck - 0.05 * launchFade
  out.torsoScaleX = -0.04 * stretch + 0.02 * tuck + 0.02 * launchFade
  out.pitch = -0.1 * stretch + 0.11 * tuck + 0.07 * descent + 0.08 * launchFade
  out.footLY = 3.8 * tuck + 1.2 * stretch
  out.footRY = 3.8 * tuck + 1.2 * stretch
  out.footLZ = -1.8 * stretch + 3.2 * descent
  out.footRZ = -1.8 * stretch + 3.2 * descent
  out.footLPitch = 0.24 * tuck - 0.26 * descent
  out.footRPitch = 0.24 * tuck - 0.26 * descent
  out.armLX = 0.42 * stretch - 0.35 * descent + 0.25 * launchFade
  out.armRX = 0.42 * stretch - 0.35 * descent + 0.25 * launchFade
}

export const smoothstep = (k: number) => {
  const c = Math.min(1, Math.max(0, k))
  return c * c * (3 - 2 * c)
}
