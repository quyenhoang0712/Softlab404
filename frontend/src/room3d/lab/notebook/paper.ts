import type { Ctx, Side } from './book'

// The paper of both notebooks, and what is drawn on it. All in page units: the fields that are typed in lie over the
// page with the same font and the same lines, so the caret stands exactly where the ink is.

/** Bundled, with every Vietnamese letter (NotebookView imports it). */
export const HAND = 'Playpen Sans Variable'
export const handFamily = `"${HAND}", "Segoe Print", "Bradley Hand", cursive`
export const PAGE = { width: 440, height: 569 }
/** From one line of the paper to the next, and how large the writing is. */
export const LINE = 27
export const SIZE = 18
/** The lines written on: `x` is where they start on the left and right page, which leaves the margin at the spine. */
export const TEXT = { left: 30, right: 50, top: 92, width: 360, rows: 16 }
export const textX = (side: Side) => TEXT[side]
/** From the top of a line to what the writing stands on. */
const BASE = 20

export const INK = { pen: '#26386f', soft: '#6c7286', pencil: '#a79f8f', red: '#b8483c', green: '#3d7a52' }
/** One of these for each who signs. */
export const PENS = ['#26386f', '#2f2b2a', '#6a3a78', '#1f6650', '#8a3f2c']

export const font = (size = SIZE) => `${size}px ${handFamily}`

/** Where a line of the page stands. */
export const lineTop = (row: number) => TEXT.top + row * LINE

export function write(ctx: Ctx, text: string, x: number, top: number, { color = INK.pen, size = SIZE, align = 'left', room }: { color?: string; size?: number; align?: CanvasTextAlign; room?: number } = {}) {
  ctx.font = font(size)
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, x, top + BASE, room)
  ctx.textAlign = 'left'
}

/** The ruled lines, the margin, and the shade where the page goes down to the spine. */
export function paper(ctx: Ctx, side: Side) {
  const { width, height } = PAGE
  ctx.fillStyle = '#fbf2dc'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = 'rgba(92, 128, 172, 0.34)'
  for (let row = 0; row <= TEXT.rows; row++) ctx.fillRect(0, lineTop(row) - 2, width, 1)
  ctx.fillStyle = 'rgba(190, 82, 70, 0.4)'
  ctx.fillRect(textX(side) - 9, 0, 1, height)
  const shade = side === 'left' ? ctx.createLinearGradient(width, 0, width - 46, 0) : ctx.createLinearGradient(0, 0, 46, 0)
  shade.addColorStop(0, 'rgba(84, 62, 38, 0.34)')
  shade.addColorStop(0.35, 'rgba(84, 62, 38, 0.1)')
  shade.addColorStop(1, 'rgba(84, 62, 38, 0)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, width, height)
}

/** The name of the page, and under it a line on the right. */
export function heading(ctx: Ctx, side: Side, title: string, note = '') {
  const x = textX(side)
  write(ctx, title, x, 30, { size: 25, color: INK.red, room: TEXT.width })
  if (note) write(ctx, note, x, 58, { size: 15, color: INK.soft, room: TEXT.width })
}

/** A box to tick, drawn by hand in the line that starts at `top`. */
export const BOX = 15
export function checkbox(ctx: Ctx, x: number, top: number, done: boolean) {
  const y = top + 6
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = INK.pen
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(x + 0.6, y + 0.4)
  ctx.lineTo(x + BOX, y - 0.3)
  ctx.lineTo(x + BOX - 0.5, y + BOX)
  ctx.lineTo(x - 0.3, y + BOX - 0.6)
  ctx.closePath()
  ctx.stroke()
  if (!done) return
  ctx.strokeStyle = INK.green
  ctx.lineWidth = 2.8
  ctx.beginPath()
  ctx.moveTo(x + 2.5, y + 7)
  ctx.lineTo(x + 6.5, y + 12)
  ctx.quadraticCurveTo(x + 10, y + 2, x + 19, y - 5)
  ctx.stroke()
}

/** A line through words that are done with. */
export function strike(ctx: Ctx, x: number, top: number, width: number) {
  ctx.strokeStyle = 'rgba(38, 56, 111, 0.55)'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(x - 3, top + 14)
  ctx.quadraticCurveTo(x + width / 2, top + 11.5, x + width + 3, top + 13.5)
  ctx.stroke()
}

/** A small cross, to throw something out. */
export function cross(ctx: Ctx, x: number, y: number) {
  ctx.strokeStyle = INK.pencil
  ctx.lineWidth = 1.6
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x - 4.5, y - 4.5)
  ctx.lineTo(x + 4.5, y + 4.5)
  ctx.moveTo(x + 4.5, y - 4.5)
  ctx.lineTo(x - 4.5, y + 4.5)
  ctx.stroke()
}

