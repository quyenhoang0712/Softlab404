import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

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
  tuck?: number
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
function buildSculptedBodyGeometry(): T.BufferGeometry {
  // Parametric stations from +Z nose (+0.328) to -Z tail (-0.318).
  // Smooth continuous widebody shoulders/fenders; only the lower arch skirt lifts cleanly around wheels!
  const frontZ = 0.184
  const rearZ = -0.170
  const rArchF = 0.056
  const rArchR = 0.058

  const wheelArchLift = (z: number, wz: number, rArch: number): number => {
    const dz = Math.abs(z - wz)
    if (dz >= rArch) return 0
    return Math.sqrt(rArch * rArch - dz * dz) * 0.92
  }

  const rawStations: StationProfile[] = [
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

  // Carve smooth circular wheel-well recesses at the outer edges while preserving the widebody crown above
  const sampleRing = (s: StationProfile): [number, number][] => {
    const liftF = wheelArchLift(s.z, frontZ, rArchF)
    const liftR = wheelArchLift(s.z, rearZ, rArchR)
    const lift = Math.max(liftF, liftR)
    const inFront = liftF > 0.001
    const inRear = liftR > 0.001
    // Keep inner chassis spine at halfW * 0.72 continuous, lift outer sill/edge cleanly over wheel
    const outerSillY = lift > 0 ? Math.min(s.beltY - 0.006, 0.049 + lift) : s.sillY
    const edgeHalfW = (inFront || inRear) && lift > 0.01 ? Math.min(s.halfW, 0.103 + (1 - lift / rArchR) * 0.036) : s.halfW
    const lowOuterY = lift > 0 ? Math.min(outerSillY - 0.004, s.bottomY + lift * 0.45) : s.bottomY + (s.sillY - s.bottomY) * 0.35

    return [
      [0, s.bottomY],
      [Math.min(edgeHalfW * 0.85, s.halfW * 0.68), s.bottomY],
      [edgeHalfW * 0.96, lowOuterY],
      [edgeHalfW, outerSillY],
      [s.beltHalfW, (outerSillY + s.beltY) * 0.56],
      [s.beltHalfW, s.beltY],
      [s.deckHalfW + (s.beltHalfW - s.deckHalfW) * 0.44, s.crestY],
      [s.crestX, s.crestY + 0.002],
      [s.crestX * 0.48, s.centerDeckY + (s.crestY - s.centerDeckY) * 0.25],
      [0, s.centerDeckY],
      [-s.crestX * 0.48, s.centerDeckY + (s.crestY - s.centerDeckY) * 0.25],
      [-s.crestX, s.crestY + 0.002],
      [-(s.deckHalfW + (s.beltHalfW - s.deckHalfW) * 0.44), s.crestY],
      [-s.beltHalfW, s.beltY],
      [-s.beltHalfW, (outerSillY + s.beltY) * 0.56],
      [-edgeHalfW, outerSillY],
      [-edgeHalfW * 0.96, lowOuterY],
      [-Math.min(edgeHalfW * 0.85, s.halfW * 0.68), s.bottomY],
    ]
  }

  const stations = rawStations
  const rings = stations.map(sampleRing)
  const ringLen = rings[0].length
  const positions: number[] = []
  const indices: number[] = []

  for (let si = 0; si < stations.length; si++) {
    const z = stations[si].z
    for (let pi = 0; pi < ringLen; pi++) {
      const [x, y] = rings[si][pi]
      positions.push(x, y, z)
    }
  }

  for (let si = 0; si < stations.length - 1; si++) {
    const r0 = si * ringLen
    const r1 = (si + 1) * ringLen
    for (let pi = 0; pi < ringLen; pi++) {
      const next = (pi + 1) % ringLen
      const a = r0 + pi
      const b = r0 + next
      const c = r1 + next
      const d = r1 + pi
      // Outward winding (+Z front -> -Z rear)
      indices.push(a, d, b)
      indices.push(b, d, c)
    }
  }

  // Cap front and rear ends cleanly
  const frontCenterIdx = positions.length / 3
  const fs = stations[0]
  positions.push(0, (fs.bottomY + fs.centerDeckY) * 0.5, fs.z + 0.004)
  for (let pi = 0; pi < ringLen; pi++) {
    const next = (pi + 1) % ringLen
    indices.push(frontCenterIdx, pi, next)
  }

  const rearCenterIdx = positions.length / 3
  const rs = stations[stations.length - 1]
  const rearRingStart = (stations.length - 1) * ringLen
  positions.push(0, (rs.bottomY + rs.centerDeckY) * 0.5, rs.z - 0.004)
  for (let pi = 0; pi < ringLen; pi++) {
    const next = (pi + 1) % ringLen
    indices.push(rearCenterIdx, rearRingStart + next, rearRingStart + pi)
  }

  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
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
 * Flared GT3 RS semicircular wheel-arch lip curving cleanly over each wheel opening.
 */
function buildWheelArchFlare(radius: number, thickness: number, flareWidth: number): T.BufferGeometry {
  const segs = 20
  const shape = new T.Shape()
  const rIn = radius
  const rOut = radius + thickness
  // Arch spans from -20deg back to +200deg front
  const startAng = -0.18
  const endAng = Math.PI + 0.18
  for (let i = 0; i <= segs; i++) {
    const a = T.MathUtils.lerp(startAng, endAng, i / segs)
    const x = Math.cos(a) * rOut
    const y = Math.sin(a) * rOut
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  for (let i = segs; i >= 0; i--) {
    const a = T.MathUtils.lerp(startAng, endAng, i / segs)
    shape.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn)
  }
  shape.closePath()

  const geo = new T.ExtrudeGeometry(shape, {
    depth: flareWidth,
    bevelEnabled: true,
    bevelThickness: 0.0035,
    bevelSize: 0.0035,
    bevelSegments: 2,
    curveSegments: 16,
  })
  // Rotate so arch lies in Y-Z plane extruded along X
  geo.translate(0, 0, -flareWidth * 0.5)
  geo.rotateY(Math.PI / 2)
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

  // Front & rear wheel-arch trim + recessed dark wheel-well liners
  const frontZ = 0.184
  const rearZ = -0.170
  const rFront = 0.0495
  const rRear = 0.0515

  for (const side of [-1, 1]) {
    // Crisp slim wheel-arch flare bevel wrapping tight along the sculpted fender opening
    pushToBucket(buckets, 'body', buildWheelArchFlare(rFront + 0.006, 0.007, 0.014), [side * 0.141, rFront, frontZ])
    pushToBucket(buckets, 'body', buildWheelArchFlare(rRear + 0.006, 0.008, 0.016), [side * 0.145, rRear, rearZ])

    // Recessed dark inner wheel-well tubs behind wheels
    pushToBucket(buckets, 'matteBlack', new T.CylinderGeometry(rFront + 0.006, rFront + 0.006, 0.048, 24, 1, false, 0, Math.PI), [side * 0.114, rFront, frontZ], [0, 0, Math.PI / 2])
    pushToBucket(buckets, 'matteBlack', new T.CylinderGeometry(rRear + 0.006, rRear + 0.006, 0.052, 24, 1, false, 0, Math.PI), [side * 0.118, rRear, rearZ], [0, 0, Math.PI / 2])
  }

  // 2. Dark tinted glasshouse cabin (recessed slightly inside body belt & framed by roof/pillars)
  pushToBucket(buckets, 'glass', buildCabinLoft(0.002, 0, true))

  // 3. Carbon / Black Aerodynamics: Splitter, Canards, Side Skirts, Vents, Diffuser, Ducktail Grille
  // Wide sculpted front splitter lip with raised outer canard flicks
  pushToBucket(buckets, 'carbon', new T.BoxGeometry(0.256, 0.007, 0.052), [0, 0.023, 0.314], [0.02, 0, 0])
  pushToBucket(buckets, 'carbon', new T.CylinderGeometry(0.114, 0.126, 0.007, 20, 1, false, -Math.PI * 0.48, Math.PI * 0.96), [0, 0.024, 0.296], [0, 0, 0], [1.05, 1, 0.44])
  for (const side of [-1, 1]) {
    // Front corner dive-plane canard flicks
    pushToBucket(buckets, 'carbon', new T.BoxGeometry(0.018, 0.011, 0.036), [side * 0.128, 0.048, 0.300], [0.16, side * 0.24, side * -0.18])
    // Aerodynamic side skirt blade running cleanly between axles
    pushToBucket(buckets, 'carbon', new T.BoxGeometry(0.026, 0.008, 0.228), [side * 0.128, 0.024, 0.006])
    pushToBucket(buckets, 'carbon', new T.BoxGeometry(0.012, 0.022, 0.038), [side * 0.139, 0.035, -0.094], [0, side * 0.08, 0])
    // Front fender top louver gills (GT3 RS signature) cleanly flush on fender crown
    for (let li = 0; li < 4; li++) {
      pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.022, 0.003, 0.006), [side * 0.104, 0.1215, 0.206 - li * 0.012], [-0.08, 0, 0])
    }
    // Side intake scoop behind door ahead of rear haunch
    pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.012, 0.040, 0.060), [side * 0.135, 0.086, -0.098], [0, side * -0.12, 0])
    // Front wheel wake extraction slit behind front wheel
    pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.010, 0.052, 0.022), [side * 0.131, 0.068, 0.112], [-0.16, 0, 0])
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
    pushToBucket(buckets, 'matteBlack', new T.BoxGeometry(0.036, 0.006, 0.054), [side * 0.034, 0.106, 0.200], [0.22, 0, 0])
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
    // Slim dark outer rim flush on upper front fender slope
    pushToBucket(buckets, 'matteBlack', new T.SphereGeometry(0.021, 18, 14), [side * 0.094, 0.0955, 0.281], [-0.46, side * 0.18, 0], [0.84, 0.36, 1.30])
    // Frosted glass oval LED headlight lens seated neatly inside housing rim
    pushToBucket(buckets, 'headlight', new T.SphereGeometry(0.0195, 18, 14), [side * 0.094, 0.0975, 0.284], [-0.46, side * 0.18, 0], [0.76, 0.34, 1.22])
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
    { x: -0.128, y: rFront, z: frontZ, r: rFront, w: 0.036, caliperSide: -1 },
    { x: 0.128, y: rFront, z: frontZ, r: rFront, w: 0.036, caliperSide: -1 },
    { x: -0.131, y: rRear, z: rearZ, r: rRear, w: 0.044, caliperSide: 1 },
    { x: 0.131, y: rRear, z: rearZ, r: rRear, w: 0.044, caliperSide: 1 },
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
