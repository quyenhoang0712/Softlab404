import * as T from 'three'
import {
  type Beat,
  Model,
  type V3,
  BUDDY_PROPS,
  hasMoveRoom,
  hideSpotFor,
  overheadClearance,
  type BuddyActivity,
  type BuddyHideSpot,
  type BuddyPathKind,
  type BuddyPropKind,
  type BuddyStop,
  type BuddyZone,
  addHitbox,
} from '../host/scene'
import type { Pip3DEmotionId, PipMoodId } from '../autonomy/emotionEngine'
import { bondBehaviorFor, type BondBehaviorTuning, type BondStageIndex } from '../bond'
import type { Feelings } from '../feelings/feelingsModel'
import type { BondReturnStance } from '../room/labMischief'
import { PIP_COLORS } from '../palette'
import type { PipRoutine } from '../presence'
import {
  BACKFLIP_LAND_SEC,
  BACKFLIP_TAKEOFF_SEC,
  BUDDY_MOVE_CUES,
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
import { createBuddyFx, type SparkBurst } from './buddyFx'
import { emitBuddySound } from './buddySounds'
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
import { DeskBuddyReaction, DeskBuddy, BuddyNap, BuddyZap, BuddyMischief, DeskBuddyOptions } from './deskBuddyTypes'
import { PlayPose, STILL, resetPlayPose, computeJumpArc, crouchEnvelope, fillJumpAirPose, smoothstep } from './playPose'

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

const WALK_SPEED = 0.14 // m/s
/** How often PIP shows a move of its own: on coming to a stop, one more before it leaves, and while it stands about. */
const STOP_MOVE_CHANCE = 0.95
const ENCORE_CHANCE = 0.6
const IDLE_MOVE_CHANCE = 0.9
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

/** Porsche climb & bonnet coordinates in room space (kept in front of bookcase edge x -3.301 on ascent/descent). */
const PO_BACKOFF: V3 = [-2.58, 0.006, 1.4]
const PO_TAKEOFF: V3 = [-2.98, 0.006, 1.4]
const PO_HANG: V3 = [-3.208, 1.005, 1.4]
const PO_HEAVE1_Y = 1.105
const PO_TOP_Y = 1.215
const PO_LAND: V3 = [-3.12, 0.006, 1.4]
const PO_FACE_SHELF = -Math.PI / 2
const PO_SIT_YAW = 1.18
/** Turntable facing angle toward the visitor when grooving, bowing, or recovering balance. */
const TT_VISITOR_YAW = 1.38
/** Heading to walk against the clockwise-spinning front half of the record (surface moves +z). */
const TT_TREADMILL_YAW = Math.PI
/** Smootherstep (C2) for crisp pirouette and climb ease without velocity spikes. */
const smootherstep = (k: number) => {
  const c = Math.min(1, Math.max(0, k))
  return c * c * c * (c * (c * 6 - 15) + 10)
}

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
/** In hide-and-seek it gives itself away by popping up twice: seconds, and metres. */
const SEEK_PEEK_TIME = 1.3
const SEEK_PEEK_HEIGHT = 0.09
/** And the least it peeks out from behind something in the room. */
const HIDE_LEAST = 8

/** A nap, seconds: settling on the seat (a yawn), lying down, waking (with a start: quicker), a stretch. */
const NAP_SETTLE = 1.2
const NAP_LIE = 0.9
const NAP_WAKE = 1
const NAP_STARTLE = 0.35
const NAP_STRETCH = 1.2
/** Room-sleep transitions, seconds: yawn before heading to the dock, stretch on wake. */
const ROOM_YAWN_SEC = 1.15
const ROOM_STRETCH_SEC = 1.15
/** To bed it goes straight and without dawdling, however sleepy: from the far corner it would be a minute or two at its own pace. */
const BED_PACE = 2
const BED_STEP = 1.5
/** Asleep on its back, rolled this far onto its side (0 … 1), curled up a little. */
const SLEEP_ROLL = 0.18
/** The chair stood still this long: PIP gets down. */
const SEAT_STILL = 0.3
/** A shock, seconds: gazing up, hanging on, the jolt, dazed, up again, shaking it off; the smoke. */
const ZAP_GAZE = 1.4
const ZAP_HANG = 0.35
const ZAP_JOLT = 1.1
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
  pPeak: number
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
  yawned: boolean
  hopped: boolean
  dazedSounded: boolean
  /** The jolt and the landing, when (for sparks and smoke). */
  zappedAt: number | null
  landedAt: number | null
  /** Asked for meanwhile (a visit, or 0 for the dock): off there once it is back on its stop. */
  queued: number | null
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

/** Beats a second PIP dances to when the music's own cannot be told. */
const OWN_BEATS = 2.2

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
  /** A jump's heading, flight time, parabola rise and apex fraction. */
  heading: number
  flight: number
  rise: number
  pPeak: number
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

export function createDeskBuddy({ stops, paths, surfaceBelow, isWalkClear, viewYaw, height, dock, openHome = false, seed = 1207 }: DeskBuddyOptions): DeskBuddy {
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
  // Separate RNGs so feeling gestures, body moves, and bond glances never disturb walk pace, route choice, or blink cadence.
  const gestureRand = seeded((seed ^ 0x9e3779b9) >>> 0)
  const moveRand = seeded((seed ^ 0x517cc1b7) >>> 0)
  const bondRand = seeded((seed ^ 0x3c6ef372) >>> 0)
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
  let lastStepIndex = 0
  let last = -1
  let nextAction = 0
  let blinkAt = 0
  let waveStart = -Infinity
  let hopStart = -Infinity
  let lastHopStart = -Infinity
  let hopLanded = true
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
    peeked?: boolean
    /** Told once it is behind its cover. */
    onHidden?: () => void
  } | null = null
  /** Running, not walking. */
  let hurry = false
  /** Hiding for hide-and-seek: it keeps still where it was put, half behind something, and is never out of sight altogether. */
  let seekHidden = false
  /** When it last popped its head up from there. */
  let peekStart = -Infinity
  /** A nap or a shock under way. */
  let antic: Antic | null = null
  type PropPhase =
    | 'travel' | 'active'
    | 'tt-prep' | 'tt-crouch' | 'tt-leap' | 'tt-land' | 'tt-active' | 'tt-down-aim' | 'tt-down-crouch' | 'tt-down-leap' | 'tt-down-land'
    | 'po-look' | 'po-backoff' | 'po-runup' | 'po-crouch' | 'po-leap' | 'po-hang' | 'po-heave1' | 'po-heave2' | 'po-climb' | 'po-drive'
    | 'po-slide' | 'po-lower' | 'po-dismount-hang' | 'po-drop' | 'po-land' | 'po-shake' | 'po-return'
  /** A dedicated room-prop interaction (turntable treadmill, speaker groove, lamp doze, Porsche climb & drive). */
  let propPlay: {
    kind: Exclude<BuddyPropKind, 'plant' | 'guitar'>
    stop: number
    phase: PropPhase
    t0: number
    duration: number
    phaseDur: number
    from: T.Vector3
    jumpTo: T.Vector3
    perch: T.Vector3 | null
    lookAt: V3
    fromYaw: number
    jumpYaw: number
    flight: number
    rise: number
    pPeak: number
    started: boolean
    abort: boolean
    queuedStop: number | null
    queuedHide: { spot: BuddyHideSpot; onHidden?: () => void } | null
    queuedProp: { kind: BuddyPropKind; opts?: { onStart?: (kind: BuddyPropKind, nowSec: number) => void } } | null
    queuedReact: { kind: DeskBuddyReaction; faceYaw?: number } | null
    spinMix: number
    treadmillPhase: number
    tooted: boolean
    wheed: boolean
    dizzied: boolean
    hummed: boolean
    prevBeat: number
    lastBeat: number
    lastSoundAt: number
    lastNod: number
    onStart?: (kind: BuddyPropKind, nowSec: number) => void
  } | null = null
  let musicPlaying = true
  let heardBeat: Beat | null = null
  /** Beats PIP has danced: whole numbers are when its feet come down. */
  let groove = 0
  // Scratch vectors & poses reused every frame so prop and jump updates allocate nothing.
  const arcScratch = { flight: 0.6, rise: 0.2, pPeak: 0.5 }
  const propPoseScratch: PlayPose = { ...STILL }
  const legAirPoseScratch: PlayPose = { ...STILL }
  const propGoalVec = new T.Vector3()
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
  // Precompute normalized stop closeness along the visitor-facing view axis once (zero per-frame work).
  const stopCloseness = new Float64Array(stops.length)
  {
    const vx = Math.sin(viewYaw)
    const vz = Math.cos(viewYaw)
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < stops.length; i++) {
      const proj = stops[i].at[0] * vx + stops[i].at[2] * vz
      stopCloseness[i] = proj
      if (proj < lo) lo = proj
      if (proj > hi) hi = proj
    }
    const span = hi - lo > 1e-4 ? hi - lo : 1
    for (let i = 0; i < stops.length; i++) {
      stopCloseness[i] = (stopCloseness[i] - lo) / span
    }
  }
  const frontGreetingStop = (() => {
    let best = pois[0] ?? (stops.length > 1 ? 1 : 0)
    let bestScore = -Infinity
    for (const i of pois) {
      if (stopCloseness[i] > bestScore) {
        bestScore = stopCloseness[i]
        best = i
      }
    }
    return best
  })()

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
    const tuning = activeBondTuning()
    const weight = (i: number) => {
      const s = stops[i]
      const crossLevel = s.zone === stops[from].zone ? 1 : 3
      if (stops[from].zone === 'shelf' && s.zone === 'shelf') return 0
      const closenessMult = Math.max(0.35, 1 + tuning.closenessBias * (stopCloseness[i] - 0.5))
      if (mood === 'curious') return crossLevel * closenessMult * (s.poi && s.poi.kind !== 'rug' ? 5 : s.poi ? 2 : 0.25)
      if (mood === 'bored') return crossLevel * closenessMult * (wanderStops.includes(i) ? 3.5 : s.poi ? 1.5 : 0.4)
      if (mood === 'tired') return chairStops.includes(i) ? 4 : i === 0 ? 2.5 : s.poi ? 1 : 0.2
      return crossLevel * closenessMult * (s.poi ? 4 : 0.5)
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
      for (let i = 1; i <= 19; i++) {
        const u = i / 20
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
    const straight = hurry || isDockLeg || roomSleepPhase === 'returning'
    if (isDockLeg) {
      headTarget = 0
      lookUntil = 0
    }
    const ctrl = kind === 'walk' && !straight ? pickCurveCtrl(fromPos, toStop, reverse) : undefined
    const arcLen = ctrl ? dist * 1.04 : Math.max(0.001, dist)
    const pace = straight ? 1 : 0.86 + rand() * 0.30
    const canPause = kind === 'walk' && !straight && dist > 0.6 && rand() < 0.28
    const pauseAt = canPause ? 0.38 + rand() * 0.28 : null
    if (at !== null) {
      recentEdges.push(edgeKey(at, to))
      if (recentEdges.length > 10) recentEdges.shift()
    }
    leg = {
      kind, to, path, phase: 'turn', t0: nowSec, from: fromPos, heading, flight: 0, rise: 0, pPeak: 0.5, reverse,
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
    if (roomAsleep) {
      if (roomSleepPhase === 'pending') {
        beginRoomYawn(nowSec)
        return
      }
      if (roomSleepPhase === 'returning') {
        if (at === 0) {
          trip = []
          roomSleepPhase = 'sleeping'
          play = null
          headTarget = 0
          dozing = nowSec
          nextAction = Infinity
          return
        }
        if (!trip.length) planTrip(0)
        return
      }
    }
    if (trip.length) return
    if (propPlay && propPlay.phase === 'travel' && at === propPlay.stop) {
      beginPropAtStop(propPlay, nowSec)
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
        emitBuddySound({ kind: 'gesture', gesture: 'tuck', emotion: soundEmotion() })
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
        once('wave', 0.5, () => {
          waveStart = nowSec
          emitBuddySound({ kind: 'gesture', gesture: 'wave', emotion: soundEmotion() })
        })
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
        const beat = Math.abs(Math.sin(Math.PI * groove))
        p.lift = 0.011 * beat * k
        p.bob = -1.5 * (1 - beat) * k
        p.roll = Math.sin((Math.PI * groove) / 2) * 0.14 * k
        p.arms = Math.sin(Math.PI * groove) * 0.5 * k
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
  let bondStage: BondStageIndex = 3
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

  let gesture: { kind: BuddyGestureKind; t0: number; duration: number; side: 1 | -1; hop2Done: boolean; caught: boolean } | null = null
  const lastGestureAt: Record<BuddyGestureKind, number> = {
    sulky: -Infinity,
    shy: -Infinity,
    sad: -Infinity,
    excited: -Infinity,
    sleepy: -Infinity,
  }
  let nextGestureAt = 0
  const gesturePose = createGesturePose()
  let activeMove: { id: BuddyMoveId; t0: number; duration: number; side: 1 | -1; finishing: boolean; fromClick: boolean; asked: boolean; nextCue: number } | null = null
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

  // Only pass the buddy's emotion when explicitly set, so unset buddies fall back to moodBridge.
  const soundEmotion = (): Pip3DEmotionId | undefined =>
    labelOverride !== null || storedFeelings !== null ? emotion3dNow() : undefined

  /** Effective bond tuning: stage 3 matches neutral defaults, and negative/sleepy feelings always win. */
  const activeBondTuning = (): BondBehaviorTuning => {
    const base = bondBehaviorFor(bondStage, storedFeelings)
    const em = emotion3dNow()
    if (em === 'sulky' || em === 'sad' || em === 'sleepy') {
      return {
        closenessBias: Math.min(0, base.closenessBias),
        visitorLookChance: 0,
        approachDelayScale: Math.max(1.0, base.approachDelayScale),
        patMoveChance: Math.min(0.25, base.patMoveChance),
        patHopScale: Math.min(0.85, base.patHopScale),
        patAttentionSec: Math.min(2.6, base.patAttentionSec),
      }
    }
    return base
  }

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
    if (openHome) return true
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

  function startMove(id: BuddyMoveId, nowSec: number, fromClick = false, asked = false): boolean {
    const spec = BUDDY_MOVES[id]
    clearGesture()
    activeMove = {
      id,
      t0: nowSec,
      duration: spec.duration,
      side: moveRand() < 0.5 ? -1 : 1,
      finishing: false,
      fromClick,
      asked,
      nextCue: 0,
    }
    recentMoves.push(id)
    if (recentMoves.length > RECENT_MOVES_LIMIT) recentMoves.shift()
    headTarget = 0
    lookUntil = 0
    return true
  }

  function perform(id: BuddyMoveId, nowSec: number): boolean {
    if (reducedMotion || !isBuddyMoveId(id)) return false
    if (routine === 'sleep' || routine === 'away' || roomAsleep || roomSleepPhase !== null || dozing !== null) return false
    if (speaking || antic !== null || oops !== null || hiding !== null || propPlay !== null) return false
    // Asked for, a move comes before what PIP was at by itself: its own move, a look at something, a walk.
    if (activeMove !== null && (activeMove.asked || isMoveAirborne(nowSec))) return false
    const spec = BUDDY_MOVES[id]
    if (leg !== null || trip.length > 0) {
      if (mustChargeFull || leg === null || leg.phase === 'air' || leg.phase === 'land' || leg.path.includes(0)) return false
      if (!hasMoveRoom(pos.x, pos.y, pos.z, zoneNow(), { needsSpace: true, needsHeadroom: spec.needsHeadroom, isWalkClear })) return false
    } else if (!canFitMove(spec)) return false
    breakMove(nowSec)
    play = null
    // What it was at would have sent it on its way again.
    nextAction = nowSec + spec.duration + 1.5
    if (leg !== null) {
      stranded = leg.path
      leg = null
      trip = []
    }
    pendingStopMove = false
    return startMove(id, nowSec, false, true)
  }

  function applyStillPose() {
    pose({
      nowSec: Math.max(0, last),
      eyeOpen: routine === 'sleep' || (roomAsleep && roomSleepPhase === 'sleeping') ? 0.03 : 1,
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
  /** Whole room put to sleep via the Mac Studio; independent of the visitor's saved routine. */
  let roomAsleep = false
  let roomSleepPhase: 'pending' | 'yawn' | 'returning' | 'sleeping' | 'stretch' | null = null
  let roomSleepT0 = 0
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

    const footLPitch = walkPose.footLPitch + movePose.footLPitch + p.footLPitch
    const footRPitch = walkPose.footRPitch + movePose.footRPitch + p.footRPitch
    const rawFootLY = walkPose.footLY + air * 2 + movePose.footLY + p.footLY
    const rawFootRY = walkPose.footRY + air * 2 + movePose.footRY + p.footRY
    const footLY = p.allowLowTorso ? rawFootLY : Math.max(0, Math.max(rawFootLY, 11 * Math.abs(Math.sin(footLPitch))))
    const footRY = p.allowLowTorso ? rawFootRY : Math.max(0, Math.max(rawFootRY, 11 * Math.abs(Math.sin(footRPitch))))
    footL.position.set(-13.5 + movePose.footLX, footLY, 2 + walkPose.footLZ + movePose.footLZ + p.footLZ)
    footR.position.set(13.5 + movePose.footRX, footRY, 2 + walkPose.footRZ + movePose.footRZ + p.footRZ)
    footL.rotation.set(footLPitch, 0, 0)
    footR.rotation.set(footRPitch, 0, 0)

    const breathe = still ? 0 : Math.sin(motionPhases.breathe) * (1 + 0.8 * emCalm)
    const give = crouch * 0.13 + squash * 0.16
    const grumbleHead = isGrumbling ? Math.sin(nowSec * 18) * 0.12 : 0
    const safeHeadYaw = (headYaw + p.headYaw + grumbleHead + walkPose.torsoYaw) * (1 - tuck * 0.55) + movePose.torsoYaw * (1 - tuck * 0.35)
    const rx = crouch * 0.18 - air * 0.08 + p.pitch + emPitch + walkPose.torsoPitch + movePose.torsoPitch
    const rz = walkPose.torsoRoll + p.roll + emRoll + movePose.torsoRoll
    const sx = 1 + give * 0.4 + movePose.torsoScaleX + p.torsoScaleX
    const sy = (1 + breathe * 0.012) * (1 - give) + movePose.torsoScaleY + p.torsoScaleY
    const sz = 1 + give * 0.4 + movePose.torsoScaleZ + p.torsoScaleX
    let torsoY = 8 + walkPose.torsoY - crouch * 3 - squash * 3 + p.bob + emBob + movePose.torsoY
    // Keep the lower edge of the shell at or above the feet (or seated within ~8 mm of the bonnet when allowLowTorso is set).
    if (!hiding && p.side === 0 && p.back === 0 && Math.abs(movePose.bodyPitch) < 0.05) {
      const sinX = Math.sin(rx), cosX = Math.cos(rx)
      const sinY = Math.sin(safeHeadYaw), cosY = Math.cos(safeHeadYaw)
      const sinZ = Math.sin(rz), cosZ = Math.cos(rz)
      const mYx = cosX * sinZ + sinX * sinY * cosZ
      const mYz = -sinX * cosY
      const shellFloorY = 31 * sx * Math.abs(mYx) + 22 * sz * Math.abs(mYz)
      const minY = p.allowLowTorso ? shellFloorY - 2.5 : shellFloorY
      if (torsoY < minY) torsoY = minY
    }
    torso.position.set(movePose.torsoX, torsoY, movePose.torsoZ)
    torso.rotation.set(rx, safeHeadYaw, rz)
    torso.scale.set(sx, sy, sz)
    const idleAntennaSway = still ? 0 : Math.sin(nowSec * 1.7) * 0.06
    // The antenna trails the jump: it leans back on the way up and flicks forward on the way down.
    antenna.rotation.set(
      Math.max(-0.5, Math.min(0.5, -rise * 0.45)) + squash * 0.25 + (em ? em.antennaBase * 0.5 : 0) + walkPose.antennaPitch + movePose.antennaPitch + p.antennaPitch,
      0,
      idleAntennaSway - (headYaw + p.headYaw) * 0.25 + walkPose.antennaRoll + p.antenna + emAntenna + movePose.antennaRoll,
    )
    const fling = air * 0.9 + hopArms * 1.2
    const raise = Math.max(fling, wave * (2.2 + Math.sin(nowSec * 11) * 0.35 * wave))
    // Out in the room the arms fling out to the sides; in the dock they swing forward instead.
    const side = 1 - tuck
    const moveSide = tuck > 0 ? 0.45 : 1
    // A negative x turn swings an arm forward; offsets let cartoon hands reach cleanly in front of the shell.
    armL.position.set(-34.5 + movePose.armLOffX, 32 + movePose.armLOffY + p.armOffY, movePose.armLOffZ + p.armOffZ)
    armR.position.set(34.5 + movePose.armROffX, 32 + movePose.armROffY + p.armOffY, movePose.armROffZ + p.armOffZ)
    armL.rotation.set(
      walkPose.armLX + crouch * 0.65 - fling * tuck + p.arms - p.reach + emArms + movePose.armLX + p.armLX,
      movePose.armLY,
      -fling * side + walkPose.armLZ * side + movePose.armLZ * moveSide + p.armLZ * side,
    )
    const armRZMove = movePose.armRZ * moveSide + p.armRZ * side
    const armRZCombined = armRZMove >= 0 ? Math.max(raise * side, armRZMove) : raise * side + armRZMove
    armR.rotation.set(
      walkPose.armRX * (1 - wave) + crouch * 0.65 - raise * tuck - p.arms * (1 - wave) - p.reach - p.swipe + emArms * (1 - wave) + movePose.armRX + p.armRX,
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

    const sleepFade = dozing !== null ? smoothstep(nowSec - dozing) : (routine === 'sleep' || (roomAsleep && roomSleepPhase === 'sleeping')) ? 1 : 0
    const keepBaseFace = 1 - Math.max(0, Math.min(1, movePose.faceSuppress))
    let effLid = Math.max(0, Math.min(0.92, (em ? em.lid * keepBaseFace : 0) + movePose.lid))
    let effBrow = Math.max(-0.35, Math.min(0.38, (em ? em.brow * keepBaseFace : 0) + movePose.brow))
    let effCheek = Math.max(0, Math.min(0.95, (em ? em.cheek * keepBaseFace : 0) + movePose.cheek + p.cheek))
    let effSmile = Math.max(-1, Math.min(1, (em ? em.smile * keepBaseFace : 0) + movePose.smile + p.smile))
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
    if (seekHidden) {
      last = nowSec
      const t = (nowSec - peekStart) / SEEK_PEEK_TIME
      const up = t >= 0 && t < 1
      if (up || root.position.y !== pos.y) seekPose(up ? SEEK_PEEK_HEIGHT * Math.abs(Math.sin(t * Math.PI * 2)) : 0)
      return up
    }
    if (last < 0) {
      last = nowSec
      nextAction = nowSec + (2 + rand() * 3) * activeBondTuning().approachDelayScale
      blinkAt = nowSec + 1.2 + rand() * 2
      nextGestureAt = nowSec + 4 + gestureRand() * 2
      nextIdleMoveAt = nowSec + 7 + moveRand() * 3
    }
    const dt = Math.min(Math.max(nowSec - last, 0), 0.1)
    last = nowSec
    // On to the music's beat within a second or so, never with a jump. Every other beat swings the other way, so either will do.
    groove += dt * (heardBeat?.perSecond ?? OWN_BEATS)
    if (heardBeat) {
      const off = heardBeat.count - groove
      groove += (off - Math.round(off)) * (1 - Math.exp(-dt * 3))
    }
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
      const tuning = activeBondTuning()
      if (wasPoi && bondRand() < tuning.visitorLookChance) {
        headTarget = Math.max(-0.7, Math.min(0.7, shortestAngle(viewYaw - heading)))
        lookUntil = nowSec + 1.4 + bondRand() * 0.8
      } else {
        headTarget = 0
      }
      if (wasPoi) pendingStopMove = true
      // A breather where it played (2.2–3.6 s) before it heads off so PIP still rests a calm share of the time.
      nextAction = nowSec + (2.2 + rand() * 1.4) * tuning.approachDelayScale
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
    if (mustChargeFull && routine === 'free' && !roomAsleep) {
      if ((at !== 0 || leg || antic || propPlay) && !headingHome()) {
        clearGesture()
        breakMove(nowSec)
        if (antic) {
          antic.queued = 0
          if (antic.nap) wake(nowSec)
        } else if (abortPropPlay(nowSec, { stop: 0 })) {
          // Elevated prop scene comes down via its safe dismount path before routing home.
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
      roomAsleep ||
      roomSleepPhase !== null ||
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
          caught: false,
        }
        if (picked === 'sad') emitBuddySound({ kind: 'gesture', gesture: 'sigh', emotion: soundEmotion() })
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
      (roomAsleep && roomSleepPhase !== 'pending') ||
      roomSleepPhase === 'stretch' ||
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
        if (nowSec - lastMoveEndedAt >= MOVE_COOLDOWN_SEC && moveRand() < STOP_MOVE_CHANCE) {
          const picked = pickFeelingMove(activeMoveProbs(), recentMoves, canFitMove, moveRand, { bondStage, fitting: at === null ? undefined : stops[at].moves })
          if (picked) {
            startMove(picked, nowSec, false)
            const done = nowSec + BUDDY_MOVES[picked].duration
            nextAction = Math.max(nextAction, done + 1.8 + rand() * 1.2)
            if (moveRand() < ENCORE_CHANCE) {
              nextIdleMoveAt = done + MOVE_COOLDOWN_SEC
              nextAction = Math.max(nextAction, nextIdleMoveAt + 1)
            }
          }
        }
      } else if (nowSec >= nextIdleMoveAt && nowSec - lastMoveEndedAt >= MOVE_COOLDOWN_SEC) {
        nextIdleMoveAt = nowSec + 5 + moveRand() * 3
        if (moveRand() < IDLE_MOVE_CHANCE) {
          const picked = pickFeelingMove(activeMoveProbs(), recentMoves, canFitMove, moveRand, { bondStage, fitting: at === null ? undefined : stops[at].moves })
          if (picked) {
            startMove(picked, nowSec, false)
            if (routine === 'free') {
              nextAction = Math.max(nextAction, nowSec + BUDDY_MOVES[picked].duration + 1.5)
            }
          }
        }
      }
    }

    // Room sleep safety net: once any in-flight landing/dismount/unhide finishes, begin the yawn.
    if (roomAsleep && roomSleepPhase === 'pending' && !leg && !antic && !propPlay && !hiding && !oops && !activeMove) {
      beginRoomYawn(nowSec)
    }
    if (roomAsleep && roomSleepPhase === 'returning' && !leg && !antic && !propPlay) {
      if (at === 0) {
        trip = []
        roomSleepPhase = 'sleeping'
        play = null
        headTarget = 0
        dozing ??= nowSec
      } else if (!trip.length) {
        planTrip(0)
      }
    }

    const idle = !leg && !trip.length && !play && !oops && !hiding && !antic && !propPlay && !gesture && !activeMove && !roomAsleep && roomSleepPhase === null && nowSec >= attentionUntil
    if (roomAsleep || roomSleepPhase !== null) {
      // Nothing PIP does on its own starts while the room is sleeping or transitioning.
    } else if (routine !== 'free') {
      if (at === 0 && !leg && !trip.length) homeward = false
      else if (idle && homeward) planTrip(0)
    } else if (mustChargeFull && at === 0) {
      // Stay parked in the dock until battery reaches 100%.
      if (!play) play = { kind: 'dock', stop: 0, t0: nowSec, length: Infinity, done: new Set() }
    } else if (idle && nowSec >= nextAction) {
      const tuning = activeBondTuning()
      if (rand() < 0.85) planTrip()
      else {
        headTarget =
          bondRand() < tuning.visitorLookChance
            ? Math.max(-0.7, Math.min(0.7, shortestAngle(viewYaw - heading)))
            : (rand() < 0.5 ? -1 : 1) * (0.25 + rand() * 0.3)
        lookUntil = nowSec + 1.2 + rand() * 1.4
      }
      nextAction = nowSec + (2 + rand() * 2) * tuning.approachDelayScale
    }
    if (!leg && !activeMove && roomSleepPhase !== 'yawn' && roomSleepPhase !== 'stretch' && trip.length) startLeg(nowSec)
    if ((routine === 'sleep' || (roomAsleep && roomSleepPhase === 'sleeping')) && at === 0 && !leg && !antic && !propPlay) {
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
    let lockHeading = false
    let legAirPose: PlayPose | null = null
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
        // A jump turns square to its landing point before crouching so PIP never turns in mid-air.
        const turnTol = leg.kind === 'jump' ? 0.05 : leg.reverse ? 0.08 : 0.5
        if (leg.phase === 'turn' && (dist <= 0.002 || off < turnTol)) {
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
            const speedScale = hurry ? RUN : roomSleepPhase === 'returning' ? BED_PACE : currentProfile.speedScale * leg.pace * lowBatteryScale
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
        // Finish aligning during anticipation crouch so heading is exact at takeoff.
        const rem = shortestAngle(leg.heading - heading)
        heading += Math.max(-18 * dt, Math.min(18 * dt, rem * (1 - Math.exp(-dt * 24))))
        lockHeading = true
        const k = (nowSec - leg.t0) / CROUCH
        crouch = crouchEnvelope(k)
        if (k >= 1) {
          heading = leg.heading
          const across = Math.hypot(dx, dz)
          leg.phase = 'air'
          leg.t0 = nowSec
          leg.from.copy(pos)
          // Cap apex clearance when jumping to or from a shelf compartment so the antenna never touches the board above.
          const startAt = stops[leg.path[0]].at
          const ceilA = startAt[1] + overheadClearance(startAt[0], startAt[1], startAt[2])
          const ceilB = end[1] + overheadClearance(end[0], end[1], end[2])
          const minCeil = Math.min(ceilA, ceilB)
          const hiY = Math.max(pos.y, end[1])
          const defaultClearance = 0.15 + 0.05 * Math.min(1, across)
          const maxClearance = minCeil - height - 0.019 - hiY
          const clearance = Math.min(defaultClearance, Math.max(0.03, maxClearance))
          computeJumpArc(pos.y, end[1], clearance, arcScratch)
          leg.flight = arcScratch.flight
          leg.rise = arcScratch.rise
          leg.pPeak = arcScratch.pPeak
          if (!reducedMotion) emitBuddySound({ kind: 'jump', light: false, emotion: soundEmotion() })
        }
      } else if (leg?.phase === 'air') {
        facing = leg.heading
        heading = leg.heading
        lockHeading = true
        const p = Math.min(1, (nowSec - leg.t0) / leg.flight)
        const { from } = leg
        pos.x = from.x + (end[0] - from.x) * p
        pos.z = from.z + (end[2] - from.z) * p
        pos.y = from.y + (end[1] - from.y) * p + 4 * leg.rise * p * (1 - p)
        // Upward speed in body heights per second, for the antenna's lag.
        rise = ((end[1] - from.y) + 4 * leg.rise * (1 - 2 * p)) / leg.flight / height
        air = Math.sin(Math.PI * p)
        resetPlayPose(legAirPoseScratch)
        fillJumpAirPose(p, leg.pPeak, legAirPoseScratch)
        legAirPose = legAirPoseScratch
        if (p >= 1) {
          pos.set(...end)
          leg.phase = 'land'
          leg.t0 = nowSec
          if (!reducedMotion) emitBuddySound({ kind: 'land', fall: Math.max(0, leg.from.y - end[1]), emotion: soundEmotion() })
        }
      } else if (leg?.phase === 'land') {
        facing = leg.heading
        heading = leg.heading
        lockHeading = true
        const k = (nowSec - leg.t0) / LAND
        squash = Math.max(0, 1 - k) * Math.min(1, k * 6)
        if (k >= 1) arrive(nowSec)
      }
    }

    // Mischief, or hiding after it, or an antic: its own heading and pose, over any play.
    let mischiefPose: PlayPose | null = legAirPose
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
      if (step.lockHeading) lockHeading = true
      active = true
    } else if (propPlay && propPlay.phase !== 'travel' && !leg) {
      const step = stepPropPlay(nowSec, dt)
      facing = step.facing
      stepping = step.stepping
      crouch = step.crouch
      air = step.air
      squash = step.squash
      rise = step.rise
      perched = step.ground
      mischiefPose = step.pose
      if (step.lockHeading) lockHeading = true
      active = true
    } else if (oops && !leg) {
      const step = mischiefStep(nowSec, dt)
      facing = step.facing
      stepping = step.stepping
      mischiefPose = step.pose
      active = true
    } else if (hiding && hiding.tuckPhase === 'in' && hiding.tuckBase && !leg) {
      // Stepping snugly behind the cover object (shelf, chair or plant).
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
        emitBuddySound({ kind: 'gesture', gesture: 'tuck', emotion: soundEmotion() })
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
        if (roomAsleep) beginRoomYawn(nowSec)
        else nextAction = nowSec + 1.0
      }
      active = true
    } else if (!leg && !antic && !propPlay && !oops && !hiding && (roomSleepPhase === 'yawn' || roomSleepPhase === 'stretch')) {
      const s = Math.max(0, nowSec - roomSleepT0)
      facing = at === 0 ? homeYaw : heading
      if (roomSleepPhase === 'yawn') {
        if (s >= ROOM_YAWN_SEC) {
          if (at === 0) {
            roomSleepPhase = 'sleeping'
            play = null
            headTarget = 0
            dozing = nowSec
          } else {
            roomSleepPhase = 'returning'
            planTrip(0)
            if (trip.length) startLeg(nowSec)
            else if (at === 0) {
              roomSleepPhase = 'sleeping'
              dozing = nowSec
            }
          }
        } else {
          const y = Math.sin((Math.PI * s) / ROOM_YAWN_SEC)
          mischiefPose = {
            ...STILL,
            reach: 2.5 * y,
            pitch: -0.18 * y,
            eyes: 1 - 0.78 * y,
            calm: 0.6 * y,
            antenna: 0.22 * y,
          }
        }
      } else {
        if (s >= ROOM_STRETCH_SEC) {
          roomSleepPhase = null
          if (routine === 'free') {
            homeward = false
            nextAction = nowSec + 0.6
          } else if (routine === 'stay') {
            homeward = at !== 0
          }
        } else {
          const y = Math.sin((Math.PI * s) / ROOM_STRETCH_SEC)
          mischiefPose = {
            ...STILL,
            reach: 2.8 * y,
            pitch: -0.22 * y,
            eyes: 0.35 + 0.65 * (1 - 0.55 * y),
            lift: 0.005 * y,
            smile: 0.5 * y,
          }
        }
      }
      active = true
    } else if (hiding && hiding.arrived !== null && !leg) {
      const t = nowSec - hiding.arrived
      const k = Math.min(1, t / 0.4)
      if (hiding.spot && hiding.tuckBase) {
        // Tucked behind the object, crouched low so its body stays hidden, periodically leaning
        // just its head & wide eyes out past the edge to peek at the visitor.
        const peekWave = smoothstep(Math.max(0, Math.sin(t * 1.45 - 0.35)))
        if (!hiding.peeked && peekWave >= 0.6) {
          hiding.peeked = true
          if (!reducedMotion) emitBuddySound({ kind: 'gesture', gesture: 'peek', emotion: soundEmotion() })
        }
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
          if (roomAsleep && roomSleepPhase === 'pending') beginRoomYawn(nowSec)
          else nextAction = Math.max(nextAction, nowSec + 0.8)
        }
        active = true
      } else if (elapsed >= activeMove.duration) {
        activeMove = null
        lastMoveEndedAt = nowSec
        resetMovePose(movePose)
        if (roomAsleep && roomSleepPhase === 'pending') beginRoomYawn(nowSec)
        else nextAction = Math.max(nextAction, nowSec + 1.5)
      } else {
        active = true
        if (!reducedMotion) {
          const cues = BUDDY_MOVE_CUES[activeMove.id]
          while (activeMove.nextCue < cues.length && elapsed >= cues[activeMove.nextCue].at) {
            emitBuddySound({
              kind: 'move',
              move: activeMove.id,
              cue: cues[activeMove.nextCue].cue,
              asked: activeMove.asked,
              emotion: soundEmotion(),
            })
            activeMove.nextCue += 1
          }
        }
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
        if (gesture.kind === 'sleepy' && !gesture.caught && elapsed >= 1.75) {
          gesture.caught = true
          if (!reducedMotion) emitBuddySound({ kind: 'gesture', gesture: 'nod_catch', emotion: soundEmotion() })
        }
        evaluateGesturePose(gesture.kind, elapsed, gesture.duration, 1 - tuckAt(), gesture.side, gesturePose)
        if (gesturePose.turnAway !== 0) facing = viewYaw + gesturePose.turnAway
        if (gesturePose.headYaw !== 0) headTarget = gesturePose.headYaw
      }
    }

    if (!lockHeading) {
      const turn = shortestAngle(facing - heading)
      const stepTurn = turn * (1 - Math.exp(-dt * 7))
      // Cap turn rate below 0.30 rad/frame at 60 fps so heading reversals never snap past 0.35 rad/frame.
      const maxTurn = 18 * dt
      heading += stepTurn > maxTurn ? maxTurn : stepTurn < -maxTurn ? -maxTurn : stepTurn
      if (Math.abs(turn) > 0.003) active = true
    }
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
    combinedPlay.antennaPitch = played.antennaPitch
    combinedPlay.arms = played.arms + gesturePose.arms
    combinedPlay.armLX = played.armLX
    combinedPlay.armLZ = played.armLZ
    combinedPlay.armRX = played.armRX
    combinedPlay.armRZ = played.armRZ
    combinedPlay.armOffY = played.armOffY
    combinedPlay.armOffZ = played.armOffZ
    combinedPlay.torsoScaleX = played.torsoScaleX
    combinedPlay.torsoScaleY = played.torsoScaleY
    combinedPlay.footLY = played.footLY
    combinedPlay.footLZ = played.footLZ
    combinedPlay.footLPitch = played.footLPitch
    combinedPlay.footRY = played.footRY
    combinedPlay.footRZ = played.footRZ
    combinedPlay.footRPitch = played.footRPitch
    combinedPlay.headYaw = played.headYaw
    combinedPlay.smile = played.smile
    combinedPlay.cheek = played.cheek
    combinedPlay.allowLowTorso = played.allowLowTorso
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
      stepPhase += dt * STEP_RATE * (hurry ? 1.7 : roomSleepPhase === 'returning' ? BED_STEP : currentProfile.stepScale * lowStepScale)
      active = true
    } else {
      walkAmount = 0
      stepPhase = 0
    }
    const stepIndex = Math.floor(stepPhase / Math.PI)
    if (stepping && air === 0 && !reducedMotion && stepIndex > lastStepIndex) {
      emitBuddySound({ kind: 'step', foot: stepIndex % 2 === 1 ? 'left' : 'right', emotion: soundEmotion() })
    }
    lastStepIndex = stepIndex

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
      if (!reducedMotion && hopStart !== lastHopStart) {
        lastHopStart = hopStart
        hopLanded = false
        emitBuddySound({ kind: 'jump', light: true, emotion: soundEmotion() })
      }
      const p = sinceHop / HOP
      hopY = 4 * HOP_HEIGHT * hopScale * p * (1 - p)
      hopArms = Math.sin(Math.PI * p) * hopScale
      active = true
    } else if (sinceHop >= HOP) {
      if (!hopLanded && Number.isFinite(hopStart) && !reducedMotion) {
        hopLanded = true
        emitBuddySound({ kind: 'land', fall: HOP_HEIGHT * hopScale, light: true, emotion: soundEmotion() })
      }
      if (hopScale !== 1) hopScale = 1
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
    // Napping or shocked, PIP is in no state to look round; put to sleep, away, or room sleeping, it does not.
    if (antic || seekHidden || routine === 'sleep' || routine === 'away' || roomAsleep) return
    if (activeMove && !activeMove.fromClick) breakMove(nowSec)
    attentionUntil = Math.max(attentionUntil, nowSec + ATTEND)
    nextAction = Math.max(nextAction, attentionUntil)
    if (faceYaw !== undefined) attentionYaw = faceYaw
  }

  const headingHome = () => homeAfterLanding || (roomAsleep && roomSleepPhase === 'returning') || antic?.queued === 0 || propPlay?.queuedStop === 0 || (trip.length > 0 && trip[trip.length - 1] === 0)
  function status(): 'docked' | 'returning' | 'out' {
    if (at === 0 && !leg && !antic && !propPlay) return 'docked'
    return headingHome() ? 'returning' : 'out'
  }

  function toggleDock(nowSec: number): 'leaving' | 'returning' {
    if (roomAsleep) return 'returning'
    // Napping or shocked: it gets itself back to its stop first (woken, if asleep), then home.
    if (antic) {
      antic.queued = 0
      if (antic.nap) wake(nowSec)
      return 'returning'
    }
    // Up on the turntable or Porsche: come down the safe way first, then head home.
    if (abortPropPlay(nowSec, { stop: 0 })) return 'returning'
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
        emitBuddySound({ kind: 'gesture', gesture: 'grumble', emotion: soundEmotion() })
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
    if (seekHidden) return
    // Asleep, a click wakes it with a start (a hover lets it sleep); shocked, it has its hands full.
    if (antic) {
      if (kind !== 'hover' && antic.nap) wake(nowSec)
      return
    }
    if (routine === 'sleep' || routine === 'away' || roomAsleep) return
    if (propPlay) {
      // Hover lets PIP keep performing on a shelf prop; any click or stronger reaction cancels or dismounts safely.
      if (kind === 'hover' && isElevatedProp()) return
      if (abortPropPlay(nowSec, { react: { kind, faceYaw } })) return
    }
    clearGesture()
    const airMove = breakMove(nowSec)
    if (kind === 'startle') {
      startleUntil = nowSec + 1.45
      startleYaw = faceYaw ?? Math.atan2(BUDDY_PROPS.guitar.lookAt[0] - pos.x, BUDDY_PROPS.guitar.lookAt[2] - pos.z)
      emitBuddySound({ kind: 'gesture', gesture: 'startle', emotion: soundEmotion() })
      if (!airMove && leg?.phase !== 'air' && leg?.phase !== 'land') {
        hopScale = 1
        hopStart = nowSec
      }
      return
    }
    if (kind === 'grumble' || (isChargingDocked() && kind !== 'hover')) {
      grumbleUntil = nowSec + 1.6
      attentionUntil = Math.max(attentionUntil, nowSec + 1.8)
      emitBuddySound({ kind: 'gesture', gesture: 'grumble', emotion: soundEmotion() })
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
      hopLanded = true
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
      emitBuddySound({ kind: 'poke', poke: 'click', emotion: soundEmotion() })
      const tuning = activeBondTuning()
      attentionUntil = Math.max(attentionUntil, nowSec + tuning.patAttentionSec)
      nextAction = Math.max(nextAction, attentionUntil)
      if (!jumping && !airMove) {
        if (!reducedMotion && moveRand() < tuning.patMoveChance) {
          const picked = pickFeelingMove(activeMoveProbs(), recentMoves, canFitMove, moveRand, { upbeatOnly: true, bondStage })
          if (picked) {
            startMove(picked, nowSec, true)
            attentionUntil = Math.max(attentionUntil, nowSec + BUDDY_MOVES[picked].duration + 0.4)
            nextAction = Math.max(nextAction, attentionUntil)
          } else {
            hopScale = tuning.patHopScale
            hopStart = nowSec
          }
        } else {
          hopScale = tuning.patHopScale
          hopStart = nowSec
        }
      }
    } else if (kind === 'tickle') {
      emitBuddySound({ kind: 'poke', poke: 'tickle', emotion: soundEmotion() })
      tickleUntil = nowSec + 1.25
      if (!jumping && !airMove) {
        hopScale = 1
        hopStart = nowSec
      }
    } else if (kind === 'annoyed') {
      emitBuddySound({ kind: 'poke', poke: 'annoyed', emotion: soundEmotion() })
      annoyedUntil = nowSec + 1.65
      attentionUntil = Math.max(attentionUntil, nowSec + 2.5)
    } else if (kind === 'pout') {
      emitBuddySound({ kind: 'gesture', gesture: 'pout', emotion: soundEmotion() })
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
    dropMischief(true)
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
    lastStepIndex = 0
    waveStart = hopStart = lastHopStart = -Infinity
    hopLanded = true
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
    roomSleepPhase = roomAsleep ? 'sleeping' : null
    pose({
      nowSec: 0,
      eyeOpen: routine === 'sleep' || roomAsleep ? 0.03 : 1,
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
          emitBuddySound({ kind: 'knock', emotion: soundEmotion() })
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
        if (k >= 1) {
          next('cover')
          emitBuddySound({ kind: 'gesture', gesture: 'cower', emotion: soundEmotion() })
        }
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
    if (roomAsleep || roomSleepPhase !== null || leg || antic || !Number.isInteger(plan.hide) || plan.hide < 0 || plan.hide >= stops.length) return false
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
    if (antic || routine === 'sleep' || routine === 'away' || roomAsleep || roomSleepPhase !== null) return false
    if (!Number.isInteger(spot.stop) || spot.stop < 0 || spot.stop >= stops.length) return false
    if (leg && (leg.phase === 'air' || leg.phase === 'land')) return false
    if (abortPropPlay(nowSec, { hide: { spot, onHidden } })) return true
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

  /** Standing still in its hiding place, `up` metres above it. */
  function seekPose(up: number) {
    pose({
      nowSec: Math.max(0, last), eyeOpen: 1, hopY: up, hopArms: 0, wave: 0, crouch: 0, air: 0, squash: 0, rise: 0,
      tuck: 0, play: STILL, applyEmotion: true, still: true,
    })
  }

  function peekOut(nowSec: number) {
    if (seekHidden && !reducedMotion) peekStart = nowSec
  }

  function setSeekHidden(hidden: boolean, place?: Readonly<V3>) {
    if (hidden && seekHidden && place) {
      // Off to another place in the same round, without a sound or a hop.
      pos.set(...place)
      peekStart = -Infinity
      seekPose(0)
      return
    }
    if (hidden === seekHidden) return
    seekHidden = hidden
    if (hidden) {
      clearGesture()
      activeMove = null
      pendingStopMove = false
      resetMovePose(movePose)
      dropMischief(true)
      if (antic) notifyNapWake(antic, last >= 0 ? last : 0)
      antic = null
      propPlay = null
      play = null
      trip = []
      if (leg) {
        const [a, b] = leg.path
        const da = Math.hypot(stops[a].at[0] - pos.x, stops[a].at[2] - pos.z)
        const db = Math.hypot(stops[b].at[0] - pos.x, stops[b].at[2] - pos.z)
        at = da <= db ? a : b
        pos.set(...stops[at].at)
        leg = null
        stranded = null
      } else if (at === null) {
        at = 0
        pos.set(...home.at)
        stranded = null
      }
      fx.hide()
      glow.visible = false
      peekStart = -Infinity
      if (place) pos.set(...place)
      heading = viewYaw
      headYaw = headTarget = 0
      root.visible = routine !== 'away'
      seekPose(0)
      return
    }
    // Back to where it was before the game.
    pos.set(...stops[at ?? 0].at)
    root.position.copy(pos)
    root.visible = routine !== 'away'
    if (last >= 0) nextAction = last + 1.2
    if (reducedMotion) applyStillPose()
  }

  function popOutAt(stopIndex: number, nowSec: number) {
    if (!Number.isInteger(stopIndex) || stopIndex < 0 || stopIndex >= stops.length) return false
    seekHidden = false
    clearGesture()
    activeMove = null
    pendingStopMove = false
    resetMovePose(movePose)
    dropMischief(true)
    if (antic) notifyNapWake(antic, nowSec)
    antic = null
    propPlay = null
    play = null
    trip = []
    leg = null
    stranded = null
    at = stopIndex
    pos.set(...stops[stopIndex].at)
    heading = viewYaw
    headYaw = headTarget = 0
    lookUntil = 0
    homeAfterLanding = false
    attentionUntil = 0
    attentionYaw = null
    root.visible = routine !== 'away'
    root.position.copy(pos)
    root.rotation.y = heading
    if (!reducedMotion) {
      hopScale = 1.45
      hopStart = nowSec
      hopLanded = false
      waveStart = nowSec
      nextAction = nowSec + 3.5
      emitBuddySound({ kind: 'jump', light: false, emotion: soundEmotion() })
    } else {
      hopStart = -Infinity
      waveStart = -Infinity
      nextAction = nowSec + 3.5
      applyStillPose()
    }
    return true
  }

  /** True while PIP is off its floor stop on the turntable or Porsche scene and must dismount safely. */
  function isElevatedProp(): boolean {
    if (!propPlay) return false
    if (propPlay.kind !== 'turntable' && propPlay.kind !== 'porsche') return false
    return propPlay.phase !== 'travel' && propPlay.phase !== 'tt-prep' && propPlay.phase !== 'tt-crouch' && propPlay.phase !== 'po-look'
  }

  function beginPropAtStop(pp: NonNullable<typeof propPlay>, nowSec: number) {
    pp.t0 = nowSec
    pp.from.copy(pos)
    pp.fromYaw = heading
    if (pp.kind === 'turntable' && pp.perch) {
      pp.phase = 'tt-prep'
      pp.jumpYaw = Math.atan2(pp.perch.x - pos.x, pp.perch.z - pos.z)
    } else if (pp.kind === 'porsche' && pp.perch) {
      pp.phase = 'po-look'
      pp.jumpYaw = PO_FACE_SHELF
    } else {
      pp.phase = 'active'
      pp.started = true
      if (pp.kind === 'speakers') {
        pp.prevBeat = Math.floor(groove)
        pp.lastBeat = pp.prevBeat
        pp.lastSoundAt = nowSec
        if (!reducedMotion) emitBuddySound({ kind: 'gesture', gesture: 'speaker_hum', emotion: soundEmotion() })
      } else if (pp.kind === 'lamp') {
        pp.lastNod = -1
        emitBuddySound({ kind: 'gesture', gesture: 'doze', emotion: soundEmotion() })
      }
      pp.onStart?.(pp.kind, nowSec)
    }
  }

  /**
   * Aborts an elevated turntable/Porsche scene without teleporting: PIP finishes any airborne jump,
   * then runs its normal safe dismount back to the floor stop before executing the queued request.
   * Returns true if PIP must come down safely first; false if it was already safe on a stop.
   */
  function abortPropPlay(
    nowSec: number,
    queue?: {
      stop?: number
      hide?: { spot: BuddyHideSpot; onHidden?: () => void }
      prop?: { kind: BuddyPropKind; opts?: { onStart?: (kind: BuddyPropKind, nowSec: number) => void } }
      react?: { kind: DeskBuddyReaction; faceYaw?: number }
    },
  ): boolean {
    const pp = propPlay
    if (!pp) return false
    if (!isElevatedProp()) {
      // Still standing right on the floor stop (or travelling on graph): cancel directly without teleporting.
      if (pp.phase !== 'travel') {
        at = pp.stop
        stranded = null
      }
      propPlay = null
      nextAction = nowSec
      return false
    }
    pp.abort = true
    if (queue) {
      pp.queuedStop = queue.stop ?? null
      pp.queuedHide = queue.hide ?? null
      pp.queuedProp = queue.prop ?? null
      pp.queuedReact = queue.react ?? null
    }
    const ph = pp.phase
    if (pp.kind === 'turntable') {
      if (ph === 'tt-land' || ph === 'tt-active') {
        if (pp.wheed && !pp.dizzied && !reducedMotion) {
          pp.dizzied = true
          emitBuddySound({ kind: 'gesture', gesture: 'dizzy', emotion: soundEmotion() })
        }
        pp.phase = 'tt-down-aim'
        pp.t0 = nowSec
        pp.jumpYaw = Math.atan2(stops[pp.stop].at[0] - pos.x, stops[pp.stop].at[2] - pos.z)
      }
      // tt-leap finishes landing then immediately enters tt-down-aim; tt-down-* is already coming down.
      return true
    }
    // Porsche: pick the safe return transition matching PIP's current elevation with zero position step.
    if (ph === 'po-backoff' || ph === 'po-runup' || ph === 'po-crouch' || ph === 'po-shake') {
      pp.phase = 'po-return'
      pp.t0 = nowSec
    } else if (ph === 'po-hang') {
      pp.from.copy(pos)
      pp.jumpTo.set(...PO_LAND)
      computeJumpArc(pp.from.y, pp.jumpTo.y, 0.01, arcScratch)
      pp.flight = arcScratch.flight
      pp.rise = arcScratch.rise
      pp.pPeak = arcScratch.pPeak
      pp.phase = 'po-drop'
      pp.t0 = nowSec
      emitBuddySound({ kind: 'fall', emotion: soundEmotion() })
    } else if (ph === 'po-heave1' || ph === 'po-heave2') {
      pp.from.copy(pos)
      pp.phaseDur = Math.max(0.14, (0.45 * Math.abs(pos.y - PO_HANG[1])) / Math.max(0.05, PO_TOP_Y - PO_HANG[1]))
      pp.phase = 'po-lower'
      pp.t0 = nowSec
    } else if (ph === 'po-climb' || ph === 'po-drive') {
      pp.from.copy(pos)
      pp.fromYaw = heading
      const dist = Math.hypot(pos.x - PO_HANG[0], pos.z - PO_HANG[2])
      pp.phaseDur = Math.max(0.18, (0.65 * dist) / 0.2)
      pp.phase = 'po-slide'
      pp.t0 = nowSec
    }
    // po-leap, po-slide, po-lower, po-dismount-hang, po-drop, po-land, po-return already complete safely.
    return true
  }

  function finishPropPlay(nowSec: number) {
    const pp = propPlay
    if (!pp) return
    pos.set(...stops[pp.stop].at)
    at = pp.stop
    stranded = null
    propPlay = null
    if (roomAsleep) {
      beginRoomYawn(nowSec)
      return
    }
    nextAction = nowSec + 1.2
    pendingStopMove = true
    if (pp.queuedStop !== null) {
      nextAction = nowSec
      if (pp.queuedStop !== at) planTrip(pp.queuedStop)
      return
    }
    if (pp.queuedHide) {
      hideBehind(pp.queuedHide.spot, nowSec, pp.queuedHide.onHidden)
      return
    }
    if (pp.queuedProp) {
      interactProp(pp.queuedProp.kind, nowSec, pp.queuedProp.opts)
      return
    }
    if (pp.queuedReact) {
      react(pp.queuedReact.kind, nowSec, pp.queuedReact.faceYaw)
      return
    }
    if ((mustChargeFull && routine === 'free') || homeward) {
      if (at !== 0) {
        nextAction = nowSec
        planTrip(0)
      }
    }
  }

  interface PropStepOut {
    facing: number
    stepping: boolean
    crouch: number
    air: number
    squash: number
    rise: number
    ground: number | undefined
    pose: PlayPose
    lockHeading: boolean
  }
  const propStepOut: PropStepOut = {
    facing: 0, stepping: false, crouch: 0, air: 0, squash: 0, rise: 0, ground: undefined, pose: propPoseScratch, lockHeading: false,
  }

  /** One frame of an active room-prop scene (turntable, Porsche, speakers, lamp); zero allocations. */
  function stepPropPlay(nowSec: number, dt: number): PropStepOut {
    const pp = propPlay!
    const s = nowSec - pp.t0
    const p = propPoseScratch
    resetPlayPose(p)
    const out = propStepOut
    out.facing = heading
    out.stepping = false
    out.crouch = 0
    out.air = 0
    out.squash = 0
    out.rise = 0
    out.ground = undefined
    out.pose = p
    out.lockHeading = false

    const setPhase = (phase: PropPhase) => {
      pp.phase = phase
      pp.t0 = nowSec
    }

    // ---- Speakers & lamp (stay on their graph stop)
    if (pp.phase === 'active') {
      const k = Math.max(0, Math.min(1, s / 0.35, (pp.duration - s) / 0.35))
      if (pp.kind === 'speakers') {
        const beat = Math.abs(Math.sin(Math.PI * groove))
        out.facing = Math.atan2(pp.lookAt[0] - pos.x, pp.lookAt[2] - pos.z)
        p.lift = 0.016 * beat * k
        p.bob = -1.8 * (1 - beat) * k
        p.roll = Math.sin((Math.PI * groove) / 2) * 0.2 * k
        p.pitch = -0.08 * beat * k
        p.arms = Math.sin(Math.PI * groove) * 0.72 * k
        p.antenna = Math.sin(Math.PI * groove) * 0.36 * k
        const beatNow = Math.floor(groove)
        if (beatNow > pp.prevBeat) {
          pp.prevBeat = beatNow
          if (
            !reducedMotion &&
            beatNow - pp.lastBeat >= 4 &&
            nowSec - pp.lastSoundAt >= 2 &&
            pp.duration - s > 0.15
          ) {
            pp.lastBeat = beatNow
            pp.lastSoundAt = nowSec
            emitBuddySound({ kind: 'gesture', gesture: 'speaker_groove', emotion: soundEmotion() })
          }
        }
      } else if (pp.kind === 'lamp') {
        out.facing = Math.atan2(pp.lookAt[0] - pos.x, pp.lookAt[2] - pos.z)
        const cycle = (s % 2.2) / 2.2
        const droop = cycle < 0.78 ? smoothstep(cycle / 0.78) : 1 - smoothstep((cycle - 0.78) / 0.22)
        out.crouch = 0.32 * k
        p.pitch = (0.1 + 0.34 * droop) * k
        p.roll = 0.09 * droop * k
        p.bob = (-1.4 - 1.2 * droop) * k
        p.eyes = Math.max(0.06, 0.55 - 0.49 * droop)
        p.calm = k
        p.antenna = (0.28 + 0.25 * droop) * k
        const nodIndex = Math.floor(s / 2.2)
        if (nodIndex % 2 === 1 && cycle >= 0.45 && nodIndex > pp.lastNod) {
          pp.lastNod = nodIndex
          if (!reducedMotion) emitBuddySound({ kind: 'gesture', gesture: 'lamp_breath', emotion: soundEmotion() })
        }
      }
      if (s >= pp.duration) {
        if (pp.kind === 'lamp' && !reducedMotion) {
          emitBuddySound({ kind: 'gesture', gesture: 'lamp_wake', emotion: soundEmotion() })
        }
        propPlay = null
        nextAction = nowSec + 1.2
        pendingStopMove = true
      }
      return out
    }

    // ---- Turntable scene (floor -> front half of record -> treadmill / groove -> jump forwards down)
    if (pp.kind === 'turntable' && pp.perch) {
      switch (pp.phase) {
        case 'tt-prep': {
          out.facing = pp.jumpYaw
          const env = smoothstep(s / 0.22)
          p.pitch = -0.32 * env
          p.roll = Math.sin(s * 14) * 0.14 * env
          p.antenna = Math.sin(s * 18) * 0.28 * env
          p.smile = 0.55 * env
          if (s >= 0.72 && Math.abs(shortestAngle(pp.jumpYaw - heading)) < 0.04) {
            setPhase('tt-crouch')
          }
          return out
        }
        case 'tt-crouch': {
          out.facing = pp.jumpYaw
          const rem = shortestAngle(pp.jumpYaw - heading)
          heading += Math.max(-14 * dt, Math.min(14 * dt, rem * (1 - Math.exp(-dt * 20))))
          out.lockHeading = true
          const k = s / CROUCH
          out.crouch = crouchEnvelope(k)
          p.pitch = -0.1 * (1 - smoothstep(k / 0.5))
          if (k >= 1) {
            heading = pp.jumpYaw
            at = null
            stranded = [pp.stop, pp.stop]
            pp.from.copy(pos)
            pp.jumpTo.copy(pp.perch)
            computeJumpArc(pp.from.y, pp.jumpTo.y, 0.14, arcScratch)
            pp.flight = arcScratch.flight
            pp.rise = arcScratch.rise
            pp.pPeak = arcScratch.pPeak
            setPhase('tt-leap')
            emitBuddySound({ kind: 'jump', light: false, emotion: soundEmotion() })
          }
          return out
        }
        case 'tt-leap': {
          out.facing = pp.jumpYaw
          heading = pp.jumpYaw
          out.lockHeading = true
          const pr = Math.min(1, s / pp.flight)
          pos.x = pp.from.x + (pp.jumpTo.x - pp.from.x) * pr
          pos.z = pp.from.z + (pp.jumpTo.z - pp.from.z) * pr
          pos.y = pp.from.y + (pp.jumpTo.y - pp.from.y) * pr + 4 * pp.rise * pr * (1 - pr)
          out.rise = ((pp.jumpTo.y - pp.from.y) + 4 * pp.rise * (1 - 2 * pr)) / pp.flight / height
          out.air = Math.sin(Math.PI * pr)
          fillJumpAirPose(pr, pp.pPeak, p)
          if (pr >= 1) {
            pos.copy(pp.perch)
            emitBuddySound({ kind: 'land', fall: Math.max(0, pp.from.y - pp.jumpTo.y), emotion: soundEmotion() })
            if (pp.abort) {
              pp.jumpYaw = Math.atan2(stops[pp.stop].at[0] - pos.x, stops[pp.stop].at[2] - pos.z)
              setPhase('tt-down-aim')
            } else {
              if (!pp.started) {
                pp.started = true
                pp.onStart?.('turntable', nowSec)
              }
              setPhase('tt-land')
            }
          }
          return out
        }
        case 'tt-land': {
          pos.copy(pp.perch)
          out.ground = pp.perch.y
          const targetYaw = musicPlaying ? TT_TREADMILL_YAW : TT_VISITOR_YAW
          // First 0.24 s: landing squash; 0.24..0.54 s: arms out to balance & wobble while facing -x; 0.54..0.76 s: fold arms and turn.
          if (s < 0.24) {
            const k = s / 0.24
            out.squash = Math.max(0, 1 - k) * Math.min(1, k * 6)
            out.facing = pp.jumpYaw
            p.armLZ = -0.65 * Math.sin(Math.PI * k)
            p.armRZ = 0.65 * Math.sin(Math.PI * k)
          } else if (s < 0.54) {
            const u = (s - 0.24) / 0.3
            const bal = Math.sin(Math.PI * u)
            const wob = musicPlaying ? 0.16 : 0.06
            out.facing = pp.jumpYaw
            p.roll = Math.sin((s - 0.24) * 18) * wob * bal
            p.armLZ = -0.85 * bal
            p.armRZ = 0.85 * bal
            p.antenna = Math.sin((s - 0.24) * 20) * 0.28 * bal
            p.wide = musicPlaying ? 1 + 0.15 * bal : 1
          } else {
            out.facing = targetYaw
          }
          // Compact posture whenever sideways or diagonal to the bookcase so the dust cover clears even the full AABB.
          const backMix = Math.max(Math.abs(Math.cos(heading)), Math.abs(Math.sin(2 * heading)) * 0.85)
          p.bob -= 4.5 * backMix
          p.torsoScaleY -= 0.07 * backMix
          p.antennaPitch += 1.15 * backMix
          if (s >= 0.76) {
            pp.spinMix = musicPlaying ? 1 : 0
            pp.treadmillPhase = 0
            if (!pp.wheed) {
              pp.wheed = true
              if (!reducedMotion) emitBuddySound({ kind: 'gesture', gesture: 'whee', emotion: soundEmotion() })
            }
            setPhase('tt-active')
          }
          return out
        }
        case 'tt-active': {
          pos.copy(pp.perch)
          out.ground = pp.perch.y
          const spinTarget = musicPlaying ? 1 : 0
          pp.spinMix += (spinTarget - pp.spinMix) * (1 - Math.exp(-dt * 8))
          const sm = pp.spinMix
          if (sm > 0.05) {
            // Turning record: treadmill walk -> speed up -> near-slip whirl -> proud pirouette -> little bow.
            if (s < 3.5) {
              out.facing = TT_TREADMILL_YAW
              const speedUp = smoothstep((s - 2.1) / 1.1)
              pp.treadmillPhase += dt * (19 + 10 * speedUp)
              const ph = pp.treadmillPhase
              const stride = 5.2 + 1.4 * speedUp
              const sinP = Math.sin(ph), cosP = Math.cos(ph)
              p.footLZ = sinP * stride * sm
              p.footRZ = -sinP * stride * sm
              p.footLY = Math.max(0, cosP) * 3.6 * sm
              p.footRY = Math.max(0, -cosP) * 3.6 * sm
              p.footLPitch = -Math.max(0, cosP) * 0.22 * sm
              p.footRPitch = -Math.max(0, -cosP) * 0.22 * sm
              p.armLX = -sinP * (0.52 + 0.24 * speedUp) * sm
              p.armRX = sinP * (0.52 + 0.24 * speedUp) * sm
              p.headYaw = -0.62 * smoothstep(s / 0.45) * sm
              p.pitch = (0.08 + 0.08 * speedUp) * sm
              p.roll = Math.sin(ph) * 0.05 * sm
              p.wide = 1 + 0.1 * speedUp * sm
              p.smile = 0.65 * sm
              p.cheek = 0.4 * sm
            } else if (s < 4.7) {
              // Nearly loses footing once: turns toward visitor so whirling arms sweep along +-z, then catches itself.
              out.facing = TT_VISITOR_YAW
              const u = (s - 3.5) / 1.2
              const whirl = smoothstep(u / 0.16) * (1 - smoothstep((u - 0.58) / 0.2)) * sm
              const catchEnv = Math.sin(Math.PI * Math.max(0, Math.min(1, (u - 0.66) / 0.34))) * sm
              p.pitch = -0.14 * whirl + 0.12 * catchEnv
              p.roll = Math.sin(u * 22) * 0.22 * whirl
              p.armLX = (-1.1 + Math.sin(u * 30) * 1.1) * whirl
              p.armRX = (-1.1 - Math.sin(u * 30) * 1.1) * whirl
              p.armLZ = -0.78 * whirl
              p.armRZ = 0.78 * whirl
              p.footLZ = Math.sin(u * 26) * 3.2 * whirl
              p.footRZ = -Math.sin(u * 26) * 3.2 * whirl
              p.wide = 1 + 0.34 * whirl
              p.antenna = Math.sin(u * 34) * 0.42 * whirl
              out.squash = 0.55 * catchEnv
              p.smile = 0.6 * catchEnv
            } else if (s < 6.0) {
              // One proud pirouette on the spot (2*pi rad over 0.90 s, peak ~0.22 rad/frame).
              const u = s - 4.7
              if (u < 0.22) {
                const w = Math.sin((Math.PI * u) / 0.22)
                out.facing = TT_VISITOR_YAW - 0.2 * w
                out.crouch = 0.45 * w * sm
              } else if (u < 1.12) {
                const spinK = smootherstep((u - 0.22) / 0.9)
                heading = TT_VISITOR_YAW + Math.PI * 2 * spinK
                out.facing = heading
                out.lockHeading = true
                const spinEnv = Math.sin(Math.PI * spinK)
                // Arms swept gracefully forward/up (not wide into -x) during the spin.
                p.armLX = -0.85 * spinEnv * sm
                p.armRX = -0.85 * spinEnv * sm
                p.antenna = -0.3 * spinEnv * sm
                p.smile = 0.85 * sm
                p.cheek = 0.75 * sm
              } else {
                heading = TT_VISITOR_YAW
                out.facing = TT_VISITOR_YAW
                out.lockHeading = true
                p.smile = 0.85 * sm
                p.cheek = 0.7 * sm
              }
            } else {
              // Little bow facing the visitor.
              out.facing = TT_VISITOR_YAW
              const u = (s - 6.0) / Math.max(0.2, pp.duration - 6.0)
              const bow = smoothstep(u / 0.28) * smoothstep((1 - u) / 0.28) * sm
              p.pitch = 0.36 * bow
              p.armLX = -0.42 * bow
              p.armRX = -0.42 * bow
              p.armLZ = -0.52 * bow
              p.armRZ = 0.52 * bow
              p.antennaPitch = 0.32 * bow
              p.smile = 0.9 * bow
              p.cheek = 0.8 * bow
            }
          } else {
            // Record standing still: stand on it facing the visitor and groove gently.
            out.facing = TT_VISITOR_YAW
            const env = smoothstep(s / 0.35) * smoothstep((pp.duration - s) / 0.35)
            const beat = Math.sin(s * 5.2)
            p.roll = beat * 0.14 * env
            p.bob = -1.4 * Math.abs(beat) * env
            p.arms = beat * 0.48 * env
            p.antenna = beat * 0.25 * env
            p.smile = 0.6 * env
            p.cheek = 0.35 * env
          }
          // Keep max.y below the inclined dust cover whenever sideways or diagonal to the bookcase.
          const backMix = Math.max(Math.abs(Math.cos(heading)), Math.abs(Math.sin(2 * heading)) * 0.85)
          if (backMix > 0.05) {
            p.bob = Math.min(p.bob, -4.5 * backMix)
            p.torsoScaleY = Math.min(p.torsoScaleY, -0.07 * backMix)
            p.antennaPitch = Math.max(p.antennaPitch, 1.15 * backMix)
          }
          if (s >= pp.duration) {
            if (pp.wheed && !pp.dizzied && !reducedMotion) {
              pp.dizzied = true
              emitBuddySound({ kind: 'gesture', gesture: 'dizzy', emotion: soundEmotion() })
            }
            pp.jumpYaw = Math.atan2(stops[pp.stop].at[0] - pos.x, stops[pp.stop].at[2] - pos.z)
            setPhase('tt-down-aim')
          }
          return out
        }
        case 'tt-down-aim': {
          pos.copy(pp.perch)
          out.ground = pp.perch.y
          out.facing = pp.jumpYaw
          const backMix = Math.max(Math.abs(Math.cos(heading)), Math.abs(Math.sin(2 * heading)) * 0.85)
          if (backMix > 0.05) {
            p.bob = -4.5 * backMix
            p.torsoScaleY = -0.07 * backMix
            p.antennaPitch = 1.15 * backMix
          }
          if (Math.abs(shortestAngle(pp.jumpYaw - heading)) < 0.04 || s >= 0.7) {
            setPhase('tt-down-crouch')
          }
          return out
        }
        case 'tt-down-crouch': {
          pos.copy(pp.perch)
          out.ground = pp.perch.y
          out.facing = pp.jumpYaw
          const rem = shortestAngle(pp.jumpYaw - heading)
          heading += Math.max(-14 * dt, Math.min(14 * dt, rem * (1 - Math.exp(-dt * 20))))
          out.lockHeading = true
          const k = s / CROUCH
          out.crouch = crouchEnvelope(k)
          if (k >= 1) {
            heading = pp.jumpYaw
            pp.from.copy(pos)
            pp.jumpTo.set(...stops[pp.stop].at)
            computeJumpArc(pp.from.y, pp.jumpTo.y, 0.14, arcScratch)
            pp.flight = arcScratch.flight
            pp.rise = arcScratch.rise
            pp.pPeak = arcScratch.pPeak
            setPhase('tt-down-leap')
            emitBuddySound({ kind: 'jump', light: false, emotion: soundEmotion() })
          }
          return out
        }
        case 'tt-down-leap': {
          out.facing = pp.jumpYaw
          heading = pp.jumpYaw
          out.lockHeading = true
          const pr = Math.min(1, s / pp.flight)
          pos.x = pp.from.x + (pp.jumpTo.x - pp.from.x) * pr
          pos.z = pp.from.z + (pp.jumpTo.z - pp.from.z) * pr
          pos.y = pp.from.y + (pp.jumpTo.y - pp.from.y) * pr + 4 * pp.rise * pr * (1 - pr)
          out.rise = ((pp.jumpTo.y - pp.from.y) + 4 * pp.rise * (1 - 2 * pr)) / pp.flight / height
          out.air = Math.sin(Math.PI * pr)
          fillJumpAirPose(pr, pp.pPeak, p)
          if (pr >= 1) {
            pos.copy(pp.jumpTo)
            setPhase('tt-down-land')
            emitBuddySound({ kind: 'land', fall: Math.max(0, pp.from.y - pp.jumpTo.y), emotion: soundEmotion() })
          }
          return out
        }
        case 'tt-down-land': {
          out.facing = pp.jumpYaw
          heading = pp.jumpYaw
          out.lockHeading = true
          const k = s / LAND
          out.squash = Math.max(0, 1 - k) * Math.min(1, k * 6)
          if (k >= 1) finishPropPlay(nowSec)
          return out
        }
      }
    }

    // ---- Porsche scene (look up -> back off -> run up -> leap in front -> hang & kick -> 2 heaves -> climb onto bonnet -> drive -> slide -> hang -> drop -> deep squash -> head shake -> return)
    if (pp.kind === 'porsche' && pp.perch) {
      switch (pp.phase) {
        case 'po-look': {
          out.facing = PO_FACE_SHELF
          const env = smoothstep(s / 0.25)
          p.pitch = -0.38 * env
          p.antenna = Math.sin(s * 12) * 0.22 * env
          p.wide = 1 + 0.12 * env
          if (s >= 0.65 && Math.abs(shortestAngle(PO_FACE_SHELF - heading)) < 0.04) {
            at = null
            stranded = [pp.stop, pp.stop]
            pp.from.copy(pos)
            setPhase('po-backoff')
          }
          return out
        }
        case 'po-backoff': {
          // Step backwards while keeping eyes locked up on the upper shelf.
          out.facing = PO_FACE_SHELF
          const k = Math.min(1, s / 0.65)
          const e = smoothstep(k)
          pos.x = pp.from.x + (PO_BACKOFF[0] - pp.from.x) * e
          pos.z = pp.from.z + (PO_BACKOFF[2] - pp.from.z) * e
          pos.y = groundUnder(surfaceBelow, pos.x, pos.z, heading, scale, FLOOR_Y_HINT)
          out.stepping = k < 0.98
          p.pitch = -0.25 * (1 - k * 0.5)
          if (k >= 1) {
            pp.from.copy(pos)
            setPhase('po-runup')
          }
          return out
        }
        case 'po-runup': {
          out.facing = PO_FACE_SHELF
          heading = PO_FACE_SHELF
          out.lockHeading = true
          const k = Math.min(1, s / 0.82)
          const e = k * k * (2 - k) // accelerates into takeoff
          pos.x = pp.from.x + (PO_TAKEOFF[0] - pp.from.x) * e
          pos.z = pp.from.z + (PO_TAKEOFF[2] - pp.from.z) * e
          pos.y = groundUnder(surfaceBelow, pos.x, pos.z, heading, scale, FLOOR_Y_HINT)
          out.stepping = k < 0.98
          p.pitch = 0.14 * Math.sin(Math.PI * k)
          p.antennaPitch = 0.22 * Math.sin(Math.PI * k)
          if (k >= 1) {
            pos.set(...PO_TAKEOFF)
            setPhase('po-crouch')
          }
          return out
        }
        case 'po-crouch': {
          out.facing = PO_FACE_SHELF
          heading = PO_FACE_SHELF
          out.lockHeading = true
          const k = s / CROUCH
          out.crouch = crouchEnvelope(k)
          p.pitch = -0.12 * (1 - smoothstep(k / 0.5))
          if (k >= 1) {
            pp.from.copy(pos)
            pp.jumpTo.set(...PO_HANG)
            computeJumpArc(pp.from.y, pp.jumpTo.y, 0.035, arcScratch)
            pp.flight = arcScratch.flight
            pp.rise = arcScratch.rise
            pp.pPeak = arcScratch.pPeak
            setPhase('po-leap')
            emitBuddySound({ kind: 'jump', light: false, emotion: soundEmotion() })
          }
          return out
        }
        case 'po-leap': {
          out.facing = PO_FACE_SHELF
          heading = PO_FACE_SHELF
          out.lockHeading = true
          const pr = Math.min(1, s / pp.flight)
          pos.x = pp.from.x + (pp.jumpTo.x - pp.from.x) * pr
          pos.z = pp.from.z + (pp.jumpTo.z - pp.from.z) * pr
          pos.y = pp.from.y + (pp.jumpTo.y - pp.from.y) * pr + 4 * pp.rise * pr * (1 - pr)
          out.rise = ((pp.jumpTo.y - pp.from.y) + 4 * pp.rise * (1 - 2 * pr)) / pp.flight / height
          const grabK = smoothstep((pr - 0.68) / 0.32)
          out.air = Math.sin(Math.PI * pr) * (1 - grabK)
          fillJumpAirPose(pr, pp.pPeak, p)
          // Blend into overhead edge-catch grip as hands reach upper board y 1.168 at x -3.301.
          p.armLX = p.armLX * (1 - grabK) - 2.45 * grabK
          p.armRX = p.armRX * (1 - grabK) - 2.45 * grabK
          p.armOffZ = 14 * grabK
          p.armOffY = 6 * grabK
          if (pr >= 1) {
            pos.copy(pp.jumpTo)
            setPhase(pp.abort ? 'po-dismount-hang' : 'po-hang')
            emitBuddySound({ kind: 'gesture', gesture: 'grab', emotion: soundEmotion() })
          }
          return out
        }
        case 'po-hang': {
          out.facing = PO_FACE_SHELF
          heading = PO_FACE_SHELF
          out.lockHeading = true
          const catchSag = Math.sin(Math.PI * Math.min(1, s / 0.2)) * 0.008
          pos.set(PO_HANG[0], PO_HANG[1] - catchSag, PO_HANG[2])
          p.armLX = -2.45
          p.armRX = -2.45
          p.armOffZ = 14
          p.armOffY = 6
          // Kicking feet cleanly in front of the shelf boards.
          const kick = Math.sin(s * 17)
          p.footLPitch = 0.42 * kick
          p.footRPitch = -0.42 * kick
          p.footLZ = -4.2 * kick
          p.footRZ = 4.2 * kick
          p.footLY = 2.4 + 2.4 * Math.max(0, kick)
          p.footRY = 2.4 + 2.4 * Math.max(0, -kick)
          p.roll = Math.sin(s * 8.5) * 0.06
          p.wide = 1.15
          if (s >= 0.7) {
            setPhase('po-heave1')
            emitBuddySound({ kind: 'gesture', gesture: 'heave', emotion: soundEmotion() })
          }
          return out
        }
        case 'po-heave1': {
          out.facing = PO_FACE_SHELF
          heading = PO_FACE_SHELF
          out.lockHeading = true
          const u = Math.min(1, s / 0.5)
          const pull = smoothstep(u / 0.78) - 0.1 * smoothstep((u - 0.78) / 0.22)
          pos.set(PO_HANG[0], PO_HANG[1] + (PO_HEAVE1_Y - PO_HANG[1]) * pull, PO_HANG[2])
          p.armLX = -2.45 + 0.9 * pull
          p.armRX = -2.45 + 0.9 * pull
          // Pull arm offset back as the arm swings horizontal so hands stay right on the front lip of the board.
          p.armOffZ = 14 - 7 * pull
          p.armOffY = 6 - 7 * pull
          p.eyes = 0.65
          p.roll = Math.sin(s * 14) * 0.07
          const kick = Math.sin(s * 14) * (1 - 0.4 * u)
          p.footLPitch = 0.3 * kick
          p.footRPitch = -0.3 * kick
          p.footLY = 2 + 2 * Math.max(0, kick)
          p.footRY = 2 + 2 * Math.max(0, -kick)
          if (u >= 1) {
            setPhase('po-heave2')
            emitBuddySound({ kind: 'gesture', gesture: 'heave', emotion: soundEmotion() })
          }
          return out
        }
        case 'po-heave2': {
          out.facing = PO_FACE_SHELF
          heading = PO_FACE_SHELF
          out.lockHeading = true
          const u = Math.min(1, s / 0.55)
          const k = smoothstep(u)
          const startY = PO_HANG[1] + (PO_HEAVE1_Y - PO_HANG[1]) * 0.9
          pos.set(PO_HANG[0], startY + (PO_TOP_Y - startY) * k, PO_HANG[2])
          p.armLX = -1.55 + 1.15 * k
          p.armRX = -1.55 + 1.15 * k
          p.armOffZ = 7.7 + 1.3 * k
          p.armOffY = -0.3 - 7.7 * k
          p.pitch = 0.08 * Math.sin(Math.PI * k)
          p.eyes = 0.7 + 0.3 * k
          if (u >= 1) {
            pp.from.copy(pos)
            pp.fromYaw = heading
            setPhase('po-climb')
          }
          return out
        }
        case 'po-climb': {
          const u = Math.min(1, s / 0.75)
          const k = smoothstep(u)
          pos.x = pp.from.x + (pp.perch.x - pp.from.x) * k
          pos.y = pp.from.y + (pp.perch.y - pp.from.y) * k
          pos.z = pp.from.z + (pp.perch.z - pp.from.z) * k
          // Counterclockwise turn from -pi/2 to +1.18 so PIP always faces outward into the room.
          const deltaYaw = PO_SIT_YAW - pp.fromYaw
          heading = pp.fromYaw + deltaYaw * k
          out.facing = heading
          out.lockHeading = true
          out.ground = pp.perch.y
          p.allowLowTorso = true
          // Lower body and bend antenna early before crossing x -3.301 so the ceiling (y 1.448) stays clear.
          const sitK = smoothstep(u / 0.6)
          p.bob = -5.0 * sitK
          p.torsoScaleY = -0.05 * sitK
          p.antennaPitch = 0.72 * smoothstep(u / 0.45)
          p.footLY = -2.6 * k
          p.footRY = -2.6 * k
          p.footLZ = 11 * k
          p.footRZ = 11 * k
          p.footLPitch = -0.52 * k
          p.footRPitch = -0.52 * k
          p.armLX = -0.4 - 0.95 * k
          p.armRX = -0.4 - 0.95 * k
          p.armLZ = 0.18 * k
          p.armRZ = -0.18 * k
          p.armOffZ = 7.8 * (1 - k)
          p.armOffY = -8 * (1 - k)
          if (u >= 1) {
            pos.copy(pp.perch)
            heading = PO_SIT_YAW
            if (!pp.started) {
              pp.started = true
              pp.onStart?.('porsche', nowSec)
            }
            setPhase('po-drive')
            emitBuddySound({ kind: 'gesture', gesture: 'vroom', emotion: soundEmotion() })
          }
          return out
        }
        case 'po-drive': {
          pos.copy(pp.perch)
          heading = PO_SIT_YAW
          out.facing = PO_SIT_YAW
          out.lockHeading = true
          out.ground = pp.perch.y
          p.allowLowTorso = true
          // Seated base: body lowered onto bonnet, legs dangling over the +x side, hands on invisible wheel.
          p.bob = -5.0 + Math.sin(s * 34) * 0.24
          p.torsoScaleY = -0.05
          p.footLY = -2.6
          p.footRY = -2.6
          p.footLZ = 11
          p.footRZ = 11
          p.footLPitch = -0.52
          p.footRPitch = -0.52
          p.armLX = -1.35
          p.armRX = -1.35
          p.armLZ = 0.18
          p.armRZ = -0.18
          p.antennaPitch = 0.78

          // 1. Pulls away: head thrown back.
          if (s < 1.0) {
            const p1 = smoothstep(s / 0.22) * (1 - smoothstep((s - 0.65) / 0.35))
            p.pitch = -0.14 * p1
            p.antennaPitch = 0.78 * (1 - p1) - 0.92 * p1
            p.wide = 1 + 0.2 * p1
            p.smile = 0.7 * p1
          } else if (s < 2.2) {
            // 2. Left bend.
            const p2 = smoothstep((s - 1.0) / 0.26) * (1 - smoothstep((s - 1.85) / 0.35))
            p.roll = -0.22 * p2
            p.bob += 2.2 * p2
            p.headYaw = 0.18 * p2
            p.armLX -= 0.3 * p2
            p.armRX += 0.3 * p2
            p.footLPitch -= 0.1 * p2
            p.footRPitch += 0.1 * p2
            p.antenna = -0.25 * p2
          } else if (s >= 2.2 && s < 3.3) {
            // 3. Right bend + duck low (pivot up slightly as torso tilts so the seat stays on the bonnet).
            if (!pp.hummed && s >= 2.5) {
              pp.hummed = true
              if (!reducedMotion) emitBuddySound({ kind: 'gesture', gesture: 'engine_hum', emotion: soundEmotion() })
            }
            const p3 = smoothstep((s - 2.2) / 0.24) * (1 - smoothstep((s - 2.95) / 0.35))
            p.roll = 0.22 * p3
            p.pitch = 0.3 * p3
            p.bob += 3.6 * p3
            p.torsoScaleY -= 0.06 * p3
            p.armLX += 0.3 * p3
            p.armRX -= 0.3 * p3
            p.antennaPitch = 0.78 + 0.42 * p3
            p.eyes = 1 - 0.32 * p3
          } else if (s >= 3.3 && s < 4.4) {
            // 4. Bounce on a bump (antenna bends further so top stays well under ceiling 1.448).
            const up = smoothstep((s - 3.3) / 0.18) * (1 - smoothstep((s - 3.62) / 0.24))
            const down = smoothstep((s - 3.74) / 0.12) * (1 - smoothstep((s - 3.96) / 0.38))
            p.lift = 0.011 * up
            p.bob -= 0.8 * down
            p.torsoScaleY -= 0.07 * down
            p.pitch = -0.05 * up + 0.1 * down
            p.antennaPitch = 0.78 + 0.42 * up
            p.wide = 1 + 0.25 * up
            p.armLX -= 0.16 * up
            p.armRX -= 0.16 * up
          } else if (s >= 4.4 && s < 5.1) {
            // 5. Quick chicane & brake.
            const u5 = (s - 4.4) / 0.7
            const env5 = Math.sin(Math.PI * u5)
            const sway = Math.sin(u5 * Math.PI * 2) * 0.22 * env5
            p.roll = sway
            p.bob += 2.6 * env5
            p.armLX -= sway * 1.1
            p.armRX += sway * 1.1
            p.pitch = 0.14 * env5
          } else if (s >= 5.1) {
            // 6. One hand up in triumph!
            if (!pp.tooted) {
              pp.tooted = true
              emitBuddySound({ kind: 'gesture', gesture: 'toot', emotion: soundEmotion() })
            }
            const p6 = smoothstep((s - 5.1) / 0.24) * (1 - smoothstep((s - Math.max(5.5, pp.duration - 0.25)) / 0.25))
            p.armRX = -1.35 - 0.85 * p6
            p.armRZ = -0.18 + 1.32 * p6
            p.roll = -0.08 * p6
            p.pitch = -0.05 * p6
            p.antenna = Math.sin(s * 16) * 0.22 * p6
            p.smile = 0.9 * p6
            p.cheek = 0.8 * p6
          }

          if (s >= pp.duration) {
            pp.from.copy(pos)
            pp.fromYaw = heading
            pp.phaseDur = 0.65
            setPhase('po-slide')
          }
          return out
        }
        case 'po-slide': {
          const u = Math.min(1, s / Math.max(0.15, pp.phaseDur))
          const k = smoothstep(u)
          pos.x = pp.from.x + (PO_HANG[0] - pp.from.x) * k
          pos.y = pp.from.y + (PO_TOP_Y - pp.from.y) * k
          pos.z = pp.from.z + (PO_HANG[2] - pp.from.z) * k
          const deltaYaw = shortestAngle(PO_FACE_SHELF - pp.fromYaw)
          heading = pp.fromYaw + deltaYaw * k
          out.facing = heading
          out.lockHeading = true
          // Keep crouched & antenna bent until body has cleared x -3.301 so ceiling 1.448 stays clear.
          const riseOut = smoothstep((u - 0.5) / 0.5)
          p.allowLowTorso = riseOut < 0.95
          p.bob = -5.0 * (1 - riseOut)
          p.torsoScaleY = -0.05 * (1 - riseOut)
          p.antennaPitch = 0.78 * (1 - riseOut)
          p.footLY = -2.6 * (1 - k)
          p.footRY = -2.6 * (1 - k)
          p.footLZ = 11 * (1 - k)
          p.footRZ = 11 * (1 - k)
          p.footLPitch = -0.52 * (1 - k)
          p.footRPitch = -0.52 * (1 - k)
          const edgeK = smoothstep((u - 0.45) / 0.55)
          p.armLX = -1.35 + 0.95 * k
          p.armRX = -1.35 + 0.95 * k
          p.armOffZ = 9 * edgeK
          p.armOffY = -8 * edgeK
          if (u >= 1) {
            pp.from.copy(pos)
            pp.phaseDur = 0.45
            setPhase('po-lower')
          }
          return out
        }
        case 'po-lower': {
          out.facing = PO_FACE_SHELF
          heading = PO_FACE_SHELF
          out.lockHeading = true
          const u = Math.min(1, s / Math.max(0.12, pp.phaseDur))
          const k = smoothstep(u)
          pos.set(PO_HANG[0], pp.from.y + (PO_HANG[1] - pp.from.y) * k, PO_HANG[2])
          p.armLX = -0.4 - 2.05 * k
          p.armRX = -0.4 - 2.05 * k
          // Tuck armOffZ briefly as arm passes horizontal (-1.55) so hands stay on the board's front lip.
          p.armOffZ = 9 + 5 * k - 4.2 * Math.sin(Math.PI * k)
          p.armOffY = -8 + 14 * k
          if (u >= 1) {
            pos.set(...PO_HANG)
            setPhase('po-dismount-hang')
          }
          return out
        }
        case 'po-dismount-hang': {
          out.facing = PO_FACE_SHELF
          heading = PO_FACE_SHELF
          out.lockHeading = true
          const dur = pp.abort ? 0.14 : 0.45
          pos.set(PO_HANG[0], PO_HANG[1] - 0.005 * Math.sin(s * 10), PO_HANG[2])
          p.armLX = -2.45
          p.armRX = -2.45
          p.armOffZ = 14
          p.armOffY = 6
          p.pitch = 0.04 * smoothstep(s / 0.18)
          p.roll = Math.sin(s * 8) * 0.05
          if (s >= dur) {
            pp.from.copy(pos)
            pp.jumpTo.set(...PO_LAND)
            computeJumpArc(pp.from.y, pp.jumpTo.y, 0.01, arcScratch)
            pp.flight = arcScratch.flight
            pp.rise = arcScratch.rise
            pp.pPeak = arcScratch.pPeak
            setPhase('po-drop')
            emitBuddySound({ kind: 'fall', emotion: soundEmotion() })
          }
          return out
        }
        case 'po-drop': {
          out.facing = PO_FACE_SHELF
          heading = PO_FACE_SHELF
          out.lockHeading = true
          const pr = Math.min(1, s / pp.flight)
          pos.x = pp.from.x + (pp.jumpTo.x - pp.from.x) * pr
          pos.z = pp.from.z + (pp.jumpTo.z - pp.from.z) * pr
          pos.y = pp.from.y + (pp.jumpTo.y - pp.from.y) * pr + 4 * pp.rise * pr * (1 - pr)
          out.rise = ((pp.jumpTo.y - pp.from.y) + 4 * pp.rise * (1 - 2 * pr)) / pp.flight / height
          const rel = 1 - smoothstep(pr / 0.16)
          out.air = Math.sin(Math.PI * pr) * (1 - rel)
          p.armLX = -2.45 * rel - 0.45 * (1 - rel)
          p.armRX = -2.45 * rel - 0.45 * (1 - rel)
          p.armOffZ = 14 * rel
          p.armOffY = 6 * rel
          p.footLPitch = -0.26 * Math.sin(Math.PI * pr)
          p.footRPitch = -0.26 * Math.sin(Math.PI * pr)
          p.footLZ = 2.8 * Math.sin(Math.PI * pr)
          p.footRZ = 2.8 * Math.sin(Math.PI * pr)
          if (pr >= 1) {
            pos.copy(pp.jumpTo)
            setPhase('po-land')
            emitBuddySound({ kind: 'land', fall: Math.max(0, pp.from.y - pp.jumpTo.y), emotion: soundEmotion() })
          }
          return out
        }
        case 'po-land': {
          out.facing = PO_FACE_SHELF
          heading = PO_FACE_SHELF
          out.lockHeading = true
          const k = s / 0.38
          // Deep landing squash from the upper shelf drop; shellFloorY keeps torso above the floor.
          out.squash = 1.35 * Math.max(0, 1 - k) * Math.min(1, k * 5.5)
          p.pitch = 0.14 * Math.max(0, 1 - k)
          if (k >= 1) {
            setPhase(pp.abort ? 'po-return' : 'po-shake')
            if (!pp.abort) emitBuddySound({ kind: 'gesture', gesture: 'shake', emotion: soundEmotion() })
          }
          return out
        }
        case 'po-shake': {
          out.facing = PO_FACE_SHELF
          const k = Math.min(1, s / 0.55)
          const env = 1 - smoothstep((k - 0.45) / 0.55)
          p.headYaw = Math.sin(s * 26) * 0.42 * env
          p.roll = Math.sin(s * 26) * 0.08 * env
          p.antenna = Math.sin(s * 30) * 0.36 * env
          p.eyes = 0.55 + 0.45 * k
          if (k >= 1) setPhase('po-return')
          return out
        }
        case 'po-return': {
          propGoalVec.set(...stops[pp.stop].at)
          const w = walkToward(propGoalVec, dt)
          out.facing = w.facing
          out.stepping = w.stepping
          if (w.there) finishPropPlay(nowSec)
          return out
        }
      }
    }

    return out
  }

  const FLOOR_Y_HINT = 0.05

  function interactProp(kind: BuddyPropKind, nowSec: number, opts?: { onStart?: (kind: BuddyPropKind, nowSec: number) => void }) {
    if (routine === 'sleep' || routine === 'away' || roomAsleep || roomSleepPhase !== null) return false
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
    if (abortPropPlay(nowSec, { prop: { kind, opts } })) return true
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
      phaseDur: 0.5,
      from: pos.clone(),
      jumpTo: new T.Vector3(),
      perch: spec.perch ? new T.Vector3(...spec.perch) : null,
      lookAt: spec.lookAt,
      fromYaw: heading,
      jumpYaw: heading,
      flight: 0.6,
      rise: 0.2,
      pPeak: 0.5,
      started: false,
      abort: false,
      queuedStop: null,
      queuedHide: null,
      queuedProp: null,
      queuedReact: null,
      spinMix: musicPlaying ? 1 : 0,
      treadmillPhase: 0,
      tooted: false,
      wheed: false,
      dizzied: false,
      hummed: false,
      prevBeat: Math.floor(groove),
      lastBeat: Math.floor(groove),
      lastSoundAt: -Infinity,
      lastNod: -1,
      onStart: opts?.onStart,
    }
    if (at === spec.stop) {
      beginPropAtStop(propPlay, nowSec)
    } else {
      if (at === 0) hopStart = nowSec
      planTrip(spec.stop)
      if (!trip.length) beginPropAtStop(propPlay, nowSec)
    }
    return true
  }

  /** Whatever the user, the dock or a visit asks of PIP, mischief stops for it (elevated shelf props never teleport). */
  function dropMischief(forceReset = false) {
    if (oops || hiding || propPlay) nextAction = 0
    if (hiding?.spot && (hiding.tuckPhase === 'in' || hiding.tuckPhase === 'peek' || hiding.tuckPhase === 'out')) {
      // Return cleanly to the nearest stop so PIP never strands behind an obstacle.
      pos.set(...stops[hiding.stop].at)
      at = hiding.stop
      stranded = null
    }
    if (propPlay) {
      if (forceReset || !isElevatedProp()) {
        if (!forceReset && propPlay.phase !== 'travel') {
          at = propPlay.stop
          stranded = null
        }
        propPlay = null
      }
    }
    oops = null
    hiding = null
    hurry = false
  }

  // ------------------------------------------------------------------ antics: a nap, a shock

  /** Off its stop on an antic, from where it stands: false if it is busy or between stops. */
  function startAntic(nowSec: number, plan: { nap?: BuddyNap; zap?: BuddyZap }): Antic | null {
    if (roomAsleep || roomSleepPhase !== null || leg || antic || oops || hiding || at === null || at === 0 || trip.length) return null
    if (breakMove(nowSec)) return null
    play = null
    attentionUntil = 0
    attentionYaw = null
    headTarget = 0
    lookUntil = 0
    nextAction = Infinity
    return {
      nap: plan.nap ?? null, zap: plan.zap ?? null, phase: 'out', t0: nowSec, stop: at, spot: pos.clone(),
      jumpFrom: new T.Vector3(), jumpTo: new T.Vector3(), flight: 1, rise: 0, pPeak: 0.5,
      seat: null, seatYaw: 0, seatMoved: -Infinity, face: heading, side: 0, startled: false, sleepUntil: Infinity, slept: false, woken: false, yawned: false, hopped: false, dazedSounded: false,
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
    emitBuddySound({ kind: 'wake', startled, emotion: soundEmotion() })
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

  function jump(a: Antic, to: T.Vector3, apexClearance: number, phase: AnticPhase, nowSec: number) {
    a.jumpFrom.copy(pos)
    a.jumpTo.copy(to)
    computeJumpArc(pos.y, to.y, apexClearance, arcScratch)
    a.flight = arcScratch.flight
    a.rise = arcScratch.rise
    a.pPeak = arcScratch.pPeak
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
    if (roomAsleep) {
      beginRoomYawn(nowSec)
      return
    }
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
    lockHeading?: boolean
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
        if (a.zap) {
          p.pitch = -0.2
          const targetFacing = wallward(a.zap)
          const rem = shortestAngle(targetFacing - heading)
          heading += Math.max(-14 * dt, Math.min(14 * dt, rem * (1 - Math.exp(-dt * 20))))
        }
        if (k >= 1) {
          if (a.nap) {
            const seat = a.nap.seat()
            if (!seat) {
              next('back')
              return { facing: heading, stepping: false, pose: p }
            }
            jump(a, seatNow.set(...seat.at), 0.24, 'leap', nowSec)
            emitBuddySound({ kind: 'jump', light: false, emotion: soundEmotion() })
          } else {
            heading = wallward(a.zap!)
            jump(a, seatNow.set(...a.zap!.grab), 0.08, 'leap', nowSec)
            emitBuddySound({ kind: 'jump', light: false, emotion: soundEmotion() })
          }
        }
        return { facing: heading, stepping: false, pose: p, crouch: crouchEnvelope(k), lockHeading: Boolean(a.zap) }
      }
      case 'leap': {
        // Onto the seat (it may be on the move), or up at the shelf, arms reaching for its edge.
        const seat = a.nap?.seat()
        if (seat) a.jumpTo.set(...seat.at)
        const k = Math.min(1, s / a.flight)
        const rise = arcAt(a, k)
        fillJumpAirPose(k, a.pPeak, p)
        if (a.zap) {
          p.armLX = 0
          p.armRX = 0
          p.reach = HANG_REACH * Math.min(1, k * 1.6)
        }
        if (k >= 1) {
          if (a.nap) {
            a.seat = null
            next('land')
            emitBuddySound({ kind: 'land', fall: Math.max(0, a.jumpFrom.y - a.jumpTo.y), emotion: soundEmotion() })
          } else {
            next('hang')
            emitBuddySound({ kind: 'gesture', gesture: 'grab', emotion: soundEmotion() })
          }
        }
        return { facing: heading, stepping: false, pose: p, air: a.zap ? 0 : Math.sin(Math.PI * Math.min(1, k * 1.4)), rise, lockHeading: true }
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
        if (!a.yawned && s > 0.45) {
          a.yawned = true
          emitBuddySound({ kind: 'yawn', emotion: soundEmotion() })
        }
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
          jump(a, a.spot, 0.14, 'off-leap', nowSec)
          emitBuddySound({ kind: 'jump', light: false, emotion: soundEmotion() })
        }
        return { facing: heading, stepping: false, pose: p, crouch: crouchEnvelope(k), ground: pos.y }
      }
      case 'off-leap': {
        const k = Math.min(1, s / a.flight)
        const rise = arcAt(a, k)
        fillJumpAirPose(k, a.pPeak, p)
        if (k >= 1) {
          next('off-land')
          emitBuddySound({ kind: 'land', fall: Math.max(0, a.jumpFrom.y - a.jumpTo.y), emotion: soundEmotion() })
        }
        return { facing: heading, stepping: false, pose: p, air: Math.sin(Math.PI * Math.min(1, k * 1.4)), rise, lockHeading: true }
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
          emitBuddySound({ kind: 'gesture', gesture: 'zap', emotion: soundEmotion() })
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
          jump(a, land, 0.05, 'fall', nowSec)
          emitBuddySound({ kind: 'fall', emotion: soundEmotion() })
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
          emitBuddySound({ kind: 'land', fall: Math.max(0, a.jumpFrom.y - a.jumpTo.y), emotion: soundEmotion() })
        }
        return { facing: heading, stepping: false, pose: p, air: 0.8, rise }
      }
      case 'dazed': {
        // Flat on its back, seeing stars: eyes rolling, antenna drooping and smoking.
        if (!a.dazedSounded && s >= 0.7) {
          a.dazedSounded = true
          if (!reducedMotion) emitBuddySound({ kind: 'gesture', gesture: 'dazed', emotion: soundEmotion() })
        }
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
        if (s >= ZAP_UP) {
          next('shake')
          emitBuddySound({ kind: 'gesture', gesture: 'shake', emotion: soundEmotion() })
        }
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
    if (roomAsleep || !Number.isInteger(goal) || goal < 0 || goal >= stops.length) return false
    // Asked out while it is to stay in: home again afterwards.
    if (routine === 'stay') homeward = goal !== 0
    if (antic) {
      // Back on its stop first (woken, if asleep), then off.
      antic.queued = goal
      if (antic.nap) wake(nowSec)
      return true
    }
    if (abortPropPlay(nowSec, { stop: goal })) return true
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

  function beginRoomYawn(nowSec: number) {
    clearGesture()
    play = null
    trip = []
    attentionUntil = 0
    attentionYaw = null
    headTarget = 0
    lookUntil = 0
    homeAfterLanding = false
    roomSleepPhase = 'yawn'
    roomSleepT0 = nowSec
    nextAction = Infinity
    emitBuddySound({ kind: 'yawn', emotion: soundEmotion() })
  }

  function setRoomAsleep(asleep: boolean, nowSec: number) {
    if (asleep === roomAsleep) return
    roomAsleep = asleep
    if (asleep) {
      if (routine === 'away') {
        roomSleepPhase = 'sleeping'
        return
      }
      if (reducedMotion) {
        roomSleepPhase = 'sleeping'
        rest()
        return
      }
      if (routine === 'sleep' && at === 0 && !leg && !antic && !propPlay) {
        roomSleepPhase = 'sleeping'
        dozing ??= nowSec
        return
      }
      clearGesture()
      tickleUntil = annoyedUntil = poutUntil = grumbleUntil = startleUntil = -Infinity
      startleYaw = null
      attentionUntil = 0
      attentionYaw = null
      headTarget = 0
      lookUntil = 0
      play = null
      nextAction = Infinity
      if (antic) {
        antic.queued = null
        if (antic.nap) wake(nowSec)
        roomSleepPhase = 'pending'
        return
      }
      if (propPlay && abortPropPlay(nowSec)) {
        roomSleepPhase = 'pending'
        return
      }
      if (hiding) {
        if (hiding.spot && (hiding.tuckPhase === 'in' || hiding.tuckPhase === 'peek' || hiding.tuckPhase === 'out')) {
          hiding.tuckPhase = 'out'
          hiding.arrived = null
          hurry = false
          headTarget = 0
          roomSleepPhase = 'pending'
          return
        }
        hiding = null
        hurry = false
      }
      oops = null
      if (breakMove(nowSec)) {
        roomSleepPhase = 'pending'
        return
      }
      if (leg) {
        if (leg.phase === 'air' || leg.phase === 'land') {
          trip = [leg.to]
          homeAfterLanding = false
          roomSleepPhase = 'pending'
          return
        }
        stranded = leg.path
        leg = null
        at = null
      }
      beginRoomYawn(nowSec)
      return
    }

    // Room wakes up: respect the visitor's own routine without touching saved presence.
    if (routine === 'away') {
      roomSleepPhase = null
      return
    }
    if (routine === 'sleep') {
      roomSleepPhase = null
      return
    }
    if (reducedMotion) {
      roomSleepPhase = null
      dozing = null
      applyStillPose()
      return
    }
    const wasAsleepInDock = roomSleepPhase === 'sleeping' || (dozing !== null && at === 0)
    const prevPhase = roomSleepPhase
    dozing = null
    if (wasAsleepInDock) {
      roomSleepPhase = 'stretch'
      roomSleepT0 = nowSec
      play = null
      nextAction = Infinity
      emitBuddySound({ kind: 'wake', startled: false, emotion: soundEmotion() })
      return
    }
    roomSleepPhase = null
    if (routine === 'stay') {
      homeward = at !== 0
      if (prevPhase === 'yawn' || prevPhase === 'pending') nextAction = nowSec + 0.4
      return
    }
    homeward = false
    homeAfterLanding = false
    if (prevPhase === 'returning' && leg) {
      // Finish the current leg cleanly rather than snapping mid-step or mid-jump.
      trip = [leg.to]
    } else {
      trip = []
    }
    nextAction = nowSec + 0.6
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
    if (roomAsleep) {
      if (was === 'away') {
        roomSleepPhase = 'sleeping'
        dozing = reducedMotion ? null : last
        if (reducedMotion) applyStillPose()
      }
      return
    }
    homeward = next !== 'free'
    if (next === 'sleep') breakMove(last)
    if (was === 'sleep' && (next === 'free' || next === 'stay') && !reducedMotion && dozing !== null) {
      emitBuddySound({ kind: 'wake', startled: false, emotion: soundEmotion() })
    }
    if (homeward && propPlay) abortPropPlay(last, { stop: 0 })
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
      if (at === 0 && !leg && !antic && routine === 'free' && !roomAsleep && roomSleepPhase === null) {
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
      // If PIP is up on a shelf prop when reduced motion flips on mid-run, bring it down safely instead of freezing it perched.
      if (propPlay && abortPropPlay(last >= 0 ? last : 0)) {
        // Safe dismount runs to completion.
      } else if (roomAsleep) {
        roomSleepPhase = 'sleeping'
        rest()
      } else {
        applyStillPose()
      }
    }
  }

  function setMusicPlaying(playing: boolean) {
    musicPlaying = playing
    if (!playing) heardBeat = null
  }

  function setBeat(beat: Beat | null) {
    heardBeat = beat
  }

  function setBondStage(stage: BondStageIndex) {
    bondStage = stage
  }

  function greetReturn(stance: BondReturnStance, nowSec: number) {
    if (reducedMotion || routine === 'sleep' || routine === 'away' || roomAsleep || roomSleepPhase !== null || antic || propPlay) return
    if (stance === 'cool') {
      // Left sulking: stay briefly cool and glance aside, then naturally relent.
      poutUntil = nowSec + 3.2
      attentionUntil = Math.max(attentionUntil, nowSec + 3.2)
      nextAction = Math.max(nextAction, attentionUntil)
      if (at !== 0) attentionYaw = viewYaw + 0.9
      emitBuddySound({ kind: 'gesture', gesture: 'pout', emotion: soundEmotion() })
      return
    }
    if (stance === 'eager') {
      // Left happy: hop warmly and run up toward a near-visitor stop when free to stroll.
      if (!isChargingDocked() && leg?.phase !== 'air' && leg?.phase !== 'land') {
        hopScale = 1.15
        hopStart = nowSec
      }
      if (routine === 'free' && !mustChargeFull && !leg && !oops && !hiding && at !== frontGreetingStop) {
        play = null
        planTrip(frontGreetingStop)
      }
      return
    }
    // Warm return: gentle wave.
    if (nowSec - waveStart > WAVE + 1) {
      waveStart = nowSec
      emitBuddySound({ kind: 'gesture', gesture: 'wave', emotion: soundEmotion() })
    }
  }

  const nowSecStartled = () => last >= 0 && last < startleUntil

  rest()
  return {
    object: root, fx: fx.object, update, react, attend, toggleDock, status, rest, visit, mischief, hideBehind, interactProp, unhide, setSeekHidden, peekOut, isSeekHidden: () => seekHidden, popOutAt, nap, zap, wake,
    mood: () => (antic ? (antic.nap ? 'napping' : 'zapped') : oops ? 'oops' : hiding ? (hiding.arrived === null ? 'fleeing' : 'hiding') : null),
    hidingSpot: () => hiding?.spot?.kind ?? null,
    propActivity: () => (propPlay ? propPlay.kind : nowSecStartled() ? 'guitar' : hiding?.spot?.kind === 'plant' ? 'plant' : null),
    asleep: () => antic?.phase === 'sleep' || ((routine === 'sleep' || (roomAsleep && roomSleepPhase === 'sleeping')) && at === 0 && !leg && !antic && !propPlay),
    setRoutine,
    routine: () => routine,
    setRoomAsleep,
    setFeelings,
    setEmotion,
    setWanderMood,
    setSpeaking,
    setReducedMotion,
    setMusicPlaying,
    setBeat,
    setBondStage,
    greetReturn,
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
    docked: () => at === 0 && !leg && !antic && !propPlay,
    activity: () => (play && play.t0 !== null ? play.kind : null),
    standingAt: () => (leg || antic || isElevatedProp() ? null : at),
  }
}
