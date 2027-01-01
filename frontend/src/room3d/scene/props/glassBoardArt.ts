import type { Lang } from '../../../shared/i18n'
import { glassBoardSize } from '../architecture'
import { badge, pipHead } from './glassBoardBadges'
import { FIGURES, GOAL, JOURNEY, MILESTONES, PROJECTS, ROAD, SOFTLAB, TEXT, type Figure, type Project, type Sticker, type Words } from './glassBoardData'
import { arrow, at, dot, fit, flat, font, ink, lift, line, ring, stroke, tape, tickBox, write, type Ctx, type Point, type Rand } from './marker'
import { seeded } from './seeded'

/** The board in millimetres, from its top left corner. */
export const W = glassBoardSize.width * 1000,
  H = glassBoardSize.height * 1000

const PAPER = ['#ffd95e', '#8fc7ff', '#ff9fb6', '#8fe3ae', '#ffb566', '#c7b2ff', '#fff07a']
const NOTE = { width: 129, height: 126, pad: 10 }

interface Spot { x: number; y: number; tilt: number; color: string; held: 'magnet' | 'tape' }

/** Where the seven notes of a column hang: two by two, crooked, each a little over its neighbours. */
function spots(left: number, seed: number): Spot[] {
  const rand = seeded(seed)
  return Array.from({ length: 7 }, (_, i) => ({
    x: left + NOTE.width / 2 + (i % 2) * 124 + (rand() - 0.5) * 9 + (i === 6 ? 58 : 0),
    y: 336 + Math.floor(i / 2) * 127 + (i % 2) * 7 + (rand() - 0.5) * 6,
    tilt: (rand() - 0.5) * 0.17,
    color: PAPER[(i * 3 + seed) % PAPER.length],
    held: i % 3 === 1 ? 'tape' : 'magnet',
  }))
}
const LEFT = spots(36, 11),
  RIGHT = spots(1160, 24)

/** The magnets, which are real ones on the glass (glassboard.ts): where they sit, and their colours. */
export const MAGNETS: readonly { x: number; y: number; color: string }[] = [...LEFT, ...RIGHT]
  .filter(spot => spot.held === 'magnet')
  .map(({ x, y, tilt }, i) => ({
    x: x + Math.sin(tilt) * 52, y: y - Math.cos(tilt) * 52,
    color: ['#c8372d', '#23262b', '#1f56ad', '#1d8a48', '#e0a100'][i % 5],
  }))

function sticker(ctx: Ctx, rand: Rand, { title, note }: Sticker, lang: Lang, { x, y, tilt, color, held }: Spot) {
  const { width: w, height: h, pad } = NOTE
  at(ctx, x, y, tilt, () => {
    lift(ctx, 3.6, 0.34)
    ctx.fillStyle = color
    // Held at the top, free at the bottom: that edge curls off the glass.
    ctx.beginPath()
    ctx.moveTo(-w / 2, -h / 2)
    ctx.lineTo(w / 2, -h / 2)
    ctx.lineTo(w / 2, h / 2 - 5)
    ctx.quadraticCurveTo(w * 0.1, h / 2 + 5, -w / 2, h / 2)
    ctx.closePath()
    ctx.fill()
    flat(ctx)
    const shade = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
    shade.addColorStop(0, 'rgba(70, 50, 20, 0.1)')
    shade.addColorStop(0.2, 'rgba(70, 50, 20, 0)')
    shade.addColorStop(0.8, 'rgba(255, 255, 255, 0)')
    shade.addColorStop(1, 'rgba(255, 255, 255, 0.28)')
    ctx.fillStyle = shade
    ctx.fill()
    const top = -h / 2 + 22
    const size = fit(ctx, title[lang], w - 2 * pad, h - 30 - (note ? 32 : 6), 24, 16)
    write(ctx, title[lang], -w / 2 + pad, top + size * 0.82, size, ink.black, { width: w - 2 * pad })
    if (note) write(ctx, note[lang], -w / 2 + pad, h / 2 - 18, 17.5, ink.soft)
    if (held === 'tape') tape(ctx, rand, 0, -h / 2 + 2, 54, 19, (rand() - 0.5) * 0.16)
  })
}

/** A heading on a strip of masking tape, and the notes under it. */
function column(ctx: Ctx, rand: Rand, heading: Words, list: readonly Sticker[], lang: Lang, x: number, places: readonly Spot[]) {
  font(ctx, 25)
  tape(ctx, rand, x, 251, ctx.measureText(heading[lang]).width + 44, 34, -0.02, 'rgba(240, 226, 178, 0.95)')
  at(ctx, x, 251, -0.02, () => write(ctx, heading[lang], 0, 8.5, 25, ink.blue, { align: 'center' }))
  list.forEach((one, i) => sticker(ctx, rand, one, lang, places[i]))
}

