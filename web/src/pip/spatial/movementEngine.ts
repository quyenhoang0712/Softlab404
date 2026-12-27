import type { PipAnimationId } from '../types'
import { SPRING_PRESETS, stepSpring, type SpringState } from '../animation/spring.ts'
import {
  findSpatialPath,
  isPointSafeFromNoGo,
  PIP_COLLISION_HALF,
  SAFE_FALLBACK_ANCHORS,
  type RectBox,
  type SpatialAnchorId,
  type TerminalSpatialMap,
} from './terminalEnvironment.ts'

/**
 * Exact continuous swept-AABB vs segment collision test (Liang-Barsky / Slab method).
 * Expands the obstacle rect by PIP's actual collision half-extents (halfW, halfH)
 * so no thin obstacle between endpoints can ever be missed.
 */
export function segmentIntersectsExpandedBox(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  zone: RectBox,
  halfW = PIP_COLLISION_HALF,
  halfH = PIP_COLLISION_HALF,
): boolean {
  const minX = zone.x - halfW
  const maxX = zone.x + zone.width + halfW
  const minY = zone.y - halfH
  const maxY = zone.y + zone.height + halfH

  const dx = x1 - x0
  const dy = y1 - y0
  let tMin = 0
  let tMax = 1

  if (Math.abs(dx) < 1e-8) {
    if (x0 < minX || x0 > maxX) return false
  } else {
    const invD = 1 / dx
    let t1 = (minX - x0) * invD
    let t2 = (maxX - x0) * invD
    if (t1 > t2) [t1, t2] = [t2, t1]
    tMin = Math.max(tMin, t1)
    tMax = Math.min(tMax, t2)
    if (tMin > tMax) return false
  }

  if (Math.abs(dy) < 1e-8) {
    if (y0 < minY || y0 > maxY) return false
  } else {
    const invD = 1 / dy
    let t1 = (minY - y0) * invD
    let t2 = (maxY - y0) * invD
    if (t1 > t2) [t1, t2] = [t2, t1]
    tMin = Math.max(tMin, t1)
    tMax = Math.min(tMax, t2)
    if (tMin > tMax) return false
  }

  return tMin <= tMax && tMax >= 0 && tMin <= 1
}

function segmentClear(x0: number, y0: number, x1: number, y1: number, zones: readonly RectBox[]): boolean {
  return !zones.some(z => segmentIntersectsExpandedBox(x0, y0, x1, y1, z))
}

/**
 * Plan a collision-free route between two points around the Terminal frame.
 * Returns [] for a clear straight line, [corner] for an L-shaped route around a frame
 * corner (e.g. roof -> side wall), or null when neither is collision-free.
 */
export function planEdgeRoute(
  from: { x: number; y: number },
  to: { x: number; y: number },
  zones: readonly RectBox[],
): { x: number; y: number }[] | null {
  if (!zones.length || segmentClear(from.x, from.y, to.x, to.y, zones)) return []
  const corners = [
    { x: to.x, y: from.y },
    { x: from.x, y: to.y },
  ]
  for (const c of corners) {
    if (
      isPointSafeFromNoGo(c.x, c.y, zones) &&
      segmentClear(from.x, from.y, c.x, c.y, zones) &&
      segmentClear(c.x, c.y, to.x, to.y, zones)
    ) {
      return [c]
    }
  }
  return null
}

/** Pixels per second, PIP's slowest. */
const WALK_SPEED = 165
const hopDurationSec = (distance: number, speed: number) => Math.max(0.32, Math.min(1.65, distance / speed))

export type LocomotionMode =
  | 'resting'
  | 'walking'
  | 'running'
  | 'jumping'
  | 'climbing'
  | 'sliding'
  | 'peeking'
  | 'sitting'
  | 'sleeping'
  | 'hiding'

export interface SpatialMotionSnapshot {
  x: number
  y: number
  facing: 1 | -1
  currentAnchor: SpatialAnchorId
  targetAnchor: SpatialAnchorId
  path: SpatialAnchorId[]
  mode: LocomotionMode
  isMoving: boolean
  wallTiltDeg: number
  behindFrame: boolean
}

