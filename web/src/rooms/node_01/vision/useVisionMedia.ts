import { useCallback, useMemo, useRef, useState } from 'react'
import { softlabCore } from '../../../core'
import type { Hand } from '../../../camera/vision/hands'
import type { OverlayTrack } from '../../../camera/vision/handOverlay'
import { GestureProtocolRuntime } from '../../../camera/vision/gesture'
import { createCanvasSlots, setCanvasSlot } from './canvasRouter'
import { detectWebGL, INITIAL_TELEMETRY, type VisionTelemetry } from './visionModel'

/**
 * What the camera, the hand tracker and the draw loop share: the gesture runtime, the shared video element, the
 * monitor canvases, the hands last tracked, and the telemetry the pipeline reports. It holds no effects, so the
 * provider decides the order they run in.
 */
export function useVisionMedia() {
  const gestureRuntimeRef = useRef<GestureProtocolRuntime | null>(null)
  if (!gestureRuntimeRef.current) {
    gestureRuntimeRef.current = new GestureProtocolRuntime({ core: softlabCore })
  }
  const getGestureSnapshot = useCallback(
    () => gestureRuntimeRef.current!.getSnapshot(performance.now()),
    [],
  )
  const [cameraFps, setCameraFps] = useState<number | null>(null)
  const [videoResolution, setVideoResolution] = useState<{ width: number; height: number }>({ width: 0, height: 0 })
  const [telemetry, setTelemetry] = useState<VisionTelemetry>(INITIAL_TELEMETRY)
  const [videoPlaying, setVideoPlaying] = useState(false)
  const [playBlocked, setPlayBlocked] = useState(false)
  const [trackingAttempt, setTrackingAttempt] = useState(0)
  const webglStatus = useMemo(detectWebGL, [])

  const sharedVideoRef = useRef<HTMLVideoElement>(null)
  const canvasSlotsRef = useRef(createCanvasSlots<HTMLCanvasElement>())
  const lastDrawnCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const latestHands = useRef<OverlayTrack[]>([])
  const rpsActiveRef = useRef(false)
  const handSampleListenerRef = useRef<((hands: readonly Hand[], nowMs: number, isDrawing: boolean) => void) | null>(null)

  const registerHandSampleListener = useCallback(
    (listener: ((hands: readonly Hand[], nowMs: number, isDrawing: boolean) => void) | null) => {
      handSampleListenerRef.current = listener
      return () => {
        if (handSampleListenerRef.current === listener) handSampleListenerRef.current = null
      }
    },
    [],
  )

  const registerCompositeCanvas = useCallback(
    (canvas: HTMLCanvasElement | null, expectedExisting?: HTMLCanvasElement | null) => {
      setCanvasSlot(canvasSlotsRef.current, 'composite', canvas, expectedExisting)
      if (canvas === null && expectedExisting && lastDrawnCanvasRef.current === expectedExisting) {
        const ctx = expectedExisting.getContext('2d')
        ctx?.setTransform(1, 0, 0, 1, 0, 0)
        ctx?.clearRect(0, 0, expectedExisting.width, expectedExisting.height)
        lastDrawnCanvasRef.current = null
      }
    },
    [],
  )

  const registerOverlayCanvas = useCallback(
    (canvas: HTMLCanvasElement | null, expectedExisting?: HTMLCanvasElement | null) => {
      setCanvasSlot(canvasSlotsRef.current, 'overlay', canvas, expectedExisting)
      if (canvas === null && expectedExisting && lastDrawnCanvasRef.current === expectedExisting) {
        const ctx = expectedExisting.getContext('2d')
        ctx?.setTransform(1, 0, 0, 1, 0, 0)
        ctx?.clearRect(0, 0, expectedExisting.width, expectedExisting.height)
        lastDrawnCanvasRef.current = null
      }
    },
    [],
  )

  const retryTracking = useCallback(() => {
    setTrackingAttempt(n => n + 1)
  }, [])

  const captureSharedFrame = useCallback((mirror = false) => {
    const video = sharedVideoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return null
    const snap = document.createElement('canvas')
    snap.width = video.videoWidth
    snap.height = video.videoHeight
    const ctx = snap.getContext('2d')
    if (!ctx) return null
    if (mirror) {
      ctx.translate(snap.width, 0)
      ctx.scale(-1, 1)
    }
    ctx.drawImage(video, 0, 0, snap.width, snap.height)
    return snap
  }, [])

  const retryPlay = useCallback(() => {
    const video = sharedVideoRef.current
    if (!video) return
    void video.play()
      .then(() => setPlayBlocked(false))
      .catch(() => setPlayBlocked(true))
  }, [])

  return {
    gestureRuntimeRef, getGestureSnapshot, cameraFps, setCameraFps, videoResolution, setVideoResolution, telemetry,
    setTelemetry, videoPlaying, setVideoPlaying, playBlocked, setPlayBlocked, trackingAttempt, webglStatus,
    sharedVideoRef, canvasSlotsRef, lastDrawnCanvasRef, latestHands, rpsActiveRef, handSampleListenerRef,
    registerHandSampleListener, registerCompositeCanvas, registerOverlayCanvas, retryTracking, captureSharedFrame,
    retryPlay,
  }
}

export type VisionMedia = ReturnType<typeof useVisionMedia>
