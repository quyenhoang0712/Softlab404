import type { PipAnimationId, PipPose } from '../types'
import { PIP_ANIMATIONS } from './animations'
import { applyExpressionOverlay, type PipExpressionId } from './expressions'
import { createNeutralPose, NUMERIC_POSE_KEYS, type NumericPoseKey } from './pose'
import { clamp, SPRING_PRESETS, stepSpring, type SpringConfig, type SpringState } from './spring'

export interface PipAnimationMachineSnapshot {
  current: PipAnimationId
  elapsedSec: number
  paused: boolean
  reducedMotion: boolean
  pose: PipPose
}

/** Shifts `angle` by whole 360° turns so it stays within 180° of `target` instead of unwinding through the spring. */
function nearestEquivalentAngle(angle: number, target: number): number {
  const delta = ((angle - target + 180) % 360 + 360) % 360 - 180
  return target + delta
}

/**
 * Spring-driven animation state machine for PIP.
 * Decoupled from ML logic: accepts commands (play, setGaze, setReducedMotion, setPaused)
 * and advances smooth independent part poses every frame.
 */
export class PipAnimationStateMachine {
  private current: PipAnimationId = 'greeting'
  private expression: PipExpressionId = 'neutral'
  private elapsedSec = 0
  private totalTimeSec = 0
  private nextAutoBlinkAt = 3.2
  private gazeX = 0
  private gazeY = 0
  private reducedMotion = false
  private paused = false
  private springs: Record<NumericPoseKey, SpringState>
  private pose: PipPose

  constructor(initial: PipAnimationId = 'greeting', reducedMotion = false) {
    this.current = initial
    this.reducedMotion = reducedMotion
    const neutral = createNeutralPose()
    this.pose = neutral
    this.springs = {} as Record<NumericPoseKey, SpringState>
    for (const key of NUMERIC_POSE_KEYS) {
      this.springs[key] = { value: neutral[key], velocity: 0 }
    }
  }

  getCurrentAnimation(): PipAnimationId {
    return this.current
  }

  getExpression(): PipExpressionId {
    return this.expression
  }

  setExpression(expression: PipExpressionId): void {
    this.expression = expression
  }

  getTotalTimeSec(): number {
    return this.totalTimeSec
  }

  isPaused(): boolean {
    return this.paused
  }

  setPaused(paused: boolean): void {
    this.paused = paused
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced
  }

  setGaze(nx: number, ny: number): void {
    this.gazeX = clamp(nx, -1, 1)
    this.gazeY = clamp(ny, -1, 1)
  }

  play(animation: PipAnimationId, forceRestart = true): void {
    if (!PIP_ANIMATIONS[animation]) return
    if (this.current === animation && !forceRestart) return
    // Wrap any accumulated full turns before starting a new animation so the spring takes the short arc.
    this.springs.bodyRotate.value = nearestEquivalentAngle(this.springs.bodyRotate.value, 0)
    this.current = animation
    this.elapsedSec = 0
  }

  step(dtSec: number): PipPose {
    const dt = clamp(dtSec, 0.001, 0.05)
    if (this.paused) {
      return this.pose
    }

    this.totalTimeSec += dt
    this.elapsedSec += dt

    const spec = PIP_ANIMATIONS[this.current]

    // Auto-transition finite animations
    if (!spec.loop && this.elapsedSec >= spec.durationSec) {
      // Collapse completed 360° turns to their equivalent neutral angle so the next state does not unwind.
      this.springs.bodyRotate.value = nearestEquivalentAngle(this.springs.bodyRotate.value, 0)
      this.current = spec.nextState ?? 'idle'
      this.elapsedSec = 0
    }

    // Periodic natural blink during idle / breathing / cursor_tracking
    if (
      !this.reducedMotion &&
      (this.current === 'idle' || this.current === 'breathing' || this.current === 'cursor_tracking') &&
      this.totalTimeSec >= this.nextAutoBlinkAt
    ) {
      this.nextAutoBlinkAt = this.totalTimeSec + 3.0 + ((Math.sin(this.totalTimeSec * 12.9898) + 1) * 2.1)
      this.current = Math.sin(this.totalTimeSec * 7.3) > 0.65 ? 'double_blink' : 'blinking'
      this.elapsedSec = 0
    }

    const activeSpec = PIP_ANIMATIONS[this.current]
    const p = activeSpec.loop
      ? (this.elapsedSec % activeSpec.durationSec) / activeSpec.durationSec
      : clamp(this.elapsedSec / activeSpec.durationSec, 0, 1)

    const rawTargetPose = this.reducedMotion
      ? this.evaluateReducedPose(activeSpec.id)
      : activeSpec.evaluate({
          t: this.elapsedSec,
          p,
          gazeX: this.gazeX,
          gazeY: this.gazeY,
        })

    const targetPose = applyExpressionOverlay(rawTargetPose, this.current === 'sleep' ? 'sleeping' : this.expression)

    const nextPose: PipPose = {
      ...this.pose,
      mlOverlay: targetPose.mlOverlay,
    }

    for (const key of NUMERIC_POSE_KEYS) {
      if (this.reducedMotion) {
        this.springs[key] = { value: targetPose[key], velocity: 0 }
        nextPose[key] = targetPose[key]
        continue
      }
      const config = this.springConfigForKey(key)
      const springState =
        key === 'bodyRotate'
          ? {
              value: nearestEquivalentAngle(this.springs.bodyRotate.value, targetPose.bodyRotate),
              velocity: this.springs.bodyRotate.velocity,
            }
          : this.springs[key]
      const stepped = stepSpring(springState, targetPose[key], dt, config)
      this.springs[key] = stepped
      nextPose[key] = stepped.value
    }

    this.pose = nextPose
    return this.pose
  }

  getSnapshot(): PipAnimationMachineSnapshot {
    return {
      current: this.current,
      elapsedSec: this.elapsedSec,
      paused: this.paused,
      reducedMotion: this.reducedMotion,
      pose: { ...this.pose },
    }
  }

  private evaluateReducedPose(id: PipAnimationId): PipPose {
    // Respect prefers-reduced-motion: keep static posture & non-flashing ML status overlay only.
    const spec = PIP_ANIMATIONS[id]
    const sample = spec.evaluate({ t: 0, p: 0.5, gazeX: 0, gazeY: 0 })
    const neutral = createNeutralPose()
    if (id === 'sleep') {
      return {
        ...neutral,
        leftEyeScaleY: 0.14,
        rightEyeScaleY: 0.14,
        mlOverlay: 'none',
      }
    }
    return {
      ...neutral,
      mlOverlay: sample.mlOverlay,
    }
  }

  private springConfigForKey(key: NumericPoseKey): SpringConfig {
    if (key === 'glitchOffset' || key === 'eyeScanProgress') {
      return { stiffness: 520, damping: 32, mass: 0.7 }
    }
    if (key.includes('Eye') || key.includes('Ear')) {
      return SPRING_PRESETS.snappy
    }
    if (key === 'bodyY' || key === 'bodyScaleX' || key === 'bodyScaleY') {
      return SPRING_PRESETS.bouncy
    }
    return SPRING_PRESETS.organic
  }
}
