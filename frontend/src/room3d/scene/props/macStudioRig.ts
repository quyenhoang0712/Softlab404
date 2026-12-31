import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { MAC_PIECES, PLUG_MS, type MacPiece, type MacSide, type MacState } from '../../lab/macStudio'
import { boundsIn } from '../hitbox'

// What the Mac Studio gets while it is held out of the room: a clean back panel over the model's, whose ports are torn
// into triangles, and the cables to plug into it. All in the model's own units, front to +z, its middle at x 0 and z 0;
// seen from behind, right is -x.

/** The model's width and depth, and the height of its foot, in its own units. */
const WIDTH = 2.57
const HALF = WIDTH / 2
const FOOT = 0.144
/** The panel: its half width, its bottom and top, and how far its face stands out from the back. */
const PANEL = { half: 1.0, low: 0.19, high: 0.66, face: HALF + 0.012 }
/** How far a plug waits from its port. */
const WAITS = 0.4
/** Seen from the side a plug has faded; it is all there once the back is turned this much to the eye (a cosine). */
const FADE = { from: 0.05, to: 0.4 }

const PORT_Y = 0.37
/** Where each port is, as seen from behind (right positive), and the size of its opening. */
const PORTS = {
  ethernet: { at: -0.42, width: 0.17, height: 0.14 },
  usb: { at: 0.36, width: 0.17, height: 0.075 },
  hdmi: { at: 0.72, width: 0.2, height: 0.075 },
} as const

const LOOKS: Record<keyof typeof PORTS, { grip: string; tip: string; cable: string; width: number; height: number }> = {
  ethernet: { grip: '#d9cdb6', tip: '#efe7d8', cable: '#8296a0', width: 0.2, height: 0.17 },
  usb: { grip: '#f3eee3', tip: '#b9bbbd', cable: '#b5714e', width: 0.22, height: 0.13 },
  hdmi: { grip: '#5e6a45', tip: '#c9a865', cable: '#5e6a45', width: 0.26, height: 0.14 },
}

interface Piece {
  id: MacPiece
  /** Moves along the slot. */
  group: T.Group
  hit: T.Mesh
  materials: T.MeshStandardMaterial[]
  home: T.Vector3
  /** From home to where it waits. */
  away: T.Vector3
  /** 0 waiting, 1 in. */
  in: number
}

export interface MacStudioRig {
  group: T.Group
  /** One frame: the plugs go where `state` or the hand (`pull`) has them. True while something still moves. */
  step: (dt: number, state: MacState, facing: number, pull: { piece: MacPiece; in: number } | null) => boolean
  pick: (ray: T.Raycaster) => MacPiece | null
  /** Where a piece waits and where it is in, in the world: the way a hand pushes it. */
  slot: (piece: MacPiece) => { from: T.Vector3; to: T.Vector3; in: number }
  dispose: () => void
}

