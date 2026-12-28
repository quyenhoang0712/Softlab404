import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { InteractiveId } from '../rooms/node_01/vision/interactions'
import { shown } from './hitbox'
import { connectedParts } from './loadGlbProp'
import type { V3 } from './geometry'

// Taking a held object apart. In the room the car is a few merged meshes, one per material; only when it is taken
// apart are they cut up, by the connected piece and where it sits. The cut pieces share the merged vertices and
// have only an index of their own.

export interface PartName { en: string; vi: string }
interface PartSpec { name: PartName; away: V3 }

export interface Exploded {
  /** How many times farther the pieces reach, apart, than the object whole. */
  reach: number
  parts: readonly { name: PartName; group: T.Group }[]
  /** 0 whole … 1 apart. */
  set: (at: number) => void
  /** The piece on the ray, or null. */
  pick: (ray: T.Raycaster) => PartName | null
  /** Lights a piece up, one at a time. */
  highlight: (name: PartName | null) => void
  /** Puts the object back as it was. */
  dispose: () => void
}

// ------------------------------------------------------------------ the car's pieces

// Offsets and places are in millimetres of the bought model, whose axles are 231 mm apart: x to the car's left,
// y up, z to the nose.
const AXLES = 231

const side = (en: string, vi: string, x: number, y: number, z: number) => ({
  left: { name: { en: `Left ${en}`, vi: `${vi} trái` }, away: [x, y, z] as V3 },
  right: { name: { en: `Right ${en}`, vi: `${vi} phải` }, away: [-x, y, z] as V3 },
})
const doors = side('door', 'Cửa', 125, 0, 0)
const sides = side('body side', 'Hông xe', 62, 0, 0)
const fenders = side('front fender', 'Chắn bùn trước', 85, 25, 45)
const lamps = side('headlight', 'Đèn pha', 25, 55, 105)
const seats = side('seat', 'Ghế', 0, 45, -10)

const wheelPart = (en: string, vi: string, x: number) => ({
  frontLeft: { name: { en: `${en}, front left`, vi: `${vi} trước trái` }, away: [x, -10, 25] as V3 },
  frontRight: { name: { en: `${en}, front right`, vi: `${vi} trước phải` }, away: [-x, -10, 25] as V3 },
  rearLeft: { name: { en: `${en}, rear left`, vi: `${vi} sau trái` }, away: [x, -10, -25] as V3 },
  rearRight: { name: { en: `${en}, rear right`, vi: `${vi} sau phải` }, away: [-x, -10, -25] as V3 },
})
const wheels = {
  tyre: wheelPart('Tyre', 'Lốp', 205),
  rim: wheelPart('Rim', 'Mâm', 160),
  disc: wheelPart('Brake disc', 'Đĩa phanh', 122),
  caliper: wheelPart('Brake caliper', 'Kẹp phanh', 98),
}
type Corner = keyof typeof wheels.tyre

const CAR = {
  roof: { name: { en: 'Roof', vi: 'Nóc xe' }, away: [0, 150, 0] },
  windshield: { name: { en: 'Windshield', vi: 'Kính lái' }, away: [0, 95, 45] },
  rearGlass: { name: { en: 'Rear window', vi: 'Kính sau' }, away: [0, 100, -45] },
  cabin: { name: { en: 'Cabin glass', vi: 'Khoang kính' }, away: [0, 95, 0] },
  hood: { name: { en: 'Front lid', vi: 'Nắp capo trước' }, away: [0, 85, 60] },
  engineLid: { name: { en: 'Engine lid', vi: 'Nắp khoang máy' }, away: [0, 75, -70] },
  frontBumper: { name: { en: 'Front bumper', vi: 'Cản trước' }, away: [0, -5, 110] },
  rearBumper: { name: { en: 'Rear bumper', vi: 'Cản sau' }, away: [0, -5, -120] },
  tailLamps: { name: { en: 'Tail lights', vi: 'Đèn hậu' }, away: [0, 25, -105] },
  wing: { name: { en: 'Rear wing', vi: 'Cánh gió' }, away: [0, 70, -95] },
  dash: { name: { en: 'Dashboard', vi: 'Táp lô' }, away: [0, 45, 35] },
  steering: { name: { en: 'Steering wheel', vi: 'Vô lăng' }, away: [0, 85, 12] },
  shell: { name: { en: 'Body shell', vi: 'Vỏ xe' }, away: [0, 45, 0] },
  floor: { name: { en: 'Floor and wheel arches', vi: 'Sàn và hốc bánh' }, away: [0, -40, 0] },
} satisfies Record<string, PartSpec>

