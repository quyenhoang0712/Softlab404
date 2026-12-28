import * as T from 'three'
import { seeded, texture } from './artwork'
import { picture, type V3 } from './geometry'
import { Interior, halfPi } from './interior'
import { glassBoardCenterY, glassBoardSize, glassBoardX } from './architecture'
import { addHitbox } from './hitbox'

type Ctx = CanvasRenderingContext2D
type Rand = () => number

const W = 1536,
  H = 1024
const hand = '"Segoe Print", "Bradley Hand", "Chalkboard SE", "Comic Sans MS", "Marker Felt", cursive'
const ink = {
  black: 'rgba(38, 41, 46, 0.9)',
  blue: 'rgba(36, 86, 168, 0.88)',
  red: 'rgba(196, 55, 47, 0.88)',
  green: 'rgba(38, 130, 72, 0.86)',
}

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

function arrow(ctx: Ctx, rand: Rand, x0: number, y0: number, x1: number, y1: number, color: string, width = 4) {
  line(ctx, rand, x0, y0, x1, y1, color, width)
  const a = Math.atan2(y1 - y0, x1 - x0)
  for (const side of [-1, 1]) {
    const b = a + Math.PI + side * 0.42
    line(ctx, rand, x1, y1, x1 + Math.cos(b) * 22, y1 + Math.sin(b) * 22, color, width)
  }
}

/** A loop that overshoots its start, the way a circle drawn in one motion does. */
function loop(ctx: Ctx, rand: Rand, cx: number, cy: number, rx: number, ry: number, color: string, width = 4) {
  const pts: [number, number][] = []
  const start = rand() * Math.PI * 2
  for (let i = 0; i <= 22; i++) {
    const a = start + (i / 20) * Math.PI * 2
    const r = 1 + (rand() - 0.5) * 0.06
    pts.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r])
  }
  stroke(ctx, rand, pts, color, width, 1)
}

function write(ctx: Ctx, rand: Rand, text: string, x: number, y: number, size: number, color: string, tilt = 0) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt + (rand() - 0.5) * 0.02)
  ctx.fillStyle = color
  ctx.font = `600 ${size}px ${hand}`
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

/** Writes pieces in a row; a piece marked sup is raised and smaller. Returns the end x. */
function formula(ctx: Ctx, rand: Rand, pieces: [string, boolean?][], x: number, y: number, size: number, color: string) {
  let cursor = x
  for (const [text, sup] of pieces) {
    const s = sup ? size * 0.62 : size
    ctx.font = `600 ${s}px ${hand}`
    write(ctx, rand, text, cursor, sup ? y - size * 0.42 : y, s, color)
    cursor += ctx.measureText(text).width + (sup ? 2 : 1)
  }
  return cursor
}

