import * as T from 'three'
import {
  architecture, backBookcaseX, backBookcaseZ, bookcaseDepthScale, bookcaseDrawnWidth, bookcaseScale, floorPlantPosition,
  wallRack as wallRackSpot,
  rugPosition, rugSize, shadows, sideBookcasePosition,
} from './architecture'
import { glassBoard } from './glassboard'
import { labBench } from './labBench'
import { labGear } from './labGear'
import { shelfDisplays, type AccentLight } from './displays'
import { benchToWorld } from './architecture'
import { seeded, texture } from './artwork'
import type { PropSlot } from './hybridProps'
import {
  buddyDockReach, buddyHeight, chairWorldPosition, deskToWorld, deskYaw, lampLightWorldPosition, lampPosition, lampYaw, laptopFoot, laptopRise, laptopYaw, miniPosition, offset, speakerLeft, speakerRight,
} from './workstationLayout'
import { bookcase } from './library'
import { wallRack } from './wallRack'
import { taskChair } from './seating'
import { createDeskBuddy } from './deskBuddy'
import { createPipDock } from './pipDock'
import { buddyPaths, buddyStops, buddyViewYaw, surfaceBelow } from './buddyMap'
import { Interior, halfPi, placement } from './interior'
import { workstation } from './workstation'

export { makeMonitor } from './workstation'
export { monitorWorldPosition, monitorWorldYaw, monitorScale, lampLightWorldPosition, barWorldPosition } from './workstationLayout'
export { roomBounds, roomFloorCenter } from './architecture'

/** Metres of rug one weave tile covers: 128 threads each way, about 2.3 mm apart. */
const weaveTile = 0.3

/**
 * A fine plain weave in warm oat linen (#d8cfc0), 1024 px square and seamless: each warp and weft
 * thread a shade of its own within ±4 %, wefts grouped in runs a touch lighter or darker (up to
 * ±8 %) so faint slub streaks show from across the room, and a few bouclé nubs. A height map from
 * the same pass (threads up, gaps down) drives the bump.
 */
function linenWeave() {
  const size = 1024, pitch = 8, n = size / pitch
  const next = seeded(23)
  const warp = Array.from({ length: n }, () => 1 + (next() - 0.5) * 0.08)
  const weft: number[] = []
  while (weft.length < n) {
    const run = 1 + Math.floor(next() * 5), slub = 1 + (next() - 0.5) * 0.16
    for (let k = 0; k < run && weft.length < n; k++) weft.push(slub + (next() - 0.5) * 0.04)
  }
  const base = [216, 207, 192] as const
  const rgb = (k: number) => `rgb(${base.map(c => Math.min(255, Math.round(c * k))).join(',')})`
  const grey = (v: number) => `rgb(${v},${v},${v})`
  const paint = (heights: boolean) => (ctx: CanvasRenderingContext2D) => {
    ctx.fillStyle = heights ? grey(40) : rgb(0.84)
    ctx.fillRect(0, 0, size, size)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = i * pitch, y = j * pitch
        // Plain weave: warp over weft on alternate crossings.
        const warpUp = (i + j) % 2 === 0, tone = warpUp ? warp[i] : weft[j]
        // The thread on top: a body, a lit crown, a 1 px shaded edge each side.
        const [bx, by, bw, bh] = warpUp ? [x + 1, y, pitch - 2, pitch] : [x, y + 1, pitch, pitch - 2]
        ctx.fillStyle = heights ? grey(170) : rgb(tone * 0.95)
        ctx.fillRect(bx, by, bw, bh)
        ctx.fillStyle = heights ? grey(235) : rgb(tone * 1.03)
        if (warpUp) ctx.fillRect(x + 3, y + 1, 2, pitch - 2)
        else ctx.fillRect(x + 1, y + 3, pitch - 2, 2)
      }
    // Bouclé nubs: small loops standing proud of the weave.
    const nubs = seeded(91)
    for (let k = 0; k < 900; k++) {
      const x = nubs() * size, y = nubs() * size, r = 1.2 + nubs() * 1.6, lift = nubs()
      ctx.fillStyle = heights ? grey(255) : rgb(1 + (lift - 0.5) * 0.12)
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
    }
  }
  const map = texture(size, size, paint(false))
  const bumpMap = texture(size, size, paint(true))
  bumpMap.colorSpace = T.NoColorSpace
  for (const t of [map, bumpMap]) {
    t.wrapS = t.wrapT = T.RepeatWrapping
    // three clamps this to the renderer's maximum.
    t.anisotropy = 16
  }
  return { map, bumpMap }
}

/**
 * The weave material with its tiles set for a face `w` × `d` metres. The canvases are painted once
 * and shared: each face gets its own clone of the textures (same image, own repeat).
 */
