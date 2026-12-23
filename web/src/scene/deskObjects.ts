import * as T from 'three'
import { createClockTexture, createPipLaptopTexture } from './artwork'
import { Model, picture, type V3 } from './geometry'
import type { InteractiveId } from '../rooms/node_01/vision/interactions'

const halfPi = Math.PI / 2

function tagInteractive(group: T.Group, id: InteractiveId) {
  group.userData.interactiveId = id
  return group
}

export function buildLaptopSetup(at: V3, yaw: number) {
  const m = new Model()
  m.box([0, .011, 0], [.62, .022, .43], '#c6c5bd', .01, [0, 0, 0], 'metal')
  m.box([0, .023, -.04], [.52, .005, .20], '#383029', .002)
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 12; col++) {
      if (row === 3 && col > 3 && col < 8) continue
      const space = row === 3 && col === 3
      m.box([(col - 5.5 + (space ? 2 : 0)) * .042, .028, -.108 + row * .045],
        [space ? .204 : .036, .006, .036], '#595955', 0)
    }
  }
  m.box([0, .022, .13], [.21, .003, .115], '#9d9d94', .001, undefined, 'metal')
  m.box([0, .024, .13], [.202, .002, .107], '#c0c0b7', .001, undefined, 'metal')
  m.box([0, .025, -.208], [.44, .014, .016], '#4c433b', .004, [0, 0, 0], 'metal')

  const lid = new Model()
  lid.box([0, .205, 0], [.62, .41, .014], '#d2cabf', .008, [0, 0, 0], 'metal')
  lid.box([0, .205, .005], [.59, .38, .007], '#221c18', .004)
  const laptopScreenCtrl = createPipLaptopTexture()
  const screenMat = new T.MeshStandardMaterial({
    map: laptopScreenCtrl.texture,
    emissiveMap: laptopScreenCtrl.texture,
    emissive: '#fff5e3',
    emissiveIntensity: .22,
    roughness: .42,
  })
  picture(lid.group, [.55, .34], [0, .205, .010], [0, 0, 0], screenMat)
  const lidGroup = lid.finish()
  lidGroup.position.set(0, .024, -.212)
  lidGroup.rotation.x = -.24

  const laptop = m.finish()
  laptop.add(lidGroup)
  laptop.position.set(...at)
  laptop.rotation.y = yaw
  return { laptop: tagInteractive(laptop, 'macbook'), laptopDisplay: screenMat, laptopScreenCtrl }
}

export function buildDeskLamp(at: V3, yaw: number) {
  const m = new Model()
  // Matte espresso base + warm brass/walnut articulated arm + cream shade
  m.cylinder([0, .016, 0], .135, .145, .032, '#3b3029', 'metal')
  m.cylinder([.05, .036, .03], .012, .012, .014, '#a68a64', 'metal')
  m.rod([-.03, .03, -.02], [-.06, .34, -.04], .015, '#594438', 'metal')
  m.ball([-.06, .34, -.04], [.022, .022, .022], '#a68a64', [0, 0, 0], 'metal')
  m.rod([-.06, .34, -.04], [.08, .50, .06], .013, '#594438', 'metal')
  m.cylinder([.11, .45, .09], .055, .135, .16, '#ede2cf', 'clay', [.28, 0, -.26])

  const lampGroup = m.finish()
  const bulbMat = new T.MeshStandardMaterial({
    color: '#fff2d6',
    emissive: '#ffcf86',
    emissiveIntensity: 1.4,
    roughness: 0.4,
  })
  const bulb = new T.Mesh(new T.SphereGeometry(0.036, 14, 10), bulbMat)
  bulb.position.set(0.10, 0.41, 0.08)
  lampGroup.add(bulb)

  lampGroup.position.set(...at)
  lampGroup.rotation.y = yaw
  return { lampGroup: tagInteractive(lampGroup, 'lighting_lamp'), bulbMat }
}

export function buildSpeakers(placements: readonly { pos: V3; rotY: number; volumeKnob: boolean }[]) {
  const container = new T.Group()
  for (const p of placements) {
    const m = new Model()
    // Matte cream cabinets with charcoal drivers, like the bought models they stand in for.
    m.box([0, .011, 0], [.165, .022, .185], '#cfc9bd', .006, [0, 0, 0], 'soft')
    m.box([0, .155, 0], [.185, .265, .195], '#f0ede6', .016, [-.06, 0, 0], 'clay')
    m.box([0, .155, .088], [.162, .242, .022], '#e4dfd5', .008, [-.06, 0, 0], 'clay')
    // Woofer & dome tweeter
    m.cylinder([0, .105, .096], .056, .056, .016, '#2a2c30', 'soft', [halfPi - .06, 0, 0])
    m.ball([0, .105, .102], [.024, .024, .014], '#3a3d42', [-.06, 0, 0], 'clay')
    m.cylinder([0, .215, .102], .028, .028, .012, '#c9ccd0', 'metal', [halfPi - .06, 0, 0])
    if (p.volumeKnob) {
      m.cylinder([.065, .048, .102], .014, .014, .016, '#c9ccd0', 'metal', [halfPi - .06, 0, 0])
    }
    const g = m.finish()
    g.position.set(...p.pos)
    g.rotation.y = p.rotY
    container.add(g)
  }
  return tagInteractive(container, 'speakers')
}

