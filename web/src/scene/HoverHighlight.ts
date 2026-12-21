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

/**
 * Non-destructive subtle architectural outline highlight shown ONLY for the
 * currently hovered interactive 3D object. Nothing is visible in the default state.
 */
export class HoverHighlightController {
  private readonly group = new T.Group()
  private readonly cache = new Map<InteractiveId, T.LineSegments>()
  private readonly lineMaterial: T.LineBasicMaterial
  private activeId: InteractiveId | null = null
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

  private getOrBuildOutline(id: InteractiveId): T.LineSegments | null {
    const cached = this.cache.get(id)
    if (cached) return cached

    this.room.updateWorldMatrix(true, true)
    this.monitor.updateWorldMatrix(true, true)

    const positions: number[] = []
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
    }

    // Only what is shown: a procedural stand-in hidden behind a .glb model keeps its tag but gets no outline.
    const collect = (root: T.Group) => {
      root.traverseVisible(obj => {
        if (positions.length / 3 >= maxVerts) return
        if (!('isMesh' in obj && (obj as T.Mesh).isMesh)) return
        const mesh = obj as T.Mesh
        if (findTaggedRootId(mesh) !== id) return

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
            for (let k = 0; k < count && positions.length / 3 < maxVerts; k++) {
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

    collect(this.room)
    collect(this.monitor)

    if (positions.length === 0) return null

    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    const segments = new T.LineSegments(geom, this.lineMaterial)
    segments.visible = false
    segments.renderOrder = 6
    segments.raycast = () => {}
    this.cache.set(id, segments)
    this.group.add(segments)
    return segments
  }

  /** Forgets the cached outlines, after models were swapped in or out. */
  reset(): void {
    for (const segments of this.cache.values()) {
      segments.removeFromParent()
      segments.geometry.dispose()
    }
    this.cache.clear()
    const active = this.activeId
    this.activeId = null
    if (active) this.setHovered(active)
  }

  setHovered(id: InteractiveId | null): void {
    if (this.disposed || this.activeId === id) return
    if (this.activeId) {
      const prev = this.cache.get(this.activeId)
      if (prev) prev.visible = false
    }
    this.activeId = id
    if (!id) return
    const next = this.getOrBuildOutline(id)
    if (next) next.visible = true
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.activeId = null
    this.parentScene.remove(this.group)
    for (const seg of this.cache.values()) {
      seg.geometry.dispose()
    }
    this.cache.clear()
    this.lineMaterial.dispose()
  }
}
