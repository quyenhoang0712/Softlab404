import { clamp, type Hand, type Point } from './hands'
type Brush = CanvasRenderingContext2D
const tau = Math.PI * 2

export function path(ctx: Brush, points: Point[], close = true) {
  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  for (const p of points.slice(1)) ctx.lineTo(p.x, p.y)
  if (close) ctx.closePath()
}

export function glow(ctx: Brush, p: Point, radius: number, color: string) {
  const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(.14, color)
  grad.addColorStop(.45, color + '77')
  grad.addColorStop(1, color + '00')
  ctx.fillStyle = grad
  ctx.fillRect(p.x - radius, p.y - radius, 2 * radius, 2 * radius)
}

/**
 * Draws the SGP-004 PINCH spatial Anchor Point at the midpoint of landmarks 4 & 8:
 * small white core, thin red ring, and subtle soft glow.
 */
function pinchAnchor(ctx: Brush, at: Point, radius: number) {
  ctx.save()
  glow(ctx, at, radius * 4.2, '#FF5252')
  ctx.strokeStyle = '#FF5252'
  ctx.lineWidth = radius * .42
  ctx.beginPath()
  ctx.arc(at.x, at.y, radius * 2.4, 0, tau)
  ctx.stroke()
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.arc(at.x, at.y, radius * .72, 0, tau)
  ctx.fill()
  ctx.restore()
}

const chains = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [17, 0]]

/**
 * Renders 21-landmark hand skeleton.
 * - SGP-004 PINCH (anchorPoint set): highlights thumb & index chains, dims unrelated skeleton to 15%,
 *   and renders the minimal spatial Anchor Point at the pinch midpoint.
 * - SGP-001 POINTER (pointerActive=true): highlights index finger and dims other fingers to 15%.
 */
export function skeleton(ctx: Brush, hand: Hand, pointerActive = false, anchorPoint: Point | null = null) {
  const radius = clamp(hand.palm * .032, .0022, .008)
  const p = hand.p
  const alpha = ctx.globalAlpha
  const pinching = anchorPoint !== null
  const dim = pinching || pointerActive
  ctx.save()
  if (dim) ctx.globalAlpha = alpha * .15
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.fillStyle = 'rgba(180, 188, 168, .12)'
  ctx.strokeStyle = 'rgba(180, 188, 168, .3)'
  ctx.lineWidth = radius * .3
  for (const [a, b] of [[1, 5], [5, 9], [9, 13], [13, 17]]) {
    path(ctx, [p[0], p[a], p[b]])
    ctx.fill()
    ctx.stroke()
  }
  // Batch the bones into a single path, including the subtle outer glow.
  ctx.beginPath()
  for (const [first, ...rest] of chains) {
    ctx.moveTo(p[first].x, p[first].y)
    for (const i of rest) ctx.lineTo(p[i].x, p[i].y)
  }
  ctx.strokeStyle = 'rgba(180, 188, 168, .21)'
  ctx.lineWidth = radius * 1.45
  ctx.stroke()
  ctx.strokeStyle = '#DCE3D3'
  ctx.lineWidth = radius * .55
  ctx.stroke()
  if (pinching) {
    ctx.globalAlpha = alpha
    path(ctx, chains[0].map(i => p[i]), false)
    ctx.stroke()
    path(ctx, chains[1].map(i => p[i]), false)
    ctx.stroke()
  } else if (pointerActive) {
    ctx.globalAlpha = alpha
    path(ctx, chains[1].map(i => p[i]), false)
    ctx.stroke()
  }
  for (const [i, point] of p.entries()) {
    const keepBright = pinching ? (i >= 1 && i <= 8) : pointerActive ? (i >= 5 && i <= 8) : true
    ctx.globalAlpha = keepBright ? alpha : alpha * .15
    ctx.beginPath()
    ctx.arc(point.x, point.y, radius, 0, tau)
    ctx.strokeStyle = i === 8 ? '#FF5252' : '#B4BCA8'
    ctx.stroke()
    ctx.fillStyle = i === 8 ? '#FF5252' : '#EFF5E8'
    ctx.beginPath()
    ctx.arc(point.x, point.y, radius * .48, 0, tau)
    ctx.fill()
  }
  if (anchorPoint) {
    ctx.globalAlpha = alpha
    pinchAnchor(ctx, anchorPoint, radius)
  } else if (pointerActive) {
    ctx.globalAlpha = alpha
    glow(ctx, p[8], radius * 3.5, '#FF5252')
  }
  ctx.restore()
}