function neuralNet(ctx: Ctx, rand: Rand) {
  const layers = [3, 5, 5, 2]
  const xs = [270, 405, 540, 675]
  const cy = 360,
    gap = 74
  const nodes = layers.map((n, l) => Array.from({ length: n }, (_, i) => [xs[l], cy + (i - (n - 1) / 2) * gap] as [number, number]))
  for (let l = 0; l < layers.length - 1; l++) {
    for (const [ax, ay] of nodes[l]) {
      for (const [bx, by] of nodes[l + 1]) {
        ctx.save()
        ctx.globalAlpha = 0.5 + rand() * 0.3
        line(ctx, rand, ax + 21, ay, bx - 21, by, ink.blue, 2.2)
        ctx.restore()
      }
    }
  }
  nodes.forEach((layer, l) =>
    layer.forEach(([x, y], i) => {
      ctx.save()
      ctx.fillStyle = l === 0 ? 'rgba(36, 86, 168, 0.16)' : l === 3 && i === 0 ? 'rgba(196, 55, 47, 0.2)' : 'rgba(255, 255, 255, 0)'
      ctx.beginPath()
      ctx.arc(x, y, 20, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      loop(ctx, rand, x, y, 20, 20, ink.black, 3.6)
    }),
  )
  const labels = ['x', 'h¹', 'h²', 'ŷ']
  labels.forEach((label, l) => write(ctx, rand, label, xs[l] - 12, 584, 40, ink.black))
  write(ctx, rand, 'ReLU', 435, 158, 30, ink.blue, -0.04)
  arrow(ctx, rand, 470, 170, 470, 196, ink.blue, 3)
  write(ctx, rand, 'softmax', 640, 160, 30, ink.red, 0.03)
  arrow(ctx, rand, 682, 172, 678, 300, ink.red, 3)
  write(ctx, rand, 'img', 150, 352, 30, ink.black)
  arrow(ctx, rand, 158, 372, 236, 362, ink.black, 3.2)
  // A bracket and a note on the hidden layers.
  stroke(ctx, rand, [[392, 612], [400, 628], [472, 630], [540, 628], [550, 612]], ink.green, 3.4)
  write(ctx, rand, 'dropout .2', 410, 672, 30, ink.green, -0.02)
}

function lossCurve(ctx: Ctx, rand: Rand) {
  const ox = 800,
    oy = 520,
    x1 = 1270,
    y1 = 150
  arrow(ctx, rand, ox, oy, x1, oy, ink.black, 4)
  arrow(ctx, rand, ox, oy, ox, y1, ink.black, 4)
  write(ctx, rand, 'loss', ox - 6, y1 - 22, 34, ink.black)
  write(ctx, rand, 'epoch', x1 - 92, oy + 48, 32, ink.black)
  for (let i = 1; i <= 4; i++) line(ctx, rand, ox + i * 100, oy - 8, ox + i * 100, oy + 8, ink.black, 3)
  const train: [number, number][] = []
  const val: [number, number][] = []
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const x = ox + 18 + t * 420
    train.push([x, oy - 24 - 300 * Math.exp(-t * 4.4) - (rand() - 0.5) * 12])
    val.push([x, oy - 58 - 280 * Math.exp(-t * 3.6) + Math.max(0, t - 0.55) ** 2 * 260 - (rand() - 0.5) * 8])
  }
  stroke(ctx, rand, train, ink.red, 4.4, 0.8)
  ctx.save()
  ctx.setLineDash([16, 13])
  stroke(ctx, rand, val, ink.green, 4.4, 0.8)
  ctx.restore()
  // Ring the validation minimum and call out the early stop.
  const best = val.reduce((a, b) => (b[1] > a[1] ? b : a))
  loop(ctx, rand, best[0], best[1], 26, 22, ink.blue, 3.4)
  arrow(ctx, rand, best[0] - 60, best[1] - 112, best[0] - 18, best[1] - 28, ink.blue, 3.2)
  write(ctx, rand, 'early stop ~ep 42', best[0] - 250, best[1] - 126, 30, ink.blue, -0.03)
  line(ctx, rand, 1080, 210, 1120, 210, ink.red, 4)
  write(ctx, rand, 'train', 1130, 220, 28, ink.red)
  ctx.save()
  ctx.setLineDash([10, 8])
  line(ctx, rand, 1080, 252, 1120, 252, ink.green, 4)
  ctx.restore()
  write(ctx, rand, 'val', 1130, 262, 28, ink.green)
}

