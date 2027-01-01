import type { Pip3DEmotionId } from '../autonomy/emotionEngine'

/** What PIP looks in to say, or to ask, while something is open over the room: a book, more often than not. */
export interface Peek {
  text: string
  face: Pip3DEmotionId
  /** With an answer to give, it stays up for longer. */
  answers?: readonly { label: string; onClick: () => void }[]
}

const watchers = new Set<(peek: Peek | null) => void>()

export function showPeek(peek: Peek): void {
  for (const watch of [...watchers]) watch(peek)
}

/** The same is being said in the room now. */
export function endPeek(): void {
  for (const watch of [...watchers]) watch(null)
}

export function watchPeek(watch: (peek: Peek | null) => void): () => void {
  watchers.add(watch)
  return () => { watchers.delete(watch) }
}
