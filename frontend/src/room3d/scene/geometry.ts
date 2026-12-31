import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type V3 = [number, number, number]
export type Surface = 'clay' | 'metal' | 'soft' | 'light'

const surfaces = {
  clay: { roughness: 0.86, metalness: 0.01 },
  metal: { roughness: 0.58, metalness: 0.18 },
  soft: { roughness: 0.96, metalness: 0 },
}

// Bake static parts into vertex-colored batches so the keyboard, plant and
// chair hardware share draw calls with other parts of the same material.
export class Model {
  group = new T.Group()
  private batches = new Map<Surface, T.BufferGeometry[]>()

  add(geometry: T.BufferGeometry, color: string, at: V3, rotation: V3 = [0, 0, 0], scale: V3 = [1, 1, 1], surface: Surface = 'clay') {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (g !== geometry) geometry.dispose()
    g.clearGroups()
    const matrix = new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...rotation)), new T.Vector3(...scale))
    g.applyMatrix4(matrix)
    const c = new T.Color(color)
    const rgb = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    g.deleteAttribute('uv')
    const batch = this.batches.get(surface) ?? []
    batch.push(g)
    this.batches.set(surface, batch)
  }

  box(at: V3, dims: V3, color: string, radius = 0.04, rotation: V3 = [0, 0, 0], surface: Surface = 'clay') {
    const r = Math.min(radius, Math.min(...dims) * 0.48)
    const geometry = r > 0 ? new RoundedBoxGeometry(...dims, r < .03 ? 1 : 2, r) : new T.BoxGeometry(...dims)
    this.add(geometry, color, at, rotation, [1, 1, 1], surface)
  }

  ball(at: V3, scale: V3, color: string, rotation: V3 = [0, 0, 0], surface: Surface = 'clay') {
    this.add(new T.SphereGeometry(1, 16, 12), color, at, rotation, scale, surface)
  }

  cylinder(at: V3, top: number, bottom: number, height: number, color: string, surface: Surface = 'clay', rotation: V3 = [0, 0, 0]) {
    this.add(new T.CylinderGeometry(top, bottom, height, 28), color, at, rotation, [1, 1, 1], surface)
  }

  rod(a: V3, b: V3, radius: number, color: string, surface: Surface = 'metal') {
    const start = new T.Vector3(...a), end = new T.Vector3(...b)
    const direction = end.clone().sub(start)
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), direction.clone().normalize())
    const e = new T.Euler().setFromQuaternion(q)
    const center = start.lerp(end, 0.5)
    this.cylinder([center.x, center.y, center.z], radius, radius, direction.length(), color, surface, [e.x, e.y, e.z])
  }

  /** Merges each surface's parts into one mesh; `finishes` overrides a surface's roughness and metalness. */
  finish(finishes: Partial<Record<Exclude<Surface, 'light'>, { roughness: number, metalness: number }>> = {}) {
    for (const [name, parts] of this.batches) {
      const material = name === 'light'
        ? new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
        : new T.MeshStandardMaterial({ ...surfaces[name], ...finishes[name], vertexColors: true })
      const mesh = new T.Mesh(mergeGeometries(parts)!, material)
      mesh.castShadow = name !== 'light'
      mesh.receiveShadow = name !== 'light'
      this.group.add(mesh)
      parts.forEach(p => p.dispose())
    }
    this.batches.clear()
    return this.group
  }
}

export function picture(group: T.Group, size: [number, number], at: V3, rotation: V3, material: T.Material) {
  const mesh = new T.Mesh(new T.PlaneGeometry(...size), material)
  mesh.position.set(...at)
  mesh.rotation.set(...rotation)
  mesh.receiveShadow = material instanceof T.MeshStandardMaterial
  group.add(mesh)
  return mesh
}

export function disposeModel(group: T.Group) {
  const geometries = new Set<T.BufferGeometry>()
  const materials = new Set<T.Material>()
  const textures = new Set<T.Texture>()
  group.traverse(object => {
    const meshLike = object as { geometry?: T.BufferGeometry; material?: T.Material | T.Material[] }
    if (meshLike.geometry instanceof T.BufferGeometry) geometries.add(meshLike.geometry)
    if (object instanceof T.InstancedMesh) object.dispose()
    if (meshLike.material) {
      for (const material of Array.isArray(meshLike.material) ? meshLike.material : [meshLike.material]) {
        materials.add(material)
        for (const value of Object.values(material)) if (value instanceof T.Texture) textures.add(value)
      }
    }
  })
  geometries.forEach(g => g.dispose())
  materials.forEach(m => m.dispose())
  textures.forEach(t => {
    t.dispose()
    if (typeof HTMLCanvasElement !== 'undefined' && t.image instanceof HTMLCanvasElement) {
      t.image.width = 0
      t.image.height = 0
    }
  })
}
