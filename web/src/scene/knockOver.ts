/*
 * PIP's mischief: now and then, passing a light thing on the desk or the bench, it bumps it over.
 * The thing rattles, falls (or skids) and lies there a few seconds, then stands itself back up; a
 * click on it, or the toast's button, stands it up at once.
 *
 * This is the timing and nothing else, as RoomMotion is: it hands each item's pose to `apply`
 * (`tip` 0 upright … 1 fallen, past it for a bounce; `slide` 0 home … 1 as far as it goes), and
 * the room turns that into a transform (see knockables.ts). It runs, and is tested, without a
 * renderer. Under reduced motion nothing gets knocked, and anything down stands back up at once.
 */

/** The light, safe things PIP can knock: the coffee mug on the CV desk, the Kapton tape on the bench. */
export const KNOCK_ITEMS = ['mug', 'tape'] as const
export type KnockItem = (typeof KNOCK_ITEMS)[number]

/**
 * How an item goes over: a mug topples onto its side; a flat roll of tape flips up onto its edge,
 * rolls off unspooling a strip behind it, and falls flat where it stops.
 */
export type KnockStyle = 'topple' | 'roll'

export type KnockPhase = 'upright' | 'falling' | 'down' | 'righting'

export interface KnockPose {
  /**
   * 0 upright … 1 fallen (a little past or short of it in a bounce or a rattle); for a roll, 0 lying
   * flat … 1 up on its edge.
   */
  tip: number
  /** 0 where it stood … 1 as far as it goes (a roll unspools its strip along the way). */
  slide: number
  /** How far the spilt coffee has spread: 0 none … 1 the whole puddle (the mug only). */
  spill: number
  /** The splash as it lands, 0 … 1 through its flight; -1 for none. */
  splash: number
}

/** The rattle before it goes, seconds. */
export const KNOCK_RATTLE = 0.22
/** Rattle, fall and bounce, and the coffee spreading: then it lies still. */
export const KNOCK_FALL = 1.9
/** How long it lies there before it stands itself back up, seconds (PIP hides meanwhile). */
export const KNOCK_HOLD = 14
/** Back up, and a last little wobble on its foot. */
export const KNOCK_RIGHT = 0.8

const UPRIGHT: KnockPose = { tip: 0, slide: 0, spill: 0, splash: -1 }
const DOWN: KnockPose = { tip: 1, slide: 0, spill: 1, splash: -1 }
/** The mug lands this long after the bump; the splash flies for SPLASH, the puddle spreads for SPREAD. */
const LANDS = KNOCK_RATTLE + 0.4
const SPLASH = 0.45
const SPREAD = 1.2
/** A roll: up onto its edge, rolling, and down flat again (seconds, after the rattle). */
const ROLL_POP = 0.2
const ROLL_GO = 0.9
const ROLL_SETTLE = 0.45

const clamp01 = (k: number) => Math.min(1, Math.max(0, k))
const smooth = (k: number) => k * k * (3 - 2 * k)
const easeOut = (k: number) => 1 - (1 - k) ** 3

/** The pose `s` seconds after the bump. */
export function fallPose(style: KnockStyle, s: number): KnockPose {
  if (s <= 0) return UPRIGHT
  // A nudge: it rattles on its foot first.
  const rattle = 0.045 * Math.sin(s * 2 * Math.PI * 9) * (1 - s / KNOCK_RATTLE)
  if (s < KNOCK_RATTLE) return { tip: rattle, slide: 0, spill: 0, splash: -1 }
  const t = s - KNOCK_RATTLE
  if (style === 'topple') {
    // Over it goes, faster and faster, then two small bounces where it lands; the coffee splashes
    // out of it as it hits and spreads into a puddle from its lip.
    const FALL = 0.4
    if (t < FALL) return { tip: (t / FALL) ** 2, slide: 0, spill: 0, splash: -1 }
    const u = t - FALL
    const landed = s - LANDS
    return {
      tip: 1 - 0.06 * Math.exp(-u * 7) * Math.abs(Math.sin(u * 16)),
      slide: 0,
      spill: easeOut(clamp01(landed / SPREAD)),
      splash: landed < SPLASH ? landed / SPLASH : -1,
    }
  }
  // A roll: flipped up onto its edge, it rolls off, slowing and wobbling, then topples flat and
  // rattles still. Its loose end stays stuck where it lay: the strip unspools all the way.
  if (t < ROLL_POP) {
    const k = t / ROLL_POP
    return { tip: easeOut(k) * (1 + 0.12 * Math.sin(Math.PI * k)), slide: 0.04 * k, spill: 0, splash: -1 }
  }
  const r = t - ROLL_POP
  if (r < ROLL_GO) {
    const k = r / ROLL_GO
    return { tip: 1 + 0.05 * k * Math.sin(r * 22), slide: 0.04 + 0.96 * easeOut(k), spill: 0, splash: -1 }
  }
  const u = r - ROLL_GO
  if (u < ROLL_SETTLE) {
    const k = u / ROLL_SETTLE
    return { tip: 1 - k * k, slide: 1, spill: 0, splash: -1 }
  }
  const w = u - ROLL_SETTLE
  return { tip: 0.08 * Math.exp(-w * 9) * Math.abs(Math.sin(w * 28)), slide: 1, spill: 0, splash: -1 }
}

