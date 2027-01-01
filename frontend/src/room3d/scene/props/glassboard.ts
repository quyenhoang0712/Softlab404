import * as T from 'three'
import type { Lang } from '../../../shared/i18n'
import { seeded, texture } from './artwork'
import { BOARD_TITLE, JOURNEY, JOURNEY_TITLE, MILESTONES, SOFTLAB, SOFTLAB_TITLE, type Milestone, type Sticker } from './glassBoardData'
import { picture, type V3 } from '../geometry'
import { Interior, halfPi } from '../interior'
import { glassBoardCenterY, glassBoardSize, glassBoardX } from '../architecture'
import { addHitbox } from '../hitbox'

type Ctx = CanvasRenderingContext2D
type Rand = () => number

/** The board is drawn in millimetres, at two pixels each so it stays sharp up close. */
const W = glassBoardSize.width * 1000,
  H = glassBoardSize.height * 1000,
  PIXELS = 2
/** Bundled (RoomScene imports it): the handwriting fonts computers come with often lack Vietnamese letters. */
const FONT = 'Itim'
const hand = `${FONT}, "Segoe UI", system-ui, sans-serif`
const ink = {
  black: 'rgba(32, 35, 40, 0.95)',
  soft: 'rgba(32, 35, 40, 0.74)',
  blue: 'rgba(30, 78, 158, 0.95)',
  red: 'rgba(190, 50, 42, 0.92)',
  green: 'rgba(28, 122, 62, 0.95)',
}
const paper = ['#f8d27a', '#a9cdf0', '#f4b3c1', '#a9e2c1', '#f8bd7f', '#cfc0ee', '#f6e27a']

/** A marker stroke through the points, with a small tremor so no line is ruler straight. */
function stroke(ctx: Ctx, rand: Rand, points: [number, number][], color: string, width = 4, tremor = 1.6) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  const jitter = () => (rand() - 0.5) * tremor * 2
  ctx.moveTo(points[0][0] + jitter(), points[0][1] + jitter())
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1]
    const [x1, y1] = points[i]
    ctx.quadraticCurveTo((x0 + x1) / 2 + jitter(), (y0 + y1) / 2 + jitter(), x1 + jitter(), y1 + jitter())
  }
  ctx.stroke()
  ctx.restore()
}

function line(ctx: Ctx, rand: Rand, x0: number, y0: number, x1: number, y1: number, color: string, width = 4) {
  const steps = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 90))
  const pts: [number, number][] = []
  for (let i = 0; i <= steps; i++) pts.push([x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps])
  stroke(ctx, rand, pts, color, width)
}

/** The text broken into lines no wider than `width` at the font set now. */
function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word
    if (lines.length && ctx.measureText(longer).width <= width) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  return lines
}

/** Writes `text` from its first baseline down, and returns the last one. */
function write(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, width = Infinity) {
  ctx.fillStyle = color
  ctx.font = `${size}px ${hand}`
  const lines = wrap(ctx, text, width)
  lines.forEach((words, i) => ctx.fillText(words, x, y + i * size * 1.06))
  return y + (lines.length - 1) * size * 1.06
}

const STICKER = { width: 190, height: 192, pad: 14 }

