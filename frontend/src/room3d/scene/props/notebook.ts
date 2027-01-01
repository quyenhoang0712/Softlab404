import * as T from 'three'
import { getBook, sameSheets, setBook, type BookState, type Sheet, type Side } from '../../lab/notebook/book'
import { handFamily, PAGE } from '../../lab/notebook/paper'
import { Model, type V3 } from '../geometry'
import { texture } from './artwork'
import type { Area } from './heldObject'

// The two notebooks. Each lies shut in the room, and is the very one that flies out of it, opens, and has its leaves
// turned: one cover on a hinge, a pile of paper on either side, and a leaf between them while it turns.
// Its own axes: x across the page from the spine, y up from the table, z down the page.

/** Metres, as drawn: the room scales it. */
const W = 0.34
const H = 0.44
const BOARD = 0.004
const PILE = 0.014
const THICK = 2 * BOARD + PILE
/** The spine, where the cover turns. */
const HINGE = -W / 2
/** The paper keeps this far from the edge of the cover. */
const RIM = 0.007
const PAGE_W = W - RIM
const PAGE_H = PAGE_W * PAGE.height / PAGE.width
/** Least paper there is on a side, and how far from the spine the pages come up to their height. */
const LEAST = 0.0016
const ROUND = 0.085
/** Pixels to a page unit: what a page is drawn with fills a large screen. */
const SHARP = 3
/** Segments of a page across: as it turns it bends. */
const BENDS = 28

/** Seconds: out of the room, back into it; the cover; a leaf. */
export const BOOK_OUT_S = 1.05
export const BOOK_BACK_S = 0.85
const COVER_S = 0.7
const SHUT_S = 0.42
const LEAF_S = 0.52
/** It opens when it is nearly there, and sets out for home when it is nearly shut. */
const OPENS_AT = 0.74
const LEAVES_AT = 0.28
/** How far back it leans from flat to the eye: its thickness shows. */
const LEAN = 0.13
/** How much of the free room it takes, and the room left at its sides for PIP and the button that closes it. */
const FILL = 0.95
const SIDE_ROOM = 150

const smooth = (x: number) => x * x * (3 - 2 * x)
const clamp = (x: number) => T.MathUtils.clamp(x, 0, 1)

export interface NotebookLook {
  cover: string
  spine: string
  band: string
  pen: string
  nib: string
  /** On its label, large and small. */
  title: string
  under: string
  label: string
  ink: string
}

export interface Notebook {
  group: T.Group
  /** All that is written on its label. */
  title: string
  /** Draws the label again once the handwriting font is in. */
  relabel: () => void
  /** Out of the room: it has pages now. Returns what shuts it and takes them away. */
  hold: (layer: number) => () => void
  /** How far the cover is open, 0 to 1. */
  openness: () => number
  /** One frame: `out` is how far it has flown, 0 to 1. True while anything on it moves. */
  step: (dt: number, goingBack: boolean, out: number) => boolean
  /** Told after it is placed: where its pages lie on the screen, for what is typed on them. */
  report: (camera: T.OrthographicCamera, canvas: { left: number; top: number; width: number; height: number }, still: boolean) => void
}

/** The notebook `o` is or is in, if any. */
export const notebookOf = (roots: readonly T.Object3D[]): Notebook | null => {
  let found: Notebook | null = null
  for (const root of roots) root.traverse(o => { found ??= (o.userData.notebook as Notebook | undefined) ?? null })
  return found
}

/** The height of a page `s` of the way across (0 at the spine): it comes up out of the spine to lie flat. */
const SEAM = BOARD + 0.004
const rise = (s: number, flat: number) => SEAM + (flat - SEAM) * smooth(clamp(s / ROUND))

/**
 * A page with its picture on one side, or, turning, on both: `bend(s)` gives the points along it.
 * Its plane is x away from the spine and y up, in the frame of the spine.
 */
function sheetGeometry(side: Side) {
  const geometry = new T.PlaneGeometry(1, 1, BENDS, 1)
  const uv = geometry.attributes.uv
  // Across from the spine; the left page is read toward it.
  if (side === 'left') for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i))
  return geometry
}
function bend(geometry: T.BufferGeometry, points: readonly (readonly [number, number])[]) {
  const at = geometry.attributes.position
  const across = BENDS + 1
  for (let i = 0; i < at.count; i++) {
    const [x, y] = points[i % across]
    at.setXYZ(i, x, y, i < across ? -PAGE_H / 2 : PAGE_H / 2)
  }
  at.needsUpdate = true
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
}
const along = <D>(of: (s: number) => D): D[] => Array.from({ length: BENDS + 1 }, (_, i) => of(i / BENDS))

