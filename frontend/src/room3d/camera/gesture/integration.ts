import { softlabCore, type CoreEngine } from '../../../shared/core'
import { type Hand } from '../hands'
import { ElectricLinkController, type ElectricLinkRenderState, type ElectricLinkTransition } from './electricLink'
import { FeatureExtractor, isPointerPose } from './features'
import { isPinchPoseCandidate, PinchTracker, type DualPinchMetrics, type DualPinchPhase, type DualPinchTransition, type PinchAnchor, type PinchEndReason, type PinchTransition } from './pinch'
import { createDefaultGestureRegistry, type GestureRegistry } from './registry'
import { GestureStateMachine } from './stateMachine'
import type { GestureCommandTarget, GestureSnapshot } from './types'

export class GestureProtocolRuntime {
  readonly registry: GestureRegistry
  readonly extractor = new FeatureExtractor()
  readonly machine: GestureStateMachine
  readonly pinch = new PinchTracker()
  readonly electricLink = new ElectricLinkController()
  private readonly core: CoreEngine
  private readonly onCommand?: (target: GestureCommandTarget, now: number) => void
  private activeGesture: string | null = null
  private pointerHands = new Set<'Left' | 'Right'>()
  private pointerCandidateSince = new Map<'Left' | 'Right', number>()
  private pointerLastSeen = new Map<'Left' | 'Right', number>()

  /**
   * `onCommand` runs when a gesture that names a `targetCommand` is held to completion. No built-in
   * gesture names one yet, so the room passes nothing.
   */
  constructor(options?: { core?: CoreEngine; registry?: GestureRegistry; onCommand?: (target: GestureCommandTarget, now: number) => void }) {
    this.core = options?.core ?? softlabCore
    this.onCommand = options?.onCommand
    this.registry = options?.registry ?? createDefaultGestureRegistry()
    this.machine = new GestureStateMachine(this.registry)
  }

  private emitPinchTransitions(transitions: readonly PinchTransition[]) {
    for (const tr of transitions) {
      if (tr.kind === 'started') {
        this.core.events.emit(
          'gesture.pinch.started',
          'vision',
          {
            gestureId: 'SGP-004',
            handLabel: tr.handLabel,
            normalizedDistance: tr.normalizedDistance,
          },
          { dedupeKey: `pinch:start:${tr.handLabel}`, dedupeWindowMs: 120, timestamp: tr.timestamp },
        )
        this.activeGesture = 'SGP-004'
      } else {
        this.core.events.emit(
          'gesture.pinch.ended',
          'vision',
          {
            gestureId: 'SGP-004',
            handLabel: tr.handLabel,
            reason: tr.reason ?? 'released',
            durationMs: tr.durationMs ?? 0,
          },
          { dedupeKey: `pinch:end:${tr.handLabel}`, dedupeWindowMs: 120, timestamp: tr.timestamp },
        )
        if (this.pinch.getActiveAnchors().length === 0 && (this.activeGesture === 'SGP-004' || this.activeGesture === 'SGP-005')) {
          this.activeGesture = null
        }
      }
    }
  }

  private emitDualPinchTransitions(transitions: readonly DualPinchTransition[]) {
    for (const tr of transitions) {
      if (tr.kind === 'started') {
        this.core.events.emit(
          'gesture.dualPinch.started',
          'vision',
          { gestureId: 'SGP-005', hands: ['Left', 'Right'] },
          { dedupeKey: 'dualPinch:start', dedupeWindowMs: 120, timestamp: tr.timestamp },
        )
        this.activeGesture = 'SGP-005'
      } else {
        this.core.events.emit(
          'gesture.dualPinch.ended',
          'vision',
          {
            gestureId: 'SGP-005',
            reason: tr.reason ?? 'released',
            remainingHand: tr.remainingHand,
            durationMs: tr.durationMs ?? 0,
          },
          { dedupeKey: 'dualPinch:end', dedupeWindowMs: 120, timestamp: tr.timestamp },
        )
        this.activeGesture = tr.remainingHand ? 'SGP-004' : null
      }
    }
  }

