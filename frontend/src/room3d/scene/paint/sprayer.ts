import * as T from 'three'
import { MAP } from './charts'
import { COVERS } from './coat'

/*
 * Where the paint goes. Every texel of every part's picture knows where on the robot it is and which way it faces. A puff
 * from the gun is a cone: what of it is nearest in each direction takes the paint, what lies behind or faces away stays
 * clean, and what hits nothing flies on, to the paper.
 *
 * A texel is its colour and how thick the paint is on it (alpha). No three.js scene, no screen: numbers only.
 */

export type Rgb = readonly [number, number, number]

/** A piece to be painted: its shapes where they belong, with `paintAt` laid out on the picture of its layer. */
export interface Canvas { id: string; layer: number; shapes: readonly T.BufferGeometry[] }

interface Piece {
  id: string
  layer: number
  /** Its texels: where on the picture, where on the robot, which way they face. */
  at: Uint32Array
  position: Float32Array
  normal: Float32Array
  /** They are in the order of these patches, so that whole patches can be passed over. */
  patches: Patch[]
  /** Where it is now: it may be away from the rest. */
  offset: T.Vector3
  /** Which of its texels a gun can reach once the piece is by itself, and how many. */
  open: Uint8Array
  reach: number
  /** How many of those are covered. */
  covered: number
}

/** Neighbouring texels that face about the same way. */
interface Patch {
  from: number
  to: number
  centre: T.Vector3
  radius: number
  way: T.Vector3
  /** The cosine and sine of the widest angle between `way` and the way one of them faces. */
  cos: number
  sin: number
}

interface Drop { piece: Piece; at: number; colour: Rgb; left: number; x: number; y: number; z: number }

/** Thickness a second in the middle of the cone: two quick passes cover. On a full coat it builds up slower, so that only lingering runs. */
const RATE = 1100
const ON_FULL = 0.22
/** So thick it runs, on anything steeper than this. */
const RUNS = 244
const STEEP = 0.75
const DROP_SPEED = 0.016
const MAX_DROPS = 7
/** A texel counts as painted from here. */
const PAINTED = COVERS.all * 0.6
/** The cone is looked at through a sieve, this many holes a side: in each only the nearest is hit. */
const SIEVE = 30
/** As wide as a patch is, in metres. */
const PATCH = 0.014
/** What is this much behind the nearest, in metres, still belongs to the same surface. */
const SKIN = 0.0035
const UNDO = 20

interface Texel { depth: number; p: number[]; n: number[] }

/** Every texel that one piece covers. Two rows more all round, so that no seam shows between its sides. */
function texelsOf({ shapes }: Canvas) {
  const found = new Map<number, Texel>()
  const p = [new T.Vector3(), new T.Vector3(), new T.Vector3()], n = [new T.Vector3(), new T.Vector3(), new T.Vector3()], face = new T.Vector3()
  for (const geometry of shapes) {
    const { position, normal, paintAt } = geometry.attributes
    for (let i = 0; i < position.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        p[k].fromBufferAttribute(position, i + k)
        n[k].fromBufferAttribute(normal, i + k)
      }
      face.copy(p[1]).sub(p[0]).cross(p[2].clone().sub(p[0]))
      const size = [Math.abs(face.x), Math.abs(face.y), Math.abs(face.z)], axis = size.indexOf(Math.max(...size)), sign = Math.sign(face.getComponent(axis)) || 1
      const x = [0, 1, 2].map(k => paintAt.getX(i + k) * MAP), y = [0, 1, 2].map(k => paintAt.getY(i + k) * MAP)
      const area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
      const put = (u: number, v: number, a: number, b: number, c: number) => {
        const at = v * MAP + u, depth = sign * (p[0].getComponent(axis) * a + p[1].getComponent(axis) * b + p[2].getComponent(axis) * c)
        const had = found.get(at)
        // Of two that look the same way from one place, the outer one is seen.
        if (had && had.depth >= depth) return
        const mix = (v3: T.Vector3[], k: number) => v3[0].getComponent(k) * a + v3[1].getComponent(k) * b + v3[2].getComponent(k) * c
        const way = new T.Vector3(mix(n, 0), mix(n, 1), mix(n, 2)).normalize()
        found.set(at, { depth, p: [mix(p, 0), mix(p, 1), mix(p, 2)], n: way.toArray() })
      }
      if (Math.abs(area) > 1e-6) {
        for (let v = Math.max(0, Math.floor(Math.min(...y))); v <= Math.min(MAP - 1, Math.max(...y)); v++) {
          for (let u = Math.max(0, Math.floor(Math.min(...x))); u <= Math.min(MAP - 1, Math.max(...x)); u++) {
            const b = ((u + 0.5 - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (v + 0.5 - y[0])) / area
            const c = ((x[1] - x[0]) * (v + 0.5 - y[0]) - (u + 0.5 - x[0]) * (y[1] - y[0])) / area
            if (b >= -1e-4 && c >= -1e-4 && b + c <= 1.0001) put(u, v, 1 - b - c, b, c)
          }
        }
      }
      // One too small for the middle of any texel still has its own.
      const u = Math.min(MAP - 1, Math.floor((x[0] + x[1] + x[2]) / 3)), v = Math.min(MAP - 1, Math.floor((y[0] + y[1] + y[2]) / 3))
      if (!found.has(v * MAP + u)) put(u, v, 1 / 3, 1 / 3, 1 / 3)
    }
  }
  for (let round = 0; round < 2; round++) {
    for (const [at, texel] of [...found]) {
      for (const step of [1, -1, MAP, -MAP]) {
        const next = at + step
        if (next >= 0 && next < MAP * MAP && !found.has(next)) found.set(next, { ...texel, depth: -Infinity })
      }
    }
  }
  return found
}

