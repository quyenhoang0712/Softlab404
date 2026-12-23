import * as T from 'three'
import { Model, type V3 } from './geometry'
import { PIP_COLORS } from '../pip/palette'
import type { BuddyActivity, BuddyPath, BuddyPathKind, BuddyStop } from './buddyMap'
import { addHitbox } from './hitbox'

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

export type DeskBuddyReaction = 'hover' | 'click'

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
}

export interface DeskBuddyOptions {
  /** Where PIP can stop, in its parent's frame; the first is home. */
  stops: readonly BuddyStop[]
  /** Which stops join, walked on one surface or jumped between two. */
  paths: readonly BuddyPath[]
  /** The height of the highest surface under (x, z) no higher than `below`. */
  surfaceBelow: (x: number, z: number, below?: number) => number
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
}
const STILL: PlayPose = { pitch: 0, roll: 0, bob: 0, lift: 0, antenna: 0, arms: 0, eyes: 1, calm: 0 }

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
}

export function createDeskBuddy({ stops, paths, surfaceBelow, viewYaw, height, dock, seed = 1207 }: DeskBuddyOptions): DeskBuddy {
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
    m.box([0, 17.5, 22.6], [8, 3, 0.8], body, 0, [0, 0, 0], 'light')
  }, [0, 8, 0])
  const eye = (x: number) => piece(m => m.box([0, 0, 0], [8, 14, 0.8], body, 0, [0, 0, 0], 'light'), [x, 27, 22.6])
  const eyeL = eye(-11)
  const eyeR = eye(11)
  const antenna = piece(m => {
    m.box([0, 5, 0], [4, 10, 4], trim, 0.5)
    m.box([0, 11, 0], [10, 8, 8], body, 1.5)
  }, [2, 51, 0])
  // Arms hang from the shoulder: a positive z turn swings the right arm out and up.
  const arm = (x: number) => piece(m => m.box([0, -7.5, 0], [13, 17, 16], trim, 3), [x, 32, 0])
  const armL = arm(-34.5)
  const armR = arm(34.5)
  torso.add(eyeL, eyeR, antenna, armL, armR)
  root.add(footL, footR, torso)
  const named: [T.Object3D, string][] = [
    [footL, 'foot-l'], [footR, 'foot-r'], [torso, 'torso'], [eyeL, 'eye-l'], [eyeR, 'eye-r'],
    [antenna, 'antenna'], [armL, 'arm-l'], [armR, 'arm-r'], [shadow, 'shadow'],
  ]
  for (const [part, name] of named) part.name = `pip-${name}`

  root.traverse(obj => {
    if ((obj as T.Mesh).isMesh && obj !== shadow) obj.castShadow = false
  })
  // An invisible box round the whole of PIP takes the pointer (drawn units: arms, feet, antenna),
  // so the little robot is as easy to hover and click walking or jumping as standing still. In the
  // dock it is PIP's own size, leaving the dock round it to the dock.
  const hitbox = addHitbox(root, new T.Box3(new T.Vector3(-43, 0, -25), new T.Vector3(43, 78, 25)), { pad: 4, name: 'pip-hitbox' })

  const rand = seeded(seed)
  // The graph: neighbours with the cost of getting there (a jump costs a little extra).
  const links = stops.map(() => [] as { to: number; kind: BuddyPathKind; cost: number }[])
  for (const { a, b, kind } of paths) {
    const [pa, pb] = [stops[a].at, stops[b].at]
    const cost = Math.hypot(pb[0] - pa[0], pb[2] - pa[2]) + (kind === 'jump' ? 0.6 : 0)
    links[a].push({ to: b, kind, cost })
    links[b].push({ to: a, kind, cost })
  }
  /** The shortest way, each link's cost stretched by up to `jitter` at random so routes vary. */
  function route(from: number, to: number, jitter = 0): number[] {
    const dist = stops.map(() => Infinity), prev = stops.map(() => -1), done = stops.map(() => false)
    dist[from] = 0
    for (;;) {
      let u = -1
      for (let i = 0; i < stops.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i
      if (u < 0 || u === to) break
      done[u] = true
      for (const { to: v, cost } of links[u]) {
        const c = cost * (1 + jitter * rand())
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
  let attentionUntil = 0
  /** The heading to the camera while the user's attention lasts, or null. */
  let attentionYaw: number | null = null
  /** Called home during a jump: once it lands, PIP heads for the dock. */
  let homeAfterLanding = false
  let play: Play | null = null
  /** The last few points of interest visited, latest last. */
  let recent: number[] = []
  let strolls = 0
  let strollsBeforeHome = 4 + Math.floor(rand() * 3)
  const pois = stops.map((s, i) => (s.poi && i !== 0 ? i : -1)).filter(i => i >= 0)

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
      strolls++
    }
    trip = [...lead, ...route(from, dest, 0.5)]
  }

  /** A point of interest to head for from \`from\`: not one of the last few, likelier on another level. */
  function pickPoi(from: number) {
    const fresh = pois.filter(i => i !== from && !recent.includes(i))
    const choice = fresh.length ? fresh : pois.filter(i => i !== from)
    // Somewhere on another level is three times as likely: the strolls range over the room.
    const weight = (i: number) => (stops[i].zone === stops[from].zone ? 1 : 3)
    let pick = rand() * choice.reduce((sum, i) => sum + weight(i), 0)
    return choice.find(i => (pick -= weight(i)) < 0) ?? choice[choice.length - 1] ?? 0
  }

  function startLeg(nowSec: number) {
    const to = trip[0]
    const kind = at === null ? 'walk' : kindOf(at, to)
    const path: [number, number] = at === null ? (stranded ?? [to, to]) : [at, to]
    const reverse = Boolean(dock) && to === 0 && kind === 'walk'
    leg = { kind, to, path, phase: 'turn', t0: nowSec, from: pos.clone(), heading, flight: 0, rise: 0, reverse }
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
    } else nextAction = Math.max(nextAction, nowSec + 1 + rand() * 2)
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
  }

  /** How far inside the dock PIP is: 1 within `reach` of home, easing to 0 a few centimetres out. */
  function tuckAt() {
    if (!dock) return 0
    const d = Math.hypot(pos.x - home.at[0], pos.z - home.at[2])
    return Math.max(0, Math.min(1, (dock.reach + 0.03 - d) / 0.03))
  }

  function pose({ nowSec, eyeOpen, hopY, hopArms, wave, crouch, air, squash, rise, tuck, play: p }: Pose) {
    hitbox.scale.setScalar(1 + HIT_SLACK * (1 - tuck))
    const rootY = pos.y + hopY + p.lift
    root.position.set(pos.x, rootY, pos.z)
    root.rotation.y = heading
    const lift = (phase: number) => Math.max(0, Math.sin(phase)) * 3 * walkAmount
    footL.position.y = lift(stepPhase) + air * 2
    footR.position.y = lift(stepPhase + Math.PI) + air * 2
    const breathe = Math.sin(nowSec * (2.2 - 1.1 * p.calm)) * (1 + 0.8 * p.calm)
    const give = crouch * 0.13 + squash * 0.16
    torso.position.y = 8 + Math.abs(Math.sin(stepPhase)) * 1.4 * walkAmount - crouch * 3 - squash * 3 + p.bob
    torso.rotation.set(crouch * 0.18 - air * 0.08 + p.pitch, headYaw, Math.sin(stepPhase) * 0.05 * walkAmount + p.roll)
    torso.scale.set(1 + give * 0.4, (1 + breathe * 0.012) * (1 - give), 1 + give * 0.4)
    // The antenna trails the jump: it leans back on the way up and flicks forward on the way down.
    antenna.rotation.set(
      Math.max(-0.5, Math.min(0.5, -rise * 0.5)) + squash * 0.3,
      0,
      Math.sin(nowSec * 1.7) * 0.06 - headYaw * 0.25 + Math.sin(stepPhase) * 0.12 * walkAmount + p.antenna,
    )
    const swing = Math.sin(stepPhase) * 0.45 * walkAmount
    const fling = air * 0.9 + hopArms * 1.2
    const raise = Math.max(fling, wave * (2.2 + Math.sin(nowSec * 11) * 0.35))
    // Out in the room the arms fling out to the sides; in the dock they swing forward instead.
    const side = 1 - tuck
    armL.rotation.set(swing + crouch * 0.6 - fling * tuck + p.arms, 0, -fling * side)
    armR.rotation.set(-swing * (1 - wave) + crouch * 0.6 - raise * tuck - p.arms * (1 - wave), 0, raise * side)
    const gaze = headYaw * 5
    for (const [e, x] of [[eyeL, -11], [eyeR, 11]] as const) {
      e.position.x = x + gaze
      e.scale.y = eyeOpen
    }
    // The shadow lies on the surface straight below, smaller and fainter the higher PIP is above it.
    const ground = groundUnder(surfaceBelow, pos.x, pos.z, heading, scale, pos.y)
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
    }
    const dt = Math.min(Math.max(nowSec - last, 0), 0.1)
    last = nowSec
    let active = false

    if (lookUntil && nowSec >= lookUntil) {
      headTarget = 0
      lookUntil = 0
    }
    if (play && play.t0 !== null && nowSec - play.t0 >= play.length) {
      play = null
      headTarget = 0
      // A breather where it played (1.5–2.9 s) before it heads off: the bench's far side is a longer
      // walk round the arm's base now, and PIP still rests a good share of the time.
      nextAction = nowSec + 1.5 + rand() * 1.4
    }
    if (!leg && !trip.length && !play && nowSec >= nextAction && nowSec >= attentionUntil) {
      if (rand() < 0.85) planTrip()
      else {
        headTarget = (rand() < 0.5 ? -1 : 1) * (0.25 + rand() * 0.3)
        lookUntil = nowSec + 1.2 + rand() * 1.4
      }
      nextAction = nowSec + 2 + rand() * 2
    }
    if (!leg && trip.length) startLeg(nowSec)

    // At a stop PIP faces the user; on the way it faces where it is going.
    let facing = at === 0 ? homeYaw : at !== null ? (stops[at].yaw ?? viewYaw) : viewYaw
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
        // Into the dock PIP reverses, facing out; anywhere else it faces where it goes.
        if (dist > 0.002) facing = Math.atan2(dx, dz) + (leg.reverse ? Math.PI : 0)
        const off = Math.abs(shortestAngle(facing - heading))
        // A jump, or reversing into the dock, waits until PIP is square to it.
        if (leg.phase === 'turn' && (dist <= 0.002 || off < (leg.kind === 'jump' || leg.reverse ? 0.08 : 0.5))) {
          leg.phase = leg.kind === 'jump' ? 'crouch' : 'go'
          leg.t0 = nowSec
          leg.heading = facing
        }
        if (leg.phase === 'go') {
          const step = off < 0.5 ? Math.min(dist, WALK_SPEED * dt) : 0
          if (dist > 0.002) {
            pos.x += (dx / dist) * step
            pos.z += (dz / dist) * step
          }
          stepping = step > 0
          // Along one surface: follow it, on and off the rug's 1 cm and the dock's low steps. A step
          // up is taken as a foot reaches it; a step down eases once both feet are off the edge.
          const ground = groundUnder(surfaceBelow, pos.x, pos.z, heading, scale, leg.from.y)
          pos.y = ground > pos.y ? ground : pos.y + (ground - pos.y) * (1 - Math.exp(-dt * 25))
          if (dist - step <= 0.002) arrive(nowSec)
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
        air = Math.sin(Math.PI * Math.min(1, p * 1.4))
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

    const turn = shortestAngle(facing - heading)
    heading += turn * (1 - Math.exp(-dt * 7))
    if (Math.abs(turn) > 0.003) active = true
    // Play starts once PIP faces what it came for.
    if (play && play.t0 === null && !leg) {
      const toward = play.stop === 0 ? homeYaw : stops[play.stop].yaw ?? viewYaw
      if (Math.abs(shortestAngle(toward - heading)) < 0.12) play.t0 = nowSec
    }
    const played = playPose(nowSec)
    if (play && play.t0 !== null && play.kind !== 'dock') active = true
    if (played.eyes < 0.999) active = true
    walkAmount += ((stepping ? 1 : 0) - walkAmount) * (1 - Math.exp(-dt * 8))
    if (walkAmount > 0.01) {
      stepPhase += dt * STEP_RATE
      active = true
    } else {
      walkAmount = 0
      stepPhase = 0
    }

    headYaw += (headTarget - headYaw) * (1 - Math.exp(-dt * 5))
    if (Math.abs(headTarget - headYaw) > 0.003) active = true

    let eyeOpen = 1
    const sinceBlink = nowSec - blinkAt
    if (sinceBlink >= 0) {
      if (sinceBlink < BLINK) {
        eyeOpen = 1 - Math.sin((Math.PI * sinceBlink) / BLINK) * 0.9
        active = true
      } else blinkAt = rand() < 0.2 ? nowSec + 0.1 : nowSec + 2.2 + rand() * 3.6
    }

    let wave = 0
    const sinceWave = nowSec - waveStart
    if (sinceWave >= 0 && sinceWave < WAVE) {
      wave = Math.min(1, sinceWave / 0.25, (WAVE - sinceWave) / 0.25)
      eyeOpen = Math.min(eyeOpen, 1 - 0.45 * wave)
      active = true
    }

    let hopY = 0
    let hopArms = 0
    const sinceHop = nowSec - hopStart
    if (sinceHop >= 0 && sinceHop < HOP) {
      const p = sinceHop / HOP
      hopY = 4 * HOP_HEIGHT * p * (1 - p)
      hopArms = Math.sin(Math.PI * p)
      active = true
    }

    eyeOpen = Math.min(eyeOpen, played.eyes)
    pose({ nowSec, eyeOpen, hopY, hopArms, wave, crouch, air, squash, rise, tuck: tuckAt(), play: played })
    return active
  }

  function attend(nowSec: number, faceYaw?: number) {
    attentionUntil = Math.max(attentionUntil, nowSec + ATTEND)
    nextAction = Math.max(nextAction, attentionUntil)
    if (faceYaw !== undefined) attentionYaw = faceYaw
  }

  const headingHome = () => homeAfterLanding || (trip.length > 0 && trip[trip.length - 1] === 0)
  function status(): 'docked' | 'returning' | 'out' {
    if (at === 0 && !leg) return 'docked'
    return headingHome() ? 'returning' : 'out'
  }

  function toggleDock(nowSec: number): 'leaving' | 'returning' {
    // The dock's switch outranks whatever PIP was up to, and whoever was pointing at it.
    play = null
    attentionUntil = 0
    attentionYaw = null
    headTarget = 0
    lookUntil = 0
    nextAction = nowSec
    if (at === 0 && !leg) {
      // Out of the dock: a hop to wake up, then straight off to somewhere interesting.
      hopStart = nowSec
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
    // The user comes first: whatever PIP was playing at stops.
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
      if (!jumping) hopStart = nowSec
    } else if (nowSec - waveStart > WAVE + 1) waveStart = nowSec
  }

  function rest() {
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
    attentionUntil = 0
    attentionYaw = null
    homeAfterLanding = false
    play = null
    recent = []
    strolls = 0
    last = -1
    pose({ nowSec: 0, eyeOpen: 1, hopY: 0, hopArms: 0, wave: 0, crouch: 0, air: 0, squash: 0, rise: 0, tuck: tuckAt(), play: STILL })
  }

  function visit(goal: number, nowSec: number) {
    if (!Number.isInteger(goal) || goal < 0 || goal >= stops.length) return false
    if (at === goal && !leg) return false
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
    if (at === 0) hopStart = nowSec
    planTrip(goal)
    return true
  }

  rest()
  return {
    object: root, update, react, attend, toggleDock, status, rest, visit,
    docked: () => at === 0 && !leg,
    activity: () => (play && play.t0 !== null ? play.kind : null),
    standingAt: () => (leg ? null : at),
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
        resting = false
        const nowSec = clock.tick(realSec)
        const walking = buddy.update(nowSec)
        const easing = dock ? dock.update(nowSec, buddy.docked()) : false
        return { mode, moving: walking || easing }
      }
      if (mode === 'rest' && !resting) {
        resting = true
        buddy.rest()
        dock?.rest(true)
      }
      return { mode, moving: false }
    },
  }
}