  private emitElectricLinkTransition(tr: ElectricLinkTransition | null) {
    if (!tr) return
    if (tr.kind === 'started') {
      this.core.events.emit(
        'gesture.electricLink.started',
        'vision',
        { gestureId: 'SGP-006' },
        { dedupeKey: 'electricLink:start', dedupeWindowMs: 120, timestamp: tr.timestamp },
      )
      this.activeGesture = 'SGP-006'
    } else {
      this.core.events.emit(
        'gesture.electricLink.ended',
        'vision',
        { gestureId: 'SGP-006', reason: tr.reason ?? 'released', durationMs: tr.durationMs ?? 0 },
        { dedupeKey: 'electricLink:end', dedupeWindowMs: 120, timestamp: tr.timestamp },
      )
      const remaining = this.pinch.getActiveAnchors()
      this.activeGesture = remaining.length === 2 ? 'SGP-005' : remaining.length === 1 ? 'SGP-004' : null
    }
  }

  observe(hands: readonly Hand[], aspect: number, now: number): GestureSnapshot {
    // 1) Independent per-hand SGP-004 PINCH, SGP-005 DUAL_PINCH & SGP-006 ELECTRIC_LINK tracking
    const pinchTransitions = this.pinch.observe(hands, now)
    this.emitPinchTransitions(pinchTransitions)
    const dualTransitions = this.pinch.consumeDualTransitions()
    this.emitDualPinchTransitions(dualTransitions)
    const dualMetrics = this.pinch.getDualPinchMetrics()
    const avgPalmWidth = hands.length
      ? hands.reduce((sum, h) => sum + h.width, 0) / hands.length
      : 0.1
    const endReason = dualTransitions.find(t => t.kind === 'ended')?.reason ?? pinchTransitions.find(t => t.kind === 'ended')?.reason ?? 'released'
    this.emitElectricLinkTransition(this.electricLink.observe(dualMetrics, avgPalmWidth, now, endReason))

    // 2) General Gesture State Machine (SGP-001 POINTER / future SGP-003 HELLO)
    const features = this.extractor.extract(hands, aspect, now)
    const transitions = this.machine.update(features, now)
    const snap = this.machine.getSnapshot(now)

    // Track SGP-001 POINTER independently per hand with brief anti-flicker hysteresis,
    // yielding immediately to SGP-004 PINCH on the same hand.
    const seenPointer = new Set<'Left' | 'Right'>()
    for (const f of features) {
      if (f.handedness === '?') continue
      const label = f.handedness
      const pinching = this.pinch.isPinching(label) || isPinchPoseCandidate(f.hand)
      if (!pinching && f.score >= 0.6 && isPointerPose(f)) {
        seenPointer.add(label)
        this.pointerLastSeen.set(label, now)
        const since = this.pointerCandidateSince.get(label) ?? now
        this.pointerCandidateSince.set(label, since)
        const crisp = f.score >= 0.85 && f.poseStability >= 0.9
        if (crisp || now - since >= 60 || this.pointerHands.has(label)) {
          this.pointerHands.add(label)
        }
      } else {
        this.pointerCandidateSince.delete(label)
        // Explicit non-pointer pose or active pinch clears Pointer immediately; grace only covers brief unseen gaps.
        this.pointerHands.delete(label)
        this.pointerLastSeen.delete(label)
      }
    }
    for (const label of Array.from(this.pointerHands)) {
      if (seenPointer.has(label)) continue
      const last = this.pointerLastSeen.get(label) ?? 0
      if (this.pinch.isPinching(label) || now - last > 110) {
        this.pointerHands.delete(label)
        this.pointerLastSeen.delete(label)
      }
    }

    for (const tr of transitions) {
      if (tr.id === 'SGP-004' || tr.id === 'SGP-005' || tr.id === 'SGP-006') continue // SGP-004/005/006 emit dedicated lifecycle events only
      const detected = this.core.events.emit(
        'gesture.detected',
        'vision',
        {
          gestureId: tr.id,
          gestureName: tr.name,
          handLabel: tr.handLabel,
          phase: tr.phase,
          progress: tr.progress,
        },
        { dedupeKey: `gesture:${tr.id}:${tr.phase}`, dedupeWindowMs: 200, timestamp: now },
      )
      if (detected) this.activeGesture = tr.phase === 'IDLE' ? null : tr.id
      if (tr.phase === 'EXECUTED' && tr.targetCommand) this.onCommand?.(tr.targetCommand, now)
    }

    return snap
  }

  /** The gesture currently held ('SGP-001'…'SGP-006'), or null. For diagnostics and tests. */
  getActiveGesture(): string | null {
    return this.activeGesture
  }