const cornerOf = (at: T.Vector3) => `${at.z > 0 ? 'front' : 'rear'}${at.x > 0 ? 'Left' : 'Right'}` as Corner
const sideOf = (at: T.Vector3) => (at.x > 0 ? 'left' : 'right')

/** The bought car: which part a connected piece belongs to, by its material and its box. */
function boughtCarPart(material: string, box: T.Box3): PartSpec {
  const at = box.getCenter(new T.Vector3())
  const size = box.getSize(new T.Vector3())
  const out = Math.abs(at.x)
  const paint = /^Blue_Car_Paint$/.test(material)
  if (/^Blue_Car_Paint\.004/.test(material)) return doors[sideOf(at)]
  if (/^(Leather|Weave|Carbon_Fiber|Aluminium|Material\.0(08|12))/.test(material)) return at.z < 25 && size.x < 80 ? seats[sideOf(at)] : CAR.dash
  if (/^Velvet/.test(material)) {
    if (out > 60) return doors[sideOf(at)]
    return size.x > 100 ? CAR.floor : at.z > 20 ? CAR.steering : seats[sideOf(at)]
  }
  if (paint && size.z > 130 && at.z > 100 && out > 40) return fenders[sideOf(at)]
  if (paint && out > 40 && at.z < 60 && size.z > 45) return sides[sideOf(at)]
  if (at.z < -150) return at.y < 57 ? CAR.rearBumper : at.y > 74 ? CAR.engineLid : CAR.tailLamps
  if (paint && out < 10 && at.y > 100) return CAR.roof
  if (paint && out < 10 && at.z > 100 && at.y > 58) return CAR.hood
  if (at.z > 120 && at.y > 47) return out > 38 ? lamps[sideOf(at)] : CAR.hood
  if (at.z > 165) return CAR.frontBumper
  // The mirrors, the side windows and their sills go with the doors.
  if (out > 48 && at.y > 70 && at.z > -40 && at.z < 62 && size.z < 110) return doors[sideOf(at)]
  if (out > 48 && at.y > 55) return sides[sideOf(at)]
  if (at.y > 74) return at.z > 20 ? CAR.windshield : CAR.rearGlass
  return CAR.floor
}

const WHEEL_MATERIALS: readonly [RegExp, keyof typeof wheels][] = [
  [/^Tire/, 'tyre'], [/^Rim/, 'rim'], [/^(disc|metal_rough|chrome\.002|null)/, 'disc'], [/^(1_car_paint|Material\.001)/, 'caliper'],
]

/** The built-in car (phones): its meshes are named after what they are made of (porscheModel.ts). */
function builtInCarPart(kind: string, box: T.Box3): PartSpec {
  const at = box.getCenter(new T.Vector3())
  const size = box.getSize(new T.Vector3())
  const out = Math.abs(at.x)
  const atWheel = out > 66 && at.y < 62 && Math.abs(Math.abs(at.z) - AXLES / 2) < 36
  if (kind === 'rubber') return wheels.tyre[cornerOf(at)]
  if (atWheel && kind !== 'body' && kind !== 'carbon') {
    if (kind === 'chrome') return wheels.disc[cornerOf(at)]
    if (kind === 'redCaliper' && size.y > 12) return wheels.caliper[cornerOf(at)]
    if (size.z < 60) return wheels.rim[cornerOf(at)]
  }
  if (kind === 'glass') return CAR.cabin
  if (kind === 'headlight') return lamps[sideOf(at)]
  if (kind === 'taillight') return at.y > 50 ? CAR.tailLamps : CAR.rearBumper
  if (kind === 'carbonWing' || (kind === 'carbon' && at.z < -130 && at.y > 85)) return CAR.wing
  if (kind === 'body') return size.x > 60 && size.z < 160 && at.y > 105 ? CAR.roof : CAR.shell
  if (at.z > 175 && at.y < 50) return CAR.frontBumper
  if (at.z < -175 && at.y < 50) return CAR.rearBumper
  if (at.z < -190 && at.y < 72) return CAR.tailLamps
  if (kind === 'matteBlack' && at.y > 55 && at.z > 160) return lamps[sideOf(at)]
  return at.y < 35 ? CAR.floor : CAR.shell
}

