/*
 * What moves in 01 / lab besides PIP: the blind, the chair, the drawer, the door, the plant, the
 * car's lamps, the robot arm, the soldering station, the board's LEDs, the record and the speaker
 * cones, the scope's trace and the lamps' fades. One clock drives them all.
 *
 * The room builds the pieces and hands them over as a RoomRig: setters that take a value and put
 * every model of the piece (the built-in one and the bought one, whichever shows) where it says.
 * RoomMotion holds the state and the timing, and nothing else, so it runs (and is tested) without a
 * renderer.
 *
 * Two kinds of motion:
 *  - transitions the visitor sets off (a click): they ask for every frame while they run;
 *  - the background (the arm's idle sway, the trace, the record, the cones, smoke, blinking LEDs):
 *    it runs on the room's ambient tick, about 15 frames a second, and only while the room is live.
 *    When it is not (paused, reduced motion) it eases to a stop instead of freezing.
 * Under reduced motion every transition jumps to its end and the one-shot effects keep still.
 */

/** Where the chair stands and which way it faces (world x, z; yaw with forward = (sin, cos)). */
export interface ChairPose { x: number; z: number; yaw: number }

/** The blind's three stops: open, half, almost shut (closure: 0 open … 1 shut). */
export const BLIND_STOPS = [0, 0.5, 0.95] as const

/**
 * The chair's three poses: at the main display (as built); slid left to the MacBook and the open
 * notebook, turned to them; turned round to the lab bench, backed a little toward the desk. Each
 * leaves PIP's floor routes (and its jumps down) at least 0.55 m clear, as the built pose does.
 */
export const CHAIR_POSES: readonly ChairPose[] = [
  { x: -2.49, z: -0.785, yaw: (3 * Math.PI) / 2 },
  { x: -2.62, z: -0.64, yaw: Math.atan2(-0.53, 1.11) },
  { x: -2.58, z: -0.8, yaw: Math.PI / 2 },
]

/** How far the desk drawer slides out, metres. */
export const DRAWER_TRAVEL = 0.25
/** The door: ajar under the pointer, and how far and how fast it opens to let the visitor out. */
export const DOOR_AJAR = (4 * Math.PI) / 180
export const DOOR_OPEN = (35 * Math.PI) / 180
export const DOOR_OPEN_MS = 300
/** 33⅓ rpm, in radians a second. */
const RECORD_SPEED = 3.49
/** Seconds for the arm to rise off its rest, swing over and set the needle down. */
export const NEEDLE_S = 1.5
/** How fast the needle may cross the record to catch up with the music (another song, a seek), per second. */
const GROOVE_RATE = 0.6

export interface LampLevels { lamp: number; bar: number; bench: number }

export interface RoomRig {
  blind?: (closure: number) => void
  chair?: (pose: ChairPose) => void
  /** 0 shut … 1 out by DRAWER_TRAVEL. */
  drawer?: (open: number) => void
  /** Radians open, about the hinge. */
  door?: (angle: number) => void
  /** Plant: lean (x, z, radians) and squash (1 at rest); drops: each one's height above the soil, or null when not falling. */
  plant?: (lean: number, side: number, squash: number) => void
  drops?: (heights: readonly (number | null)[]) => void
  /** How many watering drops there are. */
  dropCount?: number
  /** Head and tail lamps, 0 … 1. */
  car?: (front: number, rear: number) => void
  /**
   * The robot arm: an idle sway (radians, from where it was built), how far it has turned to look
   * at the board (0 … 1: the angle is the arm's own) and a nod (radians, its reach tipping down).
   */
  arm?: (sway: number, look: number, nod: number) => void
  /** Station: power LED, tip heat (0 … 1) and the smoke's clock (seconds), or null for no smoke. */
  solder?: (led: number, heat: number, smoke: number | null) => void
  /** The board's three LEDs: power, TX, RX. */
  pcb?: (levels: readonly number[]) => void
  /** The record's angle (radians). */
  record?: (angle: number) => void
  /**
   * The record player's arm: `over` 0 on its rest … 1 over the record, `played` 0 first groove … 1 last,
   * `up` 0 down (on the rest, or on the record) … 1 raised.
   */
  needle?: (over: number, played: number, up: number) => void
  /** Speaker cones, 1 at rest, and how the cabinets shake with them: `hop` 0 … 1, `sway` -1 … 1. */
  cones?: (scale: number, hop: number, sway: number) => void
  /** The scope trace's phase (radians). */
  scope?: (phase: number) => void
}

