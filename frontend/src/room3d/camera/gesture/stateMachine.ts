import { clamp } from '../hands'
import { GestureCooldownTracker } from './cooldown'
import { GestureRecognizer } from './recognizer'
import type { GestureRegistry } from './registry'
import type { GestureDefinition, GestureId, GesturePhase, GestureSnapshot, HandFeatures } from './types'

export interface GestureTransitionEvent {
  readonly id: GestureId
  readonly name: string
  readonly phase: GesturePhase
  readonly prevPhase: GesturePhase
  readonly progress: number
  readonly handLabel: 'Left' | 'Right' | '?'
  readonly targetCommand?: GestureDefinition['targetCommand']
  readonly timestamp: number
}

/**
 * Deterministic monotonic-timestamp Gesture State Machine:
 *   IDLE -> DETECTED -> CHARGING -> CONFIRMED -> EXECUTED -> COOLDOWN -> IDLE
 */
export class GestureStateMachine {
  private readonly recognizer: GestureRecognizer
  private readonly cooldowns = new GestureCooldownTracker()

  private phase: GesturePhase = 'IDLE'
  private activeDef: GestureDefinition | null = null
  private owner: HandFeatures | null = null
  private startedAt = 0
  private lastSampleAt = -Infinity
  private lastConfirmedId: GestureId | null = null
  private lastExecutedId: GestureId | null = null
  private lastReason = 'idle'
  private cooldownId: GestureId | null = null

  constructor(registry: GestureRegistry) {
    this.recognizer = new GestureRecognizer(registry)
  }

  getPhase(): GesturePhase {
    return this.phase
  }

  getSnapshot(now: number): GestureSnapshot {
    const elapsedMs =
      this.activeDef && (this.phase === 'DETECTED' || this.phase === 'CHARGING' || this.phase === 'CONFIRMED')
        ? Math.max(0, now - this.startedAt)
        : 0
    const progress =
      this.activeDef && this.activeDef.holdDurationMs > 0 && (this.phase === 'DETECTED' || this.phase === 'CHARGING')
        ? clamp(elapsedMs / this.activeDef.holdDurationMs)
        : this.phase === 'CONFIRMED' || this.phase === 'EXECUTED'
          ? 1
          : 0
    const cdId = this.cooldownId ?? this.activeDef?.id ?? null
    return {
      activeId: this.activeDef?.id ?? null,
      activeName: this.activeDef?.name ?? null,
      phase: this.phase,
      progress,
      elapsedMs,
      handLabel: this.owner?.handedness ?? '?',
      cooldownRemainingMs: cdId ? this.cooldowns.remaining(cdId, now) : 0,
      lastConfirmedId: this.lastConfirmedId,
      lastExecutedId: this.lastExecutedId,
      lastReason: this.lastReason,
    }
  }

  cancel(now: number, reason = 'cancelled'): void {
    const id = this.activeDef?.id
    if (id && this.activeDef && this.activeDef.cooldownMs > 0 && this.phase !== 'IDLE') {
      this.cooldowns.armCooldown(id, now, this.activeDef.cooldownMs)
      this.cooldownId = id
      this.phase = 'COOLDOWN'
    } else {
      this.phase = 'IDLE'
      this.cooldownId = null
    }
    this.activeDef = null
    this.owner = null
    this.startedAt = 0
    this.lastReason = reason
  }

  reset(): void {
    this.phase = 'IDLE'
    this.activeDef = null
    this.owner = null
    this.startedAt = 0
    this.lastSampleAt = -Infinity
    this.cooldownId = null
    this.lastReason = 'reset'
    this.cooldowns.reset()
  }

  tick(now: number): void {
    if (this.phase === 'COOLDOWN' && this.cooldownId) {
      if (!this.cooldowns.isCooling(this.cooldownId, now)) {
        this.phase = 'IDLE'
        this.cooldownId = null
        this.lastReason = 'cooldown_complete'
      }
    }
    if (this.activeDef && (this.phase === 'DETECTED' || this.phase === 'CHARGING')) {
      if (now - this.lastSampleAt > this.activeDef.maxGapMs) {
        this.cancel(now, 'tracking_gap')
      }
    }
  }

