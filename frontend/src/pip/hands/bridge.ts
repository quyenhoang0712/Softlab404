/**
 * Lightweight bridge between PIP's commands / feelings observer and the 01 / lab
 * camera workspace. Zero React and zero Three.js dependencies, matching labMischief.ts.
 */

export type HandsMoment =
  | { readonly kind: 'match_played'; readonly winner: 'pip' | 'player' }
  | { readonly kind: 'says_played'; readonly record: boolean }
  | { readonly kind: 'wave' }
  | { readonly kind: 'thumbs_up' }

/** The games played with the hands: rock-paper-scissors, and "PIP says". */
export type HandsGame = 'rps' | 'says'

export interface HandsLabEnd {
  openGame: (game: HandsGame) => boolean
}

let labEnd: HandsLabEnd | null = null
const momentWatchers = new Set<(moment: HandsMoment) => void>()

/** Attaches 01 / lab's opener of the game while the room is mounted. */
export function attachHandsLab(end: HandsLabEnd): () => void {
  labEnd = end
  return () => {
    if (labEnd === end) labEnd = null
  }
}

/** 'pip game' and 'pip says': opens the game, or changes to it; false where it cannot open. */
export function requestHandsGame(game: HandsGame): boolean {
  return labEnd?.openGame(game) ?? false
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
