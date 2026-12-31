import { dist } from '../hands'
import type { GestureRegistry } from './registry'
import type { GestureDefinition, HandFeatures } from './types'
import { validateGestureCandidate } from './validator'

export interface RecognizedMatch {
  readonly definition: GestureDefinition
  readonly owner: HandFeatures
}

export class GestureRecognizer {
  private readonly registry: GestureRegistry

  constructor(registry: GestureRegistry) {
    this.registry = registry
  }

  recognize(
    hands: readonly HandFeatures[],
    locked?: { id: string; owner: HandFeatures },
  ): RecognizedMatch | null {
    const enabled = this.registry.listEnabled()
    let best: RecognizedMatch | null = null

    for (const def of enabled) {
      let candidate: HandFeatures | null = null
      if (locked && locked.id === def.id) {
        const sameOwner = hands.filter(
          h =>
            h.handedness === locked.owner.handedness &&
            dist(h.center, locked.owner.center) < Math.max(0.09, locked.owner.palmScale * 1.4),
        )
        candidate = sameOwner.length === 1 ? def.requiredPose(sameOwner) : null
      } else {
        candidate = def.requiredPose(hands)
      }

      const check = validateGestureCandidate(def, hands, candidate)
      if (!check.valid || !candidate) continue

      // Definitions are already sorted by descending priority; first valid match wins deterministically.
      best = { definition: def, owner: candidate }
      break
    }

    return best
  }
}
