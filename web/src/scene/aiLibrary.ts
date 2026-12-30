import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { SHELF_BOOKS, type ShelfBook } from '../config/shelfBooks'
import type { Lang } from '../i18n'
import { seeded, texture } from './artwork'

// The little walnut bookcase that comes out of the room's bookshelf, of one compartment, with the books face out in it. It is made when the
// visitor asks for it and thrown away when it has gone back (useHeldObject). Metres, its front toward +z, its middle at 0.

/** Outer width and depth, and the thickness of its boards. */
const WIDTH = 0.638
const DEPTH = 0.158
const BOARD = 0.017
const FOOT = 0.03
const PLINTH = 0.04
/** Clear height inside. */
const ROOM = 0.284
const CROWN = 0.02
const HEIGHT = FOOT + PLINTH + ROOM + BOARD + CROWN
const INNER = WIDTH - 2 * BOARD
/** Top of the board the books stand on, from the floor. */
const SHELF_Y = FOOT + PLINTH

/** Thickness, height, depth and binding of each book, and where it stands. */
const VOLUMES: Record<string, { t: number; h: number; d: number; leather: boolean; x: number; ribbon: string }> = {
  ai20k: { t: 0.046, h: 0.25, d: 0.172, leather: false, x: -0.198, ribbon: '#a5352c' },
  python: { t: 0.04, h: 0.238, d: 0.164, leather: true, x: -0.002, ribbon: '#d9a441' },
  cv: { t: 0.052, h: 0.258, d: 0.172, leather: false, x: 0.194, ribbon: '#c9b27a' },
}
/** How far each is turned from facing you, so that its spine shows too. */
const TURNED = 0.36

const SANS = '"Inter", "SF Pro Text", -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif'
const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, Menlo, monospace'
const GOLD = '#e3c27a'

export interface AiLibrary {
  group: T.Group
  /** The book under the ray, if any. */
  pick: (ray: T.Raycaster) => string | null
  /** Moves the books on by `dt` seconds: `near` stands out a little, `out` comes off the shelf, and is `gone` once it is open. True while any still moves. */
  step: (dt: number, state: { near: string | null; out: string | null; gone: boolean }) => boolean
  /** How far it has grown out of the room's shelf, 0 to 1. */
  grow: (at: number) => void
  /** Titles in the visitor's language. */
  relabel: (lang: Lang) => void
  dispose: () => void
}

