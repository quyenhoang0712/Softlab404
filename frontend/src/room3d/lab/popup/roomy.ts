import { useSyncExternalStore } from 'react'

/** Room on the left for a card beside what is held out of the room, without covering it. */
const roomy = () => window.matchMedia('(min-width: 1180px) and (min-aspect-ratio: 4/3)')
const onChange = (changed: () => void) => {
  const query = roomy()
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}
const isRoomy = () => roomy().matches

export const useRoomy = () => useSyncExternalStore(onChange, isRoomy)