function formulas(ctx: Ctx, rand: Rand) {
  formula(ctx, rand, [['L = −Σ y · log ŷ']], 220, 770, 42, ink.black)
  formula(ctx, rand, [['W ← W − η ∇L']], 220, 840, 42, ink.blue)
  write(ctx, rand, '(η = 3e-4)', 560, 842, 30, ink.blue, -0.02)
  formula(ctx, rand, [['σ(z) = 1 / (1 + e'], ['−z', true], [')']], 220, 910, 40, ink.black)
  const end = formula(ctx, rand, [['softmax(QK'], ['T', true], [' / √d) · V']], 770, 690, 40, ink.black)
  stroke(ctx, rand, [[752, 640], [end + 18, 636], [end + 22, 712], [748, 716], [752, 640]], ink.red, 3.4, 1.2)
  write(ctx, rand, '?', end + 34, 682, 52, ink.red, 0.1)
  formula(ctx, rand, [['∂L/∂W = δ · a'], ['T', true]], 780, 790, 40, ink.blue)
  write(ctx, rand, 'mAP@.5  0.71 → 0.78', 780, 868, 34, ink.green, -0.015)
  stroke(ctx, rand, [[1110, 880], [1124, 896], [1152, 852]], ink.green, 4.6)
  // Underlines and a quick doodle of a TODO box.
  line(ctx, rand, 216, 784, 548, 782, ink.red, 3)
  stroke(ctx, rand, [[222, 948], [236, 962], [262, 932]], ink.black, 3.6)
  write(ctx, rand, 'grad check ok', 280, 962, 28, ink.black)
}

