import * as T from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { perfMeasure, perfNow } from '../../../shared/utils/perfMarks'
import { disposeModel } from '../geometry'

/** The room's palette, for light overrides that pull a bought model into the Japandi look. */
export const japandi = {
  walnut: '#6f4a32',
  ivory: '#f5f2eb',
  cream: '#e6dac4',
  beige: '#d4c3a5',
  charcoal: '#33353a',
  black: '#1d1d1f',
  olive: '#5e6a45',
} as const

/** A light material override. It applies to every material unless `match` narrows it. */
interface MaterialOverride {
  /** Tested against the material name and the mesh name. */
  match?: RegExp
  color?: T.ColorRepresentation
  roughness?: number
  metalness?: number
  /** A glow of its own (a bulb), independent of the scene's lights. */
  emissive?: T.ColorRepresentation
  emissiveIntensity?: number
  /** Drop the base-colour texture so `color` reads flat; normal and roughness maps stay. */
  flat?: boolean
  /**
   * Solid, whatever the file says. Some models mark an opaque material BLEND (alpha 1): drawn as
   * see-through it writes no depth, so its far parts paint over its near ones in one mesh (a
   * chair's gas lift and star base through its seat).
   */
  opaque?: boolean
  /**
   * Two tones by height, for a model built as one mesh with one material (a chair, say):
   * vertices below `below` (0 at the model's floor, 1 at its top) take `low`, the rest `high`.
   * With `byPart`, each connected part takes one tone, by the height of its middle, so a part
   * that crosses the line (a chair's gas lift, its lever) is never painted half and half.
   */
  split?: { below: number; low: T.ColorRepresentation; high: T.ColorRepresentation; byPart?: boolean }
  /**
   * Repaints the base-colour texture pixel by pixel, for a model whose parts share one atlas (a
   * casing, a cord and a steel tip in one texture): sRGB 0–255 in; out, a colour (left out, the
   * pixel keeps its own) and that pixel's roughness and metalness, which replace the model's maps.
   */
  recolor?: (r: number, g: number, b: number) => Paint
}

export interface Paint {
  color?: readonly [number, number, number]
  roughness: number
  metalness: number
}

export interface GlbPropSpec {
  url: string
  /** Keep only this node (by name) and what hangs from it. */
  pick?: string
  /** Turns the source so its front faces +z, before it is measured. */
  rotation?: [number, number, number]
  /**
   * Target size in metres. Axes left out are free; the smallest ratio wins, so the prop fits
   * inside the box given and keeps its proportions.
   */
  fit: { x?: number; y?: number; z?: number }
  /** Measure `fit` on the nodes whose names match (a monitor's screen) instead of the whole prop. */
  fitNode?: RegExp
  /** Nodes to leave out (a dust cover), by name. */
  hide?: RegExp
  materials?: MaterialOverride[]
  /**
   * Merge meshes that share a material into one, so a prop of a hundred parts costs a handful of
   * draw calls. Nodes whose names match `except` stay separate (a part that turns, say). With
   * `parts`, the nodes each pattern names are merged on their own, into a group of that name under
   * the model (a robot arm's turret and boom, so each can turn while its base stays put).
   */
  merge?: boolean | { except?: RegExp; parts?: Record<string, RegExp> }
  /** Textures are scaled down to this many pixels on a side: a prop on a shelf never needs 4K. */
  maxTexture?: number
}

export interface GlbProp {
  /** Metres, front +z, its origin at the centre of the footprint on the floor of the model. */
  object: T.Group
  /** The source scene inside `object`, in its own units: things attached here move with it. */
  source: T.Object3D
  /** Size of the fitted prop in metres. */
  size: T.Vector3
  /** The box, in `object` space, of the nodes whose names match. */
  boxOf(match: RegExp): T.Box3 | null
  /** Frees geometry, materials and textures. */
  dispose(): void
}

function names(mesh: T.Mesh, material: T.Material) {
  return `${material.name} ${mesh.name} ${mesh.parent?.name ?? ''}`
}

function materialsOf(mesh: T.Mesh) {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material]
}

