import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../i18n'
import { createNeutralPose } from './animation/pose'
const PipDashboard = lazy(() => import('./dashboard/PipDashboard').then(m => ({ default: m.PipDashboard })))
import { FloatingDialogue } from './FloatingDialogue'
import { usePip } from './PipContext'
import { SpatialDebugOverlay } from './spatial/SpatialDebugOverlay'
import { measureTerminalEnvironment, type TerminalSpatialMap } from './spatial/terminalEnvironment'
import { PipCharacterSvg } from './svg/PipCharacterSvg'
import type { PipPose } from './types'
import './pip.css'
import { loadIntentModel } from './tutor/intentClassifier'

/** Start fetching the intent model as soon as the user interacts with PIP. */
const warmIntentModel = () => { loadIntentModel().catch(() => {}) }

interface StageRect {
  left: number
  top: number
  width: number
  height: number
}

/**
 * PIP Living Terminal Creature.
 *
 * Philosophy: "The Terminal is PIP's home."
 * - Zero fixed widget card, zero border/shadow box, zero permanent toolbar, zero status badge.
 * - Single PIP instance anchored directly to `.terminal-window` via DOM geometry & ResizeObserver.
 * - Preserves #terminal-cmd focus on interaction (`onMouseDown preventDefault`).
 * - Pauses automatically when browser tab is hidden.
 */
