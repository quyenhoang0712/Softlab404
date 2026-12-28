import * as T from 'three'
import { createClockTexture, createPipLaptopTexture, seeded } from './artwork'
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
  picture(m.group, [.26, .105], [0, .098, .063], [-.12, 0, 0], faceMat).name = 'clock-face'
  const clockGroup = m.finish()
  clockGroup.position.set(...at)
  clockGroup.rotation.y = yaw
  return { clockGroup: tagInteractive(clockGroup, 'clock'), clockFace }
}

/** How many drops splash out of the mug as it lands. */
export const COFFEE_DROPS = 7
/**
 * Which way a knocked mug falls, in the coaster's frame: its -z turned this far about y. Mostly
 * across the room view rather than away from it (the mug would hide its own puddle), its handle
 * turned up off the desk, clear of PIP beside it; and toward the back of the desk pad just enough
 * that the coffee stays on the pad and does not run past its end.
 */
export const MUG_FALL_TURN = (2 * Math.PI) / 9

/**
 * The coffee a knocked-over mug spills, in the coaster's frame, hidden until it does: a glossy
 * puddle that spreads from where the lip lands (toward -z, the way the mug falls) and the drops
 * that splash out as it hits. Its material is the Kapton tape's kind (standard, see-through,
 * double-sided), so it needs no shader of its own when it first shows.
 */
function coffeeSpill() {
  const spill = new T.Group()
  spill.name = 'coffee-spill'
  spill.userData.recon = 'skip'
  const coffee = new T.MeshStandardMaterial({
    color: '#4a2716', roughness: 0.1, metalness: 0, transparent: true, opacity: 0.9, side: T.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  })
  // An uneven puddle: a round blob with a few lobes, longer away from the mug.
  const rand = seeded(53)
  const shape = new T.Shape()
  const lobes = [0, 1, 2, 3].map(() => [rand() * Math.PI * 2, 0.04 + rand() * 0.05] as const)
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2
    let r = 1
    for (const [phase, depth] of lobes) r += depth * Math.sin(a * 3 + phase) * 0.6 + depth * 0.4 * Math.sin(a * 5 + phase * 2)
    // Wide enough to show either side of the fallen mug, and well out past its lip.
    const x = Math.cos(a) * r * 0.1, z = Math.sin(a) * r * 0.11
    if (i === 0) shape.moveTo(x, z)
    else shape.lineTo(x, z)
  }
  const puddleGeometry = new T.ShapeGeometry(shape, 6)
  puddleGeometry.rotateX(Math.PI / 2)
  // Spreads out from the lip: most of it beyond, some back under the mug.
  puddleGeometry.translate(0, 0, -0.075)
  const puddle = new T.Mesh(puddleGeometry, coffee)
  puddle.name = 'coffee-puddle'
  puddle.receiveShadow = true
  const anchor = new T.Group()
  anchor.name = 'coffee-puddle-anchor'
  anchor.position.set(0, 0.0012, -0.16)
  anchor.add(puddle)
  // A wet sheen across it, toward the light: what makes it read as liquid, not a stain or a shadow.
  const sheen = new T.Mesh(puddleGeometry, new T.MeshStandardMaterial({
    color: '#c49a72', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.28, side: T.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false,
  }))
  sheen.name = 'coffee-sheen'
  sheen.scale.set(0.45, 1, 0.3)
  sheen.position.set(0.012, 0.0004, -0.07)
  sheen.raycast = () => {}
  anchor.add(sheen)
  spill.add(anchor)
  const dropGeometry = new T.SphereGeometry(0.008, 8, 6)
  for (let i = 0; i < COFFEE_DROPS; i++) {
    const drop = new T.Mesh(dropGeometry, coffee)
    drop.name = 'coffee-drop'
    drop.raycast = () => {}
    spill.add(drop)
  }
  spill.visible = false
  // Laid out along -z: turned the way the mug falls.
  spill.rotation.y = MUG_FALL_TURN
  return spill
}

/** A wisp of steam: white, fading out toward the edges. */
function steamWisp(w = 32, h = 64) {
  const data = new Uint8Array(w * h * 4).fill(255)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = Math.min(1, Math.hypot((x + 0.5) / w * 2 - 1, (y + 0.5) / h * 2 - 1))
    data[(y * w + x) * 4 + 3] = Math.round(255 * (1 - r * r * (3 - 2 * r)))
  }
  const map = new T.DataTexture(data, w, h)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function buildCoffeeMug(at: V3, yaw: number) {
  // Warm sand-cork coaster
  const base = new Model()
  base.add(new T.CylinderGeometry(.092, .092, .014, 64), '#c7af8e', [0, .007, 0], undefined, undefined, 'soft')
  const cupGroup = base.finish()

  // + ceramic mug + dark espresso coffee: a group of its own on the coaster, so PIP can knock it
  // over (it tips about the rim of its foot) and it can be stood back up.
  const m = new Model()
  m.add(new T.CylinderGeometry(.064, .058, .112, 64), '#efe6d5', [0, .068, 0])
  m.add(new T.CylinderGeometry(.055, .055, .008, 64), '#3b261c', [0, .122, 0], undefined, undefined, 'metal')
  // Mug handle on right side
  m.add(new T.TorusGeometry(.026, .0085, 12, 28, Math.PI), '#efe6d5', [.06, .068, 0], [0, 0, -halfPi], [1.1, 1, 1])
  const mugGroup = m.finish()
  mugGroup.name = 'coffee-mug'
  // One mesh a surface, in the order first drawn: the ceramic, then the coffee.
  const coffee = mugGroup.children[1]
  if (coffee) coffee.name = 'coffee-surface'
  cupGroup.add(mugGroup)

  // Subtle translucent steam wisps (useRoomAmbient moves them); in a holder of their own
  // that the knock hides while the mug is down.
  const steamHolder = new T.Group()
  steamHolder.name = 'coffee-steam'
  const steamGroup = new T.Group()
  steamGroup.userData.recon = 'skip'
  const wisp = steamWisp()
  const steamMat = new T.MeshBasicMaterial({
    map: wisp,
    color: '#f5f0e6',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: T.DoubleSide,
  })
  for (let i = 0; i < 3; i++) {
    const plane = new T.Mesh(new T.PlaneGeometry(0.05, 0.11), steamMat)
    plane.position.set((i - 1) * 0.022, 0.175 + i * 0.025, (i % 2 === 0 ? 1 : -1) * 0.012)
    plane.rotation.y = i * 0.65
    steamGroup.add(plane)
  }
  steamHolder.add(steamGroup)
  cupGroup.add(steamHolder)
  const spill = coffeeSpill()
  cupGroup.add(spill)
  cupGroup.position.set(...at)
  cupGroup.rotation.y = yaw
  return { cupGroup: tagInteractive(cupGroup, 'coffee'), mugGroup, steamGroup, steamHolder, spill }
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

