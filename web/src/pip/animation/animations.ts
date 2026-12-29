import { PIP_ANIMATION_IDS, type PipAnimationId, type PipPose } from '../types'
import { createNeutralPose, withPose } from './pose'
import { clamp, easeInOutSine, easeOutCubic } from './spring'

export interface PipAnimationContext {
  /** Elapsed time inside the current animation in seconds */
  t: number
  /** Normalized progress 0..1 for finite animations, or looping phase 0..1 */
  p: number
  /** Normalized cursor gaze X in [-1, 1] */
  gazeX: number
  /** Normalized cursor gaze Y in [-1, 1] */
  gazeY: number
}

export interface PipAnimationSpec {
  id: PipAnimationId
  category: 'ambient' | 'motion' | 'social' | 'emotion' | 'rest' | 'ml' | 'fx'
  durationSec: number
  loop: boolean
  nextState?: PipAnimationId
  /** Evaluate target pose at time t; spring solver smooths transitions between poses. */
  evaluate: (ctx: PipAnimationContext) => PipPose
}

const tau = Math.PI * 2

function smooth(k: number): number {
  const c = clamp(k, 0, 1)
  return c * c * (3 - 2 * c)
}

function smoother(k: number): number {
  const c = clamp(k, 0, 1)
  return c * c * c * (c * (c * 6 - 15) + 10)
}

/** Asymmetric 0 -> 1 -> 0 bump rising across [a, peak] and falling across [peak, b]. */
function pulse(x: number, a: number, peak: number, b: number): number {
  if (x <= a || x >= b) return 0
  return x <= peak ? smooth((x - a) / (peak - a)) : smooth((b - x) / (b - peak))
}

/** Smooth 0 -> 1 -> 0 window across [a, b] with independent fade-in and fade-out spans. */
function win(x: number, a: number, b: number, inSpan: number, outSpan: number): number {
  if (x <= a || x >= b) return 0
  return smooth((x - a) / inSpan) * smooth((b - x) / outSpan)
}

function ramp(x: number, a: number, b: number): number {
  return smooth((x - a) / (b - a))
}

// 6 held mechanical poses for 2D robot_dance:
// [bodyX, bodyY, bodyRotate, leftEarRotate, rightEarRotate, leftFootY, rightFootY, eyeX, eyeSquint]
const ROBOT_2D_POSES: readonly (readonly [number, number, number, number, number, number, number, number, number])[] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [-3.5, -1.5, -10, 96, 36, -1.5, 0, -4.2, 0.12],
  [3.5, -1.5, 10, -36, -96, 0, -1.5, 4.2, 0.12],
  [0, 4.8, 0, 74, -74, 0, 0, 0, 0.05],
  [4.5, -2.5, -13, -24, -112, -5.5, 0, -3.4, 0.18],
  [-4.5, -2.5, 13, 112, 24, 0, -5.5, 3.4, 0.18],
  [0, -4.5, 0, 116, -116, -2.5, -2.5, 0, 0.52],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
]

