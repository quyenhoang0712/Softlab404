import * as T from 'three'
import { Model, type Surface, type V3 } from '../geometry'

/**
 * The tools on the wall rack's pegboard, modelled: each hangs on bright steel pegs, 12–22 mm off
 * the board, so from the room's diagonal view they stand clear of it. From left to right: calipers,
 * pliers and side cutters, four screwdrivers in a rail, an open-end wrench, tweezers, a steel rule,
 * then a coil of solder and a loop of cable; along the middle, a rail of hex keys in rising sizes.
 *
 * Laid out in board millimetres, as the hole grid is: x from the board's left edge, y down from its
 * top edge, `dz` in metres off its face. Steel is one bright metal; handles and rails are matte
 * charcoal, cream or olive. Each tool also leaves a soft drop shadow on the board (`shadows`).
 */

export const PEG_STEEL = { color: '#cfd4dc', metalness: 0.7, roughness: 0.3, glow: 0.22 } as const
export const PEG_MATTE = { metalness: 0.02, roughness: 0.72 } as const
const CHARCOAL = '#2e3136', CREAM = '#e6dcc6', OLIVE = '#7d8466'

/** Pegs stand out to here, and every tool's front stays within it. */
export const PEG_REACH = 0.022

/** A soft shadow cast on the board: a filled polygon, or a stroke `width` mm wide, both in board mm. */
export interface PegShadow {
  points: [number, number][]
  width?: number
  dz: number
}

export interface PegTools {
  object: T.Group
  /** Each tool's bounds, in the board's frame (x right, y up, z out of its face, origin its middle). */
  tools: { name: string, box: T.Box3 }[]
  shadows: PegShadow[]
}

