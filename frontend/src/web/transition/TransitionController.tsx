import { usePublicControls, workspaceAvailable } from '../../shared/config/publicControls'
import { softlabCore } from '../../shared/core'
import { track } from '../../shared/analyticsEvents'
import { perfMark } from '../../shared/utils/perfMarks'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { SYSTEM_CONFIG } from '../../shared/config/system'
import { useI18n } from '../../shared/i18n'
import { DEFAULT_ROOM_ID, getRoom, type RoomId } from '../../room3d/registry'
import { canRenderRoom, preloadRoomResources, scheduleRoomPreload } from '../../room3d/roomLoader'
import type { ReconstructionProgressState } from '../../room3d/scene/RoomScene'
import { softlabSound } from '../terminal/sound'
import { TerminalWindow } from '../terminal/TerminalWindow'
import { computeRealConnectionProgress, getConnectionSequenceLines, type AssetStatus } from './ConnectionSequence'
import {
  isSceneMountedPhase,
  isTerminalVisiblePhase,
  isTransitionRunning,
  phaseAtElapsedMs,
  RECONSTRUCTION_TIMELINE_MS,
  retryNeedsReload,
  toReconstructionStage,
  type AssetProgress,
  type ReconstructionStage,
  type TransitionPhase,
} from '../../shared/transition'

interface TransitionControllerProps {
  /** The intro still covers the Terminal: it is drawn, but does not boot yet. */
  behindIntro: boolean
  onRenderRoom: (params: {
    roomId: RoomId
    loadAttempt: number
    revealStage: ReconstructionStage
    reconstructionRef: RefObject<ReconstructionProgressState>
    onSceneReady: () => void
    onSceneError: (msg: string) => void
    onAssetsProgress: (progress: AssetProgress) => void
    onExitToTerminal: () => void
  }) => React.ReactNode
}

