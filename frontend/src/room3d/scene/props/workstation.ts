import * as T from 'three'
import { Interior, deskWalnut, iron, placement, walnut } from '../interior'
import { Model, picture, type V3 } from '../geometry'
import type { PropSlot } from './hybridProps'
import { robotDrawer, robotDrawerLayer, robotDrawerRig, robotSlotAt } from './robotDrawers'
import { buildCoffeeMug, buildDeskLamp, buildLaptopSetup, buildStudyBook, buildRetroClock, buildSpeakers } from './deskObjects'

import {
  deskHeight, deskLeft, deskRight, deskFront, deskBack, monitorPosition, monitorYaw, monitorScale,
  lampPosition, lampYaw, laptopFoot, laptopRise, laptopYaw, miniPosition, clockPosition, notebookPosition, notebookYaw, coffeePosition,
  speakerLeft, speakerRight, offset, deskFrameElements, monitorWorldPosition, monitorWorldYaw,
  riserTop, riserLeft, riserRight, clockYaw, clockScale, keyboardPosition, deskPieceScale, CV_DESK, PEDESTAL, pedestalX,
} from '../workstationLayout'

/** The desk frame as a matrix: it stands the whole workstation along the window wall. */
export function deskFrame() {
  return new T.Matrix4().fromArray(deskFrameElements())
}

/**
 * The CV desk's top left drawer, in its pedestal's frame (`base`): the front and handle, and behind
 * them a shallow tray holding what lives in it (two pens, a pad of sticky notes, a USB stick, an SD
 * card case). All of it tagged desk-drawer; RoomMotion slides the layer out along the desk's depth.
 */
function deskDrawer(
  part: (...args: Parameters<Interior['part']>) => void,
  rod: (...args: Parameters<Interior['rod']>) => void,
  base: T.Matrix4,
  w: number,
  d: number,
  y: number,
) {
  const id = 'desk-drawer' as const
  const front = d / 2
  part('board', 'wood', '#a58563', [0, y, front], [w - 0.035, 0.185, 0.03], undefined, base, id)
  part('board', 'metal', iron, [0, y + 0.048, front + 0.017], [w * 0.41, 0.013, 0.02], undefined, base, id)
  // The tray: 0.32 m deep, its floor 7 cm under the front's top edge.
  const floor = y - 0.07, inner = w - 0.08, depth = 0.32, back = front - 0.015 - depth
  part('board', 'wood', '#c9b08c', [0, floor, (front - 0.015 + back) / 2], [inner, 0.008, depth], undefined, base, id)
  for (const s of [-1, 1]) part('board', 'wood', '#b89b76', [s * (inner / 2 - 0.006), floor + 0.045, (front - 0.015 + back) / 2], [0.012, 0.09, depth], undefined, base, id)
  part('board', 'wood', '#b89b76', [0, floor + 0.045, back + 0.006], [inner, 0.09, 0.012], undefined, base, id)
  // What is in it, toward the front, where it shows with the drawer out.
  const on = floor + 0.004
  const pen = (z: number, color: string) => {
    const a: V3 = [-0.075, on + 0.005, front - z], b: V3 = [0.065, on + 0.005, front - z - 0.012]
    const p0 = new T.Vector3(...a).applyMatrix4(base), p1 = new T.Vector3(...b).applyMatrix4(base)
    rod(p0.toArray() as V3, p1.toArray() as V3, 0.009, color, undefined, 'matte')
  }
  pen(0.055, '#2c2e33')
  pen(0.075, '#b5523b')
  part('board', 'matte', '#f2d27a', [-0.09, on + 0.006, front - 0.16], [0.076, 0.012, 0.076], [0, 0.2, 0], base, id)
  part('board', 'matte', '#d9d5cc', [0.09, on + 0.004, front - 0.14], [0.052, 0.008, 0.018], [0, -0.35, 0], base, id)
  part('board', 'matte', '#3a3a37', [0.06, on + 0.005, front - 0.215], [0.045, 0.01, 0.06], [0, 0.15, 0], base, id)
}

