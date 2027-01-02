import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { PaintFinish } from '../../../shared/robot/robotData'
import { ROBOT_SLOTS, type RobotSlot } from '../../../shared/robot/robotParts'
import { robotInPieces } from '../props/robotModels'
import { texture } from './picture'
import { Sprayer, type Rgb } from './sprayer'

/*
 * The spray booth: three walls hung with paper, a fan behind a filter, a glass front, and the robot on a turntable in the
 * middle. The gun fires only behind closed glass, and always away from it, so what misses the robot is on the paper and
 * nowhere else. It is a scene of its own on a canvas of its own: nothing in it can reach the room.
 */

/** open: the glass is up. closing: it comes down. spray. drying: under the lamp. peel: the tape comes off. done. */
export type BoothPhase = 'open' | 'closing' | 'spray' | 'drying' | 'peel' | 'done'
export type BoothTool = 'spray' | 'sand'

export interface BoothState {
  phase: BoothPhase
  apart: boolean
  canUndo: boolean
  blank: boolean
  /** Pieces with paint on most of them, of how many. */
  painted: number
  pieces: number
  /** The piece under the gun, or the last one that was: how much of it is covered, 0 … 1. */
  piece: { slot: RobotSlot; id: string; share: number } | null
  /** Strips of tape still on it. */
  tapes: number
}

export interface Booth {
  /** Where on the canvas the gun points, in pixels; null when the pointer is gone. */
  aim(at: { x: number; y: number } | null): void
  /** By the keyboard: so many pixels further. */
  nudge(x: number, y: number): void
  trigger(on: boolean): void
  turn(radians: number): void
  zoom(factor: number): void
  set(change: Partial<{ colour: string; finish: PaintFinish; nozzle: number; tool: BoothTool; still: boolean }>): void
  closeGlass(): void
  takeApart(apart: boolean): void
  /** Covers the rest of the piece that was painted last. */
  fill(): void
  undo(): void
  dry(): void
  /** Pulls off the tape under the pointer, or all of it. */
  peel(all: boolean): void
  /** What is on the robot now: a picture for each part, null where it is bare, and the colour most of it has. */
  result(): Record<RobotSlot, { picture: Uint8Array; colour: string } | null>
  dispose(): void
}

const WIDE = 1.16, TALL = 0.86, BACK = -0.46, FRONT = 0.44
const DISC = 0.15
/** From the nozzle to what it is pointed at, and how far to the side the gun is held, so that it hides nothing. */
const REACH = 0.17
const ASIDE = new T.Vector3(0.045, -0.045, 0)
/** The paint itself comes from nearer to the eye: what one points at is what gets painted. */
const TRUE = 0.3
const CLOSE_S = 1.1, DRY_S = 3.2, PEEL_S = 0.75
const PAPER_PX = 720
/** How it stands at first: a little to one side. */
const FACING = -0.35
/** A piece counts as painted from here: some of it is hidden by its neighbours while it is on the robot. */
const ENOUGH = 0.35
const MIST = 220
const RED_HOT = new T.Color('#ff5a1f')

const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k) }
const rgb = (hex: string): Rgb => [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb
const hex = (colour: Rgb) => `#${colour.map(x => Math.round(x).toString(16).padStart(2, '0')).join('')}`

/** A sheet of brown paper with its folds. `w` and `h` in metres. */
function paper(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * PAPER_PX)
  canvas.height = Math.round(h * PAPER_PX)
  const c = canvas.getContext('2d')!
  c.fillStyle = '#c9b48f'
  c.fillRect(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < canvas.width * canvas.height / 260; i++) {
    c.fillStyle = Math.random() < 0.5 ? 'rgba(90,66,36,0.07)' : 'rgba(255,244,220,0.1)'
    c.fillRect(Math.random() * canvas.width, Math.random() * canvas.height, 1 + Math.random() * 7, 1)
  }
  for (let x = 1; x < w / 0.29; x++) {
    c.fillStyle = 'rgba(70,50,25,0.2)'
    c.fillRect(x * 0.29 * PAPER_PX, 0, 1.5, canvas.height)
    c.fillStyle = 'rgba(255,246,226,0.24)'
    c.fillRect(x * 0.29 * PAPER_PX + 1.5, 0, 2, canvas.height)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map, roughness: 0.95 }))
  mesh.receiveShadow = true
  return { mesh, map, c, w, h }
}
type Paper = ReturnType<typeof paper>