/** A leaf `t` of the way over from the right to the left: the edge the hand has hold of goes first, the rest follows. */
export function leafCurve(t: number, right: number, left: number): readonly (readonly [number, number])[] {
  let x = 0, y = 0
  return along(s => s).map((s, i) => {
    if (i) {
      const middle = s - 0.5 / BENDS
      const angle = Math.PI * smooth(clamp(t * 1.55 - 0.55 * (1 - middle)))
      x += Math.cos(angle) * PAGE_W / BENDS
      y += Math.sin(angle) * PAGE_W / BENDS
    }
    return [x, y + T.MathUtils.lerp(rise(s, right), rise(s, left), t) + 0.0006 * Math.sin(Math.PI * t)] as const
  })
}

/** What one page is painted on. */
interface Plate { canvas: HTMLCanvasElement; map: T.CanvasTexture; material: T.MeshStandardMaterial; key: string | null }

export function createNotebook(look: NotebookLook): Notebook {
  const group = new T.Group()
  group.name = 'notebook'
  const base = new Model()
  base.box([0, BOARD / 2, 0], [W, BOARD, H], look.cover, 0.0018, undefined, 'soft')
  // The pen, in a loop on the back cover.
  const penX = W / 2 + 0.011
  base.box([W / 2 + 0.004, 0.009, 0.02], [0.026, 0.02, 0.034], look.spine, 0.004, undefined, 'soft')
  base.cylinder([penX, 0.0095, 0.012], 0.0068, 0.0068, 0.25, look.pen, 'metal', [Math.PI / 2, 0, 0])
  base.cylinder([penX, 0.0095, 0.147], 0.0018, 0.0066, 0.022, look.nib, 'metal', [Math.PI / 2, 0, 0])
  group.add(base.finish())

  const spineModel = new Model()
  spineModel.box([0, 0, 0], [THICK, 0.0034, H], look.spine, 0.0016, undefined, 'soft')
  const spine = spineModel.finish()
  group.add(spine)

  /** The front cover, as it lies shut, from the hinge. */
  const cover = new T.Group()
  cover.position.set(HINGE, THICK / 2, 0)
  const lid = new Model()
  const shut: V3 = [W / 2, THICK / 2 - BOARD / 2, 0]
  lid.box(shut, [W, BOARD, H], look.cover, 0.0018, undefined, 'soft')
  lid.box([0.021, shut[1] + 0.0002, 0], [0.042, BOARD + 0.0008, H + 0.0006], look.spine, 0.0018, undefined, 'soft')
  lid.box([W - 0.046, shut[1] + 0.0006, 0], [0.011, BOARD + 0.0008, H + 0.001], look.band, 0.001)
  cover.add(lid.finish())
  group.add(cover)
  const paintLabel = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = look.label
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = look.ink
    ctx.globalAlpha = 0.5
    ctx.lineWidth = 3
    ctx.strokeRect(11, 11, w - 22, h - 22)
    ctx.globalAlpha = 1
    ctx.fillStyle = look.ink
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `72px ${handFamily}`
    ctx.fillText(look.title, w / 2, h * 0.4, w - 60)
    ctx.font = `38px ${handFamily}`
    ctx.fillText(look.under, w / 2, h * 0.74, w - 60)
  }
  const label = texture(384, 224, paintLabel)
  const plate = new T.Mesh(new T.PlaneGeometry(0.168, 0.098), new T.MeshStandardMaterial({ map: label, roughness: 0.92 }))
  plate.rotation.x = -Math.PI / 2
  plate.position.set(0.168, THICK / 2 + 0.0011, -0.075)
  plate.receiveShadow = true
  cover.add(plate)

  // The paper: a pile on the back cover, and one that goes over with the front.
  const edge = new T.MeshStandardMaterial({ color: '#efe5cd', roughness: 0.95 })
  // Short of the spine, where the page on top goes down.
  const gap = ROUND * PAGE_W
  const pileShape = new T.BoxGeometry(PAGE_W - 0.002 - gap, 1, PAGE_H - 0.001)
  const right = new T.Mesh(pileShape, edge), left = new T.Mesh(pileShape, edge)
  right.castShadow = right.receiveShadow = true
  group.add(right)
  cover.add(left)

  let open = 0
  /** The pair of pages it lies open at, and the leaf on its way to another: `t` 0 to 1. */
  let spread = 0
  let leaf: { to: number; t: number } | null = null
  let held: Held | null = null

  /** What share of the paper lies on the left. */
  const turned = (at: number, { spreads }: BookState) => at / Math.max(8, spreads)
  const pose = () => {
    const state = getBook()
    const from = turned(spread, state)
    const share = held ? leaf ? T.MathUtils.lerp(from, turned(leaf.to, state), smooth(leaf.t)) : from : 0
    const over = LEAST + (PILE - 2 * LEAST) * T.MathUtils.clamp(share, 0, 1)
    const e = smooth(open)
    cover.rotation.z = Math.PI * e
    // The spine lies down between the covers.
    spine.rotation.z = Math.PI / 2 * (1 + e)
    spine.position.set(HINGE, T.MathUtils.lerp(THICK / 2, 0.0017, e), 0)
    const rest = PILE - over
    right.scale.y = rest
    right.position.set(HINGE + (PAGE_W + gap) / 2, BOARD + rest / 2, 0)
    left.visible = Boolean(held)
    left.scale.y = over
    left.position.set((PAGE_W + gap) / 2, THICK / 2 - BOARD - over / 2, 0)
    if (!held) {
      // Nobody sees between them: one pile does.
      right.scale.y = PILE
      right.position.y = BOARD + PILE / 2
    }
    return { left: BOARD + over, right: BOARD + rest }
  }
  pose()

  const notebook: Notebook = {
    group,
    title: look.title + look.under,
    relabel: () => {
      const canvas = label.image as HTMLCanvasElement
      paintLabel(canvas.getContext('2d')!, canvas.width, canvas.height)
      label.needsUpdate = true
    },
    openness: () => open,
    hold: layer => {
      held = createPages(group, cover, layer)
      open = spread = 0
      leaf = null
      return () => {
        held?.dispose()
        held = null
        leaf = null
        open = spread = 0
        pose()
      }
    },
    step: (dt, goingBack, out) => {
      if (!held) return false
      const state = getBook()
      const before = open
      open = goingBack ? Math.max(0, open - dt / SHUT_S) : out >= OPENS_AT ? Math.min(1, open + dt / COVER_S) : open
      if (!leaf && !goingBack && open > 0.6 && state.spread !== spread) leaf = { to: state.spread, t: 0 }
      if (leaf) {
        // Asked for yet another page meanwhile, or to shut, it hurries.
        leaf.t = Math.min(1, leaf.t + dt / LEAF_S * (goingBack || state.spread !== leaf.to ? 2.5 : 1))
        if (leaf.t === 1) {
          spread = leaf.to
          leaf = null
        }
      }
      held.show(spread, leaf, pose(), state)
      return open !== before || Boolean(leaf) || (!goingBack && (open < 1 && out >= OPENS_AT || state.spread !== spread))
    },
    report: (camera, canvas, still) => {
      const sheets = held && still && open === 1 && !leaf && getBook().spread === spread ? held.sheets(camera, canvas) : null
      if (!sameSheets(sheets, getBook().sheets)) setBook({ sheets })
    },
  }
  group.userData.notebook = notebook
  return notebook
}

