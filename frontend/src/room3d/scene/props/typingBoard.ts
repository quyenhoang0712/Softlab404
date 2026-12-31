import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { BoardState } from '../../lab/typing/board'
import { BOARD_UNITS, KEYS, shiftFor, type KeyPlace } from '../../lab/typing/layout'
import type { Area } from './heldObject'
import { deskPieceScale } from '../workstationLayout'

// The keyboard as it comes out of the room for a typing lesson. The one on the desk is a single mesh; this one is as long,
// and has a cap for every key, to sink, to light up and to read.

/** Metres: as long as the one on the desk. One key unit, and the case round the keys. */
const LENGTH = 0.87 * deskPieceScale
const RIM = 0.35
const U = LENGTH / (BOARD_UNITS.width + 2 * RIM)
const DEPTH = (BOARD_UNITS.rows + 2 * RIM) * U
const CASE_HEIGHT = 0.62 * U
const CAP = { gap: 0.08 * U, height: 0.5 * U, travel: 0.3 * U }
/** Seconds a key takes to go down, and to spring back. */
const DOWN_S = 0.045
const UP_S = 0.09

const COLORS = { letter: '#f3ebdc', other: '#cfc2aa', next: '#f0a63c', shift: '#f3c678', wrong: '#d2553c', case: '#b9ab92', plate: '#4a443b', legend: '#35312b' }

export interface TypingBoard {
  group: T.Group
  /** One frame of it: true while a key still moves. */
  step: (dt: number, state: BoardState) => boolean
  dispose: () => void
}

/**
 * The part of the screen to give heldTransform so that the board, seen `tip` radians from above, fills `spot` one way and
 * fits the other. That goes by the width of what faces the visitor upright; this lies down.
 */
export function boardArea(spot: Area, tip: number): Area {
  const height = DEPTH * Math.sin(tip) + (CASE_HEIGHT + CAP.travel + CAP.height) * Math.cos(tip)
  const width = Math.min(spot.width, spot.height * LENGTH / height) * Math.hypot(LENGTH, DEPTH) / LENGTH
  const tall = 1e5
  return { left: spot.left + (spot.width - width) / 2, top: spot.top + (spot.height - tall) / 2, width, height: tall }
}

interface Cap { key: KeyPlace; group: T.Group; material: T.MeshStandardMaterial; color: string; down: number }

export function createTypingBoard(): TypingBoard {
  const group = new T.Group()
  const own: { dispose: () => void }[] = []
  const keep = <D extends { dispose: () => void }>(thing: D) => {
    own.push(thing)
    return thing
  }
  const add = (geometry: T.BufferGeometry, material: T.Material, at: [number, number, number], parent: T.Object3D = group) => {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(...at)
    parent.add(mesh)
    return mesh
  }
  const paint = (color: string, roughness: number) => keep(new T.MeshStandardMaterial({ color, roughness }))
  const box = (width: number, height: number, depth: number, radius: number) => keep(new RoundedBoxGeometry(width, height, depth, 3, radius))

  add(box(LENGTH, CASE_HEIGHT, DEPTH, 0.22 * U), paint(COLORS.case, 0.6), [0, CASE_HEIGHT / 2, 0])
  add(box(BOARD_UNITS.width * U, 0.06 * U, BOARD_UNITS.rows * U, 0.02 * U), paint(COLORS.plate, 0.85), [0, CASE_HEIGHT, 0])

  // Keys of one width share their shape; the signs share one picture.
  const shapes = new Map<number, T.BufferGeometry>()
  const shape = (width: number) => {
    if (!shapes.has(width)) shapes.set(width, box(width * U - CAP.gap, CAP.height, U - CAP.gap, 0.11 * U))
    return shapes.get(width)!
  }
  const signs = legends()
  if (signs) keep(signs.map!)
  if (signs) keep(signs)
  const bump = paint(COLORS.legend, 0.7)

  const caps = KEYS.map((key, i): Cap => {
    const color = key.width === 1 || key.code === 'Space' ? COLORS.letter : COLORS.other
    const material = keep(new T.MeshStandardMaterial({ color, roughness: 0.55, emissive: color, emissiveIntensity: 0 }))
    const cap = new T.Group()
    cap.position.set((key.x - BOARD_UNITS.width / 2) * U, 0, (key.row + 0.5 - BOARD_UNITS.rows / 2) * U)
    group.add(cap)
    add(shape(key.width), material, [0, 0, 0], cap)
    if (signs && key.label) {
      const plane = keep(new T.PlaneGeometry(U * 0.86, U * 0.86))
      const uv = plane.attributes.uv
      for (let v = 0; v < uv.count; v++) {
        uv.setXY(v, (i % GRID + uv.getX(v)) / GRID, 1 - (Math.floor(i / GRID) + 1 - uv.getY(v)) / GRID)
      }
      add(plane, signs, [0, CAP.height / 2 + 0.004 * U, 0], cap).rotation.x = -Math.PI / 2
    }
    // Where the index fingers rest.
    if (key.code === 'KeyF' || key.code === 'KeyJ') add(box(0.26 * U, 0.04 * U, 0.05 * U, 0.015 * U), bump, [0, CAP.height / 2, 0.34 * U], cap)
    return { key, group: cap, material, color, down: 0 }
  })
  const place = (cap: Cap) => { cap.group.position.y = CASE_HEIGHT + CAP.height / 2 + CAP.travel * (1 - cap.down) }
  caps.forEach(place)

  return {
    group,
    step: (dt, { down, next, wrong }) => {
      let moving = false
      const shift = next?.shift ? shiftFor(next.code) : null
      for (const cap of caps) {
        const { code } = cap.key
        const target = Number(down.has(code))
        if (cap.down !== target) {
          cap.down = target ? Math.min(1, cap.down + dt / DOWN_S) : Math.max(0, cap.down - dt / UP_S)
          place(cap)
          moving ||= cap.down !== target
        }
        const lit = code === wrong ? COLORS.wrong : code === next?.code ? COLORS.next : code === shift ? COLORS.shift : null
        cap.material.color.set(lit ?? cap.color)
        cap.material.emissive.set(lit ?? cap.color)
        cap.material.emissiveIntensity = lit ? 0.55 : 0
      }
      return moving
    },
    dispose: () => {
      group.removeFromParent()
      own.forEach(thing => thing.dispose())
    },
  }
}

/** Signs to a side of their shared picture. */
const GRID = 8

/** The signs of all keys in one picture. Null where there is no canvas (tests). */
function legends(): T.MeshBasicMaterial | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  const cell = 192
  canvas.width = canvas.height = GRID * cell
  const pen = canvas.getContext('2d')
  if (!pen) return null
  pen.fillStyle = COLORS.legend
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  KEYS.forEach(({ label, shifted }, i) => {
    const x = (i % GRID + 0.5) * cell, y = (Math.floor(i / GRID) + 0.5) * cell
    const write = (text: string, size: number, up = 0) => {
      pen.font = `600 ${size}px system-ui, sans-serif`
      pen.fillText(text, x, y + up)
    }
    if (shifted) {
      write(shifted, 66, -40)
      write(label, 74, 42)
    } else write(label, label.length > 1 ? 58 : 96)
  })
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
}