/** Walnut: long wavy grain along `u`, with a few darker rings. */
function walnutGrain() {
  return texture(1024, 256, (ctx, w, h) => {
    const next = seeded(4417)
    ctx.fillStyle = '#7a5034'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < 26; i++) {
      const y = next() * h
      ctx.fillStyle = next() < 0.55 ? `rgba(58,32,17,${(0.05 + next() * 0.12).toFixed(3)})` : `rgba(176,124,80,${(0.04 + next() * 0.1).toFixed(3)})`
      ctx.fillRect(0, y, w, 6 + next() * 26)
    }
    // Rings of a cut near the heart of the tree.
    for (const [cx, cy, reach] of [[270, 118, 15], [790, 150, 11]] as const) {
      for (let k = 1; k <= reach; k++) {
        ctx.strokeStyle = `rgba(48,26,14,${(0.3 - k * 0.012).toFixed(3)})`
        ctx.lineWidth = 0.8 + next()
        ctx.beginPath()
        ctx.ellipse(cx, cy, 16 + k * k * 1.15, 2.5 + k * 4.4, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    for (let i = 0; i < 420; i++) {
      const y = next() * h
      const x = next() * w - 200
      const bend = Math.sin(y / 21) * 7
      ctx.strokeStyle = next() < 0.72 ? `rgba(43,23,12,${(0.1 + next() * 0.24).toFixed(3)})` : `rgba(205,155,106,${(0.08 + next() * 0.14).toFixed(3)})`
      ctx.lineWidth = 0.4 + next() * 1.1
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.bezierCurveTo(x + 120, y + bend, x + 260, y - bend, x + 340 + next() * 420, y + bend * 0.4)
      ctx.stroke()
    }
  })
}

/** Woven cloth, near white: the book's colour is laid over it. */
function clothWeave() {
  const map = texture(128, 128, (ctx, w, h) => {
    const next = seeded(903)
    ctx.fillStyle = '#e9e6e0'
    ctx.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
      const over = ((x + y) / 2) % 2 === 0
      const v = Math.round((over ? 236 : 188) + next() * 19)
      ctx.fillStyle = `rgb(${v},${v},${v})`
      ctx.fillRect(x, y, 2, 2)
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

/** Leather: soft pebbles, near white. */
function leatherGrain() {
  const map = texture(256, 256, (ctx, w, h) => {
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
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

/** The cut edges of a book's leaves. */
function leaves() {
  return texture(128, 32, (ctx, w, h) => {
    const next = seeded(77)
    ctx.fillStyle = '#efe5cd'
    ctx.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x += 2) {
      ctx.fillStyle = `rgba(122,98,62,${(0.12 + next() * 0.34).toFixed(3)})`
      ctx.fillRect(x, 0, 1, h)
    }
  })
}

/** A soft dark patch, for where things meet the wood. */
function contactShade() {
  return texture(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h)
    const g = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2)
    g.addColorStop(0, 'rgba(12,6,3,0.75)')
    g.addColorStop(0.55, 'rgba(12,6,3,0.4)')
    g.addColorStop(1, 'rgba(12,6,3,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  })
}

/**
 * A rounded back, standing from `y0` to `y1`: across `t` in x, swelling `bulge` out from `z`. Its face is group 0, with the
 * whole texture over it; its two ends are group 1.
 */
function roundedBack(t: number, y0: number, y1: number, z: number, bulge: number) {
  const STEPS = 16
  const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = []
  for (let i = 0; i <= STEPS; i++) {
    const a = (i / STEPS - 0.5) * Math.PI
    const x = Math.sin(a) * t / 2
    const out = z + Math.cos(a) * bulge
    const n = new T.Vector3(Math.sin(a) * bulge, 0, Math.cos(a) * t / 2).normalize()
    for (const [y, v] of [[y0, 0], [y1, 1]] as const) {
      position.push(x, y, out)
      normal.push(n.x, 0, n.z)
      uv.push(0.5 + x / t, v)
    }
    if (i < STEPS) {
      const k = i * 2
      index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
    }
  }
  const face = index.length
  for (const [y, up] of [[y0, -1], [y1, 1]] as const) {
    const middle = position.length / 3
    position.push(0, y, z)
    normal.push(0, up, 0)
    uv.push(0.5, 0.5)
    for (let i = 0; i <= STEPS; i++) {
      const a = (i / STEPS - 0.5) * Math.PI
      position.push(Math.sin(a) * t / 2, y, z + Math.cos(a) * bulge)
      normal.push(0, up, 0)
      uv.push(i / STEPS, 0.5)
      if (i < STEPS) index.push(...(up > 0 ? [middle, middle + 1 + i, middle + 2 + i] : [middle, middle + 2 + i, middle + 1 + i]))
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.addGroup(0, face, 0)
  geometry.addGroup(face, index.length - face, 1)
  return geometry
}

/** The largest size, up to `most`, at which `text` is no longer than `room`: a title is never cut. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, most: number, room: number) {
  ctx.font = font(most)
  const wide = ctx.measureText(text).width
  const px = wide > room ? most * room / wide : most
  ctx.font = font(px)
  return px
}

function laidCloth(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, grain: CanvasImageSource, tile: number) {
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'multiply'
  for (let y = 0; y < h; y += tile) for (let x = 0; x < w; x += tile) ctx.drawImage(grain, x, y, tile, tile)
  ctx.globalCompositeOperation = 'source-over'
}

function paintSpine(ctx: CanvasRenderingContext2D, w: number, h: number, book: ShelfBook, lang: Lang, leather: boolean, grain: CanvasImageSource) {
  laidCloth(ctx, w, h, book.color, grain, leather ? 128 : 64)
  // Worn a little lighter along the middle, darker into the joints.
  const round = ctx.createLinearGradient(0, 0, w, 0)
  round.addColorStop(0, 'rgba(0,0,0,0.42)')
  round.addColorStop(0.22, 'rgba(0,0,0,0.05)')
  round.addColorStop(0.5, 'rgba(255,240,215,0.1)')
  round.addColorStop(0.78, 'rgba(0,0,0,0.05)')
  round.addColorStop(1, 'rgba(0,0,0,0.42)')
  ctx.fillStyle = round
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = GOLD
  for (const y of [0.045, 0.055, 0.8, 0.945, 0.955]) ctx.fillRect(0, h * y, w, Math.max(2, h * 0.0026))
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.save()
  ctx.translate(w / 2, h * 0.43)
  ctx.rotate(Math.PI / 2)
  const title = `${book.name} · ${book.title[lang]}`
  fit(ctx, title, px => `600 ${px}px ${SANS}`, w * 0.42, h * 0.66)
  ctx.fillText(title, 0, 0)
  ctx.restore()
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
function paintFront(ctx: CanvasRenderingContext2D, w: number, h: number, book: ShelfBook, lang: Lang, leather: boolean, grain: CanvasImageSource) {
  laidCloth(ctx, w, h, book.color, grain, leather ? 128 : 64)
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

/** `lang` is the visitor's, for the titles. */
export function createAiLibrary(lang: Lang): AiLibrary {
  const group = new T.Group()
  group.name = 'ai-library'
  const body = new T.Group()
  group.add(body)
  const rubbish: { dispose: () => void }[] = []
  const keep = <R extends { dispose: () => void }>(thing: R) => {
    rubbish.push(thing)
    return thing
  }
  const add = (geometry: T.BufferGeometry, material: T.Material | T.Material[], at: readonly [number, number, number], parent: T.Object3D = body) => {
    const mesh = new T.Mesh(keep(geometry), material)
    mesh.position.set(...at)
    parent.add(mesh)
    return mesh
  }
  const floor = -HEIGHT / 2

  // — The bookcase —
  const grain = keep(walnutGrain())
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  const upright = keep(grain.clone())
  upright.rotation = Math.PI / 2
  upright.repeat.set(1, 0.4)
  const wood = keep(new T.MeshStandardMaterial({ map: grain, bumpMap: grain, bumpScale: 0.6, roughness: 0.52 }))
  const woodUp = keep(new T.MeshStandardMaterial({ map: upright, bumpMap: upright, bumpScale: 0.6, roughness: 0.52 }))
  const inside = keep(new T.MeshStandardMaterial({ map: upright, color: '#8d7a6b', roughness: 0.75 }))
  const plank = (w: number, h: number, d: number, at: readonly [number, number, number], material: T.Material = wood, round = 0.003) =>
    add(new RoundedBoxGeometry(w, h, d, 2, Math.min(round, h / 2.1, w / 2.1, d / 2.1)), material, at)
  const wallH = HEIGHT - FOOT - CROWN
  const wallY = floor + FOOT + wallH / 2
  for (const side of [-1, 1]) {
    plank(BOARD, wallH, DEPTH, [side * (WIDTH - BOARD) / 2, wallY, 0], woodUp)
    // A narrow pilaster down each front edge, proud of the boards.
    plank(BOARD + 0.006, wallH - PLINTH, 0.007, [side * (WIDTH - BOARD) / 2, wallY + PLINTH / 2, DEPTH / 2 + 0.001], woodUp, 0.0025)
  }
  plank(INNER, wallH - 0.004, 0.006, [0, wallY, -DEPTH / 2 + 0.003], inside, 0.001)
  plank(INNER, BOARD, DEPTH - 0.004, [0, floor + SHELF_Y - BOARD / 2, 0])
  plank(INNER, BOARD, DEPTH, [0, floor + SHELF_Y + ROOM + BOARD / 2, 0])
  // Crown and plinth, each stepped, and four turned feet.
  const top = floor + HEIGHT
  plank(WIDTH + 0.012, CROWN * 0.5, DEPTH + 0.012, [0, top - CROWN * 0.75, 0.002], wood, 0.004)
  plank(WIDTH + 0.028, CROWN * 0.5, DEPTH + 0.026, [0, top - CROWN * 0.25, 0.004], wood, 0.004)
  plank(WIDTH + 0.012, PLINTH - BOARD * 0.4, 0.01, [0, floor + FOOT + (PLINTH - BOARD * 0.4) / 2, DEPTH / 2 + 0.003], wood, 0.003)
  plank(WIDTH + 0.02, 0.008, DEPTH + 0.018, [0, floor + FOOT + 0.002, 0.003], wood, 0.003)
  const turned = keep(new T.LatheGeometry([[0, 0], [0.011, 0], [0.0135, 0.004], [0.0165, 0.013], [0.013, 0.021], [0.0165, 0.026], [0.0165, FOOT]].map(([x, y]) => new T.Vector2(x, y)), 20))
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const foot = new T.Mesh(turned, wood)
    foot.position.set(x * (WIDTH / 2 - 0.028), floor, z * (DEPTH / 2 - 0.022))
    body.add(foot)
  }
  // A warm light under the top, and its wash down the back.
  const glow = keep(new T.MeshBasicMaterial({ color: '#ffd9a0' }))
  const wash = keep(new T.MeshBasicMaterial({
    map: keep(texture(8, 128, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h)
      g.addColorStop(0, 'rgba(255,176,100,0.42)')
      g.addColorStop(0.45, 'rgba(255,170,95,0.14)')
      g.addColorStop(1, 'rgba(0,0,0,0.38)')
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    })),
    transparent: true,
    depthWrite: false,
  }))
  add(new T.BoxGeometry(INNER - 0.03, 0.0022, 0.005), glow, [0, floor + SHELF_Y + ROOM - 0.0012, DEPTH / 2 - 0.022])
  add(new T.PlaneGeometry(INNER, ROOM), wash, [0, floor + SHELF_Y + ROOM / 2, -DEPTH / 2 + 0.0068])
  const shade = keep(new T.MeshBasicMaterial({ map: keep(contactShade()), transparent: true, depthWrite: false }))
  const shadow = (x: number, y: number, z: number, w: number, d: number) => {
    const mesh = add(new T.PlaneGeometry(w, d), shade, [x, floor + y + 0.0004, z])
    mesh.rotation.x = -Math.PI / 2
  }

  // — The books —
  const cloth = keep(clothWeave())
  const leather = keep(leatherGrain())
  const paper = keep(new T.MeshStandardMaterial({ map: keep(leaves()), color: '#e9dcc0', roughness: 0.95 }))
  const books = new Map<string, { mover: T.Group; at: number; way: T.Vector3 }>()
  const labels: ((lang: Lang) => void)[] = []
  let speaking = lang
  /** A canvas painted again whenever the language changes. */
  const label = (w: number, h: number, paint: (ctx: CanvasRenderingContext2D, lang: Lang) => void) => {
    let context: CanvasRenderingContext2D | null = null
    const map = keep(texture(w, h, ctx => {
      context = ctx
      paint(ctx, speaking)
    }))
    map.anisotropy = 8
    labels.push(next => {
      if (context) paint(context, next)
      map.needsUpdate = true
    })
    return map
  }

  /** A bound book, standing with its spine toward +z and its front board toward +x, on the middle of its foot. */
  function bind(book: ShelfBook, { t, h, d, leather: hide }: { t: number; h: number; d: number; leather: boolean }) {
    const mover = new T.Group()
    mover.userData.book = book.id
    const skin = hide ? leather : cloth
    const wrap = keep(skin.clone())
    wrap.repeat.set(hide ? 1.2 : 3, hide ? 2 : 5)
    const cover = keep(new T.MeshStandardMaterial({ color: book.color, map: wrap, bumpMap: wrap, bumpScale: hide ? 0.8 : 0.5, roughness: hide ? 0.5 : 0.92 }))
    const BOARD_T = 0.0032
    const back = d / 2 - 0.003
    for (const side of [-1, 1]) add(new RoundedBoxGeometry(BOARD_T, h, d - 0.002, 2, 0.0012), cover, [side * (t - BOARD_T) / 2, h / 2, -0.001], mover)
    // The leaves sit inside the boards, short of them all round.
    add(new T.BoxGeometry(t - 2 * BOARD_T, h - 0.009, d - 0.016), paper, [0, h / 2, -0.002], mover)
    const W = Math.round(1024 * t / h)
    const title = label(W, 1024, (ctx, next) => paintSpine(ctx, W, 1024, book, next, hide, skin.image as HTMLCanvasElement))
    const spine = keep(new T.MeshStandardMaterial({ map: title, bumpMap: title, bumpScale: 0.4, roughness: hide ? 0.45 : 0.85 }))
    const bulge = Math.min(0.011, t * 0.24)
    add(roundedBack(t, 0, h, back, bulge), [spine, cover], [0, 0, 0], mover)
    // Raised bands, where the leaves are sewn to a leather back; clear of the title's lettering.
    if (hide) for (const y of [0.05, 0.2, 0.95]) add(roundedBack(t + 0.0012, h * y - 0.0022, h * y + 0.0022, back, bulge + 0.0016), [cover, cover], [0, 0, 0], mover)
    return mover
  }

  for (const book of SHELF_BOOKS) {
    const size = VOLUMES[book.id]
    const mover = bind(book, size)
    const tall = Math.round(512 * size.h / size.d)
    const front = label(512, tall, (ctx, next) => paintFront(ctx, 512, tall, book, next, size.leather, (size.leather ? leather : cloth).image as HTMLCanvasElement))
    const face = add(new T.PlaneGeometry(size.d - 0.005, size.h - 0.003), keep(new T.MeshStandardMaterial({ map: front, bumpMap: front, bumpScale: 0.4, roughness: size.leather ? 0.6 : 0.8 })), [size.t / 2 + 0.0003, size.h / 2, -0.001], mover)
    face.rotation.y = Math.PI / 2
    // A ribbon to keep the place, out at the top.
    const ribbon = add(new T.BoxGeometry(0.0009, 0.034, 0.006), keep(new T.MeshStandardMaterial({ color: size.ribbon, roughness: 0.6 })), [size.t * 0.12, size.h - 0.012, -size.d / 2 + 0.004], mover)
    ribbon.rotation.x = 0.5
    const slot = new T.Group()
    slot.position.set(size.x, floor + SHELF_Y, 0.006)
    slot.rotation.y = -Math.PI / 2 + TURNED
    slot.add(mover)
    body.add(slot)
    // It comes straight out toward the visitor, however it stands.
    books.set(book.id, { mover, at: 0, way: new T.Vector3(0, 0, 1).applyQuaternion(slot.quaternion.clone().invert()) })
    shadow(size.x, SHELF_Y, 0.004, size.d + 0.075, 0.15)
  }

  const at = new T.Vector3()
  return {
    group,
    pick: ray => {
      for (const { object } of ray.intersectObject(body, true)) {
        if ((object as T.Mesh).material === shade || (object as T.Mesh).material === wash) continue
        for (let o: T.Object3D | null = object; o && o !== body; o = o.parent) if (o.userData.book) return o.userData.book as string
        return null
      }
      return null
    },
    step: (dt, { near, out, gone }) => {
      let moving = false
      for (const [id, book] of books) {
        const to = id === out ? 1 : id === near && !out ? 0.16 : 0
        const next = Math.abs(to - book.at) < 0.002 ? to : book.at + (to - book.at) * (1 - Math.exp(-9 * dt))
        if (next !== to) moving = true
        book.at = next
        book.mover.position.copy(at.copy(book.way).multiplyScalar(next * 0.15))
        book.mover.visible = !(gone && id === out)
      }
      return moving
    },
    grow: value => body.scale.setScalar(Math.max(0.001, value)),
    relabel: next => {
      if (next === speaking) return
      speaking = next
      for (const paint of labels) paint(next)
    },
    dispose: () => {
      group.removeFromParent()
      for (const thing of rubbish) thing.dispose()
    },
  }
}
