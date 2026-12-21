import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seeded, texture } from './artwork'
import { Model, picture, type V3 } from './geometry'
import { halfPi } from './interior'
import { benchToWorld, labBenchPosition, labBenchSize, labBenchYaw } from './architecture'
import type { PropSlot } from './hybridProps'

// Everything here sits on the hardware bench's anti-static mat, in the bench's own frame:
// x along its length, z toward the rug (front), y up from the floor.
const S = labBenchSize.height + 0.006

function item(at: readonly [number, number], yaw: number, ...children: T.Object3D[]) {
  const group = new T.Group()
  group.add(...children)
  group.position.set(at[0], S, at[1])
  group.rotation.y = yaw
  // The reconstruction drafts each small item as one box instead of every edge.
  group.userData.reconEdges = 'bbox'
  return group
}

function flat(group: T.Object3D, size: [number, number], y: number, map: T.Texture, roughness = 0.6) {
  return picture(group as T.Group, size, [0, y, 0], [-halfPi, 0, 0], new T.MeshStandardMaterial({ map, roughness }))
}

/** A curved lead through the given points, merged into a vertex-coloured model. */
function lead(m: Model, points: V3[], radius: number, color: string) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
  m.add(new T.TubeGeometry(curve, Math.max(12, points.length * 8), radius, 6, false), color, [0, 0, 0])
}

// ---------------------------------------------------------------- textures