// ------------------------------------------------------------------ cutting up

/** `source` is the room's mesh a piece follows, when that goes on moving (the arm's sway). */
interface Piece { mesh: T.Mesh; part: PartSpec; source?: T.Mesh }

const materialName = (mesh: T.Mesh) => (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).name

/** Cuts `mesh` into one mesh per part. `partOf` is asked once per connected piece, or per triangle with `loose`. */
function cut(mesh: T.Mesh, toCar: T.Matrix4, loose: boolean, partOf: (box: T.Box3) => PartSpec): Piece[] {
  const { geometry } = mesh
  const position = geometry.attributes.position
  const index = geometry.index
  const count = index ? index.count : position.count
  const vertex = (i: number) => (index ? index.getX(i) : i)
  const ids = loose ? null : connectedParts(geometry)
  const pieces = new Map<number, { corners: number[]; box: T.Box3 }>()
  const point = new T.Vector3()
  for (let t = 0; t + 2 < count; t += 3) {
    const key = ids ? ids[vertex(t)] : t
    let piece = pieces.get(key)
    if (!piece) pieces.set(key, piece = { corners: [], box: new T.Box3() })
    for (let k = 0; k < 3; k++) {
      const v = vertex(t + k)
      piece.corners.push(v)
      piece.box.expandByPoint(point.fromBufferAttribute(position, v).applyMatrix4(toCar))
    }
  }
  const byPart = new Map<PartSpec, number[]>()
  for (const { corners, box } of pieces.values()) {
    const part = partOf(box)
    const list = byPart.get(part)
    if (list) for (const v of corners) list.push(v)
    else byPart.set(part, corners)
  }
  return [...byPart].map(([part, corners]) => {
    const own = new T.BufferGeometry()
    for (const [name, attribute] of Object.entries(geometry.attributes)) own.setAttribute(name, attribute)
    own.setIndex(new T.BufferAttribute(position.count > 65535 ? new Uint32Array(corners) : new Uint16Array(corners), 1))
    // Round its own triangles, not every vertex of the mesh it is cut from.
    const box = own.boundingBox = new T.Box3()
    for (const v of corners) box.expandByPoint(point.fromBufferAttribute(position, v))
    own.boundingSphere = box.getBoundingSphere(new T.Sphere())
    return { mesh: new T.Mesh(own, mesh.material), part }
  })
}

function meshesIn(root: T.Object3D) {
  const meshes: T.Mesh[] = []
  root.traverse(o => {
    const mesh = o as T.Mesh
    if (mesh.isMesh && !mesh.userData.hitbox && !mesh.name.startsWith('car-lamp') && shown(mesh)) meshes.push(mesh)
  })
  return meshes
}

interface Taken { holder: T.Object3D; whole: T.Mesh[]; pieces: Piece[]; turn: T.Quaternion; unit: number; owned: (T.BufferGeometry | T.Material)[] }

