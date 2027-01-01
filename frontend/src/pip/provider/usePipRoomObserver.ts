import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { softlabCore, type CoreEvent, type CoreEventMap } from '../host'
import { isRoomAsleep, watchMacStudio } from '../host/macStudio'
import type { PipLongTermMemoryState } from '../autonomy/memory'
import { watchHandsMoment } from '../hands/bridge'
import { watchMischief } from '../room/labMischief'
import { watchSeekEvent } from '../room/seek'
import { pipDiary } from '../diary'
import { watchLessonsFinished } from '../library/readingProgress'
import { watchStudyDone } from '../room/studySession'
import { getPipPresence } from '../presence'
import type { PipEngines } from './engines'
import type { PipRefs } from './refs'

/** Room 01 events from the core bus, recorded into PIP's memory (never as rewards). */
export function usePipRoomObserver(
  engines: PipEngines,
  refs: PipRefs,
  persistModel: () => void,
  syncSnapshot: () => void,
  setLongTermMemory: Dispatch<SetStateAction<PipLongTermMemoryState>>,
) {
  // Single deduplicated Core Engine event subscription for PIP Room 01 observational learning.
  // Observations update room01 memory & emotional context only (never fabricate LinUCB rewards; excludes demo/frames/landmarks).
  const coreLastEventRef = useRef<CoreEvent | null>(null)
  const seenCoreIdsRef = useRef<Set<string>>(new Set())
  const roomNappingRef = useRef(false)
  const roomSleepingRef = useRef(isRoomAsleep())
  useEffect(() => {
    let persistTimer: number | null = null
    const schedulePersist = () => {
      if (persistTimer) window.clearTimeout(persistTimer)
      persistTimer = window.setTimeout(() => {
        persistTimer = null
        persistModel()
      }, 400)
    }
    const unsub = softlabCore.readOnlyEvents.onAny(event => {
      coreLastEventRef.current = event
      if (seenCoreIdsRef.current.has(event.id)) return
      seenCoreIdsRef.current.add(event.id)
      if (seenCoreIdsRef.current.size > 200) {
        const first = seenCoreIdsRef.current.values().next().value
        if (first) seenCoreIdsRef.current.delete(first)
      }
      const mem = engines.memory
      if (!mem) return
      let recorded = false
      let moodUpdated = false
      const visitorAsleep = getPipPresence().asleep
      switch (event.type) {
        case 'room.enter': {
          refs.roomOnline.current = true
          if (!visitorAsleep) {
            refs.lastActivityMs.current = event.timestamp
            engines.bond.recordEvent('room_enter', event.timestamp)
            const next = engines.internal.onInteraction('room_enter')
            engines.emotion.recordActivity({ kind: 'room_enter', nowMs: event.timestamp }, next)
            moodUpdated = true
          }
          break
        }
        case 'room.exit': {
          refs.roomOnline.current = false
          if (roomNappingRef.current) {
            roomNappingRef.current = false
            if (!visitorAsleep) {
              const next = engines.internal.onInteraction('return_wake')
              engines.emotion.recordActivity({ kind: 'wake', nowMs: event.timestamp }, next)
            }
          }
          if (!visitorAsleep) {
            engines.emotion.recordActivity({ kind: 'room_exit', nowMs: event.timestamp }, engines.internal.getState())
            moodUpdated = true
          }
          break
        }
        case 'room.workspace.opened': {
          const p = event.payload as CoreEventMap['room.workspace.opened']
          const prevVisits = mem.getState().room01.workspaceVisits[p.workspace] ?? 0
          mem.recordRoom01WorkspaceOpen(p.workspace, event.timestamp)
          if (!visitorAsleep) {
            refs.lastActivityMs.current = event.timestamp
            engines.bond.recordEvent('workspace_open', event.timestamp)
            const next = engines.internal.onInteraction(prevVisits >= 2 ? 'workspace_repeat' : 'workspace_new')
            engines.emotion.recordActivity({ kind: 'workspace_open', detail: p.workspace, nowMs: event.timestamp }, next)
            moodUpdated = true
          }
          recorded = true
          break
        }
        case 'room.workspace.closed': {
          const p = event.payload as CoreEventMap['room.workspace.closed']
          mem.recordRoom01WorkspaceClose(p.workspace, p.durationMs, event.timestamp)
          if (!visitorAsleep) {
            refs.lastActivityMs.current = event.timestamp
            const next = p.durationMs >= 60_000
              ? engines.internal.onInteraction('workspace_long')
              : engines.internal.getState()
            engines.emotion.recordActivity(
              { kind: 'workspace_close', detail: p.workspace, durationMs: p.durationMs, nowMs: event.timestamp },
              next,
            )
            moodUpdated = true
          }
          recorded = true
          break
        }
        case 'room.preference.changed': {
          const p = event.payload as CoreEventMap['room.preference.changed']
          mem.recordRoom01Preference(p.key, p.value, event.timestamp)
          if (!visitorAsleep) {
            refs.lastActivityMs.current = event.timestamp
            if (p.key === 'lighting_preset' && p.value === 'night') {
              const next = engines.internal.onInteraction('lighting_night')
              engines.emotion.recordActivity({ kind: 'lighting_night', nowMs: event.timestamp }, next)
              moodUpdated = true
            } else if (p.key === 'lighting_preset' && p.value === 'day') {
              const next = engines.internal.onInteraction('lighting_day')
              engines.emotion.recordActivity({ kind: 'lighting_day', nowMs: event.timestamp }, next)
              moodUpdated = true
            }
          }
          recorded = true
          break
        }
        case 'room.music.started': {
          if (!visitorAsleep) {
            refs.lastActivityMs.current = event.timestamp
            engines.bond.recordEvent('music_play', event.timestamp)
            engines.emotion.recordActivity({ kind: 'music_play', nowMs: event.timestamp }, engines.internal.getState())
            moodUpdated = true
          }
          break
        }
        case 'camera.started': {
          if (!visitorAsleep) {
            refs.lastActivityMs.current = event.timestamp
            const next = engines.internal.onInteraction('camera_start')
            engines.emotion.recordActivity({ kind: 'camera_start', nowMs: event.timestamp }, next)
            moodUpdated = true
          }
          break
        }
        case 'camera.stopped': {
          if (!visitorAsleep) {
            const next = engines.internal.onInteraction('camera_stop')
            engines.emotion.recordActivity({ kind: 'camera_stop', nowMs: event.timestamp }, next)
            moodUpdated = true
          }
          break
        }
        case 'gesture.pinch.started':
        case 'gesture.dualPinch.started':
        case 'gesture.electricLink.started': {
          const p = event.payload as { gestureId: string }
          mem.recordRoom01GestureOutcome(p.gestureId, 'started', 0, undefined, event.timestamp)
          if (!visitorAsleep) refs.lastActivityMs.current = event.timestamp
          recorded = true
          break
        }
        case 'gesture.pinch.ended':
        case 'gesture.dualPinch.ended':
        case 'gesture.electricLink.ended': {
          const p = event.payload as { gestureId: string; durationMs: number; reason: string }
          mem.recordRoom01GestureOutcome(p.gestureId, 'ended', p.durationMs, p.reason, event.timestamp)
          if (!visitorAsleep) {
            refs.lastActivityMs.current = event.timestamp
            if (p.reason === 'released' || p.durationMs >= 150) {
              engines.bond.recordEvent('gesture_ok', event.timestamp)
              const next = engines.internal.onInteraction('gesture_ok')
              engines.emotion.recordActivity({ kind: 'gesture_ok', detail: p.gestureId, nowMs: event.timestamp }, next)
              moodUpdated = true
            }
          }
          recorded = true
          break
        }
      }
      if (recorded) {
        setLongTermMemory(mem.getState())
      }
      if (recorded || moodUpdated) {
        schedulePersist()
      }
      if (moodUpdated) {
        syncSnapshot()
      }
    })
    const unsubMischief = watchMischief(event => {
      if (getPipPresence().asleep) {
        if (event.kind === 'woke') roomNappingRef.current = false
        return
      }
      const now = Date.now()
      if (event.kind === 'knocked') {
        const next = engines.internal.onInteraction('mischief_knock')
        engines.emotion.recordActivity({ kind: 'mischief_knock', detail: event.item, nowMs: now }, next)
        schedulePersist()
        syncSnapshot()
      } else if (event.kind === 'righted') {
        engines.bond.recordEvent('mischief_righted', now)
        const next = engines.internal.onInteraction('mischief_righted')
        engines.emotion.recordActivity({ kind: 'mischief_righted', detail: event.item, nowMs: now }, next)
        schedulePersist()
        syncSnapshot()
      } else if (event.kind === 'antic' && event.antic === 'zap') {
        const next = engines.internal.onInteraction('mischief_zap')
        engines.emotion.recordActivity({ kind: 'mischief_zap', nowMs: now }, next)
        schedulePersist()
        syncSnapshot()
      } else if (event.kind === 'antic' && event.antic === 'nap') {
        roomNappingRef.current = true
        const next = engines.internal.onInteraction('nap_rest')
        engines.emotion.recordActivity({ kind: 'rest', nowMs: now }, next)
        schedulePersist()
        syncSnapshot()
      } else if (event.kind === 'woke') {
        if (!roomNappingRef.current) return
        roomNappingRef.current = false
        const next = engines.internal.onInteraction('return_wake')
        engines.emotion.recordActivity({ kind: 'wake', nowMs: now }, next)
        schedulePersist()
        syncSnapshot()
      } else if (event.kind === 'found') {
        engines.bond.recordEvent('found_hiding', now)
        const next = engines.internal.onInteraction('click')
        engines.emotion.recordActivity({ kind: 'found_hiding', detail: event.spot, nowMs: now }, next)
        schedulePersist()
        syncSnapshot()
      } else if (event.kind === 'prop') {
        engines.bond.recordEvent('prop_play', now)
        const next = engines.internal.onInteraction(event.prop === 'lamp' ? 'nap_rest' : 'click')
        engines.emotion.recordActivity({ kind: 'prop_play', detail: event.prop, nowMs: now }, next)
        schedulePersist()
        syncSnapshot()
      }
    })
    const unsubHands = watchHandsMoment(moment => {
      if (getPipPresence().asleep) return
      const now = Date.now()
      refs.lastActivityMs.current = now
      // Use existing feelings events only, once per meaningful moment (never per round).
      if (moment.kind === 'match_played') {
        engines.bond.recordEvent('hands_game', now)
        pipDiary.count(moment.winner === 'pip' ? 'rpsPip' : 'rpsYou', now)
        const next = engines.internal.onInteraction('gesture_ok')
        engines.emotion.recordActivity({ kind: 'prop_play', detail: moment.winner === 'pip' ? 'pip_won' : 'you_won', nowMs: now }, next)
      } else if (moment.kind === 'says_played') {
        engines.bond.recordEvent('hands_game', now)
        pipDiary.count('says', now)
        const next = engines.internal.onInteraction('gesture_ok')
        // Beating their own best is beating PIP.
        engines.emotion.recordActivity({ kind: 'prop_play', detail: moment.record ? 'you_won' : 'pip_won', nowMs: now }, next)
      } else if (moment.kind === 'wave') {
        const next = engines.internal.onInteraction('click')
        engines.emotion.recordActivity({ kind: 'say_greeting', detail: 'hand_wave', nowMs: now }, next)
      } else if (moment.kind === 'thumbs_up') {
        const next = engines.internal.onInteraction('feedback_pos')
        engines.emotion.recordActivity({ kind: 'say_praise', detail: 'hand_thumbs_up', nowMs: now }, next)
      }
      schedulePersist()
      syncSnapshot()
    })
    const unsubSeek = watchSeekEvent(event => {
      if (getPipPresence().asleep) return
      const now = Date.now()
      refs.lastActivityMs.current = now
      if (event.kind === 'started') {
        const next = engines.internal.onInteraction('click')
        engines.emotion.recordActivity({ kind: 'hide_seek', nowMs: now }, next)
      } else if (event.kind === 'found') {
        engines.memory.recordPattern('hideAndSeekFinds', now)
        engines.bond.recordEvent('found_hiding', now)
        pipDiary.count('seekYou', now)
        const next = engines.internal.onInteraction(event.fast ? 'head_pat' : 'click')
        engines.emotion.recordActivity({ kind: 'found_hiding', detail: event.spot, nowMs: now }, next)
      } else if (event.kind === 'pip_won') {
        pipDiary.count('seekPip', now)
        const next = engines.internal.onInteraction('gesture_ok')
        engines.emotion.recordActivity({ kind: 'prop_play', detail: 'pip_won', nowMs: now }, next)
      } else {
        return
      }
      schedulePersist()
      syncSnapshot()
    })
    // What the two of them did for longer: a stretch of work sat through, a lesson read to its last page.
    const unsubStudy = watchStudyDone(minutes => {
      pipDiary.studied(minutes)
      if (!getPipPresence().asleep) engines.bond.recordEvent('study_done')
    })
    const unsubBooks = watchLessonsFinished((bookId, day) => {
      pipDiary.lesson(`${bookId}:${day}`)
      if (!getPipPresence().asleep) engines.bond.recordEvent('book_lesson')
    })
    const unsubMacStudio = watchMacStudio(event => {
      if (event.kind !== 'room') return
      if (event.asleep === roomSleepingRef.current) return
      roomSleepingRef.current = event.asleep
      if (getPipPresence().asleep) return
      const now = Date.now()
      const next = engines.internal.onInteraction(event.asleep ? 'nap_rest' : 'return_wake')
      engines.emotion.recordActivity({ kind: event.asleep ? 'rest' : 'wake', nowMs: now }, next)
      schedulePersist()
      syncSnapshot()
    })
    return () => {
      unsub()
      unsubMischief()
      unsubMacStudio()
      unsubStudy()
      unsubBooks()
      unsubHands()
      unsubSeek()
      if (persistTimer) window.clearTimeout(persistTimer)
    }
  }, [persistModel, syncSnapshot, engines, refs, setLongTermMemory])
}
