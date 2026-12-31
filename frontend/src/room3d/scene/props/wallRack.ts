import * as T from 'three'
import { texture } from './artwork'
import { Model, picture, type V3 } from '../geometry'
import { halfPi } from '../interior'
import { paintPegShadows, pegTools, type PegShadow } from './pegTools'
import { addHitbox } from '../hitbox'
import { wallRack as spot } from '../architecture'

// The wall rack over the desk's corner end, life size, in metres.

const wallFace = spot.face

// 1600 px per metre: the hole grid stays crisp at the closest zoom.
const pegPx = 1600

/**
 * Light neutral-grey pegboard (#7a7e86), so the dim corner never swallows it: just the board and a
 * sharp 25 mm grid of dark holes, each with a light lip. The tools on it are modelled (pegTools).
 */
function pegboardTexture(width: number, height: number) {
  const map = texture(Math.round(width * pegPx), Math.round(height * pegPx), (ctx, w, h) => {
    const mm = pegPx / 1000
    ctx.fillStyle = '#7a7e86'
    ctx.fillRect(0, 0, w, h)
    const pitch = 25 * mm
    for (let y = pitch / 2; y < h; y += pitch)
      for (let x = pitch / 2; x < w; x += pitch) {
        // A light lip under each hole, then the hole itself, crisp and dark.
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)'
        ctx.beginPath(); ctx.arc(x + 0.8, y + 1.2, 3.4 * mm, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#2a2c30'
        ctx.beginPath(); ctx.arc(x, y, 3 * mm, 0, Math.PI * 2); ctx.fill()
      }
  })
  map.anisotropy = 8
  return map
}

/** The tools' soft shadows, on a clear layer just over the board. */
function shadowLayer(group: T.Group, shadows: PegShadow[], size: [number, number], at: V3) {
  const ppm = 500
  const map = texture(Math.round(size[0] * ppm), Math.round(size[1] * ppm), ctx => paintPegShadows(ctx, shadows, ppm))
  const material = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
  material.userData.recon = 'skip'
  const layer = picture(group, size, at, [0, 0, 0], material)
  layer.name = 'peg-tool-shadows'
  layer.receiveShadow = false
  return layer
}

/** The scope's screen at `phase` (radians): the traces scroll left as it grows. */
function paintScope(ctx: CanvasRenderingContext2D, w: number, h: number, phase: number) {
  {
    ctx.fillStyle = '#0f1a14'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(120, 180, 140, 0.25)'
    ctx.lineWidth = 1
    for (let x = 0; x <= w; x += w / 10) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke() }
    for (let y = 0; y <= h; y += h / 8) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
    const trace = (color: string, f: (t: number) => number) => {
      ctx.strokeStyle = color
      ctx.lineWidth = 3
      ctx.beginPath()
      for (let x = 0; x <= w; x += 2) ctx.lineTo(x, h / 2 - f(x / w) * h * 0.32)
      ctx.stroke()
    }
    trace('#9cf0a8', t => Math.sin(t * Math.PI * 6 + phase))
    trace('#f2d27a', t => (Math.sin(t * Math.PI * 12 + 2 * phase) > 0 ? 0.55 : -0.55) * 0.6 - 0.35)
    ctx.fillStyle = '#9cf0a8'
    ctx.font = '600 13px ui-monospace, Menlo, monospace'
    ctx.fillText('CH1 1.00V  2.5ms', 8, 16)
  }
}

export interface WallRack {
  group: T.Group
  /** Redraws the scope's screen with its signal at `phase` (radians): a running trace. */
  drawScope(phase: number): void
}

/** The board lights itself a little (its own texture as glow) so it holds its grey in the dim corner. */
function pegboardMaterial(map: T.Texture) {
  return new T.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.12, roughness: 0.8, metalness: 0.05 })
}

/**
 * A 0.95 m wall rack on wall B, between the corner and the glass board: a light-grey pegboard with
 * its tools hung on steel pegs (pegTools) and three light-charcoal parts bins, over a walnut shelf holding a small
 * oscilloscope and a bench power supply.
 */
