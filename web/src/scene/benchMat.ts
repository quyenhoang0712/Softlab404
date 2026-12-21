import * as T from 'three'
import { labBenchMat } from './architecture'

/**
 * The lab bench's blue ESD cutting mat: a 3.5 mm slab of matte rubber with rounded corners and a
 * darker cut edge, printed with a measuring grid, rulers round all four edges, a protractor in the
 * free space between the green board and the robot arm, and a maker's line in one corner.
 *
 * The print is drawn at 11 px per centimetre on a canvas of the mat's own proportions (2068 × 902
 * for 188 × 82 cm), so every grid cell is square. Lines are never under 1.5 px and the texture is
 * mipmapped and anisotropically filtered, so the grid neither shimmers nor turns to moiré when the
 * isometric camera sees it shrunk and at a slant.
 */

/** Pixels per centimetre of mat. */
export const MAT_PX_PER_CM = 11
/** The ruler band round the edge, centimetres. */
const BAND = 3

export const MAT_COLORS = {
  base: '#1e4e6e',
  edge: '#163b54',
  /** The cut side of the slab: a shade under the border. */
  side: '#11304a',
  line: '226, 238, 236',
  ink: '#e8e4d6',
} as const

/** Where the protractor sits, bench-local metres: in the free space between the board and the arm. */
export const MAT_PROTRACTOR = { x: 0.38, z: 0.29, radius: 0.14 } as const

/** The mat's canvas size: its length and depth at `MAT_PX_PER_CM`. */
export function matCanvasSize() {
  return {
    width: Math.round(labBenchMat.length * 100 * MAT_PX_PER_CM),
    height: Math.round(labBenchMat.depth * 100 * MAT_PX_PER_CM),
  }
}

/**
 * Paints the mat. Canvas x runs along the bench (bench-local +x, left to right as the room is seen);
 * the canvas top is the bench's far side (bench-local -z), so the numbers read upright from the room.
 */
