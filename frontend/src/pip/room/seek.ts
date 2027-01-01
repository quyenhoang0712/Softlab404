import type { InteractiveId } from '../host'
import type { SeekLossReason } from './seekGame'

/**
 * Lightweight bridge between PIP's commands / feelings observer and the 01 / lab hide-and-seek game.
 * Zero React and zero Three.js dependencies, matching labMischief.ts and hands/bridge.ts.
 */

export type SeekEvent =
  | { readonly kind: 'started' }
  | { readonly kind: 'found'; readonly spot: InteractiveId; readonly guesses: number; readonly fast: boolean }
  | { readonly kind: 'pip_won'; readonly spot: InteractiveId; readonly reason: SeekLossReason }
  | { readonly kind: 'stopped' }

export interface SeekRoomEnd {
  startSeek: () => boolean
}

let roomEnd: SeekRoomEnd | null = null
const eventWatchers = new Set<(event: SeekEvent) => void>()

/** Attaches 01 / lab's hide-and-seek runner while the room is mounted. */
export function attachSeekRoom(end: SeekRoomEnd): () => void {
  roomEnd = end
  return () => {
    if (roomEnd === end) roomEnd = null
  }
}

/** 'pip seek': starts hide-and-seek in 01 / lab; false when the room cannot start it right now. */
export function requestSeekGame(): boolean {
  return roomEnd?.startSeek() ?? false
}

/** Reports a hide-and-seek lifecycle moment so PIP's feelings and bond react. */
export function reportSeekEvent(event: SeekEvent): void {
  for (const watch of [...eventWatchers]) watch(event)
}

/** Subscribes to hide-and-seek lifecycle events (used by usePipRoomObserver). */
export function watchSeekEvent(watch: (event: SeekEvent) => void): () => void {
  eventWatchers.add(watch)
  return () => {
    eventWatchers.delete(watch)
  }
}