export function wallRack(root: T.Group, x: number): WallRack {
  const group = new T.Group()
  group.position.set(x, 0, wallFace)
  const w = 0.95, ph = 0.6, py = 1.68
  const m = new Model()
  // Light-grey pegboard 0.95 × 0.6 m on standoffs, 1.38–1.98 m from the floor, in a slim walnut frame.
  m.box([0, py, 0.018], [w - 0.016, ph - 0.016, 0.01], '#7a7e86', 0.001)
  for (const sx of [-1, 1]) m.box([sx * (w / 2 - 0.006), py, 0.022], [0.012, ph, 0.02], '#5c3c28', 0.002)
  for (const sy of [-1, 1]) m.box([0, py + sy * (ph / 2 - 0.006), 0.022], [w, 0.012, 0.02], '#5c3c28', 0.002)
  // Three light-charcoal parts bins hooked on the bottom row: open tops, real walls, a pale rim along
  // the top edge that lifts them off the board, a few parts inside.
  const binW = 0.15, binH = 0.07, binD = 0.085, wall = 0.004, black = '#464a52', rim = '#a3a8b0'
  for (const bx of [-0.25, -0.07, 0.11]) {
    // Clear of the oscilloscope's top (1.40 m) by about 4 cm.
    const by = py - ph / 2 + 0.095, bz = 0.024 + binD / 2
    m.box([bx, by - binH / 2 + wall / 2, bz], [binW, wall, binD], black, 0.001)
    m.box([bx, by, bz + binD / 2 - wall / 2], [binW, binH, wall], black, 0.001)
    m.box([bx, by + 0.01, bz - binD / 2 + wall / 2], [binW, binH + 0.02, wall], black, 0.001)
    for (const side of [-1, 1]) m.box([bx + side * (binW / 2 - wall / 2), by, bz], [wall, binH, binD], black, 0.001)
    m.box([bx, by + binH / 2 + 0.001, bz + binD / 2 - wall / 2], [binW + 0.002, 0.004, wall + 0.002], rim, 0.001, undefined, 'metal')
    for (const side of [-1, 1]) m.box([bx + side * (binW / 2 - wall / 2), by + binH / 2 + 0.001, bz], [wall + 0.002, 0.004, binD], rim, 0.001, undefined, 'metal')
    // A little stock showing over the rim, in steel and dark grey.
    for (let k = 0; k < 5; k++) {
      m.box([bx - 0.05 + k * 0.025, by + binH / 2 - 0.012, bz + (k % 2 ? 0.012 : -0.01)], [0.014, 0.01, 0.014], k % 2 ? '#8e9399' : '#3a3d41', 0.002, undefined, 'metal')
    }
  }
  // Walnut shelf on two black brackets at 1.22 m.
  m.box([0, 1.22, 0.11], [w, 0.025, 0.22], '#6f4a32', 0.004)
  for (const sx of [-0.36, 0.36]) {
    m.box([sx, 1.16, 0.012], [0.02, 0.12, 0.016], '#1d1d1f', 0.002, undefined, 'metal')
    m.box([sx, 1.198, 0.09], [0.02, 0.016, 0.16], '#1d1d1f', 0.002, undefined, 'metal')
  }
  // Oscilloscope, 0.34 × 0.17 × 0.14 m, screen to the room: a piece of its own, so it outlines and
  // opens on its own.
  const scopeX = spot.scope.x, shelfTop = spot.shelf.top
  const sm = new Model()
  sm.box([scopeX, shelfTop + 0.085, 0.11], [0.34, 0.17, 0.14], '#5a5d60', 0.012, undefined, 'metal')
  sm.box([scopeX, shelfTop + 0.085, 0.181], [0.33, 0.16, 0.004], '#2c2e31', 0.004)
  for (let i = 0; i < 6; i++) {
    sm.cylinder([scopeX + 0.06 + (i % 3) * 0.035, shelfTop + 0.125 - Math.floor(i / 3) * 0.045, 0.186], 0.011, 0.011, 0.012, '#d8d0c0', 'clay', [halfPi, 0, 0])
  }
  for (const [i, color] of ['#e0a54c', '#3a6ea5'].entries()) {
    sm.cylinder([scopeX + spot.scope.jacks[i], shelfTop + spot.scope.jackY, 0.186], 0.008, 0.008, 0.012, color, 'metal', [halfPi, 0, 0])
  }
  // Bench power supply beside it, with red and black posts.
  const psuX = 0.2
  m.box([psuX, shelfTop + 0.055, 0.1], [0.16, 0.11, 0.17], '#e6dcc6', 0.01)
  m.box([psuX - 0.02, shelfTop + 0.08, 0.186], [0.09, 0.035, 0.004], '#1a1c1b', 0.002)
  for (const [i, color] of ['#c43b2f', '#151515'].entries()) {
    m.cylinder([psuX - 0.035 + i * 0.03, shelfTop + 0.03, 0.19], 0.007, 0.007, 0.014, color, 'metal', [halfPi, 0, 0])
  }
  // Its two probes run from the front jacks along the shelf's front edge to two coils lying on the
  // shelf left of the scope: nothing passes through the board.
  for (const [i, color] of ['#e0a54c', '#3a6ea5'].entries()) {
    const jack = scopeX + spot.scope.jacks[i], coilX = -0.43 + i * 0.075, y = shelfTop + 0.004
    sm.rod([jack, shelfTop + spot.scope.jackY, spot.scope.jackZ], [jack - 0.01, y, 0.198 + i * 0.008], 0.004, color)
    sm.rod([jack - 0.01, y, 0.198 + i * 0.008], [coilX + 0.03, y, 0.198 + i * 0.008], 0.004, color)
    sm.cylinder([coilX, y, 0.16], 0.03, 0.03, 0.006, color, 'clay')
    sm.cylinder([coilX, y + 0.0005, 0.16], 0.021, 0.021, 0.0062, '#6f4a32', 'clay')
  }
  group.add(m.finish())
  const scopeGroup = sm.finish()
  scopeGroup.name = 'oscilloscope'
  scopeGroup.userData.interactiveId = 'oscilloscope'
  group.add(scopeGroup)

  const boardSize: [number, number] = [w - 0.024, ph - 0.024]
  const face = 0.0235
  const board = picture(group, boardSize, [0, py, face], [0, 0, 0], pegboardMaterial(pegboardTexture(...boardSize)))
  board.raycast = () => {}
  board.userData.interactiveId = 'pegboard'
  // The tools, modelled, on their pegs, and their soft shadows on the board.
  const tools = pegTools(...boardSize, py, face)
  tools.object.userData.interactiveId = 'pegboard'
  group.add(tools.object)
  shadowLayer(group, tools.shadows, boardSize, [0, py, face + 0.0004])
  // One canvas for both the colour and the glow, so a redraw is one upload.
  const screen = texture(300, 200, (ctx, w, h) => paintScope(ctx, w, h, 0))
  const scope = picture(
    scopeGroup,
    [0.15, 0.1],
    [scopeX - 0.07, shelfTop + 0.095, 0.1835],
    [0, 0, 0],
    new T.MeshStandardMaterial({ map: screen, emissive: '#ffffff', emissiveMap: screen, emissiveIntensity: 0.6, roughness: 0.4 }),
  )
  scope.name = 'oscilloscope-screen'
  const drawScope = (phase: number) => {
    const canvas = screen.image as HTMLCanvasElement
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    paintScope(ctx, canvas.width, canvas.height, phase)
    screen.needsUpdate = true
  }
  scope.raycast = () => {}
  group.userData.reconEdges = 'bbox'
  group.traverse(o => { if ((o as T.Mesh).isMesh) o.raycast = () => {} })
  // Two stations, two boxes that never meet: the board with its tools and bins (from just over the
  // scope's top, 1.40 m), and the scope on the shelf.
  addHitbox(group, new T.Box3(new T.Vector3(-w / 2, py - ph / 2 + 0.035, 0.008), new T.Vector3(w / 2, py + ph / 2, 0.11)), { id: 'pegboard', pad: 0.005 })
  addHitbox(group, new T.Box3(new T.Vector3(scopeX - 0.17, shelfTop, 0.04), new T.Vector3(scopeX + 0.17, shelfTop + 0.17, 0.19)), { id: 'oscilloscope', pad: 0.006 })
  root.add(group)
  return { group, drawScope }
}
