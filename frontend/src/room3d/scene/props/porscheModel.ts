import * as T from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

interface StationProfile {
  z: number
  bottomY: number
  sillY: number
  beltY: number
  crestY: number
  centerDeckY: number
  halfW: number
  beltHalfW: number
  deckHalfW: number
  crestX: number
}

function createCarbonTexture(): T.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 32
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#1b1918'
  ctx.fillRect(0, 0, 32, 32)
  for (let y = 0; y < 32; y += 4) {
    for (let x = 0; x < 32; x += 4) {
      const alt = ((x + y) / 4) % 2 === 0
      ctx.fillStyle = alt ? '#272422' : '#171514'
      ctx.fillRect(x, y, 4, 2)
      ctx.fillStyle = alt ? '#201d1c' : '#2b2725'
      ctx.fillRect(x, y + 2, 4, 2)
    }
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(16, 16)
  return tex
}

function pushToBucket(
  buckets: Map<string, T.BufferGeometry[]>,
  key: string,
  geo: T.BufferGeometry,
  pos?: [number, number, number],
  rot?: [number, number, number],
  scl?: [number, number, number],
) {
  const g = geo.index ? geo.toNonIndexed() : geo
  if (g !== geo) geo.dispose()
  g.clearGroups()
  if (!g.attributes.normal) g.computeVertexNormals()
  if (pos || rot || scl) {
    const m = new T.Matrix4().compose(
      new T.Vector3(...(pos ?? [0, 0, 0])),
      new T.Quaternion().setFromEuler(new T.Euler(...(rot ?? [0, 0, 0]))),
      new T.Vector3(...(scl ?? [1, 1, 1])),
    )
    g.applyMatrix4(m)
  }
  if (!g.attributes.uv) {
    const count = g.attributes.position.count
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(count * 2), 2))
  }
  const arr = buckets.get(key) ?? []
  arr.push(g)
  buckets.set(key, arr)
}

/**
 * Generates a continuous multi-station closed lofted shell representing the lower hull,
 * sculpted 911 hood valley, raised frog-eye fender crowns, tapered waist doors, and wide rear haunches.
 * Wheel well zones are recessed cleanly inward so the 4 wheels sit inside real open arches.
 */
type Point = readonly [number, number, number]

// Cross-sections from the nose (+Z = +0.328) to the tail (-0.318).
const STATIONS: readonly StationProfile[] = [
  // Front nose & bumper tip (+Z = +0.328)
  { z: 0.328, bottomY: 0.030, sillY: 0.044, beltY: 0.066, crestY: 0.068, centerDeckY: 0.060, halfW: 0.098, beltHalfW: 0.094, deckHalfW: 0.072, crestX: 0.068 },
  { z: 0.312, bottomY: 0.029, sillY: 0.050, beltY: 0.082, crestY: 0.085, centerDeckY: 0.071, halfW: 0.122, beltHalfW: 0.116, deckHalfW: 0.088, crestX: 0.084 },
  { z: 0.285, bottomY: 0.028, sillY: 0.056, beltY: 0.096, crestY: 0.102, centerDeckY: 0.083, halfW: 0.136, beltHalfW: 0.131, deckHalfW: 0.098, crestX: 0.095 },
  { z: 0.254, bottomY: 0.028, sillY: 0.060, beltY: 0.106, crestY: 0.114, centerDeckY: 0.094, halfW: 0.143, beltHalfW: 0.138, deckHalfW: 0.105, crestX: 0.103 },
  // Smooth widebody crown right across front wheel arch (lower sill lifts smoothly around wheel)
  { z: 0.222, bottomY: 0.029, sillY: 0.063, beltY: 0.111, crestY: 0.119, centerDeckY: 0.103, halfW: 0.145, beltHalfW: 0.141, deckHalfW: 0.106, crestX: 0.103 },
  { z: 0.184, bottomY: 0.030, sillY: 0.066, beltY: 0.114, crestY: 0.121, centerDeckY: 0.110, halfW: 0.145, beltHalfW: 0.142, deckHalfW: 0.106, crestX: 0.102 },
  { z: 0.146, bottomY: 0.029, sillY: 0.062, beltY: 0.115, crestY: 0.119, centerDeckY: 0.114, halfW: 0.143, beltHalfW: 0.139, deckHalfW: 0.105, crestX: 0.100 },
  // Post-front-fender waist & sculpted doors
  { z: 0.106, bottomY: 0.028, sillY: 0.055, beltY: 0.116, crestY: 0.118, centerDeckY: 0.116, halfW: 0.136, beltHalfW: 0.133, deckHalfW: 0.105, crestX: 0.097 },
  { z: 0.052, bottomY: 0.028, sillY: 0.054, beltY: 0.118, crestY: 0.119, centerDeckY: 0.118, halfW: 0.133, beltHalfW: 0.130, deckHalfW: 0.104, crestX: 0.096 },
  { z: 0.000, bottomY: 0.028, sillY: 0.054, beltY: 0.120, crestY: 0.121, centerDeckY: 0.120, halfW: 0.134, beltHalfW: 0.131, deckHalfW: 0.104, crestX: 0.096 },
  { z: -0.056, bottomY: 0.028, sillY: 0.055, beltY: 0.122, crestY: 0.124, centerDeckY: 0.121, halfW: 0.138, beltHalfW: 0.136, deckHalfW: 0.106, crestX: 0.100 },
  // Muscular 992 rear haunches sweeping smoothly over rear axle
  { z: -0.105, bottomY: 0.028, sillY: 0.058, beltY: 0.126, crestY: 0.131, centerDeckY: 0.122, halfW: 0.146, beltHalfW: 0.145, deckHalfW: 0.111, crestX: 0.107 },
  { z: -0.138, bottomY: 0.029, sillY: 0.062, beltY: 0.128, crestY: 0.133, centerDeckY: 0.122, halfW: 0.149, beltHalfW: 0.147, deckHalfW: 0.110, crestX: 0.107 },
  { z: -0.170, bottomY: 0.030, sillY: 0.064, beltY: 0.128, crestY: 0.132, centerDeckY: 0.120, halfW: 0.149, beltHalfW: 0.147, deckHalfW: 0.108, crestX: 0.105 },
  { z: -0.205, bottomY: 0.030, sillY: 0.062, beltY: 0.124, crestY: 0.128, centerDeckY: 0.116, halfW: 0.146, beltHalfW: 0.144, deckHalfW: 0.106, crestX: 0.103 },
  // Rear quarters & ducktail taper
  { z: -0.244, bottomY: 0.031, sillY: 0.058, beltY: 0.118, crestY: 0.121, centerDeckY: 0.112, halfW: 0.142, beltHalfW: 0.140, deckHalfW: 0.104, crestX: 0.100 },
  { z: -0.278, bottomY: 0.034, sillY: 0.062, beltY: 0.113, crestY: 0.115, centerDeckY: 0.109, halfW: 0.135, beltHalfW: 0.131, deckHalfW: 0.099, crestX: 0.094 },
  { z: -0.304, bottomY: 0.038, sillY: 0.066, beltY: 0.106, crestY: 0.108, centerDeckY: 0.105, halfW: 0.124, beltHalfW: 0.118, deckHalfW: 0.090, crestX: 0.083 },
  { z: -0.318, bottomY: 0.044, sillY: 0.072, beltY: 0.096, crestY: 0.098, centerDeckY: 0.096, halfW: 0.102, beltHalfW: 0.096, deckHalfW: 0.072, crestX: 0.066 },
]

