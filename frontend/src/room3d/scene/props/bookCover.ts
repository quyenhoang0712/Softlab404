import type { ShelfBook } from '../../../shared/config/shelfBooks'
import type { Lang } from '../../../shared/i18n'
import { seeded } from './seeded'

// How a book of the shelf is bound: its cloth or leather, and what is blocked on it in gold. Drawn on a canvas, for the
// book on the 3D shelf and for the same book open on the page, so that they are one book.

export const SANS = '"Inter", "SF Pro Text", -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif'
const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, Menlo, monospace'
export const GOLD = '#e3c27a'

/** What a book is bound in, near white: the book's colour is laid over it. */
interface Grain {
  size: number
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
}

/** Woven cloth, near white: the book's colour is laid over it. */
export const CLOTH: Grain = {
  size: 128,
  paint: (ctx, w, h) => {
    const next = seeded(903)
    ctx.fillStyle = '#e9e6e0'
    ctx.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      const over = ((x + y) / 2) % 2 === 0
      const v = Math.round((over ? 236 : 188) + next() * 19)
      ctx.fillStyle = `rgb(${v},${v},${v})`
      ctx.fillRect(x, y, 2, 2)
    }
  },
}

/** Leather: soft pebbles, near white. */
export const LEATHER: Grain = {
  size: 256,
  paint: (ctx, w, h) => {
    const next = seeded(5521)
    ctx.fillStyle = '#d9d5cf'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 2600; i++) {
      const v = Math.round(168 + next() * 87)
      ctx.fillStyle = `rgba(${v},${v},${v},0.5)`
      ctx.beginPath()
      ctx.ellipse(next() * w, next() * h, 1.6 + next() * 3.4, 1.2 + next() * 2.4, next() * 3, 0, Math.PI * 2)
      ctx.fill()
    }
  },
}

/** The largest size, up to `most`, at which `text` is no longer than `room`: a title is never cut. */
export function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, most: number, room: number) {
  ctx.font = font(most)
  const wide = ctx.measureText(text).width
  const px = wide > room ? most * room / wide : most
  ctx.font = font(px)
  return px
}

export function laidCloth(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, grain: CanvasImageSource, tile: number) {
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'multiply'
  for (let y = 0; y < h; y += tile) for (let x = 0; x < w; x += tile) ctx.drawImage(grain, x, y, tile, tile)
  ctx.globalCompositeOperation = 'source-over'
}