/**
 * The pose `s` seconds into standing back up from `from`: the puddle dries off as it goes; a roll
 * slides home flat, winding its strip back up.
 */
export function rightPose(from: KnockPose, s: number): KnockPose {
  const BACK = 0.55
  const spill = from.spill * (1 - smooth(clamp01(s / KNOCK_RIGHT)))
  if (s < BACK) {
    const k = 1 - smooth(clamp01(s / BACK))
    return { tip: from.tip * k, slide: from.slide * k, spill, splash: -1 }
  }
  const u = s - BACK
  // Down on its foot with a tiny wobble.
  return { tip: u < KNOCK_RIGHT - BACK ? 0.025 * Math.exp(-u * 10) * Math.sin(u * 30) : 0, slide: 0, spill, splash: -1 }
}

/** Where a style comes to rest, fallen. */
export const restPose = (style: KnockStyle): KnockPose => (style === 'topple' ? DOWN : { tip: 0, slide: 1, spill: 0, splash: -1 })

interface ItemState { phase: KnockPhase; t0: number; from: KnockPose; pose: KnockPose }

export interface KnockOverOptions {
  styles: Record<KnockItem, KnockStyle>
  /** Puts an item in its pose. */
  apply: (item: KnockItem, pose: KnockPose) => void
  /** Each change of phase, as it happens. */
  onPhase?: (item: KnockItem, phase: KnockPhase) => void
  /** Seconds it lies there before it stands itself back up. */
  hold?: number
}

export function createKnockOver({ styles, apply, onPhase, hold = KNOCK_HOLD }: KnockOverOptions) {
  const items = new Map<KnockItem, ItemState>(KNOCK_ITEMS.map(item => [item, { phase: 'upright', t0: 0, from: UPRIGHT, pose: UPRIGHT }]))
  const set = (item: KnockItem, state: ItemState, phase: KnockPhase, nowSec: number) => {
    state.phase = phase
    state.t0 = nowSec
    onPhase?.(item, phase)
  }

  /** Bumps an item over; false if it is not standing (or motion is unwelcome). */
  function knock(item: KnockItem, nowSec: number, still = false) {
    const state = items.get(item)!
    if (still || state.phase !== 'upright') return false
    set(item, state, 'falling', nowSec)
    return true
  }

  /** Stands an item back up from wherever it is; false if it is already up (or on its way). */
  function right(item: KnockItem, nowSec: number, still = false) {
    const state = items.get(item)!
    if (state.phase === 'upright' || state.phase === 'righting') return false
    state.from = state.pose
    if (still) {
      state.pose = UPRIGHT
      apply(item, UPRIGHT)
      set(item, state, 'upright', nowSec)
    } else set(item, state, 'righting', nowSec)
    return true
  }

  /** Poses whatever is moving; true while something is (it needs the next frame). */
  function update(nowSec: number, still = false) {
    let busy = false
    for (const [item, state] of items) {
      if (state.phase === 'upright') continue
      // Reduced motion: nothing lies about, nothing moves. Up it stands.
      if (still) {
        right(item, nowSec, true)
        busy = true
        continue
      }
      const s = nowSec - state.t0
      if (state.phase === 'falling') {
        if (s >= KNOCK_FALL) {
          state.pose = restPose(styles[item])
          set(item, state, 'down', nowSec)
        } else state.pose = fallPose(styles[item], s)
        apply(item, state.pose)
        busy = true
      } else if (state.phase === 'down') {
        if (s >= hold) {
          right(item, nowSec)
          busy = true
        }
      } else if (state.phase === 'righting') {
        if (s >= KNOCK_RIGHT) {
          state.pose = UPRIGHT
          set(item, state, 'upright', nowSec)
        } else state.pose = rightPose(state.from, s)
        apply(item, state.pose)
        busy = true
      }
    }
    return busy
  }

  return {
    knock,
    right,
    update,
    phase: (item: KnockItem) => items.get(item)!.phase,
    /** The items not standing as they were. */
    down: () => KNOCK_ITEMS.filter(item => items.get(item)!.phase !== 'upright'),
  }
}