export function workstation(scene: Interior) {
  // Parts are authored in the desk frame (see workstationLayout) and carried into the room here.
  const frame = deskFrame()
  const part = (...[shape, finish, color, at, size, rotation, parent, id]: Parameters<Interior['part']>) =>
    scene.part(shape, finish, color, at, size, rotation, parent ? frame.clone().multiply(parent) : frame, id)
  const rod = (...[a, b, diameter, color, parent, finish]: Parameters<Interior['rod']>) =>
    scene.rod(a, b, diameter, color, parent ? frame.clone().multiply(parent) : frame, finish)
  const desk = new T.Group()
  desk.applyMatrix4(frame)
  scene.root.add(desk)

  // One straight 3.85 × 0.78 m top, 5 cm thick, 0.75 m high, between two drawer pedestals.
  // The rear apron conceals the power channel.
  const K = deskPieceScale
  const deskLength = deskRight - deskLeft
  const deskX = (deskLeft + deskRight) / 2
  const { top } = CV_DESK
  part('board', 'wood', deskWalnut, [deskX, deskHeight - top / 2, (deskFront + deskBack) / 2], [deskLength, top, deskFront - deskBack])
  part('board', 'metal', iron, [deskX, deskHeight - top - 0.05, deskBack + 0.1], [deskLength - 0.14, 0.1, 0.1])
  const pedestalWidth = PEDESTAL.width, pedestalDepth = deskFront - deskBack - 0.08, body = deskHeight - top
  const pedestalBase = (k: number) => placement([pedestalX[k], 0, deskFront - 0.05 - pedestalDepth / 2])
  for (const k of [0, 1]) {
    const w = pedestalWidth, d = pedestalDepth
    const base = pedestalBase(k)
    part('board', 'wood', '#574435', [0, 0.04, 0], [w - 0.06, 0.08, d - 0.06], undefined, base)
    part('board', 'wood', walnut, [0, (0.06 + body) / 2, 0], [w, body - 0.06, d], undefined, base)
    for (let i = 0; i < 3; i++) {
      const y = PEDESTAL.rows[i], wood = i === 2 ? '#a58563' : '#967556', slot = robotSlotAt(k, i)
      // The left pedestal's top drawer opens (the desk-drawer): it is built on its own below.
      if (k === 0 && i === 2) {
        // The dark opening it leaves when it slides out; hidden behind its front while shut.
        part('board', 'matte', '#17120e', [0, y, d / 2 + 0.0005], [w - 0.06, 0.165, 0.001], undefined, base)
        scene.layer('deskDrawer', () => deskDrawer(part, rod, base, w, d, y))
        continue
      }
      if (slot) {
        part('board', 'matte', '#17120e', [0, y, d / 2 + 0.0005], [w - 0.06, 0.165, 0.001], undefined, base)
        scene.layer(robotDrawerLayer(slot), () => robotDrawer(part, slot, base, w, d, y, wood))
        continue
      }
      part('board', 'wood', wood, [0, y, d / 2], [w - 0.035, 0.185, 0.03], undefined, base)
      part('board', 'metal', iron, [0, y + 0.048, d / 2 + 0.017], [w * 0.41, 0.013, 0.02], undefined, base)
    }
  }
  // A walnut riser lifts the display; the bay under it holds the clock.
  const riserZ = monitorPosition[2] - 0.035, riserDepth = 0.28, riserLength = riserRight - riserLeft
  const riserX = (riserLeft + riserRight) / 2
  part('board', 'wood', deskWalnut, [riserX, riserTop - 0.0125, riserZ], [riserLength, 0.025, riserDepth])
  // Legs only at the ends, so the bay underneath stays open for the clock.
  for (const x of [riserLeft + 0.02, riserRight - 0.02]) {
    part('board', 'wood', walnut, [x, (deskHeight + riserTop - 0.025) / 2, riserZ], [0.025, riserTop - 0.025 - deskHeight, riserDepth - 0.02])
  }

  // Desk pad, keyboard and mouse, drawn a third over size and scaled to life about the keyboard.
  const kb = placement(keyboardPosition).scale(new T.Vector3(K, K, K))
  const matTop = 0.018
  part('board', 'fabric', '#a99a80', [0.16, 0.009, 0], [1.82, 0.018, 0.56], undefined, kb)
  // The keyboard and the mouse are layers of their own: the .glb ones replace them.
  scene.layer('keyboard', () => {
    part('pillow', 'matte', '#c4b6a0', [0, matTop + 0.033, 0], [0.87, 0.066, 0.311], undefined, kb, 'keyboard')
    const keyColors = ['#f2e6d1', '#e1d4be', '#ddd1ba', '#ad987a']
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 14; col++) {
        if (row === 3 && col > 2 && col < 9) continue
        const space = row === 3 && col === 2
        part(
          'board',
          'matte',
          keyColors[col === 0 || col === 13 ? 3 : (row + col) % 3],
          [-0.39 + col * 0.06 + (space ? 0.18 : 0), matTop + 0.079, -0.099 + row * 0.066],
          [space ? 0.414 : 0.052, 0.035, 0.052],
          undefined,
          kb,
          'keyboard',
        )
      }
  })
  scene.layer('mouse', () => {
    part('pillow', 'matte', '#e8ddc9', [0.62, matTop + 0.054, 0], [0.157, 0.108, 0.235], [0, -0.035, 0], kb)
    part('board', 'metal', '#938774', [0.62, matTop + 0.107, -0.026], [0.012, 0.009, 0.046], undefined, kb)
  })

  // The stand and the compute node are layers of their own: the .glb monitor and Mac Studio replace them.
  scene.layer('monitorStand', () => {
    const stand = placement([monitorPosition[0], riserTop, monitorPosition[2]], monitorYaw)
    const mountY = monitorPosition[1] - riserTop
    const caseBack = -0.0495 * monitorScale
    part('board', 'metal', iron, [0, 0.012, -0.08], [0.26, 0.024, 0.17], undefined, stand)
    part('board', 'metal', '#716f64', [0, mountY / 2, -0.075], [0.05, mountY, 0.04], undefined, stand)
    part('board', 'metal', iron, [0, mountY, (caseBack - 0.075) / 2],
      [0.1, 0.09, 0.075 + caseBack + 0.006], undefined, stand)
  })

  scene.layer('computeNode', () => {
    const mini = placement(miniPosition).scale(new T.Vector3(K, K, K))
    part('board', 'matte', iron, [0, 0.008, 0], [0.255, 0.016, 0.255], undefined, mini, 'compute_node')
    part('board', 'metal', '#bcbdb6', [0, 0.065, 0], [0.304, 0.102, 0.304], undefined, mini, 'compute_node')
    for (const x of [-0.068, -0.018]) {
      part('block', 'matte', '#343a35', [x, 0.060, 0.152], [0.031, 0.010, 0.002], undefined, mini, 'compute_node')
    }
  })
  const statusLedMat = new T.MeshStandardMaterial({
    color: '#d9c4a5',
    emissive: '#91a187',
    emissiveIntensity: 0.9,
    roughness: 0.3,
  })
  const ledMesh = new T.Mesh(new T.SphereGeometry(0.0055, 8, 6), statusLedMat)
  ledMesh.position.set(miniPosition[0] + 0.104 * K, miniPosition[1] + 0.060 * K, miniPosition[2] + 0.154 * K)
  ledMesh.raycast = () => {}
  desk.add(ledMesh)

  const riser = placement(laptopFoot, laptopYaw)
  part('board', 'metal', '#999d97', [0, 0.008, 0], [0.32, 0.016, 0.25], undefined, riser, 'macbook')
  for (const x of [-0.13, 0.13]) {
    rod([x, 0.014, 0.08], [x, laptopRise - 0.012, -0.07], 0.022, '#90958e', riser)
    part('board', 'metal', '#bdbeb8', [x, laptopRise - 0.009, 0], [0.05, 0.018, 0.26], undefined, riser, 'macbook')
  }
  const { laptop, laptopDisplay, laptopScreenCtrl } = buildLaptopSetup(offset(laptopFoot, 0, laptopRise, 0), laptopYaw)
  const { lampGroup, bulbMat } = buildDeskLamp(lampPosition, lampYaw)
  const { clockGroup, clockFace } = buildRetroClock(clockPosition, clockYaw)
  clockGroup.scale.setScalar(K * clockScale)
  const speakers = buildSpeakers([
    { pos: speakerRight, rotY: -0.21, volumeKnob: true },
    { pos: speakerLeft, rotY: 0.21, volumeKnob: false },
  ])
  const studyBook = buildStudyBook(notebookPosition, notebookYaw)
  // On the desk pad (its top 18 mm drawn, scaled with the rest), not sunk into it.
  const { cupGroup, mugGroup, steamGroup, steamHolder, spill } = buildCoffeeMug(offset(coffeePosition, 0, 0.018 * K, 0), -0.35)
  for (const piece of [laptop, lampGroup, studyBook.group, cupGroup, ...speakers.children]) piece.scale.setScalar(K)
  desk.add(cupGroup, laptop, lampGroup, clockGroup, speakers, studyBook.group)
  const robotDrawers = robotDrawerRig(scene, frame, k => ({ base: pedestalBase(k), d: pedestalDepth, rowY: i => PEDESTAL.rows[i] }))
  return {
    /** The four drawers with the robot's parts, and their labels. */
    robotDrawers,
    steamGroup,
    /** The mug on its coaster (in the coaster's frame) and the steam's holder: PIP can knock it over. */
    mug: { cup: cupGroup, mug: mugGroup, steam: steamHolder, spill },
    laptopDisplay,
    laptopScreenCtrl,
    statusLedMat,
    lampBulb: bulbMat,
    clockFace,
    studyBook,
    /** Procedural pieces that .glb models stand in for. */
    standIns: { laptop, speakers, lamp: lampGroup, statusLed: ledMesh },
  }
}

