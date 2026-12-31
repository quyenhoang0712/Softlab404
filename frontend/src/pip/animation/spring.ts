export interface SpringConfig {
  stiffness: number
  damping: number
  mass?: number
}

export interface SpringState {
  value: number
  velocity: number
}

export const SPRING_PRESETS = {
  snappy: { stiffness: 320, damping: 24, mass: 1 },
  organic: { stiffness: 190, damping: 18, mass: 1 },
  bouncy: { stiffness: 260, damping: 13, mass: 1 },
  gentle: { stiffness: 110, damping: 16, mass: 1.1 },
} as const satisfies Record<string, SpringConfig>

/**
 * Semi-implicit Euler integration for a damped harmonic spring.
 * Clamps dt to keep simulation numerically stable even on background tab resume.
 */
export function stepSpring(
  state: SpringState,
  target: number,
  dtSec: number,
  config: SpringConfig = SPRING_PRESETS.organic,
): SpringState {
  const dt = Math.min(0.05, Math.max(0.001, dtSec))
  const mass = config.mass ?? 1
  const displacement = state.value - target
  const springForce = -config.stiffness * displacement
  const dampingForce = -config.damping * state.velocity
  const accel = (springForce + dampingForce) / mass
  const velocity = state.velocity + accel * dt
  const value = state.value + velocity * dt

  if (Math.abs(target - value) < 0.0005 && Math.abs(velocity) < 0.0005) {
    return { value: target, velocity: 0 }
  }
  return { value, velocity }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function easeOutCubic(t: number): number {
  const u = clamp(t, 0, 1)
  return 1 - (1 - u) ** 3
}

export function easeInOutSine(t: number): number {
  const u = clamp(t, 0, 1)
  return -(Math.cos(Math.PI * u) - 1) / 2
}
