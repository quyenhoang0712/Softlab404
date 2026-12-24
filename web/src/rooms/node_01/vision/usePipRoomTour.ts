import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Lang } from '../../../i18n'
import { availableTourStops, markRoomTourOffered, ROOM_TOUR_OFFER, type RoomTourStop } from '../../../pip'
import type { InteractiveId } from './interactions'
import type { Pip3DBubbleProps } from './Pip3DBubble'

/** An offer nobody answers goes away on its own; the stops themselves wait to be pressed. */
const OFFER_MS = 14_000

/** index -1 is the offer; 0 and up is the stop PIP is talking about. */
interface TourState {
  id: number
  stops: readonly RoomTourStop[]
  index: number
}

type TourBubble = Pick<Pip3DBubbleProps, 'mood' | 'lines' | 'sequenceId' | 'action' | 'secondary' | 'tag'>

/** PIP's walkthrough of the clickable things in the lab, one press at a time. */
export function usePipRoomTour(lang: Lang, isShown: (id: InteractiveId) => boolean) {
  const [tour, setTour] = useState<TourState | null>(null)

  const open = useCallback((index: number) => {
    markRoomTourOffered()
    setTour(prev => ({ id: (prev?.id ?? 0) + 1, stops: availableTourStops(isShown), index }))
  }, [isShown])
  const offer = useCallback(() => open(-1), [open])
  const start = useCallback(() => open(0), [open])
  const end = useCallback(() => setTour(null), [])
  const next = useCallback(() => {
    setTour(prev => (prev && prev.index + 1 < prev.stops.length ? { ...prev, index: prev.index + 1 } : null))
  }, [])

  const offering = tour?.index === -1
  useEffect(() => {
    if (!offering) return
    const timer = window.setTimeout(end, OFFER_MS)
    return () => window.clearTimeout(timer)
  }, [offering, end])

  const stop = tour ? tour.stops[tour.index] ?? null : null

  // Memoised: the bubble restarts its typing whenever `lines` changes identity.
  const bubble = useMemo<TourBubble | null>(() => {
    if (!tour) return null
    const vi = lang === 'vi'
    const sequenceId = tour.id * 100 + tour.index + 1
    const current = tour.stops[tour.index]
    if (!current) {
      return {
        mood: 'curious',
        lines: [ROOM_TOUR_OFFER[lang]],
        sequenceId,
        action: { label: vi ? 'Chỉ đi' : 'Show me', onClick: next },
        secondary: { label: vi ? 'Thôi' : 'No thanks', onClick: end },
      }
    }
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

  return { active: tour !== null, focus: stop?.focus ?? null, bubble, offer, start, end }
}