/** Draws every texture larger than `max` into a smaller canvas and lets the big image go. */
function shrinkTextures(root: T.Object3D, max: number) {
  const seen = new Set<T.Texture>()
  root.traverse(object => {
    const mesh = object as T.Mesh
    if (!mesh.isMesh) return
    for (const material of materialsOf(mesh)) {
      for (const value of Object.values(material)) {
        if (!(value instanceof T.Texture) || seen.has(value)) continue
        seen.add(value)
        const image = value.image as (CanvasImageSource & { width: number; height: number; close?: () => void }) | undefined
        if (!image?.width || Math.max(image.width, image.height) <= max) continue
        const k = max / Math.max(image.width, image.height)
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.width * k))
        canvas.height = Math.max(1, Math.round(image.height * k))
        canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
        image.close?.()
        value.image = canvas
        value.needsUpdate = true
      }
    }
  })
}

/**
 * Draws the material's base-colour texture into a canvas of at most `size` pixels a side, repaints
 * it with `recolor`, and builds a matching roughness (green) and metalness (blue) map from the same
 * pass. New sources, so the cached original the other props share is left as it was.
 */
function repaint(material: T.MeshStandardMaterial, recolor: NonNullable<MaterialOverride['recolor']>, size = 1024) {
  const map = material.map
  const image = map?.image as (CanvasImageSource & { width: number; height: number }) | undefined
  if (!map || !image?.width) return
  const k = Math.min(1, size / Math.max(image.width, image.height))
  const width = Math.max(1, Math.round(image.width * k)), height = Math.max(1, Math.round(image.height * k))
  const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h })
  const colorCanvas = canvas(width, height), surfaceCanvas = canvas(width, height)
  const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true })
  const surfaceCtx = surfaceCanvas.getContext('2d')
  if (!colorCtx || !surfaceCtx) return
  colorCtx.drawImage(image, 0, 0, width, height)
  const pixels = colorCtx.getImageData(0, 0, width, height)
  const surface = surfaceCtx.createImageData(width, height)
  const c = pixels.data, s = surface.data
  for (let i = 0; i < c.length; i += 4) {
    const paint = recolor(c[i], c[i + 1], c[i + 2])
    if (paint.color) [c[i], c[i + 1], c[i + 2]] = paint.color
    s[i] = 255
    s[i + 1] = Math.round(paint.roughness * 255)
    s[i + 2] = Math.round(paint.metalness * 255)
    s[i + 3] = 255
  }
  colorCtx.putImageData(pixels, 0, 0)
  surfaceCtx.putImageData(surface, 0, 0)
  const colorMap = map.clone()
  colorMap.source = new T.Source(colorCanvas)
  colorMap.needsUpdate = true
  const surfaceMap = map.clone()
  surfaceMap.source = new T.Source(surfaceCanvas)
  surfaceMap.colorSpace = T.NoColorSpace
  surfaceMap.needsUpdate = true
  material.map = colorMap
  material.roughnessMap = surfaceMap
  material.metalnessMap = surfaceMap
  material.roughness = 1
  material.metalness = 1
}

function applyOverrides(root: T.Object3D, overrides: MaterialOverride[], floor: number, height: number) {
  // One clone per original material and set of rules: meshes that share both share the clone.
  const cloned = new Map<string, T.Material>()
  const point = new T.Vector3()
  root.traverse(object => {
    const mesh = object as T.Mesh
    if (!mesh.isMesh) return
    const list = materialsOf(mesh).map(original => {
      const rules = overrides.filter(rule => !rule.match || rule.match.test(names(mesh, original)))
      if (!rules.length) return original
      // Clones are shared by the meshes that shared the original and match the same rules, so the
      // draw calls stay merged; a mesh with rules of its own (a cord, say) gets its own clone.
      const key = `${original.uuid}:${rules.map(rule => overrides.indexOf(rule)).join(',')}`
      let material = cloned.get(key) as T.MeshStandardMaterial | undefined
      if (!material) {
        material = (original as T.MeshStandardMaterial).clone()
        cloned.set(key, material)
        for (const rule of rules) {
          if (rule.recolor) repaint(material, rule.recolor)
          if (rule.flat && material.map) material.map = null
          if (rule.opaque) {
            material.transparent = false
            material.opacity = 1
            material.depthWrite = true
            material.alphaTest = 0
          }
          if (rule.color !== undefined) material.color.set(rule.color)
          if (rule.roughness !== undefined) material.roughness = rule.roughness
          if (rule.metalness !== undefined) material.metalness = rule.metalness
          if (rule.emissive !== undefined) material.emissive.set(rule.emissive)
          if (rule.emissiveIntensity !== undefined) material.emissiveIntensity = rule.emissiveIntensity
          if (rule.split) {
            material.vertexColors = true
            material.color.set('#ffffff')
          }
        }
        material.needsUpdate = true
      }
      const split = rules.find(rule => rule.split)?.split
      if (split) {
        // Paint the two tones into vertex colours, by each vertex's height in the turned model, on
        // a geometry of this prop's own: the parsed one is shared through the cache.
        mesh.geometry = mesh.geometry.clone()
        const position = mesh.geometry.attributes.position
        const colors = new Float32Array(position.count * 3)
        const low = new T.Color(split.low), high = new T.Color(split.high)
        const heights = new Float32Array(position.count)
        for (let i = 0; i < position.count; i++) heights[i] = (point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).y - floor) / height
        const part = split.byPart ? connectedParts(mesh.geometry) : null
        const middle = new Map<number, number>()
        if (part) {
          const span = new Map<number, [number, number]>()
          part.forEach((p, i) => {
            const [lo, hi] = span.get(p) ?? [Infinity, -Infinity]
            span.set(p, [Math.min(lo, heights[i]), Math.max(hi, heights[i])])
          })
          for (const [p, [lo, hi]] of span) middle.set(p, (lo + hi) / 2)
        }
        for (let i = 0; i < position.count; i++) {
          const c = (part ? middle.get(part[i])! : heights[i]) < split.below ? low : high
          colors.set([c.r, c.g, c.b], i * 3)
        }
        mesh.geometry.setAttribute('color', new T.BufferAttribute(colors, 3))
      }
      return material
    })
    mesh.material = Array.isArray(mesh.material) ? list : list[0]
  })
}

