import type { Lang } from '../../../shared/i18n'
import type { BadgeIcon, Milestone } from './glassBoardData'
import { at, corners, dot, flat, ink, lift, line, ring, stroke, write, type Ctx, type Point, type Rand } from './marker'

/** Each badge's colour: its paper, and the darker ink of its rim and ribbon. */
const COLORS: Record<BadgeIcon, readonly [paper: string, rim: string]> = {
  hand: ['#ffc94d', '#c47a00'],
  room: ['#7db8f5', '#1f5fae'],
  pip: ['#8ad8a4', '#1d8048'],
  heart: ['#ff9fb2', '#c9304f'],
  books: ['#ffb07a', '#c2551a'],
  computer: ['#c3b0f2', '#6a41b0'],
  keys: ['#7edbd3', '#13807a'],
  question: ['#dfe2e5', ink.pencil],
  notes: ['#dfe2e5', ink.pencil],
  phone: ['#dfe2e5', ink.pencil],
}

type Pen = (points: readonly Point[], color?: string, width?: number) => void

/** Small drawings, each within 30 of the middle. */
const ICONS: Record<BadgeIcon, (ctx: Ctx, rand: Rand, color: string) => void> = {
  hand(ctx, rand, color) {
    // The palm and fingers as the camera sees them: joints, and the bones between.
    const wrist: Point = [0, 27]
    const fingers: Point[][] = [
      [[-13, 14], [-21, 5], [-27, -4]],
      [[-10, -2], [-13, -14], [-15, -25]],
      [[-1, -5], [-1, -18], [-1, -29]],
      [[8, -2], [11, -14], [13, -25]],
      [[15, 4], [20, -5], [24, -14]],
    ]
    for (const joints of fingers) line(ctx, rand, wrist, joints[0], color, 2.4, 0.3)
    stroke(ctx, rand, fingers.map(joints => joints[0]), color, 2.4, 0.3)
    for (const joints of fingers) corners(ctx, rand, joints, color, 2.8, 0.3)
    for (const [x, y] of [wrist, ...fingers.flat()]) dot(ctx, x, y, 2.9, ink.red)
  },
  room(ctx, rand, color) {
    const pen: Pen = (points, c = color, width = 2.6) => corners(ctx, rand, points, c, width, 0.35)
    ctx.fillStyle = 'rgba(255, 201, 77, 0.55)'
    ctx.beginPath()
    for (const [x, y] of [[0, 4], [25, 15], [0, 27], [-25, 15]] as const) ctx.lineTo(x, y)
    ctx.fill()
    pen([[0, 4], [25, 15], [0, 27], [-25, 15], [0, 4]])
    pen([[-25, 15], [-25, -14], [0, -26], [25, -14], [25, 15]])
    pen([[0, 4], [0, -26]])
    pen([[-19, -5], [-7, -11], [-7, -1], [-19, 5], [-19, -5]], ink.blue, 2)
    pen([[9, 7], [9, -9], [17, -5], [17, 11]], ink.red, 2)
  },
  pip(ctx, rand, color) { pipHead(ctx, rand, color) },
  heart(ctx, rand, color) {
    ctx.fillStyle = 'rgba(207, 58, 46, 0.82)'
    ctx.beginPath()
    ctx.moveTo(0, 25)
    ctx.bezierCurveTo(-40, -2, -24, -34, 0, -13)
    ctx.bezierCurveTo(24, -34, 40, -2, 0, 25)
    ctx.fill()
    stroke(ctx, rand, [[0, 26], [-20, 9], [-27, -8], [-20, -21], [-8, -20], [0, -12], [8, -20], [20, -21], [27, -8], [20, 9], [0, 26]], color, 2.4, 0.5)
    dot(ctx, -8, -4, 2.6, '#fff')
    dot(ctx, 8, -4, 2.6, '#fff')
    stroke(ctx, rand, [[-8, 4], [-3, 9], [3, 9], [8, 4]], '#fff', 2.4, 0.2)
  },
  books(ctx, rand, color) {
    const book = (x: number, w: number, h: number, fill: string) => {
      ctx.fillStyle = fill
      ctx.fillRect(x, 20 - h, w, h)
      corners(ctx, rand, [[x, 20], [x, 20 - h], [x + w, 20 - h], [x + w, 20]], color, 2, 0.3)
      line(ctx, rand, [x + 2, 27 - h], [x + w - 2, 27 - h], color, 1.4, 0.2)
    }
    book(-25, 10, 41, '#f4c64a')
    book(-14, 9, 35, '#6fa8e6')
    book(-4, 11, 44, '#6cc58c')
    at(ctx, 20, 20, -0.24, () => at(ctx, -10, -20, 0, () => book(0, 10, 38, '#ee8096')))
    line(ctx, rand, [-29, 21], [29, 21], color, 3.4, 0.4)
  },
  computer(ctx, rand, color) {
    // The Mac Studio, and the light at its front.
    ctx.fillStyle = '#e6e8ea'
    ctx.beginPath()
    ctx.roundRect(-27, -14, 54, 32, 7)
    ctx.fill()
    stroke(ctx, rand, [[-20, -14], [0, -14], [20, -14], [27, -8], [27, 2], [27, 12], [20, 18], [0, 18], [-20, 18], [-27, 12], [-27, 2], [-27, -8], [-20, -14]], color, 2.7, 0.3)
    for (const x of [-19, -12]) line(ctx, rand, [x, 5], [x, 11], color, 2.6, 0.1)
    line(ctx, rand, [-5, 9], [7, 9], color, 2.2, 0.1)
    dot(ctx, 19, 9, 2.5, ink.green)
    for (const [x, dx] of [[-9, -3], [0, 0], [9, 3]] as const) line(ctx, rand, [x, -19], [x + dx, -26], ink.orange, 2.4, 0.2)
  },
  keys(ctx, rand, color) {
    const key = (x: number, y: number, w: number, fill: string) => {
      ctx.fillStyle = fill
      ctx.fillRect(x, y, w, 11)
      corners(ctx, rand, [[x, y], [x + w, y], [x + w, y + 11], [x, y + 11], [x, y]], color, 1.7, 0.3)
    }
    const row = (x: number, y: number, fills: readonly string[]) => fills.forEach((fill, i) => key(x + i * 14, y, 11, fill))
    row(-27, -20, ['#fff', '#ffd36b', '#fff', '#fff'])
    row(-24, -6, ['#ff9fb2', '#fff', '#8ec2f7', '#fff'])
    key(-20, 9, 39, '#fff')
  },
  question(ctx, rand, color) {
    stroke(ctx, rand, [[-12, 17], [-22, 12], [-27, 0], [-22, -14], [-8, -22], [8, -22], [22, -14], [27, 0], [22, 12], [8, 18], [-2, 18], [-14, 27], [-12, 17]], color, 2.6, 0.4)
    stroke(ctx, rand, [[-7, -8], [-4, -14], [3, -15], [8, -10], [6, -4], [0, 0], [0, 5]], color, 3.2, 0.3)
    dot(ctx, 0, 11, 2.3, color)
  },
  notes(ctx, rand, color) {
    corners(ctx, rand, [[-18, -25], [19, -25], [19, 25], [-18, 25], [-18, -25]], color, 2.6, 0.4)
    for (const y of [-17, -6, 5, 16]) line(ctx, rand, [-23, y], [-14, y], color, 2.4, 0.3)
    for (const [y, to] of [[-13, 12], [-3, 13], [7, 8], [16, 11]] as const) line(ctx, rand, [-7, y], [to, y], color, 2, 0.4)
  },
  phone(ctx, rand, color) {
    at(ctx, 0, 0, 0.16, () => {
      corners(ctx, rand, [[-13, -26], [13, -26], [13, 26], [-13, 26], [-13, -26]], color, 2.8, 0.4)
      line(ctx, rand, [-4, -21], [4, -21], color, 2, 0.2)
      dot(ctx, 0, 20, 2.4, color)
      line(ctx, rand, [-8, -11], [7, -11], color, 1.8, 0.3)
      line(ctx, rand, [-8, -3], [4, -3], color, 1.8, 0.3)
    })
    for (const side of [-1, 1]) stroke(ctx, rand, [[side * 22, -12], [side * 26, 0], [side * 22, 12]], color, 2.2, 0.3)
  },
}

