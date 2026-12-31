import * as T from 'three'
import { INTERACTIVE_REGISTRY, type InteractiveId } from '../lab/interactions'

/**
 * Invisible boxes that take the pointer for an interactive object. The objects themselves stay
 * out of the raycast (dense meshes, thin wires, flat pictures): one box per object is cheaper and
 * easier to hit. A hitbox inside a hidden subtree (a procedural stand-in behind its .glb model) is
 * skipped, so it never steals the pointer from what is shown.
 */

const HITBOX_NAME = 'interactive-hitbox'

/**
 * Whether `object` and every ancestor are visible. three.js ray-casts hidden objects too, so a
 * procedural stand-in hidden behind its .glb model would still take the pointer without this.
 */
export function shown(object: T.Object3D) {
  for (let o: T.Object3D | null = object; o; o = o.parent) if (!o.visible) return false
  return true
}

function raycastIfShown(this: T.Mesh, raycaster: T.Raycaster, intersects: T.Intersection[]) {
  if (shown(this)) T.Mesh.prototype.raycast.call(this, raycaster, intersects)
}

/** The bounding box of every mesh under `root` that `keep` accepts, in `frame`'s local space. */
export function boundsIn(root: T.Object3D, frame: T.Object3D = root, keep: (mesh: T.Mesh) => boolean = () => true) {
  root.updateWorldMatrix(true, true)
  const toFrame = new T.Matrix4().copy(frame.matrixWorld).invert()
  const box = new T.Box3()
  const part = new T.Box3()
  const matrix = new T.Matrix4()
  root.traverse(o => {
    const mesh = o as T.Mesh
    if (!mesh.isMesh || mesh.userData.hitbox || !keep(mesh)) return
    // Batched pieces: the box round all the instances, not round the one shape they share.
    const instanced = mesh as T.InstancedMesh
    if (instanced.isInstancedMesh) {
      if (!instanced.boundingBox) instanced.computeBoundingBox()
      part.copy(instanced.boundingBox!)
    } else {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
      part.copy(mesh.geometry.boundingBox!)
    }
    part.applyMatrix4(matrix.multiplyMatrices(toFrame, mesh.matrixWorld))
    box.union(part)
  })
  return box
}

/**
 * Adds an invisible box over `box` (in `parent`'s local space), `pad` metres bigger on every side.
 * With `id`, the box is tagged itself; otherwise it takes the tag of whatever it sits in.
 */
export function addHitbox(parent: T.Object3D, box: T.Box3, { id, pad = 0.01, name = HITBOX_NAME }: { id?: InteractiveId; pad?: number; name?: string } = {}) {
  const size = box.getSize(new T.Vector3()).addScalar(2 * pad)
  const material = new T.MeshBasicMaterial({ visible: false })
  material.userData.recon = 'skip'
  const mesh = new T.Mesh(new T.BoxGeometry(size.x, size.y, size.z), material)
  box.getCenter(mesh.position)
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = false
  mesh.userData.hitbox = true
  mesh.userData.recon = 'skip'
  if (id) mesh.userData.interactiveId = id
  mesh.raycast = raycastIfShown
  parent.add(mesh)
  return mesh
}

/** The side of the small boxes a shape is made of, in metres. */
const CELL = 0.03

