import type { Stroke } from '../../../typing/contract'

// What the keyboard held out of the room shows: the lesson (TypingView) writes it, its 3D (scene/props/typingBoard) draws it.

export interface BoardState {
  /** The keys held down on the visitor's own keyboard: theirs sink here too. */
  down: ReadonlySet<string>
  /** The key to press now, lit. */
  next: Stroke | null
  /** The wrong key just pressed. */
  wrong: string | null
  /** Where on the page it goes, in the window's pixels: the room the lesson leaves it. */
  spot: { left: number; top: number; width: number; height: number } | null
}

const NO_KEYS: ReadonlySet<string> = new Set()

let current: BoardState = { down: NO_KEYS, next: null, wrong: null, spot: null }
const listeners = new Set<() => void>()

export const getBoard = (): BoardState => current

export function setBoard(patch: Partial<BoardState>): void {
  current = { ...current, ...patch }
  for (const listener of [...listeners]) listener()
}

/** The lesson is over. The spot stays: the keyboard sets out for its desk from there. */
export const resetBoard = (): void => setBoard({ down: NO_KEYS, next: null, wrong: null })

export function holdKey(code: string, down: boolean): void {
  if (current.down.has(code) === down) return
  const keys = new Set(current.down)
  if (down) keys.add(code)
  else keys.delete(code)
  setBoard({ down: keys })
}

/** No key is held any more: the window was left, or the system kept a key's release to itself. */
export function letGoOfKeys(): void {
  if (current.down.size) setBoard({ down: NO_KEYS })
}

export function watchBoard(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