/** The tools for a board `width` × `height` metres whose face is at z `face`, centred at (0, `y`). */
export function pegTools(width: number, height: number, y: number, face: number): PegTools {
  const model = new Model()
  const X = (mm: number) => -width / 2 + mm / 1000
  const Y = (mm: number) => y + height / 2 - mm / 1000
  const at = (x: number, yy: number, dz: number): V3 => [X(x), Y(yy), face + dz]

  const tools: PegTools['tools'] = []
  const shadows: PegShadow[] = []
  let current: T.Box3 | null = null
  const tool = (name: string, build: () => void) => {
    current = new T.Box3()
    build()
    // Bounds in the board's frame.
    current.translate(new T.Vector3(0, -y, -face))
    tools.push({ name, box: current })
    current = null
  }

  /** One part: into the model, and into the current tool's bounds. */
  const part = (geometry: T.BufferGeometry, color: string, position: V3, rotation: V3, scale: V3, surface: Surface) => {
    const matrix = new T.Matrix4().compose(new T.Vector3(...position), new T.Quaternion().setFromEuler(new T.Euler(...rotation)), new T.Vector3(...scale))
    geometry.computeBoundingBox()
    current?.union(geometry.boundingBox!.clone().applyMatrix4(matrix))
    model.add(geometry, color, position, rotation, scale, surface)
  }
  /** A bar from (ax, ay) to (bx, by) in board mm, `w` mm wide and `depth` m thick, `dz` off the board. */
  const bar = (a: [number, number], b: [number, number], w: number, depth: number, dz: number, color: string, surface: Surface = 'metal') => {
    const dx = b[0] - a[0], dy = -(b[1] - a[1])
    const length = Math.hypot(dx, dy)
    const angle = Math.atan2(-dx, dy)
    part(new T.BoxGeometry(w / 1000, length / 1000, depth), color, at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, dz), [0, 0, angle], [1, 1, 1], surface)
    shadows.push({ points: [a, b], width: w, dz })
  }
  /** A box centred at (x, y) mm, `w` × `h` mm across, `depth` m thick. */
  const box = (x: number, yy: number, w: number, h: number, depth: number, dz: number, color: string, surface: Surface = 'metal') =>
    h >= w
      ? bar([x, yy - h / 2], [x, yy + h / 2], w, depth, dz, color, surface)
      : bar([x - w / 2, yy], [x + w / 2, yy], h, depth, dz, color, surface)
  /** A round rod from (ax, ay) to (bx, by) mm, radius `r` mm, `dz` off the board; `sides` 6 for hex stock. */
  const rod = (a: [number, number], b: [number, number], r: number, dz: number, color: string, surface: Surface = 'metal', sides = 20) => {
    const dx = b[0] - a[0], dy = -(b[1] - a[1])
    const length = Math.hypot(dx, dy)
    part(new T.CylinderGeometry(r / 1000, r / 1000, length / 1000, sides), color, at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, dz), [0, 0, Math.atan2(-dx, dy)], [1, 1, 1], surface)
    shadows.push({ points: [a, b], width: 2 * r, dz })
  }
  /** A disc or short post standing out of the board at (x, y) mm, from `dz0` to `dz1` m. */
  const post = (x: number, yy: number, r: number, dz0: number, dz1: number, color: string, surface: Surface = 'metal') => {
    part(new T.CylinderGeometry(r / 1000, r / 1000, dz1 - dz0, 20), color, at(x, yy, (dz0 + dz1) / 2), [Math.PI / 2, 0, 0], [1, 1, 1], surface)
    if (dz1 > 0.004) shadows.push({ points: circle(x, yy, r, 12), dz: dz1 })
  }
  /** A ring of tube `r` mm round a circle `R` mm across at (x, y) mm, `arc` of it, turned `turn`, stretched `stretch` tall. */
  const ring = (x: number, yy: number, R: number, r: number, dz: number, color: string, surface: Surface = 'metal', arc = Math.PI * 2, turn = 0, stretch = 1) => {
    part(new T.TorusGeometry(R / 1000, r / 1000, 10, 48, arc), color, at(x, yy, dz), [0, 0, turn], [1, stretch, 1], surface)
    const points: [number, number][] = []
    for (let i = 0; i <= 32; i++) {
      const t = (arc * i) / 32
      const px = R * Math.cos(t), py = R * Math.sin(t) * stretch
      points.push([x + px * Math.cos(turn) - py * Math.sin(turn), yy - (px * Math.sin(turn) + py * Math.cos(turn))])
    }
    shadows.push({ points, width: 2 * r, dz })
  }
  /** A steel peg out of a hole: a pin to `reach`, a rounded tip. */
  const peg = (x: number, yy: number, reach = PEG_REACH) => {
    post(x, yy, 1.6, 0, reach - 0.0016, PEG_STEEL.color)
    part(new T.SphereGeometry(0.0019, 12, 8), PEG_STEEL.color, at(x, yy, reach - 0.0019), [0, 0, 0], [1, 1, 1], 'metal')
  }

  // Calipers, on the left: a slim beam with its fixed jaw, and the sliding jaw on its raised slider,
  // with a charcoal readout and a thumb wheel.
  tool('calipers', () => {
    peg(78, 72)
    box(78, 182, 16, 196, 0.004, 0.016, PEG_STEEL.color)
    box(59, 95, 38, 9, 0.004, 0.016, PEG_STEEL.color)
    bar([46, 91], [40, 96], 5, 0.004, 0.016, PEG_STEEL.color)
    box(62, 128, 32, 8, 0.005, 0.017, PEG_STEEL.color)
    box(78, 140, 24, 34, 0.008, 0.017, PEG_STEEL.color)
    box(78, 134, 15, 11, 0.0012, 0.0213, CHARCOAL, 'clay')
    post(91, 156, 4, 0.016, 0.0205, PEG_STEEL.color)
  })

  // Pliers and side cutters: steel noses and pivots, two slim round handles opening in a V, each
  // hung between two pegs under its jaws.
  for (const [name, cx, grip, nose] of [['pliers', 165, CHARCOAL, 58], ['side-cutters', 225, OLIVE, 72]] as const) {
    tool(name, () => {
      peg(cx - 9, 88); peg(cx + 9, 88)
      const dz = 0.015
      for (const side of [-1, 1]) {
        rod([cx + side * 2.6, 96], [cx + side * 1.3, nose], name === 'pliers' ? 2.6 : 3.4, dz, PEG_STEEL.color)
        rod([cx, 95], [cx + side * 3, 108], 3, dz, PEG_STEEL.color)
        rod([cx + side * 3, 106], [cx + side * 14, 215], 4.5, dz, grip, 'clay')
      }
      post(cx, 95, 5, dz - 0.0045, dz + 0.0045, PEG_STEEL.color)
    })
  }

  // Four screwdrivers in a charcoal rail standing off the board: thick round handles, steel ferrules
  // and shafts of four lengths.
  tool('screwdrivers', () => {
    post(300, 74, 2.5, 0, 0.006, PEG_STEEL.color)
    post(430, 74, 2.5, 0, 0.006, PEG_STEEL.color)
    box(365, 74, 150, 8, 0.014, 0.012, CHARCOAL, 'clay')
    const grips = [CHARCOAL, CREAM, OLIVE, CHARCOAL]
    for (let i = 0; i < 4; i++) {
      const x = 305 + i * 36
      rod([x, 78], [x, 140], 8, 0.012, grips[i], 'clay')
      rod([x, 140], [x, 147], 4.5, 0.012, PEG_STEEL.color)
      rod([x, 147], [x, 207 + i * 12], 2, 0.012, PEG_STEEL.color)
    }
  })

  // An open-end wrench, 6 mm thick, hung by its open jaw on one peg, a ring at its other end.
  tool('wrench', () => {
    peg(500, 80)
    ring(500, 88, 12, 4.5, 0.014, PEG_STEEL.color, 'metal', Math.PI * 1.4, Math.PI * 0.8)
    box(500, 178, 12, 156, 0.006, 0.014, PEG_STEEL.color)
    ring(500, 268, 9, 4, 0.014, PEG_STEEL.color)
  })

  // Tweezers: two thin steel blades from a joined head.
  tool('tweezers', () => {
    peg(570, 72)
    box(570, 85, 10, 10, 0.005, 0.013, PEG_STEEL.color)
    bar([568, 86], [563, 200], 4, 0.005, 0.013, PEG_STEEL.color)
    bar([572, 86], [577, 200], 4, 0.005, 0.013, PEG_STEEL.color)
  })

  // A steel rule, 5 mm thick, hung by its hole, with charcoal graduations.
  tool('steel-rule', () => {
    peg(651, 68)
    box(651, 210, 22, 300, 0.005, 0.013, PEG_STEEL.color)
    for (let k = 1; k < 29; k++) {
      const long = k % 5 === 0
      box(640 + (long ? 6 : 3), 60 + k * 10, long ? 12 : 6, 1.2, 0.0006, 0.013 + 0.0026, CHARCOAL, 'clay')
    }
    post(651, 68, 3.4, 0.013 + 0.0024, 0.013 + 0.0027, CHARCOAL, 'clay')
  })

  // Hex keys along the middle: a charcoal rail on two standoffs, twelve steel keys rising out of it
  // in steps, each with its short leg turned to the right.
  tool('hex-keys', () => {
    post(312, 391, 2.5, 0, 0.005, PEG_STEEL.color)
    post(548, 391, 2.5, 0, 0.005, PEG_STEEL.color)
    box(430, 391, 260, 22, 0.012, 0.011, CHARCOAL, 'clay')
    for (let k = 0; k < 12; k++) {
      const x = 318 + k * 20, r = 1 + k * 0.32, length = 22 + k * 3.6, top = 380 - length
      rod([x, 381], [x, top], r, 0.011, PEG_STEEL.color, 'metal', 6)
      rod([x - r, top + r], [x + 6 + k * 0.4, top + r], r, 0.011, PEG_STEEL.color, 'metal', 6)
    }
  })

  // A coil of solder, three turns, and a loop of charcoal cable, each on one peg.
  tool('solder-coil', () => {
    peg(760, 95)
    for (let k = 0; k < 3; k++) ring(760, 130 + k * 4, 44, 3, 0.01 + k * 0.004, PEG_STEEL.color)
  })
  tool('cable-loop', () => {
    peg(850, 104)
    ring(850, 150, 32, 3.5, 0.014, CHARCOAL, 'clay', Math.PI * 2, 0, 1.7)
  })

  const object = model.finish({ metal: { roughness: PEG_STEEL.roughness, metalness: PEG_STEEL.metalness }, clay: PEG_MATTE })
  object.name = 'peg-tools'
  object.traverse(o => {
    const mesh = o as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
    if (!mesh.isMesh) return
    const isSteel = mesh.material.metalness > 0.5
    mesh.name = `peg-tools-${isSteel ? 'steel' : 'matte'}`
    // The room's light is warm and its corner dim: a faint cool glow keeps the steel reading as
    // bright silver, not brass, as the board's own glow keeps it grey.
    if (isSteel) mesh.material.emissive.set(PEG_STEEL.color).multiplyScalar(PEG_STEEL.glow)
  })
  return { object, tools, shadows }
}

