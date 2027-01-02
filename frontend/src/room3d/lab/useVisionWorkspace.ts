import { useCallback, useEffect, useRef, useState } from 'react'
import { softlabCore } from '../../shared/core'
import { track } from '../../shared/analyticsEvents'
import { toolAvailable, type usePublicControls } from '../../shared/config/publicControls'
import type { Webcam } from '../camera/useWebcam'
import { attachHandsLab, type HandsGame } from '../../pip/hands/bridge'
import { attachQuizLab } from '../../pip/quiz/bridge'
import { INTERACTIVE_REGISTRY, LOOK_AT, NO_POPUP, type InteractiveId, type WorkspaceId } from './interactions'
import type { VisionMedia } from './useVisionMedia'

/** The tools among what is held out of the room. */
const HELD_TOOLS: Partial<Record<InteractiveId, WorkspaceId>> = { clock: 'clock_panel', bookshelf: 'cv_library', compute_node: 'vehicle_vision', 'pcb-bench': 'station_pcb_bench' }

/**
 * What is open over the room: the popup of the object that was clicked, Vision Studio (where there is no 3D: WebGL is
 * off), or a game with PIP. The last two own the camera: closing them releases it, and it resumes on reopen. Opening
 * and closing an object's workspace are reported.
 */
export function useVisionWorkspace({ controls, studioEnabled, webcam, media, viewedObject }: {
  controls: ReturnType<typeof usePublicControls>['controls']
  studioEnabled: boolean
  webcam: Webcam
  media: Pick<VisionMedia, 'gestureRuntimeRef' | 'latestHands' | 'setCameraFps' | 'lastDrawnCanvasRef' | 'rpsActiveRef'>
  viewedObject: InteractiveId | null
}) {
  const { gestureRuntimeRef, latestHands, setCameraFps, lastDrawnCanvasRef, rpsActiveRef } = media
  const [studioOpen, setStudioOpen] = useState(false)
  const [handsGame, setHandsGame] = useState<HandsGame | null>(null)
  const [requestedObject, setRequestedObject] = useState<InteractiveId | null>(null)
  const expanded = studioOpen && studioEnabled
  const openedObject = requestedObject && toolAvailable(controls, INTERACTIVE_REGISTRY[requestedObject].workspace) ? requestedObject : null
  const activeWorkspace = openedObject ? INTERACTIVE_REGISTRY[openedObject].workspace : null
  const resumeCameraOnReopenRef = useRef(false)
  const setExpanded = useCallback((open: boolean) => {
    const next = open && studioEnabled
    setStudioOpen(next)
    setHandsGame(null)
  }, [studioEnabled])
  useEffect(() => {
    if (!studioEnabled) {
      setStudioOpen(false)
      setHandsGame(null)
    }
    if (requestedObject && !openedObject) setRequestedObject(null)
  }, [studioEnabled, requestedObject, openedObject])
  useEffect(() => {
    const active = expanded && handsGame !== null
    rpsActiveRef.current = active
    if (active) gestureRuntimeRef.current?.cancel(performance.now(), 'rps_game')
    return () => {
      rpsActiveRef.current = false
    }
  }, [expanded, handsGame, rpsActiveRef, gestureRuntimeRef])
  useEffect(() => attachHandsLab({
    openGame: game => {
      if (!studioEnabled) return false
      setRequestedObject(null)
      setStudioOpen(true)
      setHandsGame(game)
      return true
    },
  }), [studioEnabled])
  useEffect(() => attachQuizLab({
    openApp: () => {
      if (!toolAvailable(controls, INTERACTIVE_REGISTRY.macbook.workspace)) return false
      setExpanded(false)
      setRequestedObject('macbook')
      return true
    },
  }), [controls, setExpanded])

  // Strict Vision Studio camera lifecycle: stop tracks, clear stale frames, and release
  // MediaPipe/gesture resources when exiting Vision Studio; restart if it was live on reopen.
  const prevExpandedRef = useRef(false)
  useEffect(() => {
    const wasOpen = prevExpandedRef.current
    prevExpandedRef.current = expanded
    if (wasOpen && !expanded) {
      resumeCameraOnReopenRef.current = webcam.state.status === 'live'
      webcam.stop()
      gestureRuntimeRef.current?.reset(performance.now(), 'camera_stop')
      latestHands.current = []
      setCameraFps(null)
      const canvas = lastDrawnCanvasRef.current
      if (canvas) {
        const ctx = canvas.getContext('2d')
        ctx?.setTransform(1, 0, 0, 1, 0, 0)
        ctx?.clearRect(0, 0, canvas.width, canvas.height)
        lastDrawnCanvasRef.current = null
      }
    } else if (!wasOpen && expanded && resumeCameraOnReopenRef.current) {
      resumeCameraOnReopenRef.current = false
      void webcam.start()
    }
  }, [expanded, webcam, gestureRuntimeRef, lastDrawnCanvasRef, latestHands, setCameraFps])
  // What is held out of the room can be a tool too, without a popup.
  const displayedTool = expanded ? (handsGame ? null : 'vision_workspace') : activeWorkspace === 'room_action' ? null : activeWorkspace ?? (viewedObject && HELD_TOOLS[viewedObject]) ?? null
  useEffect(() => {
    if (!displayedTool) return
    const start=performance.now()
    let cancelled = false
    let opened = false
    queueMicrotask(() => {
      if (cancelled) return
      opened = true
      track('tool_opened', displayedTool)
      if (displayedTool === 'vehicle_vision') track('vehicle_viewer_opened', displayedTool)
      softlabCore.events.emit(
        'room.workspace.opened',
        'room',
        { roomId: 'node_01', workspace: displayedTool },
        { dedupeKey: `room.ws.open:${displayedTool}`, dedupeWindowMs: 250 },
      )
    })
    return () => {
      cancelled = true
      if (opened) {
        const dur = performance.now() - start
        track('tool_closed', displayedTool, dur)
        softlabCore.events.emit(
          'room.workspace.closed',
          'room',
          { roomId: 'node_01', workspace: displayedTool, durationMs: Math.round(dur) },
          { dedupeKey: `room.ws.close:${displayedTool}`, dedupeWindowMs: 250 },
        )
      }
    }
  },[displayedTool])

  const openObject = useCallback((id: InteractiveId) => {
    if (NO_POPUP.has(id) || LOOK_AT.has(id) || !toolAvailable(controls, INTERACTIVE_REGISTRY[id].workspace)) return
    setExpanded(false)
    setRequestedObject(id)
  }, [controls, setExpanded])

  const closeWorkspace = useCallback(() => {
    setRequestedObject(null)
  }, [])

  return { expanded, setExpanded, handsGame: expanded ? handsGame : null, openedObject, activeWorkspace, openObject, closeWorkspace }
}
