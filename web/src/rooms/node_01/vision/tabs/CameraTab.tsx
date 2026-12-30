import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Camera, CameraOff, Hand, Maximize, Minimize, Pause, Play, Sparkles } from 'lucide-react'
import { drawElectricLink } from '../../../../camera/vision/electricDraw'
import { PipLoader } from '../../../../pip/svg/PipIcons'
import { useVision } from '../VisionContext'
import { RpsSignIcon, StudioHandsLayer } from './RpsOverlay'
import '../studio.css'

function drawDemoHand(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  pinchAmount: number,
  side: -1 | 1,
  showSkeleton: boolean,
) {
  const thumbTip = { x: cx + side * scale * (0.34 - pinchAmount * 0.24), y: cy - scale * (0.18 + pinchAmount * 0.14) }
  const indexTip = { x: cx + side * scale * (0.14 - pinchAmount * 0.04), y: cy - scale * (0.48 - pinchAmount * 0.16) }
  if (showSkeleton) {
    const wrist = { x: cx, y: cy + scale * 0.42 }
    const palm = { x: cx + side * scale * 0.06, y: cy + scale * 0.05 }
    const mid = { x: cx - side * scale * 0.06, y: cy - scale * 0.42 }
    const ring = { x: cx - side * scale * 0.2, y: cy - scale * 0.32 }
    const pinky = { x: cx - side * scale * 0.3, y: cy - scale * 0.18 }
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineWidth = 2
    ctx.strokeStyle = pinchAmount > 0.7 ? 'rgba(227, 207, 177, 0.22)' : 'rgba(227, 207, 177, 0.65)'
    ctx.beginPath()
    for (const tip of [mid, ring, pinky]) {
      ctx.moveTo(wrist.x, wrist.y)
      ctx.lineTo(palm.x, palm.y)
      ctx.lineTo(tip.x, tip.y)
    }
    ctx.stroke()
    ctx.strokeStyle = 'rgba(227, 207, 177, 0.85)'
    ctx.beginPath()
    ctx.moveTo(wrist.x, wrist.y)
    ctx.lineTo(thumbTip.x, thumbTip.y)
    ctx.moveTo(wrist.x, wrist.y)
    ctx.lineTo(palm.x, palm.y)
    ctx.lineTo(indexTip.x, indexTip.y)
    ctx.stroke()
    ctx.restore()
  }
  const anchor = { x: (thumbTip.x + indexTip.x) / 2, y: (thumbTip.y + indexTip.y) / 2 }
  if (pinchAmount > 0.7) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(anchor.x, anchor.y, 11, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(232, 93, 74, 0.9)'
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(anchor.x, anchor.y, 3.2, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.restore()
  }
  return anchor
}

export function HandCamera({ studio = false, native, onFullscreen, onLeave }: {
  studio?: boolean
  native?: boolean
  onFullscreen?: () => void
  onLeave?: () => void
}) {
  const { lang, t, webcam, registerCompositeCanvas, registerOverlayCanvas, telemetry, playBlocked, retryTracking, settings, toggleSetting, cameraFps, videoResolution, rpsOpen, setRpsOpen } = useVision()
  const register = studio ? registerOverlayCanvas : registerCompositeCanvas
  const previous = useRef<HTMLCanvasElement | null>(null)
  const demoCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const [demoMode, setDemoMode] = useState(false)
  const attach = useCallback((canvas: HTMLCanvasElement | null) => {
    register(canvas, previous.current)
    previous.current = canvas
  }, [register])
  const { state, start, stop } = webcam
  const live = state.status === 'live'
  const showDemo = studio && demoMode && !live

  useEffect(() => {
    if ((live || rpsOpen) && demoMode) setDemoMode(false)
  }, [live, rpsOpen, demoMode])

  useEffect(() => {
    if (!showDemo) return
    const canvas = demoCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let raf = 0
    const startAt = performance.now()
    const loop = (now: number) => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.max(320, Math.round(rect.width * dpr))
      const h = Math.max(200, Math.round(rect.height * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const vw = w / dpr
      const vh = h / dpr
      ctx.clearRect(0, 0, vw, vh)

      // Subtle spatial grid
      ctx.strokeStyle = 'rgba(180, 188, 168, 0.06)'
      ctx.lineWidth = 1
      const step = 44
      for (let x = step; x < vw; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, vh); ctx.stroke()
      }
      for (let y = step; y < vh; y += step) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(vw, y); ctx.stroke()
      }

      const tSec = ((now - startAt) / 1000) % 7
      const scale = Math.min(vw, vh) * 0.22
      const pinch = tSec < 1.2 ? 0.2 : 0.95
      const spread = tSec < 2.2
        ? 0.24 - (Math.max(0, tSec - 1.2) / 1.0) * 0.21
        : tSec < 5.6
          ? 0.03 + Math.min(1, (tSec - 2.2) / 1.6) * 0.24
          : 0.27
      const leftA = drawDemoHand(ctx, vw * (0.5 - spread), vh * 0.56, scale, pinch, 1, settings.skeleton)
      const rightA = drawDemoHand(ctx, vw * (0.5 + spread), vh * 0.56, scale, pinch, -1, settings.skeleton)

      if (tSec >= 2.1 && tSec < 6.1 && settings.tracking) {
        const contactAge = tSec - 2.1
        const fade = tSec > 5.4 ? Math.max(0, 1 - (tSec - 5.4) / 0.7) : 1
        const leftNorm = { x: leftA.x / vw, y: leftA.y / vh }
        const rightNorm = { x: rightA.x / vw, y: rightA.y / vh }
        const distNorm = Math.hypot(rightNorm.x - leftNorm.x, rightNorm.y - leftNorm.y)
        ctx.save()
        ctx.scale(vw, vh)
        drawElectricLink(ctx, {
          phase: tSec > 5.4 ? 'FADING' : 'LINKED',
          activeSince: startAt + 2100,
          left: leftNorm,
          right: rightNorm,
          midpoint: { x: (leftNorm.x + rightNorm.x) / 2, y: (leftNorm.y + rightNorm.y) / 2 },
          distance: distNorm,
          intensity: Math.max(0.25, Math.min(1, 1 - distNorm * 0.7)),
          burstProgress: Math.min(1, contactAge / 0.35),
          fadeAlpha: fade,
        }, now)
        ctx.restore()
      }

      raf = window.requestAnimationFrame(loop)
    }
    raf = window.requestAnimationFrame(loop)
    return () => window.cancelAnimationFrame(raf)
  }, [showDemo, settings.skeleton, settings.tracking])

  const message = state.status === 'error' ? t.camera.errors[state.errorKey]
    : state.status === 'requesting' ? t.camera.awaitingHint
    : live && playBlocked ? t.camera.playStream
    : live && telemetry.modelStatus === 'error' ? t.camera.trackingError : ''

  const vi = lang === 'vi'
  const cameraLabel = live ? (vi ? 'Tắt camera' : 'Stop camera') : (vi ? 'Bật camera' : 'Start camera')
  const cameraButton = <button type="button" className="hand-camera-button" disabled={state.status === 'requesting'}
    onClick={() => { if (live) stop(); else { setDemoMode(false); void start() } }}>
    {studio && (live ? <CameraOff /> : <Camera />)}{cameraLabel}
  </button>

  const statusText = live
    ? 'CAMERA LIVE'
    : showDemo
      ? (vi ? 'CHẾ ĐỘ DEMO' : 'DEMO PREVIEW')
      : state.status === 'requesting'
        ? 'CAMERA …'
        : 'CAMERA OFF'

  return <div className={`hand-camera${studio && rpsOpen ? ' is-rps' : ''}`}>
    <div className="hand-viewport">
      {live && <canvas ref={attach} aria-label={vi ? 'Camera và khung xương bàn tay' : 'Camera and hand skeletons'} />}
      {live && telemetry.modelStatus === 'loading' && (
        <div className="vision-model-status">
          <PipLoader size={28} label={t.camera.loadingModel} />
          <span aria-hidden="true">{t.camera.loadingModel}</span>
        </div>
      )}
      {live && telemetry.modelStatus === 'error' && (
        <div className="vision-model-status is-error" role="alert">
          <span>{t.camera.trackingError}</span>
          <button type="button" onClick={retryTracking}>{vi ? 'Thử lại' : 'Retry'}</button>
        </div>
      )}
      {showDemo && <canvas ref={demoCanvasRef} aria-label={vi ? 'Mô phỏng cử chỉ tay cục bộ' : 'Local synthetic gesture demo'} />}
      {!live && !showDemo && !rpsOpen && (
        <div className="vision-fallback-card" role="status">
          {message && <p>{message}</p>}
          {studio && (
            <button type="button" className="vision-demo-btn" onClick={() => setDemoMode(true)}>
              <Sparkles size={14} aria-hidden="true" />
              <span>{vi ? 'Chạy bản xem trước không cần camera' : 'Preview gesture demo without webcam'}</span>
            </button>
          )}
        </div>
      )}
    </div>
    {studio ? <>
      <header className="vision-header">
        <div className="vision-status">
          <button type="button" onClick={onLeave} aria-label={vi ? 'Về phòng lab' : 'Return to lab'} title={vi ? 'Về phòng lab' : 'Return to lab'}><ArrowLeft /></button>
          <span data-live={live || showDemo}>{statusText}</span>
        </div>
        <div className="vision-brand"><strong>&gt;_ softlab</strong><small>VISION · GESTURE · INTERACTION</small></div>
        <div className="vision-metrics" aria-label={vi ? 'Độ phân giải và FPS camera' : 'Camera resolution and FPS'}>
          <span>{live && videoResolution.width ? videoResolution.width + ' × ' + videoResolution.height : showDemo ? 'SYNTHETIC' : '— × —'}</span>
          <span>{live ? cameraFps ?? '—' : showDemo ? '60' : '—'} FPS</span>
        </div>
      </header>
      <StudioHandsLayer />
      {!rpsOpen && (
        <p className="vision-gesture-hints" aria-label={vi ? 'Gợi ý cử chỉ' : 'Gesture hints'}>
          {vi
            ? 'Ngón trỏ: Chỉ điểm · Chụm cái+trỏ: Neo · Chạm 2 neo: Tia điện'
            : 'Index: Pointer · Thumb+Index: Pinch · Touch anchors: Electric Link'}
        </p>
      )}
      <div className="vision-dock" role="group" aria-label={vi ? 'Điều khiển camera' : 'Camera controls'}>
        <button type="button" aria-pressed={settings.skeleton} onClick={() => toggleSetting('skeleton')}><Hand />{vi ? 'Khung xương' : 'Skeleton'}</button>
        <button type="button" aria-pressed={!settings.tracking} onClick={() => toggleSetting('tracking')}>
          {settings.tracking ? <Pause /> : <Play />}{settings.tracking ? (vi ? 'Tạm dừng' : 'Pause') : (vi ? 'Tiếp tục' : 'Resume')}
        </button>
        {cameraButton}
        <button
          type="button"
          className="vision-rps-btn"
          aria-pressed={rpsOpen}
          onClick={() => {
            if (!rpsOpen) setDemoMode(false)
            setRpsOpen(!rpsOpen)
          }}
        >
          <RpsSignIcon sign="scissors" size={14} />{vi ? 'Chơi với PIP' : 'Play with PIP'}
        </button>
        {!live && (
          <button type="button" aria-pressed={showDemo} onClick={() => setDemoMode(d => !d)}>
            <Sparkles />{vi ? 'Demo' : 'Demo'}
          </button>
        )}
        <button type="button" aria-pressed={native} onClick={onFullscreen}>
          {native ? <Minimize /> : <Maximize />}{vi ? 'Toàn màn hình' : 'Fullscreen'}
        </button>
      </div>
    </> : cameraButton}
  </div>
}