/**
 * Which connected part each vertex belongs to: vertices joined by a triangle, or at the same spot
 * (a part is often split along its UV seams), are one part.
 */
export function connectedParts(geometry: T.BufferGeometry): Int32Array {
  const position = geometry.attributes.position
  const parent = new Int32Array(position.count).map((_, i) => i)
  const find = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  const join = (a: number, b: number) => {
    a = find(a)
    b = find(b)
    if (a !== b) parent[a] = b
  }
  const seen = new Map<string, number>()
  for (let i = 0; i < position.count; i++) {
    const key = `${Math.round(position.getX(i) * 1e5)},${Math.round(position.getY(i) * 1e5)},${Math.round(position.getZ(i) * 1e5)}`
    const other = seen.get(key)
    if (other === undefined) seen.set(key, i)
    else join(i, other)
  }
  const index = geometry.index
  const count = index ? index.count : position.count
  for (let t = 0; t + 2 < count; t += 3) {
    const [a, b, c] = index ? [index.getX(t), index.getX(t + 1), index.getX(t + 2)] : [t, t + 1, t + 2]
    join(a, b)
    join(a, c)
  }
  for (let i = 0; i < parent.length; i++) parent[i] = find(i)
  return parent
}

/**
 * Gives the prop its own copy of every material it still shares with the cached file, so props
 * made from one file (two speakers, two lamps) never change or free each other's materials.
 */
function ownMaterials(root: T.Object3D, shared: Set<T.Material>) {
  const copies = new Map<T.Material, T.Material>()
  const own = (material: T.Material) => {
    if (!shared.has(material)) return material
    let copy = copies.get(material)
    if (!copy) copies.set(material, copy = material.clone())
    return copy
  }
  root.traverse(object => {
    const mesh = object as T.Mesh
    if (!mesh.isMesh) return
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material)
  })
}

/**
 * Merges the static meshes of `root` per material, in the space of `root`; the meshes of each of
 * `parts` per material too, into a group of the part's name (every one of them moved there, merged
 * or not, so the group holds the whole part).
 */
