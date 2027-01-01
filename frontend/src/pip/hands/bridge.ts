/**
 * Lightweight bridge between PIP's commands / feelings observer and the 01 / lab
 * camera workspace. Zero React and zero Three.js dependencies, matching labMischief.ts.
 */

export type HandsMoment =
  | { readonly kind: 'match_played'; readonly winner: 'pip' | 'player' }
  | { readonly kind: 'wave' }
  | { readonly kind: 'thumbs_up' }

export interface HandsLabEnd {
  openGame: () => boolean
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

/** 'pip game': opens the game; false where it cannot open. */
export function requestHandsGame(): boolean {
  return labEnd?.openGame() ?? false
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
