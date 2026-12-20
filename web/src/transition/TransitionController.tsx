import { usePublicControls, workspaceAvailable } from '../config/publicControls'
import { softlabCore } from '../core'
import { track } from '../analytics/events'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { SYSTEM_CONFIG } from '../config/system'
import { useI18n } from '../i18n'
import { getRoom, type RoomId } from '../rooms/registry'
import { canRenderRoom, preloadRoomResources } from '../rooms/roomLoader'
import type { ReconstructionProgressState } from '../scene/RoomScene'
import { softlabSound } from '../terminal/sound'
import { TerminalWindow } from '../terminal/TerminalWindow'
import { computeRealConnectionProgress, getConnectionSequenceLines } from './ConnectionSequence'
import {
  isSceneMountedPhase,
  isTerminalVisiblePhase,
  isTransitionRunning,
  phaseAtElapsedMs,
  RECONSTRUCTION_TIMELINE_MS,
  toReconstructionStage,
  type ReconstructionStage,
  type TransitionPhase,
} from './types'

interface TransitionControllerProps {
  onRenderRoom: (params: {
    roomId: RoomId
    loadAttempt: number
    revealStage: ReconstructionStage
    reconstructionRef: RefObject<ReconstructionProgressState>
    onSceneReady: () => void
    onSceneError: (msg: string) => void
    onExitToTerminal: () => void
  }) => React.ReactNode
}

export function TransitionController({ onRenderRoom }: TransitionControllerProps) {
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

  const prefersReduced = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  )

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
    setSceneReady(true)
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
        setChunkLoaded(true)
      })
      .catch(err => {
        handleSceneError(err instanceof Error ? err.message : t.terminal.loadErrorHint)
      })
  }, [handleSceneError, t.terminal.loadErrorHint])

  const startRoomEntry = useCallback(
    (roomId: RoomId) => {
      if (!online || isTransitionRunning(phaseRef.current) || !canRenderRoom(roomId)) return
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
    resetTransitionState()
    setLoadAttempt(n => n + 1)
    preloadRoom(room)
    if (prefersReduced || !SYSTEM_CONFIG.features.spatialReconstruction) {
      reconstructionRef.current = { stage: 'lighting', progress: 1 }
      setPhase('lighting')
    } else {
      setPhase('connecting')
    }
  }, [online, resetTransitionState, preloadRoom, prefersReduced])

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

      if (!sceneReadyRef.current) {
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
    if (!prefersReduced || phase !== 'lighting' || !sceneReady || sceneError) return
    const id = window.setTimeout(() => {
      reconstructionRef.current = { stage: 'active', progress: 1 }
      setPhase('completed')
    }, RECONSTRUCTION_TIMELINE_MS.reducedMotionReveal)
    return () => window.clearTimeout(id)
  }, [prefersReduced, phase, sceneReady, sceneError])

  // Safety recovery: if animation stalls despite scene readiness, safely reveal Workspace;
  // if scene fails to initialize within sceneTimeout, surface real error with Retry/Return.
  useEffect(() => {
    if (!isTransitionRunning(phase) || sceneError) return
    if (!sceneReady) {
      const timer = window.setTimeout(() => {
        handleSceneError(t.terminal.loadErrorHint)
      }, RECONSTRUCTION_TIMELINE_MS.sceneTimeout)
      return () => window.clearTimeout(timer)
    }
    const recoveryTimer = window.setTimeout(() => {
      stopTimeline()
      reconstructionRef.current = { stage: 'active', progress: 1 }
      setPhase('completed')
    }, RECONSTRUCTION_TIMELINE_MS.animationStallTimeout)
    return () => window.clearTimeout(recoveryTimer)
  }, [phase, sceneReady, sceneError, handleSceneError, stopTimeline, t.terminal.loadErrorHint])

  const showRoom = canRenderRoom(activeRoom) && isSceneMountedPhase(phase)
  const showTerminal =
    phase !== 'completed' &&
    (isTerminalVisiblePhase(phase) ||
      (phase === 'wireframe' && elapsedMs < RECONSTRUCTION_TIMELINE_MS.connectingEnd + 280))
  const revealStage = toReconstructionStage(phase)

  const connectionLines = useMemo(() => {
    if (!activeRoom || !isTransitionRunning(phase)) return []
    const room = getRoom(activeRoom)
    return getConnectionSequenceLines(room, lang, chunkLoaded, sceneReady, phase, elapsedMs)
  }, [activeRoom, phase, lang, chunkLoaded, sceneReady, elapsedMs])

  const connectionProgress = useMemo(() => {
    if (!isTransitionRunning(phase)) return 0
    return computeRealConnectionProgress({ phase, chunkLoaded, sceneReady, elapsedMs })
  }, [phase, chunkLoaded, sceneReady, elapsedMs])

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
          onExitToTerminal: handleExitToTerminal,
        })}

      {showTerminal && (
        <TerminalWindow
          phase={phase}
          selectingRoom={selectingRoom}
          alreadyBooted={hasBooted}
          soundEnabled={soundEnabled}
          connectionLines={connectionLines}
          connectionProgress={connectionProgress}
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
