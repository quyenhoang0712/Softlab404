/** Drawing by hand, with markers, on paper and with tape: what the glass board is made of. Lengths are millimetres. */
export type Ctx = CanvasRenderingContext2D
export type Rand = () => number
export type Point = readonly [x: number, y: number]

/** Pixels to a millimetre in the drawing under way. */
let pixels = 1

/** Runs `paint` in millimetres, on a canvas with `scale` pixels to each. */
export function inMillimetres(ctx: Ctx, scale: number, paint: () => void) {
  pixels = scale
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  paint()
}

/** Bundled (RoomScene imports it): the handwriting fonts computers come with often lack Vietnamese letters. */
export const FONT = 'Itim'
const hand = `${FONT}, "Segoe UI", system-ui, sans-serif`

export const ink = {
  black: '#23262b',
  soft: 'rgba(35, 38, 43, 0.72)',
  pencil: '#8b9096',
  blue: '#1f56ad',
  red: '#cf3a2e',
  green: '#1d8a48',
  orange: '#dd7a12',
  purple: '#7446b4',
}

/** Shadow under what stands off the glass. Canvas shadows ignore the scale, so they are given in pixels. */
export function lift(ctx: Ctx, height: number, strength = 0.3) {
  ctx.shadowColor = `rgba(38, 32, 24, ${strength})`
  ctx.shadowBlur = height * 2.2 * pixels
  ctx.shadowOffsetX = height * 0.55 * pixels
  ctx.shadowOffsetY = height * pixels
}

export function flat(ctx: Ctx) {
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = ctx.shadowOffsetX = ctx.shadowOffsetY = 0
}

/** Runs `paint` about (x, y), turned by `tilt`. */
export function at(ctx: Ctx, x: number, y: number, tilt: number, paint: () => void) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  paint()
  ctx.restore()
}

/** A path through the points by an unsteady hand: smooth, yet never quite where it was meant to go. */
function trace(ctx: Ctx, rand: Rand, points: readonly Point[], tremor: number) {
  const near = ([x, y]: Point): Point => [x + (rand() - 0.5) * 2 * tremor, y + (rand() - 0.5) * 2 * tremor]
  const shaky = points.map(near)
  ctx.beginPath()
  ctx.moveTo(...shaky[0])
  for (let i = 1; i < shaky.length - 1; i++) {
    const [x, y] = shaky[i]
    ctx.quadraticCurveTo(x, y, (x + shaky[i + 1][0]) / 2, (y + shaky[i + 1][1]) / 2)
  }
  ctx.lineTo(...shaky[shaky.length - 1])
}

/** A marker stroke. Where the ink ran thinner it is drawn over once more, a hair to the side. */
export function stroke(ctx: Ctx, rand: Rand, points: readonly Point[], color: string, width = 3, tremor = 0.7) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.lineWidth = width
  trace(ctx, rand, points, tremor)
  ctx.stroke()
  ctx.globalAlpha = 0.35
  ctx.lineWidth = width * 0.7
  trace(ctx, rand, points, tremor * 1.5)
  ctx.stroke()
  ctx.restore()
}

/** Corners stay corners: each side is a stroke of its own. */
export function corners(ctx: Ctx, rand: Rand, points: readonly Point[], color: string, width = 3, tremor = 0.5) {
  for (let i = 1; i < points.length; i++) line(ctx, rand, points[i - 1], points[i], color, width, tremor)
}

export function line(ctx: Ctx, rand: Rand, from: Point, to: Point, color: string, width = 3, tremor = 0.7) {
  const steps = Math.max(2, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 26))
  const points = Array.from({ length: steps + 1 }, (_, i): Point => [
    from[0] + ((to[0] - from[0]) * i) / steps,
    from[1] + ((to[1] - from[1]) * i) / steps,
  ])
  stroke(ctx, rand, points, color, width, tremor)
}

/** A ring drawn in one go: it runs a little past where it began. */
export function ring(ctx: Ctx, rand: Rand, x: number, y: number, rx: number, ry: number, color: string, width = 3) {
  const from = -2.2 + rand() * 0.4
  const points = Array.from({ length: 23 }, (_, i): Point => {
    const a = from + (i / 22) * (Math.PI * 2 + 0.5)
    const r = 1 + (i / 22) * 0.07
    return [x + Math.cos(a) * rx * r, y + Math.sin(a) * ry * r]
  })
  stroke(ctx, rand, points, color, width, 0.9)
}

export function arrow(ctx: Ctx, rand: Rand, points: readonly Point[], color: string, width = 3, head = 12) {
  stroke(ctx, rand, points, color, width)
  const [x, y] = points[points.length - 1]
  const [fx, fy] = points[points.length - 2]
  const a = Math.atan2(y - fy, x - fx)
  for (const side of [-0.5, 0.55]) {
    line(ctx, rand, [x, y], [x - Math.cos(a + side) * head, y - Math.sin(a + side) * head], color, width, 0.3)
  }
}

export function dot(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

/** A tick in a box, or the box alone. */
export function tickBox(ctx: Ctx, rand: Rand, x: number, y: number, size: number, ticked: boolean) {
  corners(ctx, rand, [[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]], ink.soft, 1.5, 0.35)
  if (ticked) stroke(ctx, rand, [[x + size * 0.15, y + size * 0.45], [x + size * 0.42, y + size * 0.85], [x + size * 1.15, y - size * 0.25]], ink.green, 2.8, 0.3)
}

export function font(ctx: Ctx, size: number) {
  ctx.font = `${size}px ${hand}`
}

/** The text broken into lines no wider than `width` at the font set now. */
export function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word
    if (lines.length && ctx.measureText(longer).width <= width) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}

interface Writing { width?: number; align?: CanvasTextAlign; leading?: number }

/** Writes `text` from its first baseline down, and returns the last one. */
export function write(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, { width = Infinity, align = 'left', leading = 1.04 }: Writing = {}) {
  ctx.fillStyle = color
  ctx.textAlign = align
  font(ctx, size)
  const lines = wrap(ctx, text, width)
  lines.forEach((words, i) => ctx.fillText(words, x, y + i * size * leading))
  return y + (lines.length - 1) * size * leading
}

/** The largest size from `most` down at which `text` fits in `width` by `height`, no word past the edge. */
export function fit(ctx: Ctx, text: string, width: number, height: number, most: number, least: number) {
  let size = most
  for (; size > least; size -= 0.5) {
    font(ctx, size)
    const lines = wrap(ctx, text, width)
    if (lines.length * size * 1.04 <= height && lines.every(words => ctx.measureText(words).width <= width)) break
  }
  return size
}

/** A strip of tape about (x, y), its ends torn. What is under it shows through. */
export function tape(ctx: Ctx, rand: Rand, x: number, y: number, width: number, height: number, tilt: number, color = 'rgba(232, 219, 176, 0.72)') {
  at(ctx, x, y, tilt, () => {
    lift(ctx, 1, 0.22)
    ctx.fillStyle = color
    ctx.beginPath()
    const teeth = 5
    for (let i = 0; i <= teeth; i++) ctx.lineTo(-width / 2 + (i % 2 ? 2.4 : 0) + rand(), -height / 2 + (height * i) / teeth)
    for (let i = teeth; i >= 0; i--) ctx.lineTo(width / 2 - (i % 2 ? 2.4 : 0) - rand(), -height / 2 + (height * i) / teeth)
    ctx.closePath()
    ctx.fill()
    flat(ctx)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)'
    ctx.fillRect(-width / 2 + 3, -height / 2 + height * 0.16, width - 6, height * 0.14)
  })
}
