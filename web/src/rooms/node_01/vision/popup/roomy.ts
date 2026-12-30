import { useSyncExternalStore } from 'react'

/** Room on the left for a card beside what is held out of the room, without covering it. */
const ROOMY = window.matchMedia('(min-width: 1180px) and (min-aspect-ratio: 4/3)')
const onChange = (changed: () => void) => {
  ROOMY.addEventListener('change', changed)
  return () => ROOMY.removeEventListener('change', changed)
}
const isRoomy = () => ROOMY.matches

export const useRoomy = () => useSyncExternalStore(onChange, isRoomy)
