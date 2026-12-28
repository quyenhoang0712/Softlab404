import * as T from 'three'
import type { V3 } from './geometry'
import { boundsIn } from './hitbox'

/*
 * The small moving and glowing pieces of 01 / lab: built once with the room, driven by RoomMotion.
 * Every effect shares its geometry and material among its parts (drops, wisps, lamp dots), and all
 * of them live inside the room's tree, so the room's own dispose frees them.
 */

/** A see-through glow that adds light: lamp dots, LED halos, a hot tip. Hidden while off. */
function glowMaterial(color: T.ColorRepresentation) {
  const material = new T.MeshBasicMaterial({
    color, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false,
  })
  material.userData.recon = 'skip'
  return material
}

function quiet(mesh: T.Mesh) {
  mesh.castShadow = mesh.receiveShadow = false
  mesh.raycast = () => {}
  mesh.userData.recon = 'skip'
  return mesh
}

// ------------------------------------------------------------------ window blind

export interface WindowBlind {
  group: T.Group
  cloth: T.Mesh
  hem: T.Mesh
  /** The cloth's drop below the roller, in metres, for a closure from 0 (open) to 1 (shut). */
  dropFor(closure: number): number
  /** Lowers the blind to `closure` (0 open … 1 shut). */
  set(closure: number): void
}

/**
 * A charcoal roller blind on the window wall: matte cloth hanging from the roller under the frame
 * head, on a slim black hem bar. `x` is the cloth's plane, `top` the roller's underside.
 */
export function windowBlind({ x, top, z, span, height }: { x: number; top: number; z: number; span: number; height: number }): WindowBlind {
  const group = new T.Group()
  group.name = 'window-blind'
  const cloth = new T.Mesh(
    new T.BoxGeometry(0.005, 1, span).translate(0, -0.5, 0),
    new T.MeshStandardMaterial({ color: '#2c2e33', roughness: 0.92, metalness: 0 }),
  )
  cloth.name = 'window-blind-cloth'
  cloth.position.set(x, top, z)
  cloth.castShadow = cloth.receiveShadow = true
  cloth.raycast = () => {}
  const hem = new T.Mesh(
    new T.BoxGeometry(0.012, 0.01, span + 0.01),
    new T.MeshStandardMaterial({ color: '#1d1d1f', roughness: 0.4, metalness: 0.6 }),
  )
  hem.name = 'window-blind-hem'
  hem.castShadow = true
  hem.raycast = () => {}
  group.add(cloth, hem)
  // Rolled up, a 3 cm strip shows under the roller; shut, the hem stops just over the sill.
  const least = 0.03, most = height - 0.012
  const dropFor = (closure: number) => least + Math.min(1, Math.max(0, closure)) * (most - least)
  const set = (closure: number) => {
    const drop = dropFor(closure)
    cloth.scale.y = drop
    hem.position.set(x + 0.001, top - drop, z)
  }
  set(0)
  return { group, cloth, hem, dropFor, set }
}

// ------------------------------------------------------------------ watering drops

export interface PlantDrops {
  group: T.Group
  drops: T.Mesh[]
  /** World point the drops fall onto: the soil in the pot. */
  soil: T.Vector3
}

/** Six pale-blue drops for watering the snake plant, sharing one geometry and one material. */
export function plantDrops(soil: V3, count = 6): PlantDrops {
  const group = new T.Group()
  group.name = 'plant-drops'
  group.userData.recon = 'skip'
  const geometry = new T.SphereGeometry(0.009, 10, 8)
  geometry.scale(1, 1.6, 1)
  const material = new T.MeshStandardMaterial({
    color: '#bfe3f2', emissive: '#7fb8d6', emissiveIntensity: 0.35, roughness: 0.08, metalness: 0,
    transparent: true, opacity: 0.85, depthWrite: false,
  })
  material.userData.recon = 'skip'
  const drops: T.Mesh[] = []
  for (let i = 0; i < count; i++) {
    const drop = quiet(new T.Mesh(geometry, material))
    drop.name = 'plant-drop'
    drop.visible = false
    group.add(drop)
    drops.push(drop)
  }
  return { group, drops, soil: new T.Vector3(...soil) }
}

// ------------------------------------------------------------------ car lamps

