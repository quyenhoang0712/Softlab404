// PIP's clock, and what each frame of the room asks of its body.
import type { DeskBuddy } from './deskBuddyTypes'

/**
 * PIP's own clock: real seconds in, PIP's seconds out. It runs while PIP is live and stands still
 * while PIP is frozen (a workspace or the monitor open, the room hidden, the tab away): a gap of more
 * than `maxGap` between two readings is taken out, so after a pause PIP carries on from the very
 * step it froze on, instead of catching up (finishing a walk, a play or a stroll) in one jump.
 */
function createBuddyClock(maxGap = 0.25) {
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
