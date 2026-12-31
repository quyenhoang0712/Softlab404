import * as T from 'three'
import { FACES_YOU, type InteractiveId } from '../../lab/interactions'
import { boundsIn, shown } from '../hitbox'
import type { FrameInsets } from '../roomView'

// Taking an object out of the room: it leaves its place, floats in front of the visitor and turns under their
// hand, then goes back. The camera never moves. The object is drawn alone, in a pass of its own, so nothing in
// the room can stand in front of it and the room behind can be blurred (useHeldObject).

/** The render layer of what is held. The room's camera does not see it, nor do the room's shadows. */
export const HELD_LAYER = 1

/** The side of each object, in the room's axes, that faces the visitor when it comes out. */
const FRONTS: Partial<Record<InteractiveId, readonly [number, number, number]>> = {
  // A little from the left and above, for its depth to show: it is not turned by hand.
  bookshelf: [1, 0.17, 0.2],
  clock: [1, 0.25, 0.12],
  coffee: [1, 0.55, 0.5],
  // Its front, from above and a little to the side.
  compute_node: [1, 0.42, 0.28],
  // As it lies before whoever types on it.
  keyboard: [0.5, 1, 0],
  'porsche-911': [1, 0.32, 0.8],
  'robot-arm': [1, 0.3, 0.45],
  'snake-plant': [0.7, 0.2, 1],
  speakers: [1, 0.16, 0],
  // Seen from above, just enough of its front showing to read as a deck.
  turntable: [0.24, 1, 0],
  whiteboard: [0, 0, 1],
}
/** Loose pieces that go wherever the object goes. */
const GOES_WITH: Partial<Record<InteractiveId, string>> = { 'snake-plant': 'plant-drops' }

/** Things that stand apart in the room and come out side by side, with this many metres between them. */
const SIDE_BY_SIDE: Partial<Record<InteractiveId, number>> = { speakers: 0.07 }

/** What would stand in the way of a look at it, by mesh name: it fades out as the object comes, and is back when it is. */
const LEFT_OUT: Partial<Record<InteractiveId, RegExp>> = { turntable: /^couvercle/ }

/** How much of the free frame's shorter side the object takes, whichever way it is turned. */
const FILL = 0.92
/** Radians per pixel dragged, and how far it tips toward or away from the visitor. */
const TURN = 0.01
const MAX_TIP = 1.45
/** What has nothing to show on top or underneath tips less, and so may come closer. */
const TIPS_LESS: Partial<Record<InteractiveId, number>> = { compute_node: 0.62 }

export interface Turn { yaw: number; tip: number }

/** The way `id` first faces, as a turn; dragging adds to it. */
export function firstTurn(id: InteractiveId): Turn {
  const [x, y, z] = FRONTS[id] ?? [0, 0, 1]
  return { yaw: -Math.atan2(x, z), tip: Math.atan2(y, Math.hypot(x, z)) }
}

/** The turn an object takes as it comes apart, so its pieces do not hide one another: the clock's come out in a line toward the visitor. */
export function apartTurn(id: InteractiveId): Turn | null {
  return id === 'clock' ? { yaw: firstTurn(id).yaw - 0.95, tip: 0.42 } : null
}

/** The back is seen lower down, so that what is plugged into it does not hide where it goes. */
const BACK_TIP = 0.2

/** The turn that shows the front of `id`, or its back, by the shorter way round from `now`. */
export function sideTurn(id: InteractiveId, back: boolean, now: Turn): Turn {
  const front = firstTurn(id)
  const to = front.yaw + (back ? Math.PI : 0)
  const round = 2 * Math.PI
  return { yaw: to + Math.round((now.yaw - to) / round) * round, tip: back ? BACK_TIP : front.tip }
}

/** A drag to the right turns the front to the right; a drag down tips the top toward the visitor. */
export function dragged(turn: Turn, dx: number, dy: number, id?: InteractiveId): Turn {
  const most = (id && TIPS_LESS[id]) ?? MAX_TIP
  return { yaw: turn.yaw + dx * TURN, tip: T.MathUtils.clamp(turn.tip + dy * TURN, -most, most) }
}

const X = new T.Vector3(1, 0, 0)
const Y = new T.Vector3(0, 1, 0)

/** A part of the screen, in pixels. */
export interface Area { left: number; top: number; width: number; height: number }

/** The middle of the frame left free by the header and by `covered`, the pixels at the bottom under a panel. */
export function freeArea(size: { width: number; height: number }, insets: FrameInsets, covered: number): Area {
  return { left: 0, top: insets.top, width: size.width, height: Math.max(80, size.height - insets.top - Math.max(insets.bottom, covered)) }
}

/**
 * What moves the object from its place (`at` 0) to in front of the camera (`at` 1): the middle of `area`,
 * as large as fits there however it is turned.
 * `reach` is how many times farther it spreads when taken apart. `tips` is how far it can tip, if not all the way over.
 */