export interface CarLamps {
  /** Glow dots just off the nose (warm white) and the tail (red). */
  front: T.Mesh[]
  rear: T.Mesh[]
  /** The model's own lamp materials, lit with the dots: their emissive when off, to restore. */
  lit: { material: T.MeshStandardMaterial; side: 'front' | 'rear'; emissive: T.Color; intensity: number }[]
  /** 0 off … 1 full, front and rear. */
  set(front: number, rear: number): void
  /** Takes the dots off and gives the materials back their own glow. */
  dispose(): void
}

const HEADLAMP = new T.Color('#fff1d6')
const TAILLAMP = new T.Color('#ff2a1a')

/**
 * Head and tail lamps for a car whose nose points along its own +z: two warm-white dots at the nose,
 * two red at the tail, at the height of the model's own lamps (any material named Headlight or DRL;
 * those materials flash with the dots), or 42 % up the body when it has none.
 */
export function carLamps(car: T.Object3D): CarLamps {
  const box = boundsIn(car, car)
  const size = box.getSize(new T.Vector3()), centre = box.getCenter(new T.Vector3())
  const length = size.z
  const lit: CarLamps['lit'] = []
  const heights = { front: [] as number[], rear: [] as number[] }
  car.updateWorldMatrix(true, true)
  const toCar = new T.Matrix4().copy(car.matrixWorld).invert()
  car.traverse(o => {
    const mesh = o as T.Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material)) return
    const material = mesh.material as T.MeshStandardMaterial
    if (!/headlight|drl/i.test(material.name) || !('emissive' in material)) return
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
    const part = mesh.geometry.boundingBox!.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(toCar, mesh.matrixWorld))
    // A strip running most of the car's length (a hood line) is neither end.
    if (part.max.z - part.min.z > length * 0.4) return
    const mid = part.getCenter(new T.Vector3())
    const side = mid.z > centre.z ? 'front' : 'rear'
    heights[side].push(mid.y)
    if (!lit.some(l => l.material === material)) {
      lit.push({ material, side, emissive: material.emissive.clone(), intensity: material.emissiveIntensity })
    }
  })
  const avg = (list: number[]) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : box.min.y + size.y * 0.42)

  const core = new T.SphereGeometry(length * 0.012, 10, 8)
  const halo = new T.SphereGeometry(length * 0.034, 12, 10)
  const materials = {
    front: [glowMaterial(HEADLAMP), glowMaterial(HEADLAMP)],
    rear: [glowMaterial(TAILLAMP), glowMaterial(TAILLAMP)],
  }
  const dots = (side: 'front' | 'rear') => {
    const z = side === 'front' ? box.max.z + length * 0.004 : box.min.z - length * 0.004
    const y = avg(heights[side])
    const out: T.Mesh[] = []
    for (const s of [-1, 1]) {
      const [coreMaterial, haloMaterial] = materials[side]
      const dot = quiet(new T.Mesh(core, coreMaterial))
      const glow = quiet(new T.Mesh(halo, haloMaterial))
      dot.name = glow.name = `car-lamp-${side}`
      dot.position.set(centre.x + s * size.x * 0.3, y, z)
      glow.position.copy(dot.position)
      dot.visible = glow.visible = false
      car.add(dot, glow)
      out.push(dot, glow)
    }
    return out
  }
  const front = dots('front'), rear = dots('rear')

  const set = (f: number, r: number) => {
    for (const [list, level, [coreMaterial, haloMaterial]] of [[front, f, materials.front], [rear, r, materials.rear]] as const) {
      coreMaterial.opacity = Math.min(1, level * 1.2)
      haloMaterial.opacity = level * 0.42
      for (const m of list) m.visible = level > 0.002
    }
    for (const l of lit) {
      const level = l.side === 'front' ? f : r
      if (level > 0.002) {
        l.material.emissive.copy(l.emissive).lerp(l.side === 'front' ? HEADLAMP : TAILLAMP, Math.min(1, level * 1.5))
        l.material.emissiveIntensity = l.intensity + 3 * level
      } else {
        l.material.emissive.copy(l.emissive)
        l.material.emissiveIntensity = l.intensity
      }
    }
  }
  const dispose = () => {
    set(0, 0)
    for (const m of [...front, ...rear]) m.removeFromParent()
    core.dispose()
    halo.dispose()
    for (const m of [...materials.front, ...materials.rear]) m.dispose()
  }
  set(0, 0)
  return { front, rear, lit, set, dispose }
}

// ------------------------------------------------------------------ soldering station

export interface SolderRig {
  group: T.Group
  led: T.MeshStandardMaterial
  tip: T.MeshBasicMaterial
  wisps: T.Mesh[]
  /** The LED (0 … 1), the tip's heat (0 … 1) and the smoke's clock in seconds, or null for none. */
  set(led: number, heat: number, smoke: number | null): void
}