/** A part of the page that can be pressed, in page units. */
export interface Spot { x: number; y: number; width: number; height: number }

/** The corner that turns the leaf: lifted a little, with an arrow on it. */
export const cornerSpot = (side: Side): Spot => ({ x: side === 'left' ? 0 : PAGE.width - 58, y: PAGE.height - 50, width: 58, height: 50 })
export function corner(ctx: Ctx, side: Side) {
  const { width, height } = PAGE
  ctx.save()
  if (side === 'left') {
    ctx.translate(width, 0)
    ctx.scale(-1, 1)
  }
  ctx.fillStyle = '#e4d8bd'
  ctx.beginPath()
  ctx.moveTo(width - 34, height)
  ctx.quadraticCurveTo(width - 29, height - 27, width, height - 34)
  ctx.lineTo(width, height)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = 'rgba(96, 74, 46, 0.45)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(width - 34, height)
  ctx.quadraticCurveTo(width - 29, height - 27, width, height - 34)
  ctx.stroke()
  // The arrow, to the outside.
  ctx.strokeStyle = INK.soft
  ctx.lineWidth = 1.8
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(width - 56, height - 20)
  ctx.lineTo(width - 39, height - 20)
  ctx.moveTo(width - 45, height - 26)
  ctx.lineTo(width - 39, height - 20)
  ctx.lineTo(width - 45, height - 14)
  ctx.stroke()
  ctx.restore()
}

/** Words at the foot of a page that take you somewhere, underlined: in the middle, away from the corner, which turns one leaf. */
const FOOT = PAGE.height - 37
export const FOOT_SPOT: Spot = { x: (PAGE.width - 190) / 2, y: FOOT - 1, width: 190, height: 31 }
export function footLink(ctx: Ctx, text: string) {
  const { x, width } = FOOT_SPOT
  const middle = x + width / 2
  write(ctx, text, middle, FOOT, { size: 15, color: INK.soft, align: 'center', room: width - 8 })
  ctx.font = font(15)
  const wide = Math.min(width - 8, ctx.measureText(text).width)
  ctx.fillStyle = 'rgba(108, 114, 134, 0.55)'
  ctx.fillRect(middle - wide / 2, FOOT + 24, wide, 1)
}

/** What there is to press on the paper, stamped on it. */
export function stamp(ctx: Ctx, { x, y, width, height }: Spot, text: string, busy: boolean) {
  ctx.save()
  ctx.globalAlpha = busy ? 0.45 : 1
  ctx.strokeStyle = INK.red
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(x, y, width, height, 7)
  ctx.stroke()
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.roundRect(x + 4, y + 4, width - 8, height - 8, 4)
  ctx.stroke()
  write(ctx, text, x + width / 2, y + height / 2 - 14, { size: 19, color: INK.red, align: 'center', room: width - 14 })
  ctx.restore()
}

/** Resolves to whether the handwriting font is there for `text`. */
export const handIn = (text: string): Promise<boolean> =>
  document.fonts.load(font(), text).then(faces => faces.length > 0, () => false)