// Under the room's lights the bare weave read near white: a warm tint brings it back to oat.
function linen(weave: ReturnType<typeof linenWeave>, w: number, d: number, tint: T.ColorRepresentation = '#e8dcc8') {
  const map = weave.map.clone(), bumpMap = weave.bumpMap.clone()
  map.repeat.set(w / weaveTile, d / weaveTile)
  bumpMap.repeat.copy(map.repeat)
  return new T.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.9, color: tint, roughness: 0.95, metalness: 0 })
}

function floorRug(scene: Interior) {
  // A flat-woven oat linen rug, 10 mm thick on the boards, with a fine bound edge in the same cloth
  // a shade deeper and a stitch line just inside it. It takes the soft shadows, casts none.
  const { width: w, depth: d, thickness } = rugSize
  const bind = 0.03
  const lie = (mesh: T.Mesh) => {
    mesh.castShadow = false
    mesh.receiveShadow = true
  }
  const weave = linenWeave()
  lie(scene.mesh(new T.BoxGeometry(w - 2 * bind, thickness, d - 2 * bind), linen(weave, w - 2 * bind, d - 2 * bind), rugPosition))
  const edge = placement(rugPosition)
  // The binding, a shade deeper, its threads at the same scale as the field's.
  const across = linen(weave, w, bind, '#d8cab3'), along = linen(weave, bind, d - 2 * bind, '#d8cab3')
  const stitch = new T.MeshStandardMaterial({ color: '#b9ad9a', roughness: 0.95 })
  for (const side of [-1, 1]) {
    lie(scene.mesh(new T.BoxGeometry(w, thickness + 0.001, bind), across, [0, 0.0005, side * (d / 2 - bind / 2)], edge))
    lie(scene.mesh(new T.BoxGeometry(bind, thickness + 0.001, d - 2 * bind), along, [side * (w / 2 - bind / 2), 0.0005, 0], edge))
    lie(scene.mesh(new T.BoxGeometry(w - 2 * bind - 0.02, 0.0004, 0.0025), stitch, [0, thickness / 2 + 0.0002, side * (d / 2 - bind - 0.01)], edge))
    lie(scene.mesh(new T.BoxGeometry(0.0025, 0.0004, d - 2 * bind - 0.02), stitch, [side * (w / 2 - bind - 0.01), thickness / 2 + 0.0002, 0], edge))
  }
}

export interface RoomOptions {
  /** Warm shadowless fills in the display compartments and over the bench; off on low-power devices. */
  accentLights?: boolean
}