function sticker(ctx: Ctx, { title, note }: Sticker, lang: Lang, x: number, y: number, color: string, tilt: number) {
  const { width: w, height: h, pad } = STICKER
  ctx.save()
  ctx.translate(x + w / 2, y + h / 2)
  ctx.rotate(tilt)
  ctx.shadowColor = 'rgba(40, 34, 26, 0.28)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetX = 4
  ctx.shadowOffsetY = 7
  ctx.fillStyle = color
  // The free bottom edge curls slightly away from the glass.
  ctx.beginPath()
  ctx.moveTo(-w / 2, -h / 2)
  ctx.lineTo(w / 2, -h / 2)
  ctx.lineTo(w / 2, h / 2 - 6)
  ctx.quadraticCurveTo(0, h / 2 + 6, -w / 2, h / 2)
  ctx.closePath()
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = 'rgba(0, 0, 0, 0.05)'
  ctx.fillRect(-w / 2, -h / 2, w, 24)

  // The title as large as it goes: no word past the edge, and clear of the note.
  const room = h - 36 - (note ? 46 : 14)
  let size = 36
  for (; size > 24; size -= 1) {
    ctx.font = `${size}px ${hand}`
    const lines = wrap(ctx, title[lang], w - 2 * pad)
    if (lines.length * size * 1.06 <= room && lines.every(words => ctx.measureText(words).width <= w - 2 * pad)) break
  }
  write(ctx, title[lang], -w / 2 + pad, -h / 2 + 32 + size * 0.86, size, ink.black, w - 2 * pad)
  if (note) write(ctx, note[lang], -w / 2 + pad, h / 2 - 18, 26, ink.soft)
  ctx.restore()
}

/** A heading and seven stickers under it, in two columns from `x`. */
function stickers(ctx: Ctx, rand: Rand, heading: string, list: readonly Sticker[], lang: Lang, x: number, shift: number) {
  write(ctx, heading, x + 62, 74, 36, ink.blue)
  list.forEach((one, i) => {
    sticker(ctx, one, lang, x + (i % 2) * 204, 100 + Math.floor(i / 2) * 206, paper[(i + shift) % paper.length], (rand() - 0.5) * 0.06)
  })
}

/** Ticked, under way (three dots) or still to come (an open ring): drawn, as few fonts have the signs. */
function mark(ctx: Ctx, rand: Rand, state: Milestone['state'], x: number, y: number) {
  if (state === 'done') stroke(ctx, rand, [[x, y - 12], [x + 11, y], [x + 32, y - 30]], ink.green, 5.5, 1)
  else if (state === 'doing') {
    ctx.fillStyle = ink.red
    for (const dx of [3, 16, 29]) {
      ctx.beginPath()
      ctx.arc(x + dx, y - 8, 4.4, 0, Math.PI * 2)
      ctx.fill()
    }
  } else {
    ctx.strokeStyle = ink.blue
    ctx.lineWidth = 4.5
    ctx.beginPath()
    ctx.arc(x + 16, y - 12, 13, 0, Math.PI * 2)
    ctx.stroke()
  }
}

function plan(ctx: Ctx, rand: Rand, lang: Lang) {
  const x = 462, width = 526
  write(ctx, BOARD_TITLE[lang], x, 84, 42, ink.black)
  line(ctx, rand, x, 104, x + ctx.measureText(BOARD_TITLE[lang]).width, 101, ink.red, 4)
  const tint = { done: ink.green, doing: ink.red, next: ink.blue }
  let y = 182
  for (const { state, when, what } of MILESTONES) {
    mark(ctx, rand, state, x, y)
    write(ctx, when[lang], x + 52, y, 33, tint[state])
    // What is not done yet has no date: its text starts on a line of its own.
    if (state === 'done') y = write(ctx, what[lang], x + 168, y, 33, ink.black, width - 168) + 86
    else y = write(ctx, what[lang], x + 52, y + 41, 33, ink.black, width - 52) + 78
  }
}

function paintGlassBoard(ctx: Ctx, lang: Lang) {
  // The same stream for both languages, so nothing but the words changes.
  const rand = seeded(5121)
  const base = ctx.createLinearGradient(0, 0, W, H)
  base.addColorStop(0, '#fbfcfb')
  base.addColorStop(0.6, '#f3f5f3')
  base.addColorStop(1, '#eceeec')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, W, H)
  // Glass catches the room: two soft diagonal sheens, under the writing so they never pale it.
  for (const [x, w, a] of [[300, 190, 0.2], [980, 110, 0.14]] as const) {
    ctx.save()
    const sheen = ctx.createLinearGradient(x, 0, x + w, 0)
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0)')
    sheen.addColorStop(0.5, `rgba(255, 255, 255, ${a})`)
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.transform(1, 0, -0.42, 1, 0, 0)
    ctx.fillStyle = sheen
    ctx.fillRect(x, 0, w, H)
    ctx.restore()
  }
  ctx.textBaseline = 'alphabetic'

  stickers(ctx, rand, JOURNEY_TITLE[lang], JOURNEY, lang, 30, 0)
  stickers(ctx, rand, SOFTLAB_TITLE[lang], SOFTLAB, lang, 1026, 3)
  plan(ctx, rand, lang)
}

