import * as T from 'three'
import { INTERACTIVE_REGISTRY, type InteractiveId } from '../rooms/node_01/vision/interactions'

/**
 * Invisible boxes that take the pointer for an interactive object. The objects themselves stay
 * out of the raycast (dense meshes, thin wires, flat pictures): one box per object is cheaper and
 * easier to hit. A hitbox inside a hidden subtree (a procedural stand-in behind its .glb model) is
 * skipped, so it never steals the pointer from what is shown.
 */

export const HITBOX_NAME = 'interactive-hitbox'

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