interface WheelArch {
  /** The axle: the arch is a half circle round it, with straight legs down to the sill. */
  readonly z: number
  readonly y: number
  readonly radius: number
  /** How far in from the middle of the car the wheel has room. */
  readonly innerX: number
}

const WHEEL_RADIUS = { front: 0.0495, rear: 0.0515 }
const ARCHES: readonly WheelArch[] = [
  { z: 0.184, y: WHEEL_RADIUS.front, radius: WHEEL_RADIUS.front + 0.006, innerX: 0.1 },
  { z: -0.17, y: WHEEL_RADIUS.rear, radius: WHEEL_RADIUS.rear + 0.006, innerX: 0.1 },
]

/** The body's cross-section anywhere along the car: a smooth curve through the stations that never overshoots them. */
function sectionAt(z: number): StationProfile {
  const last = STATIONS.length - 1
  const at = Math.min(Math.max(STATIONS.findIndex(s => s.z <= z), 1), last)
  const from = at - 1
  const t = Math.min(1, Math.max(0, (STATIONS[from].z - z) / (STATIONS[from].z - STATIONS[at].z)))
  const value = (key: keyof StationProfile): number => {
    const v = (i: number) => STATIONS[i][key] ?? 0
    const slope = (i: number) => (v(i + 1) - v(i)) / (STATIONS[i].z - STATIONS[i + 1].z)
    const tangent = (i: number) => {
      if (i === 0 || i === last) return slope(Math.min(i, last - 1))
      const [before, after] = [slope(i - 1), slope(i)]
      return before * after <= 0 ? 0 : (2 * before * after) / (before + after)
    }
    const step = STATIONS[from].z - STATIONS[at].z
    const [t2, t3] = [t * t, t * t * t]
    return (2 * t3 - 3 * t2 + 1) * v(from) + (t3 - 2 * t2 + t) * step * tangent(from)
      + (3 * t2 - 2 * t3) * v(at) + (t3 - t2) * step * tangent(at)
  }
  return {
    z, bottomY: value('bottomY'), sillY: value('sillY'), beltY: value('beltY'), crestY: value('crestY'), centerDeckY: value('centerDeckY'),
    halfW: value('halfW'), beltHalfW: value('beltHalfW'), deckHalfW: value('deckHalfW'), crestX: value('crestX'),
  }
}

/** The top of a section from the belt line to the middle, as [x, y]. */
function topLine(s: StationProfile): [number, number][] {
  return [
    [s.beltHalfW, s.beltY],
    [s.deckHalfW + (s.beltHalfW - s.deckHalfW) * 0.44, s.crestY],
    [s.crestX, s.crestY + 0.002],
    [s.crestX * 0.48, s.centerDeckY + (s.crestY - s.centerDeckY) * 0.25],
    [0, s.centerDeckY],
  ]
}

/** How high the bodywork is at a point seen from above, for the parts that lie on it. */
function bodyTopAt(x: number, z: number): number {
  const line = topLine(sectionAt(z))
  const away = Math.min(Math.abs(x), line[0][0])
  for (let i = 1; i < line.length; i++) {
    const [[outX, outY], [inX, inY]] = [line[i - 1], line[i]]
    if (away >= inX) return inY + (outY - inY) * ((away - inX) / (outX - inX))
  }
  return line[line.length - 1][1]
}

/**
 * A skin over rings of as many points each, closed at both ends, facing out whichever way the rings run.
 * `hollow`: seen from the inside, without its last end and without the side between a ring's last point and its first.
 */