function takeCar(roots: readonly T.Object3D[]): Taken | null {
  const all = roots.flatMap(meshesIn)
  const isTyre = (mesh: T.Mesh) => /^Tire/.test(materialName(mesh)) || mesh.name === 'rubber'
  const tyres = all.filter(isTyre)
  if (!tyres.length) return null
  const bought = tyres[0].name !== 'rubber'
  let holder: T.Object3D = tyres[0]
  while (holder.parent && !roots.includes(holder) && holder.name !== 'vehicle_911_gt3rs') holder = holder.parent
  holder.updateWorldMatrix(true, true)
  const inverse = holder.matrixWorld.clone().invert()
  const local = (mesh: T.Mesh) => new T.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld)

  // The car's own axes, from its axles: the bought one stands a little askew in its file.
  const front = new T.Box3(), rear = new T.Box3()
  const point = new T.Vector3()
  for (const tyre of tyres) {
    const matrix = local(tyre)
    const position = tyre.geometry.attributes.position
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix)
      ;(point.z > 0 ? front : rear).expandByPoint(point)
    }
  }
  const f = front.getCenter(new T.Vector3()), r = rear.getCenter(new T.Vector3())
  const yaw = Math.atan2(f.x - r.x, f.z - r.z)
  const unit = Math.hypot(f.x - r.x, f.z - r.z) / AXLES
  const floor = Math.min(front.min.y, rear.min.y)
  const toCar = new T.Matrix4().makeScale(1 / unit, 1 / unit, 1 / unit)
    .multiply(new T.Matrix4().makeRotationY(-yaw))
    .multiply(new T.Matrix4().makeTranslation(-(f.x + r.x) / 2, -floor, -(f.z + r.z) / 2))

  const pieces: Piece[] = []
  for (const mesh of all) {
    const matrix = local(mesh)
    const inCar = new T.Matrix4().multiplyMatrices(toCar, matrix)
    const material = materialName(mesh)
    const wheel = bought ? WHEEL_MATERIALS.find(([pattern]) => pattern.test(material))?.[1] : undefined
    const cutUp = cut(mesh, inCar, Boolean(wheel), box => {
      const at = box.getCenter(new T.Vector3())
      if (wheel) return wheels[wheel][cornerOf(at)]
      if (!bought) return builtInCarPart(mesh.name, box)
      // The badges on the hubs.
      if (material === 'Logo' && Math.abs(at.x) > 60 && at.y < 45) return wheels.rim[cornerOf(at)]
      return boughtCarPart(material, box)
    })
    for (const piece of cutUp) {
      piece.mesh.matrix.copy(matrix)
      piece.mesh.matrixAutoUpdate = false
      pieces.push(piece)
    }
  }
  return { holder, whole: all, pieces, unit, turn: new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw), owned: pieces.map(p => p.mesh.geometry) }
}

// ------------------------------------------------------------------ the robot arm's pieces