const SMOKE_RISE = 0.11
const SMOKE_CYCLE = 2.4

/**
 * A power LED, a glow on the iron's tip and a few thin wisps of rosin smoke rising from it, in the
 * station's own frame (`led` and `tip` there; `scale` sizes them to it). The wisps share one
 * geometry and one material.
 */
export function solderRig(parent: T.Object3D, { led, tip, scale = 1 }: { led: V3; tip: V3; scale?: number }): SolderRig {
  const group = new T.Group()
  group.name = 'solder-rig'
  group.userData.recon = 'skip'
  const ledMaterial = new T.MeshStandardMaterial({ color: '#3a1512', emissive: '#ff2a1a', emissiveIntensity: 0, roughness: 0.3 })
  ledMaterial.userData.recon = 'skip'
  const ledMesh = quiet(new T.Mesh(new T.SphereGeometry(0.0042 * scale, 12, 8), ledMaterial))
  ledMesh.name = 'solder-led'
  ledMesh.position.set(...led)
  const tipMaterial = glowMaterial('#ff8a3a')
  const tipMesh = quiet(new T.Mesh(new T.SphereGeometry(0.007 * scale, 12, 8), tipMaterial))
  tipMesh.name = 'solder-tip'
  tipMesh.position.set(...tip)
  tipMesh.visible = false
  group.add(ledMesh, tipMesh)
  const wispGeometry = new T.SphereGeometry(0.006 * scale, 8, 6)
  wispGeometry.scale(0.7, 2.2, 0.7)
  // One geometry for all four wisps; a material each, as each fades on its own.
  const wisps: T.Mesh[] = []
  for (let i = 0; i < 4; i++) {
    const wispMaterial = new T.MeshBasicMaterial({ color: '#e9e4da', transparent: true, opacity: 0, depthWrite: false })
    wispMaterial.userData.recon = 'skip'
    const wisp = quiet(new T.Mesh(wispGeometry, wispMaterial))
    wisp.name = 'solder-smoke'
    wisp.visible = false
    group.add(wisp)
    wisps.push(wisp)
  }
  parent.add(group)
  const base = new T.Vector3(...tip)
  const set = (led: number, power: number, smoke: number | null) => {
    ledMaterial.emissiveIntensity = 2.2 * led
    tipMaterial.opacity = 0.75 * power
    tipMesh.visible = power > 0.01
    wisps.forEach((wisp, i) => {
      if (smoke === null || power < 0.05) {
        wisp.visible = false
        return
      }
      // Each wisp rises, drifts and thins out, a quarter cycle after the one before.
      const k = (((smoke / SMOKE_CYCLE + i / wisps.length) % 1) + 1) % 1
      wisp.visible = true
      wisp.position.set(
        base.x + Math.sin(k * 5 + i) * 0.008 * scale,
        base.y + 0.006 * scale + k * SMOKE_RISE * scale,
        base.z + Math.cos(k * 4 + i * 2) * 0.006 * scale,
      )
      wisp.scale.setScalar(0.8 + k * 1.4)
      ;(wisp.material as T.MeshBasicMaterial).opacity = 0.22 * power * Math.sin(Math.PI * k)
    })
  }
  set(0, 0, null)
  return { group, led: ledMaterial, tip: tipMaterial, wisps, set }
}

// ------------------------------------------------------------------ PCB status LEDs

export interface PcbLeds {
  /** Power (green), TX (amber), RX (green). */
  leds: { material: T.MeshStandardMaterial; halo: T.MeshBasicMaterial; mesh: T.Mesh }[]
  /** Each LED's level, 0 … 1. */
  set(levels: readonly number[]): void
}