/** The chequered flag at the end of the road. */
function flag(ctx: Ctx, rand: Rand, x: number, y: number) {
  line(ctx, rand, [x, y], [x - 2, y - 112], ink.black, 4.5, 0.5)
  const cell = 11.5
  for (let row = 0; row < 4; row++) for (let col = 0; col < 6; col++) {
    const wave = (c: number) => Math.sin(c * 0.95) * 4.5
    ctx.fillStyle = (row + col) % 2 ? '#fbfbf8' : ink.black
    ctx.beginPath()
    const left = x + col * cell, top = y - 110 + row * cell
    ctx.moveTo(left, top + wave(col))
    ctx.lineTo(left + cell, top + wave(col + 1))
    ctx.lineTo(left + cell, top + cell + wave(col + 1))
    ctx.lineTo(left, top + cell + wave(col))
    ctx.fill()
  }
  const edge = (row: number): Point[] => Array.from({ length: 7 }, (_, col) => [x + col * cell, y - 110 + row * cell + Math.sin(col * 0.95) * 4.5])
  stroke(ctx, rand, edge(0), ink.black, 2.4, 0.3)
  stroke(ctx, rand, edge(4), ink.black, 2.4, 0.3)
  line(ctx, rand, edge(0)[6], edge(4)[6], ink.black, 2.4, 0.3)
  // The mound it stands on.
  stroke(ctx, rand, [[x - 32, y + 5], [x - 14, y - 3], [x, y - 1], [x + 15, y - 4], [x + 34, y + 5]], ink.green, 4)
}

/** The road from the first stop up to the flag: walked as far as where PIP stands, dashed from there. */
function road(ctx: Ctx, rand: Rand, lang: Lang) {
  const stops: Point[] = [[124, 152], [344, 146], [572, 142]]
  const end: Point = [926, 150]
  const way = (from: Point, to: Point, sag: number, bends = 1): Point[] => Array.from({ length: 8 * bends + 1 }, (_, i) => {
    const k = i / (8 * bends)
    return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k + Math.sin(k * bends * Math.PI * 2) * sag]
  })
  const here = ROAD.findIndex(stop => stop.here)
  for (let i = 0; i < stops.length; i++) {
    // What is still to walk is the long way.
    const points = i < here ? way(stops[i], stops[i + 1], i % 2 ? -13 : 13) : way([stops[i][0] + 100, stops[i][1] + 18], [end[0] - 62, end[1]], 22, 2)
    if (i < here) {
      stroke(ctx, rand, points, 'rgba(29, 138, 72, 0.28)', 15, 0.8)
      stroke(ctx, rand, points, ink.green, 4.4)
    } else {
      ctx.save()
      ctx.setLineDash([15, 13])
      stroke(ctx, rand, points, ink.orange, 4.4, 0.5)
      ctx.restore()
    }
  }
  arrow(ctx, rand, [[end[0] - 62, end[1]], [end[0] - 38, end[1] + 3]], ink.orange, 4.4, 15)

  write(ctx, TEXT.road[lang], 46, 68, 31, ink.green)
  line(ctx, rand, [46, 78], [48 + ctx.measureText(TEXT.road[lang]).width, 75], ink.green, 3.4)
  ROAD.forEach(({ title, note, here: now }, i) => {
    const [x, y] = stops[i]
    if (now) {
      at(ctx, x, y - 32, -0.05, () => { ctx.scale(1.18, 1.18); pipHead(ctx, rand, ink.black) })
      ring(ctx, rand, x, y + 33, 92, 24, ink.red, 3.6)
      write(ctx, TEXT.here[lang], x + 92, y - 62, 27, ink.red)
      arrow(ctx, rand, [[x + 88, y - 68], [x + 66, y - 70], [x + 46, y - 52]], ink.red, 3, 11)
    } else {
      dot(ctx, x, y, 11, '#fff')
      ring(ctx, rand, x, y, 11, 11, ink.green, 4)
      stroke(ctx, rand, [[x - 5, y], [x - 1, y + 5], [x + 9, y - 9]], ink.green, 4, 0.3)
    }
    const last = write(ctx, title[lang], x, y + 41, 25, ink.black, { align: 'center', width: now ? Infinity : 176 })
    if (note) write(ctx, note[lang], x, last + 21, 18, ink.soft, { align: 'center' })
  })

  flag(ctx, rand, end[0], end[1])
  const left = 1004, room = W - 46 - left
  write(ctx, TEXT.goal[lang], left + 4, 62, 27, ink.red)
  const size = fit(ctx, GOAL[lang], room, 110, 84, 50)
  write(ctx, GOAL[lang], left, 138, size, ink.blue)
  const wide = ctx.measureText(GOAL[lang]).width
  line(ctx, rand, [left + 2, 161], [left + wide, 156], ink.red, 5)
  line(ctx, rand, [left + 26, 173], [left + wide - 16, 168], ink.red, 3.6)
  // Rays round it: this is the one that matters.
  for (const [x, y, dx, dy] of [[left + wide - 42, 62, 10, -20], [left + wide - 16, 68, 20, -14], [left + wide + 2, 88, 22, -4]]) {
    line(ctx, rand, [x, y], [x + dx, y + dy], ink.orange, 4)
  }
}