// In millimetres of the bought model, standing at rest: y up, its gripper toward -z. The pieces draw out along the arm.
const ARM = {
  foot: { name: { en: 'Base plate and feet', vi: 'Tấm đế và chân' }, away: [0, -150, 0] },
  controller: { name: { en: 'Controller box', vi: 'Hộp điều khiển' }, away: [0, -95, 0] },
  posts: { name: { en: 'Standoffs', vi: 'Trụ đỡ' }, away: [0, -75, 0] },
  lowerPlate: { name: { en: 'Lower deck', vi: 'Mặt bệ dưới' }, away: [0, -35, 0] },
  upperPlate: { name: { en: 'Upper deck', vi: 'Mặt bệ trên' }, away: [0, 0, 0] },
  turntable: { name: { en: 'Turntable', vi: 'Mâm xoay' }, away: [0, 35, 0] },
  screws: { name: { en: 'Screws', vi: 'Ốc vít' }, away: [0, 65, 0] },
  shoulder: { name: { en: 'Shoulder servo', vi: 'Servo vai' }, away: [0, 85, 0] },
  lowerLink: { name: { en: 'Upper arm, lower half', vi: 'Bắp tay, nửa dưới' }, away: [0, 120, 25] },
  linkCore: { name: { en: 'Upper arm coupling', vi: 'Ống nối bắp tay' }, away: [0, 145, 75] },
  upperLink: { name: { en: 'Upper arm, upper half', vi: 'Bắp tay, nửa trên' }, away: [0, 170, 125] },
  elbow: { name: { en: 'Elbow servo', vi: 'Servo khuỷu' }, away: [0, 225, 165] },
  elbowBracket: { name: { en: 'Elbow bracket', vi: 'Kẹp giữ khuỷu' }, away: [0, 260, 135] },
  forearm: { name: { en: 'Forearm', vi: 'Cẳng tay' }, away: [0, 295, 100] },
  wristBracket: { name: { en: 'Wrist bracket', vi: 'Kẹp giữ cổ tay' }, away: [0, 330, 65] },
  wrist: { name: { en: 'Wrist servo', vi: 'Servo cổ tay' }, away: [0, 355, 25] },
  fork: { name: { en: 'Wrist fork', vi: 'Càng cổ tay' }, away: [0, 430, -45] },
  gripperServo: { name: { en: 'Rotation servo', vi: 'Servo xoay kẹp' }, away: [0, 345, -110] },
  coupling: { name: { en: 'Rotation joint', vi: 'Khớp xoay kẹp' }, away: [0, 345, -165] },
  gripper: { name: { en: 'Gripper plate', vi: 'Mặt bích kẹp' }, away: [0, 345, -215] },
  upperKnuckle: { name: { en: 'Upper finger link', vi: 'Khớp ngón trên' }, away: [0, 375, -265] },
  lowerKnuckle: { name: { en: 'Lower finger link', vi: 'Khớp ngón dưới' }, away: [0, 315, -265] },
  upperFinger: { name: { en: 'Upper fingertip', vi: 'Đầu ngón trên' }, away: [0, 390, -320] },
  lowerFinger: { name: { en: 'Lower fingertip', vi: 'Đầu ngón dưới' }, away: [0, 300, -320] },
  // The built-in arm, when the model did not load, comes apart at its joints.
  base: { name: { en: 'Base', vi: 'Đế' }, away: [0, -60, 0] },
  turret: { name: { en: 'Turret', vi: 'Bệ xoay' }, away: [0, 0, 0] },
  boom: { name: { en: 'Arm and gripper', vi: 'Cánh tay và kẹp' }, away: [0, 110, 0] },
} satisfies Record<string, PartSpec>

function boughtArmPart(box: T.Box3): PartSpec {
  const { y, z } = box.getCenter(new T.Vector3())
  const size = box.getSize(new T.Vector3())
  if (y < 26) return ARM.foot
  if (y < 60) return size.x > 40 ? ARM.controller : ARM.posts
  if (y < 95) return size.x > 250 ? (y > 82 ? ARM.upperPlate : ARM.lowerPlate) : size.x > 100 ? ARM.turntable : ARM.screws
  if (y < 140) return ARM.shoulder
  if (y < 180) return ARM.lowerLink
  if (y < 230) return ARM.linkCore
  if (y < 270) return ARM.upperLink
  if (z > 200) return ARM.elbow
  if (z > 160) return ARM.elbowBracket
  if (z > 130) return ARM.forearm
  if (z > 85) return ARM.wristBracket
  if (z > 60) return ARM.wrist
  if (z > -20) return ARM.fork
  if (z > -60) return ARM.gripperServo
  if (z > -98) return ARM.coupling
  if (z > -150) return ARM.gripper
  if (z > -212) return y > 390 ? ARM.upperKnuckle : ARM.lowerKnuckle
  return y > 390 ? ARM.upperFinger : ARM.lowerFinger
}

