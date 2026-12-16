// Spatial calculations use frame-height units so joint angles survive resizing,
// portrait input and the common mirror transform on the video and overlay.
export interface Point { x: number; y: number }
export interface RawHand { points: Point[]; label: string; score: number }
export interface Hand {
  p: Point[]
  label: 'Left' | 'Right' | '?'
  score: number
  count: number | null
  palm: number
  center: Point
  width: number
}
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })
export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y
export const cross = (a: Point, b: Point) => a.x * b.y - a.y * b.x
export const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n))
export const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
export function angle(a: Point, b: Point, c: Point) {
  const u = sub(a, b), v = sub(c, b)
  return Math.acos(clamp(dot(u, v) / Math.max(1e-9, dist(a, b) * dist(c, b)), -1, 1)) * 180 / Math.PI
}
export const longFingers = [5, 9, 13, 17]
export function centerOf(p: Point[], indices: number[]) {
  const result = { x: 0, y: 0 }
  for (const i of indices) { result.x += p[i].x; result.y += p[i].y }
  return { x: result.x / indices.length, y: result.y / indices.length }
}

function fingers(p: Point[], palm: number, width: number) {
  const thumb = angle(p[1], p[2], p[3]) >= 135 && angle(p[2], p[3], p[4]) >= 125
    && dist(p[4], p[17]) > dist(p[3], p[17]) + .06 * width
    && dist(p[4], p[17]) > dist(p[2], p[17]) + .10 * width
    && dist(p[4], p[5]) > .42 * palm && dist(p[4], p[9]) > .80 * dist(p[2], p[9])
  let count = Number(thumb)
  for (const i of longFingers) {
    const [mcp, pip, dip, tip] = p.slice(i, i + 4)
    const reach = dist(p[0], tip)
    if (angle(mcp, pip, dip) >= 135 && angle(pip, dip, tip) >= 125
      && reach > dist(p[0], dip) && reach > dist(p[0], pip) + .12 * palm
      && reach > dist(p[0], mcp) + .25 * palm) count++
  }
  return count
}

export class HandCounts {
  private previous = new Map<string, number[][]>()
  read(raw: RawHand[], aspect: number): Hand[] {
    const hands: Hand[] = []
    for (const input of raw) {
      if (input.points.length !== 21 || input.points.some(v => !Number.isFinite(v.x) || !Number.isFinite(v.y))) continue
      const p = input.points.map(v => ({ x: v.x * aspect, y: v.y }))
      const length = dist(p[0], p[9]), width = dist(p[5], p[17])
      // The detector sees the unmirrored camera frame, as in HandTracker(is_mirrored=False).
      const score = Number.isFinite(input.score) ? clamp(input.score, 0, 1) : 0
      const label = score < .55 ? '?' : input.label === 'Left' ? 'Left' : input.label === 'Right' ? 'Right' : '?'
      const reliable = label !== '?' && length >= .032 && width >= .02 &&
        [0,4,5,8,9,12,13,16,17,20].every(i => p[i].x >= -0.04 * aspect && p[i].x <= 1.04 * aspect && p[i].y >= -0.04 && p[i].y <= 1.04)
      hands.push({ p, label, score, count: reliable ? fingers(p, length, width) : null, width, palm: Math.max(length, width), center: centerOf(p, [0,5,9,13,17]) })
    }
    const next = new Map<string, number[][]>()
    for (const label of new Set(hands.map(h => h.label))) {
      const group = hands.filter(h => h.label === label).sort((a,b) => a.center.x - b.center.x)
      const old = this.previous.get(label)
      const histories = group.map((h, i) => {
        if (h.count === null) return []
        const history = [...(old?.length === group.length ? old[i] : []), h.count].slice(-5)
        const votes = new Map<number, number>()
        for (const n of history) votes.set(n, (votes.get(n) ?? 0) + 1)
        h.count = history.slice().reverse().find(n => votes.get(n) === Math.max(...votes.values()))!
        return history
      })
      next.set(label, histories)
    }
    this.previous = next
    return hands
  }
}