function loft(rings: readonly (readonly Point[])[], hollow = false): T.BufferGeometry {
  const size = rings[0].length
  const walls: Point[][] = []
  const open: Point[][] = []
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let i = 0; i < size; i++) {
      const next = (i + 1) % size
      const [a, b, c, d] = [rings[r][i], rings[r][next], rings[r + 1][next], rings[r + 1][i]]
      ;(next === 0 ? open : walls).push([a, d, b], [b, d, c])
    }
  }
  const cap = (ring: readonly Point[], last: boolean) => {
    const middle = [0, 1, 2].map(axis => ring.reduce((sum, p) => sum + p[axis], 0) / size) as unknown as Point
    return ring.map((p, i): Point[] => (last ? [middle, ring[(i + 1) % size], p] : [middle, p, ring[(i + 1) % size]]))
  }
  const first = cap(rings[0], false)
  const end = cap(rings[rings.length - 1], true)
  const volume = [...walls, ...open, ...first, ...end].reduce((sum, [a, b, c]) => sum
    + a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]), 0)
  const faces = hollow ? [...walls, ...first] : [...walls, ...open, ...first, ...end]
  const turned = volume < 0 !== hollow ? faces.map(([a, b, c]) => [a, c, b]) : faces
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(turned.flat(2), 3))
  // Edges sharper than this stay edges: the rim of a wheel arch, not the curve of a fender.
  const creased = toCreasedNormals(geo, 1)
  if (creased !== geo) geo.dispose()
  return creased
}

/** Lofted bodywork with the four wheel arches cut out of its sides. */
function buildSculptedBodyGeometry(): T.BufferGeometry {
  const ring = (z: number, arch: WheelArch | null): Point[] => {
    const s = sectionAt(z)
    let side: [number, number][]
    if (arch) {
      const top = arch.y + Math.sqrt(Math.max(0, arch.radius ** 2 - (z - arch.z) ** 2))
      side = [[arch.innerX, s.bottomY], [arch.innerX, top], [s.halfW, top], [s.beltHalfW, (top + s.beltY) / 2]]
    } else {
      side = [[s.halfW * 0.68, s.bottomY], [s.halfW * 0.96, s.bottomY + (s.sillY - s.bottomY) * 0.35], [s.halfW, s.sillY], [s.beltHalfW, (s.sillY + s.beltY) * 0.56]]
    }
    const right = [...side, ...topLine(s)]
    const left = right.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y])
    return ([[0, s.bottomY], ...right, ...left] as [number, number][]).map(([x, y]): Point => [x, y, z])
  }

  const rings: Point[][] = []
  const between = (from: number, to: number) => {
    const inside = STATIONS.map(s => s.z).filter(z => z < from && z > to)
    const marks = [from, ...inside, to]
    for (let i = 0; i < marks.length; i++) {
      rings.push(ring(marks[i], null))
      if (i + 1 < marks.length) rings.push(ring((marks[i] + marks[i + 1]) / 2, null))
    }
  }
  let from = STATIONS[0].z
  for (const arch of ARCHES) {
    between(from, arch.z + arch.radius)
    // Two rings at the same place, whole and cut, make the front and back wall of the arch.
    for (let i = 0; i <= ARCH_STEPS; i++) rings.push(ring(arch.z + arch.radius * Math.cos((i / ARCH_STEPS) * Math.PI), arch))
    from = arch.z - arch.radius
  }
  between(from, STATIONS[STATIONS.length - 1].z)
  return loft(rings)
}

const ARCH_STEPS = 20

/** The edge of a wheel arch as [z, y], `out` beyond it: up one leg, over the wheel and down the other. */
function archLine(arch: WheelArch, out: number): [number, number][] {
  const radius = arch.radius + out
  const foot = (z: number): [number, number] => [z, sectionAt(z).bottomY + 0.004]
  const curve = Array.from({ length: ARCH_STEPS + 1 }, (_, i): [number, number] => {
    const angle = (i / ARCH_STEPS) * Math.PI
    return [arch.z + Math.cos(angle) * radius, arch.y + Math.sin(angle) * radius]
  })
  return [foot(arch.z + radius), ...curve, foot(arch.z - radius)]
}

/** The dark inside of a wheel arch. */
function buildWheelWell(arch: WheelArch, side: number): T.BufferGeometry {
  const line = archLine(arch, -0.0004)
  return loft([
    line.map(([z, y]): Point => [side * (arch.innerX + 0.0004), y, z]),
    line.map(([z, y]): Point => [side * (sectionAt(z).halfW - 0.005), y, z]),
  ], true)
}

/** The lip round a wheel arch. It follows the side of the car, which is not flat, so nothing shows between the two. */
function buildWheelArchLip(arch: WheelArch, side: number): T.BufferGeometry {
  const inner = archLine(arch, -0.0008)
  const outer = archLine(arch, 0.0042)
  return loft(inner.map(([z, y], i) => {
    const [outZ, outY] = outer[i]
    const face = sectionAt(z).halfW
    return [
      [side * (face - 0.008), y, z], [side * (face + 0.0022), y, z],
      [side * (sectionAt(outZ).halfW + 0.0016), outY, outZ], [side * (sectionAt(outZ).halfW - 0.008), outY, outZ],
    ] as Point[]
  }))
}

/**
 * A part lying on the bodywork: `at(u, v)` is its [x, z] for u round its edge (0 to 1) and v from its middle (0) out (1),
 * `rise` how far it stands out there. Its height is the body's own, so it can neither float nor sink.
 */
