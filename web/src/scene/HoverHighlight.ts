import * as T from 'three'
import type { InteractiveId } from '../rooms/node_01/vision/interactions'

function findTaggedRootId(obj: T.Object3D): InteractiveId | null {
  let cursor: T.Object3D | null = obj
  while (cursor) {
    const id = cursor.userData?.interactiveId as InteractiveId | undefined
    if (id) return id
    cursor = cursor.parent
  }
  return null
}

/** The nearest ancestor that moves (a door leaf, a drawer, the chair): its outline rides on it. */
function movableOwner(obj: T.Object3D): T.Object3D | null {
  let cursor: T.Object3D | null = obj
  while (cursor) {
    if (cursor.userData?.movable) return cursor
    cursor = cursor.parent
  }
  return null
}

/**
 * Non-destructive subtle architectural outline highlight shown ONLY for the
 * currently hovered interactive 3D object. Nothing is visible in the default state.
 */
export class HoverHighlightController {
  private readonly group = new T.Group()
  private readonly cache = new Map<InteractiveId, T.LineSegments[]>()
  private readonly lineMaterial: T.LineBasicMaterial
  private activeId: InteractiveId | null = null
  /** Something that moves (PIP): its outline rides on its own meshes, so it follows every frame. */
  private tracked: { object: T.Object3D; lines: T.LineSegments[] } | null = null
  private readonly trackedCache = new Map<T.Object3D, T.LineSegments[]>()
  private disposed = false

  constructor(
    private readonly parentScene: T.Scene,
    private readonly room: T.Group,
    private readonly monitor: T.Group,
  ) {
    this.group.name = 'interactive-hover-highlight'
    this.lineMaterial = new T.LineBasicMaterial({
      color: '#F2E6D4',
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    })
    this.parentScene.add(this.group)
  }

  private getOrBuildOutline(id: InteractiveId): T.LineSegments[] | null {
    const cached = this.cache.get(id)
    if (cached) return cached

    this.room.updateWorldMatrix(true, true)
    this.monitor.updateWorldMatrix(true, true)

    // The lines, by what they move with (a door leaf, a drawer, an arm's turret and its boom): one
    // set of lines on each, so each part's outline rides on it; null for the room's still parts.
    const byOwner = new Map<T.Object3D | null, number[]>()
    let positions: number[] = []
    let total = 0
    const vTemp = new T.Vector3()
    const box = new T.Box3()
    const center = new T.Vector3()
    const nudge = new T.Vector3()
    const instanceMatrix = new T.Matrix4()
    const composedMatrix = new T.Matrix4()
    const maxVerts = 12000

    const pushVertex = (v: T.Vector3, origin: T.Vector3) => {
      nudge.subVectors(v, origin)
      const len = nudge.length()
      if (len > 1e-4) nudge.multiplyScalar(0.0025 / len)
      positions.push(v.x + nudge.x, v.y + nudge.y, v.z + nudge.z)
      total++
    }

    // Only what is shown: a procedural stand-in hidden behind a .glb model keeps its tag but gets no outline.
    // An invisible hitbox is outlined only when nothing else of the object can be (a dense model).
    const collect = (root: T.Group, hitboxes: boolean) => {
      root.traverseVisible(obj => {
        if (total >= maxVerts) return
        if (!('isMesh' in obj && (obj as T.Mesh).isMesh)) return
        const mesh = obj as T.Mesh
        if (Boolean(mesh.userData.hitbox) !== hitboxes) return
        if (findTaggedRootId(mesh) !== id) return
        const owner = movableOwner(mesh)
        positions = byOwner.get(owner) ?? []
        byOwner.set(owner, positions)

        // Avoid expensive tessellation on dense circular foliage/cables if any
        const triVerts = mesh.geometry.attributes.position?.count ?? 0
        if (triVerts > 10000) return

        const edges = new T.EdgesGeometry(mesh.geometry, 32)
        const attr = edges.attributes.position
        if (attr && attr.count > 0) {
          const isInstanced = 'isInstancedMesh' in mesh && Boolean((mesh as T.InstancedMesh).isInstancedMesh)
          if (isInstanced) {
            const inst = mesh as T.InstancedMesh
            const count = Math.min(inst.count, 32)
            for (let k = 0; k < count && total < maxVerts; k++) {
              inst.getMatrixAt(k, instanceMatrix)
              composedMatrix.multiplyMatrices(mesh.matrixWorld, instanceMatrix)
              center.setFromMatrixPosition(composedMatrix)
              for (let i = 0; i < attr.count; i++) {
                vTemp.fromBufferAttribute(attr, i).applyMatrix4(composedMatrix)
                pushVertex(vTemp, center)
              }
            }
          } else {
            box.setFromObject(mesh)
            box.getCenter(center)
            for (let i = 0; i < attr.count; i++) {
              vTemp.fromBufferAttribute(attr, i).applyMatrix4(mesh.matrixWorld)
              pushVertex(vTemp, center)
            }
          }
        }
        edges.dispose()
      })
    }

    collect(this.room, false)
    collect(this.monitor, false)
    if (total === 0) {
      byOwner.clear()
      collect(this.room, true)
      collect(this.monitor, true)
    }

    if (total === 0) return null

    const built: T.LineSegments[] = []
    for (const [owner, points] of byOwner) {
      if (!points.length) continue
      const geom = new T.BufferGeometry()
      geom.setAttribute('position', new T.Float32BufferAttribute(points, 3))
      const segments = new T.LineSegments(geom, this.lineMaterial)
      segments.name = 'hover-outline'
      segments.visible = false
      segments.renderOrder = 6
      segments.raycast = () => {}
      segments.userData.recon = 'skip'
      if (owner) {
        // Built in the world as it stands, carried into the owner's frame: it moves with it from now on.
        geom.applyMatrix4(new T.Matrix4().copy(owner.matrixWorld).invert())
        owner.add(segments)
      } else this.group.add(segments)
      built.push(segments)
    }
    this.cache.set(id, built)
    return built
  }

