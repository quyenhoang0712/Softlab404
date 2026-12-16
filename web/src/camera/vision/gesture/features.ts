import { angle, clamp, dist, type Hand, type Point } from '../hands'
import type { FingerFeature, HandFeatures, HandMotion, MotionDirection } from './types'

function extractLongFinger(hand: Hand, base: number): FingerFeature {
  const [mcp, pip, dip, tip] = hand.p.slice(base, base + 4)
  const pipAngle = angle(mcp, pip, dip)
  const dipAngle = angle(pip, dip, tip)
  const normalizedReach = (dist(tip, hand.p[0]) - dist(pip, hand.p[0])) / Math.max(1e-6, hand.palm)
  return {
    straight: pipAngle > 148 && dipAngle > 140 && normalizedReach > 0.16,
    curled: (pipAngle < 132 || dipAngle < 125) && normalizedReach < 0.15,
    pipAngle,
    dipAngle,
    normalizedReach,
  }
}

function extractThumb(hand: Hand): FingerFeature {
  const p = hand.p
  const pipAngle = angle(p[1], p[2], p[3])
  const dipAngle = angle(p[2], p[3], p[4])
  const normalizedReach = (dist(p[4], p[17]) - dist(p[3], p[17])) / Math.max(1e-6, hand.palm)
  const straight = dipAngle > 140 && dist(p[4], p[5]) > hand.palm * 0.46 && normalizedReach > 0.07
  const curled = dipAngle < 135 || dist(p[4], p[5]) < hand.palm * 0.36
  return { straight, curled, pipAngle, dipAngle, normalizedReach }
}

function computeVisibility(hand: Hand, aspect: number): number {
  if (hand.p.length !== 21) return 0
  let visible = 0
  for (const pt of hand.p) {
    if (
      Number.isFinite(pt.x) &&
      Number.isFinite(pt.y) &&
      pt.x >= -0.02 * aspect &&
      pt.x <= 1.02 * aspect &&
      pt.y >= -0.02 &&
      pt.y <= 1.02
    ) {
      visible++
    }
  }
  return visible / 21
}

function classifyDirection(dx: number, dy: number, speed: number): MotionDirection {
  if (speed < 0.35) return 'stationary'
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left'
  return dy > 0 ? 'down' : 'up'
}

export function extractHandFeatures(
  hand: Hand,
  aspect: number,
  prevCenter?: Point,
  dtMs = 0,
): HandFeatures {
  const palmScale = Math.max(1e-6, hand.palm)
  let dx = 0
  let dy = 0
  let speed = 0
  let poseStability = 1

  if (prevCenter && dtMs > 0 && dtMs <= 500) {
    dx = (hand.center.x - prevCenter.x) / palmScale
    dy = (hand.center.y - prevCenter.y) / palmScale
    const disp = Math.hypot(dx, dy)
    speed = disp / (dtMs / 1000)
    // Stability degrades smoothly only on abrupt rapid hand displacement (> 2.5 palms/sec)
    poseStability = clamp(1 - Math.max(0, speed - 2.0) / 8.0, 0, 1)
  }

  const motion: HandMotion = {
    speed,
    dx,
    dy,
    direction: classifyDirection(dx, dy, speed),
  }

  return {
    hand,
    handedness: hand.label,
    score: hand.score,
    palmScale: hand.palm,
    center: hand.center,
    landmarkVisibility: computeVisibility(hand, aspect),
    fingers: {
      thumb: extractThumb(hand),
      index: extractLongFinger(hand, 5),
      middle: extractLongFinger(hand, 9),
      ring: extractLongFinger(hand, 13),
      pinky: extractLongFinger(hand, 17),
    },
    normalizedTipDistances: {
      thumbToIndex: dist(hand.p[4], hand.p[8]) / palmScale,
      indexToMiddle: dist(hand.p[8], hand.p[12]) / palmScale,
      thumbToPinky: dist(hand.p[4], hand.p[20]) / palmScale,
    },
    motion,
    poseStability,
  }
}

export function isPointerPose(f: HandFeatures): boolean {
  const p = f.hand.p
  const indexReach = dist(p[8], p[0])
  const middleReach = dist(p[12], p[0])
  return (
    f.fingers.index.straight &&
    f.fingers.middle.curled &&
    f.fingers.ring.curled &&
    f.fingers.pinky.curled &&
    indexReach > middleReach + 0.12 * f.palmScale
  )
}

export function isOpenPalmPose(f: HandFeatures): boolean {
  return (
    f.fingers.thumb.straight &&
    f.fingers.index.straight &&
    f.fingers.middle.straight &&
    f.fingers.ring.straight &&
    f.fingers.pinky.straight
  )
}

export class FeatureExtractor {
  private prevByLabel = new Map<string, { center: Point; at: number }>()

  extract(hands: readonly Hand[], aspect: number, now: number): HandFeatures[] {
    const out: HandFeatures[] = []
    const seen = new Set<string>()
    for (const hand of hands) {
      const key = hand.label
      const prev = key !== '?' ? this.prevByLabel.get(key) : undefined
      const dtMs = prev ? Math.max(0, now - prev.at) : 0
      const features = extractHandFeatures(hand, aspect, prev?.center, dtMs)
      out.push(features)
      if (key !== '?') {
        seen.add(key)
        this.prevByLabel.set(key, { center: hand.center, at: now })
      }
    }
    for (const key of Array.from(this.prevByLabel.keys())) {
      if (!seen.has(key)) this.prevByLabel.delete(key)
    }
    return out
  }

  reset(): void {
    this.prevByLabel.clear()
  }
}