function takeArm(roots: readonly T.Object3D[]): Taken | null {
  const holder = roots[0]
  const whole = meshesIn(holder)
  if (!whole.length) return null
  const bought = whole.some(mesh => /^Material/.test(materialName(mesh)))
  // It sways, and a click sets it nodding: the pieces are told apart as it stands at rest.
  const joints = ['robot-arm-turret', 'robot-arm-boom'].flatMap(name => holder.getObjectByName(name) ?? [])
  const poses = joints.map(joint => joint.quaternion.clone())
  joints.forEach(joint => joint.quaternion.identity())
  holder.updateWorldMatrix(true, true)
  const toModel = holder.matrixWorld.clone().invert().premultiply(new T.Matrix4().makeScale(1000, 1000, 1000))
  const under = (mesh: T.Object3D, name: string) => {
    for (let o: T.Object3D | null = mesh; o; o = o.parent) if (o.name === name) return true
    return false
  }
  const pieces = whole.flatMap(mesh => cut(mesh, new T.Matrix4().multiplyMatrices(toModel, mesh.matrixWorld), false, box =>
    bought ? boughtArmPart(box) : under(mesh, 'robot-arm-boom') ? ARM.boom : under(mesh, 'robot-arm-turret') ? ARM.turret : ARM.base,
  ).map(piece => ({ ...piece, source: mesh })))
  joints.forEach((joint, i) => joint.quaternion.copy(poses[i]))
  holder.updateWorldMatrix(true, true)
  for (const { mesh, source } of pieces) {
    mesh.matrixAutoUpdate = false
    follow(mesh, source, holder)
  }
  return { holder, whole, pieces, unit: 0.001, turn: new T.Quaternion(), owned: pieces.map(p => p.mesh.geometry) }
}

/** Puts a piece where the mesh it was cut from is now. */
const inverse = new T.Matrix4()
function follow(piece: T.Mesh, source: T.Mesh, holder: T.Object3D) {
  piece.matrix.multiplyMatrices(inverse.copy(holder.matrixWorld).invert(), source.matrixWorld)
  piece.matrixWorldNeedsUpdate = true
}

// ------------------------------------------------------------------ the clock's pieces

/**
 * The clock is a solid block with a face on it: apart, it is rebuilt from the same outside with a plausible inside.
 * Offsets in its own units, in the frame of its case, which leans back.
 */