export const PIP_ANIMATIONS: Record<PipAnimationId, PipAnimationSpec> = {
  // 1. Idle — organic non-metronomic sway + asymmetric ear lag + subtle micro-saccade
  idle: {
    id: 'idle',
    category: 'ambient',
    durationSec: 6.2,
    loop: true,
    evaluate: ({ t, gazeX, gazeY }) => {
      const breath = Math.sin(t * 1.65) + 0.25 * Math.sin(t * 3.3 + 0.6)
      const sway = Math.sin(t * 0.87) * 0.75 + Math.sin(t * 1.91 + 1.1) * 0.25
      const earLagL = Math.sin(t * 0.87 - 0.45) * 4.2
      const earLagR = Math.sin(t * 0.87 - 0.25) * 3.8
      const microSaccade = Math.abs(gazeX) < 0.08 ? Math.sin(t * 0.63) * 0.9 : 0
      return withPose({
        bodyY: breath * 1.15,
        bodyRotate: sway * 1.45,
        bodyScaleX: 1 - breath * 0.011,
        bodyScaleY: 1 + breath * 0.015,
        leftEarRotate: -2.5 + earLagL,
        rightEarRotate: 2.5 + earLagR,
        leftEarY: breath * 0.45,
        rightEarY: breath * 0.45,
        leftEyeX: gazeX * 2.5 + microSaccade,
        leftEyeY: gazeY * 1.9,
        rightEyeX: gazeX * 2.5 + microSaccade,
        rightEyeY: gazeY * 1.9,
      })
    },
  },

  // 2. Breathing — asymmetric inhale/exhale curve with delayed ear follow-through
  breathing: {
    id: 'breathing',
    category: 'ambient',
    durationSec: 3.8,
    loop: true,
    evaluate: ({ t }) => {
      const phase = (t / 3.8) * tau - Math.PI / 2
      const raw = Math.sin(phase) + 0.22 * Math.sin(phase * 2 - 0.4)
      const wave = clamp((raw + 1.15) / 2.3, 0, 1)
      const earWave = clamp((Math.sin(phase - 0.35) + 1) / 2, 0, 1)
      return withPose({
        bodyY: -wave * 2.6,
        bodyScaleX: 1 - wave * 0.034,
        bodyScaleY: 1 + wave * 0.044,
        leftEarY: -earWave * 1.8,
        rightEarY: -earWave * 1.8,
        leftEarRotate: -earWave * 7.5,
        rightEarRotate: earWave * 7.5,
        leftEyeY: -wave * 0.9,
        rightEyeY: -wave * 0.9,
      })
    },
  },

  // 3. Blinking
  blinking: {
    id: 'blinking',
    category: 'ambient',
    durationSec: 0.34,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const shut = p < 0.45 ? easeOutCubic(p / 0.45) : 1 - easeOutCubic((p - 0.45) / 0.55)
      const eyeScaleY = Math.max(0.08, 1 - shut * 0.92)
      return withPose({
        bodyY: shut * 0.7,
        leftEyeScaleY: eyeScaleY,
        rightEyeScaleY: eyeScaleY,
        leftEyeScaleX: 1 + shut * 0.14,
        rightEyeScaleX: 1 + shut * 0.14,
        leftEarRotate: -shut * 3,
        rightEarRotate: shut * 3,
      })
    },
  },

  // 4. Double Blink
  double_blink: {
    id: 'double_blink',
    category: 'ambient',
    durationSec: 0.68,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const blink1 = p < 0.38 ? Math.sin((p / 0.38) * Math.PI) : 0
      const blink2 = p > 0.52 && p < 0.92 ? Math.sin(((p - 0.52) / 0.4) * Math.PI) : 0
      const shut = Math.max(blink1, blink2)
      return withPose({
        bodyY: shut * 0.9,
        leftEyeScaleY: Math.max(0.08, 1 - shut * 0.92),
        rightEyeScaleY: Math.max(0.08, 1 - shut * 0.92),
        leftEarRotate: -shut * 5,
        rightEarRotate: shut * 5,
      })
    },
  },

  // 5. Peek
  peek: {
    id: 'peek',
    category: 'motion',
    durationSec: 1.8,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const pop = p < 0.35 ? easeOutCubic(p / 0.35) : p > 0.75 ? 1 - easeOutCubic((p - 0.75) / 0.25) : 1
      const look = Math.sin(p * tau) * 3.5
      return withPose({
        bodyY: 16 * (1 - pop) - pop * 2,
        bodyRotate: pop * 6 * Math.sin(p * Math.PI),
        leftEarRotate: pop * -10,
        rightEarRotate: pop * 12,
        leftEyeX: look,
        rightEyeX: look,
        leftEyeY: -2.2 * pop,
        rightEyeY: -2.2 * pop,
        leftEyeScaleY: 1 + pop * 0.1,
        rightEyeScaleY: 1 + pop * 0.1,
      })
    },
  },

  // 6. Jump — deeper elastic crouch anticipation, airborne tuck, ear inertia trail
  jump: {
    id: 'jump',
    category: 'motion',
    durationSec: 0.78,
    loop: false,
    nextState: 'landing',
    evaluate: ({ p }) => {
      if (p < 0.26) {
        const c = easeInOutSine(p / 0.26)
        return withPose({
          bodyY: c * 6.2,
          bodyScaleX: 1 + c * 0.17,
          bodyScaleY: 1 - c * 0.19,
          leftEarRotate: c * 18,
          rightEarRotate: -c * 18,
          leftFootY: -c * 2.0,
          rightFootY: -c * 2.0,
          leftEyeScaleY: 1 - c * 0.14,
          rightEyeScaleY: 1 - c * 0.14,
        })
      }
      const air = (p - 0.26) / 0.74
      const arc = Math.sin(air * Math.PI)
      const velocitySign = Math.cos(air * Math.PI)
      return withPose({
        bodyY: -arc * 23,
        bodyRotate: velocitySign * -3.5,
        bodyScaleX: 1 - arc * 0.10,
        bodyScaleY: 1 + arc * 0.14,
        leftEarRotate: -arc * 22 - velocitySign * 6,
        rightEarRotate: arc * 22 + velocitySign * 6,
        leftFootY: arc * 5.2,
        rightFootY: arc * 5.2,
        leftFootRotate: -arc * 20,
        rightFootRotate: arc * 20,
        leftEyeY: -arc * 2.8,
        rightEyeY: -arc * 2.8,
      })
    },
  },

  // 7. Bounce
  bounce: {
    id: 'bounce',
    category: 'motion',
    durationSec: 1.4,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const hops = Math.abs(Math.sin(p * Math.PI * 3))
      const decay = 1 - p * 0.55
      const y = -hops * 14 * decay
      const squash = hops < 0.15 ? 0.12 * decay : -0.06 * hops * decay
      return withPose({
        bodyY: y,
        bodyScaleX: 1 + squash,
        bodyScaleY: 1 - squash,
        leftEarRotate: -hops * 14 * decay,
        rightEarRotate: hops * 14 * decay,
        leftFootY: hops * 3 * decay,
        rightFootY: hops * 3 * decay,
        leftEyeSquint: hops > 0.5 ? 0.2 : 0,
        rightEyeSquint: hops > 0.5 ? 0.2 : 0,
      })
    },
  },

  // 8. Landing
  landing: {
    id: 'landing',
    category: 'motion',
    durationSec: 0.42,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const impact = Math.sin(p * Math.PI) * (1 - p * 0.4)
      return withPose({
        bodyY: impact * 6.5,
        bodyScaleX: 1 + impact * 0.16,
        bodyScaleY: 1 - impact * 0.17,
        leftEarRotate: impact * 16,
        rightEarRotate: -impact * 16,
        leftFootX: -impact * 2.5,
        rightFootX: impact * 2.5,
        leftEyeScaleY: 1 - impact * 0.22,
        rightEyeScaleY: 1 - impact * 0.22,
      })
    },
  },

  // 9. Cursor Tracking
  cursor_tracking: {
    id: 'cursor_tracking',
    category: 'ambient',
    durationSec: 3.0,
    loop: true,
    evaluate: ({ t, gazeX, gazeY }) => {
      const gx = clamp(gazeX, -1, 1)
      const gy = clamp(gazeY, -1, 1)
      return withPose({
        bodyX: gx * 3.2,
        bodyY: gy * 1.6 + Math.sin(t * 2.2) * 0.8,
        bodyRotate: gx * 5.5,
        leftEarRotate: gx * 8 - 4,
        rightEarRotate: gx * 8 + 4,
        leftEyeX: gx * 4.8,
        leftEyeY: gy * 3.4,
        rightEyeX: gx * 4.8,
        rightEyeY: gy * 3.4,
      })
    },
  },

  // 10. Head Tilt
  head_tilt: {
    id: 'head_tilt',
    category: 'social',
    durationSec: 1.6,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const hold = p < 0.28 ? easeOutCubic(p / 0.28) : p > 0.78 ? 1 - easeOutCubic((p - 0.78) / 0.22) : 1
      return withPose({
        bodyRotate: hold * 12,
        bodyX: hold * 2,
        leftEarRotate: -hold * 14,
        rightEarRotate: hold * 8,
        leftEyeScaleY: 1 + hold * 0.08,
        rightEyeScaleY: 1 - hold * 0.08,
        leftEyeX: hold * 2,
        rightEyeX: hold * 2,
      })
    },
  },

  // 11. Curious
  curious: {
    id: 'curious',
    category: 'social',
    durationSec: 1.9,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const lean = Math.sin(p * Math.PI)
      const look = Math.sin(p * Math.PI * 2) * 3.2
      return withPose({
        bodyY: -lean * 3,
        bodyRotate: -lean * 10,
        bodyScaleX: 1 + lean * 0.04,
        bodyScaleY: 1 + lean * 0.04,
        leftEarRotate: -lean * 16,
        rightEarRotate: lean * 18,
        leftEyeX: look,
        rightEyeX: look,
        leftEyeScaleY: 1 + lean * 0.16,
        rightEyeScaleY: 1 + lean * 0.05,
        leftFootY: -lean * 2,
      })
    },
  },

  // 12. Walking — smooth stride with foot-lift arc, hip phase lag, and delayed ear bob
  walking: {
    id: 'walking',
    category: 'motion',
    durationSec: 2.4,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      const cycle = t * 7.2
      const stepL = Math.sin(cycle)
      const stepR = Math.sin(cycle + Math.PI)
      const liftL = Math.max(0, Math.cos(cycle))
      const liftR = Math.max(0, Math.cos(cycle + Math.PI))
      const envelope = Math.sin(p * Math.PI)
      const travel = Math.sin(p * tau) * 7.5 * envelope
      const dir = Math.cos(p * tau) >= 0 ? 1 : -1
      const earLag = Math.sin(cycle - 0.55)
      return withPose({
        bodyX: travel,
        bodyY: -(liftL + liftR) * 2.4 * envelope,
        bodyRotate: (stepL * 3.8 + dir * 2.2) * envelope,
        bodyScaleX: 1 + Math.abs(stepL) * 0.025 * envelope,
        bodyScaleY: 1 - Math.abs(stepL) * 0.025 * envelope,
        leftFootX: stepL * 4.6 * envelope,
        leftFootY: -liftL * 4.4 * envelope,
        leftFootRotate: stepL * 16 * envelope,
        rightFootX: stepR * 4.6 * envelope,
        rightFootY: -liftR * 4.4 * envelope,
        rightFootRotate: stepR * 16 * envelope,
        leftEarRotate: (-earLag * 8.5 - dir * 3) * envelope,
        rightEarRotate: (earLag * 8.5 - dir * 3) * envelope,
        leftEyeX: dir * 2.6 * envelope,
        rightEyeX: dir * 2.6 * envelope,
      })
    },
  },

  // 13. Running — forward lean, brisk stride arc, inertial ear trail
  running: {
    id: 'running',
    category: 'motion',
    durationSec: 1.9,
    loop: false,
    nextState: 'landing',
    evaluate: ({ t, p }) => {
      const cycle = t * 13.5
      const stepL = Math.sin(cycle)
      const stepR = Math.sin(cycle + Math.PI)
      const liftL = Math.max(0, Math.cos(cycle))
      const liftR = Math.max(0, Math.cos(cycle + Math.PI))
      const env = Math.sin(p * Math.PI)
      const dir = Math.cos(p * tau) >= 0 ? 1 : -1
      const earTrail = Math.sin(cycle - 0.7) * 5
      return withPose({
        bodyX: Math.sin(p * tau) * 9.5 * env,
        bodyY: -(liftL + liftR) * 4.6 * env,
        bodyRotate: (dir * 9.5 + stepL * 3.2) * env,
        bodyScaleX: 1 + 0.045 * env,
        bodyScaleY: 1 - 0.045 * env,
        leftFootX: stepL * 6.8 * env,
        leftFootY: -liftL * 5.8 * env,
        leftFootRotate: stepL * 26 * env,
        rightFootX: stepR * 6.8 * env,
        rightFootY: -liftR * 5.8 * env,
        rightFootRotate: stepR * 26 * env,
        leftEarRotate: (-dir * 17 + earTrail) * env,
        rightEarRotate: (-dir * 15 - earTrail) * env,
        leftEyeX: dir * 3.6 * env,
        rightEyeX: dir * 3.6 * env,
      })
    },
  },

  // 14. Hiding
  hiding: {
    id: 'hiding',
    category: 'motion',
    durationSec: 2.0,
    loop: false,
    nextState: 'peek',
    evaluate: ({ p }) => {
      const duck = p < 0.3 ? easeOutCubic(p / 0.3) : p > 0.78 ? 1 - easeOutCubic((p - 0.78) / 0.22) : 1
      return withPose({
        bodyY: duck * 22,
        bodyScaleX: 1 + duck * 0.08,
        bodyScaleY: 1 - duck * 0.22,
        leftEarRotate: duck * 24,
        rightEarRotate: -duck * 24,
        leftEyeY: -duck * 3.2,
        rightEyeY: -duck * 3.2,
        leftEyeScaleY: 1 - duck * 0.35,
        rightEyeScaleY: 1 - duck * 0.35,
        leftFootY: -duck * 3,
        rightFootY: -duck * 3,
      })
    },
  },

  // 15. Thinking — natural eye-glance holds & asymmetric ear perk
  thinking: {
    id: 'thinking',
    category: 'ml',
    durationSec: 2.5,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      const hold = p < 0.2 ? easeOutCubic(p / 0.2) : p > 0.85 ? 1 - easeOutCubic((p - 0.85) / 0.15) : 1
      const glance = p < 0.55 ? 3.4 : -2.2
      const drift = Math.sin(t * 2.1)
      return withPose({
        bodyRotate: (-6 + drift * 2.2) * hold,
        bodyY: (-1.6 + Math.cos(t * 2.3) * 1.1) * hold,
        leftEarRotate: (-11 + drift * 5) * hold,
        rightEarRotate: (16 - drift * 3.5) * hold,
        leftEyeX: glance * hold,
        rightEyeX: glance * hold,
        leftEyeY: -3.2 * hold,
        rightEyeY: -3.2 * hold,
        leftEyeScaleY: 1 - 0.16 * hold,
        rightEyeScaleY: 1 - 0.06 * hold,
      })
    },
  },

  // 16. Processing
  processing: {
    id: 'processing',
    category: 'ml',
    durationSec: 2.0,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t }) => {
      const pulse = Math.sin(t * 10)
      return withPose({
        bodyY: pulse * 1.1,
        bodyScaleX: 1 + pulse * 0.025,
        bodyScaleY: 1 - pulse * 0.025,
        leftEarRotate: pulse * 12,
        rightEarRotate: -pulse * 12,
        leftEyeX: Math.sin(t * 6) * 3.2,
        rightEyeX: Math.sin(t * 6) * 3.2,
        eyeScanProgress: (Math.sin(t * 5) + 1) / 2,
        mlOverlay: 'inference',
      })
    },
  },

  // 17. Scanning
  scanning: {
    id: 'scanning',
    category: 'ml',
    durationSec: 2.2,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const sweep = (Math.sin(p * Math.PI * 3 - Math.PI / 2) + 1) / 2
      const lookX = (sweep - 0.5) * 8
      return withPose({
        bodyRotate: (sweep - 0.5) * 6,
        leftEarRotate: -8 + sweep * 16,
        rightEarRotate: 8 - sweep * 16,
        leftEyeX: lookX,
        rightEyeX: lookX,
        leftEyeScaleY: 0.82,
        rightEyeScaleY: 0.82,
        eyeScanProgress: sweep,
        mlOverlay: 'inference',
      })
    },
  },

  // 18. Happy
  happy: {
    id: 'happy',
    category: 'emotion',
    durationSec: 1.7,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      const hop = Math.abs(Math.sin(p * Math.PI * 3))
      return withPose({
        bodyY: -hop * 8,
        bodyRotate: Math.sin(t * 9) * 5,
        bodyScaleX: 1 + hop * 0.05,
        bodyScaleY: 1 - hop * 0.04,
        leftEarRotate: -12 - hop * 10,
        rightEarRotate: 12 + hop * 10,
        leftEyeSquint: 0.55,
        rightEyeSquint: 0.55,
        leftEyeScaleY: 0.9,
        rightEyeScaleY: 0.9,
        leftFootY: hop * 2.5,
        rightFootY: hop * 2.5,
      })
    },
  },

  // 19. Confused
  confused: {
    id: 'confused',
    category: 'emotion',
    durationSec: 1.8,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const tilt = Math.sin(p * Math.PI)
      const wobble = Math.sin(p * Math.PI * 4) * 2
      return withPose({
        bodyRotate: -13 * tilt + wobble,
        leftEarRotate: -18 * tilt,
        rightEarRotate: -6 * tilt,
        leftEyeScaleY: 1.16,
        rightEyeScaleY: 0.72,
        leftEyeY: -1.5 * tilt,
        rightEyeY: 1.5 * tilt,
        leftEyeX: Math.sin(p * tau) * 2.5,
        rightEyeX: Math.sin(p * tau) * 2.5,
      })
    },
  },

  // 20. Surprised
  surprised: {
    id: 'surprised',
    category: 'emotion',
    durationSec: 1.25,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const pop = p < 0.25 ? easeOutCubic(p / 0.25) : 1 - easeOutCubic((p - 0.25) / 0.75) * 0.65
      return withPose({
        bodyY: -pop * 11,
        bodyScaleX: 1 - pop * 0.08,
        bodyScaleY: 1 + pop * 0.14,
        leftEarRotate: -pop * 24,
        rightEarRotate: pop * 24,
        leftEarY: -pop * 3,
        rightEarY: -pop * 3,
        leftEyeScaleX: 1 + pop * 0.22,
        leftEyeScaleY: 1 + pop * 0.26,
        rightEyeScaleX: 1 + pop * 0.22,
        rightEyeScaleY: 1 + pop * 0.26,
        leftFootY: pop * 3,
        rightFootY: pop * 3,
      })
    },
  },

  // 21. Angry
  angry: {
    id: 'angry',
    category: 'emotion',
    durationSec: 1.5,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      const shake = Math.sin(t * 34) * (1 - p * 0.5) * 2.4
      return withPose({
        bodyX: shake,
        bodyY: 2.5,
        bodyScaleX: 1.07,
        bodyScaleY: 0.93,
        leftEarRotate: 22,
        rightEarRotate: -22,
        leftEyeRotate: 14,
        rightEyeRotate: -14,
        leftEyeScaleY: 0.72,
        rightEyeScaleY: 0.72,
        leftFootX: -1.5,
        rightFootX: 1.5,
      })
    },
  },

  // 22. Sleep — asymmetric diaphragm breathing + occasional soft ear twitch
  sleep: {
    id: 'sleep',
    category: 'rest',
    durationSec: 5.2,
    loop: true,
    evaluate: ({ t }) => {
      const phase = t * 1.05
      const slowBreath = Math.sin(phase) + 0.24 * Math.sin(phase * 2 - 0.5)
      const earTwitch = Math.sin(t * 0.43) > 0.94 ? Math.sin(t * 18) * 5 : 0
      return withPose({
        bodyY: 6.5 + slowBreath * 1.25,
        bodyRotate: 4.2 + slowBreath * 1.35,
        bodyScaleX: 1.06 - slowBreath * 0.022,
        bodyScaleY: 0.92 + slowBreath * 0.028,
        leftEarRotate: 20 + earTwitch,
        rightEarRotate: -18 - slowBreath * 2,
        leftEarY: 2.2 + slowBreath * 0.4,
        rightEarY: 2.2 + slowBreath * 0.4,
        leftEyeScaleY: 0.11,
        rightEyeScaleY: 0.11,
        leftEyeY: 2.6,
        rightEyeY: 2.6,
        leftFootY: -1.5,
        rightFootY: -1.5,
      })
    },
  },

  // 23. Wake Up
  wake_up: {
    id: 'wake_up',
    category: 'rest',
    durationSec: 1.25,
    loop: false,
    nextState: 'yawn',
    evaluate: ({ p }) => {
      const rise = easeOutCubic(p)
      return withPose({
        bodyY: 6.5 * (1 - rise) - Math.sin(p * Math.PI) * 3,
        bodyRotate: 4 * (1 - rise),
        bodyScaleX: 1.06 - rise * 0.08,
        bodyScaleY: 0.92 + rise * 0.12,
        leftEarRotate: 20 * (1 - rise) - rise * 8,
        rightEarRotate: -18 * (1 - rise) + rise * 8,
        leftEyeScaleY: 0.12 + rise * 0.88,
        rightEyeScaleY: 0.12 + rise * 0.88,
      })
    },
  },

  // 24. Yawn
  yawn: {
    id: 'yawn',
    category: 'rest',
    durationSec: 1.6,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const stretch = Math.sin(p * Math.PI)
      return withPose({
        bodyY: -stretch * 4.5,
        bodyScaleX: 1 - stretch * 0.07,
        bodyScaleY: 1 + stretch * 0.13,
        leftEarRotate: -stretch * 16,
        rightEarRotate: stretch * 16,
        leftEyeScaleY: 1 - stretch * 0.72,
        rightEyeScaleY: 1 - stretch * 0.72,
        leftEyeSquint: stretch * 0.35,
        rightEyeSquint: stretch * 0.35,
      })
    },
  },

  // 25. Dance
  dance: {
    id: 'dance',
    category: 'social',
    durationSec: 2.4,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t }) => {
      const beat = t * 7.8
      const groove = Math.sin(beat)
      const bounce = Math.abs(Math.cos(beat))
      return withPose({
        bodyX: groove * 6.5,
        bodyY: -bounce * 7.5,
        bodyRotate: groove * 11,
        bodyScaleX: 1 + (1 - bounce) * 0.06,
        bodyScaleY: 1 - (1 - bounce) * 0.05,
        leftEarRotate: groove * 18 - 6,
        rightEarRotate: groove * 18 + 6,
        leftFootX: -groove * 4,
        leftFootY: Math.min(0, groove * 4),
        rightFootX: groove * 4,
        rightFootY: Math.min(0, -groove * 4),
        leftEyeSquint: 0.45,
        rightEyeSquint: 0.45,
        leftEyeX: groove * 2,
        rightEyeX: groove * 2,
      })
    },
  },

  // 26. Celebration — staggered jubilant hops + asymmetric ear/foot flourish
  celebration: {
    id: 'celebration',
    category: 'social',
    durationSec: 2.1,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      const env = Math.sin(p * Math.PI)
      const jumpWave = Math.abs(Math.sin(p * Math.PI * 3.5))
      const spinTilt = Math.sin(t * 9.5) * 10.5 * env
      return withPose({
        bodyY: -jumpWave * 15.5 * env,
        bodyRotate: spinTilt,
        bodyScaleX: 1 - jumpWave * 0.06 * env,
        bodyScaleY: 1 + jumpWave * 0.095 * env,
        leftEarRotate: (-20 - Math.sin(t * 14) * 11) * env,
        rightEarRotate: (20 + Math.cos(t * 14) * 11) * env,
        leftEyeSquint: 0.6 * env,
        rightEyeSquint: 0.6 * env,
        leftFootRotate: (-jumpWave * 22 + Math.sin(t * 12) * 8) * env,
        rightFootRotate: (jumpWave * 22 - Math.cos(t * 12) * 8) * env,
        mlOverlay: 'prediction',
      })
    },
  },

  // 27. Greeting
  greeting: {
    id: 'greeting',
    category: 'social',
    durationSec: 1.65,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      const bow = Math.sin(p * Math.PI)
      const earWave = Math.sin(t * 14) * bow
      return withPose({
        bodyY: -bow * 5,
        bodyRotate: bow * 8,
        leftEarRotate: -10 + earWave * 20,
        rightEarRotate: 14 - earWave * 24,
        leftEyeSquint: bow * 0.48,
        rightEyeSquint: bow * 0.48,
        leftFootY: bow * 2,
      })
    },
  },

  // 28. Pixel Disintegration
  pixel_disintegration: {
    id: 'pixel_disintegration',
    category: 'fx',
    durationSec: 1.15,
    loop: false,
    nextState: 'pixel_reconstruction',
    evaluate: ({ p }) => {
      const scatter = easeOutCubic(p)
      return withPose({
        bodyY: -scatter * 4,
        pixelScatter: scatter,
        bodyOpacity: 1 - scatter * 0.2,
        mlOverlay: 'update',
      })
    },
  },

  // 29. Pixel Reconstruction
  pixel_reconstruction: {
    id: 'pixel_reconstruction',
    category: 'fx',
    durationSec: 1.15,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const scatter = 1 - easeOutCubic(p)
      return withPose({
        bodyY: -scatter * 4,
        pixelScatter: scatter,
        bodyScaleX: 1 + (1 - scatter) * Math.sin(p * Math.PI) * 0.06,
        bodyScaleY: 1 - (1 - scatter) * Math.sin(p * Math.PI) * 0.05,
        mlOverlay: 'update',
      })
    },
  },

  // 30. Learning
  learning: {
    id: 'learning',
    category: 'ml',
    durationSec: 2.3,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t }) => {
      const pulse = Math.sin(t * 4.5)
      return withPose({
        bodyY: -2.2 + pulse * 1.4,
        bodyRotate: Math.sin(t * 2.5) * 4,
        leftEarRotate: -10 + pulse * 8,
        rightEarRotate: 10 - pulse * 8,
        leftEyeY: -2.5,
        rightEyeY: -2.5,
        leftEyeScaleY: 1.08,
        rightEyeScaleY: 1.08,
        mlOverlay: 'learning',
      })
    },
  },

  // 31. Prediction
  prediction: {
    id: 'prediction',
    category: 'ml',
    durationSec: 1.9,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      const pop = Math.sin(p * Math.PI)
      return withPose({
        bodyY: -pop * 4.5,
        bodyRotate: Math.sin(t * 4) * 3,
        leftEarRotate: -14 * pop,
        rightEarRotate: 14 * pop,
        leftEyeScaleY: 1 + pop * 0.14,
        rightEyeScaleY: 1 + pop * 0.14,
        leftEyeY: -1.6 * pop,
        rightEyeY: -1.6 * pop,
        mlOverlay: 'prediction',
      })
    },
  },

  // 32. Error Recovery
  error_recovery: {
    id: 'error_recovery',
    category: 'ml',
    durationSec: 1.75,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      const isGlitch = p < 0.45
      const recover = isGlitch ? 0 : easeOutCubic((p - 0.45) / 0.55)
      const jitter = isGlitch ? Math.sin(t * 45) * 3.8 : 0
      return withPose({
        glitchOffset: jitter,
        bodyRotate: isGlitch ? -7 : -7 * (1 - recover),
        leftEarRotate: isGlitch ? 18 : 18 * (1 - recover),
        rightEarRotate: isGlitch ? -18 : -18 * (1 - recover),
        leftEyeScaleY: isGlitch ? 0.45 : 0.45 + recover * 0.55,
        rightEyeScaleY: isGlitch ? 0.9 : 0.9 + recover * 0.1,
        mlOverlay: isGlitch ? 'error' : 'none',
      })
    },
  },

  // 33. Training (pixels moving and connecting)
  training: {
    id: 'training',
    category: 'ml',
    durationSec: 2.5,
    loop: false,
    nextState: 'model_update',
    evaluate: ({ t }) => {
      const beat = Math.sin(t * 6)
      return withPose({
        bodyY: -1.8 + beat * 1.6,
        bodyScaleX: 1 + beat * 0.025,
        bodyScaleY: 1 - beat * 0.025,
        leftEarRotate: -8 + beat * 10,
        rightEarRotate: 8 - beat * 10,
        leftEyeX: Math.sin(t * 3.5) * 2.6,
        rightEyeX: Math.sin(t * 3.5) * 2.6,
        leftEyeY: -1.8,
        rightEyeY: -1.8,
        mlOverlay: 'training',
      })
    },
  },

  // 34. Model Update (body reconstruction effect)
  model_update: {
    id: 'model_update',
    category: 'ml',
    durationSec: 1.5,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      // Brief scatter peak at 0.35 then clean re-assembly
      const scatter = p < 0.35 ? easeOutCubic(p / 0.35) * 0.65 : (1 - easeOutCubic((p - 0.35) / 0.65)) * 0.65
      return withPose({
        bodyY: -scatter * 5,
        pixelScatter: scatter,
        leftEarRotate: -scatter * 12,
        rightEarRotate: scatter * 12,
        mlOverlay: 'update',
      })
    },
  },

  // 35. Climbing — reach-and-pull vertical cadence with body counter-sway
  climbing: {
    id: 'climbing',
    category: 'motion',
    durationSec: 1.4,
    loop: true,
    evaluate: ({ t }) => {
      const c = t * 9.0
      const stepL = Math.sin(c)
      const stepR = Math.sin(c + Math.PI)
      const pull = Math.abs(Math.cos(c))
      return withPose({
        bodyX: stepL * 1.8,
        bodyY: -pull * 2.2,
        bodyRotate: stepL * 6.5,
        bodyScaleX: 0.95 + pull * 0.03,
        bodyScaleY: 1.06 - pull * 0.03,
        leftEarRotate: -14 + stepL * 16,
        rightEarRotate: 14 + stepR * 16,
        leftEarY: stepL * 2.0,
        rightEarY: stepR * 2.0,
        leftFootY: stepL * 5.2,
        leftFootRotate: stepL * 22,
        rightFootY: stepR * 5.2,
        rightFootRotate: stepR * 22,
        leftEyeY: -2.6,
        rightEyeY: -2.6,
      })
    },
  },

  // 36. Sliding (smooth descent with wind-swept ears)
  sliding: {
    id: 'sliding',
    category: 'motion',
    durationSec: 1.0,
    loop: true,
    evaluate: ({ t }) => {
      const flutter = Math.sin(t * 18) * 3
      return withPose({
        bodyRotate: -8,
        bodyScaleX: 0.94,
        bodyScaleY: 1.08,
        leftEarRotate: -24 + flutter,
        rightEarRotate: 24 - flutter,
        leftEarY: -2.5,
        rightEarY: -2.5,
        leftFootY: 2.5,
        rightFootY: 2.5,
        leftEyeY: 2.8,
        rightEyeY: 2.8,
      })
    },
  },

  // 37. Hanging (clinging playfully on a window edge)
  hanging: {
    id: 'hanging',
    category: 'motion',
    durationSec: 3.2,
    loop: true,
    evaluate: ({ t, gazeX, gazeY }) => {
      const sway = Math.sin(t * 1.9)
      return withPose({
        bodyY: 2 + Math.abs(sway) * 1.2,
        bodyRotate: sway * 6.5,
        leftEarRotate: -18 + sway * 5,
        rightEarRotate: 18 + sway * 5,
        leftFootY: 3.2,
        rightFootY: 3.2,
        leftFootRotate: sway * 16,
        rightFootRotate: -sway * 14,
        leftEyeX: gazeX * 2.8,
        leftEyeY: gazeY * 2.0,
        rightEyeX: gazeX * 2.8,
        rightEyeY: gazeY * 2.0,
      })
    },
  },

  // 38. Sitting (relaxed perch with gently dangling feet)
  sitting: {
    id: 'sitting',
    category: 'ambient',
    durationSec: 4.2,
    loop: true,
    evaluate: ({ t, gazeX, gazeY }) => {
      const swing = Math.sin(t * 2.3)
      const breath = Math.sin(t * 1.5)
      return withPose({
        bodyY: 3.2 + breath * 0.9,
        bodyScaleX: 1.04 - breath * 0.01,
        bodyScaleY: 0.96 + breath * 0.015,
        leftEarRotate: -4 + breath * 3,
        rightEarRotate: 4 - breath * 3,
        leftFootY: 1.5,
        rightFootY: 1.5,
        leftFootRotate: swing * 15,
        rightFootRotate: -swing * 15,
        leftEyeX: gazeX * 2.4,
        leftEyeY: gazeY * 1.8,
        rightEyeX: gazeX * 2.4,
        rightEyeY: gazeY * 1.8,
      })
    },
  },

  // 39. Crawling (low stealthy scurry)
  crawling: {
    id: 'crawling',
    category: 'motion',
    durationSec: 1.6,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t }) => {
      const c = t * 10
      const sL = Math.sin(c)
      const sR = Math.sin(c + Math.PI)
      return withPose({
        bodyY: 6 + Math.abs(sL) * 1.5,
        bodyScaleX: 1.12,
        bodyScaleY: 0.86,
        bodyRotate: sL * 4,
        leftEarRotate: 14,
        rightEarRotate: -14,
        leftFootX: sL * 4.5,
        rightFootX: sR * 4.5,
        leftEyeY: 1.8,
        rightEyeY: 1.8,
      })
    },
  },

  // 40. Corner Turn (pivoting smoothly around a Terminal corner)
  corner_turn: {
    id: 'corner_turn',
    category: 'motion',
    durationSec: 0.65,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      const arc = Math.sin(p * Math.PI)
      return withPose({
        bodyRotate: arc * 22,
        bodyY: -arc * 4,
        bodyScaleX: 1 - arc * 0.08,
        bodyScaleY: 1 + arc * 0.06,
        leftEarRotate: -arc * 16,
        rightEarRotate: arc * 16,
      })
    },
  },

  // 41. Falling and Recovery (slip, tumble, squash, spring back up)
  falling_recovery: {
    id: 'falling_recovery',
    category: 'motion',
    durationSec: 1.35,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      if (p < 0.45) {
        const u = p / 0.45
        return withPose({
          bodyY: -10 * (1 - u) + u * 8,
          bodyRotate: u * 26,
          leftEarRotate: -22,
          rightEarRotate: 22,
          leftEyeScaleY: 1.2,
          rightEyeScaleY: 1.2,
        })
      }
      const r = (p - 0.45) / 0.55
      const squash = Math.sin(r * Math.PI)
      return withPose({
        bodyY: (1 - r) * 8 - squash * 3,
        bodyRotate: 26 * (1 - easeOutCubic(r)),
        bodyScaleX: 1 + (1 - r) * 0.16,
        bodyScaleY: 1 - (1 - r) * 0.16,
        leftEarRotate: (1 - r) * 18,
        rightEarRotate: -(1 - r) * 18,
      })
    },
  },

  // 42. Twirl — counter-twist anticipation, buoyant full +360° spin, soft overshoot settle
  twirl: {
    id: 'twirl',
    category: 'motion',
    durationSec: 2.0,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const wind = pulse(p, 0, 0.13, 0.22)
      const spin = smoother((p - 0.17) / 0.56)
      const air = win(p, 0.17, 0.74, 0.14, 0.15)
      const overshoot = pulse(p, 0.70, 0.79, 0.96)
      const cushion = pulse(p, 0.72, 0.82, 0.97)
      const flare = win(p, 0.14, 0.92, 0.16, 0.22)
      const faceEnv = win(p, 0.04, 0.98, 0.14, 0.18)
      return withPose({
        bodyX: -3.2 * wind + 1.8 * overshoot,
        bodyY: 3.0 * wind - 10.5 * air + 2.6 * cushion,
        bodyRotate: -16 * wind + 360 * spin + 11 * overshoot,
        bodyScaleX: 1 + 0.07 * wind - 0.07 * air + 0.06 * cushion,
        bodyScaleY: 1 - 0.07 * wind + 0.08 * air - 0.06 * cushion,
        leftEarRotate: -16 * wind + 56 * flare - 10 * cushion,
        rightEarRotate: 16 * wind - 56 * flare + 10 * cushion,
        leftEarY: -2.6 * air + 1.2 * cushion,
        rightEarY: -2.6 * air + 1.2 * cushion,
        leftFootY: -2.8 * air,
        rightFootY: -2.8 * air,
        leftFootRotate: -20 * air + 8 * overshoot,
        rightFootRotate: 20 * air - 8 * overshoot,
        leftEyeSquint: 0.48 * faceEnv,
        rightEyeSquint: 0.48 * faceEnv,
        leftEyeY: -1.4 * air,
        rightEyeY: -1.4 * air,
      })
    },
  },

  // 43. Wiggle — crouch prep then snappy multi-harmonic hip shimmy with lagging ears
  wiggle: {
    id: 'wiggle',
    category: 'motion',
    durationSec: 2.1,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const prep = pulse(p, 0, 0.09, 0.18)
      const env = win(p, 0.10, 0.98, 0.14, 0.20)
      const phase = (t - 0.2) * 10.4
      // 3rd harmonic sharpens reversal snaps so the shimmy pops instead of swaying like a plain sine.
      const hip = (Math.sin(phase) + 0.24 * Math.sin(phase * 3)) * env
      const earTrail = Math.sin(phase - 0.6) * env
      const footBeat = Math.cos(phase) * env
      const faceEnv = win(p, 0.05, 0.96, 0.12, 0.16)
      return withPose({
        bodyX: 6.8 * hip,
        bodyY: 3.4 * prep - 2.4 * Math.abs(Math.sin(phase)) * env,
        bodyRotate: -11.5 * hip,
        bodyScaleX: 1 + 0.08 * prep + 0.04 * Math.cos(phase * 2) * env,
        bodyScaleY: 1 - 0.08 * prep - 0.04 * Math.cos(phase * 2) * env,
        leftEarRotate: -14 * prep + 34 * earTrail,
        rightEarRotate: 14 * prep + 34 * earTrail,
        leftEarY: 1.5 * Math.sin(phase - 0.4) * env,
        rightEarY: -1.5 * Math.sin(phase - 0.4) * env,
        leftFootX: -2.6 * footBeat,
        rightFootX: 2.6 * footBeat,
        leftFootY: -Math.max(0, footBeat) * 3.0,
        rightFootY: -Math.max(0, -footBeat) * 3.0,
        leftFootRotate: -14 * footBeat,
        rightFootRotate: -14 * footBeat,
        leftEyeX: -2.4 * hip,
        rightEyeX: -2.4 * hip,
        leftEyeSquint: 0.44 * faceEnv,
        rightEyeSquint: 0.44 * faceEnv,
      })
    },
  },

  // 44. Clap — ears flare open, then flick inward together across four bouncy claps
  clap: {
    id: 'clap',
    category: 'social',
    durationSec: 2.4,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const ready = win(p, 0.02, 0.96, 0.12, 0.14)
      const prep = pulse(p, 0, 0.08, 0.15)
      let clapHit = 0
      let bounce = 0
      for (let i = 0; i < 4; i++) {
        const start = 0.14 + i * 0.19
        clapHit = Math.max(clapHit, pulse(p, start, start + 0.075, start + 0.165))
        bounce = Math.max(bounce, pulse(p, start + 0.05, start + 0.115, start + 0.19))
      }
      const openFlare = ready * (1 - clapHit)
      return withPose({
        bodyY: 2.8 * prep + 2.2 * clapHit - 6.8 * bounce,
        bodyScaleX: 1 + 0.07 * prep + 0.06 * clapHit - 0.05 * bounce,
        bodyScaleY: 1 - 0.07 * prep - 0.06 * clapHit + 0.06 * bounce,
        leftEarRotate: 34 * openFlare - 46 * clapHit,
        rightEarRotate: -34 * openFlare + 46 * clapHit,
        leftEarY: -2.6 * clapHit - 1.2 * bounce,
        rightEarY: -2.6 * clapHit - 1.2 * bounce,
        leftFootY: -2.4 * bounce,
        rightFootY: -2.4 * bounce,
        leftFootRotate: -10 * bounce,
        rightFootRotate: 10 * bounce,
        leftEyeSquint: 0.52 * ready,
        rightEyeSquint: 0.52 * ready,
        leftEyeScaleY: 1 + 0.12 * bounce,
        rightEyeScaleY: 1 + 0.12 * bounce,
        leftEyeY: -1.4 * bounce,
        rightEyeY: -1.4 * bounce,
      })
    },
  },

  // 45. Hum — peaceful inhale, musical lilt sway with double-time ear taps and soft half-shut eyes
  hum: {
    id: 'hum',
    category: 'ambient',
    durationSec: 2.8,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const inhale = pulse(p, 0, 0.10, 0.20)
      const env = win(p, 0.04, 0.98, 0.16, 0.20)
      const sway = Math.sin((t - 0.2) * 4.1) * env
      const swayTrail = Math.sin((t - 0.2) * 4.1 - 0.5) * env
      const beatCycle = ((t * 1.45) % 1 + 1) % 1
      const beatTap = pulse(beatCycle, 0.04, 0.22, 0.52) * env
      const exhale = pulse(p, 0.80, 0.89, 0.99)
      return withPose({
        bodyX: 3.4 * sway,
        bodyY: -2.4 * inhale + 1.0 * Math.abs(sway) - 1.2 * beatTap + 1.8 * exhale,
        bodyRotate: 8.5 * sway,
        bodyScaleX: 1 - 0.03 * inhale + 0.03 * exhale,
        bodyScaleY: 1 + 0.05 * inhale - 0.04 * exhale,
        leftEarRotate: 14 * swayTrail + 16 * beatTap - 8 * exhale,
        rightEarRotate: 14 * swayTrail - 16 * beatTap + 8 * exhale,
        leftEarY: -1.6 * inhale - 1.8 * beatTap + 1.2 * exhale,
        rightEarY: -1.6 * inhale - 1.8 * beatTap + 1.2 * exhale,
        leftFootRotate: 11 * sway,
        rightFootRotate: 11 * sway,
        leftEyeScaleY: 1 - 0.52 * env,
        rightEyeScaleY: 1 - 0.52 * env,
        leftEyeSquint: 0.34 * env,
        rightEyeSquint: 0.34 * env,
        leftEyeY: 1.0 * env,
        rightEyeY: 1.0 * env,
      })
    },
  },

  // 46. Backflip — deep crouch, vaulting jump, full backward -360° turn, heavy landing squash
  backflip: {
    id: 'backflip',
    category: 'motion',
    durationSec: 2.1,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const crouch = pulse(p, 0, 0.14, 0.23)
      const air = win(p, 0.20, 0.72, 0.13, 0.13)
      const flip = smoother((p - 0.22) / 0.46)
      const land = pulse(p, 0.69, 0.78, 0.90)
      const triumph = pulse(p, 0.82, 0.90, 0.99)
      const tuck = win(p, 0.24, 0.68, 0.08, 0.08)
      return withPose({
        bodyY: 7.4 * crouch - 26 * air + 6.8 * land - 3.2 * triumph,
        // Keep bodyRotate near -360° through landing so the spring settles at -360° and wraps cleanly to 0°.
        bodyRotate: 14 * crouch - 360 * flip - 8 * land,
        bodyScaleX: 1 + 0.18 * crouch - 0.10 * air + 0.19 * land - 0.04 * triumph,
        bodyScaleY: 1 - 0.20 * crouch + 0.12 * air - 0.20 * land + 0.06 * triumph,
        leftEarRotate: 32 * crouch - 28 * tuck + 22 * land + 52 * triumph,
        rightEarRotate: -32 * crouch + 28 * tuck - 22 * land - 52 * triumph,
        leftEarY: 2.0 * crouch - 2.6 * triumph,
        rightEarY: 2.0 * crouch - 2.6 * triumph,
        leftFootX: -2.4 * crouch - 2.2 * land,
        rightFootX: 2.4 * crouch + 2.2 * land,
        leftFootY: -5.4 * tuck,
        rightFootY: -5.4 * tuck,
        leftFootRotate: -24 * tuck,
        rightFootRotate: 24 * tuck,
        leftEyeScaleX: 1 + 0.14 * air + 0.08 * triumph,
        rightEyeScaleX: 1 + 0.14 * air + 0.08 * triumph,
        leftEyeScaleY: 1 - 0.18 * crouch + 0.22 * air - 0.24 * land + 0.10 * triumph,
        rightEyeScaleY: 1 - 0.18 * crouch + 0.22 * air - 0.24 * land + 0.10 * triumph,
        leftEyeSquint: 0.36 * triumph,
        rightEyeSquint: 0.36 * triumph,
      })
    },
  },

  // 47. Jumping Jacks — gather crouch then three crisp star-jumps with overhead ears and splayed feet
  jumping_jacks: {
    id: 'jumping_jacks',
    category: 'motion',
    durationSec: 2.5,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const prep = pulse(p, 0, 0.07, 0.13)
      let air = 0
      let spread = 0
      let cushion = 0
      for (let i = 0; i < 3; i++) {
        const j0 = 0.12 + i * 0.27
        const u = (p - j0) / 0.21
        if (u > 0 && u < 1) {
          const s = Math.sin(Math.PI * u)
          air = Math.max(air, s * s)
          spread = Math.max(spread, smooth(s))
        }
        cushion = Math.max(cushion, pulse(p, j0 + 0.18, j0 + 0.23, j0 + 0.29))
      }
      const faceEnv = win(p, 0.04, 0.96, 0.10, 0.14)
      return withPose({
        bodyY: 4.0 * prep + 3.4 * cushion - 15.5 * air,
        bodyScaleX: 1 + 0.10 * prep + 0.09 * cushion - 0.07 * air,
        bodyScaleY: 1 - 0.10 * prep - 0.09 * cushion + 0.10 * air,
        leftEarRotate: -12 * prep + 106 * spread - 10 * cushion,
        rightEarRotate: 12 * prep - 106 * spread + 10 * cushion,
        leftEarY: -4.2 * spread + 1.2 * cushion,
        rightEarY: -4.2 * spread + 1.2 * cushion,
        leftFootX: -7.5 * spread,
        rightFootX: 7.5 * spread,
        leftFootY: -3.8 * air,
        rightFootY: -3.8 * air,
        leftFootRotate: -24 * spread,
        rightFootRotate: 24 * spread,
        leftEyeScaleY: 1 + 0.14 * air - 0.10 * cushion,
        rightEyeScaleY: 1 + 0.14 * air - 0.10 * cushion,
        leftEyeSquint: 0.30 * faceEnv,
        rightEyeSquint: 0.30 * faceEnv,
        leftEyeY: -2.0 * air,
        rightEyeY: -2.0 * air,
      })
    },
  },

  // 48. Robot Dance — crisp stiffen then six mechanical snap-and-hold poses with servo ticks
  robot_dance: {
    id: 'robot_dance',
    category: 'social',
    durationSec: 2.9,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      if (p < 0.07) {
        const stiff = pulse(p, 0, 0.035, 0.07)
        return withPose({
          bodyY: -2.2 * stiff,
          bodyScaleY: 1 + 0.06 * stiff,
          leftEarRotate: 16 * stiff,
          rightEarRotate: -16 * stiff,
          leftEyeScaleY: 1 - 0.18 * stiff,
          rightEyeScaleY: 1 - 0.18 * stiff,
        })
      }
      const u = (p - 0.07) / 0.93
      const segSpan = 1 / 7
      const seg = Math.min(6, Math.floor(u / segSpan))
      const local = (u - seg * segSpan) / segSpan
      // Fast snap during first 38% of each beat, crisp held lock with tiny servo tick for the rest.
      const k = smooth(local / 0.38)
      const lockTick = seg < 6 ? pulse(local, 0.35, 0.45, 0.65) : 0
      const a = ROBOT_2D_POSES[seg]
      const b = ROBOT_2D_POSES[seg + 1]
      const mix = (i: number) => a[i] + (b[i] - a[i]) * k
      const faceEnv = win(p, 0.06, 0.96, 0.06, 0.10)
      return withPose({
        bodyX: mix(0),
        bodyY: mix(1) + 0.9 * lockTick,
        bodyRotate: mix(2) + (seg % 2 === 0 ? 1.8 : -1.8) * lockTick,
        bodyScaleX: 1 + 0.03 * lockTick,
        bodyScaleY: 1 - 0.03 * lockTick,
        leftEarRotate: mix(3) + 6 * lockTick,
        rightEarRotate: mix(4) - 6 * lockTick,
        leftFootY: mix(5),
        rightFootY: mix(6),
        leftEyeX: mix(7),
        rightEyeX: mix(7),
        leftEyeScaleX: 1 + 0.08 * faceEnv,
        rightEyeScaleX: 1 + 0.08 * faceEnv,
        leftEyeSquint: mix(8),
        rightEyeSquint: mix(8),
      })
    },
  },

  // 49. Victory — eager dip, overhead ear V-cheer with pumping shimmer and two joyful hops
  victory: {
    id: 'victory',
    category: 'emotion',
    durationSec: 2.3,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const prep = pulse(p, 0, 0.08, 0.15)
      const armsUp = win(p, 0.10, 0.96, 0.15, 0.18)
      const shakeEnv = win(p, 0.22, 0.84, 0.10, 0.12)
      const pump = Math.sin(t * 17) * shakeEnv
      const hop1 = pulse(p, 0.18, 0.32, 0.47)
      const hop2 = pulse(p, 0.52, 0.66, 0.82)
      const hop = Math.max(hop1, hop2)
      const land = Math.max(pulse(p, 0.44, 0.49, 0.55), pulse(p, 0.79, 0.86, 0.96))
      const faceEnv = win(p, 0.06, 0.96, 0.10, 0.14)
      return withPose({
        bodyY: 4.2 * prep - 17.5 * hop + 3.6 * land,
        bodyRotate: 6.5 * Math.sin(t * 8.5) * shakeEnv,
        bodyScaleX: 1 + 0.10 * prep - 0.07 * hop + 0.09 * land,
        bodyScaleY: 1 - 0.10 * prep + 0.10 * hop - 0.09 * land,
        leftEarRotate: -16 * prep + 114 * armsUp + 12 * pump,
        rightEarRotate: 16 * prep - 114 * armsUp + 12 * pump,
        leftEarY: -4.6 * armsUp,
        rightEarY: -4.6 * armsUp,
        leftFootY: -4.2 * hop,
        rightFootY: -4.2 * hop,
        leftFootRotate: -24 * hop,
        rightFootRotate: 24 * hop,
        leftEyeSquint: 0.60 * faceEnv,
        rightEyeSquint: 0.60 * faceEnv,
        leftEyeY: -2.0 * armsUp,
        rightEyeY: -2.0 * armsUp,
      })
    },
  },

  // 50. Peekaboo — eyes shut and body ducks, one eye peeks, re-ducks, then wide surprise pop
  peekaboo: {
    id: 'peekaboo',
    category: 'social',
    durationSec: 3.1,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const hideBase = ramp(p, 0.02, 0.16) * (1 - ramp(p, 0.64, 0.72))
      const onePeek = win(p, 0.34, 0.62, 0.08, 0.08)
      const reveal = win(p, 0.68, 0.94, 0.07, 0.14)
      const settle = pulse(p, 0.88, 0.94, 1.0)
      const bothHidden = hideBase * (1 - onePeek)
      const shutAmt = clamp(bothHidden + 0.92 * onePeek, 0, 1)
      return withPose({
        bodyY: 11.5 * bothHidden + 5.2 * onePeek - 13.5 * reveal + 2.4 * settle,
        bodyRotate: -4 * bothHidden + 9.5 * onePeek,
        bodyScaleX: 1 + 0.11 * bothHidden + 0.04 * onePeek - 0.08 * reveal + 0.06 * settle,
        bodyScaleY: 1 - 0.15 * bothHidden - 0.05 * onePeek + 0.14 * reveal - 0.06 * settle,
        leftEarRotate: -50 * hideBase + 78 * reveal,
        rightEarRotate: 50 * bothHidden + 10 * onePeek - 78 * reveal,
        leftEarY: 2.2 * hideBase - 3.4 * reveal,
        rightEarY: 2.2 * bothHidden - 3.4 * reveal,
        leftFootY: -3.2 * reveal,
        rightFootY: -3.2 * reveal,
        leftEyeScaleX: 1 + 0.26 * reveal,
        rightEyeScaleX: 1 + 0.26 * reveal,
        // Left eye stays shut through the peek while right eye opens wide to spy on the visitor.
        leftEyeScaleY: clamp(1 - 0.92 * shutAmt + 0.30 * reveal, 0.08, 1.36),
        rightEyeScaleY: clamp(1 - 0.92 * bothHidden + 0.10 * onePeek + 0.30 * reveal, 0.08, 1.36),
        rightEyeX: 2.4 * onePeek,
        leftEyeY: 1.5 * bothHidden - 1.8 * reveal,
        rightEyeY: 1.5 * bothHidden - 0.8 * onePeek - 1.8 * reveal,
      })
    },
  },

  // 51. Toe Circle — bashful lean onto left foot while right foot draws shy circles and eyes look down
  toe_circle: {
    id: 'toe_circle',
    category: 'emotion',
    durationSec: 2.8,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const lean = win(p, 0.03, 0.96, 0.15, 0.16)
      const circleEnv = win(p, 0.14, 0.86, 0.12, 0.12)
      const theta = (t - 0.4) * 5.8
      return withPose({
        bodyX: -4.8 * lean + 0.9 * Math.sin(theta) * circleEnv,
        bodyY: 1.8 * lean,
        bodyRotate: -7.5 * lean + 2.0 * Math.cos(theta) * circleEnv,
        bodyScaleX: 1 - 0.03 * lean,
        bodyScaleY: 1 - 0.02 * lean,
        leftEarRotate: -18 * lean,
        rightEarRotate: 22 * lean + 6 * Math.sin(theta - 0.5) * circleEnv,
        leftEarY: 2.2 * lean,
        rightEarY: 2.2 * lean,
        rightFootX: (3.4 + 4.8 * Math.cos(theta)) * circleEnv,
        rightFootY: (-2.8 + 2.2 * Math.sin(theta)) * circleEnv,
        rightFootRotate: 20 * Math.sin(theta) * circleEnv,
        leftEyeX: 3.4 * lean,
        rightEyeX: 3.4 * lean,
        leftEyeY: 3.6 * lean,
        rightEyeY: 3.6 * lean,
        leftEyeScaleY: 1 - 0.22 * lean,
        rightEyeScaleY: 1 - 0.22 * lean,
      })
    },
  },

  // 52. Stomp — angled sulky eyes and three deliberate single-foot slams with impact squashes
  stomp: {
    id: 'stomp',
    category: 'emotion',
    durationSec: 2.2,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const env = win(p, 0.02, 0.98, 0.10, 0.14)
      let liftFoot = 0
      let slam = 0
      for (let i = 0; i < 3; i++) {
        const s0 = 0.09 + i * 0.27
        liftFoot = Math.max(liftFoot, pulse(p, s0, s0 + 0.12, s0 + 0.18))
        slam = Math.max(slam, pulse(p, s0 + 0.15, s0 + 0.20, s0 + 0.28))
      }
      return withPose({
        bodyY: -1.8 * liftFoot + 5.6 * slam,
        bodyRotate: -7.5 * liftFoot + 4.5 * slam,
        bodyScaleX: 1 - 0.04 * liftFoot + 0.14 * slam,
        bodyScaleY: 1 + 0.05 * liftFoot - 0.15 * slam,
        leftEarRotate: -32 * env + 18 * slam,
        rightEarRotate: 32 * env - 18 * slam,
        leftEarY: 1.4 * slam,
        rightEarY: 1.4 * slam,
        rightFootY: -8.8 * liftFoot,
        rightFootX: 2.2 * liftFoot,
        rightFootRotate: -18 * liftFoot,
        leftEyeRotate: 17 * env,
        rightEyeRotate: -17 * env,
        leftEyeScaleY: 1 - 0.28 * env - 0.12 * slam,
        rightEyeScaleY: 1 - 0.28 * env - 0.12 * slam,
      })
    },
  },

  // 53. Hmph — huffy turn away with folded ears, sneaky one-eye glance back, second mini-huff
  hmph: {
    id: 'hmph',
    category: 'emotion',
    durationSec: 3.0,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const puff = pulse(p, 0, 0.09, 0.18)
      const away = ramp(p, 0.11, 0.24) * (1 - ramp(p, 0.78, 0.96))
      const peekBack = win(p, 0.42, 0.68, 0.07, 0.07)
      const miniHuff = pulse(p, 0.66, 0.73, 0.84)
      return withPose({
        bodyX: 6.8 * away + 1.4 * miniHuff,
        bodyY: -2.6 * puff - 1.2 * away - 2.0 * miniHuff,
        bodyRotate: 14.5 * away + 5.5 * miniHuff - 3.5 * peekBack,
        bodyScaleX: 1 - 0.10 * away + 0.04 * puff,
        bodyScaleY: 1 + 0.06 * puff + 0.04 * miniHuff,
        leftEarRotate: -44 * away - 8 * miniHuff,
        rightEarRotate: 44 * away + 8 * miniHuff,
        leftEarY: 1.2 * away,
        rightEarY: 1.2 * away,
        leftFootX: 1.8 * away,
        rightFootX: 1.8 * away,
        // Left eye widens and darts back to check on the visitor while the right eye stays turned away.
        leftEyeX: 4.4 * away - 8.6 * peekBack,
        rightEyeX: 4.8 * away - 1.6 * peekBack,
        leftEyeScaleY: clamp(1 - 0.26 * away + 0.44 * peekBack, 0.5, 1.24),
        rightEyeScaleY: clamp(1 - 0.30 * away - 0.10 * peekBack, 0.5, 1.2),
        leftEyeRotate: 13 * away * (1 - peekBack),
        rightEyeRotate: -13 * away,
      })
    },
  },

  // 54. Kick Pebble — wind-back on one foot, crisp forward kick, then eyes pan to watch it roll away
  kick_pebble: {
    id: 'kick_pebble',
    category: 'emotion',
    durationSec: 2.9,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const env = win(p, 0.02, 0.97, 0.12, 0.15)
      const stance = ramp(p, 0.04, 0.18) * (1 - ramp(p, 0.52, 0.68))
      const back = pulse(p, 0.06, 0.20, 0.30)
      const kick = pulse(p, 0.26, 0.40, 0.56)
      const watch = win(p, 0.48, 0.92, 0.10, 0.14)
      const pan = smoother((p - 0.46) / 0.34) * watch
      const sigh = pulse(p, 0.68, 0.79, 0.93)
      return withPose({
        bodyX: -4.2 * stance + 2.4 * watch,
        bodyY: 1.4 * stance - 1.6 * kick + 3.2 * sigh,
        bodyRotate: -8.5 * stance - 6.0 * kick + 7.5 * watch,
        bodyScaleX: 1 + 0.05 * sigh,
        bodyScaleY: 1 - 0.07 * sigh,
        leftEarRotate: 18 * env - 12 * kick,
        rightEarRotate: -18 * env + 14 * kick,
        leftEarY: 2.6 * env + 1.4 * sigh,
        rightEarY: 2.6 * env + 1.4 * sigh,
        rightFootX: -5.4 * back + 10.2 * kick,
        rightFootY: -3.0 * back - 5.8 * kick,
        rightFootRotate: 24 * back - 34 * kick,
        leftEyeX: -1.4 * stance + 5.6 * pan,
        rightEyeX: -1.4 * stance + 5.6 * pan,
        leftEyeY: 3.2 * env - 1.4 * pan,
        rightEyeY: 3.2 * env - 1.4 * pan,
        leftEyeRotate: -11 * env,
        rightEyeRotate: 11 * env,
        leftEyeScaleY: 1 - 0.22 * env - 0.14 * sigh,
        rightEyeScaleY: 1 - 0.22 * env - 0.14 * sigh,
      })
    },
  },

  // 55. Slump — weary inhale, heavy sink with splayed feet and drooped ears, deep sigh, slow push-up
  slump: {
    id: 'slump',
    category: 'emotion',
    durationSec: 3.0,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const prep = pulse(p, 0, 0.07, 0.14)
      const down = ramp(p, 0.11, 0.34) * (1 - ramp(p, 0.70, 0.96))
      const deepSigh = pulse(p, 0.39, 0.52, 0.67)
      const pushUp = pulse(p, 0.68, 0.80, 0.95)
      return withPose({
        bodyY: -1.8 * prep + 11.8 * down + 2.0 * deepSigh,
        bodyRotate: -6.5 * down + 5.0 * pushUp,
        bodyScaleX: 1 - 0.03 * prep + 0.15 * down + 0.03 * deepSigh,
        bodyScaleY: 1 + 0.04 * prep - 0.19 * down - 0.04 * deepSigh,
        leftEarRotate: -8 * prep + 30 * down - 18 * pushUp,
        rightEarRotate: 8 * prep - 30 * down + 18 * pushUp,
        leftEarY: 5.8 * down + 1.0 * deepSigh,
        rightEarY: 5.8 * down + 1.0 * deepSigh,
        leftFootX: -4.8 * down,
        rightFootX: 4.8 * down,
        leftFootRotate: -20 * down,
        rightFootRotate: 20 * down,
        leftEyeY: 3.4 * down,
        rightEyeY: 3.4 * down,
        leftEyeScaleY: clamp(1 - 0.62 * down - 0.14 * deepSigh, 0.14, 1),
        rightEyeScaleY: clamp(1 - 0.62 * down - 0.14 * deepSigh, 0.14, 1),
        leftEyeRotate: -13 * down,
        rightEyeRotate: 13 * down,
      })
    },
  },

  // 56. Big Stretch — crouch gather, tall quivering overhead stretch + squinted yawn, heavy exhale sag
  big_stretch: {
    id: 'big_stretch',
    category: 'rest',
    durationSec: 3.1,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const gather = pulse(p, 0, 0.08, 0.16)
      const stretch = win(p, 0.12, 0.68, 0.15, 0.13)
      const trembleEnv = win(p, 0.24, 0.56, 0.08, 0.08)
      const tremble = Math.sin(t * 26) * trembleEnv
      const yawn = win(p, 0.26, 0.64, 0.10, 0.11)
      const sag = win(p, 0.62, 0.96, 0.11, 0.16)
      return withPose({
        bodyY: 4.2 * gather - 9.0 * stretch + 5.6 * sag,
        bodyRotate: 5 * gather - 7.5 * stretch + 2.4 * tremble + 5.5 * sag,
        bodyScaleX: 1 + 0.09 * gather - 0.12 * stretch + 0.09 * sag,
        bodyScaleY: 1 - 0.10 * gather + 0.18 * stretch - 0.10 * sag,
        leftEarRotate: -18 * gather + 118 * stretch + 4 * tremble + 20 * sag,
        rightEarRotate: 18 * gather - 118 * stretch - 4 * tremble - 20 * sag,
        leftEarY: -5.2 * stretch + 3.2 * sag,
        rightEarY: -5.2 * stretch + 3.2 * sag,
        leftFootY: 2.4 * stretch,
        rightFootY: 2.4 * stretch,
        leftFootRotate: 14 * stretch,
        rightFootRotate: -14 * stretch,
        leftEyeScaleY: clamp(1 - 0.28 * gather - 0.82 * yawn - 0.48 * sag, 0.12, 1),
        rightEyeScaleY: clamp(1 - 0.28 * gather - 0.82 * yawn - 0.48 * sag, 0.12, 1),
        leftEyeSquint: 0.55 * yawn + 0.22 * sag,
        rightEyeSquint: 0.55 * yawn + 0.22 * sag,
        leftEyeY: -1.6 * stretch + 1.8 * sag,
        rightEyeY: -1.6 * stretch + 1.8 * sag,
      })
    },
  },

  // 57. Look Out — alert perk, right ear raised like a brow visor, sweeping gaze left then right
  look_out: {
    id: 'look_out',
    category: 'social',
    durationSec: 2.8,
    loop: false,
    nextState: 'idle',
    evaluate: ({ p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const perk = pulse(p, 0, 0.09, 0.18)
      const visor = win(p, 0.04, 0.96, 0.13, 0.14)
      const sweepLeft = win(p, 0.14, 0.54, 0.12, 0.10)
      const sweepRight = win(p, 0.50, 0.88, 0.12, 0.12)
      const pan = -sweepLeft + sweepRight
      return withPose({
        bodyX: 4.8 * pan,
        bodyY: -3.6 * perk - 2.2 * visor,
        bodyRotate: 9.5 * pan,
        bodyScaleX: 1 - 0.03 * visor,
        bodyScaleY: 1 + 0.06 * perk + 0.04 * visor,
        leftEarRotate: 16 * visor - 10 * pan,
        rightEarRotate: -86 * visor - 8 * pan,
        rightEarY: -4.8 * visor,
        leftFootX: 1.6 * pan,
        rightFootX: 1.6 * pan,
        leftEyeX: 5.4 * pan,
        rightEyeX: 5.4 * pan,
        leftEyeY: -1.6 * visor,
        rightEyeY: -1.6 * visor,
        leftEyeScaleY: 1 + 0.14 * visor,
        rightEyeScaleY: 1 + 0.14 * visor,
      })
    },
  },

  // 58. Scratch Head — puzzled tilt with asymmetric eyes while right ear reaches up and scratches
  scratch_head: {
    id: 'scratch_head',
    category: 'social',
    durationSec: 2.4,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const env = win(p, 0.02, 0.97, 0.14, 0.16)
      const reach = win(p, 0.08, 0.90, 0.15, 0.15)
      const scratchEnv = win(p, 0.22, 0.78, 0.08, 0.08)
      const scratch = Math.sin((t - 0.5) * 19) * scratchEnv
      return withPose({
        bodyX: -2.2 * env,
        bodyY: -1.0 * env + 0.9 * Math.abs(scratch),
        bodyRotate: -12 * env + 2.4 * scratch,
        leftEarRotate: 16 * env,
        rightEarRotate: -102 * reach + 15 * scratch,
        rightEarY: -5.4 * reach + 1.4 * Math.abs(scratch),
        leftEyeX: -2.4 * env,
        rightEyeX: -2.4 * env,
        leftEyeY: -2.6 * env,
        rightEyeY: -1.6 * env,
        leftEyeScaleY: 1 + 0.18 * env,
        rightEyeScaleY: 1 - 0.24 * env,
        leftEyeRotate: -6 * env,
        rightEyeRotate: 10 * env,
      })
    },
  },

  // 59. Sneeze — two-stage inhale build-up, violent forward sneeze jolt, dazed stare, wet-dog shake
  sneeze: {
    id: 'sneeze',
    category: 'emotion',
    durationSec: 2.9,
    loop: false,
    nextState: 'idle',
    evaluate: ({ t, p }) => {
      if (p <= 0 || p >= 1) return createNeutralPose()
      const inhale1 = pulse(p, 0.02, 0.12, 0.20)
      const inhale2 = pulse(p, 0.17, 0.30, 0.39)
      const jolt = pulse(p, 0.36, 0.44, 0.55)
      const joltHop = pulse(p, 0.37, 0.43, 0.50)
      const daze = win(p, 0.52, 0.70, 0.05, 0.06)
      const shakeEnv = win(p, 0.67, 0.97, 0.06, 0.13)
      const shakeWave = Math.sin((t - 1.95) * 24) * shakeEnv
      const shakeLag = Math.sin((t - 1.95) * 24 - 0.55) * shakeEnv
      return withPose({
        bodyX: -2.0 * inhale2 + 6.0 * jolt + 4.2 * shakeWave,
        bodyY: -3.2 * inhale1 - 6.6 * inhale2 - 9.0 * joltHop + 5.8 * jolt,
        bodyRotate: -10 * inhale1 - 18 * inhale2 + 21 * jolt + 7 * daze + 9.5 * shakeWave,
        bodyScaleX: 1 - 0.05 * inhale1 - 0.08 * inhale2 + 0.16 * jolt,
        bodyScaleY: 1 + 0.07 * inhale1 + 0.13 * inhale2 - 0.16 * jolt,
        leftEarRotate: 34 * inhale1 + 64 * inhale2 - 52 * jolt + 40 * shakeLag,
        rightEarRotate: -34 * inhale1 - 64 * inhale2 + 52 * jolt + 40 * shakeLag,
        leftEarY: -2.8 * inhale2 + 2.2 * jolt,
        rightEarY: -2.8 * inhale2 + 2.2 * jolt,
        leftFootY: -4.8 * joltHop,
        rightFootY: -4.8 * joltHop,
        leftFootRotate: -16 * joltHop,
        rightFootRotate: 16 * joltHop,
        leftEyeScaleX: 1 + 0.22 * daze,
        rightEyeScaleX: 1 + 0.22 * daze,
        leftEyeScaleY: clamp(1 - 0.44 * inhale1 - 0.72 * inhale2 - 0.92 * jolt + 0.26 * daze - 0.32 * shakeEnv, 0.08, 1.32),
        rightEyeScaleY: clamp(1 - 0.44 * inhale1 - 0.72 * inhale2 - 0.92 * jolt + 0.26 * daze - 0.32 * shakeEnv, 0.08, 1.32),
        leftEyeRotate: 12 * inhale2 + 16 * jolt,
        rightEyeRotate: -12 * inhale2 - 16 * jolt,
      })
    },
  },
}

export function isPipAnimationId(value: string): value is PipAnimationId {
  return (PIP_ANIMATION_IDS as readonly string[]).includes(value)
}

export const PIP_ANIMATION_COUNT = PIP_ANIMATION_IDS.length