function circle(x: number, y: number, r: number, n: number): [number, number][] {
  return Array.from({ length: n }, (_, i) => [x + r * Math.cos((2 * Math.PI * i) / n), y + r * Math.sin((2 * Math.PI * i) / n)] as [number, number])
}

/**
 * The tools' shadows on the board, `ppm` pixels per metre: soft, a little down and right of each
 * part, further and softer the further it stands off. Transparent elsewhere.
 */
export function paintPegShadows(ctx: CanvasRenderingContext2D, shadows: PegShadow[], ppm: number) {
  const px = ppm / 1000
  // Draw each shape far off the canvas and let only its blurred shadow land on it.
  const far = ctx.canvas.width + 200
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'round'
  for (const { points, width, dz } of shadows) {
    const mm = dz * 1000
    ctx.shadowColor = 'rgba(14, 16, 20, 0.5)'
    ctx.shadowBlur = (1.5 + mm * 0.22) * px
    ctx.shadowOffsetX = far + mm * 0.3 * px
    ctx.shadowOffsetY = mm * 0.7 * px
    ctx.beginPath()
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x * px - far, y * px) : ctx.moveTo(x * px - far, y * px)))
    if (width) {
      ctx.strokeStyle = '#000'
      ctx.lineWidth = width * px
      ctx.stroke()
    } else {
      ctx.closePath()
      ctx.fillStyle = '#000'
      ctx.fill()
    }
  }
}
