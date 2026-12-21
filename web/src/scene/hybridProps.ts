import * as T from 'three'
import type { InteractiveId } from '../rooms/node_01/vision/interactions'
import type { V3 } from './geometry'
import { glbSource, japandi, loadGlbProp, reportGlbError, type GlbProp, type GlbPropSpec, type GlbSource, type Paint } from './loadGlbProp'
import { monitorScale } from './workstationLayout'

/*
 * Hybrid room: walls, floor, desk, bench, bookcases, glass board and hotspots stay procedural;
 * the main pieces are bought models from /public/models. Each model has a procedural stand-in that
 * shows while it loads, if its file is missing, and on devices that skip the heavy ones.
 */

export type PropId =
  | 'monitor' | 'chair' | 'speakerLeft' | 'speakerRight' | 'laptop' | 'macStudio' | 'turntable'
  | 'snakePlant' | 'robotArm' | 'solderingStation' | 'multimeter' | 'porsche' | 'deskLamp' | 'benchLamp'

const models = `${import.meta.env.BASE_URL}models/`
const quarter = Math.PI / 2

type PropSpec = GlbPropSpec & {
  /** Dense (over ~40k triangles): left out on phones and tablets, where the stand-in stays. */
  heavy?: boolean
}

const speaker = (pick: string): PropSpec => ({
  url: `${models}speakers_low_poly.glb`,
  pick,
  rotation: [0, -quarter, 0],
  fit: { y: 0.26 },
  materials: [
    // Matte cream cabinets, like the lamps and the chair; the drivers stay charcoal.
    { match: /lambert3/, flat: true, color: '#f0ede6', roughness: 0.45, metalness: 0.1 },
    // Marked BLEND in the file at alpha 1: solid, like the cabinets.
    { match: /lambert2/, color: japandi.charcoal, roughness: 0.75, opaque: true },
  ],
})

/**
 * The architect lamp, both of them: base, arms and shade (materials 01, 02 and 04, near black in
 * the file) in matte cream; the small chrome joints and screws (03) in a light steel so the
 * hinges still read; the ceramic bulb inside the shade glows warm on its own. Each lamp loads its
 * own clones of these materials.
 */
const lampFinish: GlbPropSpec['materials'] = [
  { match: /0[124]_-_Default/, flat: true, color: '#f0ede6', roughness: 0.42, metalness: 0.15 },
  { match: /03_-_Default/, color: '#c3c7ce', roughness: 0.35, metalness: 0.8 },
  { match: /Ceramic/, color: '#fff4df', emissive: '#ffd28a', emissiveIntensity: 1.5 },
]

/**
 * The soldering station's one texture atlas, repainted by colour: the blue casing becomes matte
 * cream; the near-black cords, plug and handle a dark charcoal; the grey steel (tip, holder
 * spring) a bright silver. The sponge, the dial and the red details keep their own colours.
 */
function solderPaint(r: number, g: number, b: number): Paint {
  const max = Math.max(r, g, b), sat = max - Math.min(r, g, b)
  const tone = ([cr, cg, cb]: readonly [number, number, number], k: number) => {
    const v = (x: number) => Math.min(255, Math.round(x * k))
    return [v(cr), v(cg), v(cb)] as const
  }
  if (b - r > 60 && b >= g) return { color: tone([238, 234, 226], Math.min(1.05, 0.55 + 0.45 * (b / 198))), roughness: 0.45, metalness: 0.1 }
  if (sat < 28 && max < 80) return { color: [42, 44, 48], roughness: 0.6, metalness: 0.1 }
  if (sat < 28 && max < 150) return { color: tone([212, 216, 224], Math.min(1, 0.75 + 0.25 * (max / 105))), roughness: 0.3, metalness: 0.7 }
  return { roughness: 0.6, metalness: 0 }
}

