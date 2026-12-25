import { copyTextSafely } from '../../../utils/clipboard'
import { toolAvailable, usePublicControls } from '../../../config/publicControls'
import type { PublicControls } from '../../../config/controlTypes'
import { track } from '../../../analytics/events'
import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react'
import { ArrowLeft, Check, Copy, Maximize, Maximize2, Minimize, Minus, MousePointerClick, Plus, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { SYSTEM_CONFIG } from '../../../config/system'
import { LightingSelect } from './LightingSelect'
import { useI18n } from '../../../i18n'
import type { FrameInsets, ReconstructionProgressState, RoomCommand, SceneReact, SceneReaction, View } from '../../../scene/RoomScene'
import type { FallenItem } from '../../../scene/useLabMischief'
import type { GlbProgress } from '../../../scene/hybridProps'
import type { AssetProgress, ReconstructionStage } from '../../../transition/types'
import { getRoom } from '../../registry'
import { INTERACTIVE_REGISTRY, type InteractiveId, type WorkspaceId } from './interactions'
import { PipBattery } from './PipBattery'
import { FixBoxes } from './FixBoxes'
import { usePipRoomTour } from './usePipRoomTour'
import { detectWebGL, useVision, VisionProvider } from './VisionContext'
import { WorkspaceModal } from './WorkspaceModal'
import { WorkspaceHost } from './WorkspaceHost'
import { MobileInteractionDock } from './MobileInteractionDock'
import { RoomHotspots, type CursorPoint } from './RoomHotspots'
import { musicEngine } from './workspaces/musicEngine'
import { isKnocked, requestAntic, requestRight, requestWake, watchMischief, type MischiefEvent } from '../../../pip/labMischief'
import {
  dialogueHistoryStore,
  getPipPresence,
  favoriteWorkspace,
  getPipBattery,
  getPipRoomVisits,
  getWorkspaceDisplayName,
  isLateNightHour,
  isPipNear,
  loadIntroduced,
  pickNearbyIntro,
  pickUnvisitedObject,
  saveIntroduced,
  pipActsAlone,
  PipDialogue,
  PipIdleBudget,
  pipMayTalk,
  rousePip,
  watchPipBattery,
  watchPipMood,
  watchPipPresence,
  workspaceToSituation,
  type PipBatterySnapshot,
  type PipMoodId,
  type PokeStage,
  type SpokenSequence,
} from '../../../pip'
import { softlabCore, type CoreEventMap } from '../../../core'
import { Pip3DBubble, type Pip3DBubbleAction } from './Pip3DBubble'

/** No key, click or pointer move for this long: the visitor is sitting still. */
const IDLE_AFTER_MS = 55_000

const RoomScene = lazy(() => import('../../../scene/RoomScene'))

/**
 * How far the header and footer reach over the 3D stage, in CSS pixels. On desktop the stage fills
 * the window under a floating HUD; the room frames itself in the band between the bars. In the
 * stacked mobile layout the bars sit outside the stage and both insets are 0. Layout offsets, not
 * client rects, so the bars' reveal slide (a transform) does not shift the frame.
 */
function useHudInsets(
  stageRef: RefObject<HTMLElement | null>,
  topRef: RefObject<HTMLElement | null>,
  bottomRef: RefObject<HTMLElement | null>,
): FrameInsets {
  const [insets, setInsets] = useState<FrameInsets>({ top: 0, bottom: 0 })
  useLayoutEffect(() => {
    const measure = () => {
      const stage = stageRef.current
      if (!stage) return
      const top = topRef.current, bottom = bottomRef.current
      const stageTop = stage.offsetTop, stageBottom = stage.offsetTop + stage.offsetHeight
      const next = {
        top: top ? Math.max(0, Math.round(top.offsetTop + top.offsetHeight - stageTop)) : 0,
        bottom: bottom ? Math.max(0, Math.round(stageBottom - bottom.offsetTop)) : 0,
      }
      setInsets(prev => (prev.top === next.top && prev.bottom === next.bottom ? prev : next))
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const ref of [stageRef, topRef, bottomRef]) if (ref.current) observer.observe(ref.current)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [stageRef, topRef, bottomRef])
  return insets
}

class SceneBoundary extends Component<
  { children: ReactNode; fallback: ReactNode; onFailure: (error: Error) => void },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error: Error) { this.props.onFailure(error) }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

interface VisionRoomShellProps {
  visible: boolean
  revealStage: ReconstructionStage
  reconstructionRef?: RefObject<ReconstructionProgressState>
  view: View
  setView: (view: View) => void
  onSceneReady: () => void
  onSceneError: (msg: string) => void
  onAssetsProgress?: (progress: AssetProgress) => void
  onExitToTerminal: () => void
}

function VisionRoomShell({
  visible,
  revealStage,
  reconstructionRef,
  view,
  setView,
  onSceneReady,
  onSceneError,
  onAssetsProgress,
  onExitToTerminal,
}: VisionRoomShellProps) {
  const { lang, setLang, t } = useI18n()
  const vision = useVision()
  const room = getRoom('node_01')
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(() => detectWebGL() === 'unavailable')
  const [percent, setPercent] = useState(100)
  const [full, setFull] = useState(false)
  const [fullError, setFullError] = useState('')
  const [roomToast, setRoomToast] = useState<{ text: string; action?: { label: string; onClick: () => void } } | null>(null)
  const toastTimerRef = useRef<number | null>(null)
  const [copiedFallbackUrl, setCopiedFallbackUrl] = useState<'idle' | 'copied' | 'error'>('idle')
  const [hoveredObject, setHoveredObject] = useState<InteractiveId | null>(null)
  const [hotspotHoveredId, setHotspotHoveredId] = useState<InteractiveId | null>(null)
  const [cursorPos, setCursorPos] = useState<CursorPoint | null>(null)
  // While the pointer is on PIP, its label rides on PIP's head (canvas pixels) instead of the pointer.
  const [pipAnchor, setPipAnchor] = useState<{ x: number; y: number } | null>(null)
  const [pipBubblePos, setPipBubblePos] = useState<{ x: number; y: number } | null>(null)
  const [pipSpeech, setPipSpeech] = useState<{ id: number; mood: PipMoodId; lines: string[]; action?: Pip3DBubbleAction; focus?: InteractiveId } | null>(null)
  const [fallen, setFallen] = useState<FallenItem[]>([])
  const [pipBattery, setPipBattery] = useState<PipBatterySnapshot>(() => getPipBattery())
  const [pipBatteryPeek, setPipBatteryPeek] = useState(false)
  const pipPresence = useSyncExternalStore(watchPipPresence, getPipPresence)
  const pipTalks = pipMayTalk(pipPresence)
  const showPipBattery = pipPresence.visible && (pipBatteryPeek || pipBattery.charging || pipBattery.low)
  const pipBatteryPeekTimerRef = useRef<number | null>(null)
  const lastLowBatNapAtRef = useRef(0)
  const autoNapChargingRef = useRef(false)
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({ width: 960, height: 640 })
  const pipSpeechIdRef = useRef(0)
  const lastPipSpokeAtRef = useRef(0)
  const lastUserActionAtRef = useRef(Date.now())
  const idleBudgetRef = useRef(new PipIdleBudget(IDLE_AFTER_MS))
  const lastScrollAtRef = useRef(0)
  const lastKeyAtRef = useRef(0)
  const recentErrorsRef = useRef(0)
  const cmdStreakRef = useRef(0)
  const greetedRoomRef = useRef(false)
  const prevMusicPlayingRef = useRef(false)
  const pipDialogueRef = useRef<PipDialogue | null>(null)
  if (!pipDialogueRef.current) pipDialogueRef.current = new PipDialogue(dialogueHistoryStore('softlab.pip.said.room.v1'))
  const reducedMotion = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  // Objects drawn by their model alone whose model did not load: their hotspots and dock cards go.
  const [missingObjects, setMissingObjects] = useState<readonly InteractiveId[]>([])
  const handleModelsProgress = useCallback((progress: GlbProgress) => {
    onAssetsProgress?.(progress)
    setMissingObjects(prev => (prev.join() === progress.missing.join() ? prev : progress.missing))
  }, [onAssetsProgress])
  const command = useRef<((command: RoomCommand) => void) | null>(null)
  // The room's own answer to a click (the blind rolls, the door swings, PIP heads home…).
  const sceneReact = useRef<SceneReact | null>(null)
  const leavingRef = useRef<number | null>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const topbarRef = useRef<HTMLElement>(null)
  const controlBarRef = useRef<HTMLElement>(null)
  const hudInsets = useHudInsets(stageRef, topbarRef, controlBarRef)
  const notifiedReady = useRef(false)

  const markReady = useCallback(() => {
    setReady(true)
    if (!notifiedReady.current) {
      notifiedReady.current = true
      onSceneReady()
    }
  }, [onSceneReady])

  useEffect(() => {
    if (failed && !notifiedReady.current) {
      track('webgl_error')
      notifiedReady.current = true
      // No 3D room, so no models to wait for.
      onAssetsProgress?.({ total: 0, settled: 0, failed: 0 })
      onSceneReady()
    }
  }, [failed, onSceneReady, onAssetsProgress])

  const focusMonitor = useCallback(() => {
    setView(failed ? 'room' : 'focusing')
  }, [failed, setView])

  const unfocusMonitor = useCallback(() => {
    setView(failed ? 'room' : 'returning')
  }, [failed, setView])

  const arrive = useCallback((next: 'focused' | 'room') => {
    setView(next)
  }, [setView])

  useEffect(() => {
    const change = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])

  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !vision.expanded && !vision.activeWorkspace && (view === 'focusing' || view === 'focused')) {
        unfocusMonitor()
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [vision.expanded, vision.activeWorkspace, view, unfocusMonitor])

  const { controls } = usePublicControls()
  const controlsRef = useRef<PublicControls>(controls)
  controlsRef.current = controls
  const openStudio = () => {
    vision.setExpanded(true)
  }
  const handleExit = () => {
    vision.webcam.stop()
    musicEngine.stopAndCleanup()
    vision.setExpanded(false)
    vision.closeWorkspace()
    endTour()
    onExitToTerminal()
  }
  const exitRef = useRef(handleExit)
  exitRef.current = handleExit

  const showRoomToast = useCallback((text: string, action?: { label: string; onClick: () => void }) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    setRoomToast({ text, action })
    toastTimerRef.current = window.setTimeout(() => {
      setRoomToast(null)
      toastTimerRef.current = null
    }, 3200)
  }, [])

  // Read through refs, so listeners subscribed earlier still see the room as it is now: a
  // workspace's "closed" event fires before they are re-subscribed, and was always swallowed.
  const inRoom = visible && view === 'room' && !vision.expanded && !vision.activeWorkspace
  const speakGateRef = useRef(false)
  speakGateRef.current = inRoom && ready && !failed
  const tourActiveRef = useRef(false)
  /** Whether PIP may do something nobody asked for now: the room is in view, the visitor is not typing, and PIP is free to. */
  const canPipAct = useCallback(() => {
    const now = Date.now()
    if (!speakGateRef.current || tourActiveRef.current || !pipActsAlone(getPipPresence())) return false
    if (now - lastKeyAtRef.current < 4500 || now - lastScrollAtRef.current < 4500) return false
    return true
  }, [])
  /** The same, for a line: also not muted, and not already said all it may to someone sitting still. */
  const canPipSpeakFreely = useCallback(
    () => canPipAct() && pipMayTalk(getPipPresence()) && idleBudgetRef.current.left(lastUserActionAtRef.current, Date.now()) > 0,
    [canPipAct],
  )

  // A line left behind when the room goes out of view would hold PIP's mood and reappear stale; muted, it stops mid-word.
  useEffect(() => {
    if (!inRoom || !pipTalks) setPipSpeech(null)
  }, [inRoom, pipTalks])

  const clearPipSpeech = useCallback(() => setPipSpeech(null), [])

  const emitPipSequence = useCallback((seq: SpokenSequence, opts?: { urgent?: boolean; minGapMs?: number; action?: Pip3DBubbleAction; focus?: InteractiveId }) => {
    if (!pipMayTalk(getPipPresence())) return false
    const now = Date.now()
    const minGap = opts?.minGapMs ?? 14_000
    if (!opts?.urgent && now - lastPipSpokeAtRef.current < minGap) return false
    // Whatever the occasion, two lines at most to someone sitting still.
    const lines = seq.lines.slice(0, idleBudgetRef.current.take(seq.lines.length, lastUserActionAtRef.current, now))
    if (lines.length === 0) return false
    lastPipSpokeAtRef.current = now
    pipSpeechIdRef.current += 1
    setPipSpeech({ id: pipSpeechIdRef.current, mood: seq.mood, lines, action: opts?.action, focus: opts?.focus })
    return true
  }, [])

  const suggestedRef = useRef(new Set<InteractiveId>())
  const idleTurnRef = useRef(0)
  const isShown = useCallback(
    (id: InteractiveId) => toolAvailable(controlsRef.current, INTERACTIVE_REGISTRY[id].workspace) && !missingObjects.includes(id),
    [missingObjects],
  )
  const isShownRef = useRef(isShown)
  isShownRef.current = isShown
  const tour = usePipRoomTour(lang, isShown)
  const { end: endTour } = tour
  tourActiveRef.current = tour.active
  // The tour takes over the bubble; whatever was said before or during it is stale afterwards.
  useEffect(() => setPipSpeech(null), [tour.active])
  const openWorkspaceRef = useRef(vision.openWorkspace)
  openWorkspaceRef.current = vision.openWorkspace
  const openFromPip = useCallback((workspace: WorkspaceId) => {
    setPipSpeech(null)
    openWorkspaceRef.current(workspace)
  }, [])

  // Track stage size for responsive 3D bubble clamping (desktop & mobile)
  useLayoutEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const sync = () => setStageSize({ width: el.clientWidth, height: el.clientHeight })
    sync()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Track typing/scrolling/pointer activity so PIP never interrupts focused reading/typing
  useEffect(() => {
    const onKey = () => { lastKeyAtRef.current = Date.now(); lastUserActionAtRef.current = Date.now() }
    const onScroll = () => { lastScrollAtRef.current = Date.now(); lastUserActionAtRef.current = Date.now() }
    const onPointer = () => { lastUserActionAtRef.current = Date.now() }
    window.addEventListener('keydown', onKey, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('pointerdown', onPointer, { passive: true })
    window.addEventListener('pointermove', onPointer, { passive: true })
    window.addEventListener('wheel', onPointer, { passive: true })
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('wheel', onPointer)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
      if (pipBatteryPeekTimerRef.current) window.clearTimeout(pipBatteryPeekTimerRef.current)
      musicEngine.stopAndCleanup()
    }
  }, [])

  // Subscribe to PIP's shared battery (internalState.energy): auto chair-nap when < 20%, wake when full.
  useEffect(() => watchPipBattery(snap => {
    setPipBattery(snap)
    const now = Date.now()
    if (snap.low && !snap.charging && canPipAct() && now - lastLowBatNapAtRef.current >= 180_000) {
      lastLowBatNapAtRef.current = now
      autoNapChargingRef.current = true
      emitPipSequence(
        {
          lineId: 'battery_low_nap',
          mood: 'tired',
          style: 'blunt',
          lines: [
            lang === 'vi'
              ? 'Pin còn có xíu xiu… tui lết về ghế ngủ sạc đây, đừng phá nha!'
              : 'Down to fumes… dragging myself to the chair to charge, hands off!',
          ],
        },
        { urgent: true },
      )
      requestAntic('nap', true)
    } else if (autoNapChargingRef.current && snap.energy >= 1) {
      autoNapChargingRef.current = false
      requestWake()
      if (canPipSpeakFreely()) {
        emitPipSequence(
          {
            lineId: 'battery_full_wake',
            mood: 'happy',
            style: 'brag',
            lines: [
              lang === 'vi'
                ? 'Pin đầy rồi! Tui tỉnh như sáo, lại quậy tiếp thôi!'
                : 'Fully charged! Wide awake and ready to cause trouble again!',
            ],
          },
          { urgent: true },
        )
      }
    }
  }), [lang, canPipAct, canPipSpeakFreely, emitPipSequence])

  // PIP introduces a thing once, when its stroll brings it up to it: never from across the room.
  const pipNearRef = useRef<string | null>(null)
  const introducedRef = useRef<Set<InteractiveId> | null>(null)
  const handlePipNear = useCallback((stop: string | null) => {
    pipNearRef.current = stop
    if (stop === null || !canPipSpeakFreely()) return
    const introduced = (introducedRef.current ??= loadIntroduced())
    const intro = pickNearbyIntro(
      stop, introduced,
      // A click on a knocked-over mug mends it: no moment to say what the mug does.
      id => isShownRef.current(id) && !(id === 'coffee' && isKnocked('mug')),
    )
    if (!intro) return
    const said = emitPipSequence(
      { lineId: `intro_${intro.id}`, mood: 'curious', style: 'nosy', lines: [intro[lang]] },
      { minGapMs: 12_000, focus: intro.id },
    )
    if (!said) return
    introduced.add(intro.id)
    saveIntroduced(introduced)
  }, [lang, canPipSpeakFreely, emitPipSequence])

  // Greeting on entering the 3D room: PIP speaks to the visitor's habit, or cares for a late-night one.
  useEffect(() => {
    if (!ready || !visible || failed || greetedRoomRef.current) return
    // Waiting for the room to load is not sitting still.
    lastUserActionAtRef.current = Date.now()
    const timer = window.setTimeout(() => {
      if (!canPipSpeakFreely() || !pipDialogueRef.current) return
      greetedRoomRef.current = true
      const now = Date.now()
      const late = isLateNightHour(now)
      const favorite = late ? null : favoriteWorkspace(getPipRoomVisits())
      if (favorite && toolAvailable(controlsRef.current, favorite)) {
        const name = getWorkspaceDisplayName(favorite, lang)
        emitPipSequence(
          {
            lineId: 'habit_favorite',
            mood: 'happy',
            style: 'nosy',
            lines: [lang === 'vi' ? `Lại ghé nè! Nay vẫn ${name} như mọi khi hả?` : `Back again! ${name} as usual?`],
          },
          { urgent: true, action: { label: lang === 'vi' ? 'Mở' : 'Open', onClick: () => openFromPip(favorite) } },
        )
        return
      }
      const seq = pipDialogueRef.current.speakSituation(late ? 'late_night' : 'room_enter', lang, { nowMs: now, allowChain: true })
      emitPipSequence(seq, { urgent: true })
    }, 1400)
    return () => window.clearTimeout(timer)
  }, [ready, visible, failed, canPipSpeakFreely, emitPipSequence, lang, openFromPip])

  // Sync 3D PIP's speech bubble whenever PIP's shared mood changes while the room is live.
  useEffect(() => watchPipMood((state, prevMood) => {
    if (state.mood === prevMood) return
    if (!canPipSpeakFreely() || !pipDialogueRef.current) return
    const now = Date.now()
    const seq = pipDialogueRef.current.speakMood(state.mood, lang, {
      nowMs: now,
      recentErrors: recentErrorsRef.current,
      allowChain: true,
    })
    emitPipSequence(seq, { minGapMs: 18_000 })
  }), [lang, canPipSpeakFreely, emitPipSequence])

  // Situational 3D comments from Core Event Bus (workspace visits, camera, lighting, terminal streaks/errors)
  useEffect(() => softlabCore.readOnlyEvents.onAny(event => {
    const dlg = pipDialogueRef.current
    if (!dlg) return
    const now = event.timestamp
    if (event.type === 'terminal.command.executed') {
      const p = event.payload as CoreEventMap['terminal.command.executed']
      if (p.ok) {
        recentErrorsRef.current = 0
        cmdStreakRef.current += 1
        if (cmdStreakRef.current >= 3 && canPipSpeakFreely()) {
          emitPipSequence(dlg.speakSituation('cmd_streak', lang, { nowMs: now, allowChain: true }), { minGapMs: 16_000 })
        }
      } else {
        cmdStreakRef.current = 0
        recentErrorsRef.current += 1
        if (canPipSpeakFreely()) {
          emitPipSequence(dlg.speakSituation('cmd_error', lang, { nowMs: now, recentErrors: recentErrorsRef.current }), { minGapMs: 12_000 })
        }
      }
      return
    }
    if (event.type === 'room.workspace.closed') {
      const p = event.payload as CoreEventMap['room.workspace.closed']
      dlg.rememberEvent({
        vi: `xem ${getWorkspaceDisplayName(p.workspace, 'vi')}`,
        en: `checking ${getWorkspaceDisplayName(p.workspace, 'en')}`,
      }, now)
      if (canPipSpeakFreely()) {
        emitPipSequence(dlg.speakSituation(workspaceToSituation(p.workspace), lang, { nowMs: now, allowChain: true }), { minGapMs: 15_000 })
      }
      return
    }
    if (event.type === 'camera.started') {
      dlg.rememberEvent({ vi: 'bật camera', en: 'camera session' }, now)
      if (canPipSpeakFreely()) {
        emitPipSequence(dlg.speakSituation('camera_start', lang, { nowMs: now }), { minGapMs: 15_000 })
      }
      return
    }
    if (event.type === 'room.preference.changed') {
      const p = event.payload as CoreEventMap['room.preference.changed']
      if (p.key === 'lighting_preset' || p.key === 'desk_lamp' || p.key === 'light_bar') {
        dlg.rememberEvent({ vi: 'đổi đèn phòng', en: 'changing the lights' }, now)
        if (canPipSpeakFreely()) {
          emitPipSequence(dlg.speakSituation('lighting_change', lang, { nowMs: now }), { minGapMs: 14_000 })
        }
      }
    }
  }), [lang, canPipSpeakFreely, emitPipSequence])

  // Detect returning to the tab after a long absence (>= 3 min) -> trigger return_away banter
  useEffect(() => {
    let hiddenAt = 0
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now()
        return
      }
      // Back at the tab: someone is there again.
      lastUserActionAtRef.current = Date.now()
      if (hiddenAt > 0 && Date.now() - hiddenAt >= 180_000 && canPipSpeakFreely() && pipDialogueRef.current) {
        const now = Date.now()
        const sit = isLateNightHour(now) ? 'late_night' : 'return_away'
        emitPipSequence(pipDialogueRef.current.speakSituation(sit, lang, { nowMs: now, allowChain: true }), { urgent: true })
      }
      hiddenAt = 0
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [canPipSpeakFreely, emitPipSequence, lang])

  // Gentle idle / late-night check when user sits still in the 3D room
  useEffect(() => {
    if (!ready || !visible || failed) return
    const id = window.setInterval(() => {
      if (!canPipSpeakFreely() || !pipDialogueRef.current) return
      const now = Date.now()
      const idleMs = now - lastUserActionAtRef.current
      if (idleMs < IDLE_AFTER_MS) return
      const sit = isLateNightHour(now) ? 'late_night' : 'long_idle'
      // Now and then, instead of small talk: something clickable PIP is next to and they have never opened.
      if (sit === 'long_idle' && suggestedRef.current.size < 2 && now - lastPipSpokeAtRef.current >= 42_000 && idleTurnRef.current++ % 2 === 0) {
        const id = pickUnvisitedObject(
          getPipRoomVisits(), suggestedRef.current, id => isShownRef.current(id) && isPipNear(id, pipNearRef.current),
        )
        if (id) {
          const meta = INTERACTIVE_REGISTRY[id]
          suggestedRef.current.add(id)
          emitPipSequence(
            {
              lineId: `habit_unvisited_${id}`,
              mood: 'curious',
              style: 'nosy',
              lines: [lang === 'vi' ? `${meta.name.vi} bạn chưa mở lần nào đó. Ngó thử không?` : `You’ve never opened the ${meta.name.en}. Peek?`],
            },
            { urgent: true, action: { label: lang === 'vi' ? 'Mở' : 'Open', onClick: () => openFromPip(meta.workspace) } },
          )
          return
        }
      }
      emitPipSequence(pipDialogueRef.current.speakSituation(sit, lang, { nowMs: now }), { minGapMs: 42_000 })
    }, 20_000)
    return () => window.clearInterval(id)
  }, [ready, visible, failed, canPipSpeakFreely, emitPipSequence, lang, openFromPip])

  // PIP's antics (zap, chair nap, knocking mug/tape) all speak through PIP's 3D speech bubble in cheeky voice.
  useEffect(() => watchMischief(event => {
    const vi = lang === 'vi'
    if (event.kind === 'antic') {
      if (event.antic === 'zap') {
        emitPipSequence(
          {
            lineId: 'antic_zap',
            mood: 'curious',
            style: 'tease',
            lines: [vi ? 'Á á bzzt! Que đo giật tê ăng-ten tui rồi, cười gì mà cười!' : 'Bzzt! Scope probe fried my antenna—hey, stop laughing!'],
          },
          { urgent: true },
        )
        return
      }
      emitPipSequence(
        {
          lineId: 'antic_nap',
          mood: 'tired',
          style: 'blunt',
          lines: [vi ? 'Khò… cái ghế này êm hơn dock nhiều, đừng gọi tui dậy nha.' : 'Zzz… way comfier than my dock, don’t wake me up.'],
        },
        {
          urgent: true,
          action: {
            label: vi ? 'Đánh thức' : 'Wake',
            onClick: () => {
              setPipSpeech(null)
              requestWake()
            },
          },
        },
      )
      return
    }
    if (event.kind === 'righted') {
      if (!canPipSpeakFreely()) return
      emitPipSequence(
        {
          lineId: `antic_${event.item}_righted`,
          mood: 'happy',
          style: 'tease',
          lines: [vi ? 'Sửa xong đẹp như mới! Tui biết bạn thương tui nhất mà, hehe!' : 'Good as new! Knew you couldn’t stay mad at me, hehe!'],
        },
        { urgent: true },
      )
      return
    }
    emitPipSequence(
      {
        lineId: `antic_knock_${event.item}_${event.source}`,
        mood: event.source === 'command' ? 'happy' : 'bored',
        style: 'tease',
        lines: [mischiefLine(event, vi)],
      },
      { urgent: true },
    )
  }), [lang, canPipSpeakFreely, emitPipSequence])

  const handlePetPip = useCallback((stage: PokeStage) => {
    const dlg = pipDialogueRef.current
    if (!dlg) return
    const now = Date.now()
    lastUserActionAtRef.current = now
    // A click shows the battery for a moment
    setPipBatteryPeek(true)
    if (pipBatteryPeekTimerRef.current) window.clearTimeout(pipBatteryPeekTimerRef.current)
    pipBatteryPeekTimerRef.current = window.setTimeout(() => {
      setPipBatteryPeek(false)
      pipBatteryPeekTimerRef.current = null
    }, 4500)
    // Gentle tap right after PIP spoke counts as positive style preference feedback
    if (stage === 1 && now - lastPipSpokeAtRef.current < 15_000) {
      dlg.recordPreferenceFeedback(true)
    }
    const seq = dlg.speakPoke(stage, lang, { nowMs: now })
    emitPipSequence(seq, { urgent: true })
  }, [lang, emitPipSequence])

  const handleSelectInteractive = useCallback((id: InteractiveId) => {
    setHoveredObject(null)
    setHotspotHoveredId(null)
    setCursorPos(null)
    setPipAnchor(null)
    if (id === 'main_computer') {
      vision.setExpanded(true)
      return
    }
    if (id === 'coffee' && isKnocked('mug')) {
      // Knocked over: a click mends it, like its box's button.
      requestRight('mug')
      return
    }
    if (id === 'coffee') {
      const nextPaused = !vision.decorativePaused
      vision.setDecorativePaused(nextPaused)
      showRoomToast(
        lang === 'vi'
          ? (nextPaused ? 'Cà phê · Đã tạm dừng hiệu ứng trang trí' : 'Cà phê · Đã bật lại hiệu ứng trang trí')
          : (nextPaused ? 'Coffee break · Ambient motion paused' : 'Coffee break · Ambient motion resumed'),
      )
      return
    }
    if (id === 'lighting_lamp') {
      const nextOn = !vision.lighting.deskLampOn
      vision.setLighting({ deskLampOn: nextOn })
      showRoomToast(
        lang === 'vi'
          ? `Đèn bàn: ${nextOn ? 'Bật' : 'Tắt'}`
          : `Desk lamp: ${nextOn ? 'On' : 'Off'}`,
        {
          label: lang === 'vi' ? 'Chỉnh sáng' : 'Adjust',
          onClick: () => {
            setRoomToast(null)
            vision.openWorkspace('lighting_panel')
          },
        },
      )
      return
    }
    if (id === 'lighting_bar') {
      const nextOn = !vision.lighting.lightBarOn
      vision.setLighting({ lightBarOn: nextOn })
      showRoomToast(
        lang === 'vi'
          ? `Thanh đèn màn hình: ${nextOn ? 'Bật' : 'Tắt'}`
          : `Light bar: ${nextOn ? 'On' : 'Off'}`,
        {
          label: lang === 'vi' ? 'Chỉnh sáng' : 'Adjust',
          onClick: () => {
            setRoomToast(null)
            vision.openWorkspace('lighting_panel')
          },
        },
      )
      return
    }
    if (id === 'bench-lamp') {
      const nextOn = !vision.lighting.benchLampOn
      vision.setLighting({ benchLampOn: nextOn })
      showRoomToast(
        lang === 'vi'
          ? `Đèn bàn lab: ${nextOn ? 'Bật' : 'Tắt'}`
          : `Bench lamp: ${nextOn ? 'On' : 'Off'}`,
        {
          label: lang === 'vi' ? 'Chỉnh sáng' : 'Adjust',
          onClick: () => {
            setRoomToast(null)
            vision.openWorkspace('lighting_panel')
          },
        },
      )
      return
    }
    const entry = INTERACTIVE_REGISTRY[id]
    if (!entry) return
    const reaction = sceneReact.current?.(id) ?? null
    if (id === 'lab-door') {
      // The door swings open, then leads out of 01 / lab, back to the Terminal.
      if (leavingRef.current !== null) return
      const delay = reaction?.kind === 'door' ? reaction.delayMs : 0
      if (delay <= 0) {
        exitRef.current()
        return
      }
      leavingRef.current = window.setTimeout(() => {
        leavingRef.current = null
        exitRef.current()
      }, delay + 40)
      return
    }
    if (reaction) {
      const vi = lang === 'vi'
      if (reaction.kind === 'pip') {
        const line = reaction.status === 'leaving'
          ? (vi ? 'Thoát khỏi dock rồi! Chờ tui đi tuần một vòng lab coi!' : 'Free from the dock! Time to patrol the lab!')
          : reaction.status === 'returning'
            ? (vi ? 'Gọi tui về sạc hả? Rồi rồi, lết về ổ nạp pin đây…' : 'Calling me home? Fine, shuffling back to my charger…')
            : (vi ? 'Đang tắt chuyển động nên tui nằm lì trong dock nha bạn.' : 'Motion’s off, so I’m staying parked right in my dock.')
        emitPipSequence(
          {
            lineId: `pip_dock_${reaction.status}`,
            mood: reaction.status === 'leaving' ? 'happy' : 'tired',
            style: reaction.status === 'leaving' ? 'brag' : 'blunt',
            lines: [line],
          },
          {
            urgent: true,
            action: {
              label: vi ? 'Chi tiết' : 'Details',
              onClick: () => {
                setPipSpeech(null)
                vision.openWorkspace(entry.workspace)
              },
            },
          },
        )
        return
      }
      const open = (label: string, workspace: typeof entry.workspace) => ({
        label,
        onClick: () => {
          setRoomToast(null)
          vision.openWorkspace(workspace)
        },
      })
      const details = open(vi ? 'Chi tiết' : 'Details', entry.workspace)
      const [text, action] = reactionToast(reaction, vi)
      showRoomToast(text, action === 'details' ? details : action === 'lighting' ? open(vi ? 'Chỉnh sáng' : 'Adjust', 'lighting_panel') : undefined)
      return
    }
    // Moves in the room, and no room to move in (no WebGL): nothing to open.
    if (entry.workspace === 'room_action') return
    // Everything else opens its workspace: the turntable, like the speakers, the music player; each
    // lab station its preview.
    vision.openWorkspace(entry.workspace)
  }, [lang, showRoomToast, emitPipSequence, vision])

  useEffect(() => () => {
    if (leavingRef.current !== null) window.clearTimeout(leavingRef.current)
  }, [])

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setFullError(t.room.fullscreenUnavailable)
    }
  }

  const exploring = view === 'room'
  const isFocused = view === 'focused' || view === 'focusing'
  const canFullscreen = typeof document !== 'undefined' && Boolean(document.fullscreenEnabled)
  const showHotspots = ready && exploring && !failed && revealStage === 'active' && !vision.expanded && !vision.activeWorkspace
  const pointedId = hotspotHoveredId ?? hoveredObject
  // What PIP is talking about is outlined, unless the pointer is on something.
  const pipFocus = tour.focus ?? pipSpeech?.focus ?? null
  const activeHotspotId = showHotspots ? (pointedId ?? pipFocus) : null

  useEffect(() => {
    if (!showHotspots) {
      setHoveredObject(null)
      setHotspotHoveredId(null)
      setCursorPos(null)
      setPipAnchor(null)
    }
  }, [showHotspots])

  const fallbackUI = (
    <div className="unavailable">
      <p>&gt; {t.room.webglUnavailable}</p>
      {vision.webcam.inAppBrowser && (
        <p className="ws-muted" style={{ margin: 0, textAlign: 'center', maxWidth: '38ch' }}>
          {lang === 'vi'
            ? 'Nếu trình duyệt trong ứng dụng giới hạn WebGL/camera, hãy mở liên kết bằng Safari hoặc Chrome.'
            : 'If this in-app browser restricts WebGL or camera, open this link in Safari or Chrome.'}
        </p>
      )}
      <div className="feedback-actions">
        <button type="button" className="button primary" disabled={controls.vision_workspace === false} onClick={openStudio}>
          <Maximize2 size={15} aria-hidden="true" />
          <span>{t.room.openWorkspace}</span>
        </button>
        {vision.webcam.inAppBrowser && (
          <button
            type="button"
            className="button"
            onClick={async () => {
              const result = await copyTextSafely(window.location.href)
              setCopiedFallbackUrl(result)
              window.setTimeout(() => setCopiedFallbackUrl('idle'), 2200)
            }}
          >
            {copiedFallbackUrl === 'copied' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            <span>
              {copiedFallbackUrl === 'copied'
                ? (lang === 'vi' ? 'Đã sao chép' : 'Copied')
                : copiedFallbackUrl === 'error'
                  ? (lang === 'vi' ? 'Không thể sao chép' : 'Copy failed')
                  : (lang === 'vi' ? 'Sao chép link' : 'Copy link')}
            </span>
          </button>
        )}
      </div>
    </div>
  )

  const revealClass =
    revealStage === 'active'
      ? 'is-visible'
      : revealStage === 'lighting'
        ? 'is-revealing'
        : revealStage === 'wireframe' || revealStage === 'materials'
          ? 'is-behind-voxels'
          : 'is-preloading'

  const music = useSyncExternalStore(musicEngine.subscribe, musicEngine.getSnapshot)
  useEffect(() => {
    const started = music.playing && !prevMusicPlayingRef.current
    prevMusicPlayingRef.current = music.playing
    if (!started || !pipDialogueRef.current) return
    const now = Date.now()
    pipDialogueRef.current.rememberEvent({ vi: 'bật nhạc', en: 'putting on music' }, now)
    if (canPipSpeakFreely()) {
      emitPipSequence(pipDialogueRef.current.speakSituation('music_play', lang, { nowMs: now }), { minGapMs: 14_000 })
    }
  }, [music.playing, lang, canPipSpeakFreely, emitPipSequence])

  return (
    <main
      className={`lab view-${view} ${revealClass}`}
      data-daypart={vision.daypart}
      aria-hidden={revealStage !== 'active'}
    >
      <div className="space-backdrop" aria-hidden="true" />

      <header className="topbar" ref={topbarRef}>
        <div className="brand-stack">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">&gt;_</span>
            <h1 className="brand-title">softlab</h1>
          </div>
          <p className="room-meta">{t.room.description}</p>
        </div>

        <div className="top-actions" role="toolbar" aria-label={lang === 'vi' ? 'Công cụ không gian' : 'Workspace utilities'}>
          <LightingSelect />
          {ready && !failed && (
            <button
              type="button"
              className="ui-btn ui-btn--secondary ui-btn--icon"
              disabled={view !== 'room'}
              aria-pressed={tour.active}
              onClick={() => {
                if (tour.active) return tour.end()
                // The visitor asked for the tour: PIP comes out for it.
                rousePip()
                tour.start()
              }}
              title={lang === 'vi' ? 'PIP chỉ mấy món bấm được' : 'PIP shows what you can click'}
              aria-label={lang === 'vi' ? 'PIP chỉ mấy món bấm được' : 'PIP shows what you can click'}
            >
              <MousePointerClick size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="ui-btn ui-btn--secondary ui-btn--icon hud-music-btn"
            aria-pressed={music.playing}
            onClick={() => musicEngine.togglePlay()}
            title={music.playing ? t.room.musicOff : t.room.musicOn}
            aria-label={music.playing ? t.room.musicOff : t.room.musicOn}
          >
            {music.playing ? <Volume2 size={14} strokeWidth={1.75} aria-hidden="true" /> : <VolumeX size={14} strokeWidth={1.75} aria-hidden="true" />}
          </button>
          <div className="ui-segmented hud-lang-switch" role="group" aria-label={lang === 'vi' ? 'Ngôn ngữ' : 'Language'}>
            <button
              type="button"
              className="ui-segmented__item"
              aria-pressed={lang === 'en'}
              title="English"
              onClick={() => setLang('en')}
            >
              en
            </button>
            <button
              type="button"
              className="ui-segmented__item"
              aria-pressed={lang === 'vi'}
              title="Tiếng Việt"
              onClick={() => setLang('vi')}
            >
              vi
            </button>
          </div>
          <button
            type="button"
            className="ui-btn ui-btn--secondary hud-terminal-btn"
            onClick={handleExit}
            title={lang === 'vi' ? 'Quay lại Terminal' : 'Return to Terminal'}
          >
            <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{t.room.terminalBtn}</span>
          </button>
          {canFullscreen && (
            <button
              type="button"
              className="ui-btn ui-btn--secondary ui-btn--icon"
              onClick={() => void toggleFullscreen()}
              title={full ? t.room.exitFullscreen : t.room.fullscreen}
              aria-label={full ? t.room.exitFullscreen : t.room.fullscreen}
            >
              {full ? <Minimize size={14} strokeWidth={1.75} aria-hidden="true" /> : <Maximize size={14} strokeWidth={1.75} aria-hidden="true" />}
            </button>
          )}
        </div>
      </header>

      {fullError && (
        <button type="button" className="notice" onClick={() => setFullError('')}>
          {fullError} ×
        </button>
      )}
      {roomToast && (
        <div className="room-action-toast" role="status" aria-live="polite">
          <span>{roomToast.text}</span>
          {roomToast.action && (
            <button type="button" className="room-action-toast-btn" onClick={roomToast.action.onClick}>
              {roomToast.action.label}
            </button>
          )}
        </div>
      )}

      <section className="stage" ref={stageRef} aria-label="softlab node_01 workspace">
        <div
          ref={viewportRef}
          className="scene-viewport"
          onPointerMove={e => {
            if (e.pointerType === 'touch' || !showHotspots) return
            const rect = viewportRef.current?.getBoundingClientRect()
            if (!rect) return
            setCursorPos({
              x: e.clientX - rect.left,
              y: e.clientY - rect.top,
              boundsW: rect.width,
              boundsH: rect.height,
              safeTop: hudInsets.top,
              safeBottom: hudInsets.bottom,
            })
          }}
          onMouseLeave={() => {
            setHoveredObject(null)
            setHotspotHoveredId(null)
            setCursorPos(null)
            setPipAnchor(null)
          }}
        >
          {failed ? fallbackUI : (
            <SceneBoundary
              onFailure={err => {
                setFailed(true)
                onSceneError(err.message || t.terminal.loadErrorHint)
              }}
              fallback={fallbackUI}
            >
              <Suspense fallback={null}>
                <RoomScene
                  visible={visible || revealStage !== 'hidden'}
                  paused={vision.expanded || Boolean(vision.activeWorkspace)}
                  revealStage={revealStage}
                  reconstructionRef={reconstructionRef}
                  view={view}
                  vision={vision}
                  commandRef={command}
                  reactRef={sceneReact}
                  activeHotspotId={activeHotspotId}
                  frameInsets={hudInsets}
                  onModelsProgress={handleModelsProgress}
                  onHoverInteractive={setHoveredObject}
                  onSelectInteractive={handleSelectInteractive}
                  onPetPip={handlePetPip}
                  speakingMood={pipSpeech?.mood ?? null}
                  trackPipBubble={
                    (Boolean(pipSpeech) || tour.active || showPipBattery) &&
                    view === 'room' &&
                    !vision.expanded &&
                    !vision.activeWorkspace
                  }
                  onPipScreenPos={setPipBubblePos}
                  onPipNear={handlePipNear}
                  onFallen={setFallen}
                  onHoverAnchor={setPipAnchor}
                  onFocusMonitor={() => {
                    setHoveredObject(null)
                    setCursorPos(null)
                    focusMonitor()
                  }}
                  onZoom={setPercent}
                  onReady={markReady}
                  onArrive={arrive}
                />
              </Suspense>
            </SceneBoundary>
          )}
          {!ready && !failed && visible && (
            <div className="loading" role="status">
              <span className="prompt-sigil" aria-hidden="true">&gt;_</span>
              <span>{t.room.loadingRoom} {room.path}</span>
              <span className="blink-cursor" aria-hidden="true">_</span>
            </div>
          )}
          {showHotspots && (
            <FixBoxes
              items={fallen}
              lang={lang}
              stageSize={stageSize}
              safeTop={hudInsets.top}
              safeBottom={hudInsets.bottom}
              onFix={requestRight}
            />
          )}
          {/* On PIP's head; while PIP talks it sits inside the bubble instead, so neither covers the other. */}
          {showPipBattery && pipBubblePos && inRoom && !tour.bubble && !pipSpeech && (
            <div className="pip-battery-float" style={{ left: `${pipBubblePos.x}px`, top: `${pipBubblePos.y}px` }}>
              <PipBattery battery={pipBattery} lang={lang} />
            </div>
          )}
          {(tour.bubble || pipSpeech) && pipBubblePos && view === 'room' && !vision.expanded && !vision.activeWorkspace && (
            <Pip3DBubble
              {...(tour.bubble
                ? { ...tour.bubble, sticky: true }
                : { mood: pipSpeech!.mood, lines: pipSpeech!.lines, sequenceId: pipSpeech!.id, action: pipSpeech!.action })}
              key={tour.bubble ? 'tour' : 'speech'}
              battery={showPipBattery ? <PipBattery battery={pipBattery} lang={lang} /> : undefined}
              pos={pipBubblePos}
              stageSize={stageSize}
              safeTop={hudInsets.top}
              safeBottom={hudInsets.bottom}
              lang={lang}
              reducedMotion={reducedMotion}
              onDone={clearPipSpeech}
            />
          )}
          <RoomHotspots
            lang={lang}
            visible={showHotspots}
            activeId={activeHotspotId}
            cursorPos={hotspotHoveredId || (pipFocus && !pointedId) ? null : pipAnchor && cursorPos ? { ...cursorPos, ...pipAnchor } : cursorPos}
            onHoverChange={setHotspotHoveredId}
            onActivate={handleSelectInteractive}
            unavailable={missingObjects}
          />
        </div>
      </section>

      <MobileInteractionDock
        ready={ready}
        failed={failed}
        isFocused={isFocused}
        onOpenStudio={openStudio}
        onToggleMonitorFocus={isFocused ? unfocusMonitor : focusMonitor}
        onSelectObject={handleSelectInteractive}
        unavailable={missingObjects}
      />

      <footer className="control-bar" ref={controlBarRef}>
        <span className="credit-mark room-credit">{SYSTEM_CONFIG.creditText}</span>

        <div className="tools" role="group" aria-label={lang === 'vi' ? 'Điều khiển góc nhìn 3D' : '3D Camera controls'}>
          <div className="zoom-control" role="group" aria-label="Camera zoom">
            <button
              type="button"
              className="tool"
              aria-label={t.room.zoomOut}
              title={t.room.zoomOut}
              disabled={!ready || !exploring || failed || percent <= 70}
              onClick={() => command.current?.('farther')}
            >
              <Minus size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <span className="zoom-readout" aria-live="polite">{percent}%</span>
            <button
              type="button"
              className="tool"
              aria-label={t.room.zoomIn}
              title={t.room.zoomIn}
              disabled={!ready || !exploring || failed || percent >= 185}
              onClick={() => command.current?.('closer')}
            >
              <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            className="ui-btn ui-btn--secondary ui-btn--icon"
            title={t.room.resetCamera}
            aria-label={t.room.resetCamera}
            disabled={!ready || !exploring || failed}
            onClick={() => command.current?.('reset')}
          >
            <RotateCcw size={14} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </footer>

      <WorkspaceModal />
      <WorkspaceHost onExitRoom={handleExit} />
    </main>
  )
}

interface VisionRoomProps {
  visible: boolean
  revealStage?: ReconstructionStage
  reconstructionRef?: RefObject<ReconstructionProgressState>
  onSceneReady: () => void
  onSceneError: (msg: string) => void
  onAssetsProgress?: (progress: AssetProgress) => void
  onExitToTerminal: () => void
}

export function VisionRoom({
  visible,
  revealStage = 'active',
  reconstructionRef,
  onSceneReady,
  onSceneError,
  onAssetsProgress,
  onExitToTerminal,
}: VisionRoomProps) {
  const [view, setView] = useState<View>('room')
  const focusMonitor = useCallback(() => setView('focusing'), [])
  const unfocusMonitor = useCallback(() => setView('returning'), [])

  return (
    <VisionProvider
      focused={view === 'focused' || view === 'focusing'}
      focusMonitor={focusMonitor}
      unfocusMonitor={unfocusMonitor}
    >
      <VisionRoomShell
        visible={visible}
        revealStage={revealStage}
        reconstructionRef={reconstructionRef}
        view={view}
        setView={setView}
        onSceneReady={onSceneReady}
        onSceneError={onSceneError}
        onAssetsProgress={onAssetsProgress}
        onExitToTerminal={onExitToTerminal}
      />
    </VisionProvider>
  )
}

const CHAIR_POSE_NAMES = {
  vi: ['Màn hình chính', 'MacBook & sổ tay', 'Bàn lab'],
  en: ['Main Display', 'MacBook & notebook', 'Lab bench'],
} as const

/** PIP's cheeky excuse when it knocks over the mug or tape roll. */
function mischiefLine(event: Extract<MischiefEvent, { kind: 'knocked' }>, vi: boolean) {
  const mug = event.item === 'mug'
  if (vi) {
    if (mug) {
      return event.source === 'stroll'
        ? 'Ơ kìa cốc cà phê tự ngã đó! Không phải tui đâu, tui chuồn đây!'
        : 'Bạn xúi tui gạt cốc đó nha! Đổ rồi kìa, tui trốn trước đây!'
    }
    return event.source === 'stroll'
      ? 'Cuộn băng tự lăn ra đó nha! Tui vô tội, tui biến trước đây!'
      : 'Gạt xong cuộn băng rồi đó! Dài ngoằng luôn, tui chuồn lẹ!'
  }
  if (mug) {
    return event.source === 'stroll'
      ? 'Whoa, that mug tripped on its own! Wasn’t me, I’m outta here!'
      : 'Hey, you dared me to knock it! Spilled everywhere—hiding now!'
  }
  return event.source === 'stroll'
    ? 'That tape rolled off by itself! I’m innocent—vanishing now!'
    : 'Sent the tape rolling like you asked! Gotta run and hide!'
}

function reactionToast(reaction: Exclude<SceneReaction, { kind: 'pip' }>, vi: boolean): [string, 'details' | 'lighting' | null] {
  switch (reaction.kind) {
    case 'blind': {
      const step = reaction.closure <= 0 ? (vi ? 'Mở' : 'Open') : reaction.closure < 0.9 ? (vi ? 'Nửa chừng · 50%' : 'Half · 50%') : (vi ? 'Đóng · 95%' : 'Closed · 95%')
      return [vi ? `Rèm cửa sổ: ${step}` : `Window blind: ${step}`, 'lighting']
    }
    case 'chair': {
      const name = (vi ? CHAIR_POSE_NAMES.vi : CHAIR_POSE_NAMES.en)[reaction.pose] ?? ''
      return [vi ? `Ghế xoay → ${name}` : `Office chair → ${name}`, null]
    }
    case 'drawer':
      return [vi ? (reaction.open ? 'Ngăn kéo bàn: Mở' : 'Ngăn kéo bàn: Đóng') : (reaction.open ? 'Desk drawer: Open' : 'Desk drawer: Closed'), null]
    case 'plant':
      return [vi ? 'Cây lưỡi hổ · Đã tưới nước' : 'Snake plant · Watered', null]
    case 'car':
      return [vi ? 'Porsche 911 · Đã khoá xe' : 'Porsche 911 · Locked', 'details']
    case 'arm':
      return [vi ? 'Tay robot · Đang kiểm tra bo mạch' : 'Robot arm · Checking the board', 'details']
    case 'solder':
      return [
        vi ? (reaction.on ? 'Trạm hàn: Bật · mỏ hàn đang nóng' : 'Trạm hàn: Tắt · mỏ hàn đang nguội') : (reaction.on ? 'Soldering station: On · tip heating' : 'Soldering station: Off · tip cooling'),
        'details',
      ]
    case 'pcb':
      return [
        vi ? (reaction.on ? 'Bo mạch: Power Test bật · TX/RX nhấp nháy' : 'Bo mạch: Power Test tắt') : (reaction.on ? 'PCB: Power test on · TX/RX blinking' : 'PCB: Power test off'),
        'details',
      ]
    case 'door':
      return [vi ? 'Rời phòng lab' : 'Leaving the lab', null]
  }
}