function mergeByMaterial(root: T.Object3D, except: RegExp | undefined, shared: Set<T.BufferGeometry>, parts: Record<string, RegExp> = {}) {
  root.updateMatrixWorld(true)
  const inverse = root.matrixWorld.clone().invert()
  const groups = new Map<string, { material: T.Material; part: string | null; meshes: T.Mesh[] }>()
  const named = (object: T.Object3D, test: (name: string) => boolean) => {
    for (let o: T.Object3D | null = object; o && o !== root; o = o.parent) if (test(o.name)) return true
    return false
  }
  const partOf = (mesh: T.Mesh) => Object.keys(parts).find(name => named(mesh, n => parts[name].test(n))) ?? null
  root.traverse(object => {
    const mesh = object as T.Mesh
    if (!mesh.isMesh || Array.isArray(mesh.material) || (mesh as T.SkinnedMesh).isSkinnedMesh) return
    if (mesh.morphTargetInfluences?.length || named(mesh, n => Boolean(except?.test(n)))) return
    const part = partOf(mesh)
    const key = `${part ?? ''}:${mesh.material.uuid}`
    const entry = groups.get(key) ?? { material: mesh.material, part, meshes: [] }
    entry.meshes.push(mesh)
    groups.set(key, entry)
  })
  const holders = new Map<string, T.Group>()
  const holder = (part: string | null) => {
    if (part === null) return root
    let group = holders.get(part)
    if (!group) {
      group = new T.Group()
      group.name = part
      root.add(group)
      holders.set(part, group)
    }
    return group
  }
  for (const { material, part, meshes } of groups.values()) {
    const into = holder(part)
    if (meshes.length < 2) {
      if (part !== null) into.attach(meshes[0])
      continue
    }
    // Indexed parts stay indexed (a non-indexed copy of a dense car body triples its vertices).
    const indexed = meshes.every(mesh => mesh.geometry.index)
    const geometries = meshes.map(mesh => {
      const g = indexed || !mesh.geometry.index ? mesh.geometry.clone() : mesh.geometry.toNonIndexed()
      return g.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld))
    })
    // Parts that disagree on their attributes (one has uv2, say) are left as they were.
    const keys = (g: T.BufferGeometry) => Object.keys(g.attributes).sort().join()
    const merged = geometries.every(g => keys(g) === keys(geometries[0])) ? mergeGeometries(geometries) : null
    geometries.forEach(g => g.dispose())
    if (!merged) {
      if (part !== null) meshes.forEach(m => into.attach(m))
      continue
    }
    const mesh = new T.Mesh(merged, material)
    mesh.name = `${material.name}_merged`
    into.add(mesh)
    for (const part of meshes) {
      part.removeFromParent()
      if (!shared.has(part.geometry)) part.geometry.dispose()
    }
  }
}

/** What the cached file owns: the parts every prop made from it shares and must not free. */
interface SharedParts {
  geometries: Set<T.BufferGeometry>
  materials: Set<T.Material>
  textures: Set<T.Texture>
}

function partsOf(root: T.Object3D): SharedParts {
  const parts: SharedParts = { geometries: new Set(), materials: new Set(), textures: new Set() }
  root.traverse(object => {
    const mesh = object as T.Mesh
    if (!mesh.isMesh) return
    parts.geometries.add(mesh.geometry)
    for (const material of materialsOf(mesh)) {
      parts.materials.add(material)
      for (const value of Object.values(material)) if (value instanceof T.Texture) parts.textures.add(value)
    }
  })
  return parts
}

/** Frees what the prop owns: its materials, merged or repainted copies; never the cached file's parts. */
function disposeOwned(root: T.Object3D, shared: SharedParts) {
  const geometries = new Set<T.BufferGeometry>(), materials = new Set<T.Material>(), textures = new Set<T.Texture>()
  root.traverse(object => {
    const mesh = object as T.Mesh
    if (!mesh.isMesh) return
    if (!shared.geometries.has(mesh.geometry)) geometries.add(mesh.geometry)
    for (const material of materialsOf(mesh)) {
      if (shared.materials.has(material)) continue
      materials.add(material)
      for (const value of Object.values(material)) if (value instanceof T.Texture && !shared.textures.has(value)) textures.add(value)
    }
  })
  geometries.forEach(g => g.dispose())
  materials.forEach(m => m.dispose())
  textures.forEach(t => t.dispose())
}

const MB = 1024 * 1024

/**
 * Meshopt-compressed files keep vertices as normalised integers, often interleaved, with the scale
 * on the node. Fitting a prop merges, moves and repaints vertices as floats (a normalised integer
 * moved out of [-1, 1] would clamp), so every such attribute is turned back into plain floats once,
 * right after the file is read. The download stays small; only memory goes back to float size.
 */
export function dequantize(root: T.Object3D) {
  const seen = new Set<T.BufferGeometry>()
  const get = ['getX', 'getY', 'getZ', 'getW'] as const
  root.traverse(object => {
    const mesh = object as T.Mesh
    if (!mesh.isMesh || seen.has(mesh.geometry)) return
    const geometry = mesh.geometry
    seen.add(geometry)
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const a = attribute as T.BufferAttribute | T.InterleavedBufferAttribute
      const interleaved = (a as T.InterleavedBufferAttribute).isInterleavedBufferAttribute === true
      if (!interleaved && a.array instanceof Float32Array && !a.normalized) continue
      const { count, itemSize } = a
      const out = new Float32Array(count * itemSize)
      for (let i = 0; i < count; i++) for (let k = 0; k < itemSize; k++) out[i * itemSize + k] = a[get[k]](i)
      geometry.setAttribute(name, new T.BufferAttribute(out, itemSize))
    }
  })
}