  /** Forgets the cached outlines, after models were swapped in or out. */
  reset(): void {
    for (const list of this.cache.values()) {
      for (const segments of list) {
        segments.removeFromParent()
        segments.geometry.dispose()
      }
    }
    this.cache.clear()
    const active = this.activeId
    this.activeId = null
    if (active) this.setHovered(active)
  }

  setHovered(id: InteractiveId | null): void {
    if (this.disposed || this.activeId === id) return
    if (this.activeId) {
      this.cache.get(this.activeId)?.forEach(segments => { segments.visible = false })
    }
    this.activeId = id
    if (!id) return
    this.getOrBuildOutline(id)?.forEach(segments => { segments.visible = true })
  }

  /**
   * Outlines a moving object (PIP), or none. The lines are children of its meshes, built once in
   * their own frames, so they walk, turn, hop and wave with it without any per-frame work.
   */
  setTracked(object: T.Object3D | null): void {
    if (this.disposed || this.tracked?.object === object) return
    this.tracked?.lines.forEach(line => { line.visible = false })
    this.tracked = null
    if (!object) return
    let lines = this.trackedCache.get(object)
    if (!lines) {
      const built: T.LineSegments[] = []
      lines = built
      object.updateWorldMatrix(true, true)
      const scale = new T.Vector3()
      const center = new T.Vector3()
      const v = new T.Vector3()
      const nudge = new T.Vector3()
      object.traverse(obj => {
        const mesh = obj as T.Mesh
        if (!mesh.isMesh || mesh.userData.hitbox) return
        const material = mesh.material as T.Material
        // The contact shadow and other see-through helpers are no part of the outline.
        if (!material || material.transparent || !material.visible) return
        const edges = new T.EdgesGeometry(mesh.geometry, 32)
        const attr = edges.attributes.position
        if (!attr || attr.count === 0) {
          edges.dispose()
          return
        }
        // 2.5 mm out from the part's middle, in its own units, so the lines sit just proud of it.
        mesh.getWorldScale(scale)
        const out = 0.0025 / Math.max(1e-6, (scale.x + scale.y + scale.z) / 3)
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
        mesh.geometry.boundingBox!.getCenter(center)
        for (let i = 0; i < attr.count; i++) {
          v.fromBufferAttribute(attr, i)
          nudge.subVectors(v, center)
          const len = nudge.length()
          if (len > 1e-6) v.addScaledVector(nudge, out / len)
          attr.setXYZ(i, v.x, v.y, v.z)
        }
        const line = new T.LineSegments(edges, this.lineMaterial)
        line.name = 'hover-outline'
        line.renderOrder = 6
        line.raycast = () => {}
        line.userData.recon = 'skip'
        line.visible = false
        mesh.add(line)
        built.push(line)
      })
      this.trackedCache.set(object, lines)
    }
    lines.forEach(line => { line.visible = true })
    this.tracked = { object, lines }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.activeId = null
    this.tracked = null
    for (const lines of this.trackedCache.values()) {
      for (const line of lines) {
        line.removeFromParent()
        line.geometry.dispose()
      }
    }
    this.trackedCache.clear()
    this.parentScene.remove(this.group)
    for (const list of this.cache.values()) {
      for (const seg of list) {
        seg.removeFromParent()
        seg.geometry.dispose()
      }
    }
    this.cache.clear()
    this.lineMaterial.dispose()
  }
}