/** Adds the rig to `roots[0]`, over the Mac Studio it is a part of. */
export function createMacStudioRig(roots: readonly T.Object3D[], layer: number): MacStudioRig {
  const parent = roots[0]
  const box = roots.reduce((all, root) => all.union(boundsIn(root, parent)), new T.Box3())
  const group = new T.Group()
  const scale = (box.max.x - box.min.x) / WIDTH
  group.scale.setScalar(scale)
  group.position.set((box.min.x + box.max.x) / 2, box.min.y - FOOT * scale, (box.min.z + box.max.z) / 2)

  const pieces: Piece[] = []
  const back = new T.Group()
  // Seen from behind, right is +x in here and out of the back is +z.
  back.rotation.y = Math.PI
  group.add(back)
  backPanel(back)

  const cable = (id: keyof typeof PORTS, drop: number) => {
    const { at } = PORTS[id], look = LOOKS[id]
    const piece = plug(id, look, drop)
    piece.home.set(at, PORT_Y, PANEL.face)
    piece.away.set(0, 0, WAITS)
    back.add(piece.group)
    pieces.push(piece)
  }
  cable('ethernet', -0.35)
  cable('usb', 0.12)
  cable('hdmi', 0.42)

  group.traverse(o => {
    o.layers.set(layer)
    o.castShadow = o.receiveShadow = false
  })
  parent.add(group)

  let pointed: MacPiece | null = null
  const find = (id: MacPiece) => pieces.find(piece => piece.id === id)!
  const seen = { front: 1, back: 0 } as Record<MacSide, number>
  return {
    group,
    step: (dt, state, facing, pull) => {
      let moving = false
      seen.front = T.MathUtils.smoothstep(facing, FADE.from, FADE.to)
      seen.back = T.MathUtils.smoothstep(-facing, FADE.from, FADE.to)
      pointed = state.pointed
      for (const piece of pieces) {
        const target = state.plugged[piece.id] ? 1 : 0
        if (pull?.piece === piece.id) piece.in = pull.in
        else if (piece.in !== target) {
          const step = dt / (PLUG_MS / 1000)
          piece.in = target > piece.in ? Math.min(target, piece.in + step) : Math.max(target, piece.in - step)
          moving = true
        }
        const shown = seen[MAC_PIECES[piece.id].side]
        const eased = piece.in * piece.in * (3 - 2 * piece.in)
        piece.group.position.copy(piece.home).addScaledVector(piece.away, 1 - eased)
        piece.group.visible = shown > 0
        for (const material of piece.materials) {
          material.transparent = shown < 1
          material.opacity = shown
          material.emissiveIntensity = pointed === piece.id ? 0.28 : 0
        }
      }
      return moving
    },
    pick: ray => {
      let nearest: { id: MacPiece; distance: number } | null = null
      for (const piece of pieces) {
        if (seen[MAC_PIECES[piece.id].side] < 0.5) continue
        const hit = ray.intersectObject(piece.hit, false)[0]
        if (hit && (!nearest || hit.distance < nearest.distance)) nearest = { id: piece.id, distance: hit.distance }
      }
      return nearest?.id ?? null
    },
    slot: id => {
      const piece = find(id)
      const frame = piece.group.parent!
      return {
        from: frame.localToWorld(piece.home.clone().add(piece.away)),
        to: frame.localToWorld(piece.home.clone()),
        in: piece.in,
      }
    },
    dispose: () => {
      group.removeFromParent()
      group.traverse(o => {
        const mesh = o as T.Mesh
        if (!mesh.isMesh) return
        mesh.geometry.dispose()
        const material = mesh.material as T.MeshStandardMaterial
        material.map?.dispose()
        material.dispose()
      })
    },
  }
}

function mesh(parent: T.Object3D, geometry: T.BufferGeometry, material: T.Material, at: [number, number, number]): T.Mesh {
  const made = new T.Mesh(geometry, material)
  made.position.set(...at)
  parent.add(made)
  return made
}

const box = (width: number, height: number, depth: number, radius = 0.015) =>
  new RoundedBoxGeometry(width, height, depth, 3, Math.min(radius, width / 2.1, height / 2.1, depth / 2.1))

/** An invisible box that takes the pointer for a piece. */
function hitbox(parent: T.Object3D, size: [number, number, number], at: [number, number, number]): T.Mesh {
  const hit = mesh(parent, new T.BoxGeometry(...size), new T.MeshBasicMaterial({ visible: false }), at)
  hit.userData.hitbox = true
  return hit
}

