import * as T from 'three'
import { Model, picture, type V3 } from '../geometry'
import { brass, halfPi, walnut } from '../interior'
import { buildPorscheGT3RS } from './porscheModel'
import { brunoJerseyPoster } from '../archive/personalArtwork'
import { shelfLevels } from './library'
import type { PropSlot } from './hybridProps'
import { makeInteractive } from '../hitbox'
import { vinylRecord } from './recordPlayer'

/** A warm, shadowless fill light that brings a display compartment forward. */
export interface AccentLight {
  light: T.PointLight
  /** Intensity at full brightness, before the time-of-day factor. */
  base: number
  /** One of the warm pools over the lab bench: the bench lamp's switch turns it off with the lamp. */
  bench?: boolean
}

function accent(at: V3, base: number, distance: number): AccentLight {
  const light = new T.PointLight('#ffc98c', base, distance, 2)
  light.position.set(...at)
  light.castShadow = false
  return { light, base }
}

/** Centre of a compartment, in the bookcase's own frame (see `bookcase`). */
function cell(width: number, bays: number, bay: number, row: number, depth: number): T.Vector3 {
  const span = width / bays
  const left = -width / 2 + bay * span + 0.063
  return new T.Vector3(left + (span - 0.12) / 2, shelfLevels[row] + 0.032, depth)
}

/** A walnut-plinth turntable; clicking it toggles the background music. */
function turntable() {
  const m = new Model()
  m.box([0, 0.03, 0], [0.42, 0.06, 0.3], walnut, 0.01)
  m.box([0, 0.061, 0], [0.4, 0.004, 0.28], '#2a2522', 0.002)
  for (const x of [-0.18, 0.18]) for (const z of [-0.12, 0.12]) m.cylinder([x, 0.004, z], 0.016, 0.018, 0.012, '#1a1816')
  // Tonearm: pivot, counterweight, arm and headshell resting near the lead-in groove.
  m.cylinder([0.15, 0.08, -0.1], 0.014, 0.016, 0.036, '#bdb9b1', 'metal')
  m.cylinder([0.15, 0.095, -0.135], 0.012, 0.012, 0.028, '#6f6b65', 'metal', [halfPi, 0, 0])
  m.rod([0.15, 0.097, -0.1], [0.07, 0.083, 0.09], 0.004, '#c9c5bd')
  m.box([0.064, 0.08, 0.102], [0.018, 0.008, 0.03], '#26231f', 0.002, [0, 0.4, 0])
  m.cylinder([-0.16, 0.066, 0.12], 0.009, 0.009, 0.01, brass, 'metal')
  const deck = m.finish()

  // The platter and record turn while music plays.
  const record = new T.Group()
  const platter = new Model()
  platter.cylinder([0, 0.07, 0], 0.135, 0.135, 0.014, '#9f9c95', 'metal')
  record.add(platter.finish())
  const vinyl = vinylRecord(0.13, 0.003)
  vinyl.position.y = 0.077
  record.add(vinyl)
  record.position.set(-0.04, 0, 0)

  const group = new T.Group()
  group.add(deck, record)
  group.userData.interactiveId = 'turntable'
  group.userData.reconEdges = 'bbox'
  return { group, record, vinyl }
}

/** The inside of a compartment in world space, between its shelves, side panels and back. */
function compartment(base: T.Matrix4, width: number, bays: number, bay: number, row: number, rows = 1, depth: readonly [number, number] = [-0.128, 0.3]): T.Box3 {
  const span = width / bays
  const centre = -width / 2 + bay * span + 0.063 + (span - 0.12) / 2
  const half = (span - 0.13) / 2
  const box = new T.Box3()
  for (const x of [centre - half, centre + half])
    for (const y of [shelfLevels[row] + 0.03, shelfLevels[row + rows] - 0.045])
      for (const z of depth) box.expandByPoint(new T.Vector3(x, y, z).applyMatrix4(base))
  return box
}

