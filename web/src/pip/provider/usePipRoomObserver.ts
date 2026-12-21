import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { softlabCore, type CoreEvent, type CoreEventMap } from '../../core'
import type { PipLongTermMemoryState } from '../autonomy/memory'
import type { PipEngines } from './engines'

/** Room 01 events from the core bus, recorded into PIP's memory (never as rewards); 'pip ml observe off' pauses it. */
export function usePipRoomObserver(
  engines: PipEngines,
  persistModel: () => void,
  setLongTermMemory: Dispatch<SetStateAction<PipLongTermMemoryState>>,
) {
  // Single deduplicated Core Engine event subscription for PIP Room 01 observational learning.
  // Observations update room01 memory only (never fabricate LinUCB rewards; excludes demo/frames/landmarks).
  const [roomObserveEnabled, setRoomObserveEnabledState] = useState(true)
  const roomObserveRef = useRef(true)
  const setRoomObserveEnabled = useCallback((enabled: boolean) => {
    roomObserveRef.current = enabled
    setRoomObserveEnabledState(enabled)
  }, [])
  const coreLastEventRef = useRef<CoreEvent | null>(null)
  const seenCoreIdsRef = useRef<Set<string>>(new Set())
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
      if (!roomObserveRef.current) return
      if (seenCoreIdsRef.current.has(event.id)) return
      seenCoreIdsRef.current.add(event.id)
      if (seenCoreIdsRef.current.size > 200) {
        const first = seenCoreIdsRef.current.values().next().value
        if (first) seenCoreIdsRef.current.delete(first)
      }
      const mem = engines.memory
      if (!mem) return
      let recorded = false
      switch (event.type) {
        case 'room.workspace.opened': {
          const p = event.payload as CoreEventMap['room.workspace.opened']
          mem.recordRoom01WorkspaceOpen(p.workspace, event.timestamp)
          recorded = true
          break
        }
        case 'room.workspace.closed': {
          const p = event.payload as CoreEventMap['room.workspace.closed']
          mem.recordRoom01WorkspaceClose(p.workspace, p.durationMs, event.timestamp)
          recorded = true
          break
        }
        case 'room.preference.changed': {
          const p = event.payload as CoreEventMap['room.preference.changed']
          mem.recordRoom01Preference(p.key, p.value, event.timestamp)
          recorded = true
          break
        }
        case 'gesture.pinch.started':
        case 'gesture.dualPinch.started':
        case 'gesture.electricLink.started': {
          const p = event.payload as { gestureId: string }
          mem.recordRoom01GestureOutcome(p.gestureId, 'started', 0, undefined, event.timestamp)
          recorded = true
          break
        }
        case 'gesture.pinch.ended':
        case 'gesture.dualPinch.ended':
        case 'gesture.electricLink.ended': {
          const p = event.payload as { gestureId: string; durationMs: number; reason: string }
          mem.recordRoom01GestureOutcome(p.gestureId, 'ended', p.durationMs, p.reason, event.timestamp)
          recorded = true
          break
        }
      }
      if (recorded) {
        setLongTermMemory(mem.getState())
        schedulePersist()
      }
    })
    return () => {
      unsub()
      if (persistTimer) window.clearTimeout(persistTimer)
    }
  }, [persistModel, engines, setLongTermMemory])

  return { roomObserveEnabled, setRoomObserveEnabled }
}
