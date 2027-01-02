import * as T from 'three'

/** Every part of the robot has a square picture of its own to be painted on: this many texels a side. */
export const MAP = 512
/** Empty texels round each chart, so that none bleeds into the next. */
const PAD = 2

/** A shape to be painted: loose triangles with normals. What belongs to one piece shares its charts. */
export interface Paintable { piece: string; geometry: T.BufferGeometry }

/** One side of one piece, seen straight on from ±x, ±y or ±z, and where on the picture it lies (texels). */
export interface Chart { piece: string; axis: number; sign: number; x: number; y: number; w: number; h: number }

interface Side extends Chart { u0: number; v0: number; u1: number; v1: number; corners: { at: T.BufferAttribute; i: number; u: number; v: number }[] }

/** Lays them in rows, the tallest first; false when they do not fit at this scale. */
function pack(sides: readonly Side[], scale: number): boolean {
  let x = 0, y = 0, row = 0
  for (const side of sides) {
    side.w = Math.max(1, Math.ceil((side.u1 - side.u0) * scale)) + 2 * PAD
    side.h = Math.max(1, Math.ceil((side.v1 - side.v0) * scale)) + 2 * PAD
    if (x + side.w > MAP) { x = 0; y += row; row = 0 }
    if (side.w > MAP || y + side.h > MAP) return false
    side.x = x
    side.y = y
    x += side.w
    row = Math.max(row, side.h)
  }
  return true
}

/**
 * Gives every triangle its place on the picture: it is looked at from the side it faces most, and what one piece shows to
 * that side is one chart. Writes `paintAt` into each geometry. The same shapes always get the same places, so paint that
 * was saved fits the robot again.
 */
export function layCharts(shapes: readonly Paintable[]): Chart[] {
  const sides = new Map<string, Side>()
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), normal = new T.Vector3()
  for (const { piece, geometry } of shapes) {
    const position = geometry.attributes.position
    const at = new T.BufferAttribute(new Float32Array(position.count * 2), 2)
    geometry.setAttribute('paintAt', at)
    for (let i = 0; i < position.count; i += 3) {
      const corners = [a.fromBufferAttribute(position, i), b.fromBufferAttribute(position, i + 1), c.fromBufferAttribute(position, i + 2)]
      normal.copy(b).sub(a).cross(c.clone().sub(a))
      const size = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)], axis = size.indexOf(Math.max(...size))
      const sign = normal.getComponent(axis) < 0 ? -1 : 1, key = `${piece}/${axis}/${sign}`
      let side = sides.get(key)
      if (!side) sides.set(key, side = { piece, axis, sign, x: 0, y: 0, w: 0, h: 0, u0: Infinity, v0: Infinity, u1: -Infinity, v1: -Infinity, corners: [] })
      corners.forEach((corner, k) => {
        const u = corner.getComponent((axis + 1) % 3), v = corner.getComponent((axis + 2) % 3)
        side.u0 = Math.min(side.u0, u)
        side.v0 = Math.min(side.v0, v)
        side.u1 = Math.max(side.u1, u)
        side.v1 = Math.max(side.v1, v)
        side.corners.push({ at, i: i + k, u, v })
      })
    }
  }
  const sorted = [...sides.values()].sort((p, q) => (q.v1 - q.v0) - (p.v1 - p.v0))
  const area = sorted.reduce((sum, side) => sum + (side.u1 - side.u0) * (side.v1 - side.v0), 0)
  let scale = MAP / Math.sqrt(Math.max(1e-9, area))
  while (!pack(sorted, scale)) scale *= 0.97
  for (const { corners, x, y, u0, v0 } of sorted) {
    for (const { at, i, u, v } of corners) at.setXY(i, (x + PAD + (u - u0) * scale) / MAP, (y + PAD + (v - v0) * scale) / MAP)
  }
  return sorted.map(({ piece, axis, sign, x, y, w, h }) => ({ piece, axis, sign, x, y, w, h }))
}