function takeClock(roots: readonly T.Object3D[]): Taken | null {
  const holder = roots[0]
  const whole = meshesIn(holder)
  const face = whole.find(mesh => mesh.name === 'clock-face')
  if (!face) return null
  const owned: Taken['owned'] = []
  const pieces: Piece[] = []
  const paint = (color: string, roughness = 0.8, metalness = 0.02) => {
    const material = new T.MeshStandardMaterial({ color, roughness, metalness })
    owned.push(material)
    return material
  }
  const lean = new T.Matrix4().makeRotationX(-0.12).setPosition(0, 0.095, 0)
  const put = (part: PartSpec, geometry: T.BufferGeometry, material: T.Material, at: V3, turn: V3 = [0, 0, 0], leaning = true) => {
    owned.push(geometry)
    const mesh = new T.Mesh(geometry, material)
    mesh.matrix.compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...turn)), new T.Vector3(1, 1, 1))
    if (leaning) mesh.matrix.premultiply(lean)
    mesh.matrixAutoUpdate = false
    pieces.push({ mesh, part })
  }
  const box = (x: number, y: number, z: number, r = 0.002) => new RoundedBoxGeometry(x, y, z, 1, Math.min(r, Math.min(x, y, z) * 0.48))
  const quarter = Math.PI / 2

  const part = (en: string, vi: string, y: number, z: number, x = 0): PartSpec => ({ name: { en, vi }, away: [x, y, z] })
  const bezel = part('Front frame', 'Khung mặt trước', 0, 0.225)
  const display = part('Clock face', 'Mặt số', 0, 0.155)
  const board = part('Circuit board', 'Bo mạch', 0, 0.095)
  const speaker = part('Buzzer', 'Loa báo giờ', 0, 0.045, 0)
  const battery = part('Battery', 'Pin', 0, 0.045, 0)
  const shell = part('Case', 'Vỏ gỗ', 0, -0.06)
  const back = part('Back cover', 'Nắp lưng', 0, -0.12)
  const screws = part('Screws', 'Ốc vít', 0, -0.155)
  const base = part('Base', 'Chân đế', -0.075, 0)

  const wood = paint('#594438', 0.86), dark = paint('#221c18', 0.86), black = paint('#1d1c1b', 0.6), steel = paint('#c3c2bb', 0.35, 0.75)
  const gold = paint('#c9a24a', 0.4, 0.7)

  // The case, open front and back.
  const outline = <S extends T.Path>(into: S, w: number, h: number, r: number) => {
    into.moveTo(-w + r, -h).lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r).lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h)
      .lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r).lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h)
    return into
  }
  const ring = (w: number, h: number, r: number, holeW: number, holeH: number, depth: number, bevel: number) => {
    const shape = outline(new T.Shape(), w - bevel, h - bevel, r)
    shape.holes.push(outline(new T.Path(), holeW + bevel, holeH + bevel, 0.006))
    const geometry = new T.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 })
    return geometry.translate(0, 0, bevel - depth / 2)
  }
  put(shell, ring(0.155, 0.074, 0.018, 0.136, 0.055, 0.115, 0.006), wood, [0, 0, 0])
  put(bezel, ring(0.14, 0.059, 0.007, 0.126, 0.049, 0.014, 0.002), dark, [0, -0.0055, 0.0537])
  put(display, box(0.262, 0.107, 0.004), black, [0, -0.0046, 0.0605])
  pieces.push({ mesh: Object.assign(new T.Mesh(face.geometry, face.material), { matrixAutoUpdate: false }), part: display })
  face.updateMatrix()
  pieces.at(-1)!.mesh.matrix.copy(face.matrix)

  put(board, box(0.236, 0.088, 0.004, 0.001), paint('#2f6b4a', 0.55), [0, -0.003, 0.03])
  for (const [x, y, w, h, material] of [
    [-0.045, 0.004, 0.034, 0.034, black], [0.03, 0.02, 0.026, 0.014, black], [0.035, -0.02, 0.02, 0.012, black], [0.082, 0.012, 0.012, 0.024, steel],
    [-0.092, -0.024, 0.02, 0.01, steel], [0, -0.032, 0.05, 0.007, gold],
  ] as const) put(board, box(w, h, 0.007, 0.001), material, [x, y - 0.003, 0.0345])
  for (const x of [-0.098, -0.084, 0.064]) put(board, new T.CylinderGeometry(0.0055, 0.0055, 0.016, 16), steel, [x, 0.022, 0.04], [quarter, 0, 0])

  put(speaker, new T.CylinderGeometry(0.034, 0.034, 0.012, 32), black, [0.07, -0.003, -0.005], [quarter, 0, 0])
  put(speaker, new T.TorusGeometry(0.032, 0.0025, 8, 32), steel, [0.07, -0.003, 0.001])
  put(speaker, new T.SphereGeometry(0.014, 20, 10, 0, Math.PI * 2, 0, quarter), gold, [0.07, -0.003, 0.001], [quarter, 0, 0])
  put(battery, new T.CylinderGeometry(0.0165, 0.0165, 0.09, 24), paint('#b5533a', 0.5, 0.1), [-0.06, -0.003, -0.005], [0, 0, quarter])
  put(battery, new T.CylinderGeometry(0.0167, 0.0167, 0.02, 24), black, [-0.095, -0.003, -0.005], [0, 0, quarter])
  put(battery, new T.CylinderGeometry(0.006, 0.006, 0.005, 16), steel, [-0.0125, -0.003, -0.005], [0, 0, quarter])

  put(back, box(0.27, 0.108, 0.006), dark, [0, 0, -0.053])
  for (let i = -3; i <= 3; i++) put(back, box(0.005, 0.034, 0.002, 0.0005), black, [0.07 + i * 0.01, 0, -0.0565])
  for (const x of [-0.12, 0.12]) for (const y of [-0.04, 0.04]) {
    put(screws, new T.CylinderGeometry(0.0055, 0.0055, 0.003, 16), steel, [x, y, -0.0575], [quarter, 0, 0])
    put(screws, new T.CylinderGeometry(0.0022, 0.0022, 0.018, 10), steel, [x, y, -0.048], [quarter, 0, 0])
  }
  put(base, box(0.28, 0.022, 0.1, 0.006), paint('#3b3029', 0.86), [0, 0.011, 0], [0, 0, 0], false)
  return { holder, whole, pieces, unit: 1, turn: new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -0.12), owned }
}