export function buildRetroClock(at: V3, yaw: number) {
  const m = new Model()
  m.box([0, .011, 0], [.28, .022, .10], '#3b3029', .006)
  m.box([0, .095, 0], [.31, .148, .115], '#594438', .022, [-.12, 0, 0], 'clay')
  m.box([0, .096, .054], [.28, .118, .014], '#221c18', .008, [-.12, 0, 0], 'clay')
  const clockFace = createClockTexture()
  const faceMat = new T.MeshStandardMaterial({
    map: clockFace.texture,
    emissive: '#352b20',
    emissiveIntensity: 0.22,
    roughness: 0.56,
  })
  picture(m.group, [.26, .105], [0, .098, .063], [-.12, 0, 0], faceMat)
  const clockGroup = m.finish()
  clockGroup.position.set(...at)
  clockGroup.rotation.y = yaw
  return { clockGroup: tagInteractive(clockGroup, 'clock'), clockFace }
}

export function buildCoffeeMug(at: V3, yaw: number) {
  // Warm sand-cork coaster
  const base = new Model()
  base.cylinder([0, .007, 0], .092, .092, .014, '#c7af8e', 'soft')
  const cupGroup = base.finish()

  // + ceramic mug + dark espresso coffee: a group of its own on the coaster, so PIP can knock it
  // over (it tips about the rim of its foot) and it can be stood back up.
  const m = new Model()
  m.cylinder([0, .068, 0], .064, .058, .112, '#efe6d5', 'clay')
  m.cylinder([0, .122, 0], .055, .055, .008, '#3b261c', 'metal')
  // Mug handle on right side
  m.box([.074, .068, 0], [.038, .066, .018], '#efe6d5', .008)
  const mugGroup = m.finish()
  mugGroup.name = 'coffee-mug'
  // One mesh a surface, in the order first drawn: the ceramic, then the coffee.
  const coffee = mugGroup.children[1]
  if (coffee) coffee.name = 'coffee-surface'
  cupGroup.add(mugGroup)

  // Subtle translucent steam wisps (animated/paused via decorativePaused); in a holder of their own
  // that the knock hides while the mug is down.
  const steamHolder = new T.Group()
  steamHolder.name = 'coffee-steam'
  const steamGroup = new T.Group()
  steamGroup.userData.recon = 'skip'
  const steamMat = new T.MeshBasicMaterial({
    color: '#f5f0e6',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: T.DoubleSide,
  })
  for (let i = 0; i < 3; i++) {
    const plane = new T.Mesh(new T.PlaneGeometry(0.032, 0.085), steamMat)
    plane.position.set((i - 1) * 0.022, 0.175 + i * 0.025, (i % 2 === 0 ? 1 : -1) * 0.012)
    plane.rotation.y = i * 0.65
    steamGroup.add(plane)
  }
  steamHolder.add(steamGroup)
  cupGroup.add(steamHolder)
  cupGroup.position.set(...at)
  cupGroup.rotation.y = yaw
  return { cupGroup: tagInteractive(cupGroup, 'coffee'), mugGroup, steamGroup, steamHolder }
}

export function buildNotebookAndPen(at: V3, yaw: number) {
  const m = new Model()
  m.box([0, .011, 0], [.34, .022, .44], '#ebe1ce', .008, [0, 0, 0], 'soft')
  m.box([-.152, .013, 0], [.038, .024, .442], '#594438', .006)
  m.box([.08, .024, -.04], [.016, .006, .34], '#a68a64', .002)
  // Minimal pen resting diagonally on cover
  m.cylinder([.04, .028, .03], .009, .009, .24, '#3b3029', 'metal', [halfPi, 0, -.32])
  m.cylinder([.078, .028, .135], .004, .009, .03, '#c7b296', 'metal', [halfPi, 0, -.32])
  const nb = m.finish()
  nb.position.set(...at)
  nb.rotation.y = yaw
  return tagInteractive(nb, 'notebook')
}