function buildOnBody(at: (u: number, v: number) => [number, number], rise: (v: number) => number, around = 28, rows = 6): T.BufferGeometry {
  const rings: Point[][] = []
  const ring = (v: number, up: number) => Array.from({ length: around }, (_, i): Point => {
    const [x, z] = at(i / around, v)
    return [x, bodyTopAt(x, z) + up, z]
  })
  rings.push(ring(1, -0.004))
  for (let row = rows; row >= 0; row--) rings.push(ring(Math.max(row / rows, 0.02), rise(row / rows)))
  return loft(rings)
}

const LAMP = { x: 0.1, z: 0.277, width: 0.0165, length: 0.0225, turn: 0.35 }

/** One round headlight, or the dark rim round it: larger and flatter. */
function buildHeadlight(side: number, size: number, rise: (v: number) => number): T.BufferGeometry {
  const [cos, sin] = [Math.cos(LAMP.turn), Math.sin(LAMP.turn)]
  return buildOnBody((u, v) => {
    const a = Math.cos(u * Math.PI * 2) * LAMP.width * size * v
    const b = Math.sin(u * Math.PI * 2) * LAMP.length * size * v
    return [side * (LAMP.x + a * cos - b * sin), LAMP.z + a * sin + b * cos]
  }, rise)
}

/** A flat vent lying on the bodywork, `width` by `length`, its back narrowed to `back` of its width. */
function buildVent(x: number, z: number, width: number, length: number, back = 1): T.BufferGeometry {
  const corners: [number, number][] = [[-1, 1], [1, 1], [back, -1], [-back, -1]]
  return buildOnBody((u, v) => {
    const at = u * corners.length
    const [a, b] = [corners[Math.floor(at)], corners[(Math.floor(at) + 1) % corners.length]]
    const t = at % 1
    return [x + (a[0] + (b[0] - a[0]) * t) * (width / 2) * v, z + (a[1] + (b[1] - a[1]) * t) * (length / 2) * v]
  }, () => 0.0009, 16, 2)
}

/** The splitter under the nose: a blade with the outline of the bumper above it. */
function buildSplitter(): T.BufferGeometry {
  const tip = STATIONS[0].z
  const outline = Array.from({ length: 11 }, (_, i): [number, number] => {
    const z = tip - (i / 10) * 0.062
    return [sectionAt(z).halfW + 0.006, z + 0.01 * (1 - i / 10)]
  })
  const edge = [...outline, ...[...outline].reverse().map(([x, z]): [number, number] => [-x, z])]
  return loft([0.0215, 0.031].map(y => edge.map(([x, z]): Point => [x, y, z])))
}

/** The inside of a tube, for a wheel one can look into. */
function insideOut(geo: T.BufferGeometry): T.BufferGeometry {
  const flat = geo.toNonIndexed()
  geo.dispose()
  const position = flat.attributes.position
  for (let i = 0; i < position.count; i += 3) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
    position.setXYZ(i, position.getX(i + 1), position.getY(i + 1), position.getZ(i + 1))
    position.setXYZ(i + 1, x, y, z)
  }
  flat.computeVertexNormals()
  return flat
}

/**
 * Curved tapered Porsche 911 flyline cabin shell (fastback glasshouse + roof crown).
 * Uses station lofting so front windshield rakes cleanly back to the rounded roof peak and sweeps to the rear deck.
 */
