import * as T from 'three'
import type { V3 } from './geometry'
import { deskWalnut } from './interior'
import { addHitbox, boundsIn } from './hitbox'
import {
  PIP_DOCK, PIP_DOCK_TIERS, deskBack, deskHeight, deskToDock, deskToWorld, deskYaw, dockPosition, dockYaw, miniPosition,
} from './workstationLayout'

/**
 * PIP's charging dock on the CV desk: a low Japandi plinth, open all round but for a low lip at
 * its back, facing the room view.
 *
 *   - A thin walnut foot, the desk top's own walnut, a soft rounded square on the desk.
 *   - A stepped plinth in warm matte cream: a wide bottom step and a top step 12 mm in from it,
 *     both rounded squares with large, eased corners. PIP stands on the top step, 1.9 cm up.
 *   - A low, curved lip, of a piece with the plinth: along the back edge, round the two back
 *     corners, then easing down into the top along the sides. Two tiny polished copper contacts
 *     sit in the middle of its inner face.
 *   - A flat matte charcoal disc set flush into the top, PIP's home at its middle, with a very thin
 *     LED ring just inside its rim.
 *   - A thin matte black cable straight out of the middle of the back, curving away along the desk
 *     top to the back of the Mac Studio.
 *
 * Built in the dock's own frame: x across, z out of the open front, y up from the desk top, origin
 * in the middle of the footprint. The reconstruction drafts it as one box.
 */

const { depth: D, floor: F, seat: SEAT, height: TOP } = PIP_DOCK
const [TOP_STEP, BOTTOM_STEP, FOOT] = PIP_DOCK_TIERS

const DISC_RADIUS = 0.08
/** The LED ring: a band 4.5 mm wide just inside the disc's rim. */
const LED_RADIUS = 0.068
const LED_WIDTH = 0.0045

/** The lip: `thick` across, rising `TOP - F` over the top step, its middle line inset `thick / 2`. */
const LIP = { thick: 0.012, rise: TOP - F } as const
const lipA = TOP_STEP.hw - LIP.thick / 2
const lipB = TOP_STEP.hd - LIP.thick / 2
const lipR = TOP_STEP.corner - LIP.thick / 2
/** Along the sides the lip eases down from the back corners' ends (`lipEase`) to nothing (`lipEnd`). */
const lipEase = -lipB + lipR
const lipEnd = -0.025
function lipRise(z: number) {
  if (z <= lipEase) return LIP.rise
  if (z >= lipEnd) return 0
  return LIP.rise * 0.5 * (1 + Math.cos((Math.PI * (z - lipEase)) / (lipEnd - lipEase)))
}
/** The contacts: two copper dots in the middle of the lip's inner face. */
const CONTACTS = { x: 0.011, y: F + 0.017, radius: 0.0032, proud: 0.0018 } as const

/**
 * The top of the lip over (x, z) in the dock frame, in metres over the desk top, or 0 where there is
 * no lip (the contacts count, a few millimetres in from its inner face).
 */
export function lipTop(x: number, z: number) {
  const ax = Math.abs(x), cx = lipA - lipR
  let off: number, rise: number, onBack = false
  if (z <= lipEase && ax <= cx) { off = Math.abs(z + lipB); rise = LIP.rise; onBack = true }
  else if (z <= lipEase) { off = Math.abs(Math.hypot(ax - cx, z - lipEase) - lipR); rise = LIP.rise }
  else if (z < lipEnd) { off = Math.abs(ax - lipA); rise = lipRise(z) }
  else return 0
  const reach = LIP.thick / 2 + (onBack && ax < CONTACTS.x + CONTACTS.radius && z > -lipB ? CONTACTS.proud + 0.001 : 0)
  return off <= reach && rise > 0 ? F + rise : 0
}

/** Where PIP stands and what is round it, for whoever checks that it fits. */
export const DOCK_INSIDE = {
  floor: F,
  front: D / 2,
  lipTop,
  disc: { radius: DISC_RADIUS, z: SEAT },
  led: { radius: LED_RADIUS, width: LED_WIDTH },
} as const

/**
 * A saturated green: at the charging glow (emissive 2–4) a paler green has enough red and blue to
 * tone-map to white, so the ring would read as a white line rather than a green LED.
 */
