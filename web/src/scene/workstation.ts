import * as T from 'three'
import { Interior, halfPi, iron, placement, walnut } from './interior'
import { Model, picture, type V3 } from './geometry'
import { createSecondaryTerminalTexture } from './artwork'
import { buildCoffeeMug, buildDeskLamp, buildLaptopSetup, buildNotebookAndPen, buildRetroClock, buildSpeakers } from './deskObjects'

import {
  deskHeight, monitorPosition, monitorYaw, monitorScale, secondaryPosition, secondaryYaw, lampPosition,
  laptopFoot, laptopRise, laptopYaw, miniPosition, clockPosition, notebookPosition, coffeePosition, speakerLeft, speakerRight, offset,
} from './workstationLayout'

export function workstation(scene: Interior) {
  // Butt-jointed tops meet over the left pedestal. The rear apron conceals the power channel.
  scene.part('board', 'wood', walnut, [-1.49, 0.941, -2.185], [4.36, 0.098, 1.16])
  scene.part('board', 'wood', walnut, [-3.128, 0.941, -0.527], [1.085, 0.098, 2.156])
  scene.part('board', 'metal', iron, [-1.42, 0.82, -2.54], [4.18, 0.16, 0.14])
  for (const [x, z, w, d, yaw] of [
    [0.29, -2.22, 0.71, 0.91, 0],
    [-3.13, 0.07, 0.88, 0.63, halfPi],
  ]) {
    const base = placement([x, 0, z], yaw)
    scene.part('board', 'wood', '#574435', [0, 0.086, 0], [w - 0.1, 0.15, d - 0.1], undefined, base)
    scene.part('board', 'wood', walnut, [0, 0.5, 0], [w, 0.8, d], undefined, base)
    for (let i = 0; i < 3; i++) {
      const y = 0.24 + i * 0.25
      scene.part('board', 'wood', i === 2 ? '#a58563' : '#967556', [0, y, d / 2], [w - 0.055, 0.228, 0.047], undefined, base)
      scene.part('board', 'metal', iron, [0, y + 0.058, d / 2 + 0.025], [w * 0.41, 0.019, 0.031], undefined, base)
    }
  }
  scene.part('board', 'wood', walnut, [-3.56, 0.48, -2.22], [0.081, 0.88, 1.02])
  const keyboardX = monitorPosition[0], keyboardZ = -1.965
  const matTop = deskHeight + 0.018
  scene.part('board', 'fabric', '#a99a80', [keyboardX + 0.16, deskHeight + 0.009, keyboardZ], [1.82, 0.018, 0.56])
  scene.part('pillow', 'matte', '#c4b6a0', [keyboardX, matTop + 0.033, keyboardZ], [0.87, 0.066, 0.311])
  const keyColors = ['#f2e6d1', '#e1d4be', '#ddd1ba', '#ad987a']
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 14; col++) {
      if (row === 3 && col > 2 && col < 9) continue
      const space = row === 3 && col === 2
      scene.part(
        'board',
        'matte',
        keyColors[col === 0 || col === 13 ? 3 : (row + col) % 3],
        [keyboardX - 0.39 + col * 0.06 + (space ? 0.18 : 0), matTop + 0.079, keyboardZ - 0.099 + row * 0.066],
        [space ? 0.414 : 0.052, 0.035, 0.052],
      )
    }
  const mouseX = keyboardX + 0.62
  scene.part('pillow', 'matte', '#e8ddc9', [mouseX, matTop + 0.054, keyboardZ], [0.157, 0.108, 0.235], [0, -0.035, 0])
  scene.part('board', 'metal', '#938774', [mouseX, matTop + 0.107, keyboardZ - 0.026], [0.012, 0.009, 0.046])

  for (const [position, yaw] of [[monitorPosition, monitorYaw], [secondaryPosition, secondaryYaw]] as const) {
    const stand = placement([position[0], deskHeight, position[2]], yaw)
    const mountY = position[1] - deskHeight
    const caseBack = -0.0495 * monitorScale
    scene.part('board', 'metal', iron, [0, 0.018, -0.13], [0.48, 0.036, 0.29], undefined, stand)
    scene.part('board', 'metal', '#716f64', [0, mountY / 2, -0.11], [0.088, mountY, 0.073], undefined, stand)
    scene.part('board', 'metal', iron, [0, mountY, (caseBack - 0.11) / 2],
      [0.17, 0.14, 0.11 + caseBack + 0.006], undefined, stand)
  }

  const secondaryScreenCtrl = createSecondaryTerminalTexture()
  const screen = new T.MeshStandardMaterial({
    map: secondaryScreenCtrl.texture,
    emissiveMap: secondaryScreenCtrl.texture,
    emissive: '#e7ecd8',
    emissiveIntensity: 0.45,
    roughness: 0.34,
  })
  const secondary = displayHousing(screen, secondaryPosition, secondaryYaw)
  secondary.userData.interactiveId = 'macbook'
  scene.root.add(secondary)

  const mini = placement(miniPosition)
  scene.part('board', 'matte', iron, [0, 0.008, 0], [0.255, 0.016, 0.255], undefined, mini, 'compute_node')
  scene.part('board', 'metal', '#bcbdb6', [0, 0.065, 0], [0.304, 0.102, 0.304], undefined, mini, 'compute_node')
  for (const x of [-0.068, -0.018]) {
    scene.part('block', 'matte', '#343a35', [x, 0.060, 0.152], [0.031, 0.010, 0.002], undefined, mini, 'compute_node')
  }
  const statusLedMat = new T.MeshStandardMaterial({
    color: '#d9c4a5',
    emissive: '#91a187',
    emissiveIntensity: 0.9,
    roughness: 0.3,
  })
  const ledMesh = new T.Mesh(new T.SphereGeometry(0.0055, 8, 6), statusLedMat)
  ledMesh.position.set(miniPosition[0] + 0.104, miniPosition[1] + 0.060, miniPosition[2] + 0.154)
  ledMesh.raycast = () => {}
  scene.root.add(ledMesh)

  const riser = placement(laptopFoot, laptopYaw)
  scene.part('board', 'metal', '#999d97', [0, 0.011, 0], [0.41, 0.022, 0.32], undefined, riser, 'macbook')
  for (const x of [-0.17, 0.17]) {
    scene.rod([x, 0.019, 0.11], [x, laptopRise - 0.017, -0.09], 0.032, '#90958e', riser)
    scene.part('board', 'metal', '#bdbeb8', [x, laptopRise - 0.013, 0], [0.065, 0.026, 0.34], undefined, riser, 'macbook')
  }
  const { laptop, laptopDisplay, laptopScreenCtrl } = buildLaptopSetup(offset(laptopFoot, 0, laptopRise, 0), laptopYaw)
  const { lampGroup, bulbMat } = buildDeskLamp(lampPosition, 0.85)
  const { clockGroup, clockFace } = buildRetroClock(clockPosition, 0)
  const speakers = buildSpeakers([
    { pos: speakerRight, rotY: -0.21, volumeKnob: true },
    { pos: speakerLeft, rotY: 0.21, volumeKnob: false },
  ])
  const notebook = buildNotebookAndPen(notebookPosition, 1.03)
  const { cupGroup, steamGroup } = buildCoffeeMug(coffeePosition, -0.35)
  scene.root.add(cupGroup, laptop, lampGroup, clockGroup, speakers, notebook)
  return {
    steamGroup,
    laptopDisplay,
    laptopScreenCtrl,
    secondaryDisplay: screen,
    secondaryScreenCtrl,
    statusLedMat,
    lampBulb: bulbMat,
    clockFace,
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
  const monitor = displayHousing(display, monitorPosition, monitorYaw)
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
  monitor.add(head)
  return { monitor, display, lightBarStrip }
}