/** A small network of three layers, every node joined to every one of the next. */
function paintNetwork(ctx: CanvasRenderingContext2D, cx: number, w: number, h: number) {
  const layers = [3, 4, 3].map((n, i) => Array.from({ length: n }, (_, k) => [cx + (i - 1) * w * 0.17, h * 0.27 + (k - (n - 1) / 2) * h * 0.062] as const))
  ctx.globalAlpha = 0.55
  ctx.lineWidth = w * 0.0035
  for (let i = 0; i < 2; i++) for (const [ax, ay] of layers[i]) for (const [bx, by] of layers[i + 1]) {
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  for (const [x, y] of layers.flat()) {
    ctx.beginPath()
    ctx.arc(x, y, w * 0.017, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** Lines of a program, set in by their indents, after a prompt. */
function paintCode(ctx: CanvasRenderingContext2D, cx: number, w: number, h: number) {
  const left = cx - w * 0.2
  ctx.lineWidth = w * 0.012
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(left, h * 0.172)
  ctx.lineTo(left + w * 0.045, h * 0.195)
  ctx.lineTo(left, h * 0.218)
  ctx.stroke()
  const lines = [[0.09, 0.31], [0.04, 0.3], [0.1, 0.24], [0.1, 0.31], [0.04, 0.17]] as const
  lines.forEach(([indent, long], i) => {
    const y = h * (0.195 + i * 0.042)
    ctx.beginPath()
    ctx.moveTo(left + w * indent, y)
    ctx.lineTo(left + w * (indent + long * 0.36), y)
    ctx.moveTo(left + w * (indent + long * 0.36 + 0.035), y)
    ctx.lineTo(left + w * (indent + long), y)
    ctx.stroke()
  })
}

/** An eye, found: the four corners of a detector's box around it. */
function paintEye(ctx: CanvasRenderingContext2D, cx: number, w: number, h: number) {
  const cy = h * 0.25, reach = w * 0.2, up = w * 0.15, corner = w * 0.06
  ctx.lineWidth = w * 0.012
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    ctx.moveTo(cx + x * (reach - corner), cy + y * up)
    ctx.lineTo(cx + x * reach, cy + y * up)
    ctx.lineTo(cx + x * reach, cy + y * (up - corner))
  }
  ctx.moveTo(cx - w * 0.14, cy)
  ctx.quadraticCurveTo(cx, cy - w * 0.155, cx + w * 0.14, cy)
  ctx.quadraticCurveTo(cx, cy + w * 0.155, cx - w * 0.14, cy)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy, w * 0.047, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy, w * 0.019, 0, Math.PI * 2)
  ctx.fill()
}

/** The front board: its cloth or leather, blocked in gold. */
export function paintFront(ctx: CanvasRenderingContext2D, w: number, h: number, book: ShelfBook, lang: Lang, grain: CanvasImageSource) {
  laidCloth(ctx, w, h, book.color, grain, book.leather ? 128 : 64)
  // The groove where the board bends open.
  const groove = ctx.createLinearGradient(0, 0, w * 0.12, 0)
  groove.addColorStop(0, 'rgba(0,0,0,0.1)')
  groove.addColorStop(0.55, 'rgba(0,0,0,0.5)')
  groove.addColorStop(0.8, 'rgba(255,255,255,0.12)')
  groove.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = groove
  ctx.fillRect(0, 0, w * 0.12, h)
  const cx = w * 0.55
  ctx.strokeStyle = ctx.fillStyle = GOLD
  if (book.id === 'python') paintCode(ctx, cx, w, h)
  else if (book.id === 'cv') paintEye(ctx, cx, w, h)
  else paintNetwork(ctx, cx, w, h)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // A name of two words stands on two lines, as large as the longer one allows.
  const lines = book.name.split(' ')
  const longest = lines.reduce((a, b) => (b.length > a.length ? b : a))
  const px = fit(ctx, longest, size => `700 ${size}px ${MONO}`, w * 0.2, w * 0.7)
  lines.forEach((line, i) => ctx.fillText(line, cx, h * 0.55 + (i - (lines.length - 1)) * px * 1.05))
  ctx.fillRect(cx - w * 0.08, h * 0.625, w * 0.16, Math.max(2, h * 0.003))
  fit(ctx, book.title[lang], px => `500 ${px}px ${SANS}`, w * 0.072, w * 0.72)
  ctx.fillText(book.title[lang], cx, h * 0.68)
}

const grains = new Map<Grain, HTMLCanvasElement>()
function grainOf(book: ShelfBook) {
  const grain = book.leather ? LEATHER : CLOTH
  let canvas = grains.get(grain)
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.width = canvas.height = grain.size
    grain.paint(canvas.getContext('2d')!, grain.size, grain.size)
    grains.set(grain, canvas)
  }
  return canvas
}

/** The front board, `w` by `h` pixels, on a canvas of the page. */
export function drawFront(canvas: HTMLCanvasElement, w: number, h: number, book: ShelfBook, lang: Lang) {
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (ctx) paintFront(ctx, w, h, book, lang, grainOf(book))
}

const cloths = new Map<string, string>()
/** A book's plain cloth or leather, as a picture to tile. */
export function clothUrl(book: ShelfBook): string {
  let url = cloths.get(book.id)
  if (!url) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (ctx) laidCloth(ctx, 128, 128, book.color, grainOf(book), book.leather ? 128 : 64)
    url = canvas.toDataURL()
    cloths.set(book.id, url)
  }
  return url
}