  /** Returns the active Pinch Anchor for a hand (local to Vision Engine only). */
  getPinchAnchor(hand: Hand): PinchAnchor | null {
    return this.pinch.getAnchor(hand.label)
  }

  /** Returns local geometry (distance, midpoint, angle) when SGP-005 DUAL_PINCH is active. */
  getDualPinchMetrics(): DualPinchMetrics | null {
    return this.pinch.getDualPinchMetrics()
  }

  getDualPinchPhase(): DualPinchPhase {
    return this.pinch.getDualPhase()
  }

  /** Returns local render state for SGP-006 ELECTRIC_LINK (null when IDLE). */
  getElectricLinkRenderState(now: number): ElectricLinkRenderState | null {
    return this.electricLink.getRenderState(now)
  }

  /** Returns true when SGP-001 POINTER is active on the given hand and NOT overridden by PINCH. */
  isPointerHand(hand: Hand): boolean {
    if (hand.label === '?' || this.pinch.isPinching(hand.label)) return false
    return this.pointerHands.has(hand.label)
  }

  tick(now: number): void {
    const pinchTransitions = this.pinch.tick(now)
    this.emitPinchTransitions(pinchTransitions)
    const dualTransitions = this.pinch.consumeDualTransitions()
    this.emitDualPinchTransitions(dualTransitions)
    const dualMetrics = this.pinch.getDualPinchMetrics()
    if (!dualMetrics) {
      this.emitElectricLinkTransition(this.electricLink.observe(null, 0.1, now, 'tracking_loss'))
    } else {
      this.electricLink.tick(now)
    }
    this.machine.tick(now)
    if (this.machine.getPhase() === 'IDLE') this.pointerHands.clear()
  }

  cancel(now: number, reason = 'cancelled'): void {
    this.emitPinchTransitions(this.pinch.reset(now, 'reset'))
    this.emitDualPinchTransitions(this.pinch.consumeDualTransitions())
    this.emitElectricLinkTransition(this.electricLink.reset(now, 'reset'))
    this.machine.cancel(now, reason)
    this.pointerHands.clear()
    this.pointerCandidateSince.clear()
    this.pointerLastSeen.clear()
  }

  getSnapshot(now: number): GestureSnapshot {
    const link = this.electricLink.getRenderState(now)
    if (link && link.phase === 'LINKED') {
      return {
        activeId: 'SGP-006',
        activeName: 'ELECTRIC_LINK',
        phase: 'EXECUTED',
        progress: 1,
        elapsedMs: Math.max(0, now - link.activeSince),
        handLabel: 'Left',
        cooldownRemainingMs: 0,
        lastConfirmedId: 'SGP-006',
        lastExecutedId: 'SGP-006',
        lastReason: 'electric_link_active',
      }
    }
    const dual = this.pinch.getDualPinchMetrics()
    if (dual) {
      return {
        activeId: 'SGP-005',
        activeName: 'DUAL_PINCH',
        phase: 'EXECUTED',
        progress: 1,
        elapsedMs: Math.max(0, now - dual.activeSince),
        handLabel: 'Left',
        cooldownRemainingMs: 0,
        lastConfirmedId: 'SGP-005',
        lastExecutedId: 'SGP-005',
        lastReason: 'dual_pinch_active',
      }
    }
    const activePinches = this.pinch.getActiveAnchors()
    if (activePinches.length > 0) {
      const primary = activePinches[0]
      return {
        activeId: 'SGP-004',
        activeName: 'PINCH',
        phase: 'EXECUTED',
        progress: 1,
        elapsedMs: Math.max(0, now - primary.activeSince),
        handLabel: primary.handLabel,
        cooldownRemainingMs: 0,
        lastConfirmedId: 'SGP-004',
        lastExecutedId: 'SGP-004',
        lastReason: 'pinch_active',
      }
    }
    return this.machine.getSnapshot(now)
  }

  reset(now = Date.now(), reason: PinchEndReason = 'reset'): void {
    this.emitPinchTransitions(this.pinch.reset(now, reason))
    this.emitDualPinchTransitions(this.pinch.consumeDualTransitions())
    this.emitElectricLinkTransition(this.electricLink.reset(now, reason))
    this.pointerHands.clear()
    this.pointerCandidateSince.clear()
    this.pointerLastSeen.clear()
    this.extractor.reset()
    this.machine.reset()
    this.activeGesture = null
  }
}
