/*
 * Small request channel between 'pip read' in the Terminal and the Bookshelf inside 01 / lab.
 * No three.js and no React here, like labMischief.ts: the Terminal loads it without the room.
 */

import type { BookId } from './types'

/** A request queued outside 01 / lab waits at most one minute for the room to mount. */
export const BOOK_REQUEST_TTL_MS = 60_000

export interface BookOpenRequest {
  readonly bookId: BookId
  /** Specific lesson number to jump to, or null to open at the book's contents page. */
  readonly day: number | null
}

export type BookOpenAnswer = 'opened' | 'queued'

interface RoomBookEnd {
  openBook: (request: BookOpenRequest) => void
}

let room: RoomBookEnd | null = null
let pending: { request: BookOpenRequest; at: number } | null = null

export function isBookRoomAttached(): boolean {
  return room !== null
}

/**
 * Opens the requested book immediately when 01 / lab is live, or queues one request
 * for the room to consume once it mounts (kept up to BOOK_REQUEST_TTL_MS).
 */
export function requestOpenBook(request: BookOpenRequest, nowMs = Date.now()): BookOpenAnswer {
  if (room) {
    pending = null
    room.openBook(request)
    return 'opened'
  }
  pending = { request, at: nowMs }
  return 'queued'
}

/** Consumes the pending request once, returning null if none exists or it has expired. */
export function takePendingBookRequest(nowMs = Date.now()): BookOpenRequest | null {
  const held = pending
  pending = null
  if (!held) return null
  return nowMs - held.at <= BOOK_REQUEST_TTL_MS ? held.request : null
}

/** Inspects a live pending request without consuming it (useful for diagnostics/tests). */
export function peekPendingBookRequest(nowMs = Date.now()): BookOpenRequest | null {
  if (!pending) return null
  return nowMs - pending.at <= BOOK_REQUEST_TTL_MS ? pending.request : null
}

export function clearPendingBookRequest(): void {
  pending = null
}

/** The 3D room attaches while mounted; the returned cleanup detaches it. */
export function attachBookRoom(end: RoomBookEnd): () => void {
  room = end
  return () => {
    if (room === end) room = null
  }
}
