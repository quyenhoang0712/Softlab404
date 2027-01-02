import * as T from 'three'
import {
  architecture, backBookcaseX, backBookcaseZ, bookcaseDepthScale, bookcaseDrawnWidth, bookcaseScale, floorPlantPosition,
  guitarPosition, guitarYaw,
  wallRack as wallRackSpot,
  rugPosition, rugSize, shadows, sideBookcasePosition,
} from './architecture'
import { glassBoard } from './props/glassboard'
import { labBench } from './props/labBench'
import { benchLampAim, labGear, slideTray } from './props/labGear'
import { shelfDisplays, type AccentLight } from './props/displays'
import { benchToWorld, labBenchMat, labBenchPosition, labBenchSize, labBenchYaw } from './architecture'
import { seeded, texture } from './props/artwork'
import type { PropSlot } from './props/hybridProps'
import {
  deskPadTop, keyboardPosition, mousePosition, mouseYaw,
  buddyDockReach, buddyHeight, chairWorldPosition, deskToWorld, deskYaw, lampLightWorldPosition, lampPosition, lampYaw, laptopFoot, laptopRise, laptopYaw, miniPosition, offset, speakerLeft, speakerRight,
} from './workstationLayout'
import { createRobotWorkshop, type WorkshopArm } from './props/robotWorkshop'
import { bookcase } from './props/library'
import { wallRack } from './props/wallRack'
import { taskChair } from './props/seating'
import { createDeskBuddy } from '../../pip/body/deskBuddy'
import { createPipDock } from '../../pip/body/pipDock'
import { buddyPaths, buddyStops, buddyViewYaw, chairSeatAt, isWalkClear, surfaceBelow } from './buddyMap'
import { Interior, halfPi, placement } from './interior'
import { workstation } from './props/workstation'
import { swingDoor } from './props/door'
import { addHitbox, boundsIn, makeInteractive } from './hitbox'
import { createMendFx } from './mendFx'
import { carLamps, pcbLeds, plantDrops, pumpCones, releaseCones, solderRig, speakerCones, type CarLamps, type SolderRig, type SpeakerCone } from './roomEffects'
import { disposeRecord, setVinylLabel, toneArm, vinylRecord, type ToneArm, type VinylLabelInfo } from './props/recordPlayer'
import { DRAWER_TRAVEL, type ChairPose, type RoomRig } from './roomMotion'

export { makeMonitor } from './props/workstation'
export { monitorWorldPosition, monitorWorldYaw, monitorScale, lampLightWorldPosition, barWorldPosition } from './workstationLayout'
export { roomFloorCenter } from './architecture'

/** The record on the turntable, metres: 1.6 mm, as they are. */
const RECORD_THICK = 0.0016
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

/**
 * The bench lamp's light: a warm spot from its shade down onto the working half of the bench (the
 * green board, the breadboard, the guestbook), so switching it shows on the mat. No shadow.
 * Until the lamp's model is in, it hangs where the shade will be.
 */
function benchLampLight(gear: ReturnType<typeof labGear>) {
  // A cone 0.62 rad wide: from the shade, about 0.3 m off, it pools on the green board and the
  // edges of the breadboard and notebook beside it, soft at its rim.
  const light = new T.SpotLight('#ffd6a0', 0, 1.5, 0.62, 0.6, 2)
  light.name = 'bench-lamp-light'
  light.castShadow = false
  const { board } = gear.stations
  board.updateWorldMatrix(true, false)
  const target = board.getWorldPosition(new T.Vector3())
  light.target.position.copy(target)
  // The shade before the model is in: 0.12 m out from the lamp's foot toward the board (where its
  // head reaches), 0.27 m over the bench.
  const [fx, fz] = benchToWorld(...benchLampAim.foot)
  const foot = new T.Vector3(fx, target.y, fz)
  const home = foot.clone().add(target.clone().sub(foot).setY(0).setLength(0.12)).setY(labBenchSize.height + 0.27)
  light.position.copy(home)
  light.userData.home = home.clone()
  return light
}

/** A robot arm's moving joints: its turret, as it was built (`yaw`), and the boom that tips on it. */
interface ArmJoints {
  turret: T.Object3D
  boom: T.Object3D
  yaw: number
  /** The turn from there to the green board. */
  look: number
  nodAxis: T.Vector3
  /** The way the boom reaches, in the turret's frame, and in the world as it was built. */
  reach: T.Vector3
  facing: T.Vector3
}