function pcbTexture(board: string, label: string, seed: number) {
  return texture(512, 340, (ctx, w, h) => {
    const rand = seeded(seed)
    ctx.fillStyle = board
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(214, 178, 92, 0.75)'
    ctx.lineCap = 'round'
    for (let i = 0; i < 26; i++) {
      ctx.lineWidth = 2 + rand() * 4
      let x = 30 + rand() * (w - 60), y = 30 + rand() * (h - 60)
      ctx.beginPath()
      ctx.moveTo(x, y)
      for (let k = 0; k < 3; k++) {
        if (rand() > 0.5) x = T.MathUtils.clamp(x + (rand() - 0.5) * 220, 20, w - 20)
        else y = T.MathUtils.clamp(y + (rand() - 0.5) * 160, 20, h - 20)
        ctx.lineTo(x, y)
      }
      ctx.stroke()
      ctx.fillStyle = '#d9b968'
      ctx.beginPath()
      ctx.arc(x, y, 5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = '#d9b968'
    for (let i = 0; i < 18; i++) ctx.fillRect(40 + i * 24, h - 40, 12, 18)
    for (const [x, y] of [[18, 18], [w - 18, 18], [18, h - 18], [w - 18, h - 18]]) {
      ctx.fillStyle = '#d9b968'
      ctx.beginPath()
      ctx.arc(x, y, 11, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#2b2b2b'
      ctx.beginPath()
      ctx.arc(x, y, 6, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(245, 242, 232, 0.92)'
    ctx.font = '600 22px ui-monospace, Menlo, monospace'
    ctx.fillText(label, 40, 44)
    ctx.font = '500 15px ui-monospace, Menlo, monospace'
    ctx.fillText('R1  R2  C4   U1', 300, 120)
  })
}

function breadboardTexture() {
  return texture(660, 220, (ctx, w, h) => {
    ctx.fillStyle = '#f1efe8'
    ctx.fillRect(0, 0, w, h)
    for (const [y, color] of [[10, '#c8423a'], [30, '#3a63b5'], [h - 30, '#c8423a'], [h - 10, '#3a63b5']] as const) {
      ctx.fillStyle = color
      ctx.fillRect(14, y - 1, w - 28, 2)
    }
    ctx.fillStyle = '#4d4b47'
    for (const y of [16, 24, h - 24, h - 16]) for (let x = 22; x < w - 20; x += 11) if ((x / 11) % 6 !== 5) ctx.fillRect(x, y - 2, 4, 4)
    for (let r = 0; r < 10; r++) {
      const y = 50 + r * 12.5 + (r >= 5 ? 8 : 0)
      for (let x = 22; x < w - 18; x += 10.6) ctx.fillRect(x, y - 2, 4, 4)
    }
    ctx.fillStyle = '#dcd9d0'
    ctx.fillRect(14, h / 2 - 4, w - 28, 8)
  })
}

function notebookPage(side: 'left' | 'right') {
  return texture(420, 560, (ctx, w, h) => {
    const rand = seeded(side === 'left' ? 71 : 72)
    ctx.fillStyle = '#f4eedf'
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(96, 130, 170, 0.32)'
    ctx.lineWidth = 1.5
    for (let y = 60; y < h - 20; y += 26) {
      ctx.beginPath()
      ctx.moveTo(20, y)
      ctx.lineTo(w - 20, y)
      ctx.stroke()
    }
    const shade = ctx.createLinearGradient(side === 'left' ? w : 0, 0, side === 'left' ? w - 40 : 40, 0)
    shade.addColorStop(0, 'rgba(80, 60, 40, 0.22)')
    shade.addColorStop(1, 'rgba(80, 60, 40, 0)')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = 'rgba(40, 46, 60, 0.85)'
    ctx.font = 'italic 600 22px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive'
    const lines = side === 'left'
      ? ['arm v2 — servo map', 'J1 base   PWM 9', 'J2 shldr  PWM 10', 'J3 elbow  PWM 11', 'J4 grip   PWM 6', 'IK: θ2 = acos(..)', '5V @ 2A — check!']
      : ['PCB rev B', '- reflow U1', '- swap R4 → 4k7']
    lines.forEach((t, i) => ctx.fillText(t, 28 + rand() * 6, 54 + i * 26))
    if (side === 'right') {
      // Quick sketch of the arm's joints and reach.
      ctx.strokeStyle = 'rgba(40, 46, 60, 0.8)'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(90, 470)
      ctx.lineTo(150, 340)
      ctx.lineTo(280, 300)
      ctx.lineTo(320, 360)
      ctx.stroke()
      for (const [x, y] of [[90, 470], [150, 340], [280, 300]]) {
        ctx.beginPath()
        ctx.arc(x, y, 12, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.fillRect(50, 476, 80, 10)
      ctx.setLineDash([6, 6])
      ctx.beginPath()
      ctx.arc(90, 470, 250, -1.25, -0.2)
      ctx.stroke()
    }
  })
}

function lcdTexture() {
  return texture(200, 80, (ctx, w, h) => {
    ctx.fillStyle = '#a8b49a'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#1d2219'
    ctx.font = '700 46px ui-monospace, Menlo, monospace'
    ctx.textAlign = 'right'
    ctx.fillText('4.98', w - 44, 58)
    ctx.font = '700 20px ui-monospace, Menlo, monospace'
    ctx.fillText('V', w - 16, 58)
    ctx.textAlign = 'left'
    ctx.font = '600 13px ui-monospace, Menlo, monospace'
    ctx.fillText('DC  AUTO', 10, 18)
  })
}

// ---------------------------------------------------------------- items

function pcb(size: [number, number], board: string, label: string, seed: number, chips: [number, number, number][]) {
  const g = new T.Group()
  const m = new Model()
  m.box([0, 0.0008, 0], [size[0], 0.0016, size[1]], board, 0)
  for (const [x, z, s] of chips) m.box([x, 0.0035, z], [s, 0.003, s], '#151515', 0.0005)
  // A pin header along one edge.
  m.box([0, 0.004, -size[1] / 2 + 0.008], [size[0] * 0.7, 0.006, 0.005], '#1d1d1d', 0)
  g.add(m.finish())
  flat(g, size, 0.0017, pcbTexture(board, label, seed), 0.45)
  return g
}

function breadboards() {
  const g = new T.Group()
  const m = new Model()
  const map = breadboardTexture()
  for (const z of [-0.031, 0.031]) {
    m.box([0, 0.0045, z], [0.165, 0.009, 0.055], '#ecebe5', 0.001)
    flat(g, [0.165, 0.055], 0.0091, map, 0.7).position.z = z
  }
  // Jumper wires: short hops across the channel and a few long arcs off the board.
  const rand = seeded(311)
  const colors = ['#d23b30', '#1b1b1b', '#e2b733', '#2f6fc4', '#2f9b55', '#e07b2c']
  for (let i = 0; i < 9; i++) {
    const x0 = -0.07 + rand() * 0.14, x1 = x0 + (rand() - 0.5) * 0.06
    const z0 = -0.05 + rand() * 0.04, z1 = 0.015 + rand() * 0.04
    const lift = 0.012 + rand() * 0.02
    lead(m, [[x0, 0.009, z0], [x0, 0.009 + lift, z0 + 0.008], [x1, 0.009 + lift, z1 - 0.008], [x1, 0.009, z1]], 0.0011, colors[i % colors.length])
  }
  // Leads out to the controller board on the left.
  for (let i = 0; i < 4; i++) {
    const z = -0.04 + i * 0.012
    lead(m, [[-0.075, 0.009, z], [-0.11, 0.035 + i * 0.004, z + 0.01], [-0.2, 0.03, z + 0.03], [-0.255, 0.006, 0.02 + i * 0.006]], 0.0011, colors[(i + 2) % colors.length])
  }
  // A few parts plugged in: two LEDs, a resistor and a small servo-driver chip.
  m.box([0.03, 0.0125, -0.031], [0.02, 0.007, 0.008], '#1a1a1a', 0.001)
  for (const [x, c] of [[-0.03, '#e04a3a'], [-0.015, '#58c06a']] as const) {
    m.cylinder([x, 0.018, 0.03], 0.0025, 0.0025, 0.008, c)
    m.ball([x, 0.022, 0.03], [0.0025, 0.0025, 0.0025], c)
  }
  m.rod([0.045, 0.014, 0.02], [0.065, 0.014, 0.04], 0.0018, '#c9b48a', 'clay')
  g.add(m.finish())
  return g
}

/** A clear parts box; `lid` is the lid's angle about its hinge (0 closed, -1.95 standing open). */
function partsBox(lid = -1.95, seed = 97) {
  const g = new T.Group()
  const w = 0.26, h = 0.045, d = 0.17, t = 0.0025
  const panels: T.BufferGeometry[] = []
  const panel = (at: V3, size: V3) => {
    const geo = new T.BoxGeometry(...size)
    geo.translate(...at)
    panels.push(geo)
  }
  panel([0, t / 2, 0], [w, t, d])
  for (const s of [-1, 1]) {
    panel([0, h / 2, s * (d / 2 - t / 2)], [w, h, t])
    panel([s * (w / 2 - t / 2), h / 2, 0], [t, h, d])
  }
  // Dividers: four columns by three rows of compartments.
  for (let i = 1; i < 4; i++) panel([-w / 2 + (i * w) / 4, h * 0.42, 0], [t * 0.7, h * 0.84, d - 2 * t])
  for (let i = 1; i < 3; i++) panel([0, h * 0.42, -d / 2 + (i * d) / 3], [w - 2 * t, h * 0.84, t * 0.7])
  // The lid is hinged at the back.
  const cover = new T.BoxGeometry(w, t, d)
  cover.translate(0, 0, d / 2)
  cover.rotateX(lid)
  cover.translate(0, h, -d / 2)
  panels.push(cover)
  const clear = new T.MeshStandardMaterial({
    color: '#e6eef0',
    transparent: true,
    opacity: 0.28,
    roughness: 0.08,
    metalness: 0,
    depthWrite: false,
  })
  const shell = new T.Mesh(mergeGeometries(panels)!, clear)
  panels.forEach(p => p.dispose())
  shell.renderOrder = 2
  g.add(shell)
  // Loose parts in each compartment.
  const m = new Model()
  const rand = seeded(seed)
  const kinds = ['#c9b48a', '#2f6fc4', '#151515', '#d23b30', '#e2b733', '#9b9a96']
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 3; r++) {
      const cx = -w / 2 + (c + 0.5) * (w / 4), cz = -d / 2 + (r + 0.5) * (d / 3)
      const color = kinds[(c * 3 + r) % kinds.length]
      for (let k = 0; k < 6; k++) {
        const at: V3 = [cx + (rand() - 0.5) * 0.04, 0.006 + rand() * 0.006, cz + (rand() - 0.5) * 0.03]
        if (color === '#c9b48a') m.rod(at, [at[0] + 0.012, at[1], at[2] + 0.004], 0.0022, color, 'clay')
        else m.ball(at, [0.004, 0.004, 0.004], color)
      }
    }
  }
  g.add(m.finish())
  return g
}

function multimeter() {
  const g = new T.Group()
  const m = new Model()
  // Yellow holster, dark face, rotary dial and three jacks; lying flat, display toward the front.
  m.box([0, 0.017, 0], [0.09, 0.034, 0.18], '#e2b22a', 0.012)
  m.box([0, 0.0345, 0.004], [0.072, 0.003, 0.158], '#2a2a28', 0.004)
  m.cylinder([0, 0.04, -0.018], 0.024, 0.026, 0.01, '#1c1c1b')
  m.box([0, 0.0455, -0.018], [0.006, 0.002, 0.034], '#d9d5cc', 0.0008, [0, 0.6, 0])
  const jacks: V3[] = [[-0.022, 0.037, -0.066], [0, 0.037, -0.066], [0.022, 0.037, -0.066]]
  jacks.forEach((p, i) => m.cylinder(p, 0.005, 0.005, 0.006, i === 2 ? '#c0392b' : '#151515'))
  // Probe leads curl across the mat to two probes.
  lead(m, [jacks[1], [0.005, 0.05, -0.1], [0.06, 0.012, -0.13], [0.15, 0.004, -0.06], [0.19, 0.004, 0.04]], 0.0022, '#1b1b1b')
  lead(m, [jacks[2], [0.03, 0.05, -0.1], [0.11, 0.01, -0.16], [0.22, 0.004, -0.1], [0.24, 0.004, 0.0]], 0.0022, '#c0392b')
  for (const [x, z, c] of [[0.19, 0.04, '#1b1b1b'], [0.24, 0.0, '#c0392b']] as const) {
    m.rod([x, 0.006, z], [x + 0.012, 0.006, z + 0.1], 0.0045, c)
    m.rod([x + 0.012, 0.006, z + 0.1], [x + 0.015, 0.006, z + 0.13], 0.0012, '#c9c6bf')
  }
  g.add(m.finish())
  flat(g, [0.056, 0.03], 0.0365, lcdTexture(), 0.3).position.z = 0.04
  return g
}

function solderingStation() {
  const g = new T.Group()
  const m = new Model()
  m.box([0, 0.01, 0], [0.11, 0.02, 0.15], '#2b2b29', 0.004, undefined, 'metal')
  m.box([-0.025, 0.024, 0.045], [0.05, 0.01, 0.045], '#d9b44a', 0.003)
  // Coil holder rising toward the back at 35°, with the iron resting in it.
  const tilt = 0.6
  const axis = new T.Vector3(0, Math.sin(tilt), -Math.cos(tilt))
  const foot = new T.Vector3(0.02, 0.03, 0.03)
  const coilPts: V3[] = []
  const side = new T.Vector3(1, 0, 0), up = new T.Vector3().crossVectors(axis, side).normalize()
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2 * 6
    const p = foot.clone().addScaledVector(axis, (i / 48) * 0.085)
      .addScaledVector(side, Math.cos(a) * 0.016).addScaledVector(up, Math.sin(a) * 0.016)
    coilPts.push(p.toArray() as V3)
  }
  lead(m, coilPts, 0.0016, '#c9c6bf')
  m.rod(foot.toArray() as V3, [0.02, 0.02, 0.03], 0.01, '#3a3a37')
  const at = (s: number) => foot.clone().addScaledVector(axis, s).toArray() as V3
  m.rod(at(0.01), at(0.075), 0.005, '#bdb9b1')
  m.rod(at(0.075), at(0.095), 0.011, '#6c6a64')
  m.rod(at(0.095), at(0.19), 0.013, '#2f4f6f')
  m.rod(at(0.19), at(0.215), 0.009, '#1b1b1b')
  // The cord runs off the back edge of the bench.
  const end = new T.Vector3(...at(0.215))
  lead(m, [end.toArray() as V3, [end.x + 0.04, end.y + 0.02, end.z - 0.05], [0.12, 0.004, -0.2], [0.2, 0.004, -0.34]], 0.0025, '#1b1b1b')
  g.add(m.finish())
  return g
}

function openNotebook() {
  const g = new T.Group()
  const m = new Model()
  m.box([0, 0.003, 0], [0.31, 0.006, 0.215], '#5a3d2c', 0.003)
  m.box([0, 0.009, 0], [0.006, 0.006, 0.205], '#3d2a1f', 0.002)
  g.add(m.finish())
  for (const side of ['left', 'right'] as const) {
    const s = side === 'left' ? -1 : 1
    // Each page lifts slightly toward the spine.
    picture(g, [0.148, 0.205], [s * 0.076, 0.011, 0], [-halfPi, s * 0.05, 0],
      new T.MeshStandardMaterial({ map: notebookPage(side), roughness: 0.85 }))
  }
  // A pencil resting across the right page.
  const p = new Model()
  p.rod([0.03, 0.016, 0.07], [0.15, 0.016, -0.03], 0.0035, '#e0b43c', 'clay')
  p.rod([0.15, 0.016, -0.03], [0.162, 0.016, -0.04], 0.002, '#3a3a37', 'clay')
  g.add(p.finish())
  return g
}

/** A desktop robot arm with four joints, posed mid-reach over the bench. */
function robotArm() {
  const m = new Model()
  const cream = '#ebe4d6', dark = '#2a2a28', accent = '#e07b2c'
  m.cylinder([0, 0.012, 0], 0.075, 0.08, 0.024, dark, 'metal')
  m.cylinder([0, 0.045, 0], 0.055, 0.06, 0.045, cream)
  m.cylinder([0, 0.07, 0], 0.03, 0.03, 0.006, accent)
  // Joints and links in the arm's own vertical plane (x is the reach direction).
  const shoulder: V3 = [0, 0.105, 0]
  const link = (from: V3, angleFromVertical: number, length: number): V3 => [
    from[0] + Math.sin(angleFromVertical) * length,
    from[1] + Math.cos(angleFromVertical) * length,
    0,
  ]
  const elbow = link(shoulder, 0.6, 0.17)
  const wrist = link(elbow, 2.0, 0.14)
  const tool = link(wrist, 2.6, 0.045)
  for (const [p, r] of [[shoulder, 0.032], [elbow, 0.026], [wrist, 0.02]] as const) {
    m.cylinder(p, r, r, 0.05, dark, 'metal', [halfPi, 0, 0])
    m.cylinder(p, r * 0.55, r * 0.55, 0.054, accent, 'clay', [halfPi, 0, 0])
  }
  m.rod([0, 0.07, 0], shoulder, 0.022, cream, 'clay')
  m.rod(shoulder, elbow, 0.022, cream, 'clay')
  m.rod(elbow, wrist, 0.018, cream, 'clay')
  m.rod(wrist, tool, 0.012, dark)
  for (const s of [-1, 1]) {
    const tip: V3 = [tool[0] + 0.012, tool[1] - 0.03, s * 0.012]
    m.rod([tool[0], tool[1], s * 0.008], tip, 0.005, dark)
  }
  // Ribbon of servo cables down the back of the arm.
  lead(m, [[-0.02, 0.06, 0.02], [-0.03, 0.1, 0.03], [elbow[0] - 0.03, elbow[1], 0.03], [wrist[0], wrist[1] + 0.02, 0.025]], 0.002, '#3a3a37')
  return m.finish()
}

function cartLabel(text: string) {
  const map = texture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#ece6da'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#2a2b2e'
    ctx.font = '600 26px ui-monospace, Menlo, monospace'
    ctx.textAlign = 'center'
    ctx.fillText(text, w / 2, 42)
  })
  return new T.MeshStandardMaterial({ map, roughness: 0.7 })
}

/**
 * A three-tier steel tool cart on casters, 0.48 × 0.36 × 0.72 m, in charcoal: a clear-lidded parts
 * organiser on top, a labelled matte black parts box in the middle, a flat tool tray at the bottom.
 */
function toolCart() {
  const group = new T.Group()
  const m = new Model()
  const w = 0.48, d = 0.36, h = 0.72, steel = '#2e3033', tray = '#36393d'
  for (const x of [-w / 2 + 0.012, w / 2 - 0.012])
    for (const z of [-d / 2 + 0.012, d / 2 - 0.012]) {
      m.box([x, (0.05 + h) / 2, z], [0.016, h - 0.05, 0.016], steel, 0.003, undefined, 'metal')
      m.box([x, 0.042, z], [0.012, 0.016, 0.012], steel, 0.002, undefined, 'metal')
      m.cylinder([x, 0.022, z], 0.022, 0.022, 0.016, '#151515', 'clay', [halfPi, 0, 0])
    }
  for (const y of [0.12, 0.4, 0.68]) {
    m.box([0, y, 0], [w - 0.01, 0.008, d - 0.01], tray, 0.002, undefined, 'metal')
    for (const side of [-1, 1]) {
      m.box([0, y + 0.02, side * (d / 2 - 0.006)], [w - 0.01, 0.04, 0.005], tray, 0.001, undefined, 'metal')
      m.box([side * (w / 2 - 0.006), y + 0.02, 0], [0.005, 0.04, d - 0.01], tray, 0.001, undefined, 'metal')
    }
  }
  // A slim steel push bar at one end.
  m.rod([-w / 2 - 0.025, h - 0.02, -0.11], [-w / 2 - 0.025, h - 0.02, 0.11], 0.012, steel, 'metal')
  for (const z of [-0.11, 0.11]) m.rod([-w / 2 + 0.004, h - 0.02, z], [-w / 2 - 0.025, h - 0.02, z], 0.01, steel, 'metal')
  // Middle tier: a matte black lidded parts box.
  m.box([0.02, 0.404 + 0.055, 0], [0.3, 0.11, 0.22], '#1c1e22', 0.008)
  m.box([0.02, 0.404 + 0.113, 0], [0.31, 0.012, 0.23], '#232528', 0.004)
  // Bottom tier: a flat charcoal tool tray with a few tools laid in it.
  m.box([0, 0.124 + 0.006, 0], [0.4, 0.012, 0.28], '#2c2e33', 0.003)
  for (const side of [-1, 1]) m.box([0, 0.124 + 0.02, side * 0.137], [0.4, 0.028, 0.006], '#2c2e33', 0.001)
  for (const side of [-1, 1]) m.box([side * 0.197, 0.124 + 0.02, 0], [0.006, 0.028, 0.28], '#2c2e33', 0.001)
  for (let k = 0; k < 4; k++) {
    const z = -0.09 + k * 0.06
    m.rod([-0.15, 0.142, z], [0.02 + k * 0.03, 0.142, z], 0.012, k % 2 ? '#5f6369' : '#3a3d41')
    m.rod([0.02 + k * 0.03, 0.142, z], [0.12 + k * 0.02, 0.142, z], 0.004, '#b4b8bd', 'metal')
  }
  group.add(m.finish())
  // Top tier: the clear parts organiser, lid closed.
  const organiser = partsBox(0, 131)
  organiser.position.set(0.02, 0.684, 0)
  group.add(organiser)
  const label = (text: string, at: V3) => {
    const plane = new T.Mesh(new T.PlaneGeometry(0.1, 0.025), cartLabel(text))
    plane.position.set(...at)
    plane.rotation.y = halfPi
    group.add(plane)
  }
  // Labels face the room (+x of the cart is the room side once it is turned with the bench).
  label('M3 / M4', [0.171, 0.47, 0])
  label('JST · DUPONT', [0.171, 0.72, 0])
  group.userData.reconEdges = 'bbox'
  return group
}

/** Bench-local [x, z] of the main pieces. */
const layout = {
  meter: [0.3, -0.3],
  iron: [-1.0, 0.05],
  arm: [0.82, 0.05],
  lamp: [-0.1, 0.36],
} as const satisfies Record<string, readonly [number, number]>
/**
 * The arm's yaw: a quarter turn on the bench's, so its body and gripper lie along the bench's
 * length, reaching from the right end toward the board and breadboard in the middle.
 */
const armYaw = labBenchYaw + Math.PI / 2

/**
 * The hardware bench, laid out for someone who swings the desk chair round to it. The chair side
 * (bench-local -z, toward the desk) is the hands-on half: the open notebook, the green board, the
 * breadboard and the meter. The ends and the far edge hold the equipment: the iron at the left end,
 * the robot arm at the right end with its gripper turned to the board, the lamp on the far edge
 * shining down onto the working half. One table on two end frames.
 */
export function labGear(root: T.Group) {
  const bench = new T.Group()
  bench.position.set(...labBenchPosition)
  bench.rotation.y = labBenchYaw
  // Bench-local: x along the bench (+x toward the back wall: the right end as seen from the room),
  // z across it (-z toward the chair, +z toward the rug). Items face the chair (yaw ≈ π).
  const meter = item(layout.meter, Math.PI + 0.3, multimeter())
  const iron = item(layout.iron, Math.PI + 0.25, solderingStation())
  const arm = item(layout.arm, armYaw - labBenchYaw, robotArm())
  const cart = toolCart()
  // At the bench's left end, beside the iron, square to it.
  cart.position.set(-labBenchSize.length / 2 - 0.06 - 0.18, 0, 0)
  cart.rotation.y = -halfPi
  bench.add(
    item([-0.38, -0.07], Math.PI + 0.1, breadboards()),
    item([-0.02, -0.08], Math.PI - 0.15, pcb([0.17, 0.11], '#1f6b3a', 'SOFTLAB · MCU v2', 43, [[0.0, 0.0, 0.028], [0.05, 0.02, 0.012], [-0.05, -0.02, 0.01]])),
    item([-0.3, -0.31], Math.PI, openNotebook()),
    meter,
    arm,
    iron,
    cart,
  )
  bench.traverse(object => {
    if ((object as T.Mesh).isMesh) object.raycast = () => {}
  })
  root.add(bench)

  // The bought models stand where the built-in pieces were, inside the bench top.
  const [cx, , cz] = labBenchPosition
  const quarter = Math.abs(Math.sin(labBenchYaw)) > 0.5
  const halfX = (quarter ? labBenchSize.depth : labBenchSize.length) / 2 - 0.03
  const halfZ = (quarter ? labBenchSize.length : labBenchSize.depth) / 2 - 0.03
  const top = new T.Box3(new T.Vector3(cx - halfX, S, cz - halfZ), new T.Vector3(cx + halfX, S + 0.8, cz + halfZ))
  const on = ([x, z]: readonly [number, number]): V3 => {
    const [wx, wz] = benchToWorld(x, z)
    return [wx, S, wz]
  }
  const slots = {
    multimeter: { id: 'multimeter', parent: root, at: on(layout.meter), yaw: labBenchYaw + Math.PI + 0.3, fallback: [meter], within: top },
    solderingStation: { id: 'solderingStation', parent: root, at: on(layout.iron), yaw: labBenchYaw + Math.PI + 0.25, fallback: [iron], within: top },
    robotArm: { id: 'robotArm', parent: root, at: on(layout.arm), yaw: armYaw, fallback: [arm], within: top },
    // Its head (measured off the base toward the base's local +z at this yaw) leans over the board.
    benchLamp: { id: 'benchLamp', parent: root, at: on(layout.lamp), yaw: labBenchYaw + 0.6, fallback: [], within: top },
  } satisfies Record<string, PropSlot>
  return { bench, slots }
}