function displayHousing(display: T.Material, at: V3, yaw: number) {
  const m = new Model()
  m.box([0, 0, -0.01], [1.71, 0.963, 0.079], '#9c9c90', 0.037, undefined, 'metal')
  m.box([0, 0, 0.033], [1.684, 0.938, 0.021], '#303630', 0.01)
  picture(m.group, [1.61, 0.86], [0, 0, 0.045], [0, 0, 0], display)
  const monitor = m.finish()
  monitor.position.set(...at)
  monitor.scale.setScalar(monitorScale)
  monitor.rotation.y = yaw
  return monitor
}

export function makeMonitor() {
  const display = new T.MeshStandardMaterial({ color: '#222822', emissive: '#424a3c', roughness: 0.65 })
  // The screen sits 1.5 mm in front of the bezel and under the live DOM screen: the reconstruction
  // leaves it alone (no clay, no edges, no emissive rescale; RoomScene damps its glow itself).
  display.userData.recon = 'skip'
  const monitor = displayHousing(display, monitorWorldPosition, monitorWorldYaw)
  // Only the outline of the monitor is drafted, so no bezel or screen edge is drawn across the screen.
  monitor.userData.reconEdges = 'bbox'
  monitor.userData.interactiveId = 'main_computer'

  const bar = new Model()
  bar.box([0, 0.479, -0.006], [0.11, 0.044, 0.14], iron, 0.013)
  bar.cylinder([0, 0.511, 0.057], 0.018, 0.018, 0.83, iron, 'metal', [0, 0, Math.PI / 2])
  const lightBarStrip = new T.MeshStandardMaterial({ color: '#ede3ca', emissive: '#ffd28e', emissiveIntensity: 1 })
  picture(bar.group, [0.76, 0.019], [0, 0.507, 0.073], [0, 0, 0], lightBarStrip)
  const head = bar.finish()
  head.userData.interactiveId = 'lighting_bar'
  // The bezel and back, without the screen under the DOM surface or the light bar: what a .glb replaces.
  const housing = monitor.children.filter(child => (child as T.Mesh).material !== display)
  monitor.add(head)
  return { monitor, display, lightBarStrip, housing }
}

/**
 * The .glb monitor, inside the procedural monitor group so the live screen, the light bar and the
 * focus camera keep working: its glass is centred on the DOM surface, 1.5 cm behind it.
 */
export function monitorPropSlot(monitor: T.Group, housing: T.Object3D[], stand: T.Object3D): PropSlot {
  return {
    id: 'monitor',
    parent: monitor,
    at: [0, 0, 0],
    yaw: 0,
    fallback: [...housing, stand],
    place: prop => {
      const glass = prop.boxOf(/layar/) ?? new T.Box3().setFromCenterAndSize(new T.Vector3(0, prop.size.y / 2, 0), prop.size)
      const centre = glass.getCenter(new T.Vector3())
      const k = 1 / monitorScale // metres to the monitor group's units
      prop.object.scale.setScalar(k)
      prop.object.position.set(-centre.x * k, -centre.y * k, 0.04 - glass.max.z * k)
    },
  }
}