interface ArmGrip {
  pivot: { x: number; z: number }
  /** The turn from its built pose to straight along the bench. */
  along: number
  reach: (height: number) => number
  nod: (height: number) => number
}

/**
 * Where an arm's gripper is, measured off its boom: the boom is one stiff piece, so the gripper goes round the shoulder in
 * a circle, and its height over the mat says all about the nod and how far out it is.
 */
function armGrip({ turret, boom, reach, facing }: ArmJoints, benchAlong: T.Vector3): ArmGrip {
  turret.updateWorldMatrix(true, true)
  const toBoom = boom.matrixWorld.clone().invert(), toMesh = new T.Matrix4(), v = new T.Vector3()
  const points: { out: number; y: number }[] = []
  let far = -Infinity
  boom.traverse(o => {
    const mesh = o as T.Mesh
    if (!mesh.isMesh || mesh.userData.hitbox) return
    toMesh.multiplyMatrices(toBoom, mesh.matrixWorld)
    const at = mesh.geometry.attributes.position
    for (let i = 0; i < at.count; i++) {
      v.fromBufferAttribute(at, i).applyMatrix4(toMesh)
      const out = v.dot(reach)
      far = Math.max(far, out)
      points.push({ out, y: v.y })
    }
  })
  const tip = points.filter(point => point.out > far - 0.012)
  const mean = (of: 'out' | 'y') => tip.reduce((sum, point) => sum + point[of], 0) / Math.max(1, tip.length)
  const out = mean('out'), y = mean('y')
  const radius = Math.max(0.01, Math.hypot(out, y)), rest = Math.atan2(y, out)
  const axis = turret.getWorldPosition(new T.Vector3()), shoulder = boom.getWorldPosition(new T.Vector3())
  const over = shoulder.y - (labBenchSize.height + labBenchMat.thickness)
  const ahead = boom.position.dot(reach)
  const lean = (height: number) => Math.asin(Math.max(-0.95, Math.min(0.95, (height - over) / radius)))
  const local = axis.sub(new T.Vector3(...labBenchPosition)).applyAxisAngle(new T.Vector3(0, 1, 0), -labBenchYaw)
  return {
    pivot: { x: local.x, z: local.z },
    along: Math.atan2(facing.z * benchAlong.x - facing.x * benchAlong.z, facing.x * benchAlong.x + facing.z * benchAlong.z),
    reach: height => ahead + radius * Math.cos(lean(height)),
    nod: height => rest - lean(height),
  }
}

export interface RoomOptions {
  /** Warm shadowless fills in the display compartments and over the bench; off on low-power devices. */
  accentLights?: boolean
}

