import * as T from 'three'
import { Model, type V3 } from './geometry'
import type { Pip3DEmotionId, PipMoodId } from '../pip/autonomy/emotionEngine'
import type { Feelings } from '../pip/feelings/feelingsModel'
import { PIP_COLORS } from '../pip/palette'
import type { PipRoutine } from '../pip/presence'
import {
  BUDDY_PROPS, hasMoveRoom, hideSpotFor, type BuddyActivity, type BuddyHideKind, type BuddyHideSpot, type BuddyPath, type BuddyPathKind,
  type BuddyPropKind, type BuddyStop, type BuddyZone,
} from './buddyMap'
import {
  BACKFLIP_LAND_SEC,
  BACKFLIP_TAKEOFF_SEC,
  BUDDY_MOVES,
  MOVE_COOLDOWN_SEC,
  PLAIN_WALK_STYLE,
  RECENT_MOVES_LIMIT,
  blendWalkStyle,
  cloneWalkStyle,
  copyWalkStyle,
  createMovePose,
  createWalkPose,
  easeWalkStyle,
  evaluateWalkPose,
  fadeMovePose,
  isBuddyMoveId,
  normalizeMoveAngles,
  pickFeelingMove,
  resetMovePose,
  type BuddyMoveId,
  type BuddyMoveSpec,
} from './buddyMoves'
import { addHitbox } from './hitbox'
import { createBuddyFx, type SparkBurst } from './buddyFx'
import {
  BLUSH_HIGH,
  BLUSH_LOW,
  BUDDY_GESTURE_KINDS,
  EMOTION_PROFILES,
  FACE_TAU,
  GESTURE_DURATIONS,
  TO_3D_EMOTION,
  TO_BASE_MOOD,
  UPBEAT_HIGH,
  UPBEAT_LOW,
  blendFeelings,
  cloneProfile,
  copyProfile,
  createGesturePose,
  createMotionPhases,
  easeProfile,
  evaluateGesturePose,
  fadeGesturePose,
  hysteresisSwitch,
  pickFeelingGesture,
  resetGesturePose,
  stepMotionPhases,
  type BuddyGestureKind,
} from './buddyFeelings'

/**
 * The 3D PIP in 01 / lab: the same pixel robot as the 2D companion, built from PipCharacterSvg's
 * 100-unit drawing (x = svgX - 50, y = 84 - svgY, the feet at y 0) and scaled so its antenna tip
 * stands `height` metres above whatever it stands on. It lives in its charging dock on the CV desk
 * and strolls the room along a graph of stops, walking on one surface and jumping between surfaces.
 * With a dock, home is inside it: PIP walks out forward, reverses back in, and keeps its arms in
 * (a wave or a hop swings them forward, out of the open front) while it is inside.
 *
 * Each stroll heads for a point of interest picked at random (never one of the last few, and more
 * likely on another of the room's three levels than the one PIP is on), by the
 * shortest way with a little randomness in it, so the routes vary. There PIP turns to the thing and
 * plays with it for a few seconds. Every four to six strolls it goes home to charge.
 */
const DRAWN_HEIGHT = 74

export type DeskBuddyReaction = 'hover' | 'click' | 'tickle' | 'annoyed' | 'pout' | 'grumble' | 'startle'

export interface DeskBuddy {
  object: T.Group
  /**
   * Poses PIP for `nowSec` (seconds, any steady clock). Returns true while a motion is under way
   * that needs the next frame too: a step, a turn, a jump, a blink, a wave or a hop.
   */
  update(nowSec: number): boolean
  /**
   * Hover: PIP stops, turns to the user and waves. Click: PIP hops. A jump in flight lands first.
   * With `faceYaw` (the heading toward the camera), PIP turns to face it, out of its dock.
   */
  react(kind: DeskBuddyReaction, nowSec: number, faceYaw?: number): void
  /**
   * The pointer is still on PIP: it stays where it is (no new stroll, no play), facing `faceYaw`
   * if given, for a moment after the last call.
   */
  attend(nowSec: number, faceYaw?: number): void
  /**
   * The dock's switch. Charging in the dock: PIP hops and walks straight out to a point of interest.
   * Anywhere else: PIP drops what it is doing and finds its way home to charge (a jump in flight
   * lands first). Returns what PIP is now doing.
   */
  toggleDock(nowSec: number): 'leaving' | 'returning'
  /** Charging in its dock, heading home, or out in the room. */
  status(): 'docked' | 'returning' | 'out'
  /** Home on the desk, facing the user, eyes open: for reduced motion, pauses and the reconstruction. */
  rest(): void
  /** Standing at home, still: in its dock, charging. */
  docked(): boolean
  /** What PIP is doing at a point of interest, while it does it. */
  activity(): BuddyActivity | null
  /**
   * Off to a stop, by the paths, dropping whatever it was up to (a jump in flight lands first);
   * from the dock, with a hop. False for no such stop, or when PIP already stands there.
   */
  visit(stop: number, nowSec: number): boolean
  /** The stop PIP stands on (home included), or null while it is on its way between two. */
  standingAt(): number | null
  /**
   * Mischief, from where PIP stands: it steps up to the thing, swipes at it (`onBump`, at the
   * touch), jumps back startled, hides its face, glances guiltily at the user, then runs off to hide
   * at stop `hide` and peeks out from there until `unhide` (or a while). False while it is on its
   * way somewhere, or for no such stop.
   */
  mischief(plan: BuddyMischief, nowSec: number): boolean
  /**
   * Runs behind a room object (shelf, chair, curtain, or plant), tucks its body down behind cover,
   * and peeks only its head out to watch the visitor until `unhide` (or timeout). Never hides in
   * the centre of the screen.
   */
  hideBehind(spot: BuddyHideSpot, nowSec: number, onHidden?: () => void): boolean
  /** Which object PIP is running behind or hiding behind, or null. */
  hidingSpot(): BuddyHideKind | null
  /**
   * Interacts with a specific room prop: sits & spins on the turntable, bounces to the speakers,
   * nods off beside the lamp, hides behind the plant, test-drives the Porsche, or startles at a
   * guitar strum.
   */
  interactProp(kind: BuddyPropKind, nowSec: number, opts?: { onStart?: (kind: BuddyPropKind, nowSec: number) => void }): boolean
  /** The room prop PIP is currently interacting with (or heading to), or null. */
  propActivity(): BuddyPropKind | null
  /** Safe again: PIP comes out of hiding, with a relieved hop, and carries on. */
  unhide(nowSec: number): void
  /**
   * A nap, from where PIP stands: it walks up beside the chair, jumps onto the seat, yawns, lies
   * down on its back and sleeps (riding the chair if it moves, and waking with a start) until
   * `length` is up or it is woken; then a stretch, down again and back to its stop. False while it
   * is on its way somewhere or busy, at home, or with no seat.
   */
  nap(plan: BuddyNap, nowSec: number): boolean
  /**
   * A shock, from where PIP stands: it goes to `spot`, gazes up, leaps and catches the shelf's edge,
   * touches the live jack (`onZap`) and gets a jolt (arcs, sparks, lit up and shaking); flung off,
   * it lands on its back, lies dazed and smoking, gets up, shakes it off and goes back to its stop.
   */
  zap(plan: BuddyZap, nowSec: number): boolean
  /** Asleep (or settling down): it wakes with a start, gets down and carries on. */
  wake(nowSec: number): void
  /** Up to mischief, running off to hide, hiding, napping on the chair, or shocked; null otherwise. */
  mood(): 'oops' | 'fleeing' | 'hiding' | 'napping' | 'zapped' | null
  /** Fast asleep, on the chair or (put to sleep) in its dock: not on its way there, settling down or getting up. */
  asleep(): boolean
  /**
   * How PIP spends its time (the visitor's settings): strolling as it likes; staying in its dock until
   * something is asked of it; asleep there until woken; or away, out of sight. It walks home by itself.
   */
  setRoutine(next: PipRoutine): void
  routine(): PipRoutine
  /** Continuous feelings distribution from PIP's recurrent emotion network. */
  setFeelings(feelings: Feelings | null): void
  /** Single-label emotion (4-mood or 6-emotion); while non-null it wins over the blend, null returns to the blend. */
  setEmotion(next: PipMoodId | Pip3DEmotionId | null): void
  /** 2D wandering mood (`curious`, `bored`, `tired`, `happy`) kept separate from the 6D body blend. */
  setWanderMood(next: PipMoodId | null): void
  /** Marks when PIP is speaking a line so feeling gestures pause until it finishes. */
  setSpeaking(speaking: boolean): void
  /** Disables gestures and added oscillation while keeping still face and posture changes. */
  setReducedMotion(enabled: boolean): void
  /** Currently playing small feeling gesture, or null. */
  gesture(): BuddyGestureKind | null
  /** Plays a body move right now if PIP is free (in the dock, only moves that stay inside it). */
  perform(id: BuddyMoveId, nowSec: number): boolean
  /** Currently playing body move, or null. */
  move(): BuddyMoveId | null
  emotion(): PipMoodId
  emotion3d(): Pip3DEmotionId
  /** Syncs PIP's battery (0..1): <20% slows walking, <10% sends PIP back to dock until 100% charged. */
  setBattery(energy: number, charging?: boolean): void
  battery(): { energy: number; low: boolean; critical: boolean; charging: boolean; mustCharge: boolean }
  /** What the antics give off (the Zzz, arcs, sparks and smoke): add it beside `object`, in its frame. */
  fx: T.Object3D
}

/** A seat in PIP's parent's frame, and the way its chair faces (yaw, forward = (sin, cos)). */
export interface BuddySeat { at: V3; yaw: number }

export interface BuddyNap {
  /** Where the seat is now, or null with no chair to sit on. */
  seat: () => BuddySeat | null
  /** Where on the ground PIP jumps onto it from (and back down to), coming from `from`; null if nowhere. */
  spot: (seat: BuddySeat, from: V3) => V3 | null
  /** Seconds asleep, unless it is woken. */
  length: number
  /** Fallen asleep, now (PIP's time). */
  onSleep?: (nowSec: number) => void
  /** Woke up from a nap it fell asleep in (once, whether by itself, Wake, or interrupted). */
  onWake?: (nowSec: number) => void
}

export interface BuddyZap {
  /** Where PIP jumps from, on the surface by its stop. */
  spot: V3
  /** Where its feet are as its hands catch the shelf's edge. */
  grab: V3
  /** The live jack it touches. */
  contact: V3
  /** Where it comes down, flung off backwards. */
  land: V3
  /** The jolt, now (PIP's time). */
  onZap?: (nowSec: number) => void
}

export interface BuddyMischief {
  /** The thing, in PIP's parent's frame, and how far it reaches round its middle (metres). */
  target: V3
  radius: number
  /** The stop PIP runs off to hide at. */
  hide: number
  /** The swipe touches it: knock it over now (PIP's time). */
  onBump: (nowSec: number) => void
}

export interface DeskBuddyOptions {
  /** Where PIP can stop, in its parent's frame; the first is home. */
  stops: readonly BuddyStop[]
  /** Which stops join, walked on one surface or jumped between two. */
  paths: readonly BuddyPath[]
  /** The height of the highest surface under (x, z) no higher than `below`. */
  surfaceBelow: (x: number, z: number, below?: number) => number
  /** Optional clearance test for curved free-roam walking; when omitted, PIP walks straight along paths. */
  isWalkClear?: (x: number, z: number, zone: BuddyZone, y?: number) => boolean
  /** The heading that faces the user, away from home. */
  viewYaw: number
  /** Metres from the feet to the antenna tip. */
  height: number
  /**
   * Home is inside a dock open toward home's heading: PIP reverses in, and within `reach` metres
   * of home its arms swing forward, never out to the sides.
   */
  dock?: { reach: number }
  seed?: number
}

const WALK_SPEED = 0.14 // m/s
const STEP_RATE = 15 // rad/s of the step cycle
const BLINK = 0.16
const WAVE = 1.5
const HOP = 0.5
const HOP_HEIGHT = 0.035
const CROUCH = 0.22
const LAND = 0.26
/** Points of interest PIP will not head for again until it has been to this many others. */
const RECENT = 4
/** How long PIP keeps still after the pointer was last on it, in seconds. */
const ATTEND = 1.2
const LOW_BATTERY = 0.2
const CRITICAL_BATTERY = 0.1
const FULL_BATTERY = 0.995
const LOW_BATTERY_SPEED = 0.62
const LOW_BATTERY_STEP = 0.72
/** Out of its dock PIP's hitbox is this much bigger than PIP, so a walking or hopping PIP is easy to hit. */
const HIT_SLACK = 0.35

/** How long PIP plays at each kind of point of interest, in seconds: [least, most]. */
const PLAY: Record<BuddyActivity, [number, number]> = {
  'dock': [6, 10],
  'cv-screen': [2.6, 3.8],
  'macbook': [2.6, 3.8],
  'robot-arm': [2.8, 3.6],
  'pcb-solder': [2.4, 3.6],
  'turntable-shelf': [3, 4],
  'whiteboard-wall': [2.6, 3.8],
  'rug': [3, 3.6],
  'door-plant': [3, 4],
}

/** What an activity adds to PIP's pose. Angles in radians; `bob` in drawn units, `lift` in metres. */
interface PlayPose {
  /** Torso lean: + forward, - back (looking up). */
  pitch: number
  /** Head tilt to one side. */
  roll: number
  bob: number
  lift: number
  antenna: number
  /** Extra forward swing of the arms, + left / - right alternating for a groove. */
  arms: number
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
const STILL: PlayPose = { pitch: 0, roll: 0, bob: 0, lift: 0, antenna: 0, arms: 0, eyes: 1, calm: 0, reach: 0, swipe: 0, wide: 1, side: 0, back: 0 }

/** Mischief, seconds: the swipe (it touches at SWIPE_TOUCH of it), the startled jump back, face hidden, the guilty glance. */
const SWIPE = 0.5
const SWIPE_TOUCH = 0.45
const STARTLE = 0.65
const COVER = 1.2
const GLANCE = 1.1
/** How far it steps up to the thing at most, how far it jumps back, and its gap to it (metres, front to edge). */
const APPROACH_MAX = 0.25
const JUMP_BACK = 0.06
const FRONT_GAP = 0.085
/** Running off to hide: this many times its walking pace. Hiding: out again on its own after this long. */
const RUN = 2.4
const HIDE_MAX = 30
/** And the least it peeks out from behind something in the room. */
const HIDE_LEAST = 8

/** A nap, seconds: settling on the seat (a yawn), lying down, waking (with a start: quicker), a stretch. */
const NAP_SETTLE = 1.2
const NAP_LIE = 0.9
const NAP_WAKE = 1
const NAP_STARTLE = 0.35
const NAP_STRETCH = 1.2
/** Asleep on its back, rolled this far onto its side (0 … 1), curled up a little. */
const SLEEP_ROLL = 0.18
/** The arc of its jump onto the seat: high enough to clear an armrest. */
const SEAT_RISE = 0.4
/** The chair stood still this long: PIP gets down. */
const SEAT_STILL = 0.3
/** A shock, seconds: gazing up, hanging on, the jolt, the fall, dazed, up again, shaking it off; the smoke. */
const ZAP_GAZE = 1.4
const ZAP_HANG = 0.35
const ZAP_JOLT = 1.1
const ZAP_FALL = 0.6
const ZAP_DAZED = 2.6
const ZAP_UP = 0.7
const ZAP_SHAKE = 0.9
const ZAP_SMOKE = 5.5
/** Arms up over its head, catching the shelf. */
const HANG_REACH = 2.75

type AnticPhase =
  | 'out' | 'aim' | 'crouch' | 'leap' | 'land' | 'back'
  | 'settle' | 'lie' | 'sleep' | 'wake' | 'stretch' | 'off-aim' | 'off-crouch' | 'off-leap' | 'off-land'
  | 'gaze' | 'hang' | 'jolt' | 'fall' | 'dazed' | 'up' | 'shake'

/** A nap or a shock under way, off the stop graph and back to its stop. */
interface Antic {
  nap: BuddyNap | null
  zap: BuddyZap | null
  phase: AnticPhase
  t0: number
  /** The stop it set out from, and goes back to. */
  stop: number
  /** Where it jumps from, on the ground. */
  spot: T.Vector3
  jumpFrom: T.Vector3
  jumpTo: T.Vector3
  flight: number
  rise: number
  /** On the seat: where it was and the chair's yaw last frame (PIP rides along), when it last moved, and PIP's heading there. */
  seat: T.Vector3 | null
  seatYaw: number
  seatMoved: number
  face: number
  /** How far it lay down when it woke, and whether with a start. */
  side: number
  startled: boolean
  sleepUntil: number
  slept: boolean
  woken: boolean
  hopped: boolean
  /** The jolt and the landing, when (for sparks and smoke). */
  zappedAt: number | null
  landedAt: number | null
  /** Asked for meanwhile (a visit, or 0 for the dock): off there once it is back on its stop. */
  queued: number | null
}

const smoothstep = (k: number) => {
  const c = Math.min(1, Math.max(0, k))
  return c * c * (3 - 2 * c)
}

function piece(build: (m: Model) => void, at: V3 = [0, 0, 0]) {
  const m = new Model()
  build(m)
  const group = m.finish()
  group.position.set(...at)
  return group
}

/** Drawn units from PIP's middle to its toes (+) and heels (-), along its heading. */
const TOES = 13
const HEELS = -11

/**
 * The ground under PIP's feet: the highest surface under its middle, toes or heels (no higher than
 * `below` + 2 cm), so on a step it stands on the upper side until both feet are off it.
 */
export function groundUnder(
  surfaceBelow: DeskBuddyOptions['surfaceBelow'], x: number, z: number, heading: number, scale: number, below?: number,
): number {
  const sx = Math.sin(heading) * scale, sz = Math.cos(heading) * scale
  return Math.max(
    surfaceBelow(x, z, below),
    surfaceBelow(x + sx * TOES, z + sz * TOES, below),
    surfaceBelow(x + sx * HEELS, z + sz * HEELS, below),
  )
}

function shortestAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a))
}

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Playing at a point of interest: it starts (`t0`) once PIP faces the thing. */
interface Play {
  kind: BuddyActivity
  stop: number
  t0: number | null
  length: number
  /** What has been set off already: a wave, hops. */
  done: Set<string>
}

