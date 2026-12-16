import { centerOf, clamp, dist, lerp, type Hand } from './hands'

export interface OverlayTrack {
  hand: Hand
  sampledAt: number
  lostAt?: number
}

export function opacityAt(track: OverlayTrack, now: number) {
  const fadeStart = Math.min(track.lostAt ?? Infinity, track.sampledAt + 190)
  return clamp(1 - Math.max(0, now - fadeStart) / 140)
}

// Match palms before filtering joints. Preserves stable hand identity across reordering,
// brief handedness flickers, and crossing paths while avoiding ambiguous swaps.
export function updateOverlay(previous: OverlayTrack[], hands: Hand[], now: number): OverlayTrack[] {
  const candidates = hands.map(hand => previous.filter(track =>
    now - track.sampledAt < 190 &&
    (hand.label === track.hand.label || hand.label === '?' || track.hand.label === '?') &&
    dist(hand.center, track.hand.center) < Math.max(.07, hand.palm * 1.2),
  ).sort((a, b) => {
    const labelPenaltyA = a.hand.label === hand.label ? 0 : hand.palm * 0.2
    const labelPenaltyB = b.hand.label === hand.label ? 0 : hand.palm * 0.2
    return (dist(a.hand.center, hand.center) + labelPenaltyA) - (dist(b.hand.center, hand.center) + labelPenaltyB)
  }))
  const matches = candidates.map((list, index) => {
    if (list.length > 1 && dist(list[1].hand.center, hands[index].center) -
      dist(list[0].hand.center, hands[index].center) < hands[index].palm * .25) return undefined
    return list[0]
  })
  const next: OverlayTrack[] = hands.map((hand, i) => {
    const track = matches[i]
    if (!track || matches.filter(other => other === track).length !== 1) return { hand, sampledAt: now }
    const dt = Math.max(.001, (now - track.sampledAt) / 1000)
    const p = hand.p.map((point, index) => {
      const last = track.hand.p[index]
      const speed = dist(point, last) / (dt * Math.max(.04, hand.palm))
      const cutoff = 2.6 + Math.min(38, 4.5 * speed)
      return lerp(last, point, 1 - Math.exp(-2 * Math.PI * cutoff * dt))
    })
    const stableLabel = hand.label === '?' && track.hand.label !== '?' ? track.hand.label : hand.label
    const width = dist(p[5], p[17])
    const length = dist(p[0], p[9])
    return {
      hand: {
        ...hand,
        label: stableLabel,
        p,
        width,
        palm: Math.max(length, width),
        center: centerOf(p, [0, 5, 9, 13, 17]),
      },
      sampledAt: now,
    }
  })
  for (const track of previous) {
    if (next.length >= 2) break
    if (!candidates.some(list => list.includes(track)) && opacityAt(track, now) > 0)
      next.push({ ...track, lostAt: track.lostAt ?? now })
  }
  return next
}