export function paintBenchMat(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const px = MAT_PX_PER_CM
  const cm = (v: number) => v * px
  const lengthCm = w / px, depthCm = h / px

  // The ground and the darker border band the rulers are printed on.
  ctx.fillStyle = MAT_COLORS.edge
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = MAT_COLORS.base
  ctx.fillRect(cm(BAND), cm(BAND), w - cm(2 * BAND), h - cm(2 * BAND))

  const line = (alpha: number, width: number) => {
    ctx.strokeStyle = `rgba(${MAT_COLORS.line}, ${alpha})`
    ctx.lineWidth = width
  }
  const segment = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y1)
    ctx.stroke()
  }

  // The grid: faint centimetres, clearer every 5 cm, clearest every 10 cm, measured from the field's
  // corner so every cell is a whole centimetre.
  const x0 = cm(BAND), y0 = cm(BAND), x1 = w - cm(BAND), y1 = h - cm(BAND)
  const fieldW = Math.floor(lengthCm - 2 * BAND), fieldH = Math.floor(depthCm - 2 * BAND)
  for (const [step, alpha, width] of [[1, 0.13, 1.5], [5, 0.3, 2], [10, 0.46, 2.6]] as const) {
    line(alpha, width)
    for (let i = 0; i <= fieldW; i += step) segment(x0 + cm(i), y0, x0 + cm(i), y1)
    for (let j = 0; j <= fieldH; j += step) segment(x0, y0 + cm(j), x1, y0 + cm(j))
  }
  // A small cross at every 10 cm crossing.
  line(0.85, 2)
  for (let i = 10; i < fieldW; i += 10) {
    for (let j = 10; j < fieldH; j += 10) {
      const cx = x0 + cm(i), cy = y0 + cm(j)
      segment(cx - cm(0.6), cy, cx + cm(0.6), cy)
      segment(cx, cy - cm(0.6), cx, cy + cm(0.6))
    }
  }

  // Rulers on all four edges: ticks every 5 mm, longer every centimetre and every 5 cm, numbered
  // every 10 cm, reading from the field's corner.
  ctx.fillStyle = MAT_COLORS.ink
  ctx.font = `600 ${cm(1.15)}px ui-monospace, Menlo, Consolas, monospace`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  // `i` counts half centimetres: 10 cm, 5 cm, 1 cm and 5 mm ticks.
  const tick = (i: number): [number, number] =>
    i % 20 === 0 ? [cm(1.35), 2.6] : i % 10 === 0 ? [cm(1), 2.2] : i % 2 === 0 ? [cm(0.68), 1.8] : [cm(0.4), 1.5]
  const ink = (alpha: number) => { ctx.strokeStyle = `rgba(232, 228, 214, ${alpha})` }
  // Along the length (top and bottom): i counts half centimetres.
  for (let i = 0; i <= fieldW * 2; i++) {
    const x = x0 + cm(i / 2)
    const [len, width] = tick(i)
    ink(0.88)
    ctx.lineWidth = width
    segment(x, y0, x, y0 - len)
    segment(x, y1, x, y1 + len)
    if (i % 20 === 0) {
      // Beside its tick, toward the edge.
      const label = String(i / 2)
      ctx.textAlign = 'left'
      ctx.fillText(label, x + cm(0.35), cm(0.95))
      ctx.fillText(label, x + cm(0.35), h - cm(0.95))
      ctx.textAlign = 'center'
    }
  }
  // Across the depth (left and right).
  for (let j = 0; j <= fieldH * 2; j++) {
    const y = y0 + cm(j / 2)
    const [len, width] = tick(j)
    ink(0.88)
    ctx.lineWidth = width
    segment(x0, y, x0 - len, y)
    segment(x1, y, x1 + len, y)
    if (j % 20 === 0 && j > 0 && j < fieldH * 2) {
      const label = String(j / 2)
      ctx.fillText(label, cm(1.1), y - cm(0.8))
      ctx.fillText(label, w - cm(1.1), y - cm(0.8))
    }
  }

  // The protractor, 0°–180°, its straight edge toward the room and its arc toward the far side.
  const center = toCanvas(MAT_PROTRACTOR.x, MAT_PROTRACTOR.z)
  const r = cm(MAT_PROTRACTOR.radius * 100)
  const at = (deg: number, radius: number): [number, number] => {
    const a = (deg * Math.PI) / 180
    return [center[0] + Math.cos(a) * radius, center[1] - Math.sin(a) * radius]
  }
  // The guide lines: the centre axes (dashed, across the work area) and the 45° diagonals.
  ctx.setLineDash([cm(1), cm(0.7)])
  line(0.55, 2)
  segment(center[0] - r * 1.45, center[1], center[0] + r * 1.45, center[1])
  segment(center[0], center[1] + cm(3), center[0], center[1] - r * 1.25)
  line(0.4, 2)
  segment(...at(45, 0), ...at(45, r * 1.2))
  segment(...at(135, 0), ...at(135, r * 1.2))
  ctx.setLineDash([])
  // The two arcs and the base line.
  line(0.85, 2.6)
  ctx.beginPath()
  ctx.arc(center[0], center[1], r, Math.PI, 2 * Math.PI)
  ctx.stroke()
  line(0.5, 2)
  ctx.beginPath()
  ctx.arc(center[0], center[1], r * 0.62, Math.PI, 2 * Math.PI)
  ctx.stroke()
  line(0.85, 2.4)
  segment(center[0] - r, center[1], center[0] + r, center[1])
  // Ticks every 5°, longer every 15° and at 45° and 90°; labels on the 15° marks.
  for (let deg = 0; deg <= 180; deg += 5) {
    const major = deg % 15 === 0
    const long = deg % 45 === 0
    ink(major ? 0.95 : 0.75)
    ctx.lineWidth = long ? 2.6 : major ? 2.2 : 1.6
    segment(...at(deg, r), ...at(deg, r - (long ? cm(1.6) : major ? cm(1.1) : cm(0.6))))
    if (major) {
      ctx.save()
      const [lx, ly] = at(deg, r - cm(2.4))
      ctx.translate(lx, ly)
      ctx.rotate(Math.PI / 2 - (deg * Math.PI) / 180)
      ctx.font = `600 ${cm(long ? 1.05 : 0.9)}px ui-monospace, Menlo, Consolas, monospace`
      ctx.fillText(`${deg}°`, 0, 0)
      ctx.restore()
    }
  }
  // The pivot.
  line(0.95, 2)
  ctx.beginPath()
  ctx.arc(center[0], center[1], cm(0.5), 0, 2 * Math.PI)
  ctx.stroke()

  // The maker's line, small, in the near right corner of the field (the soldering station stands
  // in the near left one), clear of the robot arm's base.
  ctx.textAlign = 'right'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = 'rgba(232, 228, 214, 0.78)'
  ctx.font = `600 ${cm(1.25)}px ui-monospace, Menlo, Consolas, monospace`
  ctx.fillText('SOFTLAB · ESD MAT · 1:1', x1 - cm(1.6), y1 - cm(1.4))
}

