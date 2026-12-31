import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { MAC_PIECES, PLUG_MS, type MacPiece, type MacPlug, type MacSide, type MacState } from '../../lab/macStudio'
import { boundsIn } from '../hitbox'
import { createMacStudioBody, FOOT, HALF } from './macStudioBody'

// The Mac Studio while it is held out of the room: a case of its own in place of the desk's (macStudioBody.ts), a back
// panel with the cables to plug into it and its power button, and at the front an SD card for its slot. All in the model's
// own units, front to +z, its middle at x 0 and z 0; seen from behind, right is -x.

/** The panel: its half width, its bottom and top, and how far its face stands out from the back. */
const PANEL = { half: 1.0, low: 0.2, high: 0.575, face: HALF + 0.012 }
/** How far a plug waits from its port. */
const WAITS = 0.4
/** Seen from the side a plug has faded; it is all there once the back is turned this much to the eye (a cosine). */
const FADE = { from: 0.05, to: 0.4 }

/** The slot at the front: its middle and its size. */
const SLOT = { x: -0.32, y: 0.364, width: 0.35, height: 0.05 }
const CARD = { width: 0.31, height: 0.03, length: 0.42 }

const PORT_Y = 0.35
/** Where each port is, as seen from behind (right positive), and the size of its opening. */
const PORTS = {
  ethernet: { at: -0.42, width: 0.17, height: 0.14 },
  usb: { at: 0.36, width: 0.17, height: 0.075 },
  hdmi: { at: 0.72, width: 0.2, height: 0.075 },
} as const
/** At the end away from the plugs, where none hides it. */
const POWER = { at: -0.85, radius: 0.052, press: 0.02 }
/** The ring round the power button: without power, plugged in, the screen on, the room asleep. */
const RING = { off: '#3a3a3b', ready: '#9fae86', on: '#f6e3b4', asleep: '#d98a3d' }
export type MacPower = keyof typeof RING
/** The light at the front: only while the screen is on, or the room asleep. */
const LED: Record<MacPower, string> = { off: '#2c2c2e', ready: '#2c2c2e', on: '#ffffff', asleep: RING.asleep }
/** How far the cables hang: their ends are out of sight however it is turned. */
const HANGS = 16

/** The power cord's round socket. */
const SOCKET = { at: 0, radius: 0.115 }
/** What a cable's plug goes into. */
const OPENINGS = { ...PORTS, cord: { at: SOCKET.at, width: 0.18, height: 0.18 } } as const
type Cable = keyof typeof OPENINGS

const LOOKS: Record<Cable, { grip: string; tip: string; cable: string; width: number; height: number; thick?: number; round?: number }> = {
  cord: { grip: '#26262a', tip: '#3a3a3e', cable: '#26262a', width: 0.21, height: 0.21, thick: 0.038, round: 0.09 },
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
  step: (dt: number, state: MacState, facing: number, pull: { piece: MacPlug; in: number } | null, power: MacPower) => boolean
  pick: (ray: T.Raycaster) => MacPiece | null
  /** Where a piece waits and where it is in, in the world: the way a hand pushes it. */
  slot: (piece: MacPlug) => { from: T.Vector3; to: T.Vector3; in: number }
  dispose: () => void
}