function figures(ctx: Ctx, rand: Rand, list: readonly Figure[], lang: Lang) {
  const colors = [ink.orange, ink.blue, ink.green, ink.red, ink.purple]
  const from = 322, cell = 806 / list.length
  list.forEach(({ count, what }, i) => {
    const x = from + cell * (i + 0.5)
    at(ctx, x, 290, (rand() - 0.5) * 0.05, () => {
      write(ctx, String(count), 0, 0, 55, colors[i % colors.length], { align: 'center' })
      const wide = ctx.measureText(String(count)).width
      if (i % 2) line(ctx, rand, [-wide / 2 - 5, 8], [wide / 2 + 7, 5], colors[i % colors.length], 3.4)
      else ring(ctx, rand, 0, -19, wide / 2 + 19, 31, colors[i % colors.length], 2.8)
    })
    write(ctx, what[lang], x, 334, 19.5, ink.black, { align: 'center' })
    if (i) line(ctx, rand, [x - cell / 2, 254], [x - cell / 2 - 2, 334], 'rgba(35, 38, 43, 0.2)', 2)
  })
}

function badges(ctx: Ctx, rand: Rand, lang: Lang) {
  const perRow = 5, cell = 161
  MILESTONES.forEach((one, i) => {
    badge(ctx, rand, one, lang, 403 + (i % perRow) * cell, 418 + Math.floor(i / perRow) * 200 + (i % 2 ? 5 : -2))
  })
  // A bracket over the ones to unlock, with what they are.
  const first = MILESTONES.findIndex(one => !one.when)
  if (first < 0) return
  const from = 403 + (first % perRow) * cell - 70
  write(ctx, TEXT.next[lang], from + 184, 549, 21, ink.purple, { align: 'center' })
  font(ctx, 21)
  const half = ctx.measureText(TEXT.next[lang]).width / 2 + 12
  stroke(ctx, rand, [[from, 560], [from + 3, 545], [from + 90, 542], [from + 184 - half, 543]], ink.purple, 2.6)
  arrow(ctx, rand, [[from + 184 + half, 543], [from + 385, 542], [from + 455, 545], [from + 459, 561]], ink.purple, 2.6, 10)
}

/** Where what is being made is written: from beside PIP to the far edge. */
const DOING = { left: 268, right: W - 46, bar: 560, top: 796, step: 64 }

/** A long bar filled in by hand, as far as its parts are done, and the parts under it, all on one line. */
function project(ctx: Ctx, rand: Rand, { name, parts, list }: Project, lang: Lang, y: number, color: string) {
  const done = parts.filter(part => part.done).length
  const x = DOING.bar, width = DOING.right - 92 - x, height = 22, filled = (width * done) / parts.length
  write(ctx, name[lang], DOING.left, y + 20, fit(ctx, name[lang], x - DOING.left - 16, 30, 25, 17), ink.black)
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, filled, height)
  ctx.clip()
  ctx.globalAlpha = 0.3
  ctx.fillStyle = color
  ctx.fillRect(x, y, filled, height)
  ctx.globalAlpha = 1
  for (let along = x - 12; along < x + filled; along += 8.5) line(ctx, rand, [along, y + height + 2], [along + 15, y - 2], color, 4.4, 0.8)
  ctx.restore()
  const box: Point[] = [[x, y], [x + width, y - 1], [x + width + 1, y + height], [x - 1, y + height + 1], [x, y - 2]]
  for (let i = 1; i < box.length; i++) line(ctx, rand, box[i - 1], box[i], ink.black, 2.8, 0.7)
  write(ctx, `${done}/${parts.length}`, DOING.right, y + 22, 30, color, { align: 'right' })

  const before = list === 'left' ? `${TEXT.left[lang]} ` : ''
  const shown = list === 'all' ? parts : parts.filter(one => !one.done)
  const room = DOING.right - DOING.left
  const long = (size: number) => {
    font(ctx, size)
    return ctx.measureText(before).width + shown.reduce((sum, part) => sum + size + 6 + ctx.measureText(part.what[lang]).width, 0)
  }
  // As large as leaves it on the board, and spread over the whole line.
  let size = 18
  while (size > 11 && long(size) + 10 * (shown.length - 1) > room) size -= 0.5
  const apart = Math.min(30, (room - long(size)) / Math.max(1, shown.length - 1))
  const below = y + height + 22
  let at = DOING.left
  const word = (text: string) => {
    write(ctx, text, at, below, size, ink.soft)
    at += ctx.measureText(text).width
  }
  if (before) word(before)
  for (const part of shown) {
    tickBox(ctx, rand, at, below - size * 0.68, size * 0.68, part.done)
    at += size + 6
    word(part.what[lang])
    at += apart
  }
}