/** PIP's face: its box of a head, its screen and its aerial. */
export function pipHead(ctx: Ctx, rand: Rand, color: string) {
  ctx.fillStyle = '#eee0c4'
  ctx.beginPath()
  ctx.roundRect(-23, -14, 46, 36, 9)
  ctx.fill()
  ctx.fillStyle = '#2b3130'
  ctx.beginPath()
  ctx.roundRect(-16, -7, 32, 21, 5)
  ctx.fill()
  stroke(ctx, rand, [[-15, -14], [0, -14], [15, -14], [23, -7], [23, 4], [23, 15], [15, 22], [0, 22], [-15, 22], [-23, 15], [-23, 4], [-23, -7], [-15, -14]], color, 2.6, 0.3)
  line(ctx, rand, [0, -14], [0, -23], color, 2.6, 0.2)
  dot(ctx, 0, -25, 3.4, ink.red)
  for (const side of [-1, 1]) {
    line(ctx, rand, [side * 27, 0], [side * 27, 8], color, 3.4, 0.2)
    line(ctx, rand, [side * 7, -2], [side * 7, 4], '#9df0c4', 3.6, 0.1)
  }
  stroke(ctx, rand, [[-4, 7], [0, 10], [4, 7]], '#9df0c4', 2.1, 0.2)
}