export function fileName(url: string) {
  return decodeURI(url.split('/').pop() ?? url)
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function isAbort(error: unknown) {
  return (error as { name?: string })?.name === 'AbortError'
}

/** Logs a model that could not be shown, once, in one greppable line. */
export function reportGlbError(url: string, error: unknown) {
  if (isAbort(error)) return
  console.error(`[GLB Load Error] ${decodeURI(url)}: ${message(error)}`)
}

/**
 * Loads one .glb prop, turned front +z, scaled into `fit` and stood on its own footprint, ready
 * to set on a floor, desk top or shelf. Every mesh casts and takes shadows, nothing is pickable
 * (the caller adds a proxy if the prop is interactive), and the reconstruction drafts the prop as
 * one box. Never throws: a file that is missing, not a model, or breaks while it is fitted is
 * logged as `[GLB Load Error] <url>: <message>` and resolves to null, so the caller keeps its
 * built-in piece and the room opens all the same.
 */
export async function loadGlbProp(spec: GlbPropSpec, source: GlbSource): Promise<GlbProp | null> {
  let object: T.Group | null = null
  let shared: SharedParts | null = null
  try {
    const gltf = await source.load(spec.url)
    const fitStart = perfNow()
    shared = source.sharedParts(spec.url)
    // The parsed file is cached per URL and shared by every prop made from it (two desk lamps, two
    // speakers), so each prop works on its own deep copy. Handing out `gltf.scene` itself would let
    // the second prop re-parent it and leave the first one empty. Geometries and textures stay
    // shared and are freed with the cache; every material is the prop's own (ownMaterials).
    let model: T.Object3D
    if (spec.pick) {
      gltf.scene.updateMatrixWorld(true)
      const node = gltf.scene.getObjectByName(spec.pick)
      if (!node) throw new Error(`node "${spec.pick}" not found`)
      // A picked node keeps the transforms of the nodes above it.
      model = node.clone(true)
      model.matrix.copy(node.matrixWorld)
      model.matrix.decompose(model.position, model.quaternion, model.scale)
    } else {
      model = gltf.scene.clone(true)
    }
    if (spec.hide) {
      const hidden: T.Object3D[] = []
      model.traverse(o => { if (o !== model && spec.hide!.test(o.name)) hidden.push(o) })
      // Only taken out: what they hold belongs to the cached file.
      for (const o of hidden) o.removeFromParent()
    }

    object = new T.Group()
    const inner = new T.Group()
    const orient = new T.Group()
    orient.rotation.set(...(spec.rotation ?? [0, 0, 0]))
    orient.add(model)
    inner.add(orient)
    object.add(inner)
    object.updateMatrixWorld(true)

    const whole = new T.Box3().setFromObject(orient)
    if (whole.isEmpty()) throw new Error('the file has no geometry')
    if (spec.materials?.length) applyOverrides(model, spec.materials, whole.min.y, whole.max.y - whole.min.y)
    ownMaterials(model, shared.materials)
    if (spec.merge) {
      const { except, parts } = spec.merge === true ? {} : spec.merge
      mergeByMaterial(model, except, shared.geometries, parts)
    }
    shrinkTextures(model, spec.maxTexture ?? 1024)

    const boxOfIn = (root: T.Object3D, match: RegExp) => {
      root.updateMatrixWorld(true)
      const box = new T.Box3()
      root.traverse(o => { if (match.test(o.name)) box.expandByObject(o) })
      return box.isEmpty() ? null : box
    }
    const ref = spec.fitNode ? boxOfIn(orient, spec.fitNode) ?? whole : whole
    const refSize = ref.getSize(new T.Vector3())
    const ratios = (['x', 'y', 'z'] as const)
      .filter(axis => spec.fit[axis] !== undefined && refSize[axis] > 0)
      .map(axis => spec.fit[axis]! / refSize[axis])
    const scale = ratios.length ? Math.min(...ratios) : 1
    const center = whole.getCenter(new T.Vector3())
    inner.scale.setScalar(scale)
    inner.position.set(-center.x * scale, -whole.min.y * scale, -center.z * scale)

    object.traverse(o => {
      const mesh = o as T.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.raycast = () => {}
    })
    object.userData.reconEdges = 'bbox'
    object.name = spec.url

    const root = object, parts = shared
    perfMeasure(`glb-fit ${fileName(spec.url)}`, fitStart)
    return {
      object: root,
      source: model,
      size: whole.getSize(new T.Vector3()).multiplyScalar(scale),
      boxOf: match => {
        root.updateMatrixWorld(true)
        const box = boxOfIn(root, match)
        return box ? box.applyMatrix4(root.matrixWorld.clone().invert()) : null
      },
      dispose: () => {
        root.removeFromParent()
        disposeOwned(root, parts)
      },
    }
  } catch (error) {
    reportGlbError(spec.url, error)
    if (object && shared) disposeOwned(object, shared)
    return null
  }
}

/** Downloads and parses .glb files, once per URL, for every prop of one room. */
export interface GlbSource {
  /** The parsed file. Rejects with a message that says what went wrong (status, HTML, not a GLB). */
  load(url: string): Promise<GLTF>
  /** What a loaded file owns and shares with every prop made from it. */
  sharedParts(url: string): SharedParts
  /** Aborts downloads still running and frees every file read so far: when the room goes. */
  dispose(): void
}

type Fetch = (url: string, init: { signal: AbortSignal }) => Promise<Response>

/**
 * One GLTFLoader per room; a file asked for twice (two speakers from one pair) is read once.
 * The file is fetched here rather than by the loader, so a bad answer gets a plain reason: a
 * missing file on a host whose SPA fallback answers every path with index.html (status 200,
 * text/html) would otherwise surface as a cryptic JSON parse error.
 */
export function glbSource(fetchFile: Fetch = (url, init) => fetch(url, init)): GlbSource {
  const loader = new GLTFLoader()
  // Meshopt-compressed files decode in plain JS, with nothing extra to host.
  loader.setMeshoptDecoder(MeshoptDecoder)
  const abort = new AbortController()
  const files = new Map<string, Promise<GLTF>>()
  const parts = new Map<string, SharedParts>()
  const warnedHeavy = new Set<string>()

  async function read(url: string): Promise<GLTF> {
    const fetchStart = perfNow()
    const response = await fetchFile(url, { signal: abort.signal })
    if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`.trim())
    const type = response.headers.get('content-type') ?? ''
    if (type.includes('text/html')) {
      throw new Error('the server answered with an HTML page, not the model: the file is missing from this deploy (SPA fallback)')
    }
    const buffer = await response.arrayBuffer()
    const magic = new TextDecoder().decode(new Uint8Array(buffer, 0, Math.min(4, buffer.byteLength)))
    if (magic !== 'glTF') throw new Error(`not a binary glTF file (starts with "${magic.replace(/[^\x20-\x7e]/g, '?')}")`)
    if (import.meta.env?.DEV && buffer.byteLength > 3 * MB && !warnedHeavy.has(url)) {
      warnedHeavy.add(url)
      console.warn(`[GLB Size] ${decodeURI(url)}: ${(buffer.byteLength / MB).toFixed(1)} MB (over 3 MB slows the room's first load)`)
    }
    if (abort.signal.aborted) throw new DOMException('aborted', 'AbortError')
    perfMeasure(`glb-fetch ${fileName(url)}`, fetchStart)
    const parseStart = perfNow()
    const gltf = await loader.parseAsync(buffer, T.LoaderUtils.extractUrlBase(url))
    if (abort.signal.aborted) {
      disposeModel(gltf.scene)
      throw new DOMException('aborted', 'AbortError')
    }
    perfMeasure(`glb-parse ${fileName(url)}`, parseStart)
    const dequantizeStart = perfNow()
    dequantize(gltf.scene)
    parts.set(url, partsOf(gltf.scene))
    perfMeasure(`glb-dequantize ${fileName(url)}`, dequantizeStart)
    return gltf
  }

  return {
    load(url) {
      let file = files.get(url)
      if (!file) {
        file = read(url)
        files.set(url, file)
      }
      return file
    },
    sharedParts(url) {
      const owned = parts.get(url)
      if (!owned) throw new Error(`${url} is not loaded`)
      return owned
    },
    dispose() {
      abort.abort()
      for (const file of files.values()) {
        file.then(gltf => disposeModel(gltf.scene), () => {})
      }
      files.clear()
      parts.clear()
    },
  }
}
