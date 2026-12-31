import { clamp, dist, lerp, type Point } from './hands'
import { glow, path } from './draw'
import type { ElectricLinkRenderState } from './gesture/electricLink'

type Brush = CanvasRenderingContext2D

// M1 8GB performance caps: strictly bounded recursion depth, bolt count, and branch count.
const MAX_BOLT_DEPTH = 4 // 16 segments max per bolt
const MAX_BRANCH_DEPTH = 2 // 4 segments max per branch
const MAX_BRANCHES = 5
const MAX_BURST_RAYS = 7

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Generates a procedural midpoint-displacement fractal lightning polyline between `a` and `b`.
 */
function buildFractalBolt(
  a: Point,
  b: Point,
  depth: number,
  jitterScale: number,
  rand: () => number,
): Point[] {
  let pts: Point[] = [a, b]
  const d = Math.max(1e-5, dist(a, b))
  let amp = d * jitterScale

  const steps = Math.min(MAX_BOLT_DEPTH, Math.max(1, depth))
  for (let level = 0; level < steps; level++) {
    const next: Point[] = [pts[0]]
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i]
      const p1 = pts[i + 1]
      const mid = lerp(p0, p1, 0.5)
      const dx = p1.x - p0.x
      const dy = p1.y - p0.y
      const segLen = Math.max(1e-6, Math.hypot(dx, dy))
      // Perpendicular displacement
      const nx = -dy / segLen
      const ny = dx / segLen
      const offset = (rand() - 0.5) * 2 * amp
      next.push({ x: mid.x + nx * offset, y: mid.y + ny * offset })
      next.push(p1)
    }
    pts = next
    amp *= 0.54
  }
  return pts
}

function strokeElectricPath(ctx: Brush, points: Point[], baseWidth: number, alpha: number) {
  if (points.length < 2 || alpha <= 0.01) return
  ctx.lineJoin = ctx.lineCap = 'round'

  // Outer electric blue glow
  path(ctx, points, false)
  ctx.strokeStyle = `rgba(46, 139, 255, ${(0.28 * alpha).toFixed(3)})`
  ctx.lineWidth = baseWidth * 4.4
  ctx.stroke()

  // Mid cyan-blue aura
  ctx.strokeStyle = `rgba(115, 210, 255, ${(0.62 * alpha).toFixed(3)})`
  ctx.lineWidth = baseWidth * 1.9
  ctx.stroke()

  // Thin crisp white core
  ctx.strokeStyle = `rgba(255, 255, 255, ${(0.95 * alpha).toFixed(3)})`
  ctx.lineWidth = baseWidth * 0.55
  ctx.stroke()
}

/**
 * Renders SGP-006 ELECTRIC_LINK procedural fractal lightning between independent pinch anchors.
 * Runs locally on the existing overlay canvas inside requestAnimationFrame.
 */
export function drawElectricLink(ctx: Brush, state: ElectricLinkRenderState, now: number) {
  const { left, right, midpoint, distance, intensity, burstProgress, fadeAlpha } = state
  if (fadeAlpha <= 0.01) return

  // Re-seed every ~42ms for irregular crackling flicker without 60Hz visual blur
  const frameBucket = Math.floor(now / 42)
  const rand = mulberry32(frameBucket * 2654435761 + 17)
  // Irregular flicker factor in [0.68, 1.0]
  const flicker = 0.68 + 0.32 * (0.5 + 0.5 * Math.sin(now * 0.067) * Math.cos(now * 0.113) + (rand() - 0.5) * 0.35)
  const alpha = clamp(fadeAlpha * flicker, 0, 1)

  ctx.save()

  // 1) Initial outward electrical discharge on contact (0..ELECTRIC_BURST_MS)
  if (burstProgress < 1) {
    const burstFade = (1 - burstProgress) * fadeAlpha
    const burstRadius = 0.03 + Math.sqrt(burstProgress) * 0.14
    glow(ctx, midpoint, burstRadius * 0.9, '#5AC8FA')
    for (let i = 0; i < MAX_BURST_RAYS; i++) {
      const theta = (i / MAX_BURST_RAYS) * Math.PI * 2 + (rand() - 0.5) * 0.55
      const rayLen = burstRadius * (0.55 + rand() * 0.55)
      const tip: Point = {
        x: midpoint.x + Math.cos(theta) * rayLen,
        y: midpoint.y + Math.sin(theta) * rayLen,
      }
      const ray = buildFractalBolt(midpoint, tip, MAX_BRANCH_DEPTH, 0.24, rand)
      strokeElectricPath(ctx, ray, 0.0022, burstFade * 0.9)
    }
  }

  // 2) Animated fractal lightning arcs between anchors when separated
  if (distance > 0.018) {
    const baseWidth = clamp(0.0018 + intensity * 0.0016, 0.0018, 0.0036)
    const jitter = clamp(0.14 + intensity * 0.10, 0.14, 0.24)

    // Primary high-energy bolt
    const primary = buildFractalBolt(left, right, MAX_BOLT_DEPTH, jitter, rand)
    strokeElectricPath(ctx, primary, baseWidth, alpha * (0.75 + 0.25 * intensity))

    // Secondary companion arc (slightly wider jitter, softer alpha)
    const secondary = buildFractalBolt(left, right, MAX_BOLT_DEPTH - 1, jitter * 1.25, rand)
    strokeElectricPath(ctx, secondary, baseWidth * 0.72, alpha * 0.52 * intensity)

    // Capped outward branching sparks along the primary arc
    const branchCount = Math.min(MAX_BRANCHES, Math.max(2, Math.round(2 + intensity * 3)))
    const maxIdx = Math.max(2, primary.length - 2)
    for (let b = 0; b < branchCount; b++) {
      if (rand() > 0.45 + intensity * 0.45) continue
      const idx = 1 + Math.floor(rand() * (maxIdx - 1))
      const origin = primary[idx]
      const prev = primary[idx - 1]
      const baseAngle = Math.atan2(origin.y - prev.y, origin.x - prev.x)
      const side = rand() > 0.5 ? 1 : -1
      const branchAngle = baseAngle + side * (0.45 + rand() * 0.85)
      const branchLen = clamp(distance * (0.12 + rand() * 0.14), 0.018, 0.11)
      const tip: Point = {
        x: origin.x + Math.cos(branchAngle) * branchLen,
        y: origin.y + Math.sin(branchAngle) * branchLen,
      }
      const branch = buildFractalBolt(origin, tip, MAX_BRANCH_DEPTH, 0.22, rand)
      strokeElectricPath(ctx, branch, baseWidth * 0.55, alpha * 0.72)
    }

    // Subtle electric blue terminal glow at both independent anchors
    const tipGlowRadius = clamp(0.016 + intensity * 0.016, 0.016, 0.034)
    ctx.globalAlpha = alpha * 0.65
    glow(ctx, left, tipGlowRadius, '#4DA3FF')
    glow(ctx, right, tipGlowRadius, '#4DA3FF')
  }

  ctx.restore()
}
