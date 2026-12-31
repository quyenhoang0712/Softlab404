import type { InteractiveId } from '../host'

// What PIP knows of the things in 01 / lab. The words are in howToData.ts, how a question finds them in howToRouting.ts;
// PIP says them from the corner of a popup, a step at a time (popupRemarks.ts), and all together when asked (tutorEngine.ts).

/** In both languages, each at most 80 characters: it goes in a bubble. */
export type Say = readonly [vi: string, en: string]

export interface HowTo {
  /** What it is, and what it is for. */
  what: Say
  /** How it is used, the most useful first. Each stands on its own. */
  steps: readonly Say[]
}

/** What a question is about. */
export interface HowToHit {
  object: InteractiveId
  /** The one step that answers it (an index in `steps`), or null for all of them. */
  step: number | null
}