/** Bench-local (x, z) in metres to canvas pixels. */
function toCanvas(x: number, z: number): [number, number] {
  const left = labBenchMat.x - labBenchMat.length / 2, far = labBenchMat.z - labBenchMat.depth / 2
  return [(x - left) * 100 * MAT_PX_PER_CM, (z - far) * 100 * MAT_PX_PER_CM]
}

/** The rounded slab, lying on y = 0 with its top at the mat's thickness, centred on the origin. */
export function benchMatGeometry() {
  const { length: L, depth: D, thickness, radius: r } = labBenchMat
  const shape = new T.Shape()
  shape.moveTo(-L / 2 + r, -D / 2)
  shape.lineTo(L / 2 - r, -D / 2)
  shape.quadraticCurveTo(L / 2, -D / 2, L / 2, -D / 2 + r)
  shape.lineTo(L / 2, D / 2 - r)
  shape.quadraticCurveTo(L / 2, D / 2, L / 2 - r, D / 2)
  shape.lineTo(-L / 2 + r, D / 2)
  shape.quadraticCurveTo(-L / 2, D / 2, -L / 2, D / 2 - r)
  shape.lineTo(-L / 2, -D / 2 + r)
  shape.quadraticCurveTo(-L / 2, -D / 2, -L / 2 + r, -D / 2)
  // Group 0: the faces (top and bottom); group 1: the cut edge.
  const geometry = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 6 })
  // The print spans the face edge to edge: u along the length, v = 1 at the far side (shape +y).
  const pos = geometry.attributes.position, uv = geometry.attributes.uv
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + L / 2) / L, (pos.getY(i) + D / 2) / D)
  // Flat on the bench: the extrusion goes up, the shape's +y to the far side (bench-local -z).
  geometry.rotateX(-Math.PI / 2)
  geometry.computeVertexNormals()
  return geometry
}

export interface BenchMat {
  mesh: T.Mesh
  texture: T.CanvasTexture
  /** Sharper at a slant: up to 8×, as far as the renderer goes (none, or 1, without one). */
  setAnisotropy(renderer?: { capabilities?: { getMaxAnisotropy?: () => number } } | null): void
  dispose(): void
}

export function createBenchMat(): BenchMat {
  const { width, height } = matCanvasSize()
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) paintBenchMat(ctx, width, height)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.wrapS = texture.wrapT = T.ClampToEdgeWrapping
  texture.anisotropy = 4

  const face = new T.MeshStandardMaterial({ map: texture, roughness: 0.9, metalness: 0 })
  const side = new T.MeshStandardMaterial({ color: MAT_COLORS.side, roughness: 0.92, metalness: 0 })
  const geometry = benchMatGeometry()
  const mesh = new T.Mesh(geometry, [face, side])
  mesh.name = 'lab-bench-mat'
  mesh.receiveShadow = true
  mesh.castShadow = false
  // Not a station: clicks go to what stands on it, and the bench top under it stops the ray.
  mesh.raycast = () => {}

  return {
    mesh,
    texture,
    setAnisotropy(renderer) {
      const max = renderer?.capabilities?.getMaxAnisotropy?.() ?? 1
      const next = Math.max(1, Math.min(8, max))
      if (texture.anisotropy !== next) {
        texture.anisotropy = next
        texture.needsUpdate = true
      }
    },
    dispose() {
      geometry.dispose()
      face.dispose()
      side.dispose()
      texture.dispose()
      canvas.width = canvas.height = 0
      mesh.removeFromParent()
    },
  }
}