/** Target sizes in metres, life size: `fit` scales each model's Box3 to them. */
export const PROP_SPECS: Record<PropId, PropSpec> = {
  // 0.82 m wide overall. Fitted by its glass, which is exactly as tall as the DOM monitor surface
  // (0.86 drawn units × monitorScale); the bezel makes it 1.99 × the glass height across.
  monitor: {
    url: `${models}office_monitor__workstation_monitor.glb`,
    rotation: [0, -quarter, 0],
    fit: { y: 0.86 * monitorScale },
    fitNode: /layar/,
    materials: [{ match: /^Material\.00[12]\b/, color: japandi.charcoal, roughness: 0.7, metalness: 0.1 }],
  },
  // One mesh, one material: cream above the seat, matte black base and gas lift below it.
  chair: {
    url: `${models}office_chair_gaming_chair.glb`,
    rotation: [0, -0.574, 0],
    fit: { y: 1.12 },
    // The file marks its one material BLEND (alpha 1): solid, or the base shows through the seat.
    materials: [{ flat: true, opaque: true, roughness: 0.86, metalness: 0, split: { below: 0.3, low: japandi.black, high: japandi.beige, byPart: true } }],
  },
  speakerLeft: speaker('polySurface11'),
  speakerRight: speaker('polySurface13'),
  laptop: { url: `${models}macbook/source/ASSET.glb`, fit: { x: 0.38 }, heavy: true },
  macStudio: {
    url: `${models}mac-studio/source/${encodeURIComponent('mac studio2.glb')}`,
    rotation: [0, quarter, 0],
    fit: { x: 0.22 },
    merge: true,
    maxTexture: 512,
    heavy: true,
  },
  turntable: {
    url: `${models}turntable.glb`,
    rotation: [0, quarter, 0],
    // 0.82 × the 0.48 m spec: 0.39 m across, so its ~0.36 m depth sits on the 0.35 m shelf
    // (the lid's hinge overhangs the back of the base). Pushed to the back of the compartment.
    fit: { x: 0.48 * 0.82, z: 0.48 * 0.82 },
    // The platter stays its own mesh so it can turn.
    merge: { except: /plateau|tapis|pointe/ },
  },
  // 1.05 m: half the 2.1 m door. One textured material: the pot keeps its texture lightly warmed,
  // the leaves are toned down to a muted olive.
  snakePlant: {
    url: `${models}snake_plant_in_pot__game-ready_3d_model.glb`,
    fit: { y: 1.05 },
    materials: [{ roughness: 0.8, metalness: 0, split: { below: 0.3, low: '#f3ede2', high: '#a7ae86' } }],
  },
  robotArm: {
    url: `${models}robot_arm.glb`,
    fit: { y: 0.48 },
    // Three parts, each merged on its own: the base (plates, feet, the box under the turntable)
    // stays on the bench; the turret turns on it; the boom (links, forearm, gripper) tips about the
    // shoulder axle. See the arm's slot in room.ts.
    merge: {
      parts: {
        'arm-turret': /^(Cylinder_2|Cylinder00[13]_\d+|Cube00[23]_1[12]|Plane003_14)$/,
        'arm-shoulder': /^Cylinder006_13$/,
        'arm-boom': /^(Cylinder0(0[7-9]|1\d)|Cube00[4-7]|Plane0(0[4-9]|1\d))_\d+$/,
      },
    },
    materials: [
      // Its textures are rust brown: links go flat cream, plates flat charcoal, servos matte black.
      { match: /^Material\.003\b/, flat: true, color: japandi.cream, roughness: 0.6, metalness: 0.05 },
      { match: /^Material\.004\b/, flat: true, color: japandi.charcoal, roughness: 0.5, metalness: 0.45 },
      { match: /^Material\.00[12]\b/, color: japandi.black, roughness: 0.85, metalness: 0.1 },
    ],
    heavy: true,
  },
  // 0.30 m wide, measured on the station and its iron stand (nodes 2, 3, 5), not the long mains
  // lead (node 4). Toned to matte charcoal and black.
  solderingStation: {
    url: `${models}soldering_iron_station.glb`,
    fit: { x: 0.3 },
    fitNode: /^Object_[235]$/,
    merge: true,
    materials: [{ recolor: solderPaint }],
    heavy: true,
  },
  // 0.24 m along its longer side.
  multimeter: { url: `${models}multimeter_-_free.glb`, fit: { x: 0.24, z: 0.24 } },
  porsche: {
    url: `${models}porsche_911.glb`,
    // 0.46 m long.
    fit: { x: 0.46, z: 0.46 },
    merge: true,
    maxTexture: 512,
    materials: [{ match: /^Blue_Car_Paint/, color: japandi.ivory, roughness: 0.25, metalness: 0.15 }],
    heavy: true,
  },
  // A sprung architect lamp: 0.48 m on the desk's back-left corner, 0.42 m on the bench.
  deskLamp: { url: `${models}desk_lamp.glb`, fit: { y: 0.48 }, materials: lampFinish, merge: true },
  benchLamp: { url: `${models}desk_lamp.glb`, fit: { y: 0.42 }, materials: lampFinish, merge: true },
}

/** Loading order: what the room is about first, the car (126k triangles) last. */
const ORDER: PropId[] = [
  'monitor', 'chair', 'speakerLeft', 'speakerRight', 'deskLamp', 'benchLamp', 'laptop', 'macStudio', 'turntable',
  'snakePlant', 'robotArm', 'solderingStation', 'multimeter', 'porsche',
]

