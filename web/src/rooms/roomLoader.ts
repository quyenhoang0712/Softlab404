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