function padlock(ctx: Ctx, rand: Rand, x: number, y: number) {
  at(ctx, x, y, -0.08, () => {
    stroke(ctx, rand, [[-7, -4], [-7, -12], [-3, -17], [3, -17], [7, -12], [7, -4]], '#62676d', 3.4, 0.2)
    lift(ctx, 1.4)
    ctx.fillStyle = '#f2b632'
    ctx.beginPath()
    ctx.roundRect(-12, -5, 24, 19, 3.5)
    ctx.fill()
    flat(ctx)
    corners(ctx, rand, [[-12, -5], [12, -5], [12, 14], [-12, 14], [-12, -5]], '#7a5a10', 1.6, 0.3)
    dot(ctx, 0, 3, 2.7, '#5f470d')
    line(ctx, rand, [0, 3], [0, 9], '#5f470d', 2.2, 0.1)
  })
}

/** The day, on a ribbon across the foot of the badge. */
function ribbon(ctx: Ctx, text: string, y: number, color: string) {
  ctx.fillStyle = color
  ctx.save()
  ctx.globalAlpha = 0.72
  for (const side of [-1, 1]) {
    ctx.beginPath()
    for (const [x, dy] of [[34, -6], [55, -6], [48, 5], [55, 16], [34, 16]] as const) ctx.lineTo(side * x, y + dy)
    ctx.fill()
  }
  ctx.restore()
  lift(ctx, 1.2)
  ctx.beginPath()
  ctx.moveTo(-41, y - 11)
  ctx.quadraticCurveTo(0, y - 6, 41, y - 11)
  ctx.lineTo(41, y + 11)
  ctx.quadraticCurveTo(0, y + 16, -41, y + 11)
  ctx.fill()
  flat(ctx)
  write(ctx, text, 0, y + 8.5, 18.5, '#fff', { align: 'center' })
}

/** How much larger than drawn the badges are. */
const SIZE = 1.13

/** One milestone: a round badge won, or the pale outline of one still locked. */
export function badge(ctx: Ctx, rand: Rand, { icon, what, when }: Milestone, lang: Lang, x: number, y: number) {
  const r = 52
  const [paper, rim] = COLORS[icon]
  at(ctx, x, y, (rand() - 0.5) * 0.12, () => {
    ctx.scale(SIZE, SIZE)
    if (when) {
      lift(ctx, 3.2, 0.34)
      ctx.fillStyle = paper
      ctx.beginPath()
      for (let i = 0; i <= 108; i++) {
        const a = (i / 108) * Math.PI * 2
        const edge = r + Math.cos(a * 18) * 2.4
        ctx.lineTo(Math.cos(a) * edge, Math.sin(a) * edge)
      }
      ctx.fill()
      flat(ctx)
      dot(ctx, 0, 0, r - 8.5, '#fffdf5')
      ring(ctx, rand, 0, 0, r - 9, r - 9, rim, 2.2)
      at(ctx, 0, -5, 0, () => {
        ctx.scale(0.98, 0.98)
        ICONS[icon](ctx, rand, ink.black)
      })
      ribbon(ctx, when[lang], r - 9, rim)
    } else {
      ctx.save()
      ctx.setLineDash([9, 8])
      ring(ctx, rand, 0, 0, r - 2, r - 2, ink.pencil, 2.2)
      ctx.restore()
      ctx.save()
      ctx.globalAlpha = 0.5
      ICONS[icon](ctx, rand, ink.pencil)
      ctx.restore()
      padlock(ctx, rand, 34, 33)
    }
  })
  write(ctx, what[lang], x, y + r * SIZE + (when ? 27 : 21), when ? 23 : 20, when ? ink.black : '#6f757b', { align: 'center', width: when ? 158 : 152, leading: 1 })
}