export interface GlassBoard {
  /** Writes the board in `lang`, and calls `painted` whenever that changed it: now, or once its font is in. */
  setLang(lang: Lang, painted: () => void): void
}

/**
 * A frameless white glass board on the door wall, between the back bookcase and the door: the way to SoftLab on
 * the left, its parts on the right, its plan between them (glassBoardData). Brushed standoffs hold it proud of the plaster.
 */
export function glassBoard(scene: Interior): GlassBoard {
  // All of it in one group: it comes out of the room as one thing (heldObject).
  const group = scene.group('whiteboard')
  group.userData.interactiveId = 'whiteboard'
  let lang: Lang = 'en'
  let fontIn = false
  const draw = (ctx: Ctx) => {
    ctx.setTransform(PIXELS, 0, 0, PIXELS, 0, 0)
    paintGlassBoard(ctx, lang)
  }
  const map = texture(W * PIXELS, H * PIXELS, draw)
  map.anisotropy = 8
  const repaint = () => {
    draw((map.image as HTMLCanvasElement).getContext('2d')!)
    map.needsUpdate = true
  }
  scene.layer('whiteboard', () => board(scene, group, map))
  return {
    setLang(next, painted) {
      if (next !== lang) {
        lang = next
        repaint()
        painted()
      }
      if (fontIn) return
      // Some letters are in a file of their own (Vietnamese): ask for all that the board uses.
      const all = JSON.stringify([BOARD_TITLE, JOURNEY_TITLE, SOFTLAB_TITLE, JOURNEY, SOFTLAB, MILESTONES])
      document.fonts.load(`40px ${FONT}`, all).then(faces => {
        if (fontIn || !faces.length) return
        fontIn = true
        repaint()
        painted()
      }, () => {}) // Without it, the computer's own font stays.
    },
  }
}

function board(scene: Interior, group: T.Group, map: T.Texture) {
  const wallFace = -2.82
  const { width: w, height: h } = glassBoardSize
  const cx = glassBoardX,
    cy = glassBoardCenterY
  const glassBack = wallFace + 0.035
  const glassFront = glassBack + 0.01

  // Green-tinged edge of a low-iron glass panel, seen only from the side.
  scene.part('block', 'matte', '#cfded6', [cx, cy, (glassBack + glassFront) / 2], [w, h, glassFront - glassBack])
  const face = picture(group, [w, h], [cx, cy, glassFront + 0.0008], [0, 0, 0],
    new T.MeshStandardMaterial({ map, roughness: 0.2, metalness: 0.02 }))
  face.raycast = () => {}
  // A thin box takes the pointer.
  addHitbox(group, new T.Box3(
    new T.Vector3(cx - w / 2, cy - h / 2, glassBack),
    new T.Vector3(cx + w / 2, cy + h / 2, glassFront + 0.012),
  ), { id: 'whiteboard', pad: 0.008 })

  const steel = '#c3c1b9'
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const at: V3 = [cx + sx * (w / 2 - 0.06), cy + sy * (h / 2 - 0.06), 0]
      scene.part('cylinder', 'metal', steel, [at[0], at[1], (wallFace + glassBack) / 2], [0.026, glassBack - wallFace, 0.026], [halfPi, 0, 0])
      scene.part('cylinder', 'metal', steel, [at[0], at[1], glassFront + 0.008], [0.036, 0.014, 0.036], [halfPi, 0, 0])
    }
  }
}