export function makeRoom({ accentLights = true }: RoomOptions = {}) {
  const scene = new Interior()
  const { updateWindow, blind } = architecture(scene)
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
  const wallBoard = glassBoard(scene)
  // The bench's ESD mat: RoomScene gives its print the renderer's anisotropy.
  const { mat: labMat } = labBench(scene)
  const gear = labGear(scene.root)
  const lights: AccentLight[] = [...displays.lights]
  if (accentLights) {
    // A soft warm pool over each half of the bench, like two low pendants.
    for (const [x, base] of [[-0.6, 0.45], [0.6, 0.45]] as const) {
      const pool = new T.PointLight('#ffd09a', base, 1.9, 2)
      const [wx, wz] = benchToWorld(x, 0)
      pool.position.set(wx, 1.75, wz)
      scene.root.add(pool)
      lights.push({ light: pool, base, bench: true })
    }
  }
  const rack = wallRack(scene.root, wallRackSpot.x)
  floorRug(scene)
  // PIP: home in its charging dock on the CV desk, out for strolls round the room; RoomScene drives
  // both.
  const dock = createPipDock()
  scene.root.add(dock.object)
  const buddy = createDeskBuddy({
    stops: buddyStops, paths: buddyPaths, surfaceBelow, isWalkClear, viewYaw: buddyViewYaw, height: buddyHeight,
    dock: { reach: buddyDockReach },
  })
  scene.root.add(buddy.object, buddy.fx)
  const contactShadows = shadows(scene)
  const finished = scene.finish()

  // ---------------------------------------------------------------- what moves (RoomMotion)
  // The chair, built-in: its pieces sit in the world, so it moves by a turn about where it stands.
  const chairGroup = scene.group('chair')
  makeInteractive(chairGroup, 'office-chair', 0.01)
  chairGroup.userData.movable = true
  const chairHome: ChairPose = { x: chairWorldPosition[0], z: chairWorldPosition[2], yaw: deskYaw + Math.PI }
  const chairState = { pose: { ...chairHome }, model: null as T.Object3D | null }
  const placeChair = () => {
    const { x, z, yaw } = chairState.pose
    const turn = yaw - chairHome.yaw, c = Math.cos(turn), s = Math.sin(turn)
    chairGroup.rotation.y = turn
    chairGroup.position.set(x - (chairHome.x * c + chairHome.z * s), 0, z - (-chairHome.x * s + chairHome.z * c))
    chairState.model?.position.set(x, chairWorldPosition[1], z)
    if (chairState.model) chairState.model.rotation.y = yaw
    contactShadows.chair.position.set(x, contactShadows.chair.position.y, z)
  }
  // The desk drawer slides out along the desk's depth (world +x).
  const drawer = scene.group('deskDrawer')
  drawer.userData.movable = true
  // The door swings on its hinge.
  const doorLeafGroup = scene.root.getObjectByName('door')
  // The window blind: one box over the whole window takes the clicks; open, little of it shows.
  // (The box carries the tag, not the cloth: the outline is the window's, however far it is down.)
  addHitbox(blind.group, new T.Box3(new T.Vector3(-3.7, 0.95, blind.cloth.position.z - 1.175), new T.Vector3(-3.645, 2.3, blind.cloth.position.z + 1.175)), { id: 'window-blind', pad: 0.01 })
  // The snake plant (its model only) and its watering drops, falling onto the soil in its pot.
  const plant = { model: null as T.Object3D | null, scaleY: 1 }
  const drops = plantDrops([floorPlantPosition[0], 0.225, floorPlantPosition[2]])
  scene.root.add(drops.group)
  // The light round a knocked-over thing as it is mended.
  const mendFx = { mug: createMendFx(), tape: createMendFx() }
  scene.root.add(mendFx.mug.object, mendFx.tape.object)
  const dropAt = drops.drops.map((_, i) => {
    const a = i * 2.4, r = 0.025 + (i % 3) * 0.02
    return [Math.cos(a) * r, Math.sin(a) * r] as const
  })
  // The 911's lamps: on the built-in car now, on the bought one when it is in.
  const builtInCar = displays.slots.porsche.fallback[0]
  const lamps: { builtIn: CarLamps; model: CarLamps | null } = { builtIn: carLamps(builtInCar), model: null }
  // The robot arm: its base never moves. The turret turns on it (an idle sway, a look at the
  // board) and the boom tips about the shoulder (a nod); each model by its own angles.
  const board = gear.stations.board
  const up = new T.Vector3(0, 1, 0)
  const armTargets: ArmJoints[] = []
  /** Joints from a turret and its boom; `reach` is the way the arm points, in the turret's frame. */
  const armJoints = (turret: T.Object3D, boom: T.Object3D, reach: T.Vector3): ArmJoints => {
    turret.updateWorldMatrix(true, true)
    board.updateWorldMatrix(true, false)
    const facing = reach.clone().applyQuaternion(turret.getWorldQuaternion(new T.Quaternion())).setY(0).normalize()
    const at = board.getWorldPosition(new T.Vector3()).sub(turret.getWorldPosition(new T.Vector3())).setY(0).normalize()
    // Signed turn (about +y) from where it points to the board.
    const look = Math.atan2(facing.z * at.x - facing.x * at.z, facing.x * at.x + facing.z * at.z)
    turret.userData.movable = true
    boom.userData.movable = true
    // Turning about up × reach tips the reach down.
    return { turret, boom, yaw: turret.rotation.y, look, nodAxis: up.clone().cross(reach).normalize(), reach, facing }
  }
  {
    const arm = gear.stations.arm
    const turret = arm.getObjectByName('robot-arm-turret'), boom = arm.getObjectByName('robot-arm-boom')
    if (turret && boom) armTargets.push(armJoints(turret, boom, new T.Vector3(1, 0, 0)))
  }
  // The same arm at the robot workshop's service: its gripper put over a point of the mat.
  const benchAlong = new T.Vector3(-1, 0, 0).applyAxisAngle(up, labBenchYaw)
  const grips = new Map<ArmJoints, ArmGrip>()
  const gripOf = (t: ArmJoints) => {
    let grip = grips.get(t)
    if (!grip) grips.set(t, grip = armGrip(t, benchAlong))
    return grip
  }
  const nodAt = new T.Quaternion()
  const workshopArm: WorkshopArm = {
    pivot: () => gripOf(armTargets[armTargets.length - 1]).pivot,
    reach: height => gripOf(armTargets[armTargets.length - 1]).reach(height),
    pose: (turn, height, k) => {
      for (const t of armTargets) {
        const grip = gripOf(t)
        t.turret.rotation.y += (t.yaw + grip.along + turn - t.turret.rotation.y) * k
        t.boom.quaternion.slerp(nodAt.setFromAxisAngle(t.nodAxis, grip.nod(height)), k)
      }
    },
  }
  const workshop = createRobotWorkshop({
    drawers: equipment.robotDrawers.drawers, bench: gear.bench, arm: workshopArm, tray: aside => slideTray(gear.tray, aside),
  })
  // The soldering station's LED, hot tip and smoke: on the built-in station, then the bought one.
  const solder: { builtIn: SolderRig; model: SolderRig | null } = {
    builtIn: solderRig(gear.stations.iron, { led: [0.04, 0.0205, 0.06], tip: [0.02, 0.0356, 0.0217] }),
    model: null,
  }
  // Three SMD LEDs by the green board's corner: power, TX, RX.
  const boardLeds = pcbLeds(board, 0.0017, [[0.066, 0.04], [0.066, 0.026], [0.066, 0.012]])
  const cones: SpeakerCone[] = []
  const cabinets: { object: T.Object3D; at: T.Vector3; roll: number; scale: T.Vector3 }[] = []

  const rig: RoomRig = {
    blind: closure => blind.set(closure),
    chair: pose => {
      chairState.pose = pose
      placeChair()
    },
    drawer: open => { drawer.position.x = open * DRAWER_TRAVEL },
    door: angle => { if (doorLeafGroup) swingDoor(doorLeafGroup, angle) },
    plant: (lean, side, squash) => {
      const model = plant.model
      if (!model) return
      model.rotation.x = lean
      model.rotation.z = side
      model.scale.y = plant.scaleY * squash
    },
    dropCount: drops.drops.length,
    drops: heights => {
      drops.drops.forEach((drop, i) => {
        const h = heights[i]
        drop.visible = Boolean(plant.model) && h !== null && h !== undefined
        if (drop.visible) drop.position.set(drops.soil.x + dropAt[i][0], drops.soil.y + (h ?? 0), drops.soil.z + dropAt[i][1])
      })
    },
    car: (front, rear) => {
      lamps.builtIn.set(front, rear)
      lamps.model?.set(front, rear)
    },
    arm: (sway, look, nod) => {
      for (const t of armTargets) {
        t.turret.rotation.y = t.yaw + sway + look * t.look
        t.boom.quaternion.setFromAxisAngle(t.nodAxis, nod)
      }
    },
    solder: (led, heat, smoke) => {
      solder.builtIn.set(led, heat, smoke)
      solder.model?.set(led, heat, smoke)
    },
    pcb: levels => boardLeds.set(levels),
    record: angle => { turntable.record.rotation.y = angle },
    needle: (over, played, up) => turntable.arm?.set(over, played, up),
    cones: (scale, hop, sway) => {
      pumpCones(cones, scale)
      // They hop and swell from the desk up, the two leaning opposite ways.
      cabinets.forEach(({ object, at, roll, scale: size }, i) => {
        object.position.set(at.x, at.y + 0.01 * hop, at.z)
        object.rotation.z = roll + 0.022 * sway * (i % 2 ? -1 : 1)
        object.scale.copy(size).multiplyScalar(1 + 0.04 * hop)
      })
    },
    scope: phase => rack.drawScope(phase),
  }

  // What turns while music plays: the built-in record, or the bought turntable's platter.
  let currentLabel: VinylLabelInfo = {}
  let loadedVinyl: T.Object3D | null = null
  const turntable = {
    record: displays.record as T.Object3D,
    arm: null as ToneArm | null,
    setLabel: (info: VinylLabelInfo) => {
      currentLabel = info
      setVinylLabel(displays.vinyl, info)
      if (loadedVinyl) setVinylLabel(loadedVinyl, info)
    },
  }
  const platter = /^(plateau|tapis1|pointe)(_lambert1_0)?$/
  const { standIns } = equipment
  /** Where the desk lamp's light sits: in the bought lamp's shade once it is in, else the built-in one's. */
  const deskLampHead = new T.Vector3(...lampLightWorldPosition)
  /** The bench lamp's glowing bulb, once its model is in: the bench-lamp switch dims it. */
  const benchLamp = { bulb: null as T.MeshStandardMaterial | null, light: benchLampLight(gear) }
  scene.root.add(benchLamp.light, benchLamp.light.target)
  const propSlots: PropSlot[] = [
    {
      id: 'chair',
      parent: scene.root,
      at: chairWorldPosition,
      yaw: deskYaw + Math.PI,
      fallback: [chairGroup],
      interactiveId: 'office-chair',
      // The keyboard is seen over its seat.
      byShape: true,
      // It takes up the pose the built-in chair was turned to.
      onLoaded: prop => {
        chairState.model = prop.object
        prop.object.userData.movable = true
        placeChair()
        return () => { chairState.model = null }
      },
    },
    ...([['speakerLeft', speakerLeft, 0.21], ['speakerRight', speakerRight, -0.21]] as const).map(([id, at, turn]): PropSlot => ({
      id,
      parent: scene.root,
      at: deskToWorld(at),
      yaw: deskYaw + turn,
      fallback: [standIns.speakers],
      interactiveId: 'speakers',
      // Its drivers pump while music plays, and up close it shakes with them.
      onLoaded: prop => {
        const own = speakerCones(prop.object, /lambert2/)
        cones.push(...own)
        const { object } = prop
        const cabinet = { object, at: object.position.clone(), roll: object.rotation.z, scale: object.scale.clone() }
        cabinets.push(cabinet)
        return () => {
          releaseCones(own)
          cabinets.splice(cabinets.indexOf(cabinet), 1)
          for (const cone of own) cones.splice(cones.indexOf(cone), 1)
        }
      },
    })),
    {
      id: 'keyboard',
      parent: scene.root,
      at: deskToWorld([keyboardPosition[0], deskPadTop, keyboardPosition[2]]),
      yaw: deskYaw,
      fallback: [scene.group('keyboard')],
      interactiveId: 'keyboard',
    },
    {
      id: 'mouse',
      parent: scene.root,
      at: deskToWorld(mousePosition),
      yaw: deskYaw + mouseYaw,
      fallback: [scene.group('mouse')],
    },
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
        // A record on the mat, as wide as it is, and the arm that plays it.
        const mat = parts.find(part => part.name.startsWith('tapis1')) ?? parts[0]
        const bed = boundsIn(mat, prop.object)
        const radius = (bed.max.x - bed.min.x) / 2 * 0.985
        const centre = bed.getCenter(new T.Vector3()).setY(bed.max.y)
        const vinyl = vinylRecord(radius, RECORD_THICK)
        vinyl.position.copy(centre).sub(pivot.position)
        pivot.add(vinyl)
        loadedVinyl = vinyl
        setVinylLabel(vinyl, currentLabel)
        const [needle, gimbal, tube] = ['arm-needle', 'arm-pivot', 'arm-tube'].map(name => prop.source.getObjectByName(name))
        if (needle && gimbal && tube) {
          turntable.arm = toneArm(prop.object, [needle, gimbal, tube], gimbal, needle, centre.setY(centre.y + RECORD_THICK), radius)
        }
        return () => {
          disposeRecord(vinyl)
          if (loadedVinyl === vinyl) loadedVinyl = null
          turntable.record = displays.record
          turntable.arm = null
        }
      },
    },
    {
      ...displays.slots.porsche,
      // Its own head and tail lamps light the dots and flash with them.
      onLoaded: prop => {
        const own = carLamps(prop.object)
        lamps.model = own
        return () => {
          own.dispose()
          if (lamps.model === own) lamps.model = null
        }
      },
    },
    {
      // The only plant on the floor: the bought snake plant, nothing drawn in its place.
      id: 'snakePlant',
      parent: scene.root,
      at: floorPlantPosition,
      yaw: 0.4,
      // Set at exactly 1.05 m: about 0.53 m across, it just fills the wall between the board and
      // the door casing, so it is placed, not clamped.
      fallback: [],
      interactiveId: 'snake-plant',
      // Watered, it shivers and bounces about its base.
      onLoaded: prop => {
        plant.model = prop.object
        plant.scaleY = prop.object.scale.y
        prop.object.userData.movable = true
        return () => { plant.model = null }
      },
    },
    {
      ...gear.slots.robotArm,
      // The bought arm comes in three parts (see its spec): the base stays as it is; the turret
      // goes on a pivot on the turntable's axis, the boom on one on the shoulder axle. Its gripper
      // points along the model's -z. The model's own root is never turned.
      onLoaded: prop => {
        const turretPart = prop.source.getObjectByName('arm-turret')
        const shoulderPart = prop.source.getObjectByName('arm-shoulder')
        const boomPart = prop.source.getObjectByName('arm-boom')
        if (!turretPart || !boomPart) return
        prop.object.updateMatrixWorld(true)
        const axis = boundsIn(turretPart, prop.object).getCenter(new T.Vector3())
        const axle = shoulderPart
          ? boundsIn(shoulderPart, prop.object).getCenter(new T.Vector3())
          : new T.Vector3(axis.x, boundsIn(boomPart, prop.object).min.y, axis.z)
        const turret = new T.Group()
        turret.name = 'robot-arm-turret'
        turret.position.set(axis.x, 0, axis.z)
        prop.object.add(turret)
        turret.updateMatrixWorld(true)
        turret.attach(turretPart)
        if (shoulderPart) turret.attach(shoulderPart)
        const boom = new T.Group()
        boom.name = 'robot-arm-boom'
        boom.position.set(axle.x - axis.x, axle.y, axle.z - axis.z)
        turret.add(boom)
        boom.updateMatrixWorld(true)
        boom.attach(boomPart)
        const joints = armJoints(turret, boom, new T.Vector3(0, 0, -1))
        armTargets.push(joints)
        return () => {
          armTargets.splice(armTargets.indexOf(joints), 1)
          grips.delete(joints)
        }
      },
    },
    {
      ...gear.slots.solderingStation,
      // The LED on its control box's face; the hot tip and its smoke at the top of the iron's stand.
      onLoaded: prop => {
        const own = solderRig(prop.object, { led: [0.095, 0.035, 0.136], tip: [0.125, 0.15, 0.095] })
        solder.model = own
        return () => {
          own.group.removeFromParent()
          own.group.traverse(o => {
            const mesh = o as T.Mesh
            if (!mesh.isMesh) return
            mesh.geometry.dispose()
            ;(mesh.material as T.Material).dispose()
          })
          if (solder.model === own) solder.model = null
        }
      },
    },
    gear.slots.multimeter,
    {
      ...gear.slots.benchLamp,
      onLoaded: prop => {
        prop.object.traverse(o => {
          const mesh = o as T.Mesh
          if (mesh.isMesh && !Array.isArray(mesh.material) && /ceramic/i.test(mesh.material.name)) {
            benchLamp.bulb = mesh.material as T.MeshStandardMaterial
            // The spot moves into the shade, just under the bulb.
            prop.object.updateMatrixWorld(true)
            const bulb = new T.Box3().setFromObject(mesh).getCenter(new T.Vector3())
            benchLamp.light.position.copy(bulb).add(new T.Vector3(0, -0.025, 0))
          }
        })
        const home = benchLamp.light.userData.home as T.Vector3
        return () => {
          benchLamp.bulb = null
          benchLamp.light.position.copy(home)
        }
      },
    },
  ]
  /** Fetched only once the room is open: nothing the visitor waits for. */
  const lateSlots: PropSlot[] = [
    { id: 'guitar', parent: scene.root, at: guitarPosition, yaw: guitarYaw, fallback: [], interactiveId: 'electric-guitar' },
  ]
  return {
    ...finished,
    ...equipment,
    canopies: [] as T.Object3D[],
    updateWindow,
    glassBoard: wallBoard,
    guestBook: gear.guestBook,
    turntable,
    accentLights: lights,
    propSlots,
    lateSlots,
    monitorStand: scene.group('monitorStand'),
    deskLampHead,
    mendFx,
    benchLamp,
    labMat,
    buddy,
    /** The chair's seat where the chair is now, for PIP's naps. */
    chairSeat: () => chairSeatAt(chairState.pose.x, chairState.pose.z, chairState.pose.yaw),
    dock,
    blind,
    rig,
    /** The visitor's robot: its parts in the desk's drawers, the arm at work, and itself on the bench. */
    workshop,
    /** Writes the drawers' labels in `lang`. */
    robotLabels: equipment.robotDrawers.setLang,
  }
}