export function PipCompanion() {
  const { lang } = useI18n()
  const {
    visible,
    paused,
    reducedMotion,
    dashboardOpen,
    spatialDebugOverlay,
    theme,
    currentAnimation,
    currentExpression,
    internalState,
    charging,
    mood,
    snapshot,
    speechBubble,
    machine,
    movement,
    playAnimation,
    showPip,
    hidePip,
    wakePip,
    goHome,
    exploreTerminal,
    dismissSpeech,
    setDashboardOpen,
    setSpatialDebugOverlay,
    registerSpatialMap,
    handlePetClick,
    handleHoverPip,
    handleHeadPat,
    requestRest,
    playHideAndSeek,
    acceptSuggestion,
    followMode,
    callPipToPoint,
  } = usePip()

  const patTrackerRef = useRef<{ lastX: number; dir: number; reversals: number; lastPatAt: number }>({
    lastX: 0,
    dir: 0,
    reversals: 0,
    lastPatAt: 0,
  })

  const [stageRect, setStageRect] = useState<StageRect | null>(null)
  const [spatialMap, setSpatialMap] = useState<TerminalSpatialMap | null>(null)
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null)
  const [batteryPeek, setBatteryPeek] = useState(false)
  const batteryPeekTimerRef = useRef<number | null>(null)
  const [fps, setFps] = useState(60)
  const [frame, setFrame] = useState<{ pose: PipPose; timeSec: number; motion: ReturnType<typeof movement.getSnapshot> }>(() => ({
    pose: createNeutralPose(),
    timeSec: 0,
    motion: movement.getSnapshot(),
  }))

  const spatialMapRef = useRef<TerminalSpatialMap | null>(null)
  spatialMapRef.current = spatialMap
  const stageRectRef = useRef<StageRect | null>(null)
  stageRectRef.current = stageRect
  const lastPointerRef = useRef<{ x: number; y: number; t: number }>({ x: 0, y: 0, t: 0 })

  // Observe active terminal host (Room 01 PIP Terminal dialog when open, otherwise Root `.terminal-window`)
  useEffect(() => {
    let ro: ResizeObserver | null = null
    let observedEl: HTMLElement | null = null

    const syncGeometry = () => {
      const modalHost = document.querySelector<HTMLElement>('[data-pip-terminal-host="true"]')
      const openDialog = modalHost?.closest<HTMLElement>('dialog[open]') ?? null
      const rootHost = document.querySelector<HTMLElement>('.terminal-window')
      const el = openDialog && modalHost
        ? modalHost
        : rootHost && rootHost.getAttribute('aria-hidden') !== 'true'
          ? rootHost
          : null

      if (!el) {
        if (observedEl) {
          ro?.disconnect()
          observedEl = null
        }
        setPortalTarget(null)
        setStageRect(null)
        setSpatialMap(null)
        registerSpatialMap(null)
        return
      }

      if (el !== observedEl) {
        ro?.disconnect()
        observedEl = el
        ro = new ResizeObserver(() => syncGeometry())
        ro.observe(el)
      }

      const r = el.getBoundingClientRect()
      if (r.width <= 0 || r.height <= 0) return

      setPortalTarget(openDialog)
      setStageRect({ left: r.left, top: r.top, width: r.width, height: r.height })
      const map = measureTerminalEnvironment(el)
      setSpatialMap(map)
      registerSpatialMap(map)
    }

    syncGeometry()
    const mo = new MutationObserver(() => syncGeometry())
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'aria-hidden', 'open', 'data-pip-terminal-host'],
    })
    window.addEventListener('resize', syncGeometry, { passive: true })
    window.addEventListener('scroll', syncGeometry, { passive: true, capture: true })

    return () => {
      ro?.disconnect()
      mo.disconnect()
      window.removeEventListener('resize', syncGeometry)
      window.removeEventListener('scroll', syncGeometry, true)
    }
  }, [registerSpatialMap])

  // Close context menu on outside click / Esc
  useEffect(() => {
    if (!contextMenu) return
    const close = () => setContextMenu(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [contextMenu])

  // Track pointer gaze & playful cursor dodge when pointer rushes too close
  useEffect(() => {
    if (!visible || reducedMotion) return
    let lastFollow = -Infinity
    const onPointerMove = (e: PointerEvent) => {
      const rect = stageRectRef.current
      const map = spatialMapRef.current
      if (!rect) return

      const localX = e.clientX - rect.left
      const localY = e.clientY - rect.top
      const curMotion = movement.getSnapshot()
      machine.setGaze((localX - curMotion.x) / 220, (localY - curMotion.y) / 180)

      const now = performance.now()
      if (followMode && !paused && !movement.isMoving() && now - lastFollow > 1400) {
        lastFollow = now
        callPipToPoint(localX, localY)
        return
      }
      const dt = Math.max(16, now - lastPointerRef.current.t)
      const speed = Math.hypot(e.clientX - lastPointerRef.current.x, e.clientY - lastPointerRef.current.y) / dt
      lastPointerRef.current = { x: e.clientX, y: e.clientY, t: now }

      // Playful dodge only when pointer rushes briskly near PIP (not while gently patting PIP's head)
      const isHoveringHead = Math.abs(localX - curMotion.x) < 26 && localY >= curMotion.y - 30 && localY <= curMotion.y + 4
      if (map && speed > 1.15 && !isHoveringHead) {
        const dodge = movement.tryDodgePointer(localX, localY, map, reducedMotion)
        if (dodge.dodged && dodge.animationHint) {
          playAnimation(dodge.animationHint)
        }
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return
      const rect = stageRectRef.current
      if (!rect) return
      const curMotion = movement.getSnapshot()
      machine.setGaze((e.clientX - rect.left - curMotion.x) / 220, (e.clientY - rect.top - curMotion.y) / 180)
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
    }
  }, [visible, reducedMotion, machine, movement, playAnimation, followMode, paused, callPipToPoint])

  const inTerminal = Boolean(stageRect && spatialMap)

  // Unified 60fps spring + spatial locomotion loop — pauses completely when Terminal is closed or tab hidden.
  useEffect(() => {
    if (!visible || !inTerminal) return
    let rafId = 0
    let lastNow = performance.now()
    let frameCount = 0
    let fpsWindowStart = lastNow

    const tick = (now: number) => {
      if (document.visibilityState === 'hidden') {
        lastNow = now
        rafId = window.requestAnimationFrame(tick)
        return
      }

      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000))
      lastNow = now

      const map = spatialMapRef.current
      let motionSnap = movement.getSnapshot()
      if (map && !paused) {
        const stepped = movement.step(dtSec, map, reducedMotion)
        motionSnap = stepped.snapshot
        if (stepped.animationEvent) {
          machine.play(stepped.animationEvent, true)
        }
      }

      const pose = machine.step(dtSec)
      setFrame({ pose, timeSec: machine.getTotalTimeSec(), motion: motionSnap })

      frameCount += 1
      if (now - fpsWindowStart >= 1000) {
        setFps(Math.round((frameCount * 1000) / (now - fpsWindowStart)))
        frameCount = 0
        fpsWindowStart = now
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [visible, inTerminal, paused, reducedMotion, machine, movement])

  const handleConfirmSpeechCommand = (cmd: string) => {
    dismissSpeech()
    // Reuse PipContext's registered Terminal command runner cleanly
    acceptSuggestion(cmd)
  }

  const spriteSize = spatialMap?.isCompact ? 46 : 56

  const content = (
    <>
      {visible && inTerminal && stageRect && spatialMap && (
        <div
          className={`pip-living-stage pip-theme-${theme}`}
          style={{
            left: `${stageRect.left}px`,
            top: `${stageRect.top}px`,
            width: `${stageRect.width}px`,
            height: `${stageRect.height}px`,
          }}
        >
          {/* Optional developer-only Spatial Debug Overlay (off by default) */}
          {spatialDebugOverlay && (
            <SpatialDebugOverlay
              map={spatialMap}
              motion={frame.motion}
              animation={currentAnimation}
              snapshot={snapshot}
              fps={fps}
            />
          )}

          {/* Free-roaming pure-SVG PIP creature (no card, no border, no fixed toolbar) */}
          <button
            type="button"
            className={`pip-creature ${frame.motion.behindFrame ? 'is-behind' : ''}`}
            data-mood={mood.mood}
            style={{
              transform: `translate3d(${frame.motion.x}px, ${frame.motion.y}px, 0) translate(-50%, -50%) rotate(${frame.motion.wallTiltDeg}deg) scaleX(${frame.motion.facing})`,
            }}
            onMouseDown={e => e.preventDefault()}
            onPointerEnter={() => { warmIntentModel(); handleHoverPip() }}
            onPointerMove={e => {
              // Gentle head-patting detection via back-and-forth mouse strokes over PIP's top half
              const rect = e.currentTarget.getBoundingClientRect()
              if (e.clientY - rect.top > rect.height * 0.55) return
              const tr = patTrackerRef.current
              const dx = e.clientX - tr.lastX
              if (Math.abs(dx) >= 4) {
                const nextDir = dx > 0 ? 1 : -1
                if (tr.dir !== 0 && nextDir !== tr.dir) {
                  tr.reversals += 1
                  const now = Date.now()
                  if (tr.reversals >= 3 && now - tr.lastPatAt > 2500) {
                    tr.reversals = 0
                    tr.lastPatAt = now
                    handleHeadPat(lang)
                  }
                }
                tr.dir = nextDir
                tr.lastX = e.clientX
              }
            }}
            onClick={() => {
              warmIntentModel()
              handlePetClick()
              setBatteryPeek(true)
              if (batteryPeekTimerRef.current) window.clearTimeout(batteryPeekTimerRef.current)
              batteryPeekTimerRef.current = window.setTimeout(() => {
                setBatteryPeek(false)
                batteryPeekTimerRef.current = null
              }, 4200)
            }}
            onContextMenu={e => {
              e.preventDefault()
              setContextMenu({ x: frame.motion.x, y: frame.motion.y })
            }}
            aria-label={
              lang === 'vi'
                ? 'PIP đang sống trong Terminal. Nhấn để tương tác, chuột phải để mở menu.'
                : 'PIP living in Terminal. Click to interact, right-click for menu.'
            }
          >
            <PipCharacterSvg
              expression={currentAnimation === 'sleep' ? 'sleeping' : currentExpression}
              mood={mood.mood}
              pose={frame.pose}
              timeSec={frame.timeSec}
              theme={theme}
              reducedMotion={reducedMotion}
              size={spriteSize}
            />
          </button>

          {/* Tiny battery indicator above 2D PIP (same energy source; shown on click, charging, or < 20%) */}
          {(() => {
            const pct = Math.round(internalState.energy * 100)
            const isCharging = charging || currentAnimation === 'sleep'
            const isLow = pct < 20
            if (!batteryPeek && !isCharging && !isLow) return null
            return (
              <div
                className={`pip-battery-pill is-2d${isCharging ? ' is-charging' : ''}${isLow ? ' is-low' : ''}`}
                style={{ left: `${frame.motion.x}px`, top: `${frame.motion.y - spriteSize * 0.56}px` }}
                aria-label={`PIP battery ${pct}%`}
              >
                <span className="pip-battery-shell" aria-hidden="true">
                  <span className="pip-battery-fill" style={{ width: `${pct}%` }} />
                </span>
                <span className="pip-battery-pct">{isCharging ? '⚡' : ''}{pct}%</span>
              </div>
            )
          })()}

          {/* Minimal Floating Speech Bubble near PIP (only when speaking) */}
          {speechBubble && (
            <FloatingDialogue
              bubble={speechBubble}
              pipX={frame.motion.x}
              pipY={frame.motion.y}
              containerWidth={spatialMap.width}
              stageLeft={stageRect.left}
              stageTop={stageRect.top}
              spriteSize={spriteSize}
              noGoZones={spatialMap.noGoZones}
              onRunCommand={handleConfirmSpeechCommand}
              onClose={dismissSpeech}
            />
          )}

          {/* On-demand minimal context menu (right-click PIP) */}
          {contextMenu && (
            <div
              className="pip-context-menu"
              style={{
                left: `${Math.min(spatialMap.width - 140, Math.max(8, contextMenu.x))}px`,
                top: `${Math.min(spatialMap.height - 150, Math.max(8, contextMenu.y + 18))}px`,
              }}
              onPointerDown={e => e.stopPropagation()}
            >
              <button type="button" onClick={() => { setContextMenu(null); goHome() }}>
                {lang === 'vi' ? 'Về nóc Terminal' : 'Go home'}
              </button>
              <button type="button" onClick={() => { setContextMenu(null); exploreTerminal() }}>
                {lang === 'vi' ? 'Khám phá Terminal' : 'Explore'}
              </button>
              <button type="button" onClick={() => { setContextMenu(null); playHideAndSeek() }}>
                {lang === 'vi' ? 'Chơi trốn tìm' : 'Hide & Seek'}
              </button>
              <button type="button" onClick={() => { setContextMenu(null); currentAnimation === 'sleep' ? wakePip() : requestRest() }}>
                {currentAnimation === 'sleep' ? (lang === 'vi' ? 'Đánh thức' : 'Wake up') : (lang === 'vi' ? 'Nghỉ ngơi' : 'Rest / Sleep')}
              </button>
              <button type="button" onClick={() => { setContextMenu(null); setSpatialDebugOverlay(!spatialDebugOverlay) }}>
                {spatialDebugOverlay ? (lang === 'vi' ? 'Tắt Spatial Debug' : 'Hide Spatial Debug') : (lang === 'vi' ? 'Bật Spatial Debug' : 'Spatial Debug')}
              </button>
              <button type="button" onClick={() => { setContextMenu(null); setDashboardOpen(true) }}>
                {lang === 'vi' ? 'Mở ML Dashboard' : 'ML Dashboard'}
              </button>
              <button type="button" onClick={() => { setContextMenu(null); hidePip() }}>
                {lang === 'vi' ? 'Ẩn PIP' : 'Hide PIP'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* When explicitly hidden via `pip hide`, allow gentle one-click peek restore only inside Terminal */}
      {!visible && inTerminal && stageRect && (
        <button
          type="button"
          className="pip-hidden-peek"
          style={{
            left: `${stageRect.left + stageRect.width - 36}px`,
            top: `${stageRect.top - 12}px`,
          }}
          onMouseDown={e => e.preventDefault()}
          onClick={() => { warmIntentModel(); showPip() }}
          title={lang === 'vi' ? 'Gọi PIP quay lại (pip show)' : 'Call PIP back (pip show)'}
          aria-label={lang === 'vi' ? 'Gọi PIP quay lại' : 'Call PIP back'}
        />
      )}

      {dashboardOpen && (
        <Suspense fallback={null}>
          <PipDashboard open={dashboardOpen} onClose={() => setDashboardOpen(false)} />
        </Suspense>
      )}
    </>
  )

  return portalTarget ? createPortal(content, portalTarget) : content
}