export class Sprayer {
  /** One picture a layer: red, green, blue, thickness. */
  readonly layers: Uint8Array<ArrayBuffer>[]
  /** Layers whose picture has changed since this was last emptied. */
  readonly changed = new Set<number>()
  private pieces: Piece[]
  private drops: Drop[] = []
  private strokes: Map<number, Uint8Array<ArrayBuffer>>[] = []
  private nearest = new Float32Array(SIEVE * SIEVE)
  private hit: { piece: Uint16Array; texel: Uint32Array; hole: Uint16Array; along: Float32Array; off: Float32Array }
  private random: () => number

  constructor(canvases: readonly Canvas[], layers: number, random: () => number = Math.random) {
    this.random = random
    this.layers = Array.from({ length: layers }, () => new Uint8Array(MAP * MAP * 4))
    this.pieces = canvases.map(canvas => {
      const patchOf = ({ p, n }: Texel) => {
        const size = n.map(Math.abs), axis = size.indexOf(Math.max(...size))
        return p.map(x => Math.floor(x / PATCH) + 64).reduce((key, x) => key * 128 + x, axis * 2 + (n[axis] < 0 ? 1 : 0))
      }
      const found = [...texelsOf(canvas)].map(([at, texel]) => ({ at, ...texel, patch: patchOf(texel) })).sort((a, b) => a.patch - b.patch || a.at - b.at)
      const position = Float32Array.from(found.flatMap(({ p }) => p)), normal = Float32Array.from(found.flatMap(({ n }) => n)), patches: Patch[] = []
      for (let from = 0, to = 0; from < found.length; from = to) {
        while (to < found.length && found[to].patch === found[from].patch) to += 1
        const own = found.slice(from, to), ball = new T.Box3().setFromPoints(own.map(({ p }) => new T.Vector3(...p))).getBoundingSphere(new T.Sphere())
        const way = own.reduce((sum, { n }) => sum.add(new T.Vector3(...n)), new T.Vector3()).normalize()
        const cos = own.reduce((least, { n }) => Math.min(least, way.x * n[0] + way.y * n[1] + way.z * n[2]), 1)
        patches.push({ from, to, centre: ball.center, radius: ball.radius, way, cos, sin: Math.sqrt(Math.max(0, 1 - cos * cos)) })
      }
      return { id: canvas.id, layer: canvas.layer, at: Uint32Array.from(found, ({ at }) => at), position, normal, patches, offset: new T.Vector3(), open: new Uint8Array(found.length), reach: 0, covered: 0 }
    })
    const all = this.pieces.reduce((sum, { at }) => sum + at.length, 0)
    this.hit = { piece: new Uint16Array(all), texel: new Uint32Array(all), hole: new Uint16Array(all), along: new Float32Array(all), off: new Float32Array(all) }
    for (const piece of this.pieces) this.explore(piece)
  }

