import type { Pip3DEmotionId } from '../autonomy/emotionEngine'

export type BuddyPokeKind = 'click' | 'tickle' | 'annoyed'

export type BuddySoundEvent =
  | { kind: 'step'; foot: 'left' | 'right'; emotion?: Pip3DEmotionId }
  | { kind: 'fall'; emotion?: Pip3DEmotionId }
  | { kind: 'knock'; emotion?: Pip3DEmotionId }
  | { kind: 'poke'; poke: BuddyPokeKind; emotion?: Pip3DEmotionId }
  | { kind: 'yawn'; emotion?: Pip3DEmotionId }
  | { kind: 'wake'; startled: boolean; emotion?: Pip3DEmotionId }

type BuddySoundListener = (event: BuddySoundEvent) => void

const listeners = new Set<BuddySoundListener>()

/** Emits a 3D body sound moment without pulling React or room audio into deskBuddy. */
export function emitBuddySound(event: BuddySoundEvent): void {
  if (listeners.size === 0) return
  for (const listener of [...listeners]) listener(event)
}

export function watchBuddySounds(listener: BuddySoundListener): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
