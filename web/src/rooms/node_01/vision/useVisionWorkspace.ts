import { useCallback, useEffect, useRef, useState } from 'react'
import { softlabCore } from '../../../core'
import { track } from '../../../analytics/events'
import { toolAvailable, type usePublicControls } from '../../../config/publicControls'
import type { Webcam } from '../../../camera/useWebcam'
import { attachHandsLab } from '../../../pip/hands/bridge'
import { INTERACTIVE_REGISTRY, LOOK_AT, NO_POPUP, type InteractiveId } from './interactions'
import type { VisionMedia } from './useVisionMedia'

/**
 * What is open over the room: the popup of the object that was clicked, or, where there is no 3D (WebGL is
 * off), Vision Studio, which owns the camera. Closing the studio releases the camera and resumes it on reopen; opening and closing an object's workspace are reported.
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
  const [rpsOpen, setRpsOpenState] = useState(false)
  const [requestedObject, setRequestedObject] = useState<InteractiveId | null>(null)
  const expanded = studioOpen && studioEnabled
  const openedObject = requestedObject && toolAvailable(controls, INTERACTIVE_REGISTRY[requestedObject].workspace) ? requestedObject : null
  const activeWorkspace = openedObject ? INTERACTIVE_REGISTRY[openedObject].workspace : null
  const resumeCameraOnReopenRef = useRef(false)
  const setRpsOpen = useCallback((open: boolean) => {
    setRpsOpenState(open && studioEnabled)
  }, [studioEnabled])
  const setExpanded = useCallback((open: boolean) => {
    const next = open && studioEnabled
    setStudioOpen(next)
    if (!next) setRpsOpenState(false)
  }, [studioEnabled])
  useEffect(() => {
    if (!studioEnabled) {
      setStudioOpen(false)
      setRpsOpenState(false)
    }
    if (requestedObject && !openedObject) setRequestedObject(null)
  }, [studioEnabled, requestedObject, openedObject])
  useEffect(() => {
    const active = expanded && rpsOpen
    rpsActiveRef.current = active
    if (active) gestureRuntimeRef.current?.cancel(performance.now(), 'rps_game')
    return () => {
      rpsActiveRef.current = false
    }
  }, [expanded, rpsOpen, rpsActiveRef, gestureRuntimeRef])
  useEffect(() => attachHandsLab({
    openGame: () => {
      if (!studioEnabled) return false
      setRequestedObject(null)
      setStudioOpen(true)
      setRpsOpenState(true)
      return true
    },
  }), [studioEnabled])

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
  // The clock and the bookcase are tools too, held out of the room instead of in a popup.
  const displayedTool = expanded ? 'vision_workspace' : activeWorkspace === 'room_action' ? null : activeWorkspace ?? (viewedObject === 'clock' ? 'clock_panel' : viewedObject === 'bookshelf' ? 'cv_library' : null)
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

  return { expanded, setExpanded, rpsOpen: expanded && rpsOpen, setRpsOpen, openedObject, activeWorkspace, openObject, closeWorkspace }
}