  /** Looks at a piece from all round. What is never seen does not count: nobody can paint the inside of a closed box. */
  private explore(piece: Piece) {
    const ball = new T.Box3().setFromArray(piece.position).getBoundingSphere(new T.Sphere()), way = new T.Vector3()
    for (let i = 0; i < 27; i++) {
      if (i === 13) continue
      way.set(i % 3 - 1, Math.floor(i / 3) % 3 - 1, Math.floor(i / 9) - 1).normalize()
      const from = ball.center.clone().addScaledVector(way, -1), count = this.sieve(from, way, ball.radius * 1.05, [piece])
      for (let h = 0; h < count; h++) {
        if (this.hit.along[h] <= this.nearest[this.hit.hole[h]] + SKIN + 2 * ball.radius / SIEVE) piece.open[this.hit.texel[h]] = 1
      }
    }
    piece.reach = piece.open.reduce((sum, x) => sum + x, 0)
  }

  private find(id: string) { return this.pieces.find(piece => piece.id === id)! }

  move(id: string, offset: T.Vector3) { this.find(id).offset.copy(offset) }

  /** How much of a piece is painted, of what can be: 0 … 1. */
  share(id: string) {
    const { covered, reach } = this.find(id)
    return reach ? covered / reach : 0
  }

  get blank() { return this.pieces.every(({ covered }) => !covered) }

  /** From here to the next `begin` is one stroke: `undo` takes it back whole. */
  begin() {
    this.strokes.push(new Map())
    if (this.strokes.length > UNDO) this.strokes.shift()
  }

  get canUndo() { return this.strokes.some(stroke => stroke.size > 0) }

  undo() {
    while (this.strokes.length) {
      const stroke = this.strokes.pop()!
      if (!stroke.size) continue
      this.drops = []
      for (const [layer, picture] of stroke) this.restore(layer, picture)
      return
    }
  }

  /** What was saved, back on its layer. */
  restore(layer: number, picture: Uint8Array) {
    this.layers[layer].set(picture)
    this.changed.add(layer)
    for (const piece of this.pieces) {
      if (piece.layer !== layer) continue
      piece.covered = 0
      for (let i = 0; i < piece.at.length; i++) if (piece.open[i] && picture[piece.at[i] * 4 + 3] >= PAINTED) piece.covered += 1
    }
  }

  private touch(layer: number) {
    this.changed.add(layer)
    const stroke = this.strokes.at(-1)
    if (stroke && !stroke.has(layer)) stroke.set(layer, this.layers[layer].slice())
    return this.layers[layer]
  }

  /** Adds to what is on a texel, or takes from it; parts of a grain are left to chance, and that is the speckle of a thin coat. */
  private lay(piece: Piece, picture: Uint8Array, i: number, amount: number, colour: Rgb | null) {
    const at = piece.at[i] * 4, was = picture[at + 3]
    const grains = Math.floor(Math.abs(amount) + this.random())
    const now = colour ? Math.min(255, was + grains) : Math.max(0, was - grains)
    if (colour && !was) {
      // Even where no grain fell: what is between two texels is mixed from both.
      for (let k = 0; k < 3; k++) picture[at + k] = colour[k]
    } else if (colour && grains) {
      const share = 1 - Math.exp(-grains / 26)
      for (let k = 0; k < 3; k++) picture[at + k] = Math.round(picture[at + k] + (colour[k] - picture[at + k]) * share)
    }
    picture[at + 3] = now
    if (!piece.open[i]) return
    if (was < PAINTED && now >= PAINTED) piece.covered += 1
    else if (was >= PAINTED && now < PAINTED) piece.covered -= 1
  }