function ghostMarks(ctx: Ctx, rand: Rand) {
  // Faint residue of an earlier session, wiped but never quite gone.
  ctx.save()
  ctx.globalAlpha = 0.07
  for (let i = 0; i < 7; i++) {
    const x = 180 + rand() * 1100,
      y = 120 + rand() * 820
    stroke(ctx, rand, [[x, y], [x + 60 + rand() * 120, y + (rand() - 0.5) * 40], [x + 150 + rand() * 120, y + (rand() - 0.5) * 50]], '#4a4f55', 9, 6)
  }
  ctx.fillStyle = '#6f757b'
  ctx.globalAlpha = 0.05
  ctx.beginPath()
  ctx.ellipse(1080, 960, 170, 34, -0.04, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function stickyNote(ctx: Ctx, rand: Rand, x: number, y: number, size: number, color: string, lines: string[], tilt: number) {
  ctx.save()
  ctx.translate(x + size / 2, y + size / 2)
  ctx.rotate(tilt)
  ctx.shadowColor = 'rgba(40, 34, 26, 0.28)'
  ctx.shadowBlur = 14
  ctx.shadowOffsetX = 4
  ctx.shadowOffsetY = 7
  ctx.fillStyle = color
  // The free bottom edge curls slightly away from the glass.
  ctx.beginPath()
  ctx.moveTo(-size / 2, -size / 2)
  ctx.lineTo(size / 2, -size / 2)
  ctx.lineTo(size / 2, size / 2 - 6)
  ctx.quadraticCurveTo(0, size / 2 + 6, -size / 2, size / 2)
  ctx.closePath()
  ctx.fill()
  ctx.shadowColor = 'transparent'
  const glue = ctx.createLinearGradient(0, -size / 2, 0, -size / 2 + 30)
  glue.addColorStop(0, 'rgba(0, 0, 0, 0.07)')
  glue.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = glue
  ctx.fillRect(-size / 2, -size / 2, size, 30)
  const curl = ctx.createLinearGradient(0, size / 2 - 34, 0, size / 2)
  curl.addColorStop(0, 'rgba(255, 255, 255, 0)')
  curl.addColorStop(1, 'rgba(255, 255, 255, 0.22)')
  ctx.fillStyle = curl
  ctx.fillRect(-size / 2, size / 2 - 34, size, 34)
  lines.forEach((text, i) => write(ctx, rand, text, -size / 2 + 14, -size / 2 + 52 + i * 38, 29, 'rgba(46, 42, 38, 0.92)'))
  ctx.restore()
}

export function paintGlassBoard(ctx: Ctx) {
  const rand = seeded(5121)
  const base = ctx.createLinearGradient(0, 0, W, H)
  base.addColorStop(0, '#fbfcfb')
  base.addColorStop(0.6, '#f3f5f3')
  base.addColorStop(1, '#eceeec')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, W, H)
  ghostMarks(ctx, rand)

  write(ctx, rand, 'node_01 / detector v3', 232, 92, 44, ink.black, -0.015)
  line(ctx, rand, 228, 110, 640, 106, ink.black, 3.4)
  neuralNet(ctx, rand)
  lossCurve(ctx, rand)
  formulas(ctx, rand)

  // Notes stay clear of the four standoff caps, which sit 40–75 px in from each corner.
  stickyNote(ctx, rand, 26, 120, 168, '#f8bd7f', ['sprint 12', 'demo fri!'], -0.07)
  stickyNote(ctx, rand, 26, 730, 168, '#a9cdf0', ['check', 'grads ∇', 'layer 3'], 0.05)
  stickyNote(ctx, rand, 1344, 112, 164, '#f6e27a', ['TODO:', 'lr sched ✓'], 0.06)
  stickyNote(ctx, rand, 1352, 372, 160, '#f4a9bb', ['batch', '32 → 64?'], -0.05)
  stickyNote(ctx, rand, 1340, 628, 166, '#a9e2c1', ['PCB rev B', 'solder J3', 'servo ↻'], 0.035)
  stickyNote(ctx, rand, 1176, 838, 150, '#f6e27a', ['ship it', ':)'], -0.09)

  // Glass catches the room: two soft diagonal sheens over everything.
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
}

/**
 * A frameless white glass board on the door wall, between the back bookcase and the door.
 * Its canvas is drawn at the board's 3:2 aspect.
 * Brushed standoffs hold it proud of the plaster; an aluminium ledge carries markers and an eraser.
 */
export function glassBoard(scene: Interior) {
  // All of it in one group: it comes out of the room as one thing (heldObject).
  scene.group('whiteboard').userData.interactiveId = 'whiteboard'
  scene.layer('whiteboard', () => board(scene, scene.group('whiteboard')))
}

function board(scene: Interior, group: T.Group) {
  const wallFace = -2.82
  const { width: w, height: h } = glassBoardSize
  const cx = glassBoardX,
    cy = glassBoardCenterY
  const glassBack = wallFace + 0.035
  const glassFront = glassBack + 0.01

  // Green-tinged edge of a low-iron glass panel, seen only from the side.
  scene.part('block', 'matte', '#cfded6', [cx, cy, (glassBack + glassFront) / 2], [w, h, glassFront - glassBack])
  // Drawn at 2048 px across (about 1400 px per metre) so the handwriting stays sharp up close.
  const scale = 2048 / W
  const map = texture(Math.round(W * scale), Math.round(H * scale), (ctx) => {
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    paintGlassBoard(ctx)
  })
  map.anisotropy = 8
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

  // Marker ledge with three markers and a felt eraser.
  const ledgeY = cy - h / 2 - 0.05
  scene.part('board', 'metal', '#b9b8b1', [cx - 0.1, ledgeY, wallFace + 0.045], [0.9, 0.016, 0.075])
  scene.part('board', 'metal', '#b9b8b1', [cx - 0.1, ledgeY + 0.016, wallFace + 0.08], [0.9, 0.03, 0.006])
  const markers: [string, number][] = [['#2456a8', -0.42], ['#c4372f', -0.3], ['#26292e', -0.2]]
  markers.forEach(([cap, dx], i) => {
    const x = cx + dx,
      z = wallFace + 0.03 + i * 0.016,
      yaw = 0.08 * i
    scene.part('cylinder', 'matte', '#ebe8e0', [x, ledgeY + 0.018, z], [0.019, 0.11, 0.019], [0, yaw, halfPi])
    scene.part('cylinder', 'matte', cap, [x + 0.065 * Math.cos(yaw), ledgeY + 0.018, z - 0.065 * Math.sin(yaw)],
      [0.02, 0.03, 0.02], [0, yaw, halfPi])
  })
  scene.part('board', 'wood', '#5f4838', [cx + 0.14, ledgeY + 0.026, wallFace + 0.042], [0.15, 0.034, 0.052], [0, -0.12, 0])
  scene.part('board', 'fabric', '#8d8b84', [cx + 0.14, ledgeY + 0.0085, wallFace + 0.042], [0.148, 0.012, 0.05], [0, -0.12, 0])
}