export interface MotionEnv {
  /** The background may run: the room shows, nothing is paused, motion is welcome. */
  live: boolean
  /** Reduced motion: transitions jump, one-shots keep still. */
  still?: boolean
  /** Music is playing. */
  music?: boolean
  /** How hard the music hits now, 0 … 1; unknown, the speakers keep a beat of their own. */
  beat?: number | null
  /** The speakers are held out of the room: they play for the visitor. */
  atSpeakers?: boolean
  /** How far into its song it is, 0 … 1. */
  played?: number
  /** The pointer is on the robot arm: it holds still for the outline. */
  armHeld?: boolean
}

export interface MotionState {
  blind: number
  /** The blind's closure as drawn now, mid-roll included: the window's light follows it. */
  blindNow: number
  chair: number
  drawer: boolean
  solder: boolean
  pcb: boolean
  door: 'shut' | 'ajar' | 'open'
  lamps: LampLevels
}

interface Tween { from: number; to: number; t0: number; ms: number }

const smooth = (k: number) => k * k * (3 - 2 * k)
const easeOut = (k: number) => 1 - (1 - k) ** 3
const clamp01 = (k: number) => Math.min(1, Math.max(0, k))
/** The shortest turn from `a` to `b`. */
const turnTo = (a: number, b: number) => a + ((((b - a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI

function tweenAt(tw: Tween, nowSec: number, ease = smooth) {
  if (tw.ms <= 0) return { value: tw.to, done: true }
  const k = clamp01((nowSec - tw.t0) / (tw.ms / 1000))
  return { value: tw.from + (tw.to - tw.from) * ease(k), done: k >= 1 }
}

/** The arm's look at the board, its two nods and its return, seconds. */
const ARM_SEQUENCE = 2.6
/** Watering: drops for 1.1 s, the plant settles by 2 s. */
const WATER = 2
/** The car's lock flash, seconds. */
const FLASH = 0.75
/** The background's fade in and out, seconds. */
const LIVE_EASE = 0.7
/** How fast the lamps fade (per second): about 0.35 s to settle. */
const LAMP_RATE = 9
/** The room falls asleep and wakes more slowly than a lamp goes out. */
const WAKE_RATE = 3.2

export function createRoomMotion(rig: RoomRig, start = 0) {
  let blindStop = 0
  let blind: Tween = { from: 0, to: 0, t0: start, ms: 1 }
  let chairPose = 0
  let chair = { from: CHAIR_POSES[0], to: CHAIR_POSES[0], t0: start, ms: 1 }
  let drawerOpen = false
  let drawer: Tween = { from: 0, to: 0, t0: start, ms: 1 }
  let doorState: MotionState['door'] = 'shut'
  let door: Tween = { from: 0, to: 0, t0: start, ms: 1 }
  let doorShutAt = Infinity
  let waterAt = -Infinity
  let flashAt = -Infinity
  let flashStill = false
  let armAt = -Infinity
  let solderOn = false
  let heat: Tween = { from: 0, to: 0, t0: start, ms: 1 }
  let pcbOn = false

  // The background's own clock: it runs only while live, so everything in it eases to a halt.
  let last = -1
  let liveMix = 0
  let clock = 0
  let armClock = 0
  let musicMix = 0
  let speakerMix = 0
  let recordSpeed = 0
  let recordAngle = 0
  let cue = 0
  let groove = 0
  /** Something that throws a shadow moved in the last update, or in the one before (its last pose has to be baked too). */
  let casting = false
  let shadowsMoved = false
  let lastScope = -Infinity
  const lamps: LampLevels = { lamp: 1, bar: 1, bench: 1 }
  const lampTarget: LampLevels = { lamp: 1, bar: 1, bench: 1 }
  let lampsSnap = true
  let awake = 1
  let awakeTarget = 1
  let current: ChairPose = { ...CHAIR_POSES[0] }
  let blindNow = 0

  // ------------------------------------------------------------------ commands

  /** Rolls the blind to its next stop; returns the closure it is heading for. */
  function cycleBlind(nowSec: number, still = false) {
    blindStop = (blindStop + 1) % BLIND_STOPS.length
    const to = BLIND_STOPS[blindStop]
    blind = { from: blindNow, to, t0: nowSec, ms: still ? 0 : 400 + 900 * Math.abs(to - blindNow) }
    return to
  }

  /** Moves the chair to its next pose; returns the pose's index. */
  function cycleChair(nowSec: number, still = false) {
    chairPose = (chairPose + 1) % CHAIR_POSES.length
    const to = CHAIR_POSES[chairPose]
    chair = { from: { ...current }, to: { ...to, yaw: turnTo(current.yaw, to.yaw) }, t0: nowSec, ms: still ? 0 : 900 }
    return chairPose
  }

  function toggleDrawer(nowSec: number, still = false) {
    drawerOpen = !drawerOpen
    const now = tweenAt(drawer, nowSec).value
    drawer = { from: now, to: drawerOpen ? 1 : 0, t0: nowSec, ms: still ? 0 : 420 }
    return drawerOpen
  }

  function water(nowSec: number, still = false) {
    if (!still) waterAt = nowSec
  }

  /** Two quick blinks of every lamp, as when a car locks. Under reduced motion one steady glow. */
  function flashCar(nowSec: number, still = false) {
    flashAt = nowSec
    flashStill = still
  }

  /** The arm turns to the board, nods twice over it and turns back. */
  function armSequence(nowSec: number, still = false) {
    if (!still) armAt = nowSec
  }

  function toggleSolder(nowSec: number, still = false) {
    solderOn = !solderOn
    const now = tweenAt(heat, nowSec, easeOut).value
    // The tip takes longer to heat than to cool.
    heat = { from: now, to: solderOn ? 1 : 0, t0: nowSec, ms: still ? 0 : solderOn ? 1400 : 1100 }
    return solderOn
  }

  function setPcb(on: boolean) {
    pcbOn = on
    return pcbOn
  }

  /** The pointer is on the door, or has left it: it stands ajar, or closes again. */
  function hoverDoor(on: boolean, nowSec: number, still = false) {
    if (doorState === 'open') return
    const target = on ? 'ajar' : 'shut'
    if (doorState === target) return
    doorState = target
    const now = tweenAt(door, nowSec).value
    door = { from: now, to: on ? DOOR_AJAR : 0, t0: nowSec, ms: still ? 0 : 260 }
  }

  /** Swings the door open; returns ms until it is open (the visitor leaves then). Shuts again later. */
  function openDoor(nowSec: number, still = false) {
    doorState = 'open'
    const now = tweenAt(door, nowSec).value
    door = { from: now, to: DOOR_OPEN, t0: nowSec, ms: still ? 0 : DOOR_OPEN_MS }
    doorShutAt = nowSec + (still ? 0.6 : 1.6)
    return still ? 0 : DOOR_OPEN_MS
  }

  /** The lamps fade to these (0 off … 1 on); `snap` sets them at once. */
  function setLamps(target: LampLevels, snap = false) {
    Object.assign(lampTarget, target)
    if (snap) lampsSnap = true
  }

  /** The room sleeps, or wakes; `snap` at once. */
  function setAsleep(asleep: boolean, snap = false) {
    awakeTarget = asleep ? 0 : 1
    if (snap) awake = awakeTarget
  }

  // ------------------------------------------------------------------ the clock

  /** Puts everything where it is at `nowSec`; true while a transition wants every frame. */
  function update(nowSec: number, env: MotionEnv): boolean {
    const dt = last < 0 ? 0 : Math.min(Math.max(nowSec - last, 0), 0.1)
    last = nowSec
    let busy = false
    const still = Boolean(env.still)

    // Blind.
    const b = tweenAt(blind, nowSec)
    blindNow = b.value
    rig.blind?.(blindNow)
    busy ||= !b.done

    // Chair.
    const c = chair.ms <= 0 ? 1 : clamp01((nowSec - chair.t0) / (chair.ms / 1000))
    const k = smooth(c)
    current = {
      x: chair.from.x + (chair.to.x - chair.from.x) * k,
      z: chair.from.z + (chair.to.z - chair.from.z) * k,
      yaw: chair.from.yaw + (chair.to.yaw - chair.from.yaw) * k,
    }
    rig.chair?.(current)
    busy ||= c < 1

    // Drawer: out with a soft stop.
    const d = tweenAt(drawer, nowSec, easeOut)
    rig.drawer?.(d.value)
    busy ||= !d.done

    // Door: shuts on its own a while after it opened (the room may still be there when the visitor is back).
    if (doorState === 'open' && nowSec >= doorShutAt) {
      doorState = 'shut'
      door = { from: tweenAt(door, nowSec).value, to: 0, t0: nowSec, ms: still ? 0 : 700 }
    }
    const o = tweenAt(door, nowSec, doorState === 'open' ? easeOut : smooth)
    rig.door?.(o.value)
    busy ||= !o.done || doorState === 'open'
    // So far all of it throws shadows; of the rest, only the plant and the arm do.
    const wasCasting = casting
    casting = busy

    // Plant: drops fall one after another, the leaves shiver and bounce as they land.
    const w = nowSec - waterAt
    if (w >= 0 && w < WATER && !still) {
      const n = rig.dropCount ?? 0
      const heights: (number | null)[] = []
      for (let i = 0; i < n; i++) {
        // From 0.6 m over the soil, through the leaves, one every 0.12 s: three or so in the air at once.
        const t = w - i * 0.12
        const h = 0.6 - 4.9 * t * t
        heights.push(t >= 0 && h > 0 ? h : null)
      }
      rig.drops?.(heights)
      const s = Math.max(0, w - 0.3)
      const decay = Math.exp(-s * 2.4) * (w > 0.3 ? 1 : w / 0.3)
      rig.plant?.(0.035 * Math.sin(s * 17) * decay, 0.022 * Math.sin(s * 13 + 1) * decay, 1 + 0.03 * Math.sin(s * 9) * decay)
      busy = casting = true
    } else if (waterAt > -Infinity) {
      rig.drops?.(new Array(rig.dropCount ?? 0).fill(null))
      rig.plant?.(0, 0, 1)
      waterAt = -Infinity
      busy = true
    }

    // Car: two quick blinks, then out.
    const f = nowSec - flashAt
    if (f >= 0 && f < FLASH) {
      let level: number
      if (flashStill) level = f < FLASH - 0.15 ? 0.8 : 0
      else {
        const pulse = (at: number) => Math.max(0, Math.sin(clamp01((f - at) / 0.2) * Math.PI))
        level = Math.max(pulse(0), pulse(0.3))
      }
      rig.car?.(level, level)
      busy = true
    } else if (flashAt > -Infinity) {
      rig.car?.(0, 0)
      flashAt = -Infinity
      busy = true
    }

    // The background's clock and fade.
    const liveTarget = env.live && !still ? 1 : 0
    if (still) liveMix = liveTarget
    else if (liveMix !== liveTarget) {
      liveMix = liveTarget > liveMix ? Math.min(1, liveMix + dt / LIVE_EASE) : Math.max(0, liveMix - dt / LIVE_EASE)
      busy = true
    }
    clock += dt * liveMix
    if (!env.armHeld) armClock += dt * liveMix

    // Robot arm: an idle sway on the background clock; the sequence on the visitor's.
    const a = nowSec - armAt
    const sway = 0.07 * Math.sin((2 * Math.PI * armClock) / 7.5) * liveMix
    let turn = sway, look = 0, nod = 0.012 * Math.sin((2 * Math.PI * armClock) / 5.3) * liveMix
    if (a >= 0 && a < ARM_SEQUENCE && !still) {
      // 0–0.7 s turn to the board, 0.7–1.7 s two nods over it, 1.7–2.6 s back.
      look = a < 0.7 ? smooth(a / 0.7) : a < 1.7 ? 1 : 1 - smooth((a - 1.7) / 0.9)
      turn = sway * (1 - look)
      nod = nod * (1 - look) + (a >= 0.7 && a < 1.7 ? 0.07 * Math.sin(((a - 0.7) / 1.0) * 2 * Math.PI) ** 2 : 0)
      busy = casting = true
    } else if (armAt > -Infinity && a >= ARM_SEQUENCE) {
      armAt = -Infinity
      busy = true
    }
    rig.arm?.(turn, look, nod)

    // Soldering station: the LED is on at once, the tip warms and cools; smoke only while hot.
    const h = tweenAt(heat, nowSec, easeOut)
    busy ||= !h.done
    rig.solder?.(solderOn ? 1 : 0, h.value, h.value > 0.6 && !still ? clock : null)

    // Board: power steady, TX and RX chatter (held lit when the background stops).
    if (pcbOn) {
      const chatter = (rate: number, seed: number) => {
        if (liveMix < 0.5) return 0.7
        const step = Math.floor(clock * rate)
        return ((step * 1103515245 + seed) >>> 0) % 7 < 3 ? 1 : 0.08
      }
      rig.pcb?.([1, chatter(9, 12345), chatter(7, 54321)])
    } else rig.pcb?.([0, 0, 0])

    // Record and cones: spin up and down with the music, at 33⅓.
    const musicTarget = env.music ? 1 : 0
    if (still) musicMix = musicTarget
    else if (musicMix !== musicTarget) {
      musicMix = musicTarget > musicMix ? Math.min(1, musicMix + dt / 1.2) : Math.max(0, musicMix - dt / 1.6)
      busy = true
    }
    recordSpeed = RECORD_SPEED * musicMix * (still ? 0 : liveMix)
    recordAngle = (recordAngle + recordSpeed * dt) % (2 * Math.PI)
    rig.record?.(-recordAngle)
    // Its arm: one course from the rest to the groove, run backwards when the music stops, wherever it had got to.
    if (cue !== musicTarget) {
      cue = still ? musicTarget : musicTarget > cue ? Math.min(1, cue + dt / NEEDLE_S) : Math.max(0, cue - dt / NEEDLE_S)
      busy = true
    }
    const heading = clamp01(env.played ?? 0)
    groove = still || cue < 0.25 ? heading : groove + Math.min(GROOVE_RATE * dt, Math.max(-GROOVE_RATE * dt, heading - groove))
    rig.needle?.(smooth(clamp01((cue - 0.2) / 0.55)), groove, smooth(clamp01(cue / 0.2)) * (1 - smooth(clamp01((cue - 0.75) / 0.25))))
    // The speakers: the music's own beat, or a soft kick at 120 bpm. From across the room only the cones stir.
    const kick = (env.beat ?? Math.max(0, Math.sin(clock * 2 * Math.PI * 2)) ** 6) * musicMix * liveMix
    speakerMix += ((env.atSpeakers ? 1 : 0) - speakerMix) * (1 - Math.exp(-dt * 6))
    const shake = kick * speakerMix
    rig.cones?.(1 + 0.03 * kick + 0.07 * shake, shake, Math.sin(clock * 58) * shake)

    // Scope: the trace runs at about 15 frames a second.
    if (clock - lastScope >= 1 / 15 || lastScope === -Infinity) {
      lastScope = clock
      rig.scope?.(clock * 2.4)
    }

    // Lamps: an even fade.
    const rate = 1 - Math.exp(-dt * LAMP_RATE)
    for (const key of ['lamp', 'bar', 'bench'] as const) {
      const target = lampTarget[key]
      if (lampsSnap || still) lamps[key] = target
      else if (lamps[key] !== target) {
        lamps[key] += (target - lamps[key]) * rate
        if (Math.abs(target - lamps[key]) < 0.004) lamps[key] = target
        busy = true
      }
    }
    lampsSnap = false
    if (still) awake = awakeTarget
    else if (awake !== awakeTarget) {
      awake += (awakeTarget - awake) * (1 - Math.exp(-dt * WAKE_RATE))
      if (Math.abs(awakeTarget - awake) < 0.004) awake = awakeTarget
      busy = true
    }

    shadowsMoved = casting || wasCasting
    return busy
  }

  // The lamps' levels, the blind and how awake the room is, for every frame: one object, filled in place.
  const light = { lamp: 1, bar: 1, bench: 1, blind: 0, awake: 1 }
  /** The lamps' current levels, the blind's closure and how awake the room is (0 asleep) now, without a new object each frame. */
  function lightLevels(): Readonly<typeof light> {
    light.lamp = lamps.lamp
    light.bar = lamps.bar
    light.bench = lamps.bench
    light.blind = blindNow
    light.awake = awake
    return light
  }

  function state(): MotionState {
    return { blind: BLIND_STOPS[blindStop], blindNow, chair: chairPose, drawer: drawerOpen, solder: solderOn, pcb: pcbOn, door: doorState, lamps: { ...lamps } }
  }

  return {
    cycleBlind, cycleChair, toggleDrawer, water, flashCar, armSequence, toggleSolder, setPcb,
    hoverDoor, openDoor, setLamps, setAsleep, update, state, lightLevels,
    /** The last update moved something that throws a shadow: the sun's baked shadows are out of date. */
    shadowsMoved: () => shadowsMoved,
  }
}

export type RoomMotion = ReturnType<typeof createRoomMotion>
