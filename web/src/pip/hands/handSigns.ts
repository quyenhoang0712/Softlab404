/**
 * Pure 21-landmark hand sign classifier and multi-frame stabilizer for PIP.
 * No DOM, no React, no Three.js, no real clock: every distance is scaled by palm size
 * and every finger check uses joint angles, so signs survive hand size changes,
 * left/right hands, mirroring, and in-plane rotation up to ~60 degrees.
 */

export interface LandmarkPoint {
  readonly x: number
  readonly y: number
}

export type StaticHandSign = 'rock' | 'paper' | 'scissors' | 'thumbs_up' | 'open_palm' | 'none'
export type HandSign = StaticHandSign | 'waving'
export type RpsSign = 'rock' | 'paper' | 'scissors'

export type FingerState = 'straight' | 'curled' | 'half'

export interface FingerMetrics {
  readonly state: FingerState
  readonly pipAngle: number
  readonly dipAngle: number
  readonly mcpAngle: number
  readonly reach: number
  readonly confidence: number
}

export interface FrameSignResult {
  readonly sign: StaticHandSign
  readonly confidence: number
  readonly palmSize: number
}

export interface HandSignSnapshot {
  /** Steady sign that held across enough frames (or an active wave); 'none' until steady. */
  readonly sign: HandSign
  /** Confidence of the steady sign in [0, 1] (0 when 'none'). */
  readonly confidence: number
  /** Single-frame classification before temporal smoothing. */
  readonly rawSign: StaticHandSign
  readonly rawConfidence: number
  readonly steadyFrames: number
  readonly palmSize: number
}

export interface HandSignOptions {
  /** Horizontal aspect scale to convert normalized [0..1] landmarks to isotropic frame-height units (default 1). */
  aspect?: number
  /** Detector confidence score in [0, 1] (default 1). */
  handScore?: number
}

export interface HandSignTrackerConfig {
  /** Consecutive matching frames required before a static sign counts (default 4). */
  steadyFrames?: number
  /** Minimum single-frame confidence for a static sign to build steadiness (default 0.6). */
  minConfidence?: number
  /** Maximum gap (ms) before tracking history resets (default 450). */
  maxGapMs?: number
  /** Time window (ms) scanned for side-to-side waving (default 1200). */
  waveWindowMs?: number
}

const LONG_FINGER_BASES = [5, 9, 13, 17] as const
const MIN_PALM_SIZE = 1e-4
const MIN_HAND_SCORE = 0.55

function clamp(n: number, lo = 0, hi = 1): number {
  return n < lo ? lo : n > hi ? hi : n
}

function ramp(value: number, lo: number, hi: number): number {
  if (hi <= lo) return value >= hi ? 1 : 0
  return clamp((value - lo) / (hi - lo), 0, 1)
}

function rampInv(value: number, hi: number, lo: number): number {
  return ramp(hi - value, 0, hi - lo)
}

