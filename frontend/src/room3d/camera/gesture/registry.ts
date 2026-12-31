import { isPointerPose } from './features'
import { isPinchPoseCandidate, PINCH_CONFIRM_MS } from './pinch'
import type { GestureDefinition, GestureId } from './types'

export class GestureRegistry {
  private definitions = new Map<GestureId, GestureDefinition>()

  register(def: GestureDefinition): () => void {
    this.definitions.set(def.id, def)
    return () => {
      if (this.definitions.get(def.id) === def) {
        this.definitions.delete(def.id)
      }
    }
  }

  get(id: GestureId): GestureDefinition | undefined {
    return this.definitions.get(id)
  }

  list(): readonly GestureDefinition[] {
    return Array.from(this.definitions.values()).sort((a, b) => b.priority - a.priority)
  }

  listEnabled(): readonly GestureDefinition[] {
    return this.list().filter(d => d.enabled)
  }

  clear(): void {
    this.definitions.clear()
  }
}

export function createDefaultGestureRegistry(): GestureRegistry {
  const registry = new GestureRegistry()

  // SGP-001 POINTER: detects extended index finger, highlights index & dims other fingers to 15%.
  registry.register({
    id: 'SGP-001',
    name: 'POINTER',
    enabled: true,
    requiredHands: 1,
    requiredPose: hands => hands.find(h => isPointerPose(h) && !isPinchPoseCandidate(h.hand)) ?? null,
    holdDurationMs: 0,
    confidenceThreshold: 0.6,
    cooldownMs: 0,
    maxGapMs: 350,
    priority: 10,
  })

  // SGP-004 PINCH: thumb tip (4) + index tip (8) contact normalized by palm width (5-17).
  // Takes priority over SGP-001 POINTER on the same hand; tracked independently per hand.
  registry.register({
    id: 'SGP-004',
    name: 'PINCH',
    enabled: true,
    requiredHands: 1,
    requiredPose: hands => hands.find(h => isPinchPoseCandidate(h.hand)) ?? null,
    holdDurationMs: PINCH_CONFIRM_MS,
    confidenceThreshold: 0.6,
    cooldownMs: 0,
    maxGapMs: 260,
    priority: 40,
  })

  // SGP-005 DUAL_PINCH: simultaneous pinch on both Left and Right hands with independent anchors.
  registry.register({
    id: 'SGP-005',
    name: 'DUAL_PINCH',
    enabled: true,
    requiredHands: 2,
    requiredPose: hands => {
      const left = hands.find(h => h.handedness === 'Left' && isPinchPoseCandidate(h.hand))
      const right = hands.find(h => h.handedness === 'Right' && isPinchPoseCandidate(h.hand))
      return left && right ? left : null
    },
    holdDurationMs: PINCH_CONFIRM_MS,
    confidenceThreshold: 0.6,
    cooldownMs: 0,
    maxGapMs: 260,
    priority: 60,
  })

  // SGP-006 ELECTRIC_LINK: activates when both DUAL_PINCH anchors touch; stays linked as anchors separate.
  registry.register({
    id: 'SGP-006',
    name: 'ELECTRIC_LINK',
    enabled: true,
    requiredHands: 2,
    requiredPose: hands => {
      const left = hands.find(h => h.handedness === 'Left' && isPinchPoseCandidate(h.hand))
      const right = hands.find(h => h.handedness === 'Right' && isPinchPoseCandidate(h.hand))
      return left && right ? left : null
    },
    holdDurationMs: PINCH_CONFIRM_MS,
    confidenceThreshold: 0.6,
    cooldownMs: 0,
    maxGapMs: 260,
    priority: 70,
  })

  // SGP-003 HELLO: reserved for Phase 07 (disabled in current phase).
  registry.register({
    id: 'SGP-003',
    name: 'HELLO',
    enabled: false,
    requiredHands: 1,
    requiredPose: () => null,
    holdDurationMs: 600,
    confidenceThreshold: 0.65,
    cooldownMs: 1200,
    maxGapMs: 350,
    priority: 50,
  })

  return registry
}