function buildCabinLoft(inset = 0, yOffset = 0, glassOnly = false): T.BufferGeometry {
  interface CabinSlice {
    z: number
    baseY: number
    topY: number
    baseW: number
    topW: number
  }

  const allSlices: CabinSlice[] = [
    { z: 0.114, baseY: 0.112, topY: 0.118, baseW: 0.104, topW: 0.094 }, // A-pillar cowl base
    { z: 0.072, baseY: 0.116, topY: 0.156, baseW: 0.105, topW: 0.088 }, // Windshield mid
    { z: 0.025, baseY: 0.118, topY: 0.186, baseW: 0.106, topW: 0.082 }, // Header / B-top
    { z: -0.020, baseY: 0.120, topY: 0.192, baseW: 0.107, topW: 0.082 }, // Roof crown
    { z: -0.072, baseY: 0.121, topY: 0.185, baseW: 0.108, topW: 0.083 }, // Rear cabin taper
    { z: -0.130, baseY: 0.121, topY: 0.167, baseW: 0.108, topW: 0.084 }, // C-pillar quarter glass
    { z: -0.185, baseY: 0.119, topY: 0.145, baseW: 0.106, topW: 0.084 }, // Fastback glass
    { z: -0.236, baseY: 0.114, topY: 0.123, baseW: 0.101, topW: 0.080 }, // Rear deck merge
  ]

  const slices = allSlices.map(s => ({
    z: s.z,
    baseY: s.baseY + yOffset,
    topY: Math.max(s.baseY + yOffset + 0.004, s.topY + yOffset),
    baseW: Math.max(0.02, s.baseW - inset),
    topW: Math.max(0.015, s.topW - inset),
  }))

  const ringPoints = (s: CabinSlice): [number, number][] => {
    const midY = s.baseY + (s.topY - s.baseY) * 0.56
    const midW = s.baseW + (s.topW - s.baseW) * 0.52
    const roofCrown = s.topY + (glassOnly ? 0 : 0.003)
    return [
      [0, s.baseY],
      [s.baseW, s.baseY],
      [midW, midY],
      [s.topW, s.topY],
      [s.topW * 0.52, roofCrown],
      [0, roofCrown + 0.0015],
      [-s.topW * 0.52, roofCrown],
      [-s.topW, s.topY],
      [-midW, midY],
      [-s.baseW, s.baseY],
    ]
  }

  const rings = slices.map(ringPoints)
  const ringLen = rings[0].length
  const positions: number[] = []
  const indices: number[] = []

  for (let si = 0; si < slices.length; si++) {
    const z = slices[si].z
    for (let pi = 0; pi < ringLen; pi++) {
      const [x, y] = rings[si][pi]
      positions.push(x, y, z)
    }
  }

  for (let si = 0; si < slices.length - 1; si++) {
    const r0 = si * ringLen
    const r1 = (si + 1) * ringLen
    for (let pi = 0; pi < ringLen; pi++) {
      const next = (pi + 1) % ringLen
      indices.push(r0 + pi, r1 + pi, r0 + next)
      indices.push(r0 + next, r1 + pi, r1 + next)
    }
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * Curved white painted roof panel covering the 911 canopy from windshield header (+0.032)
 * cleanly to rear glass upper frame (-0.104).
 */
function buildRoofSkin(): T.BufferGeometry {
  const stations = [
    { z: 0.034, y: 0.181, w: 0.082 },
    { z: 0.000, y: 0.191, w: 0.083 },
    { z: -0.038, y: 0.194, w: 0.083 },
    { z: -0.072, y: 0.190, w: 0.083 },
    { z: -0.104, y: 0.181, w: 0.082 },
  ]
  const positions: number[] = []
  const indices: number[] = []
  const cols = 7
  for (const s of stations) {
    for (let ci = 0; ci < cols; ci++) {
      const u = (ci / (cols - 1)) * 2 - 1 // -1..1 (left to right)
      const x = u * s.w
      const camber = (1 - u * u) * 0.0048
      positions.push(x, s.y + camber, s.z)
    }
  }
  for (let si = 0; si < stations.length - 1; si++) {
    for (let ci = 0; ci < cols - 1; ci++) {
      const a = si * cols + ci
      const b = a + 1
      const c = a + cols + 1
      const d = a + cols
      indices.push(a, b, c)
      indices.push(a, c, d)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

/**
 * Builds a flush painted pillar strip along exact cabin loft points so A- & C-pillars
 * sit seamlessly against the dark tinted glazing with zero floating seams.
 */
function buildFlushPillar(
  p0: [number, number, number],
  p1: [number, number, number],
  radiusX: number,
  radiusZ: number,
): T.BufferGeometry {
  const start = new T.Vector3(...p0)
  const end = new T.Vector3(...p1)
  const dir = end.clone().sub(start)
  const len = dir.length()
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize())
  const geo = new T.BoxGeometry(radiusX, len, radiusZ)
  geo.applyQuaternion(q)
  const mid = start.add(end).multiplyScalar(0.5)
  geo.translate(mid.x, mid.y, mid.z)
  geo.computeVertexNormals()
  return geo
}

/**
 * Curved GT3 RS swan-neck airfoil wing blade (cambered cross-section swept cleanly across X).
 */
function buildRearWingBlade(span: number, chord: number, thickness: number): T.BufferGeometry {
  const airfoil = new T.Shape()
  const halfC = chord * 0.5
  airfoil.moveTo(halfC, thickness * 0.15)
  // Upper suction surface (cambered slightly downward at trailing edge for downforce)
  airfoil.bezierCurveTo(halfC * 0.35, -thickness * 0.32, -halfC * 0.45, -thickness * 0.1, -halfC, thickness * 0.55)
  // Lower pressure side (higher curvature on motorsport wing)
  airfoil.bezierCurveTo(-halfC * 0.35, thickness * 0.32, halfC * 0.45, thickness * 0.72, halfC, thickness * 0.15)
  airfoil.closePath()

  const geo = new T.ExtrudeGeometry(airfoil, {
    depth: span,
    bevelEnabled: true,
    bevelThickness: 0.0018,
    bevelSize: 0.0018,
    bevelSegments: 1,
    curveSegments: 12,
  })
  geo.translate(0, 0, -span * 0.5)
  // Extrude along Z originally -> rotate so span runs along X and chord along Z
  geo.rotateY(Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

/**
 * True Porsche 911 GT3 RS swan-neck pylon holding the wing cleanly from above.
 */
function buildSwanNeckPylon(): T.BufferGeometry {
  const s = new T.Shape()
  // Base anchored on rear decklid (z = 0 in local space -> sweeps backward and UP above wing -> hooks down onto wing top)
  s.moveTo(0.042, 0.0)
  s.lineTo(0.064, 0.0)
  s.bezierCurveTo(0.068, 0.048, 0.036, 0.088, 0.014, 0.095)
  s.bezierCurveTo(-0.004, 0.100, -0.016, 0.092, -0.012, 0.077)
  s.lineTo(-0.002, 0.075)
  s.bezierCurveTo(-0.002, 0.083, 0.006, 0.086, 0.016, 0.082)
  s.bezierCurveTo(0.032, 0.075, 0.048, 0.042, 0.042, 0.0)
  s.closePath()

  const geo = new T.ExtrudeGeometry(s, {
    depth: 0.006,
    bevelEnabled: true,
    bevelThickness: 0.001,
    bevelSize: 0.001,
    bevelSegments: 1,
  })
  geo.translate(0, 0, -0.003)
  geo.rotateY(Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

/**
 * GT3 RS sculpted carbon-fiber wing endplate.
 */
function buildWingEndplate(): T.BufferGeometry {
  const s = new T.Shape()
  s.moveTo(0.046, -0.014)
  s.lineTo(0.036, 0.024)
  s.lineTo(-0.042, 0.032)
  s.lineTo(-0.048, -0.010)
  s.lineTo(-0.018, -0.022)
  s.lineTo(0.028, -0.022)
  s.closePath()

  const geo = new T.ExtrudeGeometry(s, {
    depth: 0.0045,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0008,
    bevelSegments: 1,
  })
  geo.translate(0, 0, -0.00225)
  geo.rotateY(Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

/**
 * Curved rubber tire profile using LatheGeometry with rounded shoulder sidewalls & subtle tread camber.
 */
function buildTireGeometry(radius: number, width: number): T.BufferGeometry {
  const hw = width * 0.5
  const rRim = radius * 0.68
  const rMid = radius * 0.94
  const pts = [
    new T.Vector2(rRim, -hw * 0.90),
    new T.Vector2(rMid, -hw),
    new T.Vector2(radius * 0.992, -hw * 0.80),
    new T.Vector2(radius, -hw * 0.42),
    new T.Vector2(radius, hw * 0.42),
    new T.Vector2(radius * 0.992, hw * 0.80),
    new T.Vector2(rMid, hw),
    new T.Vector2(rRim, hw * 0.90),
  ]
  const geo = new T.LatheGeometry(pts, 32)
  // Align lathe Y axis along X axle
  geo.rotateZ(Math.PI / 2)
  geo.computeVertexNormals()
  return geo
}

/**
 * Shared Porsche 911 GT3 RS (992) precision miniature scale model.
 * Built with sculpted curved lofted bodywork, authentic 911 headlight fender crowns,
 * swan-neck carbon rear wing, multi-spoke center-lock wheels, rotors, and red calipers.
 */
export function buildPorscheGT3RS(scale = 1): T.Group {
  const group = new T.Group()
  group.name = 'vehicle_911_gt3rs'

  const buckets = new Map<string, T.BufferGeometry[]>()

  // 1. Sculpted satin-white body hull + painted roof panel + sleek A/C pillars
  pushToBucket(buckets, 'body', buildSculptedBodyGeometry())
  pushToBucket(buckets, 'body', buildRoofSkin())

  for (const side of [-1, 1]) {
    // Flush A-pillar anchored seamlessly between cowl (+0.108) and roof header (+0.034)
    pushToBucket(
      buckets,
      'body',
      buildFlushPillar([side * 0.097, 0.118, 0.108], [side * 0.081, 0.180, 0.034], 0.007, 0.009),
    )
    // Flush C-pillar sweeping down the 911 fastback flyline cleanly onto the rear deck shoulder
    pushToBucket(
      buckets,
      'body',
      buildFlushPillar([side * 0.081, 0.181, -0.102], [side * 0.098, 0.122, -0.228], 0.012, 0.018),
    )
    // Subtle dark B-pillar divider separating front door glass and 911 rear quarter triangle
    pushToBucket(
      buckets,
      'matteBlack',
      buildFlushPillar([side * 0.099, 0.123, -0.048], [side * 0.084, 0.189, -0.048], 0.006, 0.010),
    )
  }

  for (const arch of ARCHES) {
    for (const side of [-1, 1]) {
      pushToBucket(buckets, 'body', buildWheelArchLip(arch, side))
      pushToBucket(buckets, 'matteBlack', buildWheelWell(arch, side))
    }
  }

  // 2. Dark tinted glasshouse cabin (recessed slightly inside body belt & framed by roof/pillars)
  pushToBucket(buckets, 'glass', buildCabinLoft(0.002, 0, true))

  // 3. Carbon / Black Aerodynamics: Splitter, Canards, Side Skirts, Vents, Diffuser, Ducktail Grille
  pushToBucket(buckets, 'carbon', buildSplitter())
  for (const side of [-1, 1]) {
    // Front corner dive-plane canard flicks
    pushToBucket(buckets, 'carbon', new T.BoxGeometry(0.018, 0.011, 0.036), [side * 0.128, 0.048, 0.300], [0.16, side * 0.24, side * -0.18])
    // Aerodynamic side skirt blade running cleanly between axles
    pushToBucket(buckets, 'carbon', new T.BoxGeometry(0.026, 0.016, 0.228), [side * 0.126, 0.03, 0.0095])
    pushToBucket(buckets, 'carbon', new T.BoxGeometry(0.012, 0.022, 0.038), [side * 0.139, 0.035, -0.094], [0, side * 0.08, 0])
    // Front fender top louver gills (GT3 RS signature) cleanly flush on fender crown
    for (let li = 0; li < 4; li++) {
      pushToBucket(buckets, 'matteBlack', buildVent(side * 0.104, 0.206 - li * 0.012, 0.022, 0.006))
    }
    // Side intake scoop behind door ahead of rear haunch
    pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.012, 0.040, 0.060), [side * 0.135, 0.086, -0.098], [0, side * -0.12, 0])
    // Front wheel wake extraction slit behind front wheel
    pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.010, 0.044, 0.010), [side * 0.133, 0.077, 0.109])
    // Twin-stalk side mirror arm & aero mirror cap
    pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.022, 0.007, 0.010), [side * 0.114, 0.125, 0.072], [0, 0, side * 0.28])
    pushToBucket(buckets, 'body', new T.SphereGeometry(0.013, 14, 10), [side * 0.126, 0.131, 0.070], [0, side * -0.22, 0], [1.1, 0.62, 1.25])
    pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.016, 0.010, 0.003), [side * 0.127, 0.131, 0.056], [0, side * -0.22, 0])
    // Door shutline & handle trim
    pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.003, 0.056, 0.003), [side * 0.131, 0.088, -0.064], [0.06, 0, 0])
    pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.004, 0.005, 0.018), [side * 0.133, 0.104, -0.036])
  }

  // Front radiator mouth & outer bumper cooling intakes
  pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.118, 0.026, 0.016), [0, 0.044, 0.320], [0.08, 0, 0])
  pushToBucket(buckets, 'carbon', new T.BoxGeometry(0.116, 0.004, 0.018), [0, 0.044, 0.323])
  for (const side of [-1, 1]) {
    pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.052, 0.024, 0.016), [side * 0.086, 0.044, 0.312], [0.08, side * 0.28, 0])
    // Dual NACA hood nostrils / GT3 RS front bonnet radiator vents
    pushToBucket(buckets, 'matteBlack', buildVent(side * 0.036, 0.2, 0.04, 0.05, 0.6))
  }

  // Rear decklid slatted engine intake & black ducktail accent
  pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.148, 0.006, 0.042), [0, 0.115, -0.252], [0.16, 0, 0])
  for (let gi = -2; gi <= 2; gi++) {
    pushToBucket(buckets, 'carbon', new T.BoxGeometry(0.004, 0.008, 0.040), [gi * 0.028, 0.116, -0.252], [0.16, 0, 0])
  }

  // Rear deep carbon diffuser + 6 vertical strakes + recessed center exhaust box
  pushToBucket(buckets, 'carbon', new T.BoxGeometry(0.224, 0.028, 0.036), [0, 0.040, -0.304], [-0.14, 0, 0])
  for (const sx of [-0.095, -0.062, -0.032, 0.032, 0.062, 0.095]) {
    pushToBucket(buckets, 'carbon', new T.BoxGeometry(0.005, 0.026, 0.038), [sx, 0.038, -0.306], [-0.16, 0, 0])
  }
  pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.066, 0.024, 0.024), [0, 0.043, -0.310])
  // Dual center brushed exhaust tips
  for (const sx of [-0.016, 0.016]) {
    pushToBucket(buckets, 'chrome', new T.CylinderGeometry(0.010, 0.010, 0.022, 20), [sx, 0.043, -0.316], [Math.PI / 2, 0, 0])
    pushToBucket(buckets, 'matteBlack', new T.CylinderGeometry(0.0075, 0.0075, 0.006, 16), [sx, 0.043, -0.325], [Math.PI / 2, 0, 0])
  }

  // 4. Signature 992 Rounded Matrix Headlights + Full-Width Continuous Rear LED Strip
  for (const side of [-1, 1]) {
    pushToBucket(buckets, 'matteBlack', buildHeadlight(side, 1.14, () => 0.0009))
    pushToBucket(buckets, 'headlight', buildHeadlight(side, 1, v => 0.0012 + 0.0042 * Math.sqrt(1 - v * v)))
  }
  // Recessed dark rear light bar housing + continuous thin crimson LED strip
  pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.214, 0.013, 0.014), [0, 0.098, -0.310])
  pushToBucket(buckets, 'taillight', new T.BoxGeometry(0.204, 0.006, 0.012), [0, 0.098, -0.314])
  // Lower rear bumper reflector strips
  for (const side of [-1, 1]) {
    pushToBucket(buckets, 'taillight', new T.BoxGeometry(0.028, 0.004, 0.008), [side * 0.088, 0.056, -0.312], [0, side * -0.18, 0])
  }

  // 5. Signature GT3 RS Swan-Neck Carbon Rear Wing
  // Twin swan-neck uprights mounted on rear decklid curving ABOVE and holding the main wing from the top
  for (const sx of [-0.068, 0.068]) {
    pushToBucket(buckets, 'carbon', buildSwanNeckPylon(), [sx, 0.106, -0.224])
  }
  // Main cambered carbon-fiber wing blade suspended cleanly under the swan-neck hooks
  const wingY = 0.186
  const wingZ = -0.288
  pushToBucket(buckets, 'carbonWing', buildRearWingBlade(0.292, 0.062, 0.010), [0, wingY, wingZ], [0.11, 0, 0])
  // Upper secondary DRS slot element (2-tier 992 GT3 RS wing)
  pushToBucket(buckets, 'carbonWing', buildRearWingBlade(0.286, 0.026, 0.006), [0, wingY + 0.014, wingZ - 0.017], [0.18, 0, 0])
  // Sculpted side wing endplates
  for (const side of [-1, 1]) {
    pushToBucket(buckets, 'carbonWing', buildWingEndplate(), [side * 0.146, wingY + 0.004, wingZ - 0.004])
  }

  // 6. Precision Multi-Spoke Wheels, Staggered Tires, Slotted Rotors & Red Brake Calipers
  const wheels: readonly { x: number; y: number; z: number; r: number; w: number; caliperSide: number }[] = [
    { x: -0.128, y: ARCHES[0].y, z: ARCHES[0].z, r: WHEEL_RADIUS.front, w: 0.036, caliperSide: -1 },
    { x: 0.128, y: ARCHES[0].y, z: ARCHES[0].z, r: WHEEL_RADIUS.front, w: 0.036, caliperSide: -1 },
    { x: -0.131, y: ARCHES[1].y, z: ARCHES[1].z, r: WHEEL_RADIUS.rear, w: 0.044, caliperSide: 1 },
    { x: 0.131, y: ARCHES[1].y, z: ARCHES[1].z, r: WHEEL_RADIUS.rear, w: 0.044, caliperSide: 1 },
  ]

  for (const wh of wheels) {
    const side = Math.sign(wh.x)
    const rimR = wh.r * 0.685
    const outerFaceX = wh.x + side * (wh.w * 0.44)

    // Profiled dark rubber tire resting squarely at y = 0
    pushToBucket(buckets, 'rubber', buildTireGeometry(wh.r, wh.w), [wh.x, wh.y, wh.z])

    // Recessed inner barrel rim + metallic stepped outer lip
    pushToBucket(buckets, 'rim', new T.CylinderGeometry(rimR, rimR, wh.w * 0.72, 28, 1, true), [wh.x, wh.y, wh.z], [0, 0, Math.PI / 2])
    pushToBucket(buckets, 'rim', new T.TorusGeometry(rimR * 0.96, 0.0032, 8, 28), [outerFaceX, wh.y, wh.z], [0, Math.PI / 2, 0])
    pushToBucket(buckets, 'rim', insideOut(new T.CylinderGeometry(rimR, rimR, wh.w * 0.8, 28, 1, true)), [wh.x, wh.y, wh.z], [0, 0, Math.PI / 2])
    // Dark inner wheel shadow backing plate
    pushToBucket(buckets, 'matteBlack', new T.CylinderGeometry(rimR * 0.92, rimR * 0.92, 0.006, 24), [wh.x - side * 0.006, wh.y, wh.z], [0, 0, Math.PI / 2])

    // 5-Y Dual Split Spokes (10 crisp sculpted sports spokes radiating from center-lock hub)
    for (let yPair = 0; yPair < 5; yPair++) {
      const baseAng = (yPair * Math.PI * 2) / 5
      for (const splay of [-0.21, 0.21]) {
        const ang = baseAng + splay
        const spokeMidR = rimR * 0.56
        const sy = wh.y + Math.sin(ang) * spokeMidR
        const sz = wh.z + Math.cos(ang) * spokeMidR
        pushToBucket(
          buckets,
          'rim',
          new T.BoxGeometry(0.0045, 0.0038, rimR * 0.80),
          [outerFaceX - side * 0.003, sy, sz],
          [-ang, 0, 0],
        )
      }
    }

    // Center-lock wheel hub + anodized red/dark nut
    pushToBucket(buckets, 'matteBlack', new T.CylinderGeometry(rimR * 0.24, rimR * 0.28, 0.009, 12), [outerFaceX - side * 0.001, wh.y, wh.z], [0, 0, Math.PI / 2])
    pushToBucket(buckets, 'redCaliper', new T.CylinderGeometry(rimR * 0.13, rimR * 0.13, 0.012, 6), [outerFaceX + side * 0.002, wh.y, wh.z], [0, 0, Math.PI / 2])

    // Metallic brake rotor disc + Guards Red 6-piston brake caliper
    const rotorR = rimR * 0.78
    const rotorX = wh.x + side * 0.002
    pushToBucket(buckets, 'chrome', new T.CylinderGeometry(rotorR, rotorR, 0.005, 24), [rotorX, wh.y, wh.z], [0, 0, Math.PI / 2])
    pushToBucket(
      buckets,
      'redCaliper',
      new T.BoxGeometry(0.011, rotorR * 0.72, rotorR * 0.42),
      [rotorX + side * 0.002, wh.y + rotorR * 0.25, wh.z + wh.caliperSide * rotorR * 0.52],
      [wh.caliperSide * 0.38, 0, 0],
    )
  }

  // Materials calibrated for warm studio architecture (no toy plastic sheen)
  const materials: Record<string, T.Material> = {
    body: new T.MeshStandardMaterial({ color: '#F0EDE5', roughness: 0.26, metalness: 0.08 }),
    carbon: new T.MeshStandardMaterial({ color: '#1F1D1B', roughness: 0.54, metalness: 0.14 }),
    carbonWing: new T.MeshStandardMaterial({ map: createCarbonTexture(), color: '#FFFFFF', roughness: 0.44, metalness: 0.18 }),
    matteBlack: new T.MeshStandardMaterial({ color: '#171513', roughness: 0.78, metalness: 0.06 }),
    glass: new T.MeshStandardMaterial({ color: '#181615', roughness: 0.10, metalness: 0.28 }),
    rubber: new T.MeshStandardMaterial({ color: '#1B1917', roughness: 0.88, metalness: 0.02 }),
    rim: new T.MeshStandardMaterial({ color: '#9C968E', roughness: 0.34, metalness: 0.68 }),
    chrome: new T.MeshStandardMaterial({ color: '#B7B3AC', roughness: 0.30, metalness: 0.76 }),
    redCaliper: new T.MeshStandardMaterial({ color: '#B42E25', roughness: 0.36, metalness: 0.14 }),
    headlight: new T.MeshStandardMaterial({ color: '#F5F0E3', emissive: '#FFF5DD', emissiveIntensity: 0.42, roughness: 0.12, metalness: 0.15 }),
    taillight: new T.MeshBasicMaterial({ color: '#C6352E', toneMapped: false }),
  }

  for (const [key, parts] of buckets) {
    if (parts.length === 0) continue
    const merged = mergeGeometries(parts, false)
    parts.forEach(p => p.dispose())
    if (!merged) continue
    const mat = materials[key]
    const mesh = new T.Mesh(merged, mat)
    // What it is made of, for taking the car apart (explode.ts).
    mesh.name = key
    const emissiveBucket = key === 'headlight' || key === 'taillight'
    mesh.castShadow = !emissiveBucket
    mesh.receiveShadow = !emissiveBucket
    group.add(mesh)
  }

  group.scale.setScalar(scale)
  return group
}