/** A soft round dot, for the mist. */
function dot() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!, fade = c.createRadialGradient(32, 32, 0, 32, 32, 32)
  fade.addColorStop(0, 'rgba(255,255,255,0.55)')
  fade.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = fade
  c.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(canvas)
}

/** The gun: its nozzle at the origin, firing along -z. */
function sprayGun() {
  const steel = new T.MeshStandardMaterial({ color: '#c4cad1', metalness: 0.85, roughness: 0.28 }), dark = new T.MeshStandardMaterial({ color: '#23272c', roughness: 0.6 })
  const paint = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35 }), gun = new T.Group()
  const add = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number, tilt = 0) => {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.rotation.x = tilt
    gun.add(mesh)
  }
  add(new T.CylinderGeometry(0.004, 0.009, 0.014, 20), steel, 0, 0, 0.007, -Math.PI / 2)
  add(new T.CylinderGeometry(0.011, 0.011, 0.012, 20), dark, 0, 0, 0.019, Math.PI / 2)
  add(new RoundedBoxGeometry(0.018, 0.022, 0.06, 2, 0.006), steel, 0, 0, 0.052)
  add(new RoundedBoxGeometry(0.016, 0.066, 0.021, 2, 0.007), dark, 0, -0.036, 0.074, -0.25)
  add(new RoundedBoxGeometry(0.006, 0.032, 0.006, 1, 0.002), steel, 0, -0.024, 0.052, 0.2)
  add(new T.CylinderGeometry(0.006, 0.006, 0.014, 14), steel, 0, 0.016, 0.046)
  add(new T.CylinderGeometry(0.021, 0.014, 0.034, 28), paint, 0, 0.038, 0.046)
  add(new T.CylinderGeometry(0.0225, 0.0225, 0.006, 28), steel, 0, 0.057, 0.046)
  const hose = new T.CatmullRomCurve3([new T.Vector3(0, -0.068, 0.083), new T.Vector3(0.01, -0.12, 0.11), new T.Vector3(0.05, -0.2, 0.2), new T.Vector3(0.12, -0.34, 0.3)])
  add(new T.TubeGeometry(hose, 24, 0.0042, 8), dark, 0, 0, 0)
  return { gun, paint }
}

/** What metal has to shine with: a white ceiling and two strips of light. */
function surroundings(gl: T.WebGLRenderer) {
  const room = new T.Scene(), pmrem = new T.PMREMGenerator(gl)
  const light = (colour: string, power: number, at: [number, number, number], size: [number, number]) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(...size), new T.MeshBasicMaterial({ color: new T.Color(colour).multiplyScalar(power), side: T.DoubleSide }))
    mesh.position.set(...at)
    mesh.lookAt(0, 0, 0)
    room.add(mesh)
  }
  room.background = new T.Color('#57503f')
  light('#fff3e0', 2.6, [0, 7, 1], [10, 7])
  light('#ffe7c8', 2.2, [-8, 2, 2], [3, 8])
  light('#e6eefc', 2, [8, 2, 2], [3, 8])
  light('#fff6ea', 0.9, [0, 2, 9], [9, 4])
  const { texture: map } = pmrem.fromScene(room)
  free(room)
  pmrem.dispose()
  return map
}

function free(object: T.Object3D) {
  object.traverse(o => {
    const { geometry, material } = o as T.Mesh
    geometry?.dispose()
    for (const each of [material ?? []].flat()) {
      (each as T.MeshStandardMaterial).map?.dispose()
      each.dispose()
    }
  })
}