interface SegmentPlan {
  from: SpatialAnchorId
  to: SpatialAnchorId
  startX: number
  startY: number
  endX: number
  endY: number
  mode: LocomotionMode
  durationSec: number
  elapsedSec: number
  jumpHeight: number
  /** Optional frame-corner waypoint for L-shaped routes. */
  via: { x: number; y: number } | null
}

/**
 * Phase 3: Spatial Movement Engine.
 * Combines BFS graph pathfinding over Terminal anchors with spring-smoothed coordinates,
 * parabolic jump trajectories (anticipation -> arc -> landing), wall climbing, sliding,
 * peeking, sitting, and pointer dodge.
 *
 * Strictly decoupled from ML: receives high-level navigation targets and drives
 * physical locomotion + matching animation hints.
 */
export class PipSpatialMovementEngine {
  private xSpring: SpringState = { value: 260, velocity: 0 }
  private ySpring: SpringState = { value: -22, velocity: 0 }
  private currentAnchor: SpatialAnchorId = 'top_right'
  private targetAnchor: SpatialAnchorId = 'top_right'
  private activePath: SpatialAnchorId[] = ['top_right']
  private segmentQueue: SpatialAnchorId[] = []
  private segment: SegmentPlan | null = null
  private mode: LocomotionMode = 'sitting'
  private facing: 1 | -1 = -1
  private wallTiltDeg = 0
  private behindFrame = false
  private onArriveCallback: (() => void) | null = null
  /** How many times faster than its usual pace PIP takes the current route. */
  private pace = 1
  private initialized = false

  syncMap(map: TerminalSpatialMap): void {
    if (!this.initialized) {
      const start = map.anchors[this.currentAnchor]
      this.xSpring = { value: start.x, velocity: 0 }
      this.ySpring = { value: start.y, velocity: 0 }
      this.initialized = true
      return
    }
    // Keep anchored position aligned when Terminal resizes; retreat only to a verified safe edge.
    if (!this.segment) {
      let a = map.anchors[this.currentAnchor]
      if (!isPointSafeFromNoGo(a.x, a.y, map.noGoZones)) {
        const safeId = SAFE_FALLBACK_ANCHORS.find(id => map.anchors[id] && isPointSafeFromNoGo(map.anchors[id].x, map.anchors[id].y, map.noGoZones))
        if (safeId) {
          this.currentAnchor = safeId
          this.targetAnchor = safeId
          a = map.anchors[safeId]
          this.xSpring.value = a.x
          this.ySpring.value = a.y
        }
        // If no fallback anchor is safe, pause without jumping into an unsafe spot.
        return
      }
      this.xSpring.value = a.x
      this.ySpring.value = a.y
    } else {
      const dest = map.anchors[this.segment.to]
      this.segment.endX = dest.x
      this.segment.endY = dest.y
    }
  }

  getCurrentAnchor(): SpatialAnchorId {
    return this.currentAnchor
  }

  isMoving(): boolean {
    return this.segment !== null || this.segmentQueue.length > 0
  }

