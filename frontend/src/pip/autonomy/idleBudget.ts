/** The most lines PIP says to someone sitting still, until they do something again. */
export const IDLE_LINES_MAX = 2

/** Counts what PIP says on its own to someone who has done nothing for a while. */
export class PipIdleBudget {
  private lastActiveMs = Number.NaN
  private spent = 0

  /** `idleAfterMs`: how long without a move, a key or a click counts as sitting still. */
  constructor(private readonly idleAfterMs: number) {}

  /** How many lines are left to say (no limit while the visitor is active). */
  left(lastActiveMs: number, nowMs: number): number {
    if (lastActiveMs !== this.lastActiveMs) {
      this.lastActiveMs = lastActiveMs
      this.spent = 0
    }
    return nowMs - lastActiveMs < this.idleAfterMs ? Infinity : IDLE_LINES_MAX - this.spent
  }

  /** Asks to say `lines` lines; returns how many of them may be said, and counts those. */
  take(lines: number, lastActiveMs: number, nowMs: number): number {
    const left = this.left(lastActiveMs, nowMs)
    const said = Math.min(lines, left)
    if (left !== Infinity) this.spent += said
    return said
  }
}