/** What was rubbed out and never quite went: wide pale sweeps of the cloth, and a ghost of the strokes under them. */
function smudges(ctx: Ctx, rand: Rand) {
  const sweep = (x: number, y: number, wide: number, color: string) => {
    for (let i = 0; i < 4; i++) {
      const dy = i * 11
      stroke(ctx, rand, [[x, y + dy + 10], [x + wide * 0.3, y + dy], [x + wide * 0.7, y + dy + 3], [x + wide, y + dy - 9]], color, 17, 3)
    }
  }
  sweep(890, 745, 150, 'rgba(31, 86, 173, 0.035)')
  sweep(338, 745, 210, 'rgba(207, 58, 46, 0.028)')
  sweep(742, 196, 170, 'rgba(35, 38, 43, 0.026)')
}

/** PIP, cheering beside it. */
function cheer(ctx: Ctx, rand: Rand, lang: Lang) {
  const px = 98, py = 926
  at(ctx, px, py, 0.06, () => {
    ctx.scale(1.3, 1.3)
    pipHead(ctx, rand, ink.black)
    for (const side of [-1, 1]) line(ctx, rand, [side * 16, 23], [side * 16, 29], ink.black, 3, 0.2)
  })
  stroke(ctx, rand, [[px - 31, py + 10], [px - 43, py - 2], [px - 48, py - 20]], ink.black, 4)
  stroke(ctx, rand, [[px + 33, py + 9], [px + 45, py - 5], [px + 49, py - 22]], ink.black, 4)
  font(ctx, 22)
  const wide = ctx.measureText(TEXT.cheer[lang]).width / 2 + 13
  const x = 186, y = 868
  const bubble: Point[] = [[x - wide * 0.5, y + 22], [x, y + 24], [x + wide * 0.8, y + 20], [x + wide, y], [x + wide * 0.8, y - 19], [x, y - 23], [x - wide * 0.8, y - 19], [x - wide, y - 2], [x - wide * 0.86, y + 13], [x - wide + 2, y + 33], [x - wide * 0.5, y + 22]]
  stroke(ctx, rand, bubble, ink.black, 2.8, 0.5)
  write(ctx, TEXT.cheer[lang], x, y + 7, 22, ink.orange, { align: 'center' })
}

/** The window and the lamps on the glass: pale slanted bands over everything, too faint to cost a word. */
function reflections(ctx: Ctx) {
  for (const [x, wide, strength] of [[210, 170, 0.13], [405, 44, 0.1], [1000, 250, 0.12]]) {
    ctx.save()
    ctx.transform(1, 0, -0.42, 1, 0, 0)
    const sheen = ctx.createLinearGradient(x, 0, x + wide, 0)
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0)')
    sheen.addColorStop(0.12, `rgba(255, 255, 255, ${strength})`)
    sheen.addColorStop(0.85, `rgba(255, 255, 255, ${strength * 0.6})`)
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = sheen
    ctx.fillRect(x, 0, wide, H)
    ctx.restore()
  }
}

export function paintGlassBoard(ctx: Ctx, lang: Lang) {
  // The same stream for both languages, so nothing but the words changes.
  const rand = seeded(5121)
  const glass = ctx.createLinearGradient(0, 0, W, H)
  glass.addColorStop(0, '#fcfdfc')
  glass.addColorStop(0.6, '#f4f7f5')
  glass.addColorStop(1, '#e9eeeb')
  ctx.fillStyle = glass
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'alphabetic'

  smudges(ctx, rand)
  road(ctx, rand, lang)
  column(ctx, rand, TEXT.journey, JOURNEY, lang, 164, LEFT)
  column(ctx, rand, TEXT.softlab, SOFTLAB, lang, 1288, RIGHT)
  figures(ctx, rand, FIGURES, lang)
  badges(ctx, rand, lang)

  write(ctx, TEXT.doing[lang], 46, 822, 31, ink.red)
  line(ctx, rand, [46, 832], [48 + ctx.measureText(TEXT.doing[lang]).width, 829], ink.red, 3.4)
  const bars = [ink.green, ink.blue, ink.orange]
  PROJECTS.forEach((one, i) => project(ctx, rand, one, lang, DOING.top + i * DOING.step, bars[i % bars.length]))
  cheer(ctx, rand, lang)
  reflections(ctx)
}