  navigateTo(
    destination: SpatialAnchorId,
    map: TerminalSpatialMap,
    opts?: {
      urgent?: boolean
      reducedMotion?: boolean
      onArrive?: () => void
      /** Hurry: get there in this many seconds at most, however far it is. */
      withinSec?: number
    },
  ): { animationHint: PipAnimationId; path: SpatialAnchorId[] } {
    this.syncMap(map)
    // Ensure destination is verified safe; NEVER fall back blindly to an unverified anchor.
    let safeDest: SpatialAnchorId | null = destination
    if (!isPointSafeFromNoGo(map.anchors[safeDest].x, map.anchors[safeDest].y, map.noGoZones)) {
      safeDest = SAFE_FALLBACK_ANCHORS.find(id => map.anchors[id] && isPointSafeFromNoGo(map.anchors[id].x, map.anchors[id].y, map.noGoZones)) ?? null
    }
    if (!safeDest) {
      // No safe destination available right now: pause movement safely without crossing content,
      // but still resolve the caller so intro steps and speech bubbles never hang.
      this.segment = null
      this.segmentQueue = []
      this.mode = 'resting'
      this.resolveBlocked(opts?.onArrive)
      return { animationHint: 'idle', path: [this.currentAnchor] }
    }

    // Filter graph edges whose swept-AABB travel segment would intersect any no-go zone.
    const safeNeighbors = {} as Record<SpatialAnchorId, SpatialAnchorId[]>
    for (const [key, list] of Object.entries(map.neighbors) as [SpatialAnchorId, SpatialAnchorId[]][]) {
      const fromA = map.anchors[key]
      safeNeighbors[key] = list.filter(nextId => planEdgeRoute(fromA, map.anchors[nextId], map.noGoZones) !== null)
    }

    const path = findSpatialPath(this.currentAnchor, safeDest, safeNeighbors)
    if (path.length <= 1 && this.currentAnchor !== safeDest && !opts?.reducedMotion) {
      // No collision-free path exists from currentAnchor to safeDest right now: hold safely,
      // and still resolve the caller so dependent flows (intro, speech) continue.
      this.segment = null
      this.segmentQueue = []
      this.mode = 'resting'
      this.resolveBlocked(opts?.onArrive)
      return { animationHint: 'idle', path: [this.currentAnchor] }
    }
    this.targetAnchor = safeDest
    this.activePath = path
    this.onArriveCallback = opts?.onArrive ?? null

    // Reduced motion: snap gently to verified safe destination without multi-hop travel
    if (opts?.reducedMotion || path.length <= 1) {
      const dest = map.anchors[safeDest]
      this.currentAnchor = safeDest
      this.segment = null
      this.segmentQueue = []
      this.xSpring = { value: dest.x, velocity: 0 }
      this.ySpring = { value: dest.y, velocity: 0 }
      this.applyAnchorPosture(safeDest, map)
      const cb = this.onArriveCallback
      this.onArriveCallback = null
      cb?.()
      return { animationHint: this.idleAnimationForAnchor(safeDest), path }
    }

    this.pace = opts?.withinSec ? Math.max(1, this.longestTravelSec(path, map) / opts.withinSec) : 1
    this.segmentQueue = path.slice(1)
    const anim = this.startNextSegment(map, Boolean(opts?.urgent))
    return { animationHint: anim, path }
  }

  /** The most a route can take at the usual pace: every hop walked, the slowest way. */
  private longestTravelSec(path: readonly SpatialAnchorId[], map: TerminalSpatialMap): number {
    return path.slice(1).reduce((sec, id, i) => {
      const from = map.anchors[path[i]]
      const to = map.anchors[id]
      // A corner route is as long as its two sides.
      return sec + hopDurationSec(Math.abs(to.x - from.x) + Math.abs(to.y - from.y), WALK_SPEED)
    }, 0)
  }

  /** Resolve a blocked navigation request: drop any stale callback and notify the caller. */
  private resolveBlocked(onArrive?: () => void): void {
    this.onArriveCallback = null
    onArrive?.()
  }

  /**
   * Playful mouse-dodge: if cursor rushes within 42px of PIP while resting,
   * hop to a safe neighboring anchor away from the pointer.
   */
  tryDodgePointer(
    pointerLocalX: number,
    pointerLocalY: number,
    map: TerminalSpatialMap,
    reducedMotion: boolean,
  ): { dodged: boolean; animationHint?: PipAnimationId } {
    if (reducedMotion || this.isMoving() || this.mode === 'sleeping') {
      return { dodged: false }
    }
    const dx = this.xSpring.value - pointerLocalX
    const dy = this.ySpring.value - pointerLocalY
    const dist = Math.hypot(dx, dy)
    if (dist > 40) return { dodged: false }

    const neighbors = map.neighbors[this.currentAnchor] ?? []
    let best: SpatialAnchorId | null = null
    let bestDist = dist
    for (const cand of neighbors) {
      const a = map.anchors[cand]
      if (!a.safeRest) continue
      const d = Math.hypot(a.x - pointerLocalX, a.y - pointerLocalY)
      if (d > bestDist + 24) {
        bestDist = d
        best = cand
      }
    }
    if (!best) return { dodged: false }

    const res = this.navigateTo(best, map, { urgent: true, reducedMotion })
    return { dodged: true, animationHint: res.animationHint }
  }