/** Where a model goes and which procedural pieces it replaces. */
export interface PropSlot {
  id: PropId
  parent: T.Object3D
  /** Centre of the footprint on its surface, in the parent's space, and the turn about +y. */
  at: V3
  yaw: number
  /** Procedural stand-ins, hidden while the model is shown. */
  fallback: T.Object3D[]
  interactiveId?: InteractiveId
  /** World box the placed model must stay inside (a shelf compartment): it shrinks, then slides. */
  within?: T.Box3
  /** Placement of its own instead of `at` and `yaw`. */
  place?: (prop: GlbProp) => void
  /** Runs once the model is in place; the returned function undoes it before the model goes. */
  onLoaded?: (prop: GlbProp) => (() => void) | void
}

const proxyMaterial = new T.MeshBasicMaterial({ visible: false })
proxyMaterial.userData.recon = 'skip'

/** An invisible box that takes the clicks for an interactive model, so dense meshes are never ray-cast. */
function proxy(size: T.Vector3) {
  const box = new T.Mesh(new T.BoxGeometry(size.x, size.y, size.z), proxyMaterial)
  box.position.y = size.y / 2
  box.castShadow = box.receiveShadow = false
  // A hitbox: the hover outline draws the model's own edges, not this box's.
  box.userData.hitbox = true
  return box
}

function keepInside(object: T.Object3D, within: T.Box3) {
  object.updateMatrixWorld(true)
  let box = new T.Box3().setFromObject(object)
  const size = box.getSize(new T.Vector3()), room = within.getSize(new T.Vector3())
  const k = Math.min(1, room.x / size.x, room.y / size.y, room.z / size.z)
  if (k < 1) {
    object.scale.multiplyScalar(k)
    object.updateMatrixWorld(true)
    box = new T.Box3().setFromObject(object)
  }
  const slide = (lo: number, hi: number, min: number, max: number) => Math.max(0, min - lo) + Math.min(0, max - hi)
  object.position.x += slide(box.min.x, box.max.x, within.min.x, within.max.x)
  object.position.z += slide(box.min.z, box.max.z, within.min.z, within.max.z)
}

/** How far the room's models have got: each one settles loaded, or failed and left out. */
export interface GlbProgress {
  /** Models this device loads (phones and tablets skip the heavy ones). */
  total: number
  /** Loaded or given up on. */
  settled: number
  /** Given up on: the stand-in stays. */
  failed: number
  /** The file being fitted, or the last one settled. */
  current?: string
  /**
   * Interactive objects drawn by their model alone (no stand-in) whose model is not in the room:
   * it failed, or this device leaves it out. Nothing stands for them, so their hotspots go too.
   */
  missing: InteractiveId[]
}

export interface MountOptions {
  /** Leave the heavy models out and keep their stand-ins. */
  skipHeavy: boolean
  /** Called after each model goes in: re-bake shadows, rescan the reconstruction, redraw. */
  onChange: () => void
  /** Called at the start and after each model settles. */
  onProgress?: (progress: GlbProgress) => void
  /** Ms to wait before fitting the first model, so the room paints first. Downloads start at once. */
  delay?: number
  /** For tests: where the files come from. */
  source?: GlbSource
}

/** The models a device loads, in loading order: what the room is about first, the car last. */
export function propsToLoad(slots: readonly PropSlot[], skipHeavy: boolean): PropId[] {
  const present = new Set(slots.map(slot => slot.id))
  return ORDER.filter(id => present.has(id) && !(skipHeavy && PROP_SPECS[id].heavy))
}

/**
 * Downloads every model at once, then fits and swaps them in one after another, each for its
 * stand-in. A model that fails, at any step, is logged and left out: its stand-in stays and the
 * others go on. Returns a cleanup that aborts the downloads still running, removes and disposes
 * every model and brings the stand-ins back.
 */