const CHARGE = new T.Color('#3fd85a')
/** The charge light's green: it washes PIP's feet, the disc and the plinth round it. */
const CHARGE_LIGHT_COLOR = new T.Color('#86f08a')
const STANDBY = new T.Color('#e6b26e')
const LED_OFF = new T.Color('#1c1e21')
/** Seconds per breath while charging. */
const BREATH = 3.6
/** The flash when PIP clicks into the disc: seconds for it to fall to a third. */
const SURGE = 0.35
/**
 * The charge light under PIP, candela: a centimetre over the front of the disc, between PIP's feet
 * and the front of the plinth, so it washes up PIP's front and over the cream plinth in green
 * (inside PIP's shell, as it was, it lit nothing one could see). Low and high in its breath, and on
 * top of that at the surge.
 */
const CHARGE_LIGHT = { low: 0.03, high: 0.055, surge: 0.14, distance: 0.35 } as const
/** Where the charge light sits on the disc: height over the disc top and how far forward of centre. */
const CHARGE_LIGHT_AT = { up: 0.008, forward: 0.05 } as const

export interface PipDock {
  object: T.Group
  /** A short-range warm olive light on the disc, lighting PIP's feet and underside while it charges. */
  light: T.PointLight
  /** The charcoal cable, as laid along the desk, in the dock's frame. */
  cable: T.CatmullRomCurve3
  /**
   * Sets the pad's LED for `nowSec`: a bright olive-green breath while PIP is docked, a dim amber
   * standby while it is out. The moment PIP docks the ring flashes once (a charging surge) and the
   * light under PIP comes up; when it leaves, both ease away. Returns true while it is still easing
   * or flashing.
   */
  update(nowSec: number, docked: boolean): boolean
  /** A still LED: for reduced motion, pauses and the reconstruction. */
  rest(docked: boolean): void
}

function standard(color: string, roughness: number, metalness = 0) {
  return new T.MeshStandardMaterial({ color, roughness, metalness })
}

/** A rectangle ±`hx` × ±`hy` with round corners of radius `r`. */
function roundedRect(hx: number, hy: number, r: number) {
  const s = new T.Shape()
  s.moveTo(-hx + r, -hy)
  s.lineTo(hx - r, -hy)
  s.absarc(hx - r, -hy + r, r, -Math.PI / 2, 0, false)
  s.lineTo(hx, hy - r)
  s.absarc(hx - r, hy - r, r, 0, Math.PI / 2, false)
  s.lineTo(-hx + r, hy)
  s.absarc(-hx + r, hy - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(-hx, -hy + r)
  s.absarc(-hx + r, -hy + r, r, Math.PI, (3 * Math.PI) / 2, false)
  return s
}

/**
 * A rounded-square slab from `y0` to `y1`, its edges eased by `bevel`: as wide as `hw` × `hd` at its
 * widest. With `hole`, a round hole through it at dock z `hole.z`, `hole.r` across at its narrowest.
 */
function slab(hw: number, hd: number, corner: number, y0: number, y1: number, bevel: number, hole?: { z: number, r: number }) {
  const shape = roundedRect(hw - bevel, hd - bevel, corner - bevel)
  // The shape's y is the dock's -z once the slab is laid flat.
  if (hole) shape.holes.push(new T.Path().absarc(0, -hole.z, hole.r + bevel, 0, Math.PI * 2, true))
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: y1 - y0 - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 12,
  })
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0, y0 + bevel, 0)
  return geometry
}

/**
 * The lip: a rounded profile swept along the top step's back edge and round its back corners,
 * full height there, easing down into the top along the sides. Its foot is sunk into the plinth.
 */