  step(
    dtSec: number,
    map: TerminalSpatialMap,
    reducedMotion: boolean,
  ): { snapshot: SpatialMotionSnapshot; animationEvent: PipAnimationId | null } {
    this.syncMap(map)
    let animationEvent: PipAnimationId | null = null

    if (this.segment) {
      this.segment.elapsedSec += dtSec * this.pace
      const u = Math.min(1, this.segment.elapsedSec / Math.max(0.05, this.segment.durationSec))

      // Smooth S-curve progress for walking/climbing, anticipation+arc for jumping
      let targetX = this.segment.startX + (this.segment.endX - this.segment.startX) * u
      let targetY = this.segment.startY + (this.segment.endY - this.segment.startY) * u
      const via = this.segment.via
      if (via) {
        // Walk the L-shaped route around the frame corner at constant speed.
        const l1 = Math.hypot(via.x - this.segment.startX, via.y - this.segment.startY)
        const l2 = Math.hypot(this.segment.endX - via.x, this.segment.endY - via.y)
        const d = u * (l1 + l2)
        if (d <= l1 && l1 > 0) {
          const k = d / l1
          targetX = this.segment.startX + (via.x - this.segment.startX) * k
          targetY = this.segment.startY + (via.y - this.segment.startY) * k
        } else {
          const k = l2 > 0 ? (d - l1) / l2 : 1
          targetX = via.x + (this.segment.endX - via.x) * k
          targetY = via.y + (this.segment.endY - via.y) * k
        }
      }

      if (this.segment.mode === 'jumping') {
        // Parabolic jump arc with brief 15% crouch anticipation
        const airU = u < 0.15 ? 0 : (u - 0.15) / 0.85
        targetX = this.segment.startX + (this.segment.endX - this.segment.startX) * airU
        const linearY = this.segment.startY + (this.segment.endY - this.segment.startY) * airU
        const arc = 4 * this.segment.jumpHeight * airU * (1 - airU)
        targetY = linearY - arc
      }

      // In a hurry, the spring would still be catching up when PIP has arrived.
      if (reducedMotion || this.pace > 1) {
        this.xSpring = { value: targetX, velocity: 0 }
        this.ySpring = { value: targetY, velocity: 0 }
      } else {
        const springCfg = this.segment.mode === 'running' ? SPRING_PRESETS.snappy : SPRING_PRESETS.organic
        this.xSpring = stepSpring(this.xSpring, targetX, dtSec, springCfg)
        this.ySpring = stepSpring(this.ySpring, targetY, dtSec, springCfg)
      }

      if (u >= 1) {
        const landedFromJump = this.segment.mode === 'jumping'
        this.currentAnchor = this.segment.to
        this.segment = null

        if (this.segmentQueue.length > 0) {
          animationEvent = this.startNextSegment(map, false)
        } else {
          this.applyAnchorPosture(this.currentAnchor, map)
          animationEvent = landedFromJump ? 'landing' : this.idleAnimationForAnchor(this.currentAnchor)
          const cb = this.onArriveCallback
          this.onArriveCallback = null
          cb?.()
        }
      }
    } else {
      const anchor = map.anchors[this.currentAnchor]
      if (reducedMotion) {
        this.xSpring = { value: anchor.x, velocity: 0 }
        this.ySpring = { value: anchor.y, velocity: 0 }
      } else {
        this.xSpring = stepSpring(this.xSpring, anchor.x, dtSec, SPRING_PRESETS.gentle)
        this.ySpring = stepSpring(this.ySpring, anchor.y, dtSec, SPRING_PRESETS.gentle)
      }
    }

    return {
      snapshot: this.getSnapshot(),
      animationEvent,
    }
  }

  getSnapshot(): SpatialMotionSnapshot {
    return {
      x: Number(this.xSpring.value.toFixed(2)),
      y: Number(this.ySpring.value.toFixed(2)),
      facing: this.facing,
      currentAnchor: this.currentAnchor,
      targetAnchor: this.targetAnchor,
      path: [...this.activePath],
      mode: this.mode,
      isMoving: this.isMoving(),
      wallTiltDeg: this.wallTiltDeg,
      behindFrame: this.behindFrame,
    }
  }

