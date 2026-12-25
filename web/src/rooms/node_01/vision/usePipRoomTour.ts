import { useCallback, useMemo, useState } from 'react'
import type { Lang } from '../../../i18n'
import { availableTourStops, type RoomTourStop } from '../../../pip'
import type { InteractiveId } from './interactions'
import type { Pip3DBubbleProps } from './Pip3DBubble'

interface TourState {
  id: number
  stops: readonly RoomTourStop[]
  index: number
}

type TourBubble = Pick<Pip3DBubbleProps, 'mood' | 'lines' | 'sequenceId' | 'action' | 'secondary' | 'tag'>

/** PIP's walkthrough of the clickable things in the lab, on request (the top bar), one press at a time. */
export function usePipRoomTour(lang: Lang, isShown: (id: InteractiveId) => boolean) {
  const [tour, setTour] = useState<TourState | null>(null)

  const start = useCallback(() => {
    setTour(prev => ({ id: (prev?.id ?? 0) + 1, stops: availableTourStops(isShown), index: 0 }))
  }, [isShown])
  const end = useCallback(() => setTour(null), [])
  const next = useCallback(() => {
    setTour(prev => (prev && prev.index + 1 < prev.stops.length ? { ...prev, index: prev.index + 1 } : null))
  }, [])

  const stop = tour ? tour.stops[tour.index] ?? null : null

  // Memoised: the bubble restarts its typing whenever `lines` changes identity.
  const bubble = useMemo<TourBubble | null>(() => {
    const current = tour?.stops[tour.index]
    if (!tour || !current) return null
    const vi = lang === 'vi'
    const sequenceId = tour.id * 100 + tour.index + 1
    const last = tour.index === tour.stops.length - 1
    return {
      mood: 'happy',
      lines: [current[lang]],
      sequenceId,
      tag: `${tour.index + 1}/${tour.stops.length}`,
      action: { label: last ? (vi ? 'Xong' : 'Done') : (vi ? 'Tiếp' : 'Next'), onClick: last ? end : next },
      secondary: last ? undefined : { label: vi ? 'Thôi' : 'Stop', onClick: end },
    }
  }, [tour, lang, next, end])

  return { active: tour !== null, focus: stop?.focus ?? null, bubble, start, end }
}