/** The plate with its ports, and over each one that leads somewhere, where to. */
function backPanel(back: T.Object3D): void {
  const { half, low, high, face } = PANEL
  const middle = (low + high) / 2
  const metal = new T.MeshStandardMaterial({ color: '#34322e', roughness: 0.55, metalness: 0.35 })
  const dark = new T.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.9 })
  const rim = new T.MeshStandardMaterial({ color: '#7d7f82', roughness: 0.4, metalness: 0.7 })
  mesh(back, box(2 * half, high - low, 0.06, 0.03), metal, [0, middle, face - 0.03])
  const opening = (x: number, width: number, height: number) => {
    mesh(back, box(width + 0.022, height + 0.022, 0.012, 0.02), rim, [x, PORT_Y, face])
    mesh(back, box(width, height, 0.012, 0.016), dark, [x, PORT_Y, face + 0.003])
  }
  for (const { at, width, height } of Object.values(PORTS)) opening(at, width, height)
  // Ports nothing goes into: three Thunderbolt, and the power cord's.
  for (const x of [-0.86, -0.75, -0.64]) opening(x, 0.035, 0.1)
  const socket = new T.CylinderGeometry(0.115, 0.115, 0.014, 40)
  mesh(back, socket, dark, [0, PORT_Y, face]).rotation.x = Math.PI / 2
  for (const [x, y] of [[-0.045, 0.02], [0.045, 0.02], [0, -0.045]]) {
    mesh(back, new T.CylinderGeometry(0.017, 0.017, 0.03, 16), rim, [x, PORT_Y + y, face]).rotation.x = Math.PI / 2
  }
  const names = nameplate(2 * half, 0.09, Object.entries(PORTS).map(([id, { at }]) => ({ x: at, text: MAC_PIECES[id as MacPiece].to })))
  if (names) mesh(back, new T.PlaneGeometry(2 * half, 0.09), names, [0, 0.555, face + 0.002])
}

/** Words printed on a strip `width` by `height`, each centred on its x. Null where there is no canvas (tests). */
function nameplate(width: number, height: number, words: readonly { x: number; text: string }[]): T.Material | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = Math.round(2048 * height / width)
  const pen = canvas.getContext('2d')
  if (!pen) return null
  pen.fillStyle = '#e6dac4'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.font = `600 ${Math.round(canvas.height * 0.72)}px system-ui, sans-serif`
  for (const { x, text } of words) pen.fillText(text, (x / width + 0.5) * canvas.width, canvas.height / 2)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
}

/** A plug whose tip points into the back (-z), with its cable falling away behind it, `drop` to the side. */
function plug(id: keyof typeof PORTS, look: (typeof LOOKS)['usb'], drop: number): Piece {
  const group = new T.Group()
  const { width, height } = PORTS[id]
  const paint = (color: string, roughness: number, metalness = 0) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, emissive: color, emissiveIntensity: 0 })
  const tip = paint(look.tip, 0.35, id === 'ethernet' ? 0 : 0.8)
  const grip = paint(look.grip, 0.6)
  const cord = paint(look.cable, 0.75)
  mesh(group, box(width * 0.88, height * 0.82, 0.24, 0.012), tip, [0, 0, -0.1])
  mesh(group, box(look.width, look.height, 0.3, 0.035), grip, [0, 0, 0.17])
  // Finger ridges, and the clip of the network plug.
  for (const z of [0.2, 0.235, 0.27]) mesh(group, box(look.width + 0.012, look.height + 0.012, 0.012, 0.03), grip, [0, 0, z])
  if (id === 'ethernet') mesh(group, box(0.06, 0.012, 0.2, 0.006), tip, [0, height / 2 + 0.02, -0.02])
  mesh(group, new T.CylinderGeometry(0.036, 0.05, 0.12, 20), cord, [0, 0, 0.37]).rotation.x = Math.PI / 2
  const way = new T.CatmullRomCurve3([
    new T.Vector3(0, 0, 0.36), new T.Vector3(0, -0.01, 0.52), new T.Vector3(drop * 0.15, -0.16, 0.74),
    new T.Vector3(drop * 0.45, -0.6, 0.86), new T.Vector3(drop * 0.8, -1.4, 0.84), new T.Vector3(drop, -2.6, 0.78),
  ])
  mesh(group, new T.TubeGeometry(way, 72, 0.03, 12), cord, [0, 0, 0])
  const hit = hitbox(group, [look.width + 0.09, look.height + 0.12, 0.62], [0, 0, 0.2])
  return { id, group, hit, materials: [tip, grip, cord], home: new T.Vector3(), away: new T.Vector3(), in: 0 }
}