  /**
   * A puff from `from` toward `aim` (a unit vector), as wide as `spread` times the way it has come, for so many seconds.
   * Returns some of the directions in which it hit nothing.
   */
  spray(from: T.Vector3, aim: T.Vector3, spread: number, colour: Rgb, seconds: number): T.Vector3[] {
    const { hit, nearest } = this, count = this.sieve(from, aim, spread)
    const pictures = new Map<number, Uint8Array>()
    for (let h = 0; h < count; h++) {
      const piece = this.pieces[hit.piece[h]], i = hit.texel[h], along = hit.along[h], off = hit.off[h]
      if (off >= 1 || along > nearest[hit.hole[h]] + SKIN + 2 * along * spread / SIEVE) continue
      const facing = this.facing(piece, i, from)
      if (facing < 0.04) continue
      let picture = pictures.get(piece.layer)
      if (!picture) pictures.set(piece.layer, picture = this.touch(piece.layer))
      const more = picture[piece.at[i] * 4 + 3] > COVERS.all * 1.25 ? RATE * ON_FULL : RATE
      this.lay(piece, picture, i, more * seconds * (1 - off) ** 1.3 * Math.sqrt(facing) * (0.5 + this.random()), colour)
      if (picture[piece.at[i] * 4 + 3] >= RUNS && Math.abs(piece.normal[i * 3 + 1]) < STEEP && this.drops.length < MAX_DROPS && this.random() < seconds * 0.006) this.run(piece, i, colour)
    }
    const missed: T.Vector3[] = []
    const { u, v } = basis(aim), empty = (x: number, y: number) => x < 0 || y < 0 || x >= SIEVE || y >= SIEVE || nearest[y * SIEVE + x] === Infinity
    for (let k = 0; k < 26; k++) {
      const a = this.random() * Math.PI * 2, r = this.random() ** 0.8, x = Math.cos(a) * r, y = Math.sin(a) * r
      const [hx, hy] = [hole(x), hole(y)]
      // A hole between two texels is no gap in the robot.
      if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => empty(hx + dx, hy + dy))) continue
      missed.push(aim.clone().addScaledVector(u, x * spread).addScaledVector(v, y * spread).normalize())
    }
    return missed
  }

  /** Rubs paint off what is under the paper, down to the metal. */
  sand(from: T.Vector3, aim: T.Vector3, spread: number, seconds: number) {
    const { hit, nearest } = this, count = this.sieve(from, aim, spread)
    for (let h = 0; h < count; h++) {
      const piece = this.pieces[hit.piece[h]], i = hit.texel[h], along = hit.along[h]
      if (hit.off[h] >= 1 || along > nearest[hit.hole[h]] + SKIN || this.facing(piece, i, from) < 0.1) continue
      this.lay(piece, this.touch(piece.layer), i, -430 * seconds * (1 - hit.off[h]) * (0.3 + 1.4 * this.random()), null)
    }
  }

  /** A little more paint wherever a piece has too little of it; true once it is covered all over. */
  fill(id: string, colour: Rgb, seconds: number): boolean {
    const piece = this.find(id), picture = this.touch(piece.layer)
    let bare = 0
    for (let i = 0; i < piece.at.length; i++) {
      if (picture[piece.at[i] * 4 + 3] >= COVERS.all) continue
      bare += 1
      this.lay(piece, picture, i, 320 * seconds * (0.4 + 1.2 * this.random()), colour)
    }
    return bare === 0
  }

  /** Lets what is too thick run down; true while any of it does. */
  step(seconds: number): boolean {
    for (const drop of this.drops) {
      const { piece } = drop, picture = this.touch(piece.layer)
      drop.left -= seconds * DROP_SPEED
      drop.y -= seconds * DROP_SPEED
      let near = -1, best = Infinity
      const reach = 0.0011 + Math.max(0, 0.0007 - drop.left * 0.05)
      for (let i = 0; i < piece.at.length; i++) {
        const dx = piece.position[i * 3] - drop.x, dy = piece.position[i * 3 + 1] - drop.y, dz = piece.position[i * 3 + 2] - drop.z
        const far = dx * dx + dy * dy + dz * dz
        if (far < best) { best = far; near = i }
        if (far < reach * reach) this.lay(piece, picture, i, 1400 * seconds, drop.colour)
      }
      // It follows the surface, and stops at its edge.
      if (best > 0.0014 ** 2) drop.left = 0
      else {
        drop.x = piece.position[near * 3]
        drop.z = piece.position[near * 3 + 2]
      }
    }
    this.drops = this.drops.filter(({ left }) => left > 0)
    return this.drops.length > 0
  }

  /** The colour most of a layer has now, or null while it is bare. */
  mean(layer: number): Rgb | null {
    const sum = [0, 0, 0]
    let count = 0, all = 0
    for (const piece of this.pieces) {
      if (piece.layer !== layer) continue
      all += piece.at.length
      for (const at of piece.at) {
        if (this.layers[layer][at * 4 + 3] < PAINTED) continue
        count += 1
        for (let k = 0; k < 3; k++) sum[k] += this.layers[layer][at * 4 + k]
      }
    }
    return count > all * 0.03 ? [sum[0] / count, sum[1] / count, sum[2] / count] : null
  }

  private run(piece: Piece, i: number, colour: Rgb) {
    const [x, y, z] = piece.position.subarray(i * 3, i * 3 + 3)
    if (this.drops.some(drop => Math.hypot(drop.x - x, drop.z - z) < 0.004)) return
    this.drops.push({ piece, at: i, colour, left: 0.006 + this.random() * 0.014, x, y, z })
  }

  private facing(piece: Piece, i: number, from: T.Vector3) {
    const x = from.x - piece.position[i * 3] - piece.offset.x, y = from.y - piece.position[i * 3 + 1] - piece.offset.y, z = from.z - piece.position[i * 3 + 2] - piece.offset.z
    return (x * piece.normal[i * 3] + y * piece.normal[i * 3 + 1] + z * piece.normal[i * 3 + 2]) / Math.hypot(x, y, z)
  }

  /** All that lies in the cone, and how near the nearest of it is in every hole of the sieve; returns how many. */
  private sieve(from: T.Vector3, aim: T.Vector3, spread: number, among: readonly Piece[] = this.pieces): number {
    const { hit, nearest } = this, { u, v } = basis(aim), way = new T.Vector3()
    nearest.fill(Infinity)
    let count = 0
    among.forEach((piece, p) => {
      const ox = piece.offset.x - from.x, oy = piece.offset.y - from.y, oz = piece.offset.z - from.z, { position, normal } = piece
      for (const patch of piece.patches) {
        way.copy(patch.centre).add(piece.offset).sub(from)
        const far = way.length(), middle = way.dot(aim), beside = Math.sqrt(Math.max(0, far * far - middle * middle)), { radius } = patch
        if (middle < -radius || beside > Math.max(0, middle + radius) * spread * 1.1 + radius) continue
        // All of it faces away: what is in front of it hides what it would hide.
        const turned = way.dot(patch.way) / far
        if (patch.cos > 0 && far > radius && turned > patch.sin + radius / far) continue
        for (let i = patch.from; i < patch.to; i++) {
          const k = i * 3, x = position[k] + ox, y = position[k + 1] + oy, z = position[k + 2] + oz
          if (x * normal[k] + y * normal[k + 1] + z * normal[k + 2] >= 0) continue
          const along = x * aim.x + y * aim.y + z * aim.z
          if (along <= 0) continue
          const wide = 1 / (along * spread), a = (x * u.x + y * u.y + z * u.z) * wide, b = (x * v.x + y * v.y + z * v.z) * wide, off = a * a + b * b
          if (off > 1.2) continue
          const at = hole(b) * SIEVE + hole(a)
          if (along < nearest[at]) nearest[at] = along
          hit.piece[count] = p
          hit.texel[count] = i
          hit.hole[count] = at
          hit.along[count] = along
          hit.off[count] = Math.sqrt(off)
          count += 1
        }
      }
    })
    return count
  }
}

const hole = (x: number) => Math.min(SIEVE - 1, Math.max(0, Math.floor((x / 1.1 + 1) / 2 * SIEVE)))

function basis(aim: T.Vector3) {
  const u = new T.Vector3(0, 1, 0)
  if (Math.abs(aim.y) > 0.9) u.set(1, 0, 0)
  u.cross(aim).normalize()
  return { u, v: aim.clone().cross(u) }
}