export function heldTransform(box: T.Box3, camera: T.OrthographicCamera, size: { width: number; height: number }, area: Area, turn: Turn, at: number, reach = 1, faceOn = false, tips?: number): T.Matrix4 {
  const home = box.getCenter(new T.Vector3())
  const front = new T.Vector3((2 * area.left + area.width) / size.width - 1, 1 - (2 * area.top + area.height) / size.height, 0).unproject(camera)
  const span = box.getSize(new T.Vector3())
  const scale = FILL / (camera.zoom * reach) * (faceOn
    ? Math.min(area.width / Math.hypot(span.x, span.z), area.height / span.y)
    : tips === undefined
      ? Math.min(area.width, area.height) / span.length()
      // Any way round, and tipped as far as it goes, it still fits.
      : Math.min(area.width / Math.hypot(span.x, span.z), area.height / (span.y * Math.cos(tips) + Math.hypot(span.x, span.z) * Math.sin(tips))))
  const facing = camera.getWorldQuaternion(new T.Quaternion())
    .multiply(new T.Quaternion().setFromAxisAngle(X, turn.tip))
    .multiply(new T.Quaternion().setFromAxisAngle(Y, turn.yaw))
  return new T.Matrix4().compose(
    home.clone().lerp(front, at),
    new T.Quaternion().slerp(facing, at),
    new T.Vector3().setScalar(scale ** at),
  ).multiply(new T.Matrix4().makeTranslation(-home.x, -home.y, -home.z))
}

export interface HeldObject {
  id: InteractiveId
  /** The box round it in its place in the room; of a pair, once they stand side by side. */
  box: T.Box3
  /** What it is made of in the room. */
  roots: readonly T.Object3D[]
  /** It does not turn, so it may be as large as its face fits, not as its longest diagonal would (heldTransform). */
  faceOn: boolean
  /** How far it tips, when that is less than all the way over: it comes closer then (heldTransform). */
  tips?: number
  /** `at` is how far out it is, 0 to 1. Puts it where `transform` takes it from its place. What moves it in the room (the plant's shiver) still does. */
  place: (transform: T.Matrix4, at?: number) => void
  /** Puts it back in the room for good. */
  release: () => void
}

/** Lifts `id` out of the room; null if it is not there. `standIn` comes out in its stead, and what is in the room stays. */
export function takeOut(room: T.Object3D, id: InteractiveId, standIn?: T.Object3D): HeldObject | null {
  const roots: T.Object3D[] = standIn ? [standIn] : []
  const collect = (o: T.Object3D) => {
    if (o.userData.interactiveId === id) {
      if (shown(o)) roots.push(o)
    } else o.children.forEach(collect)
  }
  if (!standIn) collect(room)
  const frame = new T.Object3D()
  const box = new T.Box3()
  const inTheWay = (mesh: T.Object3D) => Boolean(LEFT_OUT[id]?.test(mesh.name))
  const boxes = roots.map(root => boundsIn(root, frame, mesh => shown(mesh) && !inTheWay(mesh)))
  // How far each root moves toward the other as they come out.
  const nearer = new Map<T.Object3D, T.Vector3>()
  const gap = SIDE_BY_SIDE[id]
  if (gap !== undefined && boxes.length === 2 && !boxes.some(b => b.isEmpty())) {
    const between = boxes[1].getCenter(new T.Vector3()).sub(boxes[0].getCenter(new T.Vector3())).setY(0)
    const far = between.length()
    const along = between.normalize()
    const span = boxes[0].getSize(new T.Vector3()).add(boxes[1].getSize(new T.Vector3())).multiplyScalar(0.5)
    const move = (far - Math.abs(along.x) * span.x - Math.abs(along.z) * span.z - gap) / 2
    roots.forEach((root, i) => {
      const step = along.clone().multiplyScalar(i ? -move : move)
      nearer.set(root, step)
      boxes[i].translate(step)
    })
  }
  for (const b of boxes) box.union(b)
  if (box.isEmpty()) return null
  const loose = GOES_WITH[id] && room.getObjectByName(GOES_WITH[id])
  if (loose) roots.push(loose)

  const undo: (() => void)[] = []
  const fading: { mesh: T.Mesh; material: T.Material; opacity: number }[] = []
  for (const root of roots) root.traverse(o => {
    const mesh = o as T.Mesh
    if (!mesh.isMesh || !mesh.visible || !inTheWay(mesh) || Array.isArray(mesh.material)) return
    const { material } = mesh
    const { opacity } = material
    fading.push({ mesh, material, opacity })
    undo.push(() => {
      mesh.visible = true
      material.opacity = opacity
    })
  })
  for (const root of roots) {
    root.matrixAutoUpdate = false
    undo.push(() => { root.matrixAutoUpdate = true })
    root.traverse(o => {
      const { mask } = o.layers
      const { receiveShadow } = o
      o.layers.set(HELD_LAYER)
      // The sun's shadows are baked for the room, not for where it is now.
      o.receiveShadow = false
      undo.push(() => {
        o.layers.mask = mask
        o.receiveShadow = receiveShadow
      })
    })
  }
  const local = new T.Matrix4()
  const step = new T.Matrix4()
  const toParent = new T.Matrix4()
  return {
    id,
    box,
    roots,
    faceOn: FACES_YOU.has(id),
    tips: TIPS_LESS[id],
    place: (transform, at = 1) => {
      // Gone by halfway out.
      for (const { mesh, material, opacity } of fading) {
        material.opacity = opacity * Math.max(0, 1 - 2 * at)
        mesh.visible = at < 0.5
      }
      for (const root of roots) {
        const parent = root.parent!
        parent.updateWorldMatrix(true, false)
        local.compose(root.position, root.quaternion, root.scale)
        root.matrix.copy(toParent.copy(parent.matrixWorld).invert()).multiply(transform)
        const move = nearer.get(root)
        if (move) root.matrix.multiply(step.makeTranslation(move.x * at, move.y * at, move.z * at))
        root.matrix.multiply(parent.matrixWorld).multiply(local)
        root.updateMatrixWorld(true)
      }
    },
    release: () => undo.forEach(run => run()),
  }
}