function lipGeometry() {
  const cx = lipA - lipR
  const path: { x: number, z: number, nx: number, nz: number }[] = []
  const N = 12
  for (let i = 0; i <= N; i++) path.push({ x: lipA, z: lipEnd + ((lipEase - lipEnd) * i) / N, nx: 1, nz: 0 })
  for (let i = 1; i <= N; i++) {
    const a = (-Math.PI / 2) * (i / N)
    path.push({ x: cx + lipR * Math.cos(a), z: lipEase + lipR * Math.sin(a), nx: Math.cos(a), nz: Math.sin(a) })
  }
  for (let i = 1; i <= N; i++) path.push({ x: cx - (2 * cx * i) / N, z: -lipB, nx: 0, nz: -1 })
  for (let i = 1; i <= N; i++) {
    const a = -Math.PI / 2 - (Math.PI / 2) * (i / N)
    path.push({ x: -cx + lipR * Math.cos(a), z: lipEase + lipR * Math.sin(a), nx: Math.cos(a), nz: Math.sin(a) })
  }
  for (let i = 1; i <= N; i++) path.push({ x: -lipA, z: lipEase + ((lipEnd - lipEase) * i) / N, nx: -1, nz: 0 })

  // The profile across the lip: up its inner face, over a round top, down its outer face.
  const half = LIP.thick / 2
  const foot = -0.005
  const K = 10
  const positions: number[] = []
  for (const { x, z, nx, nz } of path) {
    const rise = lipRise(z)
    const c = Math.max(foot, rise - half)
    const profile: [number, number][] = [[-half, foot], [-half, c]]
    for (let k = 1; k < K; k++) {
      const a = Math.PI - (Math.PI * k) / K
      profile.push([half * Math.cos(a), c + half * Math.sin(a)])
    }
    profile.push([half, c], [half, foot])
    for (const [u, v] of profile) positions.push(x + nx * u, F + v, z + nz * u)
  }
  const ring = K + 3
  const index: number[] = []
  for (let i = 0; i + 1 < path.length; i++) {
    for (let j = 0; j + 1 < ring; j++) {
      const a = i * ring + j, b = a + 1, c = a + ring, d = c + 1
      index.push(a, c, b, b, c, d)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  // Face it outward: the top of the round, over the back, must face up.
  const top = (2 * N + N / 2) * ring + Math.floor(ring / 2)
  if (geometry.attributes.normal.getY(top) < 0) {
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]]
    geometry.setIndex(index)
    geometry.computeVertexNormals()
  }
  return geometry
}