function dist(a: LandmarkPoint, b: LandmarkPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function angleDeg(a: LandmarkPoint, b: LandmarkPoint, c: LandmarkPoint): number {
  const ux = a.x - b.x
  const uy = a.y - b.y
  const vx = c.x - b.x
  const vy = c.y - b.y
  const denom = Math.hypot(ux, uy) * Math.hypot(vx, vy)
  if (denom < 1e-9) return 0
  const cos = clamp((ux * vx + uy * vy) / denom, -1, 1)
  return (Math.acos(cos) * 180) / Math.PI
}

/** Maps a hand sign to an RPS throw. Both flat paper and splayed open palm count as paper. */
export function handSignToRps(sign: HandSign): RpsSign | null {
  if (sign === 'rock' || sign === 'scissors' || sign === 'paper') return sign
  if (sign === 'open_palm') return 'paper'
  return null
}

function scaleLandmarks(raw: readonly LandmarkPoint[], aspect: number): LandmarkPoint[] | null {
  if (raw.length !== 21) return null
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1
  const out = new Array<LandmarkPoint>(21)
  for (let i = 0; i < 21; i++) {
    const pt = raw[i]
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null
    out[i] = safeAspect === 1 ? pt : { x: pt.x * safeAspect, y: pt.y }
  }
  return out
}

function analyzeLongFinger(p: readonly LandmarkPoint[], base: number, palmSize: number): FingerMetrics {
  const wrist = p[0]
  const mcp = p[base]
  const pip = p[base + 1]
  const dip = p[base + 2]
  const tip = p[base + 3]

  const pipAngle = angleDeg(mcp, pip, dip)
  const dipAngle = angleDeg(pip, dip, tip)
  const mcpAngle = angleDeg(wrist, mcp, pip)

  const tipWrist = dist(tip, wrist) / palmSize
  const pipWrist = dist(pip, wrist) / palmSize
  const mcpWrist = dist(mcp, wrist) / palmSize
  const reach = tipWrist - pipWrist
  const tipAboveMcp = tipWrist - mcpWrist

  // Deadzone between straight and curled keeps half-open hands classified as 'half' -> 'none'.
  const isStraight =
    pipAngle >= 152 &&
    dipAngle >= 145 &&
    mcpAngle >= 132 &&
    reach >= 0.16 &&
    tipAboveMcp >= 0.28

  if (isStraight) {
    const conf = Math.min(
      ramp(pipAngle, 146, 172),
      ramp(dipAngle, 140, 170),
      ramp(mcpAngle, 126, 155),
      ramp(reach, 0.14, 0.36),
    )
    return { state: 'straight', pipAngle, dipAngle, mcpAngle, reach, confidence: clamp(0.55 + conf * 0.45) }
  }

  const bent = pipAngle <= 122 || dipAngle <= 116 || (pipAngle <= 134 && dipAngle <= 130)
  const folded = reach <= 0.1 && tipAboveMcp <= 0.30
  const tuckedBehindPip = reach <= -0.02 && tipAboveMcp <= 0.24

  if ((bent && folded) || tuckedBehindPip) {
    const angScore = Math.max(rampInv(pipAngle, 136, 75), rampInv(dipAngle, 130, 75))
    const foldScore = Math.min(rampInv(reach, 0.12, -0.06), rampInv(tipAboveMcp, 0.28, 0.02))
    return {
      state: 'curled',
      pipAngle,
      dipAngle,
      mcpAngle,
      reach,
      confidence: clamp(0.55 + (0.5 * angScore + 0.5 * foldScore) * 0.45),
    }
  }

  return { state: 'half', pipAngle, dipAngle, mcpAngle, reach, confidence: 0 }
}

interface ThumbMetrics {
  readonly straight: boolean
  readonly wideOut: boolean
  readonly mcpAngle: number
  readonly ipAngle: number
  readonly tipToIndexMcp: number
  readonly tipToIndexPip: number
  readonly tipToMiddleMcp: number
  readonly tipToRingMcp: number
  readonly outReach: number
  readonly upwardDot: number
  readonly confidence: number
}

function analyzeThumb(p: readonly LandmarkPoint[], palmSize: number): ThumbMetrics {
  const mcpAngle = angleDeg(p[1], p[2], p[3])
  const ipAngle = angleDeg(p[2], p[3], p[4])
  const tipToIndexMcp = dist(p[4], p[5]) / palmSize
  const tipToIndexPip = dist(p[4], p[6]) / palmSize
  const tipToMiddleMcp = dist(p[4], p[9]) / palmSize
  const tipToRingMcp = dist(p[4], p[13]) / palmSize
  const outReach = (dist(p[4], p[17]) - dist(p[3], p[17])) / palmSize

  // Thumb vector from MCP (2) to TIP (4); -y is up in image coordinates.
  const dx = p[4].x - p[2].x
  const dy = p[4].y - p[2].y
  const len = Math.hypot(dx, dy)
  const upwardDot = len > 1e-6 ? -dy / len : 0

  const straight =
    mcpAngle >= 125 &&
    ipAngle >= 138 &&
    tipToIndexMcp >= 0.42 &&
    outReach >= 0.07

  const wideOut = straight && tipToIndexPip >= 0.40 && tipToMiddleMcp >= 0.58

  const conf = straight
    ? clamp(
        0.55 +
          0.45 *
            Math.min(
              ramp(mcpAngle, 136, 168),
              ramp(ipAngle, 134, 168),
              ramp(tipToIndexMcp, 0.38, 0.65),
              ramp(outReach, 0.05, 0.22),
            ),
      )
    : 0

  return {
    straight,
    wideOut,
    mcpAngle,
    ipAngle,
    tipToIndexMcp,
    tipToIndexPip,
    tipToMiddleMcp,
    tipToRingMcp,
    outReach,
    upwardDot,
    confidence: conf,
  }
}

/**
 * Classifies a single frame of 21 hand landmarks into rock, paper, scissors, thumbs_up,
 * open_palm, or none. Waving requires motion across frames and is detected by HandSignTracker.
 */
export function classifyHandFrame(
  landmarks: readonly LandmarkPoint[],
  options: HandSignOptions = {},
): FrameSignResult {
  const handScore = options.handScore ?? 1
  if (!Number.isFinite(handScore) || handScore < MIN_HAND_SCORE) {
    return { sign: 'none', confidence: 0, palmSize: 0 }
  }

  const p = scaleLandmarks(landmarks, options.aspect ?? 1)
  if (!p) return { sign: 'none', confidence: 0, palmSize: 0 }

  const palmLen = dist(p[0], p[9])
  const palmWid = dist(p[5], p[17])
  const palmSize = Math.max(palmLen, palmWid)
  if (!Number.isFinite(palmSize) || palmSize < MIN_PALM_SIZE) {
    return { sign: 'none', confidence: 0, palmSize: 0 }
  }

  const index = analyzeLongFinger(p, LONG_FINGER_BASES[0], palmSize)
  const middle = analyzeLongFinger(p, LONG_FINGER_BASES[1], palmSize)
  const ring = analyzeLongFinger(p, LONG_FINGER_BASES[2], palmSize)
  const pinky = analyzeLongFinger(p, LONG_FINGER_BASES[3], palmSize)
  const thumb = analyzeThumb(p, palmSize)

  const scoreScale = clamp(handScore, 0.55, 1)

  // 1) All four long fingers curled -> either thumbs_up or rock (never when thumb is ambiguous upward).
  if (
    index.state === 'curled' &&
    middle.state === 'curled' &&
    ring.state === 'curled' &&
    pinky.state === 'curled'
  ) {
    const curlConf = (index.confidence + middle.confidence + ring.confidence + pinky.confidence) / 4

    // Thumbs-up: thumb clearly extended away from fist and pointing upward within ~68 deg of vertical
    // (covers in-plane hand rotations up to 60 deg with margin, while rejecting thumbs-down).
    if (thumb.wideOut && thumb.upwardDot >= 0.37) {
      const upScore = ramp(thumb.upwardDot, 0.35, 0.85)
      const conf = clamp((0.5 * curlConf + 0.35 * thumb.confidence + 0.15 * upScore) * scoreScale)
      return { sign: 'thumbs_up', confidence: conf, palmSize }
    }

    // Rock: closed fist with thumb folded/tucked near the palm or fingers (not sticking out).
    if (!thumb.wideOut) {
      const tuckBonus = thumb.tipToIndexPip < 0.45 || thumb.ipAngle < 145 ? 1 : 0.85
      const conf = clamp(curlConf * tuckBonus * scoreScale)
      return { sign: 'rock', confidence: conf, palmSize }
    }

    // Fist with thumb stuck out downward or horizontally: unsure rather than mis-calling rock/thumbs_up.
    return { sign: 'none', confidence: 0, palmSize }
  }

  // 2) Scissors: index & middle straight and parted, ring & pinky curled, thumb not wide out like "3".
  if (
    index.state === 'straight' &&
    middle.state === 'straight' &&
    ring.state === 'curled' &&
    pinky.state === 'curled'
  ) {
    const vSpread = dist(p[8], p[12]) / palmSize
    const thumbIndexDist = dist(p[4], p[8]) / palmSize
    const thumbWideLikeThree =
      thumb.straight &&
      thumb.tipToIndexMcp >= 0.56 &&
      thumb.outReach >= 0.14 &&
      thumb.tipToRingMcp >= 0.72

    if (vSpread >= 0.12 && thumbIndexDist >= 0.28 && !thumbWideLikeThree) {
      const fingerConf = (index.confidence + middle.confidence + ring.confidence + pinky.confidence) / 4
      const spreadScore = ramp(vSpread, 0.10, 0.35)
      const conf = clamp((0.8 * fingerConf + 0.2 * spreadScore) * scoreScale)
      return { sign: 'scissors', confidence: conf, palmSize }
    }
    return { sign: 'none', confidence: 0, palmSize }
  }

  // 3) All four long fingers straight -> open_palm (5 fingers splayed) or paper (fingers parallel/together).
  if (
    index.state === 'straight' &&
    middle.state === 'straight' &&
    ring.state === 'straight' &&
    pinky.state === 'straight'
  ) {
    const fingerConf = (index.confidence + middle.confidence + ring.confidence + pinky.confidence) / 4
    const knuckleSpan = Math.max(1e-6, palmWid)
    const tipSpan = dist(p[8], p[20])
    const splayRatio = tipSpan / knuckleSpan
    const avgGap =
      (dist(p[8], p[12]) + dist(p[12], p[16]) + dist(p[16], p[20])) / (3 * knuckleSpan)

    if (thumb.straight && (splayRatio >= 1.24 || avgGap >= 0.42)) {
      const splayScore = clamp(Math.max(ramp(splayRatio, 1.18, 1.55), ramp(avgGap, 0.38, 0.58)))
      const conf = clamp((0.65 * fingerConf + 0.2 * thumb.confidence + 0.15 * splayScore) * scoreScale)
      return { sign: 'open_palm', confidence: conf, palmSize }
    }

    const conf = clamp(fingerConf * scoreScale)
    return { sign: 'paper', confidence: conf, palmSize }
  }

  return { sign: 'none', confidence: 0, palmSize }
}

interface WaveSample {
  t: number
  openHand: boolean
  waveX: number
  waveY: number
  upX: number
  upY: number
  palmSize: number
}

const MAX_WAVE_SAMPLES = 48
const WAVE_MIN_SWING_PALMS = 0.22
const WAVE_MIN_SPAN_PALMS = 0.34
const WAVE_MIN_PATH_PALMS = 0.9
const WAVE_MIN_DURATION_MS = 260

/**
 * Multi-frame hand sign tracker: requires static signs to stay steady over several frames
 * before reporting them, and detects side-to-side waving of an open palm over ~1 second.
 */
export class HandSignTracker {
  private readonly steadyFramesRequired: number
  private readonly minConfidence: number
  private readonly maxGapMs: number
  private readonly waveWindowMs: number

  private lastObservedAt = -Infinity
  private streakSign: StaticHandSign = 'none'
  private streakCount = 0
  private streakConfSum = 0
  private waveSamples: WaveSample[] = []

  constructor(config: HandSignTrackerConfig = {}) {
    this.steadyFramesRequired = Math.max(1, Math.round(config.steadyFrames ?? 4))
    this.minConfidence = clamp(config.minConfidence ?? 0.6, 0.1, 0.99)
    this.maxGapMs = Math.max(100, config.maxGapMs ?? 450)
    this.waveWindowMs = Math.max(500, config.waveWindowMs ?? 1200)
  }

  reset(): void {
    this.lastObservedAt = -Infinity
    this.streakSign = 'none'
    this.streakCount = 0
    this.streakConfSum = 0
    this.waveSamples.length = 0
  }

  observe(
    landmarks: readonly LandmarkPoint[] | null,
    nowMs: number,
    options: HandSignOptions = {},
  ): HandSignSnapshot {
    if (!Number.isFinite(nowMs)) {
      return { sign: 'none', confidence: 0, rawSign: 'none', rawConfidence: 0, steadyFrames: 0, palmSize: 0 }
    }

    if (nowMs - this.lastObservedAt > this.maxGapMs || nowMs < this.lastObservedAt) {
      this.reset()
    }
    this.lastObservedAt = nowMs

    if (!landmarks) {
      this.streakSign = 'none'
      this.streakCount = 0
      this.streakConfSum = 0
      this.pruneWave(nowMs)
      return { sign: 'none', confidence: 0, rawSign: 'none', rawConfidence: 0, steadyFrames: 0, palmSize: 0 }
    }

    const frame = classifyHandFrame(landmarks, options)

    // Record palm motion sample for waving detection (open_palm or paper both count as an open hand).
    const scaled = scaleLandmarks(landmarks, options.aspect ?? 1)
    if (scaled && frame.palmSize >= MIN_PALM_SIZE) {
      const palmCx = (scaled[0].x + scaled[5].x + scaled[9].x + scaled[13].x + scaled[17].x) / 5
      const palmCy = (scaled[0].y + scaled[5].y + scaled[9].y + scaled[13].y + scaled[17].y) / 5
      // Blend palm center with middle fingertip so both wrist-pivot and forearm-translation waves register clearly.
      const waveX = palmCx * 0.35 + scaled[12].x * 0.65
      const waveY = palmCy * 0.35 + scaled[12].y * 0.65
      const ux = scaled[9].x - scaled[0].x
      const uy = scaled[9].y - scaled[0].y
      const uLen = Math.hypot(ux, uy) || 1
      const openHand = (frame.sign === 'open_palm' || frame.sign === 'paper') && frame.confidence >= this.minConfidence

      this.waveSamples.push({
        t: nowMs,
        openHand,
        waveX,
        waveY,
        upX: ux / uLen,
        upY: uy / uLen,
        palmSize: frame.palmSize,
      })
      if (this.waveSamples.length > MAX_WAVE_SAMPLES) {
        this.waveSamples.shift()
      }
    }
    this.pruneWave(nowMs)

    if (frame.sign !== 'none' && frame.confidence >= this.minConfidence) {
      if (frame.sign === this.streakSign) {
        this.streakCount++
        this.streakConfSum += frame.confidence
      } else {
        this.streakSign = frame.sign
        this.streakCount = 1
        this.streakConfSum = frame.confidence
      }
    } else {
      this.streakSign = 'none'
      this.streakCount = 0
      this.streakConfSum = 0
    }

    // Waving overrides open_palm/paper while the open hand is oscillating side-to-side.
    if (frame.sign === 'open_palm' || frame.sign === 'paper') {
      const waveConf = this.detectWave()
      if (waveConf > 0) {
        return {
          sign: 'waving',
          confidence: waveConf,
          rawSign: frame.sign,
          rawConfidence: frame.confidence,
          steadyFrames: this.streakCount,
          palmSize: frame.palmSize,
        }
      }
    }

    const steady = this.streakSign !== 'none' && this.streakCount >= this.steadyFramesRequired
    return {
      sign: steady ? this.streakSign : 'none',
      confidence: steady ? clamp(this.streakConfSum / this.streakCount) : 0,
      rawSign: frame.sign,
      rawConfidence: frame.confidence,
      steadyFrames: this.streakCount,
      palmSize: frame.palmSize,
    }
  }

  private pruneWave(nowMs: number): void {
    const cutoff = nowMs - this.waveWindowMs
    while (this.waveSamples.length > 0 && this.waveSamples[0].t < cutoff) {
      this.waveSamples.shift()
    }
  }

  private detectWave(): number {
    const samples = this.waveSamples
    if (samples.length < 6) return 0

    let openCount = 0
    let meanUpX = 0
    let meanUpY = 0
    let meanPalm = 0
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i]
      if (!s.openHand) continue
      openCount++
      meanUpX += s.upX
      meanUpY += s.upY
      meanPalm += s.palmSize
    }
    if (openCount < 6 || openCount / samples.length < 0.65) return 0

    const firstOpen = samples.find(s => s.openHand)
    const lastOpen = samples[samples.length - 1]
    if (!firstOpen || !lastOpen.openHand) return 0
    if (lastOpen.t - firstOpen.t < WAVE_MIN_DURATION_MS) return 0

    const avgPalm = meanPalm / openCount
    if (avgPalm < MIN_PALM_SIZE) return 0

    const upLen = Math.hypot(meanUpX, meanUpY)
    if (upLen < 1e-6) return 0
    const upX = meanUpX / upLen
    const upY = meanUpY / upLen
    // Lateral axis perpendicular to mean palm orientation: works under mirroring and ~60 deg tilt.
    const latX = -upY
    const latY = upX

    let minLat = Infinity
    let maxLat = -Infinity
    let minUp = Infinity
    let maxUp = -Infinity
    let latPath = 0
    let prevLat = 0
    let hasPrev = false

    // Hysteresis peak/trough counter to ignore small hand jitter.
    let dir: -1 | 0 | 1 = 0
    let extreme = 0
    let reversals = 0

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i]
      if (!s.openHand) continue
      const lat = (s.waveX * latX + s.waveY * latY) / avgPalm
      const up = (s.waveX * upX + s.waveY * upY) / avgPalm

      if (lat < minLat) minLat = lat
      if (lat > maxLat) maxLat = lat
      if (up < minUp) minUp = up
      if (up > maxUp) maxUp = up

      if (!hasPrev) {
        hasPrev = true
        prevLat = lat
        extreme = lat
        continue
      }

      latPath += Math.abs(lat - prevLat)
      prevLat = lat

      if (dir === 0) {
        if (lat - extreme >= WAVE_MIN_SWING_PALMS) {
          dir = 1
          extreme = lat
        } else if (extreme - lat >= WAVE_MIN_SWING_PALMS) {
          dir = -1
          extreme = lat
        }
      } else if (dir === 1) {
        if (lat > extreme) {
          extreme = lat
        } else if (extreme - lat >= WAVE_MIN_SWING_PALMS) {
          reversals++
          dir = -1
          extreme = lat
        }
      } else {
        if (lat < extreme) {
          extreme = lat
        } else if (lat - extreme >= WAVE_MIN_SWING_PALMS) {
          reversals++
          dir = 1
          extreme = lat
        }
      }
    }

    const spanLat = maxLat - minLat
    const spanUp = maxUp - minUp

    if (
      reversals < 2 ||
      spanLat < WAVE_MIN_SPAN_PALMS ||
      latPath < WAVE_MIN_PATH_PALMS ||
      spanLat < spanUp * 1.1
    ) {
      return 0
    }

    const revScore = clamp((reversals - 1) / 3)
    const ampScore = ramp(spanLat, WAVE_MIN_SPAN_PALMS, 1.0)
    return clamp(0.68 + 0.16 * revScore + 0.14 * ampScore, 0, 0.98)
  }
}

export function createHandSignTracker(config?: HandSignTrackerConfig): HandSignTracker {
  return new HandSignTracker(config)
}