export function makeRoom({ accentLights = true }: RoomOptions = {}) {
  const scene = new Interior()
  const updateWindow = architecture(scene)
  // Two matching one-bay bookcases, 0.72 × 0.42 × 2.15 m: drawn in joinery units, scaled to size.
  const toSize = new T.Vector3(bookcaseScale, bookcaseScale, bookcaseDepthScale)
  const sideBase = placement(sideBookcasePosition, halfPi).scale(toSize)
  const backBase = placement([backBookcaseX, 0, backBookcaseZ]).scale(toSize)
  // Left: the turntable in a tall double compartment at the bottom (shelf 1 left out), the 911
  // above it, the archive above that. Right: the framed shirt.
  bookcase(scene, sideBase, bookcaseDrawnWidth, 1, 40, true, [[0, 0], [0, 1], [0, 2]], { omitShelves: [1], archiveRow: 3 })
  bookcase(scene, backBase, bookcaseDrawnWidth, 1, 26, false, [[0, 1]])
  const displays = shelfDisplays(
    scene.root,
    { base: sideBase, width: bookcaseDrawnWidth, yaw: halfPi, scale: bookcaseScale },
    { base: backBase, width: bookcaseDrawnWidth, yaw: 0, scale: bookcaseScale },
    accentLights,
  )
  scene.layer('chair', () => taskChair(scene))
  const equipment = workstation(scene)
  glassBoard(scene)
  labBench(scene)
  const gear = labGear(scene.root)
  const lights: AccentLight[] = [...displays.lights]
  if (accentLights) {
    // A soft warm pool over each half of the bench, like two low pendants.
    for (const [x, base] of [[-0.6, 0.45], [0.6, 0.45]] as const) {
      const pool = new T.PointLight('#ffd09a', base, 1.9, 2)
      const [wx, wz] = benchToWorld(x, 0)
      pool.position.set(wx, 1.75, wz)
      scene.root.add(pool)
      lights.push({ light: pool, base })
    }
  }
  wallRack(scene.root, wallRackSpot.x)
  floorRug(scene)
  // PIP: home in its charging dock on the CV desk, out for strolls round the room; RoomScene drives
  // both.
  const dock = createPipDock()
  scene.root.add(dock.object)
  const buddy = createDeskBuddy({
    stops: buddyStops, paths: buddyPaths, surfaceBelow, viewYaw: buddyViewYaw, height: buddyHeight,
    dock: { reach: buddyDockReach },
  })
  scene.root.add(buddy.object)
  shadows(scene)
  const finished = scene.finish()

  // What turns while music plays: the built-in record, or the bought turntable's platter.
  const turntable = { record: displays.record as T.Object3D }
  const platter = /^(plateau|tapis1|pointe)(_lambert1_0)?$/
  const { standIns } = equipment
  /** Where the desk lamp's light sits: in the bought lamp's shade once it is in, else the built-in one's. */
  const deskLampHead = new T.Vector3(...lampLightWorldPosition)
  const propSlots: PropSlot[] = [
    { id: 'chair', parent: scene.root, at: chairWorldPosition, yaw: deskYaw + Math.PI, fallback: [scene.group('chair')] },
    { id: 'speakerLeft', parent: scene.root, at: deskToWorld(speakerLeft), yaw: deskYaw + 0.21, fallback: [standIns.speakers], interactiveId: 'speakers' },
    { id: 'speakerRight', parent: scene.root, at: deskToWorld(speakerRight), yaw: deskYaw - 0.21, fallback: [standIns.speakers], interactiveId: 'speakers' },
    {
      id: 'laptop',
      parent: scene.root,
      at: deskToWorld(offset(laptopFoot, 0, laptopRise, 0)),
      yaw: deskYaw + laptopYaw,
      fallback: [standIns.laptop],
      interactiveId: 'macbook',
      // The live PiP status screen goes onto the bought MacBook's glass (its lid stands upright at z = -0.1078).
      onLoaded: prop => {
        const glass = new T.Mesh(new T.PlaneGeometry(0.276, 0.17), equipment.laptopDisplay)
        glass.position.set(0, 0.113, -0.107)
        glass.raycast = () => {}
        prop.source.add(glass)
        return () => {
          glass.removeFromParent()
          glass.geometry.dispose()
        }
      },
    },
    {
      id: 'deskLamp',
      parent: scene.root,
      at: deskToWorld(lampPosition),
      yaw: deskYaw + lampYaw,
      fallback: [standIns.lamp],
      interactiveId: 'lighting_lamp',
      // The lamp's warm point light moves into its shade, and its bulb takes the built-in bulb's
      // material so the lamp switch lights it.
      onLoaded: prop => {
        let bulb: T.Mesh | undefined
        prop.object.traverse(o => {
          const mesh = o as T.Mesh
          if (mesh.isMesh && !Array.isArray(mesh.material) && /ceramic/i.test(mesh.material.name)) bulb = mesh
        })
        if (!bulb) return
        prop.object.updateMatrixWorld(true)
        const original = bulb.material
        bulb.material = equipment.lampBulb
        deskLampHead.copy(new T.Box3().setFromObject(bulb).getCenter(new T.Vector3())).add(new T.Vector3(0, -0.03, 0))
        const found = bulb
        return () => {
          found.material = original
          deskLampHead.set(...lampLightWorldPosition)
        }
      },
    },
    {
      id: 'macStudio',
      parent: scene.root,
      at: deskToWorld(miniPosition),
      yaw: deskYaw,
      fallback: [scene.group('computeNode'), standIns.statusLed],
      interactiveId: 'compute_node',
    },
    {
      ...displays.slots.turntable,
      onLoaded: prop => {
        const parts: T.Object3D[] = []
        prop.source.traverse(o => { if ((o as T.Mesh).isMesh && platter.test(o.name)) parts.push(o) })
        if (!parts.length) return
        prop.object.updateMatrixWorld(true)
        const box = new T.Box3()
        parts.forEach(part => box.expandByObject(part))
        const pivot = new T.Group()
        pivot.position.copy(prop.object.worldToLocal(box.getCenter(new T.Vector3())))
        prop.object.add(pivot)
        pivot.updateMatrixWorld(true)
        parts.forEach(part => pivot.attach(part))
        turntable.record = pivot
        return () => { turntable.record = displays.record }
      },
    },
    displays.slots.porsche,
    {
      // The only plant on the floor: the bought snake plant, nothing drawn in its place.
      id: 'snakePlant',
      parent: scene.root,
      at: floorPlantPosition,
      yaw: 0.4,
      // Set at exactly 1.05 m: about 0.53 m across, it just fills the wall between the board and
      // the door casing, so it is placed, not clamped.
      fallback: [],
    },
    gear.slots.robotArm,
    gear.slots.solderingStation,
    gear.slots.multimeter,
    gear.slots.benchLamp,
  ]
  return {
    ...finished,
    ...equipment,
    canopies: [] as T.Object3D[],
    updateWindow,
    turntable,
    accentLights: lights,
    propSlots,
    monitorStand: scene.group('monitorStand'),
    deskLampHead,
    buddy,
    dock,
  }
}