  update(hands: readonly HandFeatures[], now: number): GestureTransitionEvent[] {
    const transitions: GestureTransitionEvent[] = []
    this.tick(now)
    this.lastSampleAt = now

    const locked = this.activeDef && this.owner ? { id: this.activeDef.id, owner: this.owner } : undefined
    const match = this.recognizer.recognize(hands, locked)

    // Re-arm any gesture whose pose is no longer held
    if (this.lastExecutedId && (!match || match.definition.id !== this.lastExecutedId)) {
      this.cooldowns.markReleased(this.lastExecutedId)
    }

    if (this.phase === 'COOLDOWN') {
      return transitions
    }

    if (!match) {
      if (this.activeDef && this.phase !== 'IDLE') {
        const prev = this.phase
        const prevDef = this.activeDef
        this.cancel(now, 'pose_lost')
        transitions.push({
          id: prevDef.id,
          name: prevDef.name,
          phase: this.phase,
          prevPhase: prev,
          progress: 0,
          handLabel: '?',
          timestamp: now,
        })
      }
      return transitions
    }

    const { definition: def, owner } = match

    // Prevent re-firing until cooldown expires and user releases pose
    if (this.cooldowns.isCooling(def.id, now) || !this.cooldowns.isArmed(def.id)) {
      return transitions
    }

    // Conflict resolution: switching active gesture restarts timer cleanly
    if (!this.activeDef || this.activeDef.id !== def.id) {
      const prev = this.phase
      this.activeDef = def
      this.owner = owner
      this.startedAt = now
      this.phase = 'DETECTED'
      this.lastReason = 'detected'
      transitions.push({
        id: def.id,
        name: def.name,
        phase: 'DETECTED',
        prevPhase: prev,
        progress: 0,
        handLabel: owner.handedness,
        timestamp: now,
      })
    } else {
      this.owner = owner
    }

    const elapsed = Math.max(0, now - this.startedAt)

    // Zero-hold informational gestures (e.g., SGP-001 POINTER) stay in DETECTED without executing commands
    if (def.holdDurationMs <= 0 && !def.targetCommand) {
      return transitions
    }

    if (elapsed >= def.holdDurationMs) {
      const prev = this.phase
      this.phase = 'CONFIRMED'
      this.lastConfirmedId = def.id
      this.lastReason = 'confirmed'
      transitions.push({
        id: def.id,
        name: def.name,
        phase: 'CONFIRMED',
        prevPhase: prev,
        progress: 1,
        handLabel: owner.handedness,
        targetCommand: def.targetCommand,
        timestamp: now,
      })

      this.phase = 'EXECUTED'
      this.lastExecutedId = def.id
      this.lastReason = 'executed'
      transitions.push({
        id: def.id,
        name: def.name,
        phase: 'EXECUTED',
        prevPhase: 'CONFIRMED',
        progress: 1,
        handLabel: owner.handedness,
        targetCommand: def.targetCommand,
        timestamp: now,
      })

      if (def.cooldownMs > 0) {
        this.cooldowns.armCooldown(def.id, now, def.cooldownMs)
        this.cooldownId = def.id
        this.phase = 'COOLDOWN'
        this.activeDef = null
        this.owner = null
        this.startedAt = 0
        transitions.push({
          id: def.id,
          name: def.name,
          phase: 'COOLDOWN',
          prevPhase: 'EXECUTED',
          progress: 0,
          handLabel: owner.handedness,
          timestamp: now,
        })
      }
    } else if (elapsed >= Math.min(1000, def.holdDurationMs * 0.2) && this.phase === 'DETECTED') {
      this.phase = 'CHARGING'
      this.lastReason = 'charging'
      transitions.push({
        id: def.id,
        name: def.name,
        phase: 'CHARGING',
        prevPhase: 'DETECTED',
        progress: clamp(elapsed / def.holdDurationMs),
        handLabel: owner.handedness,
        timestamp: now,
      })
    }

    return transitions
  }
}