export function TransitionController({ behindIntro, onRenderRoom }: TransitionControllerProps) {
  const { lang, t } = useI18n()

  const [phase, setPhase] = useState<TransitionPhase>('idle')
  const online = workspaceAvailable(usePublicControls())
  const [activeRoom, setActiveRoom] = useState<RoomId | null>(null)
  const [selectingRoom, setSelectingRoom] = useState(false)
  const [hasBooted, setHasBooted] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(SYSTEM_CONFIG.features.soundEnabledByDefault)
  const [chunkLoaded, setChunkLoaded] = useState(false)
  const [sceneReady, setSceneReady] = useState(false)
  const [sceneError, setSceneError] = useState<string | null>(null)
  // The room's .glb models: the loading screen stays until each has settled, or the wait times out.
  const [assets, setAssets] = useState<AssetProgress | null>(null)
  const [assetsTimedOut, setAssetsTimedOut] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [elapsedMs, setElapsedMs] = useState(0)

  const reconstructionRef = useRef<ReconstructionProgressState>({ stage: 'hidden', progress: 0 })
  const rafRef = useRef(0)
  const activeRoomRef = useRef<RoomId | null>(activeRoom)
  activeRoomRef.current = activeRoom
  const phaseRef = useRef<TransitionPhase>(phase)
  phaseRef.current = phase
  const chunkLoadedRef = useRef(chunkLoaded)
  chunkLoadedRef.current = chunkLoaded
  const sceneReadyRef = useRef(sceneReady)
  sceneReadyRef.current = sceneReady
  const sceneErrorRef = useRef(sceneError)
  sceneErrorRef.current = sceneError
  const assetsReady = assetsTimedOut || (assets !== null && assets.settled >= assets.total)
  // The reconstruction starts when the first frame is in and the models are in place: never with
  // the room half-furnished, so nothing pops in once the wireframe has drawn it.
  const roomReady = sceneReady && assetsReady
  const roomReadyRef = useRef(roomReady)
  roomReadyRef.current = roomReady

  const prefersReduced = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  )

  // DevTools Timings: where each entry spends its time (see utils/perfMarks).
  useEffect(() => {
    if (activeRoom) perfMark(`phase ${phase}`)
  }, [phase, activeRoom])
  useEffect(() => {
    if (roomReady) perfMark('room-ready')
  }, [roomReady])

  const attemptAt = useRef(0)
  const enteredAt = useRef(0)
  useEffect(() => {
    if (phase === 'completed' && activeRoom && !enteredAt.current) {
      enteredAt.current=performance.now()
      track('transition_completed',activeRoom,enteredAt.current-attemptAt.current)
      track('room_entered',activeRoom)
      softlabCore.events.emit('room.enter', 'room', { roomId: activeRoom, attempt: loadAttempt }, { dedupeKey: `room.enter:${activeRoom}:${loadAttempt}` })
    }
    if (phase === 'failed' && activeRoom) {
      track('transition_failed',activeRoom)
      track('room_load_failed')
    }
    // Fires on phase changes only: loadAttempt is read for the event, and a retry must not re-report a failure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[phase,activeRoom])
  const stopTimeline = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = 0
    }
  }, [])

  const resetTransitionState = useCallback(() => {
    stopTimeline()
    setElapsedMs(0)
    setChunkLoaded(false)
    setSceneReady(false)
    setSceneError(null)
    setAssets(null)
    setAssetsTimedOut(false)
    reconstructionRef.current = { stage: 'hidden', progress: 0 }
  }, [stopTimeline])

  useEffect(() => {
    return () => {
      stopTimeline()
      softlabSound.stopAll()
    }
  }, [stopTimeline])

  const handleToggleSound = useCallback(() => {
    setSoundEnabled(prev => {
      const next = !prev
      softlabSound.setEnabled(next)
      return next
    })
  }, [])

  const handleBootComplete = useCallback(() => {
    track('terminal_ready')
    softlabCore.events.emit('system.ready', 'system', { version: SYSTEM_CONFIG.version, mode: 'local' }, { dedupeKey: 'system.ready', dedupeWindowMs: 60_000 })
    setHasBooted(true)
  }, [])

  // Once the Terminal is up and idle, the lab's code loads in the background: 'join lab' then starts from memory.
  useEffect(() => {
    if (!hasBooted || !online || phase !== 'idle') return
    return scheduleRoomPreload(DEFAULT_ROOM_ID)
  }, [hasBooted, online, phase])

  const handleOpenSelector = useCallback(() => {
    if (phaseRef.current === 'idle') {
      track('room_selector_open')
      setSelectingRoom(true)
    }
  }, [])

  const handleCloseSelector = useCallback(() => {
    setSelectingRoom(false)
  }, [])

  const handleSceneReady = useCallback(() => {
    perfMark('first-frame')
    setSceneReady(true)
  }, [])

  const handleAssetsProgress = useCallback((progress: AssetProgress) => {
    setAssets(prev =>
      prev &&
      prev.total === progress.total &&
      prev.settled === progress.settled &&
      prev.failed === progress.failed &&
      prev.current === progress.current
        ? prev
        : { ...progress },
    )
  }, [])

  const handleSceneError = useCallback((msg: string) => {
    stopTimeline()
    softlabSound.stopAll()
    setSceneError(msg)
    setPhase('failed')
  }, [stopTimeline])

  const preloadRoom = useCallback((roomId: RoomId) => {
    track('room_enter_requested',roomId)
    track('transition_started',roomId)
    attemptAt.current=performance.now()
    enteredAt.current=0
    void preloadRoomResources(roomId)
      .then(() => {
        perfMark('chunk-ready')
        setChunkLoaded(true)
      })
      .catch(err => {
        handleSceneError(err instanceof Error ? err.message : t.terminal.loadErrorHint)
      })
  }, [handleSceneError, t.terminal.loadErrorHint])

  const startRoomEntry = useCallback(
    (roomId: RoomId) => {
      if (!online || isTransitionRunning(phaseRef.current) || !canRenderRoom(roomId)) return
      perfMark('join')
      setHasBooted(true)
      setSelectingRoom(false)
      setActiveRoom(roomId)
      resetTransitionState()
      preloadRoom(roomId)

      if (prefersReduced || !SYSTEM_CONFIG.features.spatialReconstruction) {
        reconstructionRef.current = { stage: 'lighting', progress: 1 }
        setPhase('lighting')
        return
      }

      setPhase('connecting')
    },
    [online, prefersReduced, resetTransitionState, preloadRoom],
  )

  const handleCancelEnter = useCallback(() => {
    resetTransitionState()
    softlabSound.stopAll()
    setActiveRoom(null)
    setPhase('idle')
  }, [resetTransitionState])

  const handleRetryEnter = useCallback(() => {
    const room = activeRoomRef.current
    if (!online || !room || !canRenderRoom(room)) return
    if (retryNeedsReload(loadAttempt, sceneErrorRef.current)) {
      window.location.reload()
      return
    }
    resetTransitionState()
    setLoadAttempt(n => n + 1)
    preloadRoom(room)
    if (prefersReduced || !SYSTEM_CONFIG.features.spatialReconstruction) {
      reconstructionRef.current = { stage: 'lighting', progress: 1 }
      setPhase('lighting')
    } else {
      setPhase('connecting')
    }
  }, [online, loadAttempt, resetTransitionState, preloadRoom, prefersReduced])

  const handleExitToTerminal = useCallback(() => {
    const exitingRoom = activeRoomRef.current
    if (enteredAt.current && exitingRoom) track('room_exited',exitingRoom,performance.now()-enteredAt.current)
    if (exitingRoom) {
      softlabCore.events.emit('room.exit', 'room', { roomId: exitingRoom }, { dedupeKey: `room.exit:${exitingRoom}` })
      softlabCore.lifecycle.disposeScope(`room:${exitingRoom}`)
    }
    enteredAt.current=0
    resetTransitionState()
    softlabSound.stopAll()
    setActiveRoom(null)
    setSelectingRoom(false)
    setPhase('idle')
  }, [resetTransitionState])

  useEffect(() => {
    if (activeRoom && !online) handleExitToTerminal()
  }, [activeRoom, online, handleExitToTerminal])

  const timelineArmed = Boolean(activeRoom) && isTransitionRunning(phase) && !prefersReduced

  // Unified rAF driver: connecting -> wireframe -> materials -> lighting -> completed.
  // Crucially depends on `timelineArmed` (not `phase === 'connecting'`) so phase
  // transitions do not cancel the active animation loop mid-reconstruction.
  useEffect(() => {
    if (!activeRoom || !timelineArmed) return

    softlabSound.playConnect()

    let prevNow = performance.now()
    let effectiveElapsed = 0
    let lastUiSyncMs = -1
    let lastStageAudio: TransitionPhase = 'connecting'

    const step = (now: number) => {
      if (!activeRoomRef.current || sceneErrorRef.current) {
        rafRef.current = 0
        return
      }

      // Clamp frame delta so slow WebGL shader compilation never skips entire phases.
      const dt = Math.min(48, Math.max(0, now - prevNow))
      prevNow = now

      if (!roomReadyRef.current) {
        effectiveElapsed = Math.min(effectiveElapsed + dt, RECONSTRUCTION_TIMELINE_MS.connectingEnd - 1)
      } else {
        if (effectiveElapsed < RECONSTRUCTION_TIMELINE_MS.connectingEnd) {
          effectiveElapsed = RECONSTRUCTION_TIMELINE_MS.connectingEnd
        } else {
          effectiveElapsed += dt
        }
      }

      const targetPhase = phaseAtElapsedMs(effectiveElapsed)

      if (targetPhase === 'wireframe') {
        const u =
          (effectiveElapsed - RECONSTRUCTION_TIMELINE_MS.connectingEnd) /
          (RECONSTRUCTION_TIMELINE_MS.wireframeEnd - RECONSTRUCTION_TIMELINE_MS.connectingEnd)
        reconstructionRef.current = { stage: 'wireframe', progress: Math.max(0, Math.min(1, u)) }
      } else if (targetPhase === 'materials') {
        const u =
          (effectiveElapsed - RECONSTRUCTION_TIMELINE_MS.wireframeEnd) /
          (RECONSTRUCTION_TIMELINE_MS.materialsEnd - RECONSTRUCTION_TIMELINE_MS.wireframeEnd)
        reconstructionRef.current = { stage: 'materials', progress: Math.max(0, Math.min(1, u)) }
      } else if (targetPhase === 'lighting') {
        const u =
          (effectiveElapsed - RECONSTRUCTION_TIMELINE_MS.materialsEnd) /
          (RECONSTRUCTION_TIMELINE_MS.lightingEnd - RECONSTRUCTION_TIMELINE_MS.materialsEnd)
        reconstructionRef.current = { stage: 'lighting', progress: Math.max(0, Math.min(1, u)) }
      } else if (targetPhase === 'completed') {
        reconstructionRef.current = { stage: 'active', progress: 1 }
        setPhase('completed')
        rafRef.current = 0
        return
      } else {
        reconstructionRef.current = { stage: 'hidden', progress: 0 }
      }

      if (phaseRef.current !== targetPhase) {
        setPhase(targetPhase)
        if (targetPhase !== lastStageAudio) {
          lastStageAudio = targetPhase
          if (targetPhase === 'wireframe') softlabSound.playStageCue(440)
          else if (targetPhase === 'materials') softlabSound.playStageCue(523.25)
          else if (targetPhase === 'lighting') softlabSound.playRoomReveal()
        }
      }

      // Throttle React progress/text updates to ~15Hz while WebGL sweep updates at full 60fps via ref.
      if (now - lastUiSyncMs > 66 || phaseRef.current !== targetPhase) {
        lastUiSyncMs = now
        setElapsedMs(effectiveElapsed)
      }

      rafRef.current = window.requestAnimationFrame(step)
    }

    rafRef.current = window.requestAnimationFrame(step)
    return () => stopTimeline()
  }, [activeRoom, loadAttempt, timelineArmed, stopTimeline])

  // Reduced motion: no timeline, reveal shortly once the scene is ready.
  useEffect(() => {
    if (!prefersReduced || phase !== 'lighting' || !roomReady || sceneError) return
    const id = window.setTimeout(() => {
      reconstructionRef.current = { stage: 'active', progress: 1 }
      setPhase('completed')
    }, RECONSTRUCTION_TIMELINE_MS.reducedMotionReveal)
    return () => window.clearTimeout(id)
  }, [prefersReduced, phase, roomReady, sceneError])

  // Models that take too long do not hold the room back: after assetWaitTimeout from the first
  // frame the reconstruction starts, and the rest go on loading and swap in as they arrive.
  const running = isTransitionRunning(phase)
  useEffect(() => {
    if (!running || !sceneReady || assetsReady || sceneError) return
    const timer = window.setTimeout(() => {
      console.warn('[GLB Load] still loading after the wait: the room opens and they swap in as they arrive')
      setAssetsTimedOut(true)
    }, RECONSTRUCTION_TIMELINE_MS.assetWaitTimeout)
    return () => window.clearTimeout(timer)
    // On `running`, not `phase`: the wait spans one entry, whatever the phase does meanwhile.
  }, [running, sceneReady, assetsReady, sceneError])

  // Safety recovery: if animation stalls despite scene readiness, safely reveal Workspace;
  // if the room's code or its first frame never comes, surface a real error with Retry/Return.
  // The two waits are separate, so a slow download never eats into the time WebGL gets to start.
  useEffect(() => {
    if (!isTransitionRunning(phase) || sceneError) return
    if (!sceneReady) {
      const timer = window.setTimeout(() => {
        handleSceneError(t.terminal.loadErrorHint)
      }, chunkLoaded ? RECONSTRUCTION_TIMELINE_MS.sceneTimeout : RECONSTRUCTION_TIMELINE_MS.chunkTimeout)
      return () => window.clearTimeout(timer)
    }
    // Waiting on the models has a timer of its own; the stall clock starts with the reconstruction.
    if (!assetsReady) return
    const recoveryTimer = window.setTimeout(() => {
      stopTimeline()
      reconstructionRef.current = { stage: 'active', progress: 1 }
      setPhase('completed')
    }, RECONSTRUCTION_TIMELINE_MS.animationStallTimeout)
    return () => window.clearTimeout(recoveryTimer)
  }, [phase, chunkLoaded, sceneReady, assetsReady, sceneError, handleSceneError, stopTimeline, t.terminal.loadErrorHint])

  const showRoom = canRenderRoom(activeRoom) && isSceneMountedPhase(phase)
  const showTerminal =
    phase !== 'completed' &&
    (isTerminalVisiblePhase(phase) ||
      (phase === 'wireframe' && elapsedMs < RECONSTRUCTION_TIMELINE_MS.connectingEnd + 280))
  const revealStage = toReconstructionStage(phase)

  const assetStatus = useMemo<AssetStatus | null>(
    () => (assets ? { ...assets, ready: assetsReady, timedOut: assetsTimedOut } : null),
    [assets, assetsReady, assetsTimedOut],
  )

  const connectionLines = useMemo(() => {
    if (!activeRoom || !isTransitionRunning(phase)) return []
    const room = getRoom(activeRoom)
    return getConnectionSequenceLines(room, lang, chunkLoaded, sceneReady, phase, elapsedMs, assetStatus)
  }, [activeRoom, phase, lang, chunkLoaded, sceneReady, elapsedMs, assetStatus])

  const connectionProgress = useMemo(() => {
    if (!isTransitionRunning(phase)) return 0
    return computeRealConnectionProgress({ phase, chunkLoaded, sceneReady, elapsedMs, assets: assetStatus })
  }, [phase, chunkLoaded, sceneReady, elapsedMs, assetStatus])

  const connectionDetail =
    assetStatus && phase === 'connecting' && sceneReady
      ? `${Math.min(assetStatus.settled, assetStatus.total)}/${assetStatus.total} ${lang === 'vi' ? 'mô hình' : 'models'}`
      : undefined

  const statusText = useMemo(() => {
    if (phase === 'wireframe') return t.terminal.reconstructing
    if (phase === 'materials') return t.terminal.mapping
    if (phase === 'lighting') return t.terminal.calibrating
    return t.terminal.connecting
  }, [phase, t])

  const transitioning = isTransitionRunning(phase)
  const isDissolving = phase === 'wireframe' || phase === 'materials' || phase === 'lighting'

  return (
    <div className="app-stage">
      {showRoom &&
        activeRoom &&
        onRenderRoom({
          roomId: activeRoom,
          loadAttempt,
          revealStage,
          reconstructionRef,
          onSceneReady: handleSceneReady,
          onSceneError: handleSceneError,
          onAssetsProgress: handleAssetsProgress,
          onExitToTerminal: handleExitToTerminal,
        })}

      {showTerminal && (
        <TerminalWindow
          phase={phase}
          selectingRoom={selectingRoom}
          behindIntro={behindIntro}
          alreadyBooted={hasBooted}
          soundEnabled={soundEnabled}
          connectionLines={connectionLines}
          connectionProgress={connectionProgress}
          connectionDetail={connectionDetail}
          sceneError={sceneError}
          onBootComplete={handleBootComplete}
          onToggleSound={handleToggleSound}
          onOpenSelector={handleOpenSelector}
          onCloseSelector={handleCloseSelector}
          onSelectRoom={startRoomEntry}
          onCancelEnter={handleCancelEnter}
          onRetryEnter={handleRetryEnter}
        />
      )}

      {transitioning && (
        <div className="reconstruction-hud" aria-live="polite">
          {isDissolving && (
            <span className="reconstruction-stage-pill">
              <span className="status-dot" aria-hidden="true" />
              <span>{statusText}</span>
              <span className="reconstruction-pct">{connectionProgress}%</span>
            </span>
          )}
        </div>
      )}
    </div>
  )
}
