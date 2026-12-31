import type { GestureId } from './types'

export class GestureCooldownTracker {
  private until = new Map<GestureId, number>()
  private armed = new Map<GestureId, boolean>()

  armCooldown(id: GestureId, now: number, durationMs: number): void {
    if (durationMs > 0) this.until.set(id, now + durationMs)
    this.armed.set(id, false)
  }

  markReleased(id: GestureId): void {
    this.armed.set(id, true)
  }

  isArmed(id: GestureId): boolean {
    return this.armed.get(id) ?? true
  }

  isCooling(id: GestureId, now: number): boolean {
    return this.remaining(id, now) > 0
  }

  remaining(id: GestureId, now: number): number {
    const end = this.until.get(id)
    if (end === undefined) return 0
    return Math.max(0, end - now)
  }

  reset(id?: GestureId): void {
    if (id) {
      this.until.delete(id)
      this.armed.delete(id)
    } else {
      this.until.clear()
      this.armed.clear()
    }
  }
}