export function mountGlbProps(slots: PropSlot[], { skipHeavy, onChange, onProgress, delay = 400, source = glbSource() }: MountOptions) {
  let stopped = false
  const mounted: { prop: GlbProp; slot: PropSlot; undo?: () => void }[] = []
  // Two models can share a stand-in (both speakers): it comes back when the last one goes.
  const hidden = new Map<T.Object3D, { count: number; visible: boolean; recon: unknown }>()
  const hide = (o: T.Object3D) => {
    const h = hidden.get(o)
    if (h) return void h.count++
    hidden.set(o, { count: 1, visible: o.visible, recon: o.userData.recon })
    o.visible = false
    o.userData.recon = 'skip'
  }
  const show = (o: T.Object3D) => {
    const h = hidden.get(o)
    if (!h || --h.count > 0) return
    o.visible = h.visible
    if (h.recon === undefined) delete o.userData.recon
    else o.userData.recon = h.recon
    hidden.delete(o)
  }

  const bySlot = new Map(slots.map(slot => [slot.id, slot]))
  const ids = propsToLoad(slots, skipHeavy)
  const progress: GlbProgress = { total: ids.length, settled: 0, failed: 0, missing: [] }
  const markMissing = (slot: PropSlot) => {
    if (slot.interactiveId && !slot.fallback.length && !progress.missing.includes(slot.interactiveId)) {
      progress.missing.push(slot.interactiveId)
    }
  }
  slots.filter(slot => !ids.includes(slot.id)).forEach(markMissing)
  const report = () => onProgress?.({ ...progress, missing: [...progress.missing] })
  report()
  // Every download starts now and runs in parallel; a failed one is reported when its turn comes.
  for (const url of new Set(ids.map(id => PROP_SPECS[id].url))) source.load(url).catch(() => {})

  /** Places one loaded model; throws if a step fails, leaving nothing behind. */
  const place = (prop: GlbProp, slot: PropSlot) => {
    let undo: (() => void) | undefined
    try {
      if (slot.place) slot.place(prop)
      else {
        prop.object.position.set(...slot.at)
        prop.object.rotation.y = slot.yaw
      }
      slot.parent.add(prop.object)
      if (slot.within) keepInside(prop.object, slot.within)
      if (slot.interactiveId) {
        prop.object.userData.interactiveId = slot.interactiveId
        prop.object.add(proxy(prop.size))
      }
      undo = slot.onLoaded?.(prop) ?? undefined
    } catch (error) {
      undo?.()
      prop.dispose()
      throw error
    }
    slot.fallback.forEach(hide)
    mounted.push({ prop, slot, undo })
  }

  const run = async () => {
    await new Promise(resolve => setTimeout(resolve, delay))
    for (const id of ids) {
      if (stopped) return
      const slot = bySlot.get(id)!
      const spec = PROP_SPECS[id]
      progress.current = decodeURI(spec.url.split('/').pop() ?? spec.url)
      const prop = await loadGlbProp(spec, source)
      if (stopped) return void prop?.dispose()
      let placed = false
      if (prop) {
        try {
          place(prop, slot)
          placed = true
        } catch (error) {
          reportGlbError(spec.url, error)
        }
      }
      progress.settled++
      if (!placed) {
        progress.failed++
        markMissing(slot)
      }
      report()
      if (placed) onChange()
      // Let a frame through between models.
      await new Promise(resolve => setTimeout(resolve, 0))
    }
  }
  run().catch(error => console.error('[GLB Load Error] mounting stopped:', error))

  return () => {
    stopped = true
    for (const { prop, slot, undo } of mounted.reverse()) {
      undo?.()
      prop.dispose()
      slot.fallback.forEach(show)
    }
    mounted.length = 0
    source.dispose()
  }
}

/** Sources of the bought models. Every CC BY one must be credited where visitors can see it. */
export const MODEL_CREDITS = [
  { model: 'Office Monitor / Workstation Monitor', author: 'DatSketch', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/office-monitor-workstation-monitor-6a7b0147890242418a49f6db26657ab4' },
  { model: 'Office chair gaming chair', author: 'Chenchanchong', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/office-chair-gaming-chair-c0fbfbd6a3f54dffaba765c52054eb0e' },
  { model: 'Speakers Low Poly', author: 'Condo', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/speakers-low-poly-b2e3d6ecef4e40d994066416c395bf0a' },
  { model: 'Turntable', author: 'Mazou', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/turntable-f4a60d727e6c47818f71f312c5b9f78b' },
  { model: 'Robot Arm', author: 'David06', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/robot-arm-2370f3522d4446eaabd1a319d10b7e22' },
  { model: 'Soldering Iron Station', author: 'deslancer', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/soldering-iron-station-563f3a638d0e471baef919d0dacf77c3' },
  { model: 'MultiMeter - FREE', author: 'Mathieu Godard', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/multimeter-free-79ac684e66b34554ba869bd2fc3c2653' },
  { model: 'Snake Plant in Pot', author: 'CHEN', license: 'CC BY-NC-ND 4.0', url: 'https://sketchfab.com/3d-models/snake-plant-in-pot-game-ready-3d-model-aee11e6a64644d3691a1a4fbe47323ef' },
  { model: 'Desk lamp', author: 'KaramellGlass', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/desk-lamp-7377ec591df04445a1aae370017aaa13' },
  { model: 'Porsche 911', author: 'Arslon.Aminboyv', license: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/porsche-911-b142254332b14f38ba61f44fcec8d54a' },
] as const
