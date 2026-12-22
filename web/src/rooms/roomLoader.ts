import type { ComponentType, LazyExoticComponent, RefObject } from 'react'
import { retryableLazy } from '../utils/retryableLazy'
import type { ReconstructionProgressState } from '../scene/RoomScene'
import type { AssetProgress, ReconstructionStage } from '../transition/types'
import { getRoom, isRoomAvailable, type RoomId } from './registry'

export interface RoomShellProps {
  visible: boolean
  revealStage: ReconstructionStage
  reconstructionRef?: RefObject<ReconstructionProgressState>
  onSceneReady: () => void
  onSceneError: (msg: string) => void
  /** The room's models as they settle: the loading screen waits for them. */
  onAssetsProgress?: (progress: AssetProgress) => void
  onExitToTerminal: () => void
}

const ROOM_COMPONENT_LOADERS: Partial<Record<RoomId, (attempt: number) => LazyExoticComponent<ComponentType<RoomShellProps>>>> = {
  node_01: retryableLazy(() =>
    import('./node_01/vision/VisionRoom').then(module => ({ default: module.VisionRoom })),
  ),
}

const ROOM_PRELOADERS: Partial<Record<RoomId, () => Promise<unknown>>> = {
  node_01: () => Promise.all([import('./node_01/vision/VisionRoom'), import('../scene/RoomScene')]),
}

/** Builds a room's pieces ahead, once its code is in (see scene/roomPrebuild): one step per idle moment. */
const ROOM_PREPARERS: Partial<Record<RoomId, (() => Promise<unknown>)[]>> = {
  node_01: [
    () => import('../scene/RoomScene').then(module => module.prepareRoom()),
    () => import('../scene/RoomScene').then(module => module.primeRoom()),
  ],
}

export function canRenderRoom(roomId: RoomId | null): roomId is RoomId {
  if (!roomId) return false
  const room = getRoom(roomId)
  return isRoomAvailable(room) && Boolean(ROOM_COMPONENT_LOADERS[roomId])
}

/** `loadAttempt` changes on Retry, which gives a fresh lazy component after a failed chunk. */
export function getRoomComponent(roomId: RoomId, loadAttempt = 0): LazyExoticComponent<ComponentType<RoomShellProps>> | null {
  if (!canRenderRoom(roomId)) return null
  return ROOM_COMPONENT_LOADERS[roomId]?.(loadAttempt) ?? null
}

export function preloadRoomResources(roomId: RoomId): Promise<unknown> {
  if (!canRenderRoom(roomId)) {
    return Promise.reject(new Error(`Room ${roomId} is unavailable`))
  }
  const loader = ROOM_PRELOADERS[roomId]
  return loader ? loader() : Promise.resolve()
}

/** How long the visitor must have left the keyboard and mouse alone before a preload step starts. */
const QUIET_MS = 1000

type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number
  cancelIdleCallback?: (id: number) => void
}

/** Runs `task` once the browser is idle (setTimeout where there is no requestIdleCallback: Safari); returns a cancel. */
function whenIdle(task: () => void, timeoutMs: number): () => void {
  const idle = window as IdleWindow
  if (typeof idle.requestIdleCallback === 'function') {
    const id = idle.requestIdleCallback(task, { timeout: timeoutMs })
    return () => idle.cancelIdleCallback?.(id)
  }
  const id = window.setTimeout(task, 1200)
  return () => window.clearTimeout(id)
}

/**
 * Gets a room ready while the browser is idle on the Terminal: first its code (three.js and the
 * scene), then, in later idle moments, its pieces. 'join lab' then starts from memory instead of
 * fetching, evaluating and building as the transition starts. Building takes a few hundred ms of
 * main thread on a slow machine, so no step starts within a second of a key, click or scroll: it
 * never lands under the visitor's typing. Skipped for visitors who ask to save data. The returned
 * cancel stops what has not started yet: call it when the visitor leaves the Terminal, so nothing
 * is built while the transition runs.
 */
export function scheduleRoomPreload(roomId: RoomId, timeoutMs = 3000): () => void {
  if (typeof window === 'undefined' || !canRenderRoom(roomId)) return () => {}
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (connection?.saveData) return () => {}
  let cancelled = false
  let cancelPending = () => {}
  let lastInputAt = -Infinity
  const onInput = () => {
    lastInputAt = performance.now()
  }
  const inputEvents = ['keydown', 'pointerdown', 'wheel'] as const
  for (const type of inputEvents) window.addEventListener(type, onInput, { capture: true, passive: true })
  const stopListening = () => {
    for (const type of inputEvents) window.removeEventListener(type, onInput, { capture: true })
  }
  // Each step in an idle moment of its own; a failure stops the rest and is not reported: 'join lab'
  // loads and builds the room again and shows its own error.
  const steps = [() => preloadRoomResources(roomId), ...(ROOM_PREPARERS[roomId] ?? [])]
  const run = (i: number) => {
    if (cancelled) return
    if (i >= steps.length) return stopListening()
    cancelPending = whenIdle(() => {
      if (cancelled) return
      const sinceInput = performance.now() - lastInputAt
      if (sinceInput < QUIET_MS) {
        const timer = window.setTimeout(() => run(i), QUIET_MS - sinceInput)
        cancelPending = () => window.clearTimeout(timer)
        return
      }
      steps[i]().then(() => run(i + 1), stopListening)
    }, timeoutMs)
  }
  run(0)
  return () => {
    cancelled = true
    cancelPending()
    stopListening()
  }
}