// ------------------------------------------------------------------ apart

const smooth = (t: number) => t * t * (3 - 2 * t)

/** Takes the held object apart: its own meshes hide and the pieces stand in, drawn on `layer`. Null if it cannot be. */
export function explode(id: InteractiveId, roots: readonly T.Object3D[], layer: number): Exploded | null {
  const taken = id === 'porsche-911' ? takeCar(roots) : id === 'clock' ? takeClock(roots) : id === 'robot-arm' ? takeArm(roots) : null
  if (!taken) return null
  const { holder, whole, pieces, turn, unit, owned } = taken
  const bySpec = new Map<PartSpec, { name: PartName; group: T.Group; away: T.Vector3; box: T.Box3 }>()
  for (const { mesh, part } of pieces) {
    let entry = bySpec.get(part)
    if (!entry) {
      entry = { name: part.name, group: new T.Group(), away: new T.Vector3(...part.away).multiplyScalar(unit).applyQuaternion(turn), box: new T.Box3() }
      holder.add(entry.group)
      bySpec.set(part, entry)
    }
    mesh.layers.set(layer)
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    entry.box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrix))
    entry.group.add(mesh)
  }
  const parts = [...bySpec.values()]
  for (const mesh of whole) mesh.visible = false

  // As far from the middle as any corner gets, apart and whole.
  const all = parts.reduce((box, p) => box.union(p.box), new T.Box3())
  const middle = all.getCenter(new T.Vector3())
  const farthest = (at: number) => Math.max(...parts.map(({ box, away }) => {
    const c = box.getCenter(new T.Vector3()).addScaledVector(away, at).sub(middle)
    const h = box.getSize(new T.Vector3()).multiplyScalar(0.5)
    return Math.hypot(Math.abs(c.x) + h.x, Math.abs(c.y) + h.y, Math.abs(c.z) + h.z)
  }))
  const reach = Math.max(1, farthest(1) / farthest(0))

  // A lit piece wears copies of its materials.
  const lit = new Map<T.Material, T.Material>()
  let worn: { mesh: T.Mesh; material: T.Material | T.Material[] }[] = []
  let current: PartName | null = null
  const highlight = (name: PartName | null) => {
    if (name === current) return
    current = name
    for (const { mesh, material } of worn) mesh.material = material
    worn = []
    for (const mesh of (parts.find(p => p.name === name)?.group.children ?? []) as T.Mesh[]) {
      const material = mesh.material as T.MeshStandardMaterial
      if (!material.isMeshStandardMaterial) continue
      let copy = lit.get(material) as T.MeshStandardMaterial | undefined
      if (!copy) {
        copy = material.clone()
        copy.emissive.lerp(new T.Color('#e0a04a'), 0.6)
        copy.emissiveIntensity = Math.max(0.45, material.emissiveIntensity * 0.6)
        copy.emissiveMap = null
        lit.set(material, copy)
      }
      worn.push({ mesh, material })
      mesh.material = copy
    }
  }

  return {
    reach,
    parts,
    set: at => {
      for (const { group, away } of parts) group.position.copy(away).multiplyScalar(smooth(at))
      for (const { mesh, source } of pieces) if (source) follow(mesh, source, holder)
    },
    pick: ray => {
      const hit = ray.intersectObjects(parts.map(p => p.group), true)[0]
      return hit ? parts.find(p => p.group === hit.object.parent)?.name ?? null : null
    },
    highlight,
    dispose: () => {
      highlight(null)
      for (const { group } of parts) group.removeFromParent()
      for (const mesh of whole) mesh.visible = true
      owned.forEach(o => o.dispose())
      lit.forEach(material => material.dispose())
    },
  }
}