/** The white 911 on the shelf itself, angled three-quarters to the room. */
function porscheDisplay() {
  const group = new T.Group()
  const car = buildPorscheGT3RS(0.92)
  // Along the shelf, nose turned 0.3 rad out toward the room.
  car.rotation.y = halfPi - 0.3
  group.add(car)
  group.userData.reconEdges = 'bbox'
  return { group, car }
}

/** The red #8 shirt in a walnut shadow-box frame, leaning on the bookcase back. */
function jerseyFrame() {
  const w = 0.32, h = 0.4
  const group = new T.Group()
  const frame = new Model()
  frame.box([0, h / 2, -0.012], [w, h, 0.03], walnut, 0.006)
  group.add(frame.finish())
  const poster = brunoJerseyPoster()
  poster.anisotropy = 8
  picture(group, [w - 0.04, h - 0.04], [0, h / 2, 0.0035], [0, 0, 0], new T.MeshStandardMaterial({ map: poster, roughness: 0.55 }))
  group.rotation.x = -0.08
  group.userData.reconEdges = 'bbox'
  return group
}

/**
 * Display pieces for the two bookcases: in the window-wall bookcase the turntable in the tall
 * double compartment at the bottom (its shelf 1 is left out) and the 911 above it; the framed
 * shirt in the back bookcase. Each compartment has its own warm accent light.
 * Positions are in the bookcases' drawn units; their frames scale them to metres.
 */
export function shelfDisplays(
  root: T.Group,
  side: { base: T.Matrix4; width: number; yaw: number; scale: number },
  back: { base: T.Matrix4; width: number; yaw: number; scale: number },
  withLights: boolean,
) {
  const place = (object: T.Object3D, frame: { base: T.Matrix4; yaw: number }, local: T.Vector3) => {
    object.position.copy(local.applyMatrix4(frame.base))
    object.rotation.y += frame.yaw
    root.add(object)
    return object.position.clone()
  }
  const lights: AccentLight[] = []
  const lightAt = (frame: { base: T.Matrix4 }, local: T.Vector3, base: number) => {
    if (!withLights) return
    const a = accent(local.applyMatrix4(frame.base).toArray() as V3, base, 1.0)
    root.add(a.light)
    lights.push(a)
  }

  const { group: carDisplay, car } = porscheDisplay()
  // The 911 is a station: the built-in car and the bought one carry the same tag.
  makeInteractive(carDisplay, 'porsche-911', 0.008)
  carDisplay.scale.setScalar(side.scale)
  const carAt = place(carDisplay, side, cell(side.width, 1, 0, 2, 0.1))
  lightAt(side, cell(side.width, 1, 0, 2, 0.32).setY(shelfLevels[3] - 0.1), 0.1)

  const { group: deck, record, vinyl } = turntable()
  deck.scale.setScalar(side.scale)
  const deckAt = place(deck, side, cell(side.width, 1, 0, 0, 0.0875))
  lightAt(side, cell(side.width, 1, 0, 0, 0.32).setY(shelfLevels[2] - 0.1), 0.1)

  const shirt = jerseyFrame()
  shirt.scale.setScalar(back.scale)
  place(shirt, back, cell(back.width, 1, 0, 1, -0.02))
  lightAt(back, cell(back.width, 1, 0, 1, 0.32).setY(shelfLevels[2] - 0.1), 0.1)

  // The bought turntable brings its own base, and stands
  // wholly on the shelf: between the back panel's face and the shelf's front edge, nothing proud.
  const turntableSpace = compartment(side.base, side.width, 1, 0, 0, 2, [-0.145, 0.32])
  const slots = {
    porsche: {
      id: 'porsche',
      parent: root,
      at: carAt.toArray() as V3,
      yaw: side.yaw + car.rotation.y,
      fallback: [car],
      interactiveId: 'porsche-911',
      within: compartment(side.base, side.width, 1, 0, 2),
    },
    turntable: {
      id: 'turntable',
      parent: root,
      at: deckAt.toArray() as V3,
      yaw: side.yaw,
      fallback: [deck],
      interactiveId: 'turntable',
      within: turntableSpace,
    },
  } satisfies Record<string, PropSlot>
  return { record, vinyl, lights, slots }
}
