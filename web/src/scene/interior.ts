import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { seeded, texture } from './artwork'
import type { V3 } from './geometry'
import type { InteractiveId } from '../rooms/node_01/vision/interactions'

export const walnut = '#70482f'
/** The thick, warm top shared by the vision desk and the hardware bench. */
export const deskWalnut = '#7a4e33'
export const oak = '#ad9073'
export const iron = '#393933'
export const ivory = '#e8ddc9'
export const brass = '#ae9164'
export const halfPi = Math.PI / 2

function timber() {
  return texture(512, 192, (ctx, w, h) => {
    const next = seeded(2308)
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#f3ebdc')
    grad.addColorStop(0.5, '#ede3d1')
    grad.addColorStop(1, '#f5eedf')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    // Subtle organic wood fibers & walnut cathedral grain rings
    for (let i = 0; i < 620; i++) {
      const y = next() * h,
        bend = Math.sin(y / 17 + i * 0.05) * 5.2,
        x = next() * 680 - 160
      const dark = next() < 0.68
      ctx.strokeStyle = dark ? `rgba(68,44,28,${(0.11 + next() * 0.1).toFixed(3)})` : `rgba(255,252,240,${(0.32 + next() * 0.2).toFixed(3)})`
      ctx.lineWidth = 0.25 + next() * 1.15
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.bezierCurveTo(x + 56, y + bend, x + 94, y - bend * 0.85, x + 150 + next() * 240, y + bend * 0.25)
      ctx.stroke()
    }
  })
}

function weave() {
  const map = texture(64, 64, (ctx, w, h) => {
    const next = seeded(809)
    ctx.fillStyle = '#ece6d8'
    ctx.fillRect(0, 0, w, h)
    for (let i = 0; i < w; i += 4) {
      ctx.fillStyle = `rgba(82,65,49,${(0.12 + next() * 0.07).toFixed(3)})`
      ctx.fillRect(i, 0, 1, h)
      ctx.fillStyle = `rgba(255,252,245,${(0.55 + next() * 0.25).toFixed(3)})`
      ctx.fillRect(0, i, w, 1)
    }
    // Subtle cross-thread slubs for woven rug & chair fabric depth
    for (let i = 0; i < 48; i++) {
      ctx.fillStyle = next() > 0.5 ? 'rgba(72,56,42,0.08)' : 'rgba(255,250,240,0.14)'
      ctx.fillRect(Math.floor(next() * w), Math.floor(next() * h), 2 + Math.floor(next() * 4), 1)
    }
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(5, 5)
  return map
}

function cushion() {
  const geometry = new T.SphereGeometry(0.5, 32, 20)
  const p = geometry.attributes.position
  const round = (v: number) => Math.sign(v) * Math.abs(2 * v) ** 0.57 * 0.5
  for (let i = 0; i < p.count; i++) p.setXYZ(i, round(p.getX(i)), round(p.getY(i)), round(p.getZ(i)))
  geometry.computeVertexNormals()
  return geometry
}

function leaf() {
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 0, 0, -0.43, 0.03, 0.27, 0, 0.12, 0.49, 0.43, 0.03, 0.27, -0.48, 0, 0.58, 0.48, 0, 0.58, 0, -0.09, 1],
      3,
    ),
  )
  g.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 5, 3, 4, 6, 2, 2, 6, 5])
  g.computeVertexNormals()
  return g
}

export function placement(at: V3, yaw = 0) {
  return new T.Matrix4().makeRotationY(yaw).setPosition(...at)
}

type Part = 'board' | 'block' | 'cylinder' | 'ball' | 'pillow' | 'leaf'
type Finish = 'niche' | 'wood' | 'matte' | 'metal' | 'fabric' | 'foliage' | 'glow'
type Instance = { matrix: T.Matrix4; color: T.Color }

