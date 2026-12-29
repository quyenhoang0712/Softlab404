/**
 * Lightweight bridge between PIP's CLI commands / feelings observer and the 01 / lab
 * camera workspace. Zero React and zero Three.js dependencies, matching labMischief.ts.
 */

/** 'away': not in the lab; the game then opens as the visitor comes in. */
export type HandsGameAnswer = 'opened' | 'unavailable' | 'away'

/** A game asked for at the Terminal waits this long (ms) for the visitor to come into the room. */
export const GAME_WISH_KEPT = 5 * 60_000

export type HandsMoment =
  | { readonly kind: 'match_played'; readonly winner: 'pip' | 'player' }
  | { readonly kind: 'wave' }
  | { readonly kind: 'thumbs_up' }

export interface HandsLabEnd {
  openGame: () => boolean
}

let labEnd: HandsLabEnd | null = null
let wishedAt: number | null = null
const momentWatchers = new Set<(moment: HandsMoment) => void>()

/** Attaches 01 / lab's camera workspace opener while the room is mounted. */
export function attachHandsLab(end: HandsLabEnd): () => void {
  labEnd = end
  return () => {
    if (labEnd === end) labEnd = null
  }
}

/** 'pip game' / 'pip rps' / 'pip oan tu ti': opens the camera workspace at the game when in 01 / lab. */
export function requestHandsGame(now = Date.now()): HandsGameAnswer {
  if (!labEnd) {
    wishedAt = now
    return 'away'
  }
  return labEnd.openGame() ? 'opened' : 'unavailable'
}

/** Opens the game asked for before the visitor came in, once. The room calls it when it is in view. */
export function openWishedGame(now = Date.now()): void {
  const at = wishedAt
  if (at === null || !labEnd) return
  wishedAt = null
  if (now - at < GAME_WISH_KEPT) labEnd.openGame()
}

/** Reports a meaningful hand-play moment once (match finished, wave, thumbs up) so PIP's feelings react. */
export function reportHandsMoment(moment: HandsMoment): void {
  for (const watch of [...momentWatchers]) watch(moment)
}

/** Subscribes to meaningful hand-play moments (used by usePipRoomObserver). */
export function watchHandsMoment(watch: (moment: HandsMoment) => void): () => void {
  momentWatchers.add(watch)
  return () => {
    momentWatchers.delete(watch)
  }
}