type Held = ReturnType<typeof createPages>

/** The two pages it is open at and the two sides of a leaf, with their pictures. They are there only while it is held. */
function createPages(group: T.Group, cover: T.Group, layer: number) {
  const own: { dispose: () => void }[] = []
  const plates: Plate[] = []
  /** In the frame of the spine: on the cover it goes over with it. */
  const root = new T.Group()
  root.position.x = HINGE
  group.add(root)
  const onCover = new T.Group()
  cover.add(onCover)
  // It lies in the cover upside down: turned over with it, it is as if laid beside the spine.
  onCover.rotation.z = -Math.PI
  onCover.position.y = THICK / 2

  const page = (side: Side, parent: T.Object3D, face: T.Side) => {
    const canvas = document.createElement('canvas')
    canvas.width = PAGE.width * SHARP
    canvas.height = PAGE.height * SHARP
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 8
    const material = new T.MeshStandardMaterial({ map, roughness: 0.94, side: face, emissive: '#ffd9a0', emissiveMap: map, emissiveIntensity: 0.16 })
    const geometry = sheetGeometry(side)
    const mesh = new T.Mesh(geometry, material)
    mesh.layers.set(layer)
    mesh.raycast = () => {}
    parent.add(mesh)
    own.push(map, material, geometry)
    const plate: Plate = { canvas, map, material, key: null }
    plates.push(plate)
    return { mesh, plate, side }
  }
  // Laid out from the spine to the left, a page's face looks down by its winding, and up once mirrored.
  const pages = { left: page('left', onCover, T.BackSide), right: page('right', root, T.FrontSide) }
  const leafFaces = { right: page('right', root, T.FrontSide), left: page('left', root, T.BackSide) }
  const flat = (side: Side, height: number) => along(s => [(side === 'left' ? -1 : 1) * s * PAGE_W, rise(s, height) + 0.0003] as const)

  const ink = ({ plate, side }: { plate: Plate; side: Side }, spread: number, state: BookState) => {
    const { key, paint } = state.ink(spread, side)
    if (plate.key === key) return
    plate.key = key
    const ctx = plate.canvas.getContext('2d')!
    ctx.setTransform(SHARP, 0, 0, SHARP, 0, 0)
    ctx.clearRect(0, 0, PAGE.width, PAGE.height)
    paint(ctx)
    plate.map.needsUpdate = true
  }

  const corner = new T.Vector3()
  /** Where a page lies on the screen. It is flat but for the strip at the spine, which has no writing. */
  const sheet = (side: Side, height: number, camera: T.OrthographicCamera, canvas: { left: number; top: number; width: number; height: number }): Sheet => {
    const at = (u: number, v: number) => {
      corner.set((side === 'left' ? u - 1 : u) * PAGE_W, height, (v - 0.5) * PAGE_H).applyMatrix4(root.matrixWorld).project(camera)
      return [canvas.left + (corner.x + 1) / 2 * canvas.width, canvas.top + (1 - corner.y) / 2 * canvas.height]
    }
    const [x, y] = at(0, 0), [ax, ay] = at(1, 0), [dx, dy] = at(0, 1)
    return [(ax - x) / PAGE.width, (ay - y) / PAGE.width, (dx - x) / PAGE.height, (dy - y) / PAGE.height, x, y]
  }

  let heights = { left: 0, right: 0 }
  return {
    show: (spread: number, leaf: { to: number; t: number } | null, now: { left: number; right: number }, state: BookState) => {
      heights = now
      const forward = Boolean(leaf && leaf.to > spread)
      bend(pages.left.mesh.geometry, flat('left', now.left))
      bend(pages.right.mesh.geometry, flat('right', now.right))
      ink(pages.left, leaf && !forward ? leaf.to : spread, state)
      ink(pages.right, leaf && forward ? leaf.to : spread, state)
      leafFaces.left.mesh.visible = leafFaces.right.mesh.visible = Boolean(leaf)
      if (!leaf) return
      const t = smooth(leaf.t)
      const curve = leafCurve(forward ? t : 1 - t, now.right, now.left)
      bend(leafFaces.right.mesh.geometry, curve)
      bend(leafFaces.left.mesh.geometry, curve)
      ink(leafFaces.right, forward ? spread : leaf.to, state)
      ink(leafFaces.left, forward ? leaf.to : spread, state)
    },
    sheets: (camera: T.OrthographicCamera, canvas: { left: number; top: number; width: number; height: number }) => ({
      left: sheet('left', heights.left, camera, canvas),
      right: sheet('right', heights.right, camera, canvas),
    }),
    dispose: () => {
      root.removeFromParent()
      onCover.removeFromParent()
      own.forEach(thing => thing.dispose())
      for (const { canvas } of plates) canvas.width = canvas.height = 0
    },
  }
}

