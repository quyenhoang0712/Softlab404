import * as T from 'three'
import type { ReconstructionStage } from '../../shared/transition'
import { perfMeasure, perfNow } from '../../shared/utils/perfMarks'

interface MeshSnapshot {
  mesh: T.Mesh
  originalMaterial: T.Material | T.Material[]
  originalVisible: boolean
  isGlass: boolean
  revealThreshold: number
}

/** An emissive material of the room, scaled during reconstruction and given back afterwards. */
interface EmissiveRecord {
  material: T.Material & { emissiveIntensity: number }
  /** The value the scene wants; re-read whenever someone else wrote the material. */
  base: number
  /** The value this controller last wrote, to notice outside writes. */
  written: number
}

/**
 * Per-object flags read from `userData` (inherited by every descendant):
 * - `recon: 'skip'`       leave the subtree out (steam, particles, effects)
 * - `reconEdges: 'bbox'`  draw the 12 edges of the subtree's bounding box instead of mesh edges
 * - `reconOrder: 0..1`    reveal order override for the subtree
 * A mesh whose material has `userData.recon === 'skip'` is left out entirely: it keeps its own
 * material and emissive intensity, gets no edges, and as an opaque surface it hides the edges behind it.
 */
type ReconUserData = {
  recon?: 'skip'
  reconEdges?: 'bbox'
  reconOrder?: number
}

export interface ReconstructionUpdateResult {
  lightScale: number
  shadowScale: number
  emissiveScale: number
  screenOpacity: number
  active: boolean
}

const EDGE_VERTEX_SHADER = /* glsl */ `
attribute float aOrder;
varying float vOrder;

void main() {
  vOrder = aOrder;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const EDGE_FRAGMENT_SHADER = /* glsl */ `
uniform float uScan;
uniform float uOpacity;
uniform vec3 uBaseColor;
uniform vec3 uLeadColor;

varying float vOrder;