  private startNextSegment(map: TerminalSpatialMap, urgent: boolean): PipAnimationId {
    const nextId = this.segmentQueue.shift()!
    const fromA = map.anchors[this.currentAnchor]
    const toA = map.anchors[nextId]
    const dx = toA.x - fromA.x
    const dy = toA.y - fromA.y
    const route = planEdgeRoute(fromA, toA, map.noGoZones) ?? []
    const via = route[0] ?? null
    const dist = via
      ? Math.hypot(via.x - fromA.x, via.y - fromA.y) + Math.hypot(toA.x - via.x, toA.y - via.y)
      : Math.hypot(dx, dy)

    if (Math.abs(dx) > 4) {
      this.facing = dx >= 0 ? 1 : -1
    }

    let segMode: LocomotionMode = urgent ? 'running' : 'walking'
    let jumpHeight = 0
    this.wallTiltDeg = 0
    this.behindFrame = toA.surface === 'behind'

    if (toA.surface === 'left_wall' || toA.surface === 'right_wall' || fromA.surface === 'left_wall' || fromA.surface === 'right_wall') {
      if (Math.abs(dy) > Math.abs(dx) * 0.7) {
        segMode = dy > 30 ? 'sliding' : 'climbing'
        this.wallTiltDeg = toA.surface === 'left_wall' || fromA.surface === 'left_wall' ? 14 : -14
      } else {
        segMode = 'jumping'
        jumpHeight = Math.min(44, Math.max(18, dist * 0.22))
      }
    } else if (Math.abs(dy) > 26 || toA.surface === 'peek_top') {
      segMode = 'jumping'
      jumpHeight = Math.min(48, Math.max(20, dist * 0.24))
    }

    if (via && segMode === 'jumping') {
      // Corner routes hug the frame; a parabolic arc would leave the route, so climb instead.
      segMode = 'climbing'
      jumpHeight = 0
    }

    const speedPxPerSec = segMode === 'running' ? 290 : segMode === 'sliding' ? 240 : segMode === 'jumping' ? 250 : WALK_SPEED
    const durationSec = hopDurationSec(dist, speedPxPerSec)

    this.mode = segMode
    this.segment = {
      from: this.currentAnchor,
      to: nextId,
      startX: this.xSpring.value,
      startY: this.ySpring.value,
      endX: toA.x,
      endY: toA.y,
      mode: segMode,
      durationSec,
      elapsedSec: 0,
      jumpHeight,
      via,
    }

    if (segMode === 'jumping') return 'jump'
    if (segMode === 'running') return 'running'
    if (segMode === 'climbing') return 'climbing'
    if (segMode === 'sliding') return 'sliding'
    return 'walking'
  }

  private applyAnchorPosture(anchorId: SpatialAnchorId, map: TerminalSpatialMap): void {
    const a = map.anchors[anchorId]
    this.behindFrame = a.surface === 'behind'
    if (a.surface === 'left_wall') {
      this.wallTiltDeg = 12
      this.mode = 'peeking'
    } else if (a.surface === 'right_wall') {
      this.wallTiltDeg = -12
      this.mode = 'peeking'
    } else if (a.surface === 'peek_top') {
      this.wallTiltDeg = 0
      this.mode = 'peeking'
    } else if (a.surface === 'behind') {
      this.wallTiltDeg = -8
      this.mode = 'hiding'
    } else {
      this.wallTiltDeg = 0
      this.mode = 'sitting'
    }
  }

  private idleAnimationForAnchor(anchorId: SpatialAnchorId): PipAnimationId {
    if (anchorId === 'title_peek') return 'peek'
    if (anchorId === 'behind_edge') return 'hiding'
    if (anchorId === 'left_mid' || anchorId === 'right_mid') return 'hanging'
    if (anchorId === 'bottom_left' || anchorId === 'bottom_right') return 'sitting'
    return 'idle'
  }
}