/** Three tiny SMD LEDs along one edge of a board, its top `y` up, in the board's frame. */
export function pcbLeds(board: T.Object3D, y: number, at: readonly [number, number][]): PcbLeds {
  const colors = ['#5cff7a', '#ffb347', '#5cff7a']
  const body = new T.BoxGeometry(0.006, 0.0025, 0.0042)
  const glow = new T.SphereGeometry(0.0075, 10, 8)
  const leds = at.map(([x, z], i) => {
    const material = new T.MeshStandardMaterial({ color: '#2b332c', emissive: colors[i % colors.length], emissiveIntensity: 0, roughness: 0.35 })
    material.userData.recon = 'skip'
    const mesh = quiet(new T.Mesh(body, material))
    mesh.name = 'pcb-led'
    mesh.position.set(x, y + 0.00125, z)
    const halo = glowMaterial(colors[i % colors.length])
    const haloMesh = quiet(new T.Mesh(glow, halo))
    haloMesh.position.copy(mesh.position)
    haloMesh.visible = false
    mesh.add(haloMesh)
    haloMesh.position.set(0, 0, 0)
    board.add(mesh)
    return { material, halo, mesh }
  })
  const set = (levels: readonly number[]) => {
    leds.forEach(({ material, halo, mesh }, i) => {
      const level = levels[i] ?? 0
      material.emissiveIntensity = 2.6 * level
      halo.opacity = 0.5 * level
      mesh.children[0].visible = level > 0.01
    })
  }
  set([0, 0, 0])
  return { leds, set }
}

// ------------------------------------------------------------------ speaker cones

export interface SpeakerCone {
  mesh: T.Mesh
  /** Its geometry as it came; the mesh wears a copy whose points move. */
  own: T.BufferGeometry
  rest: Float32Array
  /** For each number in `rest`, the middle it swells from, and how much of the swell it takes. */
  from: Float32Array
  share: Float32Array
  /** The swell it is drawn at. */
  at: number
}

/**
 * The drivers of a speaker model (meshes in the `match` material), ready to pump. The woofer and the tweeter are one
 * mesh, stacked along its longest side: each swells about its own middle, so neither slides off the cabinet.
 */
export function speakerCones(model: T.Object3D, match: RegExp): SpeakerCone[] {
  const cones: SpeakerCone[] = []
  model.traverse(o => {
    const mesh = o as T.Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material) || !match.test(mesh.material.name)) return
    const own = mesh.geometry
    const { position } = own.attributes
    const { index } = own
    const rest = new Float32Array(position.count * 3)
    for (let i = 0; i < position.count; i++) rest.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3)
    const size = new T.Box3().setFromArray(rest).getSize(new T.Vector3()).toArray()
    const up = size.indexOf(Math.max(...size)), out = size.indexOf(Math.min(...size))
    // Where the triangles leave a gap along `up`, one driver ends and the next begins.
    const corner = (i: number) => rest[(index ? index.getX(i) : i) * 3 + up]
    const spans = Array.from({ length: Math.floor((index?.count ?? position.count) / 3) }, (_, t) => {
      const ends = [corner(t * 3), corner(t * 3 + 1), corner(t * 3 + 2)]
      return [Math.min(...ends), Math.max(...ends)]
    }).sort((a, b) => a[0] - b[0])
    const drivers: number[][] = []
    for (const [low, high] of spans) {
      const last = drivers.at(-1)
      if (last && low <= last[1]) last[1] = Math.max(last[1], high)
      else drivers.push([low, high])
    }
    const from = new Float32Array(rest.length), share = new Float32Array(rest.length)
    for (const [low, high] of drivers) {
      const box = new T.Box3(), point = new T.Vector3(), points: number[] = []
      for (let i = 0; i < rest.length; i += 3) {
        if (rest[i + up] < low || rest[i + up] > high) continue
        points.push(i)
        box.expandByPoint(point.fromArray(rest, i))
      }
      const middle = box.getCenter(new T.Vector3()).toArray()
      // A cone travels in and out more than it widens.
      for (const i of points) for (let k = 0; k < 3; k++) {
        from[i + k] = middle[k]
        share[i + k] = k === out ? 2.5 : 1
      }
    }
    mesh.geometry = own.clone()
    mesh.geometry.setAttribute('position', new T.BufferAttribute(rest.slice(), 3).setUsage(T.DynamicDrawUsage))
    cones.push({ mesh, own, rest, from, share, at: 1 })
  })
  return cones
}

/** Swells each driver to `s` times its size about its middle (1 is at rest). */
export function pumpCones(cones: readonly SpeakerCone[], s: number) {
  for (const cone of cones) {
    if (Math.abs(s - cone.at) < 1e-4) continue
    cone.at = s
    const { rest, from, share } = cone
    const position = cone.mesh.geometry.attributes.position as T.BufferAttribute
    for (let i = 0; i < rest.length; i++) position.array[i] = rest[i] + (rest[i] - from[i]) * share[i] * (s - 1)
    position.needsUpdate = true
  }
}

/** Gives the drivers their own geometry back. */
export function releaseCones(cones: readonly SpeakerCone[]) {
  for (const { mesh, own } of cones) {
    mesh.geometry.dispose()
    mesh.geometry = own
  }
}