// Furniture is authored in its local axes. Static pieces from different items
// share one instanced draw per geometry, finish and picking target.
export class Interior {
  readonly root = new T.Group()
  private shapes = {
    board: new RoundedBoxGeometry(1, 1, 1, 1, 0.018),
    block: new T.BoxGeometry(1, 1, 1),
    cylinder: new T.CylinderGeometry(0.5, 0.5, 1, 24),
    ball: new T.SphereGeometry(0.5, 16, 10),
    pillow: cushion(),
    leaf: leaf(),
  }
  private finishes = {
    wood: new T.MeshStandardMaterial({ map: timber(), roughness: 0.62, metalness: 0.03 }),
    matte: new T.MeshStandardMaterial({ roughness: 0.86, metalness: 0.02 }),
    metal: new T.MeshStandardMaterial({ roughness: 0.38, metalness: 0.44 }),
    fabric: new T.MeshStandardMaterial({ map: weave(), roughness: 0.96, metalness: 0 }),
    foliage: new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.72, metalness: 0.02 }),
    niche: new T.MeshStandardMaterial({
      color: '#997658',
      roughness: 0.84,
      emissive: '#f7bb79',
      emissiveMap: texture(8, 64, (ctx, w, h) => {
        const wash = ctx.createLinearGradient(0, 0, 0, h)
        wash.addColorStop(0, '#ffdeb0')
        wash.addColorStop(0.3, '#a38a72')
        wash.addColorStop(1, '#2e2823')
        ctx.fillStyle = wash
        ctx.fillRect(0, 0, w, h)
      }),
    }),
    glow: new T.MeshStandardMaterial({ emissive: '#ffe1a5', emissiveIntensity: 0.5 }),
  }
  private batches = new Map<string, { shape: Part; finish: Finish; id?: InteractiveId; layer?: string; pieces: Instance[] }>()
  private layerName?: string
  private layers = new Map<string, T.Group>()

  /**
   * Builds what `build` adds into its own group instead of the shared batches, so the piece can be
   * hidden on its own later (when a .glb model stands in for it, say). It costs a few draw calls.
   */
  layer<R>(name: string, build: () => R): R {
    const previous = this.layerName
    this.layerName = name
    try {
      return build()
    } finally {
      this.layerName = previous
    }
  }

  /** The group a layer's pieces end up in, once `finish` has run. */
  group(name: string): T.Group {
    let group = this.layers.get(name)
    if (!group) {
      group = new T.Group()
      group.name = name
      this.layers.set(name, group)
      this.root.add(group)
    }
    return group
  }

  private get target() {
    return this.layerName ? this.group(this.layerName) : this.root
  }

  part(
    shape: Part,
    finish: Finish,
    color: string,
    at: V3,
    size: V3,
    rotation: V3 = [0, 0, 0],
    parent?: T.Matrix4,
    id?: InteractiveId,
  ) {
    const layer = this.layerName
    const key = [shape, finish, id, layer].join('/')
    let batch = this.batches.get(key)
    if (!batch) {
      batch = { shape, finish, id, layer, pieces: [] }
      this.batches.set(key, batch)
    }
    const matrix = new T.Matrix4().compose(
      new T.Vector3(...at),
      new T.Quaternion().setFromEuler(new T.Euler(...rotation)),
      new T.Vector3(...size),
    )
    if (parent) matrix.premultiply(parent)
    batch.pieces.push({ matrix, color: new T.Color(color) })
  }

  rod(a: V3, b: V3, diameter: number, color: string, parent?: T.Matrix4, finish: Finish = 'metal') {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b)
    const delta = end.clone().sub(start)
    const rotation = new T.Euler().setFromQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.clone().normalize()),
    )
    this.part(
      'cylinder',
      finish,
      color,
      start.lerp(end, 0.5).toArray(),
      [diameter, delta.length(), diameter],
      [rotation.x, rotation.y, rotation.z],
      parent,
    )
  }

  finish() {
    for (const { shape, finish, id, layer, pieces } of this.batches.values()) {
      const mesh = new T.InstancedMesh(this.shapes[shape], this.finishes[finish], pieces.length)
      pieces.forEach(({ matrix, color }, index) => {
        mesh.setMatrixAt(index, matrix)
        mesh.setColorAt(index, color)
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingBox()
      mesh.computeBoundingSphere()
      mesh.castShadow = finish !== 'glow'
      mesh.receiveShadow = true
      if (id) mesh.userData.interactiveId = id
      else mesh.raycast = () => {}
      ;(layer ? this.group(layer) : this.root).add(mesh)
    }
    this.batches.clear()
    return { room: this.root, cabinetLighting: this.finishes.glow, shelfWash: this.finishes.niche }
  }

  mesh(geometry: T.BufferGeometry, material: T.Material, at: V3, parent?: T.Matrix4) {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(...at)
    if (parent) mesh.applyMatrix4(parent)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.raycast = () => {}
    this.target.add(mesh)
    return mesh
  }

  get cloth() {
    return this.finishes.fabric
  }
}