const UP = new T.Vector3(0, 1, 0)

/**
 * What takes a notebook from its place (`home`) to in front of the visitor, as heldTransform does for other things. It is
 * lifted off the table first, comes round in an arc, turns its cover to them on the way, and, as it opens, moves over
 * so that the spine is in the middle.
 */
export function bookTransform(home: T.Matrix4, camera: T.OrthographicCamera, size: { width: number; height: number }, area: Area, out: number, open: number): T.Matrix4 {
  const from = { at: new T.Vector3(), turn: new T.Quaternion(), scale: new T.Vector3() }
  home.decompose(from.at, from.turn, from.scale)
  const wide = Math.max(area.width * 0.6, area.width - 2 * SIDE_ROOM)
  const scale = FILL / camera.zoom * Math.min(wide / (2 * W + 0.03), area.height / (H + 0.02))
  const turn = camera.getWorldQuaternion(new T.Quaternion())
    .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2 - LEAN))
  // What of it is in the middle of the free room.
  const middle = new T.Vector3(T.MathUtils.lerp(0, HINGE, smooth(open)), THICK / 2, 0).multiplyScalar(scale).applyQuaternion(turn)
  const to = new T.Vector3((2 * area.left + area.width) / size.width - 1, 1 - (2 * area.top + area.height) / size.height, 0).unproject(camera).sub(middle)
  const e = smooth(out)
  const lifted = from.at.clone().addScaledVector(UP, 0.34 * camera.top / camera.zoom + 0.25)
  // A curve that sets out straight up and ends at the eye.
  const at = from.at.clone().multiplyScalar((1 - e) ** 2).addScaledVector(lifted, 2 * e * (1 - e)).addScaledVector(to, e * e)
  return new T.Matrix4().compose(
    at,
    from.turn.clone().slerp(turn, smooth(clamp((out - 0.1) / 0.9))),
    new T.Vector3().setScalar(from.scale.x * (scale / from.scale.x) ** e),
  ).multiply(home.clone().invert())
}

/** Whether it may set out for home: not before it is nearly shut. */
export const mayLeave = (notebook: Notebook) => notebook.openness() <= LEAVES_AT
