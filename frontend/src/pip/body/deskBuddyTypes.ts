// What the 3D PIP can be told and asked (DeskBuddy), and what it is built with.
import * as T from 'three'
import type {
  Beat,
  V3,
  BuddyActivity,
  BuddyHideKind,
  BuddyHideSpot,
  BuddyPath,
  BuddyPropKind,
  BuddyStop,
  BuddyZone,
} from '../host/scene'
import type { Pip3DEmotionId, PipMoodId } from '../autonomy/emotionEngine'
import type { BondStageIndex } from '../bond'
import type { Feelings } from '../feelings/feelingsModel'
import type { BondReturnStance } from '../room/labMischief'
import type { PipRoutine } from '../presence'
import type { BuddyMoveId } from './buddyMoves'
import type { BuddyGestureKind } from './buddyFeelings'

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
   * Runs behind a room object (shelf, chair or plant), tucks its body down behind cover,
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
  /** Hide-and-seek: PIP keeps still at `place`, partly behind something (no stroll, no sound), until the round is over. */
  setSeekHidden(hidden: boolean, place?: Readonly<V3>): void
  /** Pops its head up twice from its hiding place, for whoever cannot find it. */
  peekOut(nowSec: number): void
  /** True while PIP is hiding for hide-and-seek. */
  isSeekHidden(): boolean
  /** Pops PIP back into view at a map stop with a celebratory hop when found or when hide-and-seek ends. */
  popOutAt(stopIndex: number, nowSec: number): boolean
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
  /**
   * Whole-room sleep triggered from the Mac Studio power button (separate from the visitor's saved
   * routine): `true` yawns, returns to the dock and sleeps there; `false` wakes, stretches, and
   * resumes whatever `routine()` says.
   */
  setRoomAsleep(asleep: boolean, nowSec: number): void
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
  /** Tells PIP whether the turntable record is spinning so it treadmills or grooves accordingly. */
  setMusicPlaying(playing: boolean): void
  /** Where the music's beat is, each frame it plays; null while it cannot be told (PIP then keeps a beat of its own). */
  setBeat(beat: Beat | null): void
  /** Sets friendship stage (1..5), subtly shaping closeness, glances, approach timing, moves and pat response. */
  setBondStage(stage: BondStageIndex): void
  /** Physical return-visit reaction: eager run-up after a happy visit, brief cool pout after an unforgiven sulk. */
  greetReturn(stance: BondReturnStance, nowSec: number): void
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
  /** Home is a bare stage, with room for every move. */
  openHome?: boolean
  seed?: number
}
