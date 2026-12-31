import type { Hand } from '../../../../camera/vision/hands'

/** The hand the camera is surest of. */
export function pickPrimaryHand(hands: readonly Hand[]): Hand | null {
  if (hands.length === 0) return null
  let best = hands[0]
  for (let i = 1; i < hands.length; i++) {
    if (hands[i].score > best.score) best = hands[i]
  }
  return best
}
