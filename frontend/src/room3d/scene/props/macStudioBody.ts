import * as T from 'three'

// The Mac Studio's case as it is held out of the room, drawn here: the model on the desk has too few triangles for the
// holes at its back and round its foot, which come out torn. In the model's own units, front to +z, its foot at y FOOT.

/** Half the case's width and depth, the height of its foot, and where the case itself begins and ends. */
export const HALF = 1.285
export const FOOT = 0.036
const LOW = 0.144
const HIGH = 1.3
/** How round its corners are, seen from above, and its edges, top and bottom. */
const CORNER = 0.4
const EDGE = { top: 0.05, bottom: 0.03 }
/** The holes at the back, over the ports. */
const VENTS = { half: 0.86, low: 0.68, high: 1.2, pitch: 0.046, radius: 0.0135 }
/** The round foot under it, with a ring of holes the air goes in by. */
const BASE = { top: 1.13, bottom: 1.03, rows: 3, holes: 150, radius: 0.011 }
const LOGO = 0.62
/** The apple, in a box of 24 by 24. */
const APPLE = 'M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701'

export interface MacStudioBody {
  group: T.Group
  /** The light at the front. */
  led: T.MeshBasicMaterial
}

export function createMacStudioBody(): MacStudioBody {
  const group = new T.Group()
  const add = (geometry: T.BufferGeometry, material: T.Material, x = 0, y = 0, z = 0) => {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    group.add(mesh)
    return mesh
  }
  const metal = new T.MeshStandardMaterial({ color: '#b9b6b0', roughness: 0.42, metalness: 0.3 })
  const black = new T.MeshStandardMaterial({ color: '#17171a', roughness: 0.8 })
  const hole = new T.MeshBasicMaterial({ color: '#0d0d0f' })

  add(shell(), metal)
  const logo = appleMark()
  if (logo) add(new T.PlaneGeometry(LOGO, LOGO), logo, 0, HIGH + 0.001).rotation.x = -Math.PI / 2

  const { half, low, high, pitch, radius } = VENTS
  const vents: T.Matrix4[] = []
  const about = new T.Matrix4().makeRotationY(Math.PI)
  for (let row = 0, y = low; y <= high; row++, y += pitch * 0.866) {
    for (let x = -half + (row % 2 ? pitch / 2 : 0); x <= half; x += pitch) vents.push(about.clone().setPosition(x, y, -HALF - 0.001))
  }
  group.add(holes(new T.CircleGeometry(radius, 14), hole, vents))

  // The foot narrows as it goes down; its holes face out, and down as much as it does.
  const { top, bottom, rows, holes: around } = BASE
  const height = LOW - FOOT
  add(new T.CylinderGeometry(top, bottom, height, 128, 1, true), metal, 0, FOOT + height / 2)
  add(new T.CircleGeometry(bottom, 128), black, 0, FOOT).rotation.x = Math.PI / 2
  const lean = Math.atan2(top - bottom, height)
  const intake: T.Matrix4[] = []
  const turn = new T.Quaternion(), size = new T.Vector3(1, 1, 1)
  for (let row = 0; row < rows; row++) {
    const t = (row + 1) / (rows + 1)
    const r = bottom + (top - bottom) * t + 0.001
    for (let i = 0; i < around; i++) {
      const angle = ((i + (row % 2) / 2) / around) * 2 * Math.PI
      turn.setFromEuler(new T.Euler(lean, angle, 0, 'YXZ'))
      intake.push(new T.Matrix4().compose(new T.Vector3(Math.sin(angle) * r, FOOT + height * t - 0.001, Math.cos(angle) * r), turn, size))
    }
  }
  group.add(holes(new T.CircleGeometry(BASE.radius, 12), hole, intake))

  const led = new T.MeshBasicMaterial({ toneMapped: false })
  add(new T.CircleGeometry(0.015, 24), led, 0.87, 0.364, HALF + 0.001)
  return { group, led }
}

function holes(geometry: T.BufferGeometry, material: T.Material, at: readonly T.Matrix4[]): T.InstancedMesh {
  const mesh = new T.InstancedMesh(geometry, material, at.length)
  at.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
  return mesh
}

/** The case: a square with round corners, carried up its sides and over its edges, closed at the top and bottom. */
function shell(): T.BufferGeometry {
  // Once round, corner by corner: where the side is, and which way it faces.
  const outline: { x: number; z: number; nx: number; nz: number }[] = []
  const steps = 20
  for (let corner = 0; corner < 4; corner++) {
    for (let i = 0; i <= steps; i++) {
      const angle = (corner + i / steps) * (Math.PI / 2)
      const nx = Math.cos(angle), nz = Math.sin(angle)
      const middle = HALF - CORNER
      const sx = corner === 0 || corner === 3 ? 1 : -1, sz = corner < 2 ? 1 : -1
      outline.push({ x: sx * middle + nx * CORNER, z: sz * middle + nz * CORNER, nx, nz })
    }
  }
  // From the middle of the bottom to the middle of the top: how far in from the side, how high, and how much it faces up.
  const profile: { inset: number; y: number; up: number }[] = []
  const bend = 8
  for (let i = 0; i <= bend; i++) {
    const a = (i / bend - 1) * (Math.PI / 2)
    profile.push({ inset: EDGE.bottom * (1 - Math.cos(a)), y: LOW + EDGE.bottom * (1 + Math.sin(a)), up: Math.sin(a) })
  }
  for (let i = 0; i <= bend; i++) {
    const a = (i / bend) * (Math.PI / 2)
    profile.push({ inset: EDGE.top * (1 - Math.cos(a)), y: HIGH - EDGE.top * (1 - Math.sin(a)), up: Math.sin(a) })
  }
  const positions: number[] = [], normals: number[] = [], index: number[] = []
  const round = outline.length
  for (const { inset, y, up } of profile) {
    const out = Math.sqrt(Math.max(0, 1 - up * up))
    for (const { x, z, nx, nz } of outline) {
      positions.push(x - nx * inset, y, z - nz * inset)
      normals.push(nx * out, up, nz * out)
    }
  }
  for (let ring = 0; ring + 1 < profile.length; ring++) {
    for (let i = 0; i < round; i++) {
      const a = ring * round + i, b = ring * round + ((i + 1) % round)
      index.push(a, a + round, b, b, a + round, b + round)
    }
  }
  // Flat, and facing the way its edge does: a fan from the middle.
  for (const [ring, y, up] of [[0, LOW, -1], [profile.length - 1, HIGH, 1]]) {
    const middle = positions.length / 3
    positions.push(0, y, 0)
    normals.push(0, up, 0)
    for (let i = 0; i < round; i++) {
      const a = ring * round + i, b = ring * round + ((i + 1) % round)
      index.push(middle, ...(up > 0 ? [b, a] : [a, b]))
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geometry.setIndex(index)
  return geometry
}

/** The mark on the top. Null where there is no canvas (tests). */
function appleMark(): T.Material | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const pen = canvas.getContext('2d')
  if (!pen) return null
  pen.scale(1024 / 26, 1024 / 26)
  pen.translate(1, 1)
  pen.fillStyle = '#1a1a1c'
  pen.fill(new Path2D(APPLE))
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return new T.MeshStandardMaterial({ map, transparent: true, roughness: 0.25, metalness: 0.2, depthWrite: false })
}
