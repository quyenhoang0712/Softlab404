import { useEffect, useLayoutEffect, useRef } from 'react'
import { softlabCore } from '../../../core'
import { opacityAt, updateOverlay } from '../../../camera/vision/handOverlay'
import { skeleton } from '../../../camera/vision/draw'
import { drawElectricLink } from '../../../camera/vision/electricDraw'
import { HandCounts } from '../../../camera/vision/hands'
import { startTracking } from '../../../camera/vision/session'
import type { FacingMode } from '../../../camera/useWebcam'
import { resolveCanvasTarget } from './canvasRouter'
import { INITIAL_TELEMETRY, type MonitorTab, type Settings } from './visionModel'
import type { VisionMedia } from './useVisionMedia'

/**
 * The camera pipeline while Vision Studio is open: the shared video element is bound to the stream, the hand-tracking
 * worker reads it and reports telemetry, and the draw loop paints the frame and the hands to the monitor's canvas.
 */
export function useVisionPipeline({ expanded, activeTab, settings, facing, stream, media }: {
  expanded: boolean
  activeTab: MonitorTab
  settings: Settings
  facing: FacingMode
  stream: MediaStream | null
  media: VisionMedia
}) {
  const {
    gestureRuntimeRef, setCameraFps, setVideoResolution, setTelemetry, videoPlaying, setVideoPlaying, setPlayBlocked,
    trackingAttempt, sharedVideoRef, canvasSlotsRef, lastDrawnCanvasRef, latestHands, rpsActiveRef, handSampleListenerRef,
  } = media
  // What the per-frame loops read, kept current by the effects below.
  const expandedRef = useRef(expanded)
  const activeTabRef = useRef(activeTab)
  const settingsRef = useRef(settings)
  const facingRef = useRef(facing)
  const overlayAspect = useRef(0)
  const renderFpsRef = useRef(0)
  useLayoutEffect(() => {
    expandedRef.current = expanded
    activeTabRef.current = activeTab
  }, [expanded, activeTab])

  useEffect(() => {
    settingsRef.current = settings
    if (!settings.tracking) {
      latestHands.current = []
      setTelemetry(prev => ({ ...prev, hands: [], totalLandmarks: 0, totalFingers: '', inferenceFps: 0, latencyMs: 0 }))
    }
  }, [settings, latestHands, setTelemetry])
  useEffect(() => { facingRef.current = facing }, [facing])

  useEffect(() => {
    if (!stream || !videoPlaying) return
    const v = sharedVideoRef.current
    softlabCore.events.emit(
      'camera.started',
      'vision',
      { facing, width: v?.videoWidth || 0, height: v?.videoHeight || 0 },
      { dedupeKey: `camera.started:${facing}` },
    )
    return () => {
      softlabCore.events.emit('camera.stopped', 'vision', { reason: 'user' }, { dedupeKey: 'camera.stopped' })
      // The runtime is made once, on the provider's first render; the ref never points elsewhere.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      gestureRuntimeRef.current?.reset(performance.now(), 'camera_stop')
    }
  }, [stream, videoPlaying, facing, gestureRuntimeRef, sharedVideoRef])

  useEffect(() => {
    const video = sharedVideoRef.current
    if (!video || !stream) {
      setVideoPlaying(false)
      setPlayBlocked(false)
      return
    }
    let active = true
    video.muted = true
    video.playsInline = true
    video.srcObject = stream
    void video.play().catch(() => {
      if (active) setPlayBlocked(true)
    })
    const syncResolution = () => {
      if (video.videoWidth && video.videoHeight) {
        setVideoResolution({ width: video.videoWidth, height: video.videoHeight })
      }
    }
    window.addEventListener('orientationchange', syncResolution)
    window.addEventListener('resize', syncResolution)
    return () => {
      active = false
      window.removeEventListener('orientationchange', syncResolution)
      window.removeEventListener('resize', syncResolution)
      video.srcObject = null
      setVideoResolution({ width: 0, height: 0 })
      setVideoPlaying(false)
      setPlayBlocked(false)
    }
  }, [stream, setPlayBlocked, setVideoPlaying, setVideoResolution, sharedVideoRef])


  useEffect(() => {
    const video = sharedVideoRef.current
    if (!expanded || !stream || !videoPlaying || !video) {
      latestHands.current = []
      setTelemetry(prev => ({
        ...INITIAL_TELEMETRY,
        renderFps: expanded && stream ? prev.renderFps : 0,
      }))
      return
    }

    const counts = new HandCounts()
    let lastReport = 0
    let latestBackend = 'worker · wasm/cpu'

    setTelemetry(prev => ({ ...prev, modelStatus: 'loading', backend: latestBackend }))

    const stop = startTracking(
      video,
      sample => {
        if (!settingsRef.current.tracking) return
        const hands = counts.read(sample.hands, sample.aspect)
        const now = performance.now() / 1000
        const nowMs = now * 1000
        if (overlayAspect.current !== sample.aspect) latestHands.current = []
        overlayAspect.current = sample.aspect
        // Smooth landmarks & stabilize hand identities BEFORE gesture classification so skeleton and anchors stay aligned.
        latestHands.current = updateOverlay(latestHands.current, hands, nowMs)
        const activeSmoothedHands = latestHands.current.filter(track => !track.lostAt).map(track => track.hand)
        const rpsActive = rpsActiveRef.current
        let isDrawing = false
        if (rpsActive) {
          // Hold back existing page-acting gestures while an RPS match is active.
          if (gestureRuntimeRef.current?.getActiveGesture() !== null) {
            gestureRuntimeRef.current?.cancel(nowMs, 'rps_game')
          }
        } else {
          gestureRuntimeRef.current?.observe(activeSmoothedHands, sample.aspect, nowMs)
          const rt = gestureRuntimeRef.current
          isDrawing = Boolean(
            rt &&
              (rt.getActiveGesture() !== null ||
                rt.pinch.getActiveAnchors().length > 0 ||
                rt.getElectricLinkRenderState(nowMs) !== null ||
                activeSmoothedHands.some(h => rt.isPointerHand(h))),
          )
        }
        handSampleListenerRef.current?.(activeSmoothedHands, nowMs, isDrawing)
        latestBackend = sample.backend
        if (now - lastReport >= 0.18) {
          lastReport = now
          const known = hands.flatMap(h => (h.count === null ? [] : [h.count]))
          const total = known.reduce((a, b) => a + b, 0)
          const totalFingers = hands.length
            ? known.length === hands.length ? String(total) : known.length ? `${total}+` : '?'
            : ''
          setTelemetry({
            modelStatus: 'ready',
            backend: latestBackend,
            inferenceFps: sample.fps,
            renderFps: renderFpsRef.current,
            latencyMs: sample.latencyMs,
            hands: hands.map(h => ({
              label: h.label,
              fingers: h.count,
              confidence: h.score,
              landmarks: h.p.length,
            })),
            totalLandmarks: hands.reduce((sum, h) => sum + h.p.length, 0),
            totalFingers,
            gesture: '',
            activeEffect: '',
          })
        }
      },
      (state, backend) => {
        if (backend) latestBackend = backend
        setTelemetry(prev => ({
          ...prev,
          modelStatus: state,
          backend: latestBackend,
          ...(state === 'error' ? { inferenceFps: 0, latencyMs: 0, hands: [], totalLandmarks: 0, totalFingers: '', gesture: '', activeEffect: '' } : {}),
        }))
      },
      () => !settingsRef.current.tracking,
    )

    return () => {
      stop()
      latestHands.current = []
    }
  }, [expanded, stream, videoPlaying, trackingAttempt, gestureRuntimeRef, latestHands, rpsActiveRef, handSampleListenerRef, setTelemetry, sharedVideoRef])

  useEffect(() => {
    const video = sharedVideoRef.current
    // The slots object lives as long as the provider; the canvases in it change as monitors mount.
    const slots = canvasSlotsRef.current
    if (!expanded || !stream || !videoPlaying || !video) {
      renderFpsRef.current = 0
      return
    }

    const clearCanvasEl = (el: HTMLCanvasElement | null) => {
      if (!el) return
      const c = el.getContext('2d')
      c?.setTransform(1, 0, 0, 1, 0, 0)
      c?.clearRect(0, 0, el.width, el.height)
    }

    let raf = 0
    let lastDraw = 0
    let lastFpsCheck = 0
    let frameCounter = 0
    let fpsStart = performance.now()
    // The shared source feeds a canvas. Browsers can mark source-element paints
    // as dropped even while fresh camera frames are being composited here.
    let cameraFrames = 0
    let frameCallback = 0
    const watchFrames = (_now: number, frame: VideoFrameCallbackMetadata) => {
      cameraFrames = frame.presentedFrames
      frameCallback = video.requestVideoFrameCallback(watchFrames)
    }
    if (typeof video.requestVideoFrameCallback === 'function') {
      frameCallback = video.requestVideoFrameCallback(watchFrames)
    }
    const sourceFrames = () => frameCallback ? cameraFrames : video.getVideoPlaybackQuality?.().totalVideoFrames
    let presented = sourceFrames()

    const draw = (ms: number) => {
      raf = requestAnimationFrame(draw)
      if (document.hidden || !video.videoHeight || ms - lastDraw < 30) return
      lastDraw = ms
      if (ms - fpsStart >= 1000) {
        const frames = sourceFrames()
        if (frames !== undefined && presented !== undefined) {
          setCameraFps(Math.round(1000 * Math.max(0, frames - presented) / (ms - fpsStart)))
        }
        presented = frames
        fpsStart = ms
      }
      frameCounter++
      if (!lastFpsCheck) lastFpsCheck = ms
      if (ms - lastFpsCheck >= 500) {
        const measured = Math.round((frameCounter * 1000) / (ms - lastFpsCheck))
        renderFpsRef.current = measured
        frameCounter = 0
        lastFpsCheck = ms
        if (!settingsRef.current.tracking) {
          setTelemetry(prev => ({ ...prev, renderFps: measured }))
        }
      }

      const { canvas: target, mode } = resolveCanvasTarget(canvasSlotsRef.current, {
        expanded: expandedRef.current,
        activeTab: activeTabRef.current,
      })
      if (lastDrawnCanvasRef.current && lastDrawnCanvasRef.current !== target) {
        clearCanvasEl(lastDrawnCanvasRef.current)
      }
      lastDrawnCanvasRef.current = target
      if (!target) return
      const ctx = target.getContext('2d')
      if (!ctx) return

      const maxEdge = mode === 'composite' ? 640 : 1920
      const dpr = window.devicePixelRatio || 1
      const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight),
        target.clientWidth * dpr / video.videoWidth, target.clientHeight * dpr / video.videoHeight)
      if (scale <= 0) return
      const width = Math.max(1, Math.round(video.videoWidth * scale))
      const height = Math.max(1, Math.round(video.videoHeight * scale))
      if (target.width !== width || target.height !== height) {
        target.width = width
        target.height = height
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, width, height)

      if (facingRef.current === 'user') {
        ctx.setTransform(-height, 0, 0, height, width, 0)
      } else {
        ctx.setTransform(height, 0, 0, height, 0, 0)
      }

      // One transform and one backing canvas keep the image and joints aligned.
      ctx.drawImage(video, 0, 0, video.videoWidth / video.videoHeight, 1)
      const rpsActive = rpsActiveRef.current
      if (!rpsActive) {
        gestureRuntimeRef.current?.tick(ms)
      }
      if (settingsRef.current.tracking && settingsRef.current.skeleton && Math.abs(video.videoWidth / video.videoHeight - overlayAspect.current) < .01) {
        for (const track of latestHands.current) {
          ctx.globalAlpha = opacityAt(track, ms)
          if (ctx.globalAlpha > 0) {
            const anchor = rpsActive ? null : gestureRuntimeRef.current?.getPinchAnchor(track.hand)?.position ?? null
            const isPtr = rpsActive || anchor ? false : Boolean(gestureRuntimeRef.current?.isPointerHand(track.hand))
            skeleton(ctx, track.hand, isPtr, anchor)
          }
        }
        if (!rpsActive) {
          const electric = gestureRuntimeRef.current?.getElectricLinkRenderState(ms)
          if (electric) {
            drawElectricLink(ctx, electric, ms)
          }
        }
        ctx.globalAlpha = 1
      }
    }

    raf = requestAnimationFrame(draw)
    return () => {
      if (frameCallback) video.cancelVideoFrameCallback(frameCallback)
      setCameraFps(null)
      cancelAnimationFrame(raf)
      renderFpsRef.current = 0
      clearCanvasEl(slots.composite)
      clearCanvasEl(slots.overlay)
      lastDrawnCanvasRef.current = null
    }
  }, [expanded, stream, videoPlaying, canvasSlotsRef, gestureRuntimeRef, lastDrawnCanvasRef, latestHands, rpsActiveRef, setCameraFps, setTelemetry, sharedVideoRef])
}