/** Throws where there is no WebGL. `before` is the paint that is on the robot already. */
export function createBooth(canvas: HTMLCanvasElement, { ids, before, onChange }: {
  ids: Readonly<Record<RobotSlot, string>>
  before: Partial<Record<RobotSlot, Uint8Array>>
  onChange: (state: BoothState) => void
}): Booth {
  const gl = new T.WebGLRenderer({ canvas, antialias: true })
  gl.toneMapping = T.ACESFilmicToneMapping
  gl.toneMappingExposure = 1.02
  gl.shadowMap.enabled = true
  gl.shadowMap.type = T.PCFSoftShadowMap
  gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(28, 1, 0.05, 10)
  scene.background = new T.Color('#15130f')
  scene.environment = surroundings(gl)
  scene.environmentIntensity = 0.55

  // ------------------------------------------------ the booth itself

  const back = paper(WIDE, TALL), left = paper(FRONT - BACK, TALL), right = paper(FRONT - BACK, TALL), floor = paper(WIDE, FRONT - BACK)
  back.mesh.position.set(0, TALL / 2 - 0.012, BACK)
  left.mesh.position.set(-WIDE / 2, TALL / 2 - 0.012, (FRONT + BACK) / 2)
  left.mesh.rotation.y = Math.PI / 2
  right.mesh.position.set(WIDE / 2, TALL / 2 - 0.012, (FRONT + BACK) / 2)
  right.mesh.rotation.y = -Math.PI / 2
  floor.mesh.position.set(0, -0.012, (FRONT + BACK) / 2)
  floor.mesh.rotation.x = -Math.PI / 2
  const sheets = [back, left, right, floor], splashed = new Set<Paper>()
  const frame = new T.MeshStandardMaterial({ color: '#3a4148', metalness: 0.6, roughness: 0.45 })
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number, material: T.Material = frame) => {
    const mesh = new T.Mesh(new RoundedBoxGeometry(w, h, d, 1, 0.004), material)
    mesh.position.set(x, y, z)
    scene.add(mesh)
    return mesh
  }
  for (const side of [-1, 1]) {
    bar(0.03, TALL + 0.05, 0.03, side * (WIDE / 2 + 0.012), TALL / 2, FRONT + 0.01)
    bar(0.022, TALL, 0.022, side * (WIDE / 2 - 0.006), TALL / 2, BACK + 0.006)
  }
  bar(WIDE + 0.06, 0.035, 0.05, 0, -0.03, FRONT + 0.01)
  bar(WIDE + 0.06, 0.05, 0.06, 0, TALL + 0.02, FRONT + 0.01)
  // Over the paper at the back: the filter, and the fan behind it that draws the mist away.
  const filter = new T.MeshStandardMaterial({ color: '#d9d6cc', roughness: 1 })
  bar(0.5, 0.17, 0.02, 0, TALL - 0.1, BACK + 0.012)
  bar(0.47, 0.14, 0.012, 0, TALL - 0.1, BACK + 0.022, filter)
  const fans = [-0.115, 0.115].map(x => {
    const fan = new T.Group()
    for (let i = 0; i < 5; i++) {
      const blade = new T.Mesh(new T.BoxGeometry(0.018, 0.052, 0.002), frame)
      blade.position.y = 0.03
      blade.rotation.y = 0.5
      const arm = new T.Group()
      arm.rotation.z = i / 5 * Math.PI * 2
      arm.add(blade)
      fan.add(arm)
    }
    fan.position.set(x, TALL - 0.1, BACK + 0.034)
    const ring = new T.Mesh(new T.TorusGeometry(0.062, 0.003, 8, 40), frame)
    ring.position.copy(fan.position)
    scene.add(fan, ring)
    return fan
  })
  const glass = new T.Group()
  const pane = new T.Mesh(new T.PlaneGeometry(WIDE, TALL), new T.MeshStandardMaterial({ color: '#cfe6ea', transparent: true, opacity: 0.07, roughness: 0.05, metalness: 0.1, depthWrite: false }))
  const sill = new T.Mesh(new RoundedBoxGeometry(WIDE, 0.022, 0.016, 1, 0.004), frame)
  sill.position.y = -TALL / 2
  glass.add(pane, sill)
  glass.position.set(0, TALL * 1.5, FRONT)
  scene.add(glass)
  const lamp = new T.MeshStandardMaterial({ color: '#4a2a1c', roughness: 0.5, emissive: RED_HOT, emissiveIntensity: 0 })
  for (const side of [-1, 1]) bar(0.018, 0.42, 0.03, side * (WIDE / 2 - 0.02), 0.3, 0.12, lamp)
  const heat = new T.PointLight(RED_HOT, 0, 2.4, 1.6)
  heat.position.set(0, 0.34, 0.42)
  const sun = new T.DirectionalLight('#fff1dc', 2.1)
  sun.position.set(-0.35, 1.5, 0.95)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -0.6, right: 0.6, top: 0.7, bottom: -0.5, near: 0.1, far: 3 })
  sun.shadow.bias = -0.0003
  sun.shadow.normalBias = 0.0012
  scene.add(...sheets.map(({ mesh }) => mesh), sun, new T.HemisphereLight('#fff8ee', '#8a7558', 0.75), heat)

  const table = new T.Group()
  const disc = new T.Mesh(new T.CylinderGeometry(DISC, DISC + 0.004, 0.011, 72), new T.MeshStandardMaterial({ color: '#8d949b', metalness: 0.75, roughness: 0.4 }))
  disc.position.y = -0.0058
  disc.receiveShadow = true
  table.add(disc)
  scene.add(table)

  // ------------------------------------------------ the robot, its tape and its paint

  const { pieces, tapes, coats, tapeCoat } = robotInPieces(ids)
  const nameOf = ({ slot, id }: { slot: RobotSlot; id: string }) => `${slot}/${id}`
  const canvasOf = new Map(pieces.filter(({ painted }) => painted.length).map(piece => [nameOf(piece), piece]))
  const sprayer = new Sprayer([
    ...[...canvasOf].map(([id, piece]) => ({ id, layer: ROBOT_SLOTS.indexOf(piece.slot), shapes: piece.painted })),
    ...tapes.map(({ painted }, i) => ({ id: `tape/${i}`, layer: ROBOT_SLOTS.length, shapes: painted })),
  ], ROBOT_SLOTS.length + 1)
  ROBOT_SLOTS.forEach((slot, layer) => {
    const picture = before[slot]
    if (picture) sprayer.restore(layer, picture)
  })
  const maps = sprayer.layers.map(texture)
  let finish: PaintFinish = 'satin'
  const shine = () => {
    ROBOT_SLOTS.forEach((slot, layer) => coats[slot].paint(maps[layer], finish))
    tapeCoat.paint(maps[ROBOT_SLOTS.length], 'satin')
  }
  shine()
  /** A strip of tape goes where the piece goes that it sticks to. */
  const strips = tapes.map((tape, i) => ({ ...tape, name: `tape/${i}`, off: -1, home: new T.Vector3() }))
  const targets: T.Object3D[] = []
  for (const { object } of [...pieces, ...strips]) {
    object.traverse(o => { if ((o as T.InstancedMesh).isInstancedMesh) o.raycast = () => {} })
    table.add(object)
    targets.push(object)
  }

  // ------------------------------------------------ the gun and its mist

  const { gun, paint: cup } = sprayGun()
  gun.visible = false
  gun.scale.setScalar(0.72)
  gun.traverse(o => { o.castShadow = false })
  scene.add(gun)
  const mistAt = new Float32Array(MIST * 3).fill(-9), mistColour = new Float32Array(MIST * 3)
  const mist = Array.from({ length: MIST }, () => ({ speed: new T.Vector3(), life: 0 }))
  const cloud = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(mistAt, 3)).setAttribute('color', new T.BufferAttribute(mistColour, 3)),
    new T.PointsMaterial({ size: 0.02, map: dot(), vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false }),
  )
  cloud.frustumCulled = false
  scene.add(cloud)
  let nextMist = 0
  const sander = new T.Mesh(new T.RingGeometry(0.92, 1, 48), new T.MeshBasicMaterial({ color: '#fff3dc', transparent: true, opacity: 0.85, depthTest: false }))
  sander.visible = false
  scene.add(sander)

  // ------------------------------------------------ how things stand

  let phase: BoothPhase = 'open', since = 0, clock = 0
  let apart = false, spread = 0
  let colour: Rgb = [226, 84, 44], nozzle = 0.16, tool: BoothTool = 'spray', still = false
  let firing = false, pressed = false, filling: string | null = null
  let pointer: T.Vector2 | null = null
  let size = { w: 1, h: 1 }
  let angle = 0, angleTo = FACING, near = 1, nearTo = 1
  let touched: { slot: RobotSlot; id: string } | null = null
  let told = ''
  const ray = new T.Raycaster(), from = new T.Vector3(), aim = new T.Vector3(), muzzle = new T.Vector3(), target = new T.Vector3(), turnBack = new T.Quaternion()

  const go = (next: BoothPhase) => {
    phase = next
    since = clock
  }
  const tell = () => {
    const state: BoothState = {
      phase, apart, canUndo: sprayer.canUndo, blank: sprayer.blank,
      painted: [...canvasOf.keys()].filter(id => sprayer.share(id) >= ENOUGH).length, pieces: canvasOf.size,
      piece: touched && canvasOf.has(nameOf(touched)) ? { slot: touched.slot, id: touched.id, share: Math.round(sprayer.share(nameOf(touched)) * 100) / 100 } : null,
      tapes: strips.filter(({ off }) => off < 0).length,
    }
    const now = JSON.stringify(state)
    if (now === told) return
    told = now
    onChange(state)
  }

  const place = () => {
    const k = smooth(spread)
    for (const piece of pieces) {
      piece.object.position.copy(piece.away).multiplyScalar(k)
      if (canvasOf.has(nameOf(piece))) sprayer.move(nameOf(piece), piece.object.position)
    }
    for (const strip of strips) {
      strip.home.copy(strip.away).multiplyScalar(k)
      if (strip.off < 0) strip.object.position.copy(strip.home)
      sprayer.move(strip.name, strip.home)
    }
  }
  place()

  const frameUp = () => {
    camera.aspect = size.w / size.h
    // All of the robot, with room around it, whichever way the window is long.
    const k = smooth(spread), tall = 0.33 + 0.3 * k, wide = 0.34 + 0.5 * k
    const need = Math.max(tall, wide / camera.aspect) / 2 / Math.tan(T.MathUtils.degToRad(camera.fov / 2))
    const middle = 0.125 + 0.115 * k
    camera.position.set(0, middle + 0.13 * need, Math.max(0.5, need * near + 0.1))
    camera.lookAt(0, middle, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  /** What the pointer is on: the robot, or else the paper behind it. */
  const point = () => {
    if (!pointer) return null
    ray.setFromCamera(pointer, camera)
    const hit = ray.intersectObjects(targets.filter(({ visible }) => visible), true)[0]
    if (!hit) {
      // Past the robot, the gun stays as far off as it was: it points at where the robot would be.
      const along = -ray.ray.origin.z / ray.ray.direction.z
      target.copy(ray.ray.origin).addScaledVector(ray.ray.direction, along)
      return { piece: null, strip: null, normal: null }
    }
    target.copy(hit.point)
    const owner = (o: T.Object3D | null): T.Object3D | null => (o && !targets.includes(o) ? owner(o.parent) : o)
    const object = owner(hit.object)
    return { piece: pieces.find(piece => piece.object === object) ?? null, strip: strips.find(strip => strip.object === object) ?? null, normal: hit.face?.normal.clone().transformDirection(hit.object.matrixWorld) ?? null }
  }

  /** A direction in which the gun hit nothing, as a dot of paint on the paper. */
  const onPaper = (way: T.Vector3) => {
    let least = Infinity, sheet: Paper | null = null
    const at = new T.Vector3()
    const reach = (k: number, which: Paper) => {
      if (k > 0 && k < least) {
        least = k
        sheet = which
      }
    }
    reach((BACK - from.z) / way.z, back)
    reach(((way.x < 0 ? -1 : 1) * WIDE / 2 - from.x) / way.x, way.x < 0 ? left : right)
    if (way.y < 0) reach((-0.012 - from.y) / way.y, floor)
    if (!sheet) return
    const { mesh, c, w, h } = sheet as Paper
    at.copy(from).addScaledVector(way, least)
    if (sheet === floor && Math.hypot(at.x, at.z) < DISC) return
    mesh.worldToLocal(at)
    if (Math.abs(at.x) > w / 2 || Math.abs(at.y) > h / 2) return
    const x = (at.x / w + 0.5) * c.canvas.width, y = (0.5 - at.y / h) * c.canvas.height, r = (0.5 + Math.random() * 1.4) * (1 + least * 2.4)
    c.fillStyle = `rgba(${colour.join()},${0.1 + Math.random() * 0.22})`
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
    splashed.add(sheet)
  }

  const puff = (seconds: number) => {
    const local = from.clone().applyQuaternion(turnBack), way = aim.clone().applyQuaternion(turnBack)
    const missed = sprayer.spray(local, way, nozzle, colour, seconds)
    for (const each of missed) for (let i = 0; i < 2; i++) onPaper(each.clone().addScaledVector(new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), nozzle * 0.2).applyQuaternion(table.quaternion))
    filter.color.lerp(new T.Color(...colour.map(x => x / 255) as [number, number, number]).convertSRGBToLinear(), seconds * 0.035)
    for (let i = 0; i < 4; i++) {
      const grain = mist[nextMist]
      grain.life = 0.5 + Math.random() * 0.5
      grain.speed.copy(target).sub(muzzle).normalize().multiplyScalar(0.34 + Math.random() * 0.2).add(new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(nozzle * 0.5))
      muzzle.toArray(mistAt, nextMist * 3)
      const c = new T.Color(...colour.map(x => x / 255) as [number, number, number]).convertSRGBToLinear()
      c.toArray(mistColour, nextMist * 3)
      nextMist = (nextMist + 1) % MIST
    }
  }

  const step = (dt: number) => {
    clock += dt
    const age = clock - since
    if (phase === 'closing') {
      const k = still ? 1 : smooth(age / CLOSE_S)
      glass.position.y = TALL * (1.5 - k)
      if (k >= 1) go('spray')
    } else if (phase === 'drying') {
      const k = still ? 1 : age / DRY_S, glow = Math.sin(Math.min(1, k) * Math.PI)
      lamp.emissiveIntensity = glow * 3.4
      heat.intensity = glow * 1.1
      for (const coat of [...Object.values(coats), tapeCoat]) coat.wet(1 - smooth(k))
      if (k >= 1) go('peel')
    }
    if (phase !== 'open') for (const fan of fans) fan.rotation.z -= dt * (still ? 0 : 14)

    const spreadTo = apart ? 1 : 0
    if (spread !== spreadTo) {
      spread = still ? spreadTo : spread + Math.sign(spreadTo - spread) * Math.min(dt / 0.9, Math.abs(spreadTo - spread))
      place()
    }
    angle += still ? angleTo - angle : (angleTo - angle) * Math.min(1, dt * 9)
    near += (nearTo - near) * Math.min(1, dt * 10)
    table.rotation.y = angle
    table.updateMatrixWorld(true)
    turnBack.copy(table.quaternion).invert()
    frameUp()

    const on = phase === 'spray' || phase === 'peel' ? point() : null, ready = phase === 'spray' && spread === spreadTo
    gun.visible = Boolean(on && phase === 'spray' && tool === 'spray')
    sander.visible = Boolean(on?.normal && phase === 'spray' && tool === 'sand')
    if (on && phase === 'spray') {
      if (!firing && on.piece && !filling) touched = on.piece
      const toEye = camera.position.clone().sub(target).normalize()
      muzzle.copy(target).addScaledVector(toEye, REACH).add(ASIDE)
      gun.position.copy(muzzle)
      gun.quaternion.setFromUnitVectors(new T.Vector3(0, 0, -1), aim.copy(target).sub(muzzle).normalize())
      from.copy(target).addScaledVector(toEye, REACH).addScaledVector(ASIDE, TRUE)
      aim.copy(target).sub(from).normalize()
      if (sander.visible) {
        sander.position.copy(target).addScaledVector(on.normal!, 0.001)
        sander.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), on.normal!)
        sander.scale.setScalar(nozzle * REACH)
      }
      if (pressed && ready && !filling) {
        if (!firing) sprayer.begin()
        firing = true
        if (on.piece) touched = on.piece
        if (tool === 'spray') puff(dt)
        else sprayer.sand(from.clone().applyQuaternion(turnBack), aim.clone().applyQuaternion(turnBack), nozzle, dt)
      }
    }
    if (!pressed || !on) firing = false
    if (filling && sprayer.fill(filling, colour, dt)) filling = null
    sprayer.step(dt)

    mist.forEach((grain, i) => {
      if (grain.life <= 0) return
      grain.life -= dt
      // The fan has it.
      grain.speed.lerp(new T.Vector3(0, TALL - 0.1, BACK).sub(new T.Vector3().fromArray(mistAt, i * 3)).multiplyScalar(0.9), Math.min(1, dt * 2.2))
      for (let k = 0; k < 3; k++) mistAt[i * 3 + k] += grain.speed.getComponent(k) * dt
      if (grain.life <= 0) mistAt[i * 3 + 1] = -9
    })
    cloud.geometry.attributes.position.needsUpdate = cloud.geometry.attributes.color.needsUpdate = true

    for (const strip of strips) {
      if (strip.off < 0 || !strip.object.visible) continue
      const k = still ? 1 : (clock - strip.off) / PEEL_S
      // Straight off the face first, so that it goes through nothing, then up and away.
      strip.object.position.copy(strip.home).add(new T.Vector3(0.05 * k * k, 0.09 * k * k, 0.24 * smooth(k)))
      strip.object.visible = k < 1
    }
    if (phase === 'peel' && strips.every(({ object }) => !object.visible)) go('done')
    for (const layer of sprayer.changed) maps[layer].needsUpdate = true
    sprayer.changed.clear()
    for (const sheet of splashed) sheet.map.needsUpdate = true
    splashed.clear()
    tell()
  }

  let last = performance.now(), asked = 0
  const draw = (now: number) => {
    asked = requestAnimationFrame(draw)
    // A tab that was away comes back where it was.
    step(Math.min(0.05, (now - last) / 1000))
    last = now
    gl.render(scene, camera)
  }
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    size = { w, h }
    gl.setSize(w, h, false)
  }
  const watcher = new ResizeObserver(resize)
  watcher.observe(canvas)
  resize()
  asked = requestAnimationFrame(draw)
  for (const coat of [...Object.values(coats), tapeCoat]) coat.wet(1)

  return {
    aim(at) { pointer = at && new T.Vector2(at.x / size.w * 2 - 1, 1 - at.y / size.h * 2) },
    nudge(x, y) {
      pointer ??= new T.Vector2()
      pointer.set(T.MathUtils.clamp(pointer.x + x / size.w * 2, -1, 1), T.MathUtils.clamp(pointer.y - y / size.h * 2, -1, 1))
    },
    trigger(on) { pressed = on },
    turn(radians) { angleTo += radians },
    zoom(factor) { nearTo = T.MathUtils.clamp(nearTo * factor, 0.45, 1.15) },
    set(change) {
      if (change.colour) {
        colour = rgb(change.colour)
        cup.color.set(change.colour)
      }
      if (change.finish) {
        finish = change.finish
        shine()
      }
      nozzle = change.nozzle ?? nozzle
      tool = change.tool ?? tool
      still = change.still ?? still
    },
    closeGlass() { if (phase === 'open') go('closing') },
    takeApart(next) { apart = next },
    fill() {
      if (phase !== 'spray' || !touched || !canvasOf.has(nameOf(touched))) return
      sprayer.begin()
      filling = nameOf(touched)
    },
    undo() {
      filling = null
      sprayer.undo()
    },
    dry() {
      if (phase !== 'spray') return
      pressed = false
      // Nobody waits for the rest of a piece that is being filled.
      while (filling && !sprayer.fill(filling, colour, 0.1));
      filling = null
      apart = false
      // Its face to the front: that is where most of the tape is.
      angleTo = Math.round(angleTo / (Math.PI * 2)) * Math.PI * 2 + FACING
      go('drying')
    },
    peel(all) {
      if (phase !== 'peel') return
      const one = all ? null : point()?.strip
      strips.filter(strip => strip.off < 0 && (all || strip === one)).forEach((strip, i) => { strip.off = clock + (still ? 0 : i * 0.14) })
    },
    result() {
      return Object.fromEntries(ROBOT_SLOTS.map((slot, layer) => {
        const mean = sprayer.mean(layer), picture = sprayer.layers[layer]
        return [slot, picture.some((x, i) => i % 4 === 3 && x > 0) ? { picture, colour: mean ? hex(mean) : hex([192, 199, 207]) } : null]
      })) as ReturnType<Booth['result']>
    },
    dispose() {
      cancelAnimationFrame(asked)
      watcher.disconnect()
      free(scene)
      for (const map of maps) map.dispose()
      scene.environment?.dispose()
      gl.dispose()
    },
  }
}