void main() {
  float delta = uScan - vOrder;
  if (delta < 0.0) discard;
  float edgeFade = clamp(delta * 5.5, 0.0, 1.0);
  float scanGlow = exp(-pow(delta * 7.0, 2.0));
  vec3 col = mix(uBaseColor, uLeadColor, scanGlow * 0.72);
  gl_FragColor = vec4(col, uOpacity * edgeFade);
}
`

function isTransparentGlassMaterial(mat: T.Material | T.Material[]): boolean {
  const first = Array.isArray(mat) ? mat[0] : mat
  if (!first) return false
  if ('transmission' in first && typeof (first as T.MeshPhysicalMaterial).transmission === 'number') {
    if ((first as T.MeshPhysicalMaterial).transmission > 0.1) return true
  }
  return Boolean(first.transparent && first.opacity < 0.85)
}

function hasSkippedMaterial(mesh: T.Mesh): boolean {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  return mats.some(m => m?.userData?.recon === 'skip')
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return 1 - Math.pow(1 - c, 3)
}

function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2
}

interface EdgeEntry {
  threshold: number
  position: number
  index: number
  edges: Float32Array
}

const edgeCache = new WeakMap<T.BufferGeometry, EdgeEntry>()

/** Crease angle (degrees) of the drafted edges, and the largest mesh (vertices) that gets them. */
function edgeRules(lowTier: boolean) {
  return { threshold: lowTier ? 28 : 22, maxMeshVertices: lowTier ? 2800 : 9000 }
}

/**
 * A geometry's crease edges, in its own space, kept per geometry (and freed with it). The room is
 * rescanned each time a model lands (a dozen times while it loads), and running EdgesGeometry over
 * every piece of it each time was most of that work. An edited geometry (a new attribute version)
 * is read again.
 */
function creaseEdges(geometry: T.BufferGeometry, threshold: number): Float32Array {
  const position = (geometry.attributes.position as T.BufferAttribute | undefined)?.version ?? -1
  const index = geometry.index?.version ?? -1
  const known = edgeCache.get(geometry)
  if (known && known.threshold === threshold && known.position === position && known.index === index) return known.edges
  const built = new T.EdgesGeometry(geometry, threshold)
  // dispose() frees only GPU buffers, and this geometry never reached the GPU: its array stays readable.
  const edges = (built.attributes.position?.array as Float32Array | undefined) ?? new Float32Array(0)
  built.dispose()
  edgeCache.set(geometry, { threshold, position, index, edges })
  return edges
}

/**
 * Works out, ahead, the crease edges the reconstruction will draft for `root` (a room built while the
 * Terminal was idle), so its first scan, as the room mounts, finds them ready: one piece per step.
 */
export function* primeReconstructionEdges(root: T.Object3D, lowTier: boolean): Generator<void> {
  const { threshold, maxMeshVertices } = edgeRules(lowTier)
  const meshes: T.Mesh[] = []
  root.traverse(object => {
    const mesh = object as T.Mesh
    if (!mesh.isMesh || object.userData.recon === 'skip') return
    if ((mesh.geometry.attributes.position?.count ?? 0) <= maxMeshVertices) meshes.push(mesh)
  })
  for (const mesh of meshes) {
    creaseEdges(mesh.geometry, threshold)
    yield
  }
}

/**
 * Manages the non-destructive architectural Spatial Reconstruction transition
 * directly on the existing `room` and `monitor` Three.js object hierarchies.
 */
export class SpatialReconstructionController {
  private snapshots: MeshSnapshot[] = []
  private emissives = new Map<T.Material, EmissiveRecord>()
  private readonly clayOpaqueMat: T.MeshStandardMaterial
  private readonly clayGlassMat: T.MeshStandardMaterial
  private readonly edgeMaterial: T.ShaderMaterial
  private readonly edgeGeometry: T.BufferGeometry
  private readonly edgeMesh: T.LineSegments
  private floorGrid: T.GridHelper
  private readonly group: T.Group
  private readonly baseClayColor = new T.Color('#463C32')
  private readonly targetClayColor = new T.Color('#7C6955')
  private readonly bounds = new T.Box3()
  private readonly boundsSize = new T.Vector3(1, 1, 1)
  private gridOpacity = 0
  private emissiveScale = 1
  private disposed = false
  private restored = false

  constructor(
    private readonly parentScene: T.Scene,
    private readonly room: T.Group,
    private readonly monitor: T.Group,
    private readonly lowTier: boolean,
  ) {
    this.group = new T.Group()
    this.group.name = 'spatial-reconstruction-overlay'

    this.clayOpaqueMat = new T.MeshStandardMaterial({
      color: '#463C32',
      roughness: 0.9,
      metalness: 0.04,
      transparent: true,
      opacity: 0,
    })
    this.clayGlassMat = new T.MeshStandardMaterial({
      color: '#6E6153',
      roughness: 0.28,
      metalness: 0.06,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })

    this.edgeGeometry = new T.BufferGeometry()
    this.edgeMaterial = new T.ShaderMaterial({
      uniforms: {
        uScan: { value: 0 },
        uOpacity: { value: 0 },
        uBaseColor: { value: new T.Color('#D6C2A3') },
        uLeadColor: { value: new T.Color('#F7EFE2') },
      },
      vertexShader: EDGE_VERTEX_SHADER,
      fragmentShader: EDGE_FRAGMENT_SHADER,
      transparent: true,
      // Edges are occluded by the room (depthTest) and never occlude it (no depthWrite).
      depthTest: true,
      depthWrite: false,
    })
    this.edgeMesh = new T.LineSegments(this.edgeGeometry, this.edgeMaterial)
    this.edgeMesh.renderOrder = 5
    this.group.add(this.edgeMesh)

    this.floorGrid = this.makeGrid()
    this.scan()
    this.parentScene.add(this.group)
  }

  /**
   * Re-reads `room` and `monitor`: call it after attaching objects that loaded later
   * (a .glb model, say) so they get edges, clay and the material sweep too.
   */
  rescan(): void {
    if (this.disposed) return
    const wasRestored = this.restored
    this.restoreAllOriginals()
    this.restored = wasRestored
    this.snapshots = []
    this.scan()
  }

  /** Reveal order 0..1 of a world point inside the room bounds: height first, then the diagonal sweep. */
  private orderOf(p: T.Vector3): number {
    const { min } = this.bounds
    const size = this.boundsSize
    const height = (p.y - min.y) / size.y
    const radial = (p.x - min.x + p.z - min.z) / (size.x + size.z)
    return T.MathUtils.clamp(height * 0.55 + radial * 0.45, 0, 1)
  }

  private makeGrid(): T.GridHelper {
    const center = this.bounds.isEmpty() ? new T.Vector3() : this.bounds.getCenter(new T.Vector3())
    const span = Math.max(this.boundsSize.x, this.boundsSize.z) * 1.38
    const grid = new T.GridHelper(span, 28, '#A59277', '#5C4F41')
    grid.position.set(center.x, (this.bounds.isEmpty() ? 0 : this.bounds.min.y) + 0.004, center.z)
    const mats = Array.isArray(grid.material) ? grid.material : [grid.material]
    for (const m of mats) {
      m.transparent = true
      m.opacity = this.gridOpacity
      m.depthWrite = false
    }
    grid.visible = this.gridOpacity > 0.004
    return grid
  }

  private scan(): void {
    const scanStart = perfNow()
    const room = this.room
    const monitor = this.monitor
    room.updateWorldMatrix(true, true)
    monitor.updateWorldMatrix(true, true)

    this.bounds.makeEmpty()
    this.bounds.union(new T.Box3().setFromObject(room)).union(new T.Box3().setFromObject(monitor))
    if (this.bounds.isEmpty()) this.boundsSize.set(1, 1, 1)
    else this.bounds.getSize(this.boundsSize).max(new T.Vector3(1e-3, 1e-3, 1e-3))
    const largeDim = Math.max(this.boundsSize.x, this.boundsSize.y, this.boundsSize.z) * 0.28

    this.group.remove(this.floorGrid)
    this.floorGrid.geometry.dispose()
    for (const m of Array.isArray(this.floorGrid.material) ? this.floorGrid.material : [this.floorGrid.material]) m.dispose()
    this.floorGrid = this.makeGrid()
    this.group.add(this.floorGrid)

    const posChunks: number[] = []
    const orderChunks: number[] = []
    const box = new T.Box3()
    const center = new T.Vector3()
    const sizeVec = new T.Vector3()
    const vTemp = new T.Vector3()
    const instanceMatrix = new T.Matrix4()
    const composedMatrix = new T.Matrix4()
    const lowTier = this.lowTier
    const { threshold: edgeThresholdDeg, maxMeshVertices } = edgeRules(lowTier)
    const maxEdgeVertices = lowTier ? 44000 : 92000
    let vertexCountTotal = 0
    const seenEmissive = new Set<T.Material>()

    const pushVertex = (v: T.Vector3, order: number | undefined) => {
      posChunks.push(v.x, v.y, v.z)
      orderChunks.push(order ?? this.orderOf(v))
    }

    const pushBoxEdges = (b: T.Box3, order: number | undefined) => {
      if (b.isEmpty() || vertexCountTotal + 24 > maxEdgeVertices) return
      const { min: a, max: z } = b
      const c = [
        [a.x, a.y, a.z], [z.x, a.y, a.z], [z.x, a.y, z.z], [a.x, a.y, z.z],
        [a.x, z.y, a.z], [z.x, z.y, a.z], [z.x, z.y, z.z], [a.x, z.y, z.z],
      ]
      const pairs = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7]
      for (const i of pairs) pushVertex(vTemp.set(c[i][0], c[i][1], c[i][2]), order)
      vertexCountTotal += pairs.length
    }

    const recordEmissive = (mat: T.Material | T.Material[]) => {
      for (const m of Array.isArray(mat) ? mat : [mat]) {
        if (seenEmissive.has(m)) continue
        seenEmissive.add(m)
        if (m.userData?.recon === 'skip') continue
        const em = m as T.Material & { emissive?: T.Color; emissiveIntensity?: number }
        if (!em.emissive || typeof em.emissiveIntensity !== 'number') continue
        if (em.emissive.r + em.emissive.g + em.emissive.b <= 0) continue
        const known = this.emissives.get(m)
        // Keep the scene's base value when rescanning mid-transition.
        if (known) continue
        this.emissives.set(m, {
          material: em as EmissiveRecord['material'],
          base: em.emissiveIntensity,
          written: em.emissiveIntensity,
        })
      }
    }

    const visitMesh = (mesh: T.Mesh, order: number | undefined, boxEdges: boolean) => {
      box.setFromObject(mesh)
      box.getCenter(center)
      box.getSize(sizeVec)

      const maxDim = Math.max(sizeVec.x, sizeVec.y, sizeVec.z)
      const sizeBias = maxDim > largeDim ? -0.18 : 0.06
      const revealThreshold = T.MathUtils.clamp(order ?? this.orderOf(center) * 0.9 + sizeBias, 0.02, 0.94)

      this.snapshots.push({
        mesh,
        originalMaterial: mesh.material,
        originalVisible: mesh.visible,
        isGlass: isTransparentGlassMaterial(mesh.material),
        revealThreshold,
      })
      recordEmissive(mesh.material)

      // Crisp structural silhouette edges, batched into one LineSegments buffer.
      if (boxEdges || vertexCountTotal >= maxEdgeVertices) return
      const triVerts = mesh.geometry.attributes.position?.count ?? 0
      if (triVerts > maxMeshVertices) return
      if (lowTier && maxDim < 0.06) return

      const edges = creaseEdges(mesh.geometry, edgeThresholdDeg)
      const edgeCount = edges.length / 3
      if (edgeCount > 0) {
        const isInstanced = 'isInstancedMesh' in mesh && Boolean((mesh as T.InstancedMesh).isInstancedMesh)
        const copies = isInstanced ? Math.min((mesh as T.InstancedMesh).count, 40) : 1
        for (let k = 0; k < copies && vertexCountTotal < maxEdgeVertices; k++) {
          if (isInstanced) {
            ;(mesh as T.InstancedMesh).getMatrixAt(k, instanceMatrix)
            composedMatrix.multiplyMatrices(mesh.matrixWorld, instanceMatrix)
          } else {
            composedMatrix.copy(mesh.matrixWorld)
          }
          for (let i = 0; i < edgeCount; i++) {
            pushVertex(vTemp.fromArray(edges, i * 3).applyMatrix4(composedMatrix), order)
          }
          vertexCountTotal += edgeCount
        }
      }
    }

    const visit = (obj: T.Object3D, order: number | undefined, boxEdges: boolean) => {
      const data = obj.userData as ReconUserData
      if (data.recon === 'skip') return
      if (typeof data.reconOrder === 'number') order = T.MathUtils.clamp(data.reconOrder, 0, 1)
      if (data.reconEdges === 'bbox' && !boxEdges) {
        pushBoxEdges(box.setFromObject(obj), order)
        boxEdges = true
      }
      if ('isMesh' in obj && (obj as T.Mesh).isMesh && !hasSkippedMaterial(obj as T.Mesh)) visitMesh(obj as T.Mesh, order, boxEdges)
      for (const child of obj.children) visit(child, order, boxEdges)
    }

    visit(room, undefined, false)
    visit(monitor, undefined, false)

    // Forget emissive materials that left the scene.
    for (const m of this.emissives.keys()) if (!seenEmissive.has(m)) this.emissives.delete(m)

    this.edgeGeometry.setAttribute('position', new T.Float32BufferAttribute(posChunks, 3))
    this.edgeGeometry.setAttribute('aOrder', new T.Float32BufferAttribute(orderChunks, 1))
    this.edgeGeometry.computeBoundingSphere()
    perfMeasure('recon-scan', scanStart)
  }

  /** Scales every emissive material of the room, re-reading values the scene wrote meanwhile. */
  private applyEmissive(scale: number): void {
    this.emissiveScale = scale
    for (const rec of this.emissives.values()) {
      const current = rec.material.emissiveIntensity
      if (current !== rec.written) rec.base = current
      const next = rec.base * scale
      rec.material.emissiveIntensity = next
      rec.written = next
    }
  }

  /**
   * Starts compiling, ahead, every program the sweep will draw with: each mesh in its own material
   * (the materials stage swaps them back one by one) and in clay. `compile` is called once per set,
   * with the meshes wearing it, and must read them at once (renderer.compile does); what each mesh
   * wears is given back right after. The two sets are a task apart, so neither makes a long one.
   */
  async precompile(compile: () => void): Promise<void> {
    const sets = [
      () => this.snapshots.forEach(snap => { snap.mesh.material = snap.originalMaterial }),
      () => this.setAllToClay(),
    ]
    for (const [i, wear] of sets.entries()) {
      if (this.disposed) return
      if (i > 0) await new Promise(resolve => setTimeout(resolve, 0))
      const worn = this.snapshots.map(snap => snap.mesh.material)
      try {
        wear()
        compile()
      } finally {
        this.snapshots.forEach((snap, k) => {
          snap.mesh.material = worn[k]
        })
      }
    }
  }

  private setAllToClay(): void {
    for (const snap of this.snapshots) {
      snap.mesh.material = snap.isGlass ? this.clayGlassMat : this.clayOpaqueMat
    }
  }

  restoreAllOriginals(): void {
    if (this.restored) return
    this.restored = true
    for (const snap of this.snapshots) {
      snap.mesh.material = snap.originalMaterial
      snap.mesh.visible = snap.originalVisible
    }
    if (this.emissiveScale !== 1) this.applyEmissive(1)
  }

  update(stage: ReconstructionStage, stageProgress01: number): ReconstructionUpdateResult {
    this.group.visible = true
    const result = this.step(stage, stageProgress01)
    this.edgeMesh.visible = this.edgeMaterial.uniforms.uOpacity.value > 0.004
    if (!this.disposed) this.applyEmissive(result.emissiveScale)
    return result
  }

  private step(stage: ReconstructionStage, stageProgress01: number): ReconstructionUpdateResult {
    if (this.disposed || stage === 'active') {
      this.restoreAllOriginals()
      this.group.visible = false
      return { lightScale: 1, shadowScale: 1, emissiveScale: 1, screenOpacity: 1, active: true }
    }

    if (stage === 'hidden') {
      this.setAllToClay()
      this.clayOpaqueMat.opacity = 0
      this.clayGlassMat.opacity = 0
      this.edgeMaterial.uniforms.uScan.value = 0
      this.edgeMaterial.uniforms.uOpacity.value = 0
      this.setGridOpacity(0)
      return { lightScale: 0.28, shadowScale: 0, emissiveScale: 0, screenOpacity: 0, active: false }
    }

    const u = Math.max(0, Math.min(1, stageProgress01))

    if (stage === 'wireframe') {
      this.restored = false
      this.setAllToClay()
      const scan = 0.14 + easeOutCubic(u) * 1.06
      const edgeAlpha = Math.min(0.92, easeOutCubic(u * 2.4) * 0.92)
      const gridAlpha = Math.min(0.48, easeOutCubic(u * 2.8) * 0.48)
      const clayFade = u > 0.28 ? easeInOutQuad((u - 0.28) / 0.72) * 0.96 : 0

      this.edgeMaterial.uniforms.uScan.value = scan
      this.edgeMaterial.uniforms.uOpacity.value = edgeAlpha
      this.setGridOpacity(gridAlpha)
      this.clayOpaqueMat.opacity = clayFade
      this.clayOpaqueMat.color.set('#52463A')
      this.clayGlassMat.opacity = clayFade * 0.3

      return { lightScale: 0.44, shadowScale: 0, emissiveScale: 0, screenOpacity: 0, active: false }
    }

    if (stage === 'materials') {
      this.restored = false
      const sweep = easeInOutQuad(u)
      this.clayOpaqueMat.opacity = 1
      this.clayGlassMat.opacity = 0.34
      // Warm clay tone slightly ahead of material swap for seamless blending
      this.clayOpaqueMat.color.copy(this.baseClayColor).lerp(this.targetClayColor, sweep)

      for (const snap of this.snapshots) {
        if (sweep >= snap.revealThreshold) {
          snap.mesh.material = snap.originalMaterial
        } else {
          snap.mesh.material = snap.isGlass ? this.clayGlassMat : this.clayOpaqueMat
        }
      }

      this.edgeMaterial.uniforms.uScan.value = 1.2
      this.edgeMaterial.uniforms.uOpacity.value = T.MathUtils.lerp(0.82, 0.24, sweep)
      this.setGridOpacity(T.MathUtils.lerp(0.38, 0.2, sweep))

      return {
        lightScale: T.MathUtils.lerp(0.38, 0.62, sweep),
        shadowScale: sweep * 0.25,
        emissiveScale: sweep * 0.35,
        screenOpacity: sweep > 0.6 ? (sweep - 0.6) / 0.4 : 0,
        active: false,
      }
    }

    // stage === 'lighting'
    this.restoreAllOriginals()
    const cal = easeOutCubic(u)
    this.edgeMaterial.uniforms.uScan.value = 1.2
    this.edgeMaterial.uniforms.uOpacity.value = T.MathUtils.lerp(0.24, 0, cal)
    this.setGridOpacity(T.MathUtils.lerp(0.2, 0, cal))

    return {
      lightScale: T.MathUtils.lerp(0.62, 1.0, cal),
      shadowScale: T.MathUtils.lerp(0.25, 1.0, cal),
      emissiveScale: T.MathUtils.lerp(0.35, 1.0, cal),
      screenOpacity: 1,
      active: false,
    }
  }

  private setGridOpacity(opacity: number): void {
    this.gridOpacity = opacity
    const mats = Array.isArray(this.floorGrid.material)
      ? this.floorGrid.material
      : [this.floorGrid.material]
    for (const m of mats) {
      m.opacity = opacity
    }
    this.floorGrid.visible = opacity > 0.004
  }

  dispose(): void {
    if (this.disposed) return
    this.restoreAllOriginals()
    this.disposed = true
    this.parentScene.remove(this.group)
    this.edgeGeometry.dispose()
    this.edgeMaterial.dispose()
    this.clayOpaqueMat.dispose()
    this.clayGlassMat.dispose()
    this.floorGrid.geometry.dispose()
    const mats = Array.isArray(this.floorGrid.material)
      ? this.floorGrid.material
      : [this.floorGrid.material]
    for (const m of mats) m.dispose()
  }
}