/** One stretch between two stops: walked, or jumped from one surface to another. */
interface Leg {
  kind: BuddyPathKind
  to: number
  /** The path it runs along, to rejoin the graph if PIP is stopped halfway. */
  path: [number, number]
  phase: 'turn' | 'go' | 'crouch' | 'air' | 'land'
  t0: number
  /** Where the leg (or, for a jump, the flight) starts. */
  from: T.Vector3
  /** A jump's heading, flight time and the arc's rise above the straight line. */
  heading: number
  flight: number
  rise: number
  /** Walked backwards: into the dock, facing out. */
  reverse: boolean
  /** Optional quadratic Bézier control point for gentle curved free-roam walking. */
  ctrl?: T.Vector3
  /** Total arc length (m) and normalized progress (0..1) along a curved walk. */
  arcLen: number
  progress: number
  /** Per-leg organic speed multiplier (varies walk pace naturally). */
  pace: number
  /** Optional mid-walk pause progress (0..1) where PIP stops to look around briefly. */
  pauseAt: number | null
  pauseUntil: number
  pausedOnce: boolean
}

export function createDeskBuddy({ stops, paths, surfaceBelow, isWalkClear, viewYaw, height, dock, seed = 1207 }: DeskBuddyOptions): DeskBuddy {
  const { body, trim, screen } = PIP_COLORS
  const home = stops[0]
  const homeYaw = home.yaw ?? viewYaw
  const scale = height / DRAWN_HEIGHT

  const root = new T.Group()
  root.name = 'pip-desk-buddy'
  root.scale.setScalar(scale)
  root.userData.pipBuddy = true
  root.userData.reconEdges = 'bbox'

  // A soft contact shadow, cast straight down onto the surface under PIP: the sun's shadow map is
  // baked once, so PIP casts none of its own.
  const shadowMat = new T.MeshBasicMaterial({
    color: '#000000', transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  })
  shadowMat.userData.recon = 'skip'
  const shadow = new T.Mesh(new T.CircleGeometry(1, 24), shadowMat)
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.3
  shadow.scale.set(30, 19, 1)
  shadow.raycast = () => {}
  root.add(shadow)

  const footL = piece(m => m.box([0, 6, 0], [15, 12, 22], trim, 2), [-13.5, 0, 2])
  const footR = piece(m => m.box([0, 6, 0], [15, 12, 22], trim, 2), [13.5, 0, 2])

  // Everything above the feet turns and bobs about the bottom of the shell (drawn y 76).
  const torso = piece(m => {
    m.box([0, 25.5, 0], [62, 51, 44], body, 6)
    m.box([0, 27, 21.6], [50, 32, 1.6], screen, 0.6, [0, 0, 0], 'metal')
    m.box([15, 6.5, 22.4], [8, 3, 1], trim, 0.3)
  }, [0, 8, 0])
  const mouth = piece(m => m.box([0, 0, 0], [8, 3, 0.8], body, 0, [0, 0, 0], 'light'), [0, 16.8, 22.6])
  const mouthCorner = () => piece(m => m.box([0, 0, 0], [2.4, 2.4, 0.8], body, 0, [0, 0, 0], 'light'), [0, 16.8, 22.6])
  const mouthL = mouthCorner()
  const mouthR = mouthCorner()
  const eye = (x: number) => piece(m => m.box([0, 0, 0], [8, 14, 0.8], body, 0, [0, 0, 0], 'light'), [x, 29, 22.6])
  const eyeL = eye(-11)
  const eyeR = eye(11)
  // Screen-coloured bars sit 0.06 units past the eyes so eyelids and smiling cheeks stay flush with
  // the dark screen and never float over the bright shell at steep angles.
  const screenBar = (x: number) => piece(m => m.box([0, 0, 0], [1, 1, 0.8], screen, 0, [0, 0, 0], 'metal'), [x, 29, 22.66])
  const lidL = screenBar(-11)
  const lidR = screenBar(11)
  lidL.visible = false
  lidR.visible = false
  const cheekL = screenBar(-11)
  const cheekR = screenBar(11)
  cheekL.visible = false
  cheekR.visible = false
  // Soft cheek blush bars shown only when PIP feels shy (uses PIP_COLORS.heat, no vertex color attr).
  const blushMat = new T.MeshBasicMaterial({ color: PIP_COLORS.heat, transparent: true, opacity: 0.72, toneMapped: false })
  blushMat.userData.recon = 'skip'
  const blushGeo = new T.BoxGeometry(5.6, 2.4, 0.6)
  const blushL = new T.Mesh(blushGeo, blushMat)
  blushL.position.set(-17.5, 19.4, 22.65)
  blushL.visible = false
  blushL.raycast = () => {}
  const blushR = new T.Mesh(blushGeo, blushMat)
  blushR.position.set(17.5, 19.4, 22.65)
  blushR.visible = false
  blushR.raycast = () => {}
  const antenna = piece(m => {
    m.box([0, 5, 0], [4, 10, 4], trim, 0.5)
    m.box([0, 11, 0], [10, 8, 8], body, 1.5)
  }, [2, 51, 0])
  // Arms hang from the shoulder: a positive z turn swings the right arm out and up.
  const arm = (x: number) => piece(m => m.box([0, -7.5, 0], [13, 17, 16], trim, 3), [x, 32, 0])
  const armL = arm(-34.5)
  const armR = arm(34.5)
  // Lit up by a shock: a see-through, glowing shell round the shell, shown only then.
  const glowMat = new T.MeshBasicMaterial({
    color: '#4fc8ff', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  })
  glowMat.userData.recon = 'skip'
  // (Never below the shell's bottom: in the dock it clears the plinth as the shell does.)
  const glow = new T.Mesh(new T.BoxGeometry(68, 53.5, 50), glowMat)
  glow.position.set(0, 27.25, 0)
  glow.visible = false
  glow.raycast = () => {}
  torso.add(eyeL, eyeR, lidL, lidR, cheekL, cheekR, blushL, blushR, mouth, mouthL, mouthR, antenna, armL, armR, glow)
  // The feet and everything above them: it lies down (on its side, or its back) as one, and
  // pivots round its middle (y = 33.5 drawn units) for whole-body flips while the shadow stays down
  // and `frame` keeps its local origin at (0, 0, 0).
  const frame = new T.Group()
  frame.add(footL, footR, torso)
  const flipOffset = new T.Group()
  flipOffset.position.set(0, -33.5, 0)
  flipOffset.add(frame)
  const flipPivot = new T.Group()
  flipPivot.position.set(0, 33.5, 0)
  flipPivot.add(flipOffset)
  root.add(flipPivot)
  const named: [T.Object3D, string][] = [
    [footL, 'foot-l'], [footR, 'foot-r'], [torso, 'torso'], [eyeL, 'eye-l'], [eyeR, 'eye-r'],
    [lidL, 'lid-l'], [lidR, 'lid-r'], [cheekL, 'cheek-l'], [cheekR, 'cheek-r'],
    [blushL, 'blush-l'], [blushR, 'blush-r'], [mouth, 'mouth'], [mouthL, 'mouth-l'], [mouthR, 'mouth-r'],
    [antenna, 'antenna'], [armL, 'arm-l'], [armR, 'arm-r'], [shadow, 'shadow'], [frame, 'body'], [flipPivot, 'pivot'], [glow, 'zap-glow'],
  ]
  for (const [part, name] of named) part.name = `pip-${name}`

  root.traverse(obj => {
    if ((obj as T.Mesh).isMesh && obj !== shadow) obj.castShadow = false
  })
  // An invisible box round the whole of PIP takes the pointer (drawn units: arms, feet, antenna),
  // so the little robot is as easy to hover and click walking or jumping as standing still. In the
  // dock it is PIP's own size, leaving the dock round it to the dock.
  const hitbox = addHitbox(root, new T.Box3(new T.Vector3(-43, 0, -25), new T.Vector3(43, 78, 25)), { pad: 4, name: 'pip-hitbox' })
  const fx = createBuddyFx(viewYaw)

  // Lying down: the shell's corners and the feet's, to keep the lowest of them on the surface, and
  // the shell's middle, kept over where PIP stands.
  const corners: T.Vector3[] = []
  for (const x of [-31, 31]) for (const y of [8, 59]) for (const z of [-22, 22]) corners.push(new T.Vector3(x, y, z))
  for (const x of [-21, 21]) for (const z of [-9, 13]) corners.push(new T.Vector3(x, 0, z))
  const middle = new T.Vector3(0, 33.5, 0)
  const corner = new T.Vector3()
  function lie(side: number, back: number) {
    if (side <= 0 && back <= 0) {
      frame.rotation.set(0, 0, 0)
      frame.position.set(0, 0, 0)
      return
    }
    frame.rotation.set((-back * Math.PI) / 2, 0, (side * Math.PI) / 2)
    let low = Infinity
    for (const c of corners) low = Math.min(low, corner.copy(c).applyQuaternion(frame.quaternion).y)
    corner.copy(middle).applyQuaternion(frame.quaternion)
    const k = Math.max(side, back)
    frame.position.set(-corner.x * k, -low, -corner.z * k)
  }

  const rand = seeded(seed)
  // Separate RNGs so feeling gestures and body moves never disturb walk pace, route choice, or blink cadence.
  const gestureRand = seeded((seed ^ 0x9e3779b9) >>> 0)
  const moveRand = seeded((seed ^ 0x517cc1b7) >>> 0)
  // The graph: neighbours with the cost of getting there (a jump costs a little extra).
  const links = stops.map(() => [] as { to: number; kind: BuddyPathKind; cost: number }[])
  for (const { a, b, kind } of paths) {
    const [pa, pb] = [stops[a].at, stops[b].at]
    const cost = Math.hypot(pb[0] - pa[0], pb[2] - pa[2]) + (kind === 'jump' ? 0.6 : 0)
    links[a].push({ to: b, kind, cost })
    links[b].push({ to: a, kind, cost })
  }
  /** The shortest way, each link's cost stretched by up to `jitter` and penalizing recently walked edges. */
  const recentEdges: string[] = []
  const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`)
  function route(from: number, to: number, jitter = 0): number[] {
    const dist = stops.map(() => Infinity), prev = stops.map(() => -1), done = stops.map(() => false)
    dist[from] = 0
    for (;;) {
      let u = -1
      for (let i = 0; i < stops.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i
      if (u < 0 || u === to) break
      done[u] = true
      for (const { to: v, cost } of links[u]) {
        const repeatPenalty = jitter > 0 && recentEdges.includes(edgeKey(u, v)) ? 2.4 : 1
        const c = cost * repeatPenalty * (1 + jitter * rand())
        if (dist[u] + c < dist[v]) { dist[v] = dist[u] + c; prev[v] = u }
      }
    }
    if (to !== from && prev[to] < 0) return []
    const way: number[] = []
    for (let v = to; v !== from; v = prev[v]) way.unshift(v)
    return way
  }
  const kindOf = (a: number, b: number): BuddyPathKind => links[a].find(l => l.to === b)?.kind ?? 'walk'

  const pos = new T.Vector3()
  /** The stop PIP stands at, or null between two (stopped on `stranded`). */
  let at: number | null = 0
  let stranded: [number, number] | null = null
  let trip: number[] = []
  let leg: Leg | null = null
  let heading = homeYaw
  let headYaw = 0
  let headTarget = 0
  let lookUntil = 0
  let walkAmount = 0
  let stepPhase = 0
  let last = -1
  let nextAction = 0
  let blinkAt = 0
  let waveStart = -Infinity
  let hopStart = -Infinity
  let hopScale = 1
  let attentionUntil = 0
  /** The heading to the camera while the user's attention lasts, or null. */
  let attentionYaw: number | null = null
  /** Called home during a jump: once it lands, PIP heads for the dock. */
  let homeAfterLanding = false
  let play: Play | null = null
  /** Mischief under way, from stepping up to the thing to the guilty glance. */
  let oops: {
    plan: BuddyMischief; phase: 'approach' | 'swipe' | 'startle' | 'cover' | 'glance'; t0: number
    bumped: boolean; travelled: number; from: T.Vector3; away: T.Vector3
  } | null = null
  /** Off to hide, or hiding (since `arrived`), from `target` or tucked behind a `spot` object. */
  let hiding: {
    stop: number
    target: V3
    arrived: number | null
    until: number
    spot?: BuddyHideSpot
    tuckPhase?: 'in' | 'peek' | 'out'
    tuckBase?: T.Vector3
    /** Told once it is behind its cover. */
    onHidden?: () => void
  } | null = null
  /** Running, not walking. */
  let hurry = false
  /** A nap or a shock under way. */
  let antic: Antic | null = null
  /** A dedicated room-prop interaction (turntable spin, speaker groove, lamp doze, Porsche drive). */
  let propPlay: {
    kind: Exclude<BuddyPropKind, 'plant' | 'guitar'>
    stop: number
    phase: 'travel' | 'mount' | 'active' | 'dismount'
    t0: number
    duration: number
    from: T.Vector3
    perch: T.Vector3 | null
    lookAt: V3
    spinYaw: number
    onStart?: (kind: BuddyPropKind, nowSec: number) => void
  } | null = null
  let startleUntil = -Infinity
  let startleYaw: number | null = null
  /** The last few points of interest visited, latest last. */
  let recent: number[] = []
  let strolls = 0
  let strollsBeforeHome = 4 + Math.floor(rand() * 3)
  let curveSign = 1
  const pois = stops.map((s, i) => (s.poi && i !== 0 ? i : -1)).filter(i => i >= 0)
  const shelfStops = stops
    .map((s, i) => (s.zone === 'shelf' ? i : -1))
    .filter(i => i >= 0)
  const wanderStops = stops
    .map((s, i) => (i !== 0 && ['rug-middle', 'open-floor', 'north-east', 'behind-cart', 'north-west', 'aisle-south', 'door', 'rug-north', 'back-bookcase-floor', 'north-bookcase'].includes(s.name) ? i : -1))
    .filter(i => i >= 0)
  const chairStops = stops
    .map((s, i) => (['aisle-east', 'aisle-middle', 'aisle-desk', 'aisle-bench'].includes(s.name) ? i : -1))
    .filter(i => i >= 0)

  /** The next trip; with \`goal\`, straight there (home, say) instead of the usual pick. */
  function planTrip(goal?: number) {
    let from = at
    const lead: number[] = []
    if (from === null) {
      // Stopped halfway along a path: back onto it at its nearer end first.
      const [a, b] = stranded ?? [0, 0]
      const d = (i: number) => Math.hypot(stops[i].at[0] - pos.x, stops[i].at[2] - pos.z)
      from = d(a) <= d(b) ? a : b
      lead.push(from)
    }
    let dest = 0
    if (goal !== undefined) {
      dest = goal
      if (goal === 0) {
        strolls = 0
        strollsBeforeHome = 4 + Math.floor(rand() * 3)
      } else strolls++
    } else if (strolls >= strollsBeforeHome && from !== 0) {
      // Battery low: home to charge, then out again.
      strolls = 0
      strollsBeforeHome = 4 + Math.floor(rand() * 3)
    } else {
      dest = pickPoi(from)
      if (stops[dest]?.poi) strolls++
    }
    trip = [...lead, ...route(from, dest, 0.5)]
  }

  /**
   * Mood-driven destination picker:
   * - curious: strongly prefers interactive object POIs (gadgets, screens, bench stations)
   * - bored: wanders wide open spaces (rug, open floor, far corners)
   * - tired: heads toward chair-side stops (to rest/nap) or home dock
   * - happy: lively variety across all 3 levels
   */
  function pickPoi(from: number) {
    const mood = wanderMoodNow()
    let pool: number[]
    if (mood === 'tired' && chairStops.length) {
      pool = [...chairStops, ...(from !== 0 ? [0] : [])]
    } else if (mood === 'bored' && wanderStops.length) {
      pool = [...new Set([...wanderStops, ...pois, ...shelfStops])]
    } else {
      pool = [...new Set([...pois, ...shelfStops])]
    }
    const fresh = pool.filter(i => i !== from && !recent.includes(i))
    const choice = fresh.length ? fresh : pool.filter(i => i !== from)
    const weight = (i: number) => {
      const s = stops[i]
      const crossLevel = s.zone === stops[from].zone ? 1 : 3
      if (stops[from].zone === 'shelf' && s.zone === 'shelf') return 0
      if (mood === 'curious') return crossLevel * (s.poi && s.poi.kind !== 'rug' ? 5 : s.poi ? 2 : 0.25)
      if (mood === 'bored') return crossLevel * (wanderStops.includes(i) ? 3.5 : s.poi ? 1.5 : 0.4)
      if (mood === 'tired') return chairStops.includes(i) ? 4 : i === 0 ? 2.5 : s.poi ? 1 : 0.2
      return crossLevel * (s.poi ? 4 : 0.5)
    }
    let pick = rand() * choice.reduce((sum, i) => sum + weight(i), 0)
    return choice.find(i => (pick -= weight(i)) < 0) ?? choice[choice.length - 1] ?? 0
  }

  /** Computes a safe quadratic Bézier control point for gentle curved walking, or undefined if straight is safer. */
  function pickCurveCtrl(fromPos: T.Vector3, toStop: BuddyStop, reverse: boolean): T.Vector3 | undefined {
    if (!isWalkClear || reverse || toStop.zone === 'shelf' || toStop.name === 'home' || toStop.name === 'dock-door') return undefined
    const dx = toStop.at[0] - fromPos.x, dz = toStop.at[2] - fromPos.z
    const dist = Math.hypot(dx, dz)
    if (dist < 0.35) return undefined
    const nx = -dz / dist, nz = dx / dist
    const mx = (fromPos.x + toStop.at[0]) / 2, mz = (fromPos.z + toStop.at[2]) / 2
    const baseAmp = Math.min(0.14, dist * 0.16) * (0.55 + rand() * 0.45) * curveSign
    curveSign = -curveSign
    for (const scaleAmp of [1, 0.55]) {
      const amp = baseAmp * scaleAmp
      const cx = mx + nx * amp, cz = mz + nz * amp
      let ok = true
      for (let i = 1; i <= 9; i++) {
        const u = i / 10
        const inv = 1 - u
        const px = inv * inv * fromPos.x + 2 * inv * u * cx + u * u * toStop.at[0]
        const pz = inv * inv * fromPos.z + 2 * inv * u * cz + u * u * toStop.at[2]
        if (!isWalkClear(px, pz, toStop.zone, fromPos.y) || Math.abs(surfaceBelow(px, pz, fromPos.y) - fromPos.y) > 0.025) {
          ok = false
          break
        }
      }
      if (ok) return new T.Vector3(cx, fromPos.y, cz)
    }
    return undefined
  }

  function startLeg(nowSec: number) {
    const to = trip[0]
    const kind = at === null ? 'walk' : kindOf(at, to)
    const path: [number, number] = at === null ? (stranded ?? [to, to]) : [at, to]
    const reverse = Boolean(dock) && to === 0 && kind === 'walk'
    const fromPos = pos.clone()
    const toStop = stops[to]
    const dist = Math.hypot(toStop.at[0] - fromPos.x, toStop.at[2] - fromPos.z)
    const isDockLeg = reverse || at === 0 || to === 0
    if (isDockLeg) {
      headTarget = 0
      lookUntil = 0
    }
    const ctrl = kind === 'walk' && !hurry && !isDockLeg ? pickCurveCtrl(fromPos, toStop, reverse) : undefined
    const arcLen = ctrl ? dist * 1.04 : Math.max(0.001, dist)
    const pace = hurry || isDockLeg ? 1 : 0.86 + rand() * 0.30
    const canPause = kind === 'walk' && !hurry && !isDockLeg && dist > 0.6 && rand() < 0.28
    const pauseAt = canPause ? 0.38 + rand() * 0.28 : null
    if (at !== null) {
      recentEdges.push(edgeKey(at, to))
      if (recentEdges.length > 10) recentEdges.shift()
    }
    leg = {
      kind, to, path, phase: 'turn', t0: nowSec, from: fromPos, heading, flight: 0, rise: 0, reverse,
      ctrl, arcLen, progress: 0, pace, pauseAt, pauseUntil: 0, pausedOnce: false,
    }
    at = null
    stranded = path
  }

  function arrive(nowSec: number) {
    if (!leg) return
    pos.set(...stops[leg.to].at)
    at = leg.to
    stranded = null
    trip.shift()
    leg = null
    if (homeAfterLanding) {
      // Called home mid-jump: now on a stop, on to the dock.
      homeAfterLanding = false
      if (at !== 0) {
        trip = route(at, 0)
        return
      }
    }
    if (trip.length) return
    if (propPlay && propPlay.phase === 'travel' && at === propPlay.stop) {
      if (propPlay.perch) {
        propPlay.phase = 'mount'
        propPlay.t0 = nowSec
        propPlay.from.copy(pos)
      } else {
        propPlay.phase = 'active'
        propPlay.t0 = nowSec
        propPlay.spinYaw = heading
        propPlay.onStart?.(propPlay.kind, nowSec)
      }
      play = null
      nextAction = Infinity
      return
    }
    if (hiding && hiding.arrived === null && at === hiding.stop) {
      // In its hiding place (or stepping right behind the cover object): stay peeking until safe.
      if (hiding.spot) {
        hiding.tuckPhase = 'in'
        hiding.tuckBase = new T.Vector3(...hiding.spot.at)
      } else {
        hiding.arrived = nowSec
      }
      hurry = false
      play = null
      nextAction = Infinity
      return
    }
    const poi = stops[at].poi
    if (nowSec < attentionUntil) {
      // Landed from a jump while the user had PIP's attention: no play, just wait.
      nextAction = Math.max(nextAction, attentionUntil)
      if (poi && at !== 0) recent = [...recent.filter(i => i !== at), at].slice(-RECENT)
    } else if (poi) {
      const [least, most] = PLAY[poi.kind]
      play = { kind: poi.kind, stop: at, t0: null, length: least + rand() * (most - least), done: new Set() }
      if (at !== 0) recent = [...recent.filter(i => i !== at), at].slice(-RECENT)
      nextAction = Infinity
    } else {
      if (stops[at].zone === 'shelf') recent = [...recent.filter(i => i !== at), at].slice(-RECENT)
      pendingStopMove = at !== 0
      nextAction = Math.max(nextAction, nowSec + 1 + rand() * 2)
    }
  }

  /** The pose for the activity under way, and anything it sets off (a wave, a hop, a look). */
  function playPose(nowSec: number): PlayPose {
    if (!play || play.t0 === null) return STILL
    const t = nowSec - play.t0
    const k = Math.max(0, Math.min(1, t / 0.4, (play.length - t) / 0.4))
    const once = (key: string, when: number, action: () => void) => {
      if (t >= when && !play!.done.has(key)) { play!.done.add(key); action() }
    }
    const p = { ...STILL }
    switch (play.kind) {
      case 'dock': {
        // Charging: slow, deep breaths and long, slow blinks.
        p.calm = k
        p.eyes = 1 - 0.75 * Math.pow(Math.max(0, Math.sin((Math.PI * t) / 3.2)), 10)
        break
      }
      case 'cv-screen':
      case 'macbook':
        // Reading: head tilted, leaning in, a little bounce at the knees.
        p.roll = 0.2 * k
        p.pitch = 0.1 * k
        p.bob = -1.2 * Math.abs(Math.sin(t * 4.5)) * k
        break
      case 'robot-arm':
        // Looking up at it, curious, a wave hello and a twitching antenna.
        p.pitch = -0.28 * k
        p.antenna = Math.sin(t * 18) * 0.3 * k
        once('wave', 0.5, () => { waveStart = nowSec })
        break
      case 'pcb-solder': {
        // Bent over the board, antenna wagging as it checks; where there is something else to see
        // (the robot arm's gripper), a glance at it in the second half.
        p.pitch = 0.26 * k
        p.roll = Math.sin(t * 1.6) * 0.09 * k
        p.antenna = Math.sin(t * 12) * 0.28 * k
        const also = stops[play.stop].poi?.also
        if (also && t > play.length / 2) {
          headTarget = Math.max(-0.7, Math.min(0.7, shortestAngle(Math.atan2(also[0] - pos.x, also[2] - pos.z) - heading)))
        }
        break
      }
      case 'turntable-shelf': {
        // Grooving to the record: a bounce on the beat, a sway and swinging arms.
        const beat = Math.abs(Math.sin(Math.PI * t * 2.2))
        p.lift = 0.011 * beat * k
        p.bob = -1.5 * (1 - beat) * k
        p.roll = Math.sin(Math.PI * t * 1.1) * 0.14 * k
        p.arms = Math.sin(Math.PI * t * 2.2) * 0.5 * k
        break
      }
      case 'whiteboard-wall':
        // Looking up at the board and nodding along.
        p.pitch = (-0.3 + 0.09 * Math.sin(t * 5)) * k
        break
      case 'rug':
        // Two happy hops, then a look round the room.
        once('hop-1', 0.2, () => { hopStart = nowSec })
        once('hop-2', 0.95, () => { hopStart = nowSec })
        if (t > 1.6) headTarget = Math.sin((t - 1.6) * 1.8) * 0.55 * k
        break
      case 'door-plant': {
        // The door first, as if someone might come in; then a tilted look at the plant.
        const also = stops[play.stop].poi?.also
        if (also && t > play.length / 2) {
          headTarget = Math.max(-0.7, Math.min(0.7, shortestAngle(Math.atan2(also[0] - pos.x, also[2] - pos.z) - heading)))
          p.roll = 0.16 * k
        }
        break
      }
    }
    return p
  }

  interface Pose {
    nowSec: number
    eyeOpen: number
    hopY: number
    hopArms: number
    wave: number
    crouch: number
    air: number
    squash: number
    rise: number
    /** 1 inside the dock, where the arms swing forward rather than out to the sides. */
    tuck: number
    play: PlayPose
    /** The surface it stands on, where that is not the room's (a chair's seat). */
    ground?: number
  }

  /** How far inside the dock PIP is: 1 within `reach` of home, easing to 0 a few centimetres out. */
  function tuckAt() {
    if (!dock) return 0
    const d = Math.hypot(pos.x - home.at[0], pos.z - home.at[2])
    return Math.max(0, Math.min(1, (dock.reach + 0.03 - d) / 0.03))
  }

  const defaultEmotion: PipMoodId | Pip3DEmotionId = 'curious'
  let labelOverride: PipMoodId | Pip3DEmotionId | null = null
  let storedFeelings: Feelings | null = null
  let wanderMood: PipMoodId | null = null
  let speaking = false
  let reducedMotion = false
  const targetProfile = cloneProfile(EMOTION_PROFILES[defaultEmotion])
  const currentProfile = cloneProfile(EMOTION_PROFILES[defaultEmotion])
  const targetWalkStyle = cloneWalkStyle(PLAIN_WALK_STYLE)
  const currentWalkStyle = cloneWalkStyle(PLAIN_WALK_STYLE)
  const walkPose = createWalkPose()
  const motionPhases = createMotionPhases()
  let upbeatOn = false
  let blushOn = false
  let upbeatMix = 0

  let gesture: { kind: BuddyGestureKind; t0: number; duration: number; side: 1 | -1; hop2Done: boolean } | null = null
  const lastGestureAt: Record<BuddyGestureKind, number> = {
    sulky: -Infinity,
    shy: -Infinity,
    sad: -Infinity,
    excited: -Infinity,
    sleepy: -Infinity,
  }
  let nextGestureAt = 0
  const gesturePose = createGesturePose()
  let activeMove: { id: BuddyMoveId; t0: number; duration: number; side: 1 | -1; finishing: boolean; fromClick: boolean } | null = null
  let lastMoveEndedAt = -Infinity
  let nextIdleMoveAt = 0
  let pendingStopMove = false
  const recentMoves: BuddyMoveId[] = []
  const movePose = createMovePose()
  const combinedPlay: PlayPose = { ...STILL }
  const labelProbScratch: Record<Pip3DEmotionId, number> = {
    happy: 0, sad: 0, sulky: 0, excited: 0, shy: 0, sleepy: 0,
  }
  const moveProbScratch: Record<Pip3DEmotionId, number> = {
    happy: 0, sad: 0, sulky: 0, excited: 0, shy: 0, sleepy: 0,
  }

  const wanderMoodNow = (): PipMoodId =>
    wanderMood ??
    (labelOverride !== null
      ? TO_BASE_MOOD[labelOverride]
      : storedFeelings !== null
        ? TO_BASE_MOOD[storedFeelings.top]
        : TO_BASE_MOOD[defaultEmotion])

  const emotion3dNow = (): Pip3DEmotionId =>
    labelOverride !== null
      ? TO_3D_EMOTION[labelOverride]
      : storedFeelings !== null
        ? storedFeelings.top
        : TO_3D_EMOTION[defaultEmotion]

  function activeGestureProbs(): Readonly<Record<Pip3DEmotionId, number>> | null {
    if (speaking || (storedFeelings !== null && labelOverride !== null)) return null
    if (storedFeelings !== null) return storedFeelings.p
    if (labelOverride !== null && (BUDDY_GESTURE_KINDS as readonly string[]).includes(labelOverride)) {
      labelProbScratch.happy = 0
      labelProbScratch.sad = 0
      labelProbScratch.sulky = 0
      labelProbScratch.excited = 0
      labelProbScratch.shy = 0
      labelProbScratch.sleepy = 0
      labelProbScratch[labelOverride as Pip3DEmotionId] = 1
      return labelProbScratch
    }
    return null
  }

  /** Breaks a gesture off. Its pose fades in update(), and a head that was turned away comes round again. */
  function clearGesture() {
    if (!gesture) return
    gesture = null
    if (gesturePose.headYaw !== 0) headTarget = 0
  }

  function activeMoveProbs(): Readonly<Record<Pip3DEmotionId, number>> {
    if (storedFeelings !== null && labelOverride === null) return storedFeelings.p
    moveProbScratch.happy = 0
    moveProbScratch.sad = 0
    moveProbScratch.sulky = 0
    moveProbScratch.excited = 0
    moveProbScratch.shy = 0
    moveProbScratch.sleepy = 0
    if (labelOverride !== null) {
      moveProbScratch[TO_3D_EMOTION[labelOverride]] = 1
    } else {
      // Neutral default before feelings arrive: gentle mix of happy, excited, and calm moves.
      moveProbScratch.happy = 0.5
      moveProbScratch.excited = 0.3
      moveProbScratch.shy = 0.2
    }
    return moveProbScratch
  }

  function zoneNow(): BuddyZone {
    if (at !== null) return stops[at].zone
    if (stranded) return stops[stranded[0]].zone
    return pos.y < 0.3 ? 'floor' : 'desk'
  }

  function canFitMove(spec: BuddyMoveSpec): boolean {
    if (at === 0 || tuckAt() > 0.05) return spec.dockSafe
    if (spec.needsSpace || spec.needsHeadroom) {
      return hasMoveRoom(pos.x, pos.y, pos.z, zoneNow(), {
        needsSpace: spec.needsSpace,
        needsHeadroom: spec.needsHeadroom,
        isWalkClear,
      })
    }
    return true
  }

  function isMoveAirborne(nowSec: number): boolean {
    if (!activeMove) return false
    if (activeMove.id === 'backflip') {
      const elapsed = nowSec - activeMove.t0
      return elapsed >= BACKFLIP_TAKEOFF_SEC && elapsed < BACKFLIP_LAND_SEC
    }
    return movePose.lift > 0.002
  }

  /**
   * Breaks a running move off. Returns true if PIP is currently airborne (backflip or hop)
   * and must land first before the interrupting action starts walking away.
   */
  function breakMove(nowSec: number): boolean {
    pendingStopMove = false
    if (!activeMove) return false
    if (isMoveAirborne(nowSec)) {
      activeMove.finishing = true
      return true
    }
    normalizeMoveAngles(movePose)
    activeMove = null
    lastMoveEndedAt = nowSec
    return false
  }

  function startMove(id: BuddyMoveId, nowSec: number, fromClick = false): boolean {
    const spec = BUDDY_MOVES[id]
    clearGesture()
    activeMove = {
      id,
      t0: nowSec,
      duration: spec.duration,
      side: moveRand() < 0.5 ? -1 : 1,
      finishing: false,
      fromClick,
    }
    recentMoves.push(id)
    if (recentMoves.length > RECENT_MOVES_LIMIT) recentMoves.shift()
    headTarget = 0
    lookUntil = 0
    return true
  }

  function perform(id: BuddyMoveId, nowSec: number): boolean {
    if (reducedMotion || !isBuddyMoveId(id)) return false
    if (routine === 'sleep' || routine === 'away' || dozing !== null) return false
    if (speaking || leg !== null || trip.length > 0 || antic !== null || oops !== null || hiding !== null || propPlay !== null || activeMove !== null) {
      return false
    }
    if (play !== null && play.kind !== 'dock') return false
    const spec = BUDDY_MOVES[id]
    if (!canFitMove(spec)) return false
    pendingStopMove = false
    return startMove(id, nowSec, false)
  }

  function applyStillPose() {
    pose({
      nowSec: Math.max(0, last),
      eyeOpen: routine === 'sleep' ? 0.03 : 1,
      hopY: 0,
      hopArms: 0,
      wave: 0,
      crouch: 0,
      air: 0,
      squash: 0,
      rise: 0,
      tuck: tuckAt(),
      play: STILL,
      applyEmotion: true,
      still: true,
    })
  }

  function refreshTargetProfile() {
    if (labelOverride !== null) {
      blendFeelings(labelOverride, targetProfile)
      blendWalkStyle(labelOverride, targetWalkStyle)
    } else if (storedFeelings !== null) {
      blendFeelings(storedFeelings, targetProfile)
      blendWalkStyle(storedFeelings, targetWalkStyle)
    } else {
      blendFeelings(defaultEmotion, targetProfile)
      blendWalkStyle(defaultEmotion, targetWalkStyle)
    }
    // Before the first frame or under reduced motion there is no motion to ease from.
    if (last < 0 || reducedMotion) {
      copyProfile(currentProfile, targetProfile)
      copyWalkStyle(currentWalkStyle, targetWalkStyle)
      upbeatOn = hysteresisSwitch(upbeatOn, currentProfile.upbeat, UPBEAT_HIGH, UPBEAT_LOW)
      blushOn = hysteresisSwitch(blushOn, currentProfile.blush, BLUSH_HIGH, BLUSH_LOW)
      upbeatMix = upbeatOn ? 1 : 0
      if (reducedMotion) applyStillPose()
    }
  }

  let routine: PipRoutine = 'free'
  /** Told to stay or sleep: off home as soon as it is done with what it is doing. */
  let homeward = false
  /** Asleep in its dock since (PIP's time), or null. */
  let dozing: number | null = null
  let tickleUntil = -Infinity
  let annoyedUntil = -Infinity
  let poutUntil = -Infinity
  let grumbleUntil = -Infinity
  let batteryEnergy = 1
  let batteryCharging = false
  let mustChargeFull = false
  const isChargingDocked = () => at === 0 && !leg && !antic && (batteryCharging || mustChargeFull) && batteryEnergy < FULL_BATTERY

  /** Positions one eye's upper eyelid and lower smiling-cheek bar without allocating or leaving the screen. */
  function placeEyeOverlays(
    ex: number,
    ey: number,
    ew: number,
    eh: number,
    lidFrac: number,
    browRad: number,
    cheekFrac: number,
    lidObj: T.Group,
    cheekObj: T.Group,
    side: -1 | 1,
  ) {
    const eyeTop = ey + eh * 0.5
    const eyeBot = ey - eh * 0.5
    const theta = side * browRad
    const cosT = Math.cos(theta)
    const sinT = Math.sin(theta)
    const absSinT = Math.abs(sinT)

    let lidLowest = eyeTop
    if (eh >= 2.2 && (lidFrac > 0.015 || Math.abs(browRad) > 0.015)) {
      const safeCos = Math.max(0.7, cosT)
      const effCut = Math.max(0, Math.min(0.95, lidFrac)) * eh
      // A tilted bar slides sideways as it rises: wide enough that no corner of the eye shows above it.
      let lidW = Math.min(ew * cosT + 2 * (effCut + ew * 0.5 * absSinT) * absSinT + 0.6, 16)
      const minCutY = Math.max(eyeBot, 21.2) + lidW * 0.5 * absSinT
      const cutY = Math.max(minCutY, eyeTop - effCut)
      const needH = Math.max(0.4, (eyeTop - cutY) * cosT + ew * 0.5 * absSinT + 0.25)
      const maxH = Math.max(0.2, (42.4 - cutY - lidW * 0.5 * absSinT) / safeCos)
      const lidH = Math.min(needH, maxH)
      let lidX = ex - sinT * (lidH * 0.5)
      const lidY = cutY + cosT * (lidH * 0.5)

      // Clamp width if an extreme tilt + gaze would push a corner past the screen bezel or across x = 0.
      const maxRoom = side < 0 ? Math.min(lidX + 24.4, -0.8 - lidX) : Math.min(24.4 - lidX, lidX - 0.8)
      const maxHalfW = (maxRoom - lidH * 0.5 * absSinT) / safeCos
      if (maxHalfW < lidW * 0.5) {
        lidW = Math.max(0.5, maxHalfW * 2)
        lidX = Math.max(-24.4 + lidW * 0.5 * cosT + lidH * 0.5 * absSinT, Math.min(24.4 - lidW * 0.5 * cosT - lidH * 0.5 * absSinT, lidX))
      }

      lidObj.visible = true
      lidObj.position.set(lidX, lidY, 22.66)
      lidObj.scale.set(lidW, lidH, 1)
      lidObj.rotation.set(0, 0, theta)
      lidLowest = cutY - lidW * 0.5 * absSinT
    } else {
      lidObj.visible = false
    }

    if (eh >= 3.2 && cheekFrac > 0.02) {
      const cheekW = ew * 0.52
      const rawCut = Math.min(1, cheekFrac) * 0.64 * eh
      const minBridge = Math.min(2.2, eh * 0.26)
      const maxTop = Math.min(eyeTop - minBridge, lidObj.visible ? lidLowest - 0.35 : eyeTop - minBridge)
      const cheekCut = Math.max(0, Math.min(rawCut, maxTop - eyeBot))
      if (cheekCut >= 0.45) {
        cheekObj.visible = true
        cheekObj.position.set(ex, eyeBot + cheekCut * 0.5, 22.66)
        cheekObj.scale.set(cheekW, cheekCut, 1)
        cheekObj.rotation.set(0, 0, 0)
      } else {
        cheekObj.visible = false
      }
    } else {
      cheekObj.visible = false
    }
  }

  function pose({
    nowSec, eyeOpen, hopY, hopArms, wave, crouch, air, squash, rise, tuck, play: p, ground: on, applyEmotion = true, still = false,
  }: Pose & { applyEmotion?: boolean; still?: boolean }) {
    hitbox.scale.setScalar(1 + HIT_SLACK * (1 - tuck))
    const em = applyEmotion && !antic && !oops ? currentProfile : null
    const emCarry = em && tuck === 0 ? 1 : 0
    const isTickled = !still && applyEmotion && !antic && !oops && nowSec < tickleUntil
    const isAnnoyed = !still && applyEmotion && !antic && !oops && nowSec < annoyedUntil
    const isPouting = !still && applyEmotion && !antic && !oops && nowSec < poutUntil
    const isGrumbling = !still && applyEmotion && !antic && !oops && nowSec < grumbleUntil
    const isStartled = !still && applyEmotion && !antic && !oops && nowSec < startleUntil
    const isLowBat = applyEmotion && !antic && !oops && batteryEnergy < LOW_BATTERY && tuck === 0
    const reactRoll = isStartled
      ? Math.sin(nowSec * 42) * 0.12 * (1 - tuck)
      : isTickled
        ? Math.sin(nowSec * 28) * 0.16 * (1 - tuck)
        : isGrumbling
          ? Math.sin(nowSec * 24) * 0.09 * (1 - tuck)
          : isAnnoyed
            ? Math.sin(nowSec * 22) * 0.08 * (1 - tuck)
            : isPouting
              ? -0.12 * (1 - tuck)
              : 0
    const reactPitch = (isStartled ? -0.18 * (1 - tuck) : isAnnoyed || isGrumbling ? 0.11 * (1 - tuck) : isPouting ? 0.1 * (1 - tuck) : 0) + (isLowBat ? 0.07 : 0)
    const reactAntenna = isStartled
      ? Math.sin(nowSec * 50) * 0.52
      : isTickled
        ? Math.sin(nowSec * 30) * 0.35
        : isGrumbling
          ? -0.22 + Math.sin(nowSec * 26) * 0.14
          : isAnnoyed
            ? -0.22
            : isPouting
              ? 0.28
              : isLowBat
                ? 0.16
                : 0
    const bobWave = still ? 0 : Math.sin(motionPhases.bob)
    // Easing upbeatMix blends smoothly between full sine sway and upbeat bounce so switching never jumps.
    const shapedBob = bobWave + (Math.abs(bobWave) - bobWave) * upbeatMix
    const emBob = em ? (em.bob + shapedBob * em.bobAmp) * emCarry : 0
    const emRoll = (em ? (em.roll + (still ? 0 : bobWave * 0.04 * upbeatMix)) * emCarry : 0) + reactRoll
    const emPitch = (em ? em.pitch * emCarry : 0) + reactPitch
    const emArms = em ? em.arms * emCarry : 0
    const emCalm = em ? Math.min(1, p.calm + em.calm) : p.calm
    const emAntenna = (em ? em.antennaBase + (still ? 0 : Math.sin(motionPhases.antenna) * em.antennaAmp) : 0) + reactAntenna

    const walkStyleMix = still || leg?.reverse ? 0 : (1 - tuck)
    evaluateWalkPose(currentWalkStyle, stepPhase, walkAmount, walkStyleMix, walkPose)

    const rootY = pos.y + hopY + p.lift + walkPose.lift + movePose.lift
    root.position.set(pos.x, rootY, pos.z)
    root.rotation.y = heading + movePose.bodyYaw
    flipPivot.rotation.set(movePose.bodyPitch, 0, 0)

    const footLPitch = walkPose.footLPitch + movePose.footLPitch
    const footRPitch = walkPose.footRPitch + movePose.footRPitch
    const footLY = Math.max(walkPose.footLY + air * 2 + movePose.footLY, 11 * Math.abs(Math.sin(footLPitch)))
    const footRY = Math.max(walkPose.footRY + air * 2 + movePose.footRY, 11 * Math.abs(Math.sin(footRPitch)))
    footL.position.set(-13.5 + movePose.footLX, Math.max(0, footLY), 2 + walkPose.footLZ + movePose.footLZ)
    footR.position.set(13.5 + movePose.footRX, Math.max(0, footRY), 2 + walkPose.footRZ + movePose.footRZ)
    footL.rotation.set(footLPitch, 0, 0)
    footR.rotation.set(footRPitch, 0, 0)

    const breathe = still ? 0 : Math.sin(motionPhases.breathe) * (1 + 0.8 * emCalm)
    const give = crouch * 0.13 + squash * 0.16
    const grumbleHead = isGrumbling ? Math.sin(nowSec * 18) * 0.12 : 0
    const safeHeadYaw = (headYaw + grumbleHead + walkPose.torsoYaw) * (1 - tuck * 0.55) + movePose.torsoYaw * (1 - tuck * 0.35)
    const rx = crouch * 0.18 - air * 0.08 + p.pitch + emPitch + walkPose.torsoPitch + movePose.torsoPitch
    const rz = walkPose.torsoRoll + p.roll + emRoll + movePose.torsoRoll
    const sx = 1 + give * 0.4 + movePose.torsoScaleX
    const sy = (1 + breathe * 0.012) * (1 - give) + movePose.torsoScaleY
    const sz = 1 + give * 0.4 + movePose.torsoScaleZ
    let torsoY = 8 + walkPose.torsoY - crouch * 3 - squash * 3 + p.bob + emBob + movePose.torsoY
    // Keep the lower edge of the shell at or above the feet whenever PIP leans in a feeling, gesture, or move.
    if (!hiding && !propPlay && p.side === 0 && p.back === 0 && crouch === 0 && squash === 0 && Math.abs(movePose.bodyPitch) < 0.05) {
      const sinX = Math.sin(rx), cosX = Math.cos(rx)
      const sinY = Math.sin(safeHeadYaw), cosY = Math.cos(safeHeadYaw)
      const sinZ = Math.sin(rz), cosZ = Math.cos(rz)
      const mYx = cosX * sinZ + sinX * sinY * cosZ
      const mYz = -sinX * cosY
      const shellFloorY = 31 * sx * Math.abs(mYx) + 22 * sz * Math.abs(mYz)
      if (torsoY < shellFloorY) torsoY = shellFloorY
    }
    torso.position.set(movePose.torsoX, torsoY, movePose.torsoZ)
    torso.rotation.set(rx, safeHeadYaw, rz)
    torso.scale.set(sx, sy, sz)
    const idleAntennaSway = still ? 0 : Math.sin(nowSec * 1.7) * 0.06
    // The antenna trails the jump: it leans back on the way up and flicks forward on the way down.
    antenna.rotation.set(
      Math.max(-0.5, Math.min(0.5, -rise * 0.5)) + squash * 0.3 + (em ? em.antennaBase * 0.5 : 0) + walkPose.antennaPitch + movePose.antennaPitch,
      0,
      idleAntennaSway - headYaw * 0.25 + walkPose.antennaRoll + p.antenna + emAntenna + movePose.antennaRoll,
    )
    const fling = air * 0.9 + hopArms * 1.2
    const raise = Math.max(fling, wave * (2.2 + Math.sin(nowSec * 11) * 0.35 * wave))
    // Out in the room the arms fling out to the sides; in the dock they swing forward instead.
    const side = 1 - tuck
    const moveSide = tuck > 0 ? 0.45 : 1
    // A negative x turn swings an arm forward; offsets let cartoon hands reach cleanly in front of the shell.
    armL.position.set(-34.5 + movePose.armLOffX, 32 + movePose.armLOffY, movePose.armLOffZ)
    armR.position.set(34.5 + movePose.armROffX, 32 + movePose.armROffY, movePose.armROffZ)
    armL.rotation.set(
      walkPose.armLX + crouch * 0.6 - fling * tuck + p.arms - p.reach + emArms + movePose.armLX,
      movePose.armLY,
      -fling * side + walkPose.armLZ * side + movePose.armLZ * moveSide,
    )
    const armRZMove = movePose.armRZ * moveSide
    const armRZCombined = armRZMove >= 0 ? Math.max(raise * side, armRZMove) : raise * side + armRZMove
    armR.rotation.set(
      walkPose.armRX * (1 - wave) + crouch * 0.6 - raise * tuck - p.arms * (1 - wave) - p.reach - p.swipe + emArms * (1 - wave) + movePose.armRX,
      movePose.armRY,
      armRZCombined + walkPose.armRZ * side,
    )

    const gaze = Math.max(-3.0, Math.min(3.0, headYaw * 5 + movePose.gazeX))
    const wideMult = isStartled ? 1.55 : 1
    const eyeScaleYMult = isStartled ? 1.25 : isTickled ? 0.72 : isGrumbling ? 0.76 : isAnnoyed || isPouting ? 0.78 : isLowBat ? 0.78 : 1
    const eyeY = Math.max(26.5, Math.min(31.5, (em ? em.eyeY : 29) + movePose.gazeY))
    const maxEyeScaleY = Math.max(0.1, Math.min(eyeY - 21.4, 41.8 - eyeY) / 7)
    const eyeLSx = Math.max(0.45, Math.min(1.85, p.wide * wideMult * (em ? em.eyeL[0] : 1) * movePose.eyeScaleL))
    const eyeRSx = Math.max(0.45, Math.min(1.85, p.wide * wideMult * (em ? em.eyeR[0] : 1) * movePose.eyeScaleR))
    const eyeLSy = Math.min(maxEyeScaleY, eyeOpen * movePose.eyeOpen * p.wide * (em ? em.eyeL[1] : 1) * movePose.eyeScaleL * eyeScaleYMult)
    const eyeRSy = Math.min(maxEyeScaleY, eyeOpen * movePose.eyeOpen * p.wide * (em ? em.eyeR[1] : 1) * movePose.eyeScaleR * eyeScaleYMult)
    const eyeLX = -11 + gaze
    const eyeRX = 11 + gaze
    eyeL.position.set(eyeLX, eyeY, 22.6)
    eyeR.position.set(eyeRX, eyeY, 22.6)
    eyeL.scale.set(eyeLSx, eyeLSy, 1)
    eyeR.scale.set(eyeRSx, eyeRSy, 1)

    const sleepFade = dozing !== null ? smoothstep(nowSec - dozing) : routine === 'sleep' ? 1 : 0
    const keepBaseFace = 1 - Math.max(0, Math.min(1, movePose.faceSuppress))
    let effLid = Math.max(0, Math.min(0.92, (em ? em.lid * keepBaseFace : 0) + movePose.lid))
    let effBrow = Math.max(-0.35, Math.min(0.38, (em ? em.brow * keepBaseFace : 0) + movePose.brow))
    let effCheek = Math.max(0, Math.min(0.95, (em ? em.cheek * keepBaseFace : 0) + movePose.cheek))
    let effSmile = Math.max(-1, Math.min(1, (em ? em.smile * keepBaseFace : 0) + movePose.smile))
    let effSmirk = em ? em.smirk * keepBaseFace : 0

    if (isStartled) {
      effLid = 0
      effBrow = 0
      effCheek = 0
      effSmile = 0
      effSmirk = 0
    } else if (isTickled) {
      effLid = 0
      effBrow = 0
      effCheek = 0.92
      effSmile = 1.0
      effSmirk = 0
    } else if (isAnnoyed) {
      effLid = Math.max(effLid, 0.48)
      effBrow = Math.max(effBrow, 0.34)
      effCheek = 0
      effSmile = Math.min(effSmile, -0.65)
      effSmirk = 0
    } else if (isPouting) {
      effLid = Math.max(effLid, 0.42)
      effBrow = Math.max(effBrow, 0.22)
      effCheek = 0
      effSmile = -0.95
      effSmirk = 0
    } else if (isGrumbling) {
      effLid = Math.max(effLid, 0.46)
      effBrow = Math.max(effBrow, 0.28)
      effCheek = 0
      effSmile = -0.75
      effSmirk = 0
    }

    if (sleepFade > 0) {
      effLid = Math.max(effLid, 0.7 * sleepFade)
      effBrow *= 1 - sleepFade
      effCheek *= 1 - sleepFade
      effSmile *= 1 - sleepFade
      effSmirk *= 1 - sleepFade
    }

    placeEyeOverlays(eyeLX, eyeY, 8 * eyeLSx, 14 * eyeLSy, effLid, effBrow, effCheek, lidL, cheekL, -1)
    placeEyeOverlays(eyeRX, eyeY, 8 * eyeRSx, 14 * eyeRSy, effLid, effBrow, effCheek, lidR, cheekR, 1)

    const showBlush = Boolean(em) && blushOn && sleepFade < 0.8
    blushL.visible = showBlush
    blushR.visible = showBlush
    if (showBlush) {
      const blushStrength = Math.min(1, Math.max(currentProfile.blush, gesturePose.blushBoost, movePose.blush) / 0.5)
      blushMat.opacity = 0.72 * Math.max(0.35, blushStrength) * (1 - sleepFade)
      blushL.position.set(-17.5 + gaze * 0.5, 19.4, 22.65)
      blushR.position.set(17.5 + gaze * 0.5, 19.4, 22.65)
    }

    const baseMouthSx = isStartled ? 0.75 : isGrumbling ? 1.32 : isAnnoyed ? 1.25 : isPouting ? 0.85 : em ? em.mouth[0] : 1
    const baseMouthSy = isStartled ? 1.65 : isGrumbling ? 0.62 : isAnnoyed || isPouting ? 0.68 : isTickled ? 1.45 : em ? em.mouth[1] : 1
    const mouthSx = Math.max(0.5, Math.min(1.5, baseMouthSx + movePose.mouthScaleX))
    const mouthSy = Math.max(0.4, Math.min(1.75, baseMouthSy + movePose.mouthScaleY))
    const mw = 8 * mouthSx
    const mh = 3 * mouthSy
    const cornerW = 2.4
    const cornerH = 2.4
    const leftDir = Math.max(-1, Math.min(1, effSmile - effSmirk * 0.5))
    const rightDir = Math.max(-1, Math.min(1, effSmile + effSmirk * 0.5))
    const leftOffY = leftDir * 2.2
    const rightOffY = rightDir * 2.2
    const maxAbove = Math.max(mh * 0.5, Math.max(leftOffY, rightOffY) + cornerH * 0.5)
    const maxBelow = Math.max(mh * 0.5, Math.max(-leftOffY, -rightOffY) + cornerH * 0.5)
    const rawMy = isAnnoyed || isPouting || isGrumbling ? 17.2 : em ? em.mouthY : 16.8
    const my = Math.max(12.0 + maxBelow, Math.min(20.5 - maxAbove, rawMy))
    const mx = gaze * 0.5
    mouth.position.set(mx, my, 22.6)
    mouth.scale.set(mouthSx, mouthSy, 1)
    // Corner blocks sit flush against the bar ends so there is no coplanar z-fighting.
    mouthL.position.set(mx - mw * 0.5 - cornerW * 0.5, my + leftOffY, 22.6)
    mouthR.position.set(mx + mw * 0.5 + cornerW * 0.5, my + rightOffY, 22.6)
    lie(p.side, p.back)
    // The shadow lies on the surface straight below, smaller and fainter the higher PIP is above it.
    const ground = on ?? groundUnder(surfaceBelow, pos.x, pos.z, heading, scale, pos.y)
    const up = Math.max(0, rootY - ground)
    const near = 1 / (1 + up * 3)
    shadow.position.y = (ground - rootY) / scale + 0.3
    shadow.scale.set(30 * (0.45 + 0.55 * near), 19 * (0.45 + 0.55 * near), 1)
    shadowMat.opacity = 0.2 * (0.35 + 0.65 * near)
  }

  function update(nowSec: number) {
    if (last < 0) {
      last = nowSec
      nextAction = nowSec + 2 + rand() * 3
      blinkAt = nowSec + 1.2 + rand() * 2
      nextGestureAt = nowSec + 4 + gestureRand() * 2
      nextIdleMoveAt = nowSec + 7 + moveRand() * 3
    }
    const dt = Math.min(Math.max(nowSec - last, 0), 0.1)
    last = nowSec
    let active = false

    const prevBobFreq = currentProfile.bobFreq
    const prevAntFreq = currentProfile.antennaFreq
    const prevCalm = currentProfile.calm
    if (!reducedMotion && easeProfile(currentProfile, targetProfile, dt)) {
      active = true
    }
    if (!reducedMotion && easeWalkStyle(currentWalkStyle, targetWalkStyle, dt)) {
      active = true
    }
    upbeatOn = hysteresisSwitch(upbeatOn, currentProfile.upbeat, UPBEAT_HIGH, UPBEAT_LOW)
    const upbeatTarget = upbeatOn ? 1 : 0
    if (!reducedMotion && Math.abs(upbeatTarget - upbeatMix) > 1e-4) {
      upbeatMix += (upbeatTarget - upbeatMix) * (1 - Math.exp(-dt / FACE_TAU))
      active = true
    } else {
      upbeatMix = upbeatTarget
    }

    if (lookUntil && nowSec >= lookUntil) {
      headTarget = 0
      lookUntil = 0
    }
    if (play && play.t0 !== null && nowSec - play.t0 >= play.length) {
      const wasPoi = play.kind !== 'dock'
      play = null
      headTarget = 0
      if (wasPoi) pendingStopMove = true
      // A breather where it played (1.5–2.9 s) before it heads off: the bench's far side is a longer
      // walk round the arm's base now, and PIP still rests a good share of the time.
      nextAction = nowSec + 1.5 + rand() * 1.4
    }
    // Hidden long enough with nobody making it safe: out it comes.
    if (hiding && !antic && nowSec >= hiding.until) unhide(nowSec)
    // Stopped on its way to hide (the user had its attention): off again, running.
    if (hiding && hiding.arrived === null && hiding.tuckPhase !== 'in' && hiding.tuckPhase !== 'out' && !oops && !leg && !trip.length && nowSec >= attentionUntil) {
      hurry = true
      planTrip(hiding.stop)
      if (!trip.length) {
        if (hiding.spot) {
          hiding.tuckPhase = 'in'
          hiding.tuckBase = new T.Vector3(...hiding.spot.at)
        } else {
          hiding.arrived = nowSec
        }
      }
    }
    // Critically low battery (<10%): automatically return to dock and stay charging until 100% full.
    if (mustChargeFull && routine === 'free') {
      if ((at !== 0 || leg || antic) && !headingHome()) {
        clearGesture()
        breakMove(nowSec)
        if (antic) {
          antic.queued = 0
          if (antic.nap) wake(nowSec)
        } else if (leg && (leg.phase === 'air' || leg.phase === 'land')) {
          trip = [leg.to]
          homeAfterLanding = true
        } else {
          dropMischief()
          play = null
          attentionUntil = 0
          attentionYaw = null
          headTarget = 0
          lookUntil = 0
          if (leg) {
            stranded = leg.path
            leg = null
            at = null
          }
          planTrip(0)
        }
      }
    }

    const busyForGesture =
      reducedMotion ||
      speaking ||
      (storedFeelings !== null && labelOverride !== null) ||
      routine === 'sleep' ||
      routine === 'away' ||
      dozing !== null ||
      leg !== null ||
      trip.length > 0 ||
      (play !== null && play.kind !== 'dock') ||
      oops !== null ||
      hiding !== null ||
      antic !== null ||
      propPlay !== null ||
      activeMove !== null ||
      nowSec < attentionUntil ||
      nowSec < tickleUntil ||
      nowSec < annoyedUntil ||
      nowSec < poutUntil ||
      nowSec < grumbleUntil ||
      nowSec < startleUntil ||
      (nowSec >= waveStart && nowSec - waveStart < WAVE)
    const hopBusy = nowSec >= hopStart && nowSec - hopStart < HOP

    if (gesture && (busyForGesture || (hopBusy && gesture.kind !== 'excited'))) {
      clearGesture()
    }
    if (!gesture && !busyForGesture && !hopBusy && nowSec >= nextGestureAt) {
      const probs = activeGestureProbs()
      const picked = probs ? pickFeelingGesture(probs, nowSec, lastGestureAt, gestureRand) : null
      if (picked) {
        lastGestureAt[picked] = nowSec
        gesture = {
          kind: picked,
          t0: nowSec,
          duration: GESTURE_DURATIONS[picked],
          side: gestureRand() < 0.5 ? -1 : 1,
          hop2Done: false,
        }
        if (picked === 'excited') {
          hopStart = nowSec
          hopScale = 0.65
        }
      } else {
        nextGestureAt = nowSec + 3 + gestureRand() * 2
      }
    }

    const busyForRunningMove =
      reducedMotion ||
      speaking ||
      routine === 'sleep' ||
      routine === 'away' ||
      dozing !== null ||
      leg !== null ||
      oops !== null ||
      hiding !== null ||
      antic !== null ||
      propPlay !== null ||
      nowSec < tickleUntil ||
      nowSec < annoyedUntil ||
      nowSec < poutUntil ||
      nowSec < grumbleUntil ||
      nowSec < startleUntil ||
      (nowSec >= waveStart && nowSec - waveStart < WAVE) ||
      (!activeMove?.fromClick && play !== null && play.kind !== 'dock')

    if (activeMove && !activeMove.finishing && busyForRunningMove) {
      breakMove(nowSec)
    }

    const busyForSpontaneousMove =
      busyForGesture ||
      gesture !== null ||
      hopBusy ||
      mustChargeFull ||
      at === 0

    if (!activeMove && !busyForSpontaneousMove) {
      if (pendingStopMove) {
        pendingStopMove = false
        if (nowSec - lastMoveEndedAt >= MOVE_COOLDOWN_SEC && moveRand() < 0.6) {
          const picked = pickFeelingMove(activeMoveProbs(), recentMoves, canFitMove, moveRand)
          if (picked) {
            startMove(picked, nowSec, false)
            nextAction = Math.max(nextAction, nowSec + BUDDY_MOVES[picked].duration + 0.8 + rand() * 0.8)
          }
        }
      } else if (nowSec >= nextIdleMoveAt && nowSec - lastMoveEndedAt >= MOVE_COOLDOWN_SEC) {
        nextIdleMoveAt = nowSec + 7 + moveRand() * 4
        if (moveRand() < 0.6) {
          const picked = pickFeelingMove(activeMoveProbs(), recentMoves, canFitMove, moveRand)
          if (picked) {
            startMove(picked, nowSec, false)
            if (routine === 'free') {
              nextAction = Math.max(nextAction, nowSec + BUDDY_MOVES[picked].duration + 0.8)
            }
          }
        }
      }
    }

    const idle = !leg && !trip.length && !play && !oops && !hiding && !antic && !propPlay && !gesture && !activeMove && nowSec >= attentionUntil
    if (routine !== 'free') {
      if (at === 0 && !leg && !trip.length) homeward = false
      else if (idle && homeward) planTrip(0)
    } else if (mustChargeFull && at === 0) {
      // Stay parked in the dock until battery reaches 100%.
      if (!play) play = { kind: 'dock', stop: 0, t0: nowSec, length: Infinity, done: new Set() }
    } else if (idle && nowSec >= nextAction) {
      if (rand() < 0.85) planTrip()
      else {
        headTarget = (rand() < 0.5 ? -1 : 1) * (0.25 + rand() * 0.3)
        lookUntil = nowSec + 1.2 + rand() * 1.4
      }
      nextAction = nowSec + 2 + rand() * 2
    }
    if (!leg && !activeMove && trip.length) startLeg(nowSec)
    if (routine === 'sleep' && at === 0 && !leg && !antic) {
      play = null
      headTarget = 0
      dozing ??= nowSec
    } else dozing = null

    // At a stop PIP faces the user; on the way it faces where it is going.
    let facing = at === 0 ? homeYaw : at !== null ? (stops[at].yaw ?? viewYaw) : viewYaw
    if (startleYaw !== null) {
      if (nowSec >= startleUntil) startleYaw = null
      else if (!leg && at !== 0) facing = startleYaw
    }
    if (attentionYaw !== null) {
      // Out of the dock, PIP looks at whoever is pointing at it.
      if (nowSec >= attentionUntil) attentionYaw = null
      else if (!leg && at !== 0) facing = attentionYaw
    }
    let stepping = false
    let crouch = 0, air = 0, squash = 0, rise = 0
    if (leg) {
      active = true
      const end = stops[leg.to].at
      const dx = end[0] - pos.x, dz = end[2] - pos.z
      const dist = Math.hypot(dx, dz)
      if (leg.phase === 'turn' || leg.phase === 'go') {
        // Into the dock PIP reverses, facing out; along a curved walk it faces the curve tangent.
        let tx = dx, tz = dz
        if (leg.ctrl) {
          const u = leg.progress
          const inv = 1 - u
          tx = 2 * inv * (leg.ctrl.x - leg.from.x) + 2 * u * (end[0] - leg.ctrl.x)
          tz = 2 * inv * (leg.ctrl.z - leg.from.z) + 2 * u * (end[2] - leg.ctrl.z)
        }
        if (Math.hypot(tx, tz) > 0.002) facing = Math.atan2(tx, tz) + (leg.reverse ? Math.PI : 0)
        const off = Math.abs(shortestAngle(facing - heading))
        // A jump, or reversing into the dock, waits until PIP is square to it.
        if (leg.phase === 'turn' && (dist <= 0.002 || off < (leg.kind === 'jump' || leg.reverse ? 0.08 : 0.5))) {
          leg.phase = leg.kind === 'jump' ? 'crouch' : 'go'
          leg.t0 = nowSec
          leg.heading = facing
        }
        if (leg.phase === 'go') {
          // Occasional mid-walk pause to look around curiously before continuing.
          if (leg.pauseAt !== null && !leg.pausedOnce && leg.progress >= leg.pauseAt) {
            leg.pausedOnce = true
            leg.pauseUntil = nowSec + 0.9 + rand() * 0.8
            headTarget = (rand() < 0.5 ? -1 : 1) * (0.35 + rand() * 0.2)
            lookUntil = leg.pauseUntil
          }
          if (nowSec < leg.pauseUntil) {
            stepping = false
          } else {
            const lowBatteryScale = batteryEnergy < LOW_BATTERY && !hurry ? LOW_BATTERY_SPEED : 1
            const speedScale = hurry ? RUN : currentProfile.speedScale * leg.pace * lowBatteryScale
            const step = off < 0.5 ? Math.min(leg.ctrl ? leg.arcLen * (1 - leg.progress) : dist, WALK_SPEED * speedScale * dt) : 0
            if (leg.ctrl) {
              const nextP = Math.min(1, leg.progress + step / Math.max(0.001, leg.arcLen))
              const inv = 1 - nextP
              pos.x = inv * inv * leg.from.x + 2 * inv * nextP * leg.ctrl.x + nextP * nextP * end[0]
              pos.z = inv * inv * leg.from.z + 2 * inv * nextP * leg.ctrl.z + nextP * nextP * end[2]
              leg.progress = nextP
              stepping = step > 0
              const ground = groundUnder(surfaceBelow, pos.x, pos.z, heading, scale, leg.from.y)
              pos.y = ground > pos.y ? ground : pos.y + (ground - pos.y) * (1 - Math.exp(-dt * 25))
              if (nextP >= 0.998) arrive(nowSec)
            } else {
              if (dist > 0.002) {
                pos.x += (dx / dist) * step
                pos.z += (dz / dist) * step
                leg.progress = Math.min(1, 1 - Math.max(0, dist - step) / Math.max(0.001, leg.arcLen))
              }
              stepping = step > 0
              // Along one surface: follow it, on and off the rug's 1 cm and the dock's low steps. A step
              // up is taken as a foot reaches it; a step down eases once both feet are off the edge.
              const ground = groundUnder(surfaceBelow, pos.x, pos.z, heading, scale, leg.from.y)
              pos.y = ground > pos.y ? ground : pos.y + (ground - pos.y) * (1 - Math.exp(-dt * 25))
              if (dist - step <= 0.002) arrive(nowSec)
            }
          }
        }
      }
      if (leg?.phase === 'crouch') {
        facing = leg.heading
        const k = (nowSec - leg.t0) / CROUCH
        crouch = Math.sin(Math.min(1, k) * Math.PI / 2)
        if (k >= 1) {
          const drop = end[1] - pos.y
          const across = Math.hypot(dx, dz)
          leg.phase = 'air'
          leg.t0 = nowSec
          leg.from.copy(pos)
          leg.flight = 0.5 + 0.3 * Math.abs(drop) + 0.35 * across
          leg.rise = 0.1 + 0.45 * Math.abs(drop) + 0.1 * across
        }
      } else if (leg?.phase === 'air') {
        facing = leg.heading
        const p = Math.min(1, (nowSec - leg.t0) / leg.flight)
        const { from } = leg
        pos.x = from.x + (end[0] - from.x) * p
        pos.z = from.z + (end[2] - from.z) * p
        pos.y = from.y + (end[1] - from.y) * p + 4 * leg.rise * p * (1 - p)
        // Upward speed in body heights per second, for the antenna's lag.
        rise = ((end[1] - from.y) + 4 * leg.rise * (1 - 2 * p)) / leg.flight / height
        air = Math.sin(Math.PI * p)
        if (p >= 1) {
          pos.set(...end)
          leg.phase = 'land'
          leg.t0 = nowSec
        }
      } else if (leg?.phase === 'land') {
        facing = leg.heading
        const k = (nowSec - leg.t0) / LAND
        squash = Math.max(0, 1 - k) * Math.min(1, k * 6)
        if (k >= 1) arrive(nowSec)
      }
    }

    // Mischief, or hiding after it, or an antic: its own heading and pose, over any play.
    let mischiefPose: PlayPose | null = null
    let perched: number | undefined
    if (antic && !leg) {
      const step = anticStep(nowSec, dt)
      facing = step.facing
      stepping = step.stepping
      crouch = step.crouch ?? 0
      air = step.air ?? 0
      squash = step.squash ?? 0
      rise = step.rise ?? 0
      perched = step.ground
      mischiefPose = step.pose
      active = true
    } else if (propPlay && propPlay.phase !== 'travel' && !leg) {
      const pp = propPlay
      const s = nowSec - pp.t0
      if (pp.phase === 'mount' && pp.perch) {
        const k = Math.min(1, s / 0.42)
        pos.lerpVectors(pp.from, pp.perch, k)
        pos.y += 4 * 0.08 * k * (1 - k)
        air = Math.sin(Math.PI * k)
        facing = Math.atan2(pp.perch.x - pp.from.x, pp.perch.z - pp.from.z)
        perched = pp.perch.y
        if (k >= 1) {
          pos.copy(pp.perch)
          pp.phase = 'active'
          pp.t0 = nowSec
          pp.spinYaw = heading
          pp.onStart?.(pp.kind, nowSec)
        }
      } else if (pp.phase === 'active') {
        const k = Math.max(0, Math.min(1, s / 0.35, (pp.duration - s) / 0.35))
        if (pp.kind === 'turntable' && pp.perch) {
          // Sitting on the spinning vinyl platter: rotates smoothly with the record, arms balancing.
          pos.copy(pp.perch)
          perched = pp.perch.y
          pp.spinYaw = (pp.spinYaw - dt * 3.49) % (Math.PI * 2)
          heading = pp.spinYaw
          facing = pp.spinYaw
          crouch = 0.46 * k
          mischiefPose = {
            ...STILL,
            roll: Math.sin(s * 5.2) * 0.14 * k,
            pitch: -0.06 * k,
            arms: Math.sin(s * 6.5) * 0.38 * k,
            antenna: Math.sin(s * 12) * 0.32 * k,
            wide: 1.15,
          }
        } else if (pp.kind === 'speakers') {
          // Grooving enthusiastically beside the speakers: lively beat bounce, swinging arms, happy head nod.
          const beat = Math.abs(Math.sin(Math.PI * s * 2.4))
          facing = Math.atan2(pp.lookAt[0] - pos.x, pp.lookAt[2] - pos.z)
          mischiefPose = {
            ...STILL,
            lift: 0.016 * beat * k,
            bob: -1.8 * (1 - beat) * k,
            roll: Math.sin(Math.PI * s * 1.2) * 0.2 * k,
            pitch: -0.08 * beat * k,
            arms: Math.sin(Math.PI * s * 2.4) * 0.72 * k,
            antenna: Math.sin(Math.PI * s * 2.4) * 0.36 * k,
          }
        } else if (pp.kind === 'lamp') {
          // Nodding off under the warm lamp: slow heavy droop followed by sleepy head-bob recovery.
          facing = Math.atan2(pp.lookAt[0] - pos.x, pp.lookAt[2] - pos.z)
          const cycle = (s % 2.2) / 2.2
          const droop = cycle < 0.78 ? smoothstep(cycle / 0.78) : 1 - smoothstep((cycle - 0.78) / 0.22)
          crouch = 0.32 * k
          mischiefPose = {
            ...STILL,
            pitch: (0.1 + 0.34 * droop) * k,
            roll: 0.09 * droop * k,
            bob: (-1.4 - 1.2 * droop) * k,
            eyes: Math.max(0.06, 0.55 - 0.49 * droop),
            calm: k,
            antenna: (0.28 + 0.25 * droop) * k,
          }
        } else if (pp.kind === 'porsche' && pp.perch) {
          // Test-driving the Porsche 911: seated racing lean, steering wheel grip, steering side-to-side, engine rev bob.
          pos.copy(pp.perch)
          perched = pp.perch.y
          facing = Math.atan2(pp.lookAt[0] - pos.x, pp.lookAt[2] - pos.z)
          const steer = Math.sin(s * 5.6)
          crouch = 0.42 * k
          mischiefPose = {
            ...STILL,
            pitch: 0.22 * k,
            roll: steer * 0.22 * k,
            bob: Math.sin(s * 34) * 0.45 * k,
            reach: 1.45 * k,
            arms: steer * 0.28 * k,
            antenna: -0.25 * k + Math.sin(s * 24) * 0.14 * k,
            wide: 1.18,
          }
        }
        if (s >= pp.duration) {
          if (pp.perch) {
            pp.phase = 'dismount'
            pp.t0 = nowSec
            pp.from.copy(pos)
          } else {
            propPlay = null
            nextAction = nowSec + 1.2
          }
        }
      } else if (pp.phase === 'dismount') {
        const back = new T.Vector3(...stops[pp.stop].at)
        const k = Math.min(1, s / 0.42)
        pos.lerpVectors(pp.from, back, k)
        pos.y += 4 * 0.08 * k * (1 - k)
        air = Math.sin(Math.PI * k)
        facing = Math.atan2(back.x - pp.from.x, back.z - pp.from.z)
        if (k >= 1) {
          pos.copy(back)
          at = pp.stop
          stranded = null
          propPlay = null
          nextAction = nowSec + 1.2
        }
      }
      active = true
    } else if (oops && !leg) {
      const step = mischiefStep(nowSec, dt)
      facing = step.facing
      stepping = step.stepping
      mischiefPose = step.pose
      active = true
    } else if (hiding && hiding.tuckPhase === 'in' && hiding.tuckBase && !leg) {
      // Stepping snugly behind the cover object (shelf, chair, curtain, or plant).
      const w = walkToward(hiding.tuckBase, dt)
      facing = w.facing
      stepping = w.stepping
      crouch = 0.28
      if (w.there) {
        pos.copy(hiding.tuckBase)
        hiding.tuckPhase = 'peek'
        hiding.arrived = nowSec
        // However long the way there took, it stays a while.
        hiding.until = Math.max(hiding.until, nowSec + HIDE_LEAST)
        hiding.onHidden?.()
      }
      active = true
    } else if (hiding && hiding.tuckPhase === 'out' && !leg) {
      // Stepping back out from behind the cover object to its graph stop.
      const backTo = new T.Vector3(...stops[hiding.stop].at)
      const w = walkToward(backTo, dt)
      facing = w.facing
      stepping = w.stepping
      if (w.there) {
        pos.copy(backTo)
        at = hiding.stop
        stranded = null
        hiding = null
        hurry = false
        headTarget = 0
        nextAction = nowSec + 1.0
      }
      active = true
    } else if (hiding && hiding.arrived !== null && !leg) {
      const t = nowSec - hiding.arrived
      const k = Math.min(1, t / 0.4)
      if (hiding.spot && hiding.tuckBase) {
        // Tucked behind the object, crouched low so its body stays hidden, periodically leaning
        // just its head & wide eyes out past the edge to peek at the visitor.
        const peekWave = smoothstep(Math.max(0, Math.sin(t * 1.45 - 0.35)))
        const peek = peekWave * k
        const [ox, , oz] = hiding.spot.peekOffset
        pos.x = hiding.tuckBase.x + ox * peek
        pos.z = hiding.tuckBase.z + oz * peek
        pos.y = groundUnder(surfaceBelow, pos.x, pos.z, heading, scale, hiding.tuckBase.y + 0.02)
        facing = attentionYaw ?? hiding.spot.peekYaw
        // Deep crouch when ducked behind cover, slight rise so only the head peeks past the edge.
        crouch = Math.max(crouch, (0.85 - 0.32 * peek) * k)
        headTarget = Math.sin(t * 1.6) * 0.35 * peek
        mischiefPose = {
          ...STILL,
          bob: (-4.5 + 2.2 * peek) * k,
          roll: 0.24 * peek + Math.sin(t * 24) * 0.015 * k,
          pitch: (-0.08 + 0.14 * (1 - peek)) * k,
          reach: (0.95 - 0.35 * peek) * k,
          eyes: 0.55 + 0.45 * peek,
          wide: 1 + 0.22 * peek,
          antenna: Math.sin(t * 7) * 0.16 * peek,
        }
      } else {
        // Crouched in its hiding place, hands up by its face, peeking out at what it did, trembling.
        const [tx, , tz] = hiding.target
        facing = Math.atan2(tx - pos.x, tz - pos.z)
        crouch = Math.max(crouch, 0.55 * k)
        headTarget = Math.sin(t * 1.3) * 0.45
        mischiefPose = { ...STILL, reach: 1.1 * k, eyes: 0.5 + 0.15 * Math.max(0, Math.sin(t * 1.3)), roll: Math.sin(t * 31) * 0.025 * k, pitch: -0.05 * k }
      }
      active = true
    }

    if (!activeMove && fadeMovePose(movePose, dt)) active = true
    if (activeMove) {
      const elapsed = nowSec - activeMove.t0
      const spec = BUDDY_MOVES[activeMove.id]
      if (activeMove.finishing) {
        spec.pose(elapsed, activeMove.side, movePose)
        const landed =
          activeMove.id === 'backflip'
            ? elapsed >= BACKFLIP_LAND_SEC
            : movePose.lift <= 0.001 || elapsed >= activeMove.duration
        if (landed) {
          normalizeMoveAngles(movePose)
          activeMove = null
          lastMoveEndedAt = nowSec
          nextAction = Math.max(nextAction, nowSec + 0.8)
        }
        active = true
      } else if (elapsed >= activeMove.duration) {
        activeMove = null
        lastMoveEndedAt = nowSec
        resetMovePose(movePose)
        nextAction = Math.max(nextAction, nowSec + 1.0)
      } else {
        active = true
        spec.pose(elapsed, activeMove.side, movePose)
      }
    }

    if (!gesture && fadeGesturePose(gesturePose, dt)) active = true
    if (gesture) {
      const elapsed = nowSec - gesture.t0
      if (elapsed >= gesture.duration) {
        gesture = null
        resetGesturePose(gesturePose)
        nextGestureAt = nowSec + 5 + gestureRand() * 3
        headTarget = 0
      } else {
        active = true
        if (gesture.kind === 'excited' && !gesture.hop2Done && elapsed >= 0.55) {
          gesture.hop2Done = true
          hopStart = nowSec
          hopScale = 0.65
        }
        evaluateGesturePose(gesture.kind, elapsed, gesture.duration, 1 - tuckAt(), gesture.side, gesturePose)
        if (gesturePose.turnAway !== 0) facing = viewYaw + gesturePose.turnAway
        if (gesturePose.headYaw !== 0) headTarget = gesturePose.headYaw
      }
    }

    const turn = shortestAngle(facing - heading)
    heading += turn * (1 - Math.exp(-dt * 7))
    if (Math.abs(turn) > 0.003) active = true
    // Play starts once PIP faces what it came for.
    if (play && play.t0 === null && !leg) {
      const toward = play.stop === 0 ? homeYaw : stops[play.stop].yaw ?? viewYaw
      if (Math.abs(shortestAngle(toward - heading)) < 0.12) play.t0 = nowSec
    }
    // Asleep in the dock: eyes shut, slow breaths, antenna drooping.
    const doze = dozing === null ? 0 : smoothstep(nowSec - dozing)
    const played = mischiefPose ?? (dozing === null ? playPose(nowSec) : { ...STILL, eyes: 1 - 0.97 * doze, calm: doze, antenna: 0.4 * doze })
    combinedPlay.pitch = played.pitch + gesturePose.pitch
    combinedPlay.roll = played.roll + gesturePose.roll
    combinedPlay.bob = played.bob + gesturePose.bob
    combinedPlay.lift = played.lift
    combinedPlay.antenna = played.antenna + gesturePose.antenna
    combinedPlay.arms = played.arms + gesturePose.arms
    combinedPlay.eyes = Math.min(played.eyes, gesturePose.eyes)
    combinedPlay.calm = Math.min(1, played.calm + gesturePose.calm)
    combinedPlay.reach = played.reach
    combinedPlay.swipe = played.swipe
    combinedPlay.wide = played.wide * gesturePose.wide
    combinedPlay.side = played.side
    combinedPlay.back = played.back

    if (play && play.t0 !== null && play.kind !== 'dock') active = true
    // Fast asleep in the dock, the room's slow ambient tick is enough.
    if (combinedPlay.eyes < 0.999 && doze < 1) active = true
    walkAmount += ((stepping ? 1 : 0) - walkAmount) * (1 - Math.exp(-dt * 8))
    if (walkAmount > 0.01) {
      const lowStepScale = batteryEnergy < LOW_BATTERY && !hurry ? LOW_BATTERY_STEP : 1
      stepPhase += dt * STEP_RATE * (hurry ? 1.7 : currentProfile.stepScale * lowStepScale)
      active = true
    } else {
      walkAmount = 0
      stepPhase = 0
    }

    const targetYaw = leg?.reverse ? 0 : headTarget
    headYaw += (targetYaw - headYaw) * (1 - Math.exp(-dt * (leg?.reverse ? 20 : 5)))
    if (Math.abs(targetYaw - headYaw) > 0.003) active = true

    let eyeOpen = 1
    const sinceBlink = nowSec - blinkAt
    if (!reducedMotion && sinceBlink >= 0) {
      if (sinceBlink < BLINK) {
        eyeOpen = 1 - Math.sin((Math.PI * sinceBlink) / BLINK) * 0.9
        active = true
      } else blinkAt = rand() < 0.2 ? nowSec + 0.1 : nowSec + 2.2 + rand() * 3.6
    }

    let wave = 0
    const sinceWave = nowSec - waveStart
    if (sinceWave >= 0 && sinceWave < WAVE) {
      wave = smoothstep(sinceWave / 0.4) * smoothstep((WAVE - sinceWave) / 0.34)
      eyeOpen = Math.min(eyeOpen, 1 - 0.45 * wave)
      active = true
    }

    let hopY = 0
    let hopArms = 0
    const sinceHop = nowSec - hopStart
    if (sinceHop >= 0 && sinceHop < HOP) {
      const p = sinceHop / HOP
      hopY = 4 * HOP_HEIGHT * hopScale * p * (1 - p)
      hopArms = Math.sin(Math.PI * p) * hopScale
      active = true
    } else if (hopScale !== 1 && sinceHop >= HOP) {
      hopScale = 1
    }

    if (!reducedMotion) {
      // Midpoint frequencies keep integrated phases aligned across 30 and 120 fps.
      const midBobFreq = 0.5 * (prevBobFreq + currentProfile.bobFreq)
      const midAntFreq = 0.5 * (prevAntFreq + currentProfile.antennaFreq)
      const midCalm = Math.min(1, combinedPlay.calm + 0.5 * (prevCalm + currentProfile.calm))
      stepMotionPhases(motionPhases, midBobFreq, midAntFreq, midCalm, dt)
    }
    blushOn = hysteresisSwitch(blushOn, Math.max(currentProfile.blush, gesturePose.blushBoost, movePose.blush), BLUSH_HIGH, BLUSH_LOW)

    if (!reducedMotion && (nowSec < tickleUntil || nowSec < annoyedUntil || nowSec < poutUntil || nowSec < grumbleUntil || nowSec < startleUntil)) active = true
    eyeOpen = Math.min(eyeOpen, combinedPlay.eyes)
    pose({ nowSec, eyeOpen, hopY, hopArms, wave, crouch, air, squash, rise, tuck: tuckAt(), play: combinedPlay, ground: perched, still: reducedMotion })
    drawFx(nowSec)
    return active
  }

  function attend(nowSec: number, faceYaw?: number) {
    // Napping or shocked, PIP is in no state to look round; put to sleep or away, it does not.
    if (antic || routine === 'sleep' || routine === 'away') return
    if (activeMove && !activeMove.fromClick) breakMove(nowSec)
    attentionUntil = Math.max(attentionUntil, nowSec + ATTEND)
    nextAction = Math.max(nextAction, attentionUntil)
    if (faceYaw !== undefined) attentionYaw = faceYaw
  }

  const headingHome = () => homeAfterLanding || antic?.queued === 0 || (trip.length > 0 && trip[trip.length - 1] === 0)
  function status(): 'docked' | 'returning' | 'out' {
    if (at === 0 && !leg && !antic) return 'docked'
    return headingHome() ? 'returning' : 'out'
  }

  function toggleDock(nowSec: number): 'leaving' | 'returning' {
    // Napping or shocked: it gets itself back to its stop first (woken, if asleep), then home.
    if (antic) {
      antic.queued = 0
      if (antic.nap) wake(nowSec)
      return 'returning'
    }
    // The dock's switch outranks whatever PIP was up to, and whoever was pointing at it.
    clearGesture()
    breakMove(nowSec)
    dropMischief()
    play = null
    attentionUntil = 0
    attentionYaw = null
    headTarget = 0
    lookUntil = 0
    nextAction = nowSec
    if (at === 0 && !leg) {
      if (mustChargeFull && batteryEnergy < FULL_BATTERY) {
        // Still charging from critical battery: grumble and stay plugged in until full.
        grumbleUntil = nowSec + 1.6
        return 'returning'
      }
      // Out of the dock: a hop to wake up, then straight off to somewhere interesting.
      hopScale = 1
      hopStart = nowSec
      homeward = false
      planTrip(pickPoi(0))
      return 'leaving'
    }
    if (leg && (leg.phase === 'air' || leg.phase === 'land')) {
      // Mid-jump: land on the stop it is jumping to, then home.
      trip = [leg.to]
      homeAfterLanding = true
      return 'returning'
    }
    if (leg) {
      // Mid-walk: back onto the path at its nearer end, then home.
      stranded = leg.path
      leg = null
      at = null
    }
    planTrip(0)
    return 'returning'
  }

  function react(kind: DeskBuddyReaction, nowSec: number, faceYaw?: number) {
    // Asleep, a click wakes it with a start (a hover lets it sleep); shocked, it has its hands full.
    if (antic) {
      if (kind !== 'hover' && antic.nap) wake(nowSec)
      return
    }
    if (routine === 'sleep' || routine === 'away') return
    clearGesture()
    const airMove = breakMove(nowSec)
    if (kind === 'startle') {
      startleUntil = nowSec + 1.45
      startleYaw = faceYaw ?? Math.atan2(BUDDY_PROPS.guitar.lookAt[0] - pos.x, BUDDY_PROPS.guitar.lookAt[2] - pos.z)
      if (!airMove && leg?.phase !== 'air' && leg?.phase !== 'land') {
        hopScale = 1
        hopStart = nowSec
      }
      return
    }
    if (kind === 'grumble' || (isChargingDocked() && kind !== 'hover')) {
      grumbleUntil = nowSec + 1.6
      attentionUntil = Math.max(attentionUntil, nowSec + 1.8)
      return
    }
    // The user comes first: whatever PIP was playing at stops; mischief it had not yet done, too
    // (once done, it carries on: off to hide).
    if (oops && !oops.bumped) {
      oops = null
      nextAction = 0
    }
    if (play) {
      play = null
      hopStart = -Infinity
    }
    attentionUntil = Math.max(attentionUntil, nowSec + 3)
    nextAction = Math.max(nextAction, attentionUntil)
    attentionYaw = faceYaw ?? null
    trip = leg ? [leg.to] : []
    headTarget = 0
    lookUntil = 0
    // A walk, a turn or a crouch stops where PIP stands; a jump in flight lands first.
    const jumping = leg?.phase === 'air' || leg?.phase === 'land'
    if (leg && !jumping) {
      stranded = leg.path
      leg = null
      trip = []
    }
    if (kind === 'click') {
      if (!jumping && !airMove) {
        if (!reducedMotion && moveRand() < 0.5) {
          const picked = pickFeelingMove(activeMoveProbs(), recentMoves, canFitMove, moveRand, { upbeatOnly: true })
          if (picked) {
            startMove(picked, nowSec, true)
            attentionUntil = Math.max(attentionUntil, nowSec + BUDDY_MOVES[picked].duration + 0.4)
            nextAction = Math.max(nextAction, attentionUntil)
          } else {
            hopScale = 1
            hopStart = nowSec
          }
        } else {
          hopScale = 1
          hopStart = nowSec
        }
      }
    } else if (kind === 'tickle') {
      tickleUntil = nowSec + 1.25
      if (!jumping && !airMove) {
        hopScale = 1
        hopStart = nowSec
      }
    } else if (kind === 'annoyed') {
      annoyedUntil = nowSec + 1.65
      attentionUntil = Math.max(attentionUntil, nowSec + 2.5)
    } else if (kind === 'pout') {
      poutUntil = nowSec + 5.2
      attentionUntil = Math.max(attentionUntil, nowSec + 5.2)
      nextAction = Math.max(nextAction, attentionUntil)
      attentionYaw = (faceYaw ?? viewYaw) + Math.PI
    } else if (nowSec - waveStart > WAVE + 1) {
      // If the right arm is folded inward (e.g. hmph), let it unfold first before raising the wave.
      waveStart = movePose.armRZ < -0.15 ? nowSec + 0.65 : nowSec
    }
  }

  function rest() {
    tickleUntil = annoyedUntil = poutUntil = grumbleUntil = startleUntil = -Infinity
    startleYaw = null
    clearGesture()
    resetGesturePose(gesturePose)
    for (const k of BUDDY_GESTURE_KINDS) lastGestureAt[k] = -Infinity
    nextGestureAt = 0
    activeMove = null
    lastMoveEndedAt = -Infinity
    nextIdleMoveAt = 0
    pendingStopMove = false
    recentMoves.length = 0
    resetMovePose(movePose)
    copyWalkStyle(currentWalkStyle, targetWalkStyle)
    dropMischief()
    if (antic) notifyNapWake(antic, last >= 0 ? last : 0)
    antic = null
    fx.hide()
    glow.visible = false
    pos.set(...home.at)
    at = 0
    stranded = null
    trip = []
    leg = null
    heading = homeYaw
    headYaw = headTarget = 0
    lookUntil = 0
    walkAmount = stepPhase = 0
    waveStart = hopStart = -Infinity
    hopScale = 1
    attentionUntil = 0
    attentionYaw = null
    homeAfterLanding = false
    play = null
    recent = []
    recentEdges.length = 0
    strolls = 0
    last = -1
    dozing = null
    homeward = false
    pose({
      nowSec: 0,
      eyeOpen: routine === 'sleep' ? 0.03 : 1,
      hopY: 0,
      hopArms: 0,
      wave: 0,
      crouch: 0,
      air: 0,
      squash: 0,
      rise: 0,
      tuck: tuckAt(),
      play: STILL,
      applyEmotion: reducedMotion,
      still: reducedMotion,
    })
  }

  /** One frame of mischief: where PIP faces, whether it steps, and its pose. */
  function mischiefStep(nowSec: number, dt: number): { facing: number; stepping: boolean; pose: PlayPose } {
    const o = oops!
    const [tx, , tz] = o.plan.target
    const toward = Math.atan2(tx - pos.x, tz - pos.z)
    const s = nowSec - o.t0
    const p = { ...STILL }
    const next = (phase: typeof o.phase) => { o.phase = phase; o.t0 = nowSec }
    const ground = () => { pos.y = groundUnder(surfaceBelow, pos.x, pos.z, heading, scale, pos.y + 0.02) }
    switch (o.phase) {
      case 'approach': {
        // Up to it: square to it first, then a few steps until its front is just short of it.
        const dx = tx - pos.x, dz = tz - pos.z
        const dist = Math.hypot(dx, dz)
        const left = Math.min(dist - (o.plan.radius + FRONT_GAP), APPROACH_MAX - o.travelled)
        const off = Math.abs(shortestAngle(toward - heading))
        if (left > 0.002 && s < 4) {
          const step = off < 0.5 ? Math.min(left, WALK_SPEED * dt) : 0
          pos.x += (dx / dist) * step
          pos.z += (dz / dist) * step
          o.travelled += step
          ground()
          return { facing: toward, stepping: step > 0, pose: p }
        }
        if (off < 0.15 || s >= 4) next('swipe')
        return { facing: toward, stepping: false, pose: p }
      }
      case 'swipe': {
        // A lean in and a swing of the right arm: it touches the thing on the way through.
        const k = Math.min(1, s / SWIPE)
        p.swipe = 1.5 * Math.sin(Math.PI * Math.min(1, k * 1.15))
        p.pitch = 0.16 * Math.sin(Math.PI * k)
        p.arms = 0.25 * Math.sin(Math.PI * k)
        if (!o.bumped && k >= SWIPE_TOUCH) {
          o.bumped = true
          o.plan.onBump(nowSec)
        }
        if (k >= 1) {
          next('startle')
          o.from.copy(pos)
          o.away.set(pos.x - tx, 0, pos.z - tz).normalize()
          hopStart = nowSec
        }
        return { facing: toward, stepping: false, pose: p }
      }
      case 'startle': {
        // It jumps back as the thing goes over: eyes wide, arms flung up, antenna whipping.
        const k = Math.min(1, s / STARTLE)
        pos.copy(o.from).addScaledVector(o.away, JUMP_BACK * (1 - (1 - k) ** 3))
        ground()
        p.wide = 1.45
        p.pitch = -0.22 * Math.sin(Math.PI * Math.min(1, k * 1.4))
        p.roll = Math.sin(s * 38) * 0.07
        p.antenna = Math.sin(s * 45) * 0.5 * (1 - 0.5 * k)
        if (k >= 1) next('cover')
        return { facing: toward, stepping: false, pose: p }
      }
      case 'cover': {
        // Hands to its face, staring at what it did, shaking.
        const k = Math.min(1, s / 0.2)
        p.reach = 2.1 * k
        p.pitch = 0.2 * k
        p.wide = 1.3
        p.roll = Math.sin(s * 40) * 0.045
        p.bob = -1 * Math.abs(Math.sin(s * 22))
        p.antenna = Math.sin(s * 20) * 0.2
        if (s >= COVER) next('glance')
        return { facing: toward, stepping: false, pose: p }
      }
      case 'glance': {
        // A guilty look at the user: head tilted, eyes half shut, hands fidgeting. Then it runs.
        const k = Math.min(1, s / 0.3)
        p.roll = 0.25 * k
        p.eyes = 0.55
        p.reach = 0.9 + 0.25 * Math.sin(s * 9)
        if (s >= GLANCE) {
          const plan = o.plan
          oops = null
          hiding = { stop: plan.hide, target: plan.target, arrived: null, until: nowSec + HIDE_MAX }
          hurry = true
          planTrip(plan.hide)
          if (!trip.length) {
            hiding.arrived = nowSec
            hurry = false
          }
        }
        return { facing: attentionYaw ?? viewYaw, stepping: false, pose: p }
      }
    }
  }

  function mischief(plan: BuddyMischief, nowSec: number) {
    if (leg || antic || !Number.isInteger(plan.hide) || plan.hide < 0 || plan.hide >= stops.length) return false
    if (breakMove(nowSec)) return false
    play = null
    trip = []
    attentionUntil = 0
    attentionYaw = null
    headTarget = 0
    lookUntil = 0
    hiding = null
    hurry = false
    nextAction = Infinity
    oops = { plan, phase: 'approach', t0: nowSec, bumped: false, travelled: 0, from: pos.clone(), away: new T.Vector3() }
    return true
  }

  function hideBehind(spot: BuddyHideSpot, nowSec: number, onHidden?: () => void) {
    if (antic || routine === 'sleep' || routine === 'away') return false
    if (!Number.isInteger(spot.stop) || spot.stop < 0 || spot.stop >= stops.length) return false
    if (leg && (leg.phase === 'air' || leg.phase === 'land')) return false
    if (breakMove(nowSec)) return false
    if (leg) {
      stranded = leg.path
      leg = null
      at = null
    }
    oops = null
    play = null
    trip = []
    attentionUntil = 0
    attentionYaw = null
    headTarget = 0
    lookUntil = 0
    nextAction = Infinity
    hiding = {
      stop: spot.stop,
      target: spot.cover,
      arrived: null,
      until: nowSec + HIDE_MAX,
      spot,
      onHidden,
    }
    hurry = true
    if (at === spot.stop) {
      hiding.tuckPhase = 'in'
      hiding.tuckBase = new T.Vector3(...spot.at)
      hurry = false
    } else {
      planTrip(spot.stop)
      if (!trip.length) {
        hiding.tuckPhase = 'in'
        hiding.tuckBase = new T.Vector3(...spot.at)
        hurry = false
      }
    }
    return true
  }

  function unhide(nowSec: number) {
    if (!hiding) return
    const hid = hiding.arrived !== null
    if (hiding.spot && (hiding.tuckPhase === 'in' || hiding.tuckPhase === 'peek')) {
      // Step cleanly back out from behind the furniture to the graph stop.
      hiding.tuckPhase = 'out'
      hiding.arrived = null
      hurry = false
      headTarget = 0
      if (hid) hopStart = nowSec
      return
    }
    hiding = null
    hurry = false
    headTarget = 0
    // Off about its day again (still on its way there, it walks the rest of the way first).
    nextAction = nowSec + 1.2
    // Phew: a hop.
    if (hid) hopStart = nowSec
  }

  function interactProp(kind: BuddyPropKind, nowSec: number, opts?: { onStart?: (kind: BuddyPropKind, nowSec: number) => void }) {
    if (routine === 'sleep' || routine === 'away') return false
    if (kind === 'guitar') {
      react('startle', nowSec)
      opts?.onStart?.('guitar', nowSec)
      return true
    }
    if (kind === 'plant') {
      return hideBehind(hideSpotFor('plant'), nowSec, () => opts?.onStart?.('plant', nowSec))
    }
    if (antic || (leg && (leg.phase === 'air' || leg.phase === 'land'))) return false
    const spec = BUDDY_PROPS[kind]
    if (!spec || spec.stop < 0 || spec.stop >= stops.length) return false
    if (breakMove(nowSec)) return false
    dropMischief()
    if (leg) {
      stranded = leg.path
      leg = null
      at = null
    }
    play = null
    trip = []
    attentionUntil = 0
    attentionYaw = null
    headTarget = 0
    lookUntil = 0
    nextAction = Infinity
    propPlay = {
      kind,
      stop: spec.stop,
      phase: 'travel',
      t0: nowSec,
      duration: spec.duration,
      from: pos.clone(),
      perch: spec.perch ? new T.Vector3(...spec.perch) : null,
      lookAt: spec.lookAt,
      spinYaw: heading,
      onStart: opts?.onStart,
    }
    if (at === spec.stop) {
      if (propPlay.perch) {
        propPlay.phase = 'mount'
        propPlay.from.copy(pos)
      } else {
        propPlay.phase = 'active'
        propPlay.onStart?.(kind, nowSec)
      }
    } else {
      if (at === 0) hopStart = nowSec
      planTrip(spec.stop)
      if (!trip.length) {
        propPlay.phase = propPlay.perch ? 'mount' : 'active'
        propPlay.from.copy(pos)
        if (!propPlay.perch) propPlay.onStart?.(kind, nowSec)
      }
    }
    return true
  }

  /** Whatever the user, the dock or a visit asks of PIP, mischief stops for it. */
  function dropMischief() {
    if (oops || hiding || propPlay) nextAction = 0
    if (hiding?.spot && (hiding.tuckPhase === 'in' || hiding.tuckPhase === 'peek' || hiding.tuckPhase === 'out')) {
      // Return cleanly to the nearest stop so PIP never strands behind an obstacle.
      pos.set(...stops[hiding.stop].at)
      at = hiding.stop
      stranded = null
    }
    if (propPlay && propPlay.phase !== 'travel') {
      pos.set(...stops[propPlay.stop].at)
      at = propPlay.stop
      stranded = null
    }
    oops = null
    hiding = null
    propPlay = null
    hurry = false
  }

  // ------------------------------------------------------------------ antics: a nap, a shock

  /** Off its stop on an antic, from where it stands: false if it is busy or between stops. */
  function startAntic(nowSec: number, plan: { nap?: BuddyNap; zap?: BuddyZap }): Antic | null {
    if (leg || antic || oops || hiding || at === null || at === 0 || trip.length) return null
    if (breakMove(nowSec)) return null
    play = null
    attentionUntil = 0
    attentionYaw = null
    headTarget = 0
    lookUntil = 0
    nextAction = Infinity
    return {
      nap: plan.nap ?? null, zap: plan.zap ?? null, phase: 'out', t0: nowSec, stop: at, spot: pos.clone(),
      jumpFrom: new T.Vector3(), jumpTo: new T.Vector3(), flight: 1, rise: 0,
      seat: null, seatYaw: 0, seatMoved: -Infinity, face: heading, side: 0, startled: false, sleepUntil: Infinity, slept: false, woken: false, hopped: false,
      zappedAt: null, landedAt: null, queued: null,
    }
  }

  function nap(plan: BuddyNap, nowSec: number) {
    const seat = plan.seat()
    const spot = seat && at !== null ? plan.spot(seat, stops[at].at) : null
    if (!spot) return false
    const a = startAntic(nowSec, { nap: plan })
    if (!a) return false
    a.spot.set(...spot)
    antic = a
    return true
  }

  function zap(plan: BuddyZap, nowSec: number) {
    const a = startAntic(nowSec, { zap: plan })
    if (!a) return false
    a.spot.set(...plan.spot)
    antic = a
    return true
  }


  /** Asleep or settling down on the seat: awake, with a start (and a hop), then down. */
  function wake(nowSec: number) {
    const a = antic
    if (!a?.nap || !['settle', 'lie', 'sleep'].includes(a.phase)) return
    wakeUp(a, nowSec, true)
  }

  function notifyNapWake(a: Antic, nowSec: number) {
    if (!a.nap || !a.slept || a.woken) return
    a.woken = true
    a.nap.onWake?.(nowSec)
  }

  function wakeUp(a: Antic, nowSec: number, startled: boolean) {
    notifyNapWake(a, nowSec)
    a.startled = startled
    a.phase = 'wake'
    a.t0 = nowSec
    if (startled) hopStart = nowSec
  }

  /** Walks toward `target` on the surface it is on; `there` once it has arrived. */
  function walkToward(target: T.Vector3, dt: number) {
    const dx = target.x - pos.x, dz = target.z - pos.z
    const dist = Math.hypot(dx, dz)
    if (dist <= 0.003) return { facing: heading, stepping: false, there: true }
    const facing = Math.atan2(dx, dz)
    const off = Math.abs(shortestAngle(facing - heading))
    const step = off < 0.5 ? Math.min(dist, WALK_SPEED * dt) : 0
    pos.x += (dx / dist) * step
    pos.z += (dz / dist) * step
    pos.y = groundUnder(surfaceBelow, pos.x, pos.z, heading, scale, pos.y + 0.02)
    return { facing, stepping: step > 0, there: dist - step <= 0.003 }
  }

  /** Along the jump's arc at `p` (0 … 1); returns its upward speed in body heights a second (for the antenna). */
  function arcAt(a: Antic, p: number) {
    const { jumpFrom: f, jumpTo: e } = a
    pos.set(f.x + (e.x - f.x) * p, f.y + (e.y - f.y) * p + 4 * a.rise * p * (1 - p), f.z + (e.z - f.z) * p)
    return (e.y - f.y + 4 * a.rise * (1 - 2 * p)) / a.flight / height
  }

  function jump(a: Antic, to: T.Vector3, flight: number, rise: number, phase: AnticPhase, nowSec: number) {
    a.jumpFrom.copy(pos)
    a.jumpTo.copy(to)
    a.flight = flight
    a.rise = rise
    a.phase = phase
    a.t0 = nowSec
  }

  const seatNow = new T.Vector3()
  /** On the seat: PIP stays on it, and turns with it, wherever the chair goes. True if it moved. */
  function ride(a: Antic, nowSec: number) {
    const seat = a.nap?.seat()
    if (!seat) return false
    seatNow.set(...seat.at)
    let moved = false
    if (a.seat) {
      const turn = shortestAngle(seat.yaw - a.seatYaw)
      moved = seatNow.distanceTo(a.seat) > 0.0015 || Math.abs(turn) > 0.002
      a.face += turn
      heading += turn
      a.seat.copy(seatNow)
    } else a.seat = seatNow.clone()
    if (moved) a.seatMoved = nowSec
    a.seatYaw = seat.yaw
    pos.copy(seatNow)
    return moved
  }

  /** Back on its stop: the antic is over, and off it goes about its day (or where it was asked). */
  function endAntic(a: Antic, nowSec: number) {
    notifyNapWake(a, nowSec)
    antic = null
    pos.set(...stops[a.stop].at)
    at = a.stop
    stranded = null
    fx.hide()
    glow.visible = false
    nextAction = nowSec + 1 + rand()
    if (a.queued !== null) {
      nextAction = nowSec
      if (a.queued !== at) planTrip(a.queued)
    }
  }

  interface AnticFrame {
    facing: number
    stepping: boolean
    pose: PlayPose
    crouch?: number
    air?: number
    squash?: number
    rise?: number
    /** Standing on a seat, at this height. */
    ground?: number
  }

  /** Square to the shelf's edge: from where it hangs toward the jack. */
  const wallward = (z: BuddyZap) => Math.atan2(z.contact[0] - z.grab[0], z.contact[2] - z.grab[2])

  /** One frame of a nap or a shock. */
  function anticStep(nowSec: number, dt: number): AnticFrame {
    const a = antic!
    const s = nowSec - a.t0
    const p = { ...STILL }
    const next = (phase: AnticPhase) => {
      a.phase = phase
      a.t0 = nowSec
    }
    const toward = (v: { x: number; z: number }) => Math.atan2(v.x - pos.x, v.z - pos.z)
    switch (a.phase) {
      case 'out': {
        const w = walkToward(a.spot, dt)
        if (w.there) next('aim')
        return { facing: w.facing, stepping: w.stepping, pose: p }
      }
      case 'aim': {
        // Square to the seat, or to the shelf.
        const to = a.nap ? a.nap.seat() : null
        const target = to ? { x: to.at[0], z: to.at[2] } : { x: a.zap!.grab[0], z: a.zap!.grab[2] }
        const facing = toward(target)
        if (Math.abs(shortestAngle(facing - heading)) < 0.08) next(a.nap ? 'crouch' : 'gaze')
        if (!a.nap?.seat() && a.nap) next('back')
        return { facing, stepping: false, pose: p }
      }
      case 'gaze': {
        // Up at the scope's trace: wide-eyed, antenna twitching, a little hop of excitement.
        const facing = toward({ x: a.zap!.grab[0], z: a.zap!.grab[2] })
        const k = Math.min(1, s / 0.3)
        p.pitch = -0.36 * k
        p.wide = 1.15
        p.antenna = Math.sin(s * 16) * 0.3
        if (!a.hopped && s > 0.8) {
          a.hopped = true
          hopStart = nowSec
        }
        if (s >= ZAP_GAZE) next('crouch')
        return { facing, stepping: false, pose: p }
      }
      case 'crouch': {
        const k = Math.min(1, s / (a.zap ? 0.3 : CROUCH))
        if (a.zap) p.pitch = -0.2
        if (k >= 1) {
          if (a.nap) {
            const seat = a.nap.seat()
            if (!seat) {
              next('back')
              return { facing: heading, stepping: false, pose: p }
            }
            jump(a, seatNow.set(...seat.at), 0.75, SEAT_RISE, 'leap', nowSec)
          } else jump(a, seatNow.set(...a.zap!.grab), 0.55, 0.08, 'leap', nowSec)
        }
        return { facing: heading, stepping: false, pose: p, crouch: Math.sin((k * Math.PI) / 2) }
      }
      case 'leap': {
        // Onto the seat (it may be on the move), or up at the shelf, arms reaching for its edge.
        const seat = a.nap?.seat()
        if (seat) a.jumpTo.set(...seat.at)
        const k = Math.min(1, s / a.flight)
        const rise = arcAt(a, k)
        if (a.zap) p.reach = HANG_REACH * Math.min(1, k * 1.6)
        if (k >= 1) {
          if (a.nap) {
            a.seat = null
            next('land')
          } else next('hang')
        }
        // Up at the shelf it turns square to the wall, to catch its edge with both hands.
        const facing = a.zap ? wallward(a.zap) : heading
        return { facing, stepping: false, pose: p, air: a.zap ? 0 : Math.sin(Math.PI * Math.min(1, k * 1.4)), rise }
      }
      case 'land': {
        ride(a, nowSec)
        const k = s / LAND
        if (k >= 1) {
          a.face = viewYaw
          next('settle')
        }
        return { facing: heading, stepping: false, pose: p, squash: Math.max(0, 1 - k) * Math.min(1, k * 6), ground: pos.y }
      }
      case 'settle': {
        // Round to face out, down onto its seat, and a big yawn, arms up.
        ride(a, nowSec)
        const yawn = s > 0.45 ? Math.sin((Math.PI * Math.min(1, (s - 0.45) / (NAP_SETTLE - 0.45)))) : 0
        p.reach = 2.7 * yawn
        p.pitch = -0.18 * yawn
        p.eyes = 1 - 0.75 * yawn
        if (s >= NAP_SETTLE) next('lie')
        return { facing: a.face, stepping: false, pose: p, crouch: 0.5 * smoothstep(s / 0.4), ground: pos.y }
      }
      case 'lie': {
        ride(a, nowSec)
        const k = smoothstep(s / NAP_LIE)
        a.side = k
        p.back = k
        p.side = SLEEP_ROLL * k
        p.eyes = 1 - 0.97 * k
        p.calm = k
        if (s >= NAP_LIE) {
          next('sleep')
          a.sleepUntil = nowSec + a.nap!.length
          a.slept = true
          a.nap!.onSleep?.(nowSec)
        }
        return { facing: a.face, stepping: false, pose: p, crouch: 0.5 * (1 - k), ground: pos.y }
      }
      case 'sleep': {
        // Fast asleep: slow breaths, antenna drooping, now and then a twitch. The chair moving wakes it.
        const moved = ride(a, nowSec)
        a.side = 1
        p.back = 1
        p.side = SLEEP_ROLL
        p.eyes = 0.03
        p.calm = 1
        p.antenna = 0.4
        p.arms = 0.25 * Math.max(0, Math.sin(s * 0.9)) ** 30
        if (moved) wakeUp(a, nowSec, true)
        else if (nowSec >= a.sleepUntil) wakeUp(a, nowSec, false)
        return { facing: a.face, stepping: false, pose: p, ground: pos.y }
      }
      case 'wake': {
        ride(a, nowSec)
        const length = a.startled ? NAP_STARTLE : NAP_WAKE
        const k = smoothstep(s / length)
        p.back = a.side * (1 - k)
        p.side = SLEEP_ROLL * a.side * (1 - k)
        p.eyes = a.startled ? 1 : 0.1 + 0.9 * k
        p.wide = a.startled ? 1.45 : 1
        if (a.startled) p.antenna = Math.sin(s * 40) * 0.4
        if (s >= length) next(a.startled ? 'off-aim' : 'stretch')
        return { facing: a.face, stepping: false, pose: p, ground: pos.y }
      }
      case 'stretch': {
        ride(a, nowSec)
        const y = Math.sin(Math.PI * Math.min(1, s / NAP_STRETCH))
        p.reach = 2.9 * y
        p.pitch = -0.22 * y
        p.eyes = 1 - 0.6 * y
        p.lift = 0.006 * y
        if (s >= NAP_STRETCH) next('off-aim')
        return { facing: a.face, stepping: false, pose: p, ground: pos.y }
      }
      case 'off-aim': {
        // Once the chair stands still: turned to where it jumps down.
        ride(a, nowSec)
        // Where the chair is now (it may have been moved); where it came up from, if nowhere else will do.
        const seat = a.nap!.seat()
        const spot = seat ? a.nap!.spot(seat, stops[a.stop].at) : null
        if (spot) a.spot.set(...spot)
        const facing = toward(a.spot)
        if (a.startled) p.wide = 1.25
        if (nowSec - a.seatMoved >= SEAT_STILL && Math.abs(shortestAngle(facing - heading)) < 0.1) next('off-crouch')
        return { facing, stepping: false, pose: p, ground: pos.y }
      }
      case 'off-crouch': {
        ride(a, nowSec)
        const k = Math.min(1, s / CROUCH)
        if (k >= 1) {
          a.seat = null
          jump(a, a.spot, 0.6, 0.15, 'off-leap', nowSec)
        }
        return { facing: heading, stepping: false, pose: p, crouch: Math.sin((k * Math.PI) / 2), ground: pos.y }
      }
      case 'off-leap': {
        const k = Math.min(1, s / a.flight)
        const rise = arcAt(a, k)
        if (k >= 1) next('off-land')
        return { facing: heading, stepping: false, pose: p, air: Math.sin(Math.PI * Math.min(1, k * 1.4)), rise }
      }
      case 'off-land': {
        const k = s / LAND
        if (k >= 1) next('back')
        return { facing: heading, stepping: false, pose: p, squash: Math.max(0, 1 - k) * Math.min(1, k * 6) }
      }
      case 'hang': {
        // Caught the shelf's edge: hanging on, feet dangling, a hand on the probe's live jack.
        const z = a.zap!
        pos.set(...z.grab)
        pos.y -= 0.004 * Math.sin(s * 14)
        p.reach = HANG_REACH
        p.wide = 1.2
        if (s >= ZAP_HANG) {
          next('jolt')
          a.zappedAt = nowSec
          z.onZap?.(nowSec)
        }
        return { facing: wallward(z), stepping: false, pose: p, air: 0.35, ground: z.grab[1] - 0.6 }
      }
      case 'jolt': {
        // The shock: stiff, shaking, lit up, eyes flashing wide and shut, antenna buzzing.
        const z = a.zap!
        pos.set(z.grab[0] + 0.004 * Math.sin(s * 97), z.grab[1] + 0.003 * Math.sin(s * 83), z.grab[2] + 0.004 * Math.sin(s * 71))
        p.reach = HANG_REACH + 0.15 * Math.sin(s * 80)
        p.roll = 0.1 * Math.sin(s * 71)
        p.pitch = 0.08 * Math.sin(s * 53)
        p.wide = Math.floor(s * 24) % 2 ? 1.6 : 0.35
        p.antenna = 0.35 * Math.sin(s * 90)
        if (s >= ZAP_JOLT) {
          const land = seatNow.set(...z.land)
          jump(a, land, ZAP_FALL, 0.05, 'fall', nowSec)
        }
        return { facing: wallward(z), stepping: false, pose: p, air: 0.5 + 0.3 * Math.sin(s * 60), ground: z.grab[1] - 0.6 }
      }
      case 'fall': {
        // Flung off, tumbling back, arms flailing.
        const k = Math.min(1, s / a.flight)
        const rise = arcAt(a, k)
        p.back = smoothstep(k * 1.15)
        p.arms = 0.6 * Math.sin(s * 30)
        p.wide = 1.4
        if (k >= 1) {
          next('dazed')
          a.landedAt = nowSec
        }
        return { facing: heading, stepping: false, pose: p, air: 0.8, rise }
      }
      case 'dazed': {
        // Flat on its back, seeing stars: eyes rolling, antenna drooping and smoking.
        p.back = 1
        p.eyes = 0.45 + 0.1 * Math.sin(s * 3)
        p.wide = 0.85
        p.antenna = 0.5
        headTarget = 0.45 * Math.sin(s * 4.2)
        if (s >= ZAP_DAZED) {
          headTarget = 0
          next('up')
        }
        return { facing: heading, stepping: false, pose: p, squash: s < 0.3 ? 1 - s / 0.3 : 0 }
      }
      case 'up': {
        p.back = 1 - smoothstep(s / ZAP_UP)
        p.eyes = 0.5
        if (s >= ZAP_UP) next('shake')
        return { facing: heading, stepping: false, pose: p }
      }
      case 'shake': {
        const k = 1 - s / ZAP_SHAKE
        p.roll = 0.22 * Math.sin(s * 30) * k
        p.antenna = 0.4 * Math.sin(s * 35) * k
        p.eyes = 0.45
        if (s >= ZAP_SHAKE) next('back')
        return { facing: heading, stepping: false, pose: p }
      }
      case 'back': {
        // Back to its stop, a little wobbly after a shock.
        const w = walkToward(new T.Vector3(...stops[a.stop].at), dt)
        if (a.zap) p.roll = 0.06 * Math.sin(s * 7)
        if (w.there) endAntic(a, nowSec)
        return { facing: w.facing, stepping: w.stepping, pose: p }
      }
    }
  }

  /** The antics' effects, where PIP is this frame: the Zzz, the shock's arcs, sparks and glow, the smoke. */
  const fxAt = { head: new T.Vector3(), tip: new T.Vector3(), left: new T.Vector3(), right: new T.Vector3(), contact: new T.Vector3() }
  let fxShown = false
  function inParent(o: T.Object3D, local: V3, out: T.Vector3) {
    out.set(...local)
    o.localToWorld(out)
    return root.parent ? root.parent.worldToLocal(out) : out
  }
  function drawFx(nowSec: number) {
    const a = antic
    if (!a && propPlay?.kind === 'lamp' && propPlay.phase === 'active') {
      fxShown = true
      root.updateWorldMatrix(true, true)
      fx.zzz(inParent(torso, [0, 62, 0], fxAt.head), nowSec - propPlay.t0)
      return
    }
    if (!a && dozing !== null) {
      fxShown = true
      root.updateWorldMatrix(true, true)
      fx.zzz(inParent(torso, [0, 62, 0], fxAt.head), nowSec - dozing)
      return
    }
    if (!a) {
      if (fxShown) {
        fx.hide()
        glow.visible = false
        fxShown = false
      }
      return
    }
    fxShown = true
    root.updateWorldMatrix(true, true)
    fx.zzz(a.phase === 'sleep' ? inParent(torso, [0, 62, 0], fxAt.head) : null, nowSec - a.t0)
    const z = a.zap
    if (z && a.phase === 'jolt') {
      const s = nowSec - a.t0
      fxAt.contact.set(...z.contact)
      fx.arcs(fxAt.contact, [inParent(armL, [0, -15, 0], fxAt.left), inParent(armR, [0, -15, 0], fxAt.right), inParent(antenna, [0, 15, 0], fxAt.tip)], s)
      glow.visible = Math.floor(s * 20) % 3 !== 2
      glowMat.opacity = 0.12 + 0.16 * Math.abs(Math.sin(s * 47))
    } else {
      fx.arcs(null, [], 0)
      glow.visible = false
    }
    const bursts: SparkBurst[] = []
    if (z && a.zappedAt !== null) {
      fxAt.contact.set(...z.contact)
      bursts.push({ at: fxAt.contact, s: nowSec - a.zappedAt, count: 10, speed: 0.9, seed: 3 })
      bursts.push({ at: fxAt.contact, s: nowSec - a.zappedAt - 0.45, count: 8, speed: 0.75, seed: 11 })
      bursts.push({ at: fxAt.contact, s: nowSec - a.zappedAt - 0.9, count: 6, speed: 0.6, seed: 17 })
    }
    const since = a.landedAt === null ? -1 : nowSec - a.landedAt
    if (since >= 0) {
      inParent(antenna, [0, 15, 0], fxAt.tip)
      bursts.push({ at: fxAt.tip, s: since, count: 4, speed: 0.4, seed: 29 })
    }
    fx.sparks(bursts)
    fx.smoke(since >= 0 && since < ZAP_SMOKE ? fxAt.tip : null, since, Math.max(0, (since - (ZAP_SMOKE - 1.5)) / 1.5))
  }

  function visit(goal: number, nowSec: number) {
    if (!Number.isInteger(goal) || goal < 0 || goal >= stops.length) return false
    // Asked out while it is to stay in: home again afterwards.
    if (routine === 'stay') homeward = goal !== 0
    if (antic) {
      // Back on its stop first (woken, if asleep), then off.
      antic.queued = goal
      if (antic.nap) wake(nowSec)
      return true
    }
    if (at === goal && !leg) return false
    clearGesture()
    breakMove(nowSec)
    dropMischief()
    play = null
    attentionUntil = 0
    attentionYaw = null
    headTarget = 0
    lookUntil = 0
    nextAction = nowSec
    homeAfterLanding = false
    if (leg && (leg.phase === 'air' || leg.phase === 'land')) {
      // Mid-jump: land on the stop it is jumping to, then on from there.
      trip = leg.to === goal ? [goal] : [leg.to, ...route(leg.to, goal)]
      return true
    }
    if (leg) {
      // Mid-walk: back onto the path at its nearer end, then on.
      stranded = leg.path
      leg = null
      at = null
    }
    if (at === 0) {
      hopScale = 1
      hopStart = nowSec
    }
    planTrip(goal)
    return true
  }

  function setRoutine(next: PipRoutine) {
    if (next === routine) return
    const was = routine
    routine = next
    root.visible = next !== 'away'
    // Nor drafted by the reconstruction.
    root.userData.recon = next === 'away' ? 'skip' : undefined
    // Out of sight it is home at once; standing still there anyway (reduced motion), it only shuts or opens its eyes.
    if (next === 'away' || last < 0) {
      rest()
      return
    }
    homeward = next !== 'free'
    if (next === 'sleep') breakMove(last)
    // Woken, or free to go: a moment before it sets off.
    if (was !== 'free') nextAction = last + 1.5
  }

  function setBattery(energy: number, charging?: boolean) {
    const clamped = Math.max(0, Math.min(1, energy))
    batteryEnergy = clamped
    if (charging !== undefined) batteryCharging = charging
    if (clamped < CRITICAL_BATTERY) {
      mustChargeFull = true
    } else if (mustChargeFull && clamped >= FULL_BATTERY) {
      mustChargeFull = false
      if (at === 0 && !leg && !antic && routine === 'free') {
        play = null
        if (last >= 0) {
          hopStart = last
          nextAction = last + 0.7
        }
      }
    }
  }

  function setFeelings(feelings: Feelings | null) {
    storedFeelings = feelings
      ? { p: { ...feelings.p }, valence: feelings.valence, arousal: feelings.arousal, top: feelings.top, second: feelings.second }
      : null
    refreshTargetProfile()
  }

  function setEmotion(next: PipMoodId | Pip3DEmotionId | null) {
    labelOverride = next
    if (next !== null && storedFeelings !== null) clearGesture()
    refreshTargetProfile()
  }

  function setWanderMood(next: PipMoodId | null) {
    wanderMood = next
  }

  function setSpeaking(next: boolean) {
    speaking = next
    if (next) {
      clearGesture()
      if (last >= 0) breakMove(last)
    }
  }

  function setReducedMotion(enabled: boolean) {
    if (enabled === reducedMotion) return
    reducedMotion = enabled
    if (enabled) {
      clearGesture()
      resetGesturePose(gesturePose)
      activeMove = null
      pendingStopMove = false
      resetMovePose(movePose)
      copyProfile(currentProfile, targetProfile)
      copyWalkStyle(currentWalkStyle, targetWalkStyle)
      upbeatOn = hysteresisSwitch(upbeatOn, currentProfile.upbeat, UPBEAT_HIGH, UPBEAT_LOW)
      blushOn = hysteresisSwitch(blushOn, currentProfile.blush, BLUSH_HIGH, BLUSH_LOW)
      upbeatMix = upbeatOn ? 1 : 0
      applyStillPose()
    }
  }

  const nowSecStartled = () => last >= 0 && last < startleUntil

  rest()
  return {
    object: root, fx: fx.object, update, react, attend, toggleDock, status, rest, visit, mischief, hideBehind, interactProp, unhide, nap, zap, wake,
    mood: () => (antic ? (antic.nap ? 'napping' : 'zapped') : oops ? 'oops' : hiding ? (hiding.arrived === null ? 'fleeing' : 'hiding') : null),
    hidingSpot: () => hiding?.spot?.kind ?? null,
    propActivity: () => (propPlay ? propPlay.kind : nowSecStartled() ? 'guitar' : hiding?.spot?.kind === 'plant' ? 'plant' : null),
    asleep: () => antic?.phase === 'sleep' || (routine === 'sleep' && at === 0 && !leg && !antic),
    setRoutine,
    routine: () => routine,
    setFeelings,
    setEmotion,
    setWanderMood,
    setSpeaking,
    setReducedMotion,
    gesture: () => gesture?.kind ?? null,
    perform,
    move: () => activeMove?.id ?? null,
    emotion: () => wanderMoodNow(),
    emotion3d: () => emotion3dNow(),
    setBattery,
    battery: () => ({
      energy: batteryEnergy,
      low: batteryEnergy < LOW_BATTERY,
      critical: batteryEnergy < CRITICAL_BATTERY,
      charging: isChargingDocked() || batteryCharging,
      mustCharge: mustChargeFull,
    }),
    docked: () => at === 0 && !leg && !antic,
    activity: () => (play && play.t0 !== null ? play.kind : null),
    standingAt: () => (leg || antic ? null : at),
  }
}

/**
 * PIP's own clock: real seconds in, PIP's seconds out. It runs while PIP is live and stands still
 * while PIP is frozen (a workspace or the monitor open, the room hidden, the tab away): a gap of more
 * than `maxGap` between two readings is taken out, so after a pause PIP carries on from the very
 * step it froze on, instead of catching up (finishing a walk, a play or a stroll) in one jump.
 */
export function createBuddyClock(maxGap = 0.25) {
  let offset = 0
  let last = -1
  return {
    /** PIP's time now; read it for every frame and every reaction while PIP is live. */
    tick(realSec: number) {
      if (last >= 0 && realSec - last > maxGap) offset += realSec - last - 1 / 60
      last = Math.max(last, realSec)
      return realSec - offset
    },
  }
}

/** What PIP does this frame: walks on, stands frozen where it is, or stands at home in its dock. */
export type BuddyMode = 'run' | 'freeze' | 'rest'

export interface BuddyFrameState {
  /** The room is live: shown, not paused (no workspace or monitor open), the tab in front. */
  running: boolean
  /** The room is revealed (no reconstruction running). */
  revealed: boolean
  /** The user asked for reduced motion. */
  reducedMotion: boolean
}

/**
 * Only the reconstruction and reduced motion send PIP home (still, in its dock). Anything else that
 * stops the room (a workspace open, the monitor, the room hidden or paused, the tab away) freezes
 * PIP where it stands; it walks on from there when the room is live again. A click on a lamp, the
 * chair, a drawer or any other object, and what it changes, is none of these: PIP strolls on.
 */
export function buddyMode({ running, revealed, reducedMotion }: BuddyFrameState): BuddyMode {
  if (!revealed || reducedMotion) return 'rest'
  return running ? 'run' : 'freeze'
}

/** Its dock, as far as each frame goes. */
export interface BuddyDockLike {
  update(nowSec: number, docked: boolean): boolean
  rest(docked: boolean): void
}

/**
 * Drives PIP (and its dock) frame by frame on PIP's clock: see `buddyMode`. PIP heads home to charge
 * only on its own (every four to six strolls) or when the dock is clicked (`toggleDock`).
 */
export function createBuddyDriver(buddy: DeskBuddy, dock?: BuddyDockLike) {
  const clock = createBuddyClock()
  let resting = true
  return {
    /** PIP's time for a reaction now (hover, click, the dock's switch), while PIP is live. */
    now: (realSec: number) => clock.tick(realSec),
    /** One frame. `moving`: PIP or its dock wants the next frame too. */
    frame(realSec: number, state: BuddyFrameState): { mode: BuddyMode; moving: boolean } {
      const mode = buddyMode(state)
      if (mode === 'run') {
        buddy.setReducedMotion(false)
        resting = false
        const nowSec = clock.tick(realSec)
        const walking = buddy.update(nowSec)
        const easing = dock ? dock.update(nowSec, buddy.docked()) : false
        return { mode, moving: walking || easing }
      }
      if (mode === 'rest') {
        if (state.revealed && state.reducedMotion) {
          if (!resting) {
            resting = true
            buddy.rest()
            dock?.rest(true)
          }
          buddy.setReducedMotion(true)
        } else {
          buddy.setReducedMotion(false)
          if (!resting) {
            resting = true
            buddy.rest()
            dock?.rest(true)
          }
        }
      }
      return { mode, moving: false }
    },
  }
}