/** Adds the rig to `roots[0]`, the Mac Studio it stands in for until it is disposed of. */
export function createMacStudioRig(roots: readonly T.Object3D[], layer: number): MacStudioRig {
  const parent = roots[0]
  const box = roots.reduce((all, root) => all.union(boundsIn(root, parent)), new T.Box3())
  const group = new T.Group()
  const scale = (box.max.x - box.min.x) / (2 * HALF)
  group.scale.setScalar(scale)
  group.position.set((box.min.x + box.max.x) / 2, box.min.y - FOOT * scale, (box.min.z + box.max.z) / 2)

  const hidden: T.Object3D[] = []
  for (const root of roots) root.traverse(o => { if ((o as T.Mesh).isMesh && o.visible) hidden.push(o) })
  hidden.forEach(o => { o.visible = false })
  const { group: body, led } = createMacStudioBody()
  group.add(body)

  const pieces: Piece[] = []
  const back = new T.Group()
  // Seen from behind, right is +x in here and out of the back is +z.
  back.rotation.y = Math.PI
  group.add(back)
  backPanel(back)

  const cable = (id: Cable, drop: number) => {
    const { at } = OPENINGS[id], look = LOOKS[id]
    const piece = plug(id, look, drop)
    piece.home.set(at, PORT_Y, PANEL.face)
    piece.away.set(0, 0, WAITS)
    back.add(piece.group)
    pieces.push(piece)
  }
  cable('ethernet', -0.35)
  cable('cord', -0.1)
  cable('usb', 0.12)
  cable('hdmi', 0.42)

  const { piece: button, ring } = powerButton(back)
  pieces.push(button)

  const front = new T.Group()
  group.add(front)
  const card = sdCard(front)
  pieces.push(card)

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
    step: (dt, state, facing, pull, power) => {
      let moving = false
      seen.front = T.MathUtils.smoothstep(facing, FADE.from, FADE.to)
      seen.back = T.MathUtils.smoothstep(-facing, FADE.from, FADE.to)
      pointed = state.pointed
      ring.color.set(RING[power])
      led.color.set(LED[power])
      for (const piece of pieces) {
        const target = Number(Boolean(piece.id === 'power' ? state.pressing : state.plugged[piece.id]))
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
      hidden.forEach(o => { o.visible = true })
      group.removeFromParent()
      group.traverse(o => {
        const mesh = o as T.Mesh
        if (!mesh.isMesh) return
        mesh.geometry.dispose()
        if (mesh instanceof T.InstancedMesh) mesh.dispose()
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
  // Ports nothing goes into: two Thunderbolt.
  for (const x of [-0.7, -0.61]) opening(x, 0.035, 0.1)
  const socket = new T.CylinderGeometry(SOCKET.radius, SOCKET.radius, 0.014, 40)
  mesh(back, socket, dark, [SOCKET.at, PORT_Y, face]).rotation.x = Math.PI / 2
  for (const [x, y] of [[-0.045, 0.02], [0.045, 0.02], [0, -0.045]]) {
    mesh(back, new T.CylinderGeometry(0.017, 0.017, 0.03, 16), rim, [SOCKET.at + x, PORT_Y + y, face]).rotation.x = Math.PI / 2
  }
  const names = nameplate(2 * half, 0.09, Object.entries(PORTS).map(([id, { at }]) => ({ x: at, text: MAC_PIECES[id as keyof typeof PORTS].to ?? '' })))
  if (names) mesh(back, new T.PlaneGeometry(2 * half, 0.09), names, [0, 0.5, face + 0.002])
}

/** The round button at the end of the panel, with a ring of light round it. Pressed, it goes in a little. */
function powerButton(back: T.Object3D): { piece: Piece; ring: T.MeshBasicMaterial } {
  const { at, radius, press } = POWER
  const ring = new T.MeshBasicMaterial({ color: RING.off, toneMapped: false })
  mesh(back, new T.TorusGeometry(radius + 0.014, 0.007, 12, 48), ring, [at, PORT_Y, PANEL.face + 0.002])
  const group = new T.Group()
  back.add(group)
  const cap = new T.MeshStandardMaterial({ color: '#8f9194', roughness: 0.35, metalness: 0.6, emissive: '#8f9194', emissiveIntensity: 0 })
  mesh(group, new T.CylinderGeometry(radius, radius, 0.05, 40), cap, [0, 0, 0]).rotation.x = Math.PI / 2
  // The sign for it: a circle open at the top, and a stroke in the opening.
  const sign = new T.MeshBasicMaterial({ color: '#2a2b2d' })
  mesh(group, new T.TorusGeometry(radius * 0.42, 0.004, 8, 32, Math.PI * 1.5), sign, [0, 0, 0.026]).rotation.z = Math.PI * 0.75
  mesh(group, new T.BoxGeometry(0.008, radius * 0.5, 0.006), sign, [0, radius * 0.38, 0.026])
  const hit = hitbox(group, [0.19, 0.22, 0.1], [-0.01, 0, 0])
  return {
    ring,
    piece: { id: 'power', group, hit, materials: [cap], in: 0, home: new T.Vector3(at, PORT_Y, PANEL.face - press / 2), away: new T.Vector3(0, 0, press) },
  }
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
function plug(id: Cable, look: (typeof LOOKS)['usb'], drop: number): Piece {
  const group = new T.Group()
  const { width, height } = OPENINGS[id]
  const { thick = 0.03, round = 0.035 } = look
  const paint = (color: string, roughness: number, metalness = 0) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, emissive: color, emissiveIntensity: 0 })
  const tip = paint(look.tip, 0.35, id === 'ethernet' || id === 'cord' ? 0 : 0.8)
  const grip = paint(look.grip, 0.6)
  const cord = paint(look.cable, 0.75)
  mesh(group, box(width * 0.88, height * 0.82, 0.24, id === 'cord' ? 0.07 : 0.012), tip, [0, 0, -0.1])
  mesh(group, box(look.width, look.height, 0.3, round), grip, [0, 0, 0.17])
  // Finger ridges, and the clip of the network plug.
  for (const z of [0.2, 0.235, 0.27]) mesh(group, box(look.width + 0.012, look.height + 0.012, 0.012, 0.03), grip, [0, 0, z])
  if (id === 'ethernet') mesh(group, box(0.06, 0.012, 0.2, 0.006), tip, [0, height / 2 + 0.02, -0.02])
  mesh(group, new T.CylinderGeometry(thick + 0.006, thick + 0.02, 0.12, 20), cord, [0, 0, 0.37]).rotation.x = Math.PI / 2
  const way = new T.CatmullRomCurve3([
    new T.Vector3(0, 0, 0.36), new T.Vector3(0, -0.01, 0.52), new T.Vector3(drop * 0.15, -0.16, 0.74),
    new T.Vector3(drop * 0.45, -0.6, 0.86), new T.Vector3(drop * 0.8, -1.4, 0.84), new T.Vector3(drop, -2.6, 0.78),
    new T.Vector3(drop, -HANGS / 2, 0.76), new T.Vector3(drop, -HANGS, 0.76),
  ])
  mesh(group, new T.TubeGeometry(way, 160, thick, 16), cord, [0, 0, 0])
  const hit = hitbox(group, [look.width + 0.09, look.height + 0.12, 0.62], [0, 0, 0.2])
  return { id, group, hit, materials: [tip, grip, cord], home: new T.Vector3(), away: new T.Vector3(), in: 0 }
}

/** The SD card, its label up, and the mouth of its slot. In, it still shows enough to be pulled out by. */
function sdCard(front: T.Object3D): Piece {
  const { width, height, length } = CARD
  const lip = new T.MeshStandardMaterial({ color: '#7d7f82', roughness: 0.4, metalness: 0.7 })
  const dark = new T.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.9 })
  mesh(front, box(SLOT.width + 0.03, SLOT.height + 0.03, 0.02, 0.02), lip, [SLOT.x, SLOT.y, HALF])
  mesh(front, box(SLOT.width, SLOT.height, 0.02, 0.012), dark, [SLOT.x, SLOT.y, HALF + 0.004])

  const group = new T.Group()
  front.add(group)
  const paint = (color: string, roughness: number, metalness = 0) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, emissive: color, emissiveIntensity: 0 })
  const shell = paint('#5d7480', 0.55)
  const paper = paint('#efe7d8', 0.8)
  const gold = paint('#c9a865', 0.3, 0.8)
  // The corner cut off every SD card, at the end that goes in (-z).
  const cut = 0.07
  const outline = new T.Shape([
    new T.Vector2(-width / 2, -length / 2), new T.Vector2(width / 2, -length / 2),
    new T.Vector2(width / 2, length / 2 - cut), new T.Vector2(width / 2 - cut, length / 2), new T.Vector2(-width / 2, length / 2),
  ])
  mesh(group, new T.ExtrudeGeometry(outline, { depth: height, bevelEnabled: false }), shell, [0, -height / 2, 0]).rotation.x = -Math.PI / 2
  for (let i = 0; i < 6; i++) mesh(group, new T.BoxGeometry(0.022, 0.004, 0.07), gold, [-0.105 + i * 0.034, height / 2, -length / 2 + 0.06])
  const label = mesh(group, new T.PlaneGeometry(width * 0.84, length * 0.5), paper, [0, height / 2 + 0.002, length * 0.17])
  label.rotation.x = -Math.PI / 2
  paper.map = cardLabel()
  if (paper.map) paper.color.set('#ffffff')
  const hit = hitbox(group, [width + 0.08, 0.16, length + 0.1], [0, 0, 0.04])
  return {
    id: 'card', group, hit, materials: [shell, paper, gold], in: 0,
    home: new T.Vector3(SLOT.x, SLOT.y, HALF - length / 2 + 0.09),
    away: new T.Vector3(0, 0, length + 0.02),
  }
}

/** "CV" on the card's label. Null where there is no canvas (tests). */
function cardLabel(): T.CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 210
  const pen = canvas.getContext('2d')
  if (!pen) return null
  pen.fillStyle = '#efe7d8'
  pen.fillRect(0, 0, 256, 210)
  pen.fillStyle = '#b5714e'
  pen.fillRect(0, 0, 256, 34)
  pen.fillStyle = '#33353a'
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.font = '700 118px system-ui, sans-serif'
  pen.fillText('CV', 128, 126)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}