/** The small boxes `object` passes through, in `frame`'s local space. */
function cellsOf(object: T.Object3D, frame: T.Object3D): T.Box3[] {
  object.updateWorldMatrix(true, true)
  frame.updateWorldMatrix(true, false)
  const toFrame = new T.Matrix4().copy(frame.matrixWorld).invert()
  const matrix = new T.Matrix4()
  const corners = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
  const middle = new T.Vector3()
  const cells = new Map<string, T.Box3>()
  const fill = (point: T.Vector3) => {
    const [x, y, z] = [point.x, point.y, point.z].map(v => Math.floor(v / CELL))
    const key = `${x},${y},${z}`
    if (!cells.has(key)) cells.set(key, new T.Box3(new T.Vector3(x, y, z).multiplyScalar(CELL), new T.Vector3(x + 1, y + 1, z + 1).multiplyScalar(CELL)))
  }
  object.traverse(o => {
    const mesh = o as T.Mesh
    if (!mesh.isMesh || mesh.userData.hitbox) return
    matrix.multiplyMatrices(toFrame, mesh.matrixWorld)
    const { index, attributes: { position } } = mesh.geometry
    for (let i = 0; i < (index ?? position).count; i += 3) {
      corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(matrix))
      corners.forEach(fill)
      fill(middle.copy(corners[0]).add(corners[1]).add(corners[2]).divideScalar(3))
    }
  })
  return [...cells.values()]
}

/**
 * Has `hitbox` take the pointer only where `object` is, give or take a few centimetres: for something open in shape,
 * whose box would cover what stands behind it (the chair, in front of the keyboard). For a mesh of small triangles.
 */
export function fitToShape(hitbox: T.Mesh, object: T.Object3D) {
  let cells: T.Box3[] | null = null
  const ray = new T.Ray(), toLocal = new T.Matrix4(), at = new T.Vector3()
  hitbox.raycast = (raycaster, intersects) => {
    const inBox: T.Intersection[] = []
    raycastIfShown.call(hitbox, raycaster, inBox)
    if (!inBox.length) return
    cells ??= cellsOf(object, hitbox)
    ray.copy(raycaster.ray).applyMatrix4(toLocal.copy(hitbox.matrixWorld).invert())
    let nearest = Infinity
    const point = new T.Vector3()
    for (const cell of cells) {
      if (!ray.intersectBox(cell, at)) continue
      const distance = at.applyMatrix4(hitbox.matrixWorld).distanceTo(raycaster.ray.origin)
      if (distance < nearest) {
        nearest = distance
        point.copy(at)
      }
    }
    if (nearest < Infinity) intersects.push({ distance: nearest, point, object: hitbox })
  }
}

/** Tags `object` and gives it a hitbox fitted round its own meshes. */
export function makeInteractive(object: T.Object3D, id: InteractiveId, pad = 0.01) {
  object.userData.interactiveId = id
  return addHitbox(object, boundsIn(object), { pad })
}

export interface InteractiveTarget {
  id: InteractiveId | null
  /** The pointer is on PIP (the walking 3D buddy), which stands for its PIP Terminal. */
  pip: boolean
}

/** What a ray hit stands for: the nearest tagged ancestor, or PIP. */
export function findInteractiveTarget(object: T.Object3D | null): InteractiveTarget {
  let cursor: T.Object3D | null = object
  while (cursor) {
    // PIP walks, so it carries no tag of its own: it stands for its terminal, and a click on it
    // opens the PIP Terminal, wherever it is and whatever it is doing.
    if (cursor.userData?.pipBuddy) return { id: 'macbook', pip: true }
    const id = cursor.userData?.interactiveId as InteractiveId | undefined
    if (id && id in INTERACTIVE_REGISTRY) return { id, pip: false }
    cursor = cursor.parent
  }
  return { id: null, pip: false }
}

function within(object: T.Object3D, root: T.Object3D) {
  for (let o: T.Object3D | null = object; o; o = o.parent) if (o === root) return true
  return false
}

/**
 * What the pointer is on, along the whole ray: the nearest hit in `root` that stands for something
 * (a tagged object, or PIP), looking past the untagged pieces in front of it and past anything
 * hidden (a stand-in behind its .glb model). A hit outside `root` (the monitor) ends the search:
 * that object takes the event itself.
 */
export function targetAlong(intersections: readonly { object: T.Object3D }[], root: T.Object3D): InteractiveTarget {
  for (const { object } of intersections) {
    if (!within(object, root)) break
    if (!shown(object)) continue
    const target = findInteractiveTarget(object)
    if (target.id) return target
  }
  return { id: null, pip: false }
}