export function createPipDock(): PipDock {
  const root = new T.Group()
  root.name = 'pip-dock'
  root.userData.reconEdges = 'bbox'

  const cream = new T.MeshStandardMaterial({ color: '#ebe2d2', roughness: 0.45, metalness: 0.05 })
  const walnut = standard(deskWalnut, 0.55)
  const charcoal = standard('#24262a', 0.75)
  const copper = standard('#c99c57', 0.25, 0.85)

  const add = (geometry: T.BufferGeometry, material: T.Material, name: string, at: V3 = [0, 0, 0]) => {
    const mesh = new T.Mesh(geometry, material)
    mesh.position.set(...at)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.name = name
    root.add(mesh)
    return mesh
  }

  // The walnut foot, then the plinth's two steps; the top one has the charging disc set into it.
  add(slab(FOOT.hw, FOOT.hd, FOOT.corner, 0, FOOT.top, 0.0015), walnut, 'pip-dock-foot')
  add(slab(BOTTOM_STEP.hw, BOTTOM_STEP.hd, BOTTOM_STEP.corner, FOOT.top - 0.0005, BOTTOM_STEP.top, 0.0025), cream, 'pip-dock-plinth')
  add(slab(TOP_STEP.hw, TOP_STEP.hd, TOP_STEP.corner, BOTTOM_STEP.top - 0.002, F, 0.002, { z: SEAT, r: DISC_RADIUS }), cream, 'pip-dock-plinth')
  add(new T.CylinderGeometry(DISC_RADIUS, DISC_RADIUS, F - BOTTOM_STEP.top + 0.002, 72), charcoal, 'pip-dock-disc', [0, (F + BOTTOM_STEP.top - 0.002) / 2, SEAT])

  // The low lip round the back, and its two copper contacts.
  add(lipGeometry(), cream, 'pip-dock-lip')
  const dot = new T.SphereGeometry(CONTACTS.radius, 16, 12)
  dot.scale(1, 1, CONTACTS.proud / CONTACTS.radius)
  for (const x of [-CONTACTS.x, CONTACTS.x]) add(dot, copper, 'pip-dock-contact', [x, CONTACTS.y, -lipB + LIP.thick / 2])

  // The LED ring, a hair over the disc, and a soft glow on the disc either side of it.
  const led = new T.MeshStandardMaterial({
    color: LED_OFF, emissive: CHARGE.clone(), emissiveIntensity: 1.2, roughness: 0.35,
    polygonOffset: true, polygonOffsetFactor: -1,
  })
  const ring = new T.Mesh(new T.RingGeometry(LED_RADIUS - LED_WIDTH / 2, LED_RADIUS + LED_WIDTH / 2, 96), led)
  ring.name = 'pip-dock-led'
  ring.rotation.x = -Math.PI / 2
  ring.position.set(0, F + 0.0003, SEAT)
  ring.receiveShadow = true
  root.add(ring)
  const glowMaterial = new T.MeshBasicMaterial({
    color: CHARGE.clone(), transparent: true, opacity: 0.18, depthWrite: false, blending: T.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2, toneMapped: false,
  })
  glowMaterial.userData.recon = 'skip'
  const glow = new T.Mesh(new T.RingGeometry(LED_RADIUS - 0.011, LED_RADIUS + 0.011, 96), glowMaterial)
  glow.name = 'pip-dock-glow'
  glow.rotation.x = -Math.PI / 2
  glow.position.set(0, F + 0.0005, SEAT)
  root.add(glow)

  // The cable: straight out of the middle of the back, low on the desk top, then a soft curve along
  // the desk's back edge and under the back of the Mac Studio.
  const r = 0.003
  const lie = deskHeight + r
  const fromDesk = (x: number, z: number) => new T.Vector3(...deskToDock([x, lie, z]))
  const cable = new T.CatmullRomCurve3([
    new T.Vector3(0, r + 0.002, -D / 2 + 0.01),
    new T.Vector3(0, r, -D / 2 - 0.025),
    fromDesk(0.45, deskBack + 0.026),
    fromDesk(0.3, deskBack + 0.022),
    fromDesk(0.15, deskBack + 0.03),
    fromDesk(miniPosition[0] + 0.02, miniPosition[2] - 0.09),
  ], false, 'centripetal')
  const wire = add(new T.TubeGeometry(cable, 96, r, 8, false), standard('#1c1d20', 0.8), 'pip-dock-cable')
  wire.castShadow = false

  root.traverse(o => { (o as T.Mesh).raycast = () => {} })
  // The dock is a station of its own: the plinth, lip, disc and LED outline on hover (not the cable
  // along the desk), and one box over the plinth takes the pointer. PIP, standing in it, is nearer
  // the eye and keeps its own clicks.
  const station = (mesh: T.Mesh) => mesh.name !== 'pip-dock-cable' && mesh.name !== 'pip-dock-glow'
  root.traverse(o => { if ((o as T.Mesh).isMesh && station(o as T.Mesh)) o.userData.interactiveId = 'pip-dock' })
  addHitbox(root, boundsIn(root, root, station), { id: 'pip-dock', pad: 0.006, name: 'pip-dock-hitbox' })
  root.position.set(...deskToWorld(dockPosition))
  root.rotation.y = dockYaw + deskYaw

  // The charge light: low over the front of the disc, shining up PIP's front. No shadow.
  const light = new T.PointLight(CHARGE_LIGHT_COLOR, 0, CHARGE_LIGHT.distance, 2)
  light.name = 'pip-dock-charge-light'
  light.position.set(0, F + CHARGE_LIGHT_AT.up, SEAT + CHARGE_LIGHT_AT.forward)
  light.castShadow = false
  root.add(light)

  // The LED: `mix` eases between standby (0) and charging (1); `surge` is the docking flash.
  let mix = 1
  let last = -1
  let wasDocked = true
  let surgeAt = -Infinity
  const surgeLevel = (nowSec: number) => {
    const since = nowSec - surgeAt
    return since >= 0 && since < 6 * SURGE ? Math.exp(-since / SURGE) : 0
  }
  const show = (nowSec: number, still: boolean) => {
    const breath = still ? 0.5 : 0.5 - 0.5 * Math.cos((2 * Math.PI * nowSec) / BREATH)
    const surge = still ? 0 : surgeLevel(nowSec)
    const charging = 2.2 + 1.5 * breath
    const standby = 0.32
    led.emissive.copy(STANDBY).lerp(CHARGE, mix)
    led.emissiveIntensity = standby + (charging - standby) * mix + 4.8 * surge
    glowMaterial.color.copy(led.emissive)
    glowMaterial.opacity = 0.06 + (0.4 + 0.3 * breath) * mix + 0.3 * surge
    light.intensity = (CHARGE_LIGHT.low + (CHARGE_LIGHT.high - CHARGE_LIGHT.low) * breath) * mix + CHARGE_LIGHT.surge * surge
    return surge
  }

  function update(nowSec: number, docked: boolean) {
    const dt = last < 0 ? 0 : Math.min(Math.max(nowSec - last, 0), 0.25)
    last = nowSec
    // PIP has just clicked into the disc: one bright pulse to confirm it is charging.
    if (docked && !wasDocked) surgeAt = nowSec
    wasDocked = docked
    const target = docked ? 1 : 0
    mix += (target - mix) * (1 - Math.exp(-dt * 3))
    if (Math.abs(target - mix) < 0.002) mix = target
    const surge = show(nowSec, false)
    return mix !== target || surge > 0.004
  }

  function rest(docked: boolean) {
    mix = docked ? 1 : 0
    last = -1
    wasDocked = docked
    surgeAt = -Infinity
    show(0, true)
  }

  rest(true)
  return { object: root, light, cable, update, rest }
}
