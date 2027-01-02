import { copyTextSafely } from '../../shared/utils/clipboard'
import { toolAvailable, usePublicControls } from '../../shared/config/publicControls'
import type { PublicControls } from '../../shared/config/controlTypes'
import { track } from '../../shared/analyticsEvents'
import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { ArrowLeft, Check, Copy, Maximize, Maximize2, Minimize, Minus, MousePointerClick, Plus, RotateCcw, Volume2, VolumeX, Smartphone } from 'lucide-react'
import { getRoomState } from './roomState'
import { SEEK_HIDEOUTS } from './seekHideouts'
import { getPhoneGuard, switchPhoneGuard, watchPhoneGuard } from './phoneGuard'
import { LightingSelect } from './LightingSelect'
import { useI18n } from '../../shared/i18n'
import type { FrameInsets, ReconstructionProgressState, RoomCommand, SceneReact, SceneReaction, View } from '../scene/RoomScene'
import type { Area } from '../scene/props/heldObject'
import type { PartName } from '../scene/props/explode'
import type { FallenItem } from '../scene/hooks/useLabMischief'
import type { GlbProgress } from '../scene/props/hybridProps'
import type { AssetProgress, ReconstructionStage } from '../../shared/transition'
import { getRoom } from '../registry'
import { INTERACTIVE_REGISTRY, isUnfinished, LOOK_AT, OBJECT_PANELS, objectOfWorkspace, ZOOM_TO, type InteractiveId } from './interactions'
import { PipBattery } from '../../pip/ui/PipBattery'
import { PipGame } from '../../pip/game/PipGame'
import { FixBoxes } from './FixBoxes'
import { usePinchZoom } from './usePinchZoom'
import { usePipRoomTour } from '../../pip/ui/usePipRoomTour'
import { detectWebGL, useVision, VisionProvider } from './VisionContext'
import { WorkspaceModal } from './studio/WorkspaceModal'
import { isStudying } from '../../pip/room/studySession'
import { requestHandsGame, watchHandsMoment } from '../../pip/hands/bridge'
import { gameInviter, type Inviting, macbookInviter } from '../../pip/room/invite'
import { reviewInviter, shakyLesson, weekInviter } from '../../pip/room/reviewInvite'
import { askAfterStudy, studiedScope } from '../../pip/room/studyEnd'
import { endPeek, showPeek } from '../../pip/room/peek'
import { attachStudyNotebook, LESSON_QUESTIONS, type QuizScope, requestQuiz } from '../../pip/quiz/bridge'
import { FOCUS_LINES } from './focusSession'
import { strumGuitar } from './strum'
import { pipTone } from '../../pip/ui/CornerPip'
import { PipPeek } from '../../pip/ui/PipPeek'
import { playPipBeat, playPipEmotionSound, playPipSeekSound } from '../../pip/ui/pipVoice'
import { PipSeekHud } from '../../pip/ui/PipSeekHud'
import { attachSeekRoom, reportSeekEvent, requestSeekGame, watchSeekEvent } from '../../pip/room/seek'
import { getLevel, noteGame } from '../../pip/game/level'
import { createSeekGame, lineText, SEEK_SPOT_IDS, type SeekSnapshot } from '../../pip/room/seekGame'
import { BookshelfView, type TakenBook } from './popup/BookshelfView'
import { CircuitView } from './circuit/CircuitView'
import { TypingView } from './typing/TypingView'
import { isNotebook } from './notebook/book'
import { NotebookView } from './notebook/NotebookView'
import { ObjectPopup } from './popup/ObjectPopup'
import { ObjectView } from './popup/ObjectView'
import { PaintView } from './robot/PaintView'
import { RobotView } from './robot/RobotView'
import { getWorkshop, isRobotThing, nextRobotStop } from './robot/workshop'
import { getRobotData } from '../../shared/robot/robotStore'
import { MobileInteractionDock } from './MobileInteractionDock'
import { RoomHotspots, type CursorPoint } from './RoomHotspots'
import { musicEngine } from './music/musicEngine'
import { attachBookRoom, takePendingBookRequest, type BookOpenRequest } from '../../pip/library/bookChannel'
import { isKnocked, requestBondGreet, requestMove, requestProp, requestRight, requestWake, watchMischief, type MischiefEvent } from '../../pip/room/labMischief'
import {
  dialogueHistoryStore,
  CRAFTING_IN_ROOM,
  createCraftingTalk,
  createNudger,
  faceForTone,
  faceWhileSaying,
  feelingsOverrideBond,
  getPipMood,
  getPipPresence,
  favoriteWorkspace,
  getPipBattery,
  getPipRoomVisits,
  getWorkspaceDisplayName,
  isLateNightHour,
  isPositiveTone,
  isRoomAsleep,
  loadIntroduced,
  loadUsed,
  macStudioLine,
  pickDeskBrag,
  pickNearbyIntro,
  pickUnfinishedNearby,
  saveIntroduced,
  saveUsed,
  pipActsAlone,
  pipBondStore,
  PipDialogue,
  PipIdleBudget,
  pipMayTalk,
  refreshPipMood,
  rousePip,
  toneFor,
  usePipRoomShell,
  watchPipBattery,
  watchPipMood,
  watchPipPresence,
  type NextThing,
  type Pip3DEmotionId,
  type PipBatterySnapshot,
  type PipMoodId,
  type PokeStage,
  type SpokenSequence,
} from '../../pip'
import { softlabCore, type CoreEventMap } from '../../shared/core'
import { Pip3DBubble, type Pip3DBubbleAction } from '../../pip/ui/Pip3DBubble'

/** No key, click or pointer move for this long: the visitor is sitting still. */
export const IDLE_AFTER_MS = 55_000
export const ROOM_MOOD_SPEECH_GAP_MS = 18_000
export const ROOM_IDLE_SPEECH_GAP_MS = 36_000
/** PIP teasing the visitor to try something, unasked: not more often than this. */
const ROOM_NUDGE_GAP_MS = 30_000

const RoomScene = lazy(() => import('../scene/RoomScene'))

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
  /** What the camera is up close to while `view` focuses. */
  lookAt: InteractiveId
  setLookAt: (id: InteractiveId) => void
  /** The same, unless it is the main display, or nothing. */
  viewedObject: InteractiveId | null
  onSceneReady: () => void
  onSceneError: (msg: string) => void
  onAssetsProgress?: (progress: AssetProgress) => void
  onExitToTerminal: () => void
}

/** What is of use without 3D: the clock, the music and the Mac Studio by their panels, the bookcase by its books, the keyboard by its lessons, the circuit bench. */
const NEEDS_NO_3D: ReadonlySet<InteractiveId> = new Set(['bench-notebook', 'bookshelf', 'clock', 'compute_node', 'keyboard', 'notebook', 'pcb-bench', 'speakers', 'turntable'])

function VisionRoomShell({
  visible,
  revealStage,
  reconstructionRef,
  view,
  setView,
  lookAt,
  setLookAt,
  viewedObject,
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
  const [roomToast, setRoomToast] = useState<string | null>(null)
  const phoneGuard = useSyncExternalStore(watchPhoneGuard, getPhoneGuard)
  const toastTimerRef = useRef<number | null>(null)
  const [copiedFallbackUrl, setCopiedFallbackUrl] = useState<'idle' | 'copied' | 'error'>('idle')
  const [hoveredObject, setHoveredObject] = useState<InteractiveId | null>(null)
  const [hotspotHoveredId, setHotspotHoveredId] = useState<InteractiveId | null>(null)
  const [cursorPos, setCursorPos] = useState<CursorPoint | null>(null)
  // While the pointer is on PIP, its label rides on PIP's head (canvas pixels) instead of the pointer.
  const [pipAnchor, setPipAnchor] = useState<{ x: number; y: number } | null>(null)
  const [pipBubblePos, setPipBubblePos] = useState<{ x: number; y: number } | null>(null)
  const [pipSpeech, setPipSpeech] = useState<{ id: number; mood: PipMoodId | Pip3DEmotionId; lines: string[]; action?: Pip3DBubbleAction; secondary?: Pip3DBubbleAction; focus?: InteractiveId } | null>(null)
  const seekGameRef = useRef<ReturnType<typeof createSeekGame> | null>(null)
  if (!seekGameRef.current) {
    seekGameRef.current = createSeekGame({
      anchorOf: id => INTERACTIVE_REGISTRY[id]?.anchor ?? null,
      placeOf: id => SEEK_HIDEOUTS[id] ?? null,
      nameOf: id => [INTERACTIVE_REGISTRY[id].name.vi, INTERACTIVE_REGISTRY[id].name.en],
    })
  }
  const [seekSnap, setSeekSnap] = useState<SeekSnapshot>(() => seekGameRef.current!.getSnapshot())
  const [seekReveal, setSeekReveal] = useState<{ spot: InteractiveId; seq: number } | null>(null)
  const seekSeqRef = useRef(0)
  const seekSnapRef = useRef(seekSnap)
  seekSnapRef.current = seekSnap
  const seekArmedRef = useRef(false)
  const seekPlaying = seekSnap.phase === 'countdown' || seekSnap.phase === 'seeking'
  const seekOpen = seekSnap.phase !== 'idle'
  const seekOpenRef = useRef(seekOpen)
  seekOpenRef.current = seekOpen
  const stopSeekRef = useRef<(announceStop?: boolean) => void>(() => {})
  const [fallen, setFallen] = useState<FallenItem[]>([])
  const [pipBattery, setPipBattery] = useState<PipBatterySnapshot>(() => getPipBattery())
  const [pipBatteryPeek, setPipBatteryPeek] = useState(false)
  /** The spray booth is open, over the view of the robot. */
  const [painting, setPainting] = useState(false)
  const pipPresence = useSyncExternalStore(watchPipPresence, getPipPresence)
  const pipTalks = pipMayTalk(pipPresence)
  const showPipBattery = pipPresence.visible && (pipBatteryPeek || pipBattery.charging || pipBattery.low)
  const pipBatteryPeekTimerRef = useRef<number | null>(null)
  const lastLowBatWarnAtRef = useRef(0)
  const lastCritBatAtRef = useRef(0)
  const autoDockChargingRef = useRef(false)
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({ width: 960, height: 640 })
  const pipSpeechIdRef = useRef(0)
  const lastPipSpokeAtRef = useRef(0)
  const lastUserActionAtRef = useRef(Date.now())
  const idleBudgetRef = useRef(new PipIdleBudget(IDLE_AFTER_MS))
  const lastScrollAtRef = useRef(0)
  const lastKeyAtRef = useRef(0)
  const recentRoomClicksRef = useRef<{ id: InteractiveId; at: number }[]>([])
  const greetedRoomRef = useRef(false)
  const prevMusicPlayingRef = useRef(false)
  const pipDialogueRef = useRef<PipDialogue | null>(null)
  if (!pipDialogueRef.current) pipDialogueRef.current = new PipDialogue(dialogueHistoryStore('softlab.pip.said.room.v1'))
  const { reducedMotion, handleHeadPat, handlePokeAnnoy } = usePipRoomShell()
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

  usePinchZoom(visible && revealStage === 'active', command)

  const { controls } = usePublicControls()
  const focusMonitor = useCallback(() => {
    setLookAt('main_computer')
    setView(failed ? 'room' : 'focusing')
  }, [failed, setView, setLookAt])

  /** Opens an object's popup, takes it out of the room, or brings the camera up to it. Without 3D some still have their panel (NEEDS_NO_3D). */
  const { openObject, setExpanded, closeWorkspace } = vision
  const [covered, setCovered] = useState(0)
  // The held object taken apart, and the piece pointed at. Each object comes out whole.
  const [apart, setApart] = useState(false)
  const [part, setPart] = useState<PartName | null>(null)
  // The bookcase: the book pointed at, the one taken from it, and where the bookcase stands meanwhile.
  const [nearBook, setNearBook] = useState<string | null>(null)
  const [takenBook, setTakenBook] = useState<TakenBook | null>(null)
  const [shelfAside, setShelfAside] = useState<Area | null>(null)
  const bookReqSeqRef = useRef(0)
  const pendingBookRef = useRef<BookOpenRequest | null>(null)
  const shelf = useMemo(() => ({
    lang, near: nearBook, out: takenBook?.id ?? null, open: takenBook?.open ?? false, aside: shelfAside,
    onBook: (id: string) => setTakenBook({ id, open: false }), onNear: setNearBook,
  }), [lang, nearBook, takenBook, shelfAside])
  useEffect(() => () => {
    setApart(false)
    setPart(null)
    setNearBook(null)
    setTakenBook(null)
    setShelfAside(null)
    setPainting(false)
  }, [viewedObject])
  const showObject = useCallback((asked: InteractiveId) => {
    // No robot yet: to where there is something to do for it.
    const id = asked === 'my-robot' && !getRobotData().robot && !getWorkshop().assembling ? nextRobotStop() : asked
    if (!LOOK_AT.has(id) && !ZOOM_TO.has(id)) return openObject(id)
    if (!toolAvailable(controls, INTERACTIVE_REGISTRY[id].workspace) || (failed && !NEEDS_NO_3D.has(id))) return
    setLookAt(id)
    setView(failed ? 'focused' : 'focusing')
  }, [controls, failed, openObject, setLookAt, setView])

  const openBookFromChannel = useCallback((req: BookOpenRequest) => {
    if (!toolAvailable(controlsRef.current, INTERACTIVE_REGISTRY.bookshelf.workspace)) return
    setExpanded(false)
    closeWorkspace()
    if (viewedObject === 'bookshelf') {
      setTakenBook({
        id: req.bookId,
        open: true,
        initialDay: req.day,
        requestSeq: ++bookReqSeqRef.current,
      })
      return
    }
    pendingBookRef.current = req
    setLookAt('bookshelf')
    setView(failed ? 'focused' : 'focusing')
  }, [closeWorkspace, failed, setExpanded, setLookAt, setView, viewedObject])

  // From PIP's app, after the questions at the end of a study session.
  const [writeToday, setWriteToday] = useState(false)
  useEffect(() => attachStudyNotebook(() => {
    setWriteToday(true)
    setExpanded(false)
    closeWorkspace()
    showObject('notebook')
  }), [closeWorkspace, setExpanded, showObject])

  // Attach the room end of the 'pip read' book channel while 01 / lab is live.
  useEffect(() => attachBookRoom({ openBook: openBookFromChannel }), [openBookFromChannel])

  // Consume any 'pip read' request queued from the Terminal once the room is revealed and ready.
  useEffect(() => {
    if (!visible || revealStage !== 'active' || (!ready && !failed)) return
    const queued = takePendingBookRequest()
    if (queued) {
      openBookFromChannel(queued)
    } else if (pendingBookRef.current && viewedObject !== 'bookshelf') {
      // StrictMode remount recovery: if mount 1 already consumed the channel request, ensure shelf focus completes.
      openBookFromChannel(pendingBookRef.current)
    }
  }, [visible, revealStage, ready, failed, viewedObject, openBookFromChannel])

  // Once the bookshelf view is active, pull and open the book requested via 'pip read'.
  useEffect(() => {
    if (viewedObject !== 'bookshelf' || !pendingBookRef.current) return
    const req = pendingBookRef.current
    pendingBookRef.current = null
    setTakenBook({
      id: req.bookId,
      open: false,
      initialDay: req.day,
      requestSeq: ++bookReqSeqRef.current,
    })
  }, [viewedObject])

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
      if (e.key !== 'Escape') return
      if (seekOpenRef.current && !vision.expanded && !vision.activeWorkspace) {
        e.preventDefault()
        stopSeekRef.current(seekSnapRef.current.phase === 'countdown' || seekSnapRef.current.phase === 'seeking')
        return
      }
      if (painting) {
        setPainting(false)
        return
      }
      if (!vision.expanded && !vision.activeWorkspace && !takenBook && (view === 'focusing' || view === 'focused')) {
        unfocusMonitor()
      }
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [vision.expanded, vision.activeWorkspace, takenBook, painting, view, unfocusMonitor])

  const controlsRef = useRef<PublicControls>(controls)
  controlsRef.current = controls
  const openStudio = () => {
    vision.setExpanded(true)
  }
  const handleExit = () => {
    stopSeekRef.current(false)
    vision.webcam.stop()
    musicEngine.stopAndCleanup()
    vision.setExpanded(false)
    vision.closeWorkspace()
    endTour()
    onExitToTerminal()
  }
  const exitRef = useRef(handleExit)
  exitRef.current = handleExit

  const showRoomToast = useCallback((text: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    setRoomToast(text)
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
  const pipSpeechActiveRef = useRef(false)
  pipSpeechActiveRef.current = pipSpeech !== null
  /** Whether PIP may do something nobody asked for now: the room is in view, the visitor is not typing, and PIP is free to. */
  const canPipAct = useCallback(() => {
    const now = Date.now()
    if (!speakGateRef.current || tourActiveRef.current || seekOpenRef.current || isStudying() || isRoomAsleep() || !pipActsAlone(getPipPresence())) return false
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

  // What PIP answers to a click on its dock, or says of the clock's timer: said once the room is in view, not behind a popup.
  const heldLineRef = useRef<(SpokenSequence & { next?: () => NextThing | null; action?: Pip3DBubbleAction; secondary?: Pip3DBubbleAction }) | null>(null)

  const clearPipSpeech = useCallback(() => setPipSpeech(null), [])
  // The speech whose last line is up: what it is about is outlined from then on, not while PIP is on about something else.
  const [lastLineOf, setLastLineOf] = useState(0)
  const pipSpeechId = pipSpeech?.id ?? 0
  const handleLastLine = useCallback(() => setLastLineOf(pipSpeechId), [pipSpeechId])
  const clickFromPipRef = useRef<(id: InteractiveId) => void>(() => {})

  const emitPipSequence = useCallback((seq: SpokenSequence, opts?: { urgent?: boolean; always?: boolean; minGapMs?: number; action?: Pip3DBubbleAction; secondary?: Pip3DBubbleAction; focus?: InteractiveId; next?: () => NextThing | null }) => {
    // Drop lines while the tour owns the bubble or the room is out of view; held lines wait in heldLineRef.
    if (!speakGateRef.current || tourActiveRef.current || !pipMayTalk(getPipPresence())) return false
    const now = Date.now()
    const minGap = opts?.minGapMs ?? 14_000
    if (!opts?.urgent && now - lastPipSpokeAtRef.current < minGap) return false
    // Whatever the occasion, two lines at most to someone sitting still, but for what they asked to be told.
    const may = (lines: string[]) => opts?.always ? lines : lines.slice(0, idleBudgetRef.current.take(lines.length, lastUserActionAtRef.current, now))
    const lines = may(seq.lines)
    // Then what to try next, with a button that clicks it.
    const next = lines.length === seq.lines.length ? opts?.next?.() : null
    const tried = next ? may([next.text]) : []
    if (lines.length + tried.length === 0) return false
    const nextUp = tried.length > 0 ? next : null
    lastPipSpokeAtRef.current = now
    pipSpeechIdRef.current += 1
    const mood = seq.tone ? seq.mood : faceWhileSaying(seq.mood, getPipMood().feelings)
    setPipSpeech({
      id: pipSpeechIdRef.current, mood, lines: [...lines, ...tried],
      action: nextUp ? { label: lang === 'vi' ? 'Bấm thử' : 'Try it', onClick: () => { setPipSpeech(null); clickFromPipRef.current(nextUp.id) } } : opts?.action,
      secondary: opts?.secondary,
      focus: nextUp?.id ?? opts?.focus,
    })
    return true
  }, [lang])

  const { focusMoment } = vision
  const saidFocusRef = useRef(focusMoment)
  useEffect(() => {
    if (saidFocusRef.current === focusMoment) return
    saidFocusRef.current = focusMoment
    if (!focusMoment) return
    const studied = focusMoment === 'done' ? studiedScope(getRoomState().timer.minutes) : null
    if (studied) {
      // Time is up on a lesson: PIP asks three questions about it. Over an open book it looks in from the top.
      const text = askAfterStudy(studied.lessons, lang)
      const answer = (quiz: boolean) => () => {
        heldLineRef.current = null
        setPipSpeech(null)
        if (quiz) requestQuiz(studied)
      }
      const action = { label: lang === 'vi' ? 'Hỏi đi' : 'Ask me', onClick: answer(true) }
      const secondary = { label: lang === 'vi' ? 'Nghỉ đã' : 'Break first', onClick: answer(false) }
      heldLineRef.current = { lineId: 'focus_quiz', mood: 'excited', style: 'nosy', lines: [text], action, secondary }
      if (viewedObject) showPeek({ text, face: 'excited', answers: [action, secondary] })
      return
    }
    // With the clock's panel open the line is in the panel, not said again once it closes.
    const inPanel = viewedObject === 'clock' && (focusMoment === 'done' || focusMoment === 'breakOver')
    heldLineRef.current = inPanel ? null : { lineId: `focus_${focusMoment}`, mood: 'happy', style: 'nosy', lines: [FOCUS_LINES[focusMoment][lang]] }
  }, [focusMoment, lang, viewedObject])

  // Woken by a lamp or the timer rather than at the Mac Studio, where PIP is in the corner to say so: its word waits for the room.
  const { asleep } = vision
  const sleptRef = useRef(asleep)
  useEffect(() => {
    if (sleptRef.current === asleep) return
    sleptRef.current = asleep
    if (asleep || viewedObject === 'compute_node' || heldLineRef.current) return
    const line = macStudioLine({ kind: 'room', asleep: false }, lang, pipTone())
    if (line) heldLineRef.current = { lineId: 'room_wake', mood: 'sleepy', style: 'nosy', lines: [line] }
  }, [asleep, lang, viewedObject])

  const isShown = useCallback(
    (id: InteractiveId) => toolAvailable(controlsRef.current, INTERACTIVE_REGISTRY[id].workspace) && !missingObjects.includes(id),
    [missingObjects],
  )
  const isShownRef = useRef(isShown)
  isShownRef.current = isShown

  // What the visitor has used, and what PIP teases them to try next.
  const pipNearRef = useRef<string | null>(null)
  const usedRef = useRef<Set<InteractiveId> | null>(null)
  const [nudger] = useState(() => createNudger())
  const markUsed = useCallback((id: InteractiveId) => {
    const used = (usedRef.current ??= loadUsed())
    if (used.has(id)) return
    used.add(id)
    saveUsed(used)
  }, [])
  const nextThing = useCallback((not?: InteractiveId) => nudger.next(lang, {
    stop: pipNearRef.current,
    used: (usedRef.current ??= loadUsed()),
    // A click on a knocked-over mug mends it: no moment to say what the mug does.
    isShown: id => isShownRef.current(id) && !(id === 'coffee' && isKnocked('mug')),
  }, not), [lang, nudger])
  const tour = usePipRoomTour(lang, isShown)
  const { end: endTour } = tour
  tourActiveRef.current = tour.active
  // The tour takes over the bubble; whatever was said before or during it is stale afterwards.
  useEffect(() => setPipSpeech(null), [tour.active])

  const stopSeek = useCallback((announceStop = false) => {
    const game = seekGameRef.current
    if (!game) return
    const { snapshot, wasActive, line } = game.stop(announceStop)
    seekArmedRef.current = false
    setSeekSnap(snapshot)
    if (!wasActive) return
    reportSeekEvent({ kind: 'stopped' })
    if (announceStop && line) {
      emitPipSequence(
        {
          lineId: `seek_stop_${snapshot.lineSeq}`,
          mood: 'happy',
          style: 'tease',
          lines: [lineText(line, lang)],
        },
        { urgent: true, always: true },
      )
    }
  }, [lang, emitPipSequence])
  stopSeekRef.current = stopSeek

  const startSeek = useCallback(() => {
    if (failed || !ready || !visible || vision.asleep) return false
    const available = SEEK_SPOT_IDS.filter(id => isShownRef.current(id))
    if (available.length === 0) return false
    rousePip()
    closeWorkspace()
    setExpanded(false)
    endTour()
    setView('room')
    command.current?.('reset')
    setPipSpeech(null)
    heldLineRef.current = null
    setHoveredObject(null)
    setHotspotHoveredId(null)
    setCursorPos(null)
    setPipAnchor(null)
    seekArmedRef.current = false
    const next = seekGameRef.current!.start(Date.now(), available, getLevel('seek'))
    setSeekSnap(next)
    reportSeekEvent({ kind: 'started' })
    return true
  }, [failed, ready, visible, vision.asleep, closeWorkspace, setExpanded, endTour, setView])

  /** A guess at hide-and-seek: an object, or PIP itself, which is its own hiding place. */
  const guessSeek = useCallback((id: InteractiveId) => {
    const { snapshot, result } = seekGameRef.current!.guess(id, Date.now())
    setSeekSnap(snapshot)
    if (result.kind === 'wrong') {
      playPipSeekSound(result.sneaked ? 'giggle' : result.temp)
    } else if (result.kind === 'found') {
      playPipSeekSound('found')
      seekSeqRef.current += 1
      setSeekReveal({ spot: result.spot, seq: seekSeqRef.current })
      reportSeekEvent({ kind: 'found', spot: result.spot, guesses: result.guesses, fast: result.fast })
    } else if (result.kind === 'lost') {
      playPipSeekSound('pip_won')
      seekSeqRef.current += 1
      setSeekReveal({ spot: result.spot, seq: seekSeqRef.current })
      reportSeekEvent({ kind: 'pip_won', spot: result.spot, reason: result.reason })
    }
  }, [])

  useEffect(() => attachSeekRoom({ startSeek }), [startSeek])

  // End hide-and-seek cleanly if the visitor opens a popup, puts the room or PIP to sleep, hides PIP, starts the tour, or leaves.
  useEffect(() => {
    if (!seekOpen) {
      seekArmedRef.current = false
      return
    }
    const interrupted =
      !visible ||
      view !== 'room' ||
      vision.openedObject !== null ||
      vision.expanded ||
      vision.asleep ||
      pipPresence.asleep ||
      !pipPresence.visible ||
      tour.active
    if (!interrupted) {
      seekArmedRef.current = true
      return
    }
    if (seekArmedRef.current) stopSeek(false)
  }, [seekOpen, visible, view, vision.openedObject, vision.expanded, vision.asleep, pipPresence.asleep, pipPresence.visible, tour.active, stopSeek])

  // Drive the countdown, the giveaways and the timeout of hide-and-seek while it is on.
  useEffect(() => {
    if (!seekPlaying) return
    const id = window.setInterval(() => {
      const { snapshot, events } = seekGameRef.current!.tick(Date.now())
      setSeekSnap(snapshot)
      for (const ev of events) {
        if (ev.kind === 'countdown') {
          playPipBeat(ev.step === 3 ? 0 : ev.step === 2 ? 1 : 2)
        } else if (ev.kind === 'seeking') {
          playPipEmotionSound('excited')
        } else if (ev.kind === 'giveaway' || ev.kind === 'sneaked') {
          playPipSeekSound('giggle')
        } else if (ev.kind === 'lost') {
          playPipSeekSound('pip_won')
          seekSeqRef.current += 1
          setSeekReveal({ spot: ev.spot, seq: seekSeqRef.current })
          reportSeekEvent({ kind: 'pip_won', spot: ev.spot, reason: ev.reason })
        }
      }
    }, 200)
    return () => window.clearInterval(id)
  }, [seekPlaying])

  useEffect(() => () => {
    if (seekSnapRef.current.phase !== 'idle') {
      seekGameRef.current?.stop(false)
      reportSeekEvent({ kind: 'stopped' })
    }
  }, [])

  // What casablanca. is still making: a word about each once a visit, as PIP walks by it or once its popup has closed.
  const craftingToldRef = useRef(new Set<InteractiveId>())
  const [craftingTalk] = useState(() => createCraftingTalk(CRAFTING_IN_ROOM))
  // Something was just put back: what else it does, and the first time also what to try next.
  const shownObject = vision.openedObject ?? viewedObject
  const lastShownRef = useRef<InteractiveId | null>(null)
  const putBackRef = useRef(new Set<InteractiveId>())
  useEffect(() => {
    const back = lastShownRef.current
    lastShownRef.current = shownObject
    if (shownObject) markUsed(shownObject)
    // What was said in there, or asked of PIP, comes first; asleep, playing hide-and-seek or counting down, it keeps quiet.
    if (shownObject || !back || heldLineRef.current || tourActiveRef.current || seekOpenRef.current || isRoomAsleep() || isStudying()) return
    const tone = pipTone()
    if (!tone || tone === 'huffy' || tone === 'hurt') return
    const first = !putBackRef.current.has(back)
    putBackRef.current.add(back)
    const unfinished = isUnfinished(back)
    if (unfinished && craftingToldRef.current.has(back)) return
    craftingToldRef.current.add(back)
    const line = unfinished ? craftingTalk(lang, back) : nudger.more(lang, back)
    heldLineRef.current = {
      lineId: `back_${back}`, mood: faceForTone(tone, getPipMood().feelings), style: 'tease',
      lines: line ? [line] : [],
      next: first || !line ? () => nextThing(back) : undefined,
    }
  }, [shownObject, lang, markUsed, craftingTalk, nudger, nextThing])

  useEffect(() => {
    const line = heldLineRef.current
    if (!inRoom || !ready || failed || tour.active || seekOpen || !line) return
    heldLineRef.current = null
    endPeek()
    emitPipSequence(line, { urgent: true, always: true, next: line.next, action: line.action, secondary: line.secondary })
  }, [inRoom, ready, failed, tour.active, seekOpen, focusMoment, asleep, emitPipSequence])
  const showObjectRef = useRef(showObject)
  showObjectRef.current = showObject
  const openFromPip = useCallback((id: InteractiveId) => {
    setPipSpeech(null)
    showObjectRef.current(id)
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
    // Before a typing lesson, which keeps its keys from the rest of the room.
    window.addEventListener('keydown', onKey, { passive: true, capture: true })
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('pointerdown', onPointer, { passive: true })
    window.addEventListener('pointermove', onPointer, { passive: true })
    window.addEventListener('wheel', onPointer, { passive: true, capture: true })
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('wheel', onPointer, { capture: true })
    }
  }, [])

  useEffect(() => {
    void musicEngine.hydrate()
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
      if (pipBatteryPeekTimerRef.current) window.clearTimeout(pipBatteryPeekTimerRef.current)
      musicEngine.stopAndCleanup()
    }
  }, [])

  // Subscribe to PIP's shared battery: <20% complains & slows down, <10% auto-docks until 100% full.
  useEffect(() => watchPipBattery(snap => {
    setPipBattery(snap)
    const now = Date.now()
    const dlg = pipDialogueRef.current
    if (snap.critical && !snap.charging && canPipAct()) {
      autoDockChargingRef.current = true
      if (dlg && now - lastCritBatAtRef.current >= 60_000) {
        lastCritBatAtRef.current = now
        emitPipSequence(dlg.speakBattery('critical', lang), { urgent: true })
      }
    } else if (snap.low && !snap.critical && !snap.charging && canPipSpeakFreely()) {
      if (dlg && now - lastLowBatWarnAtRef.current >= 75_000) {
        lastLowBatWarnAtRef.current = now
        emitPipSequence(dlg.speakBattery('low', lang), { urgent: true })
      }
    } else if (autoDockChargingRef.current && snap.energy >= 0.995) {
      autoDockChargingRef.current = false
      if (dlg && canPipSpeakFreely()) {
        emitPipSequence(dlg.speakBattery('full', lang), { urgent: true })
      }
    }
  }), [lang, canPipAct, canPipSpeakFreely, emitPipSequence])

  // PIP introduces a thing once, when its stroll brings it up to it: never from across the room.
  const introducedRef = useRef<Set<InteractiveId> | null>(null)
  const braggedRef = useRef(new Set<string>())
  const handlePipNear = useCallback((stop: string | null) => {
    pipNearRef.current = stop
    if (stop === null || !canPipSpeakFreely()) return
    const introduced = (introducedRef.current ??= loadIntroduced())
    const intro = pickNearbyIntro(
      stop, introduced,
      // A click on a knocked-over mug mends it: no moment to say what the mug does.
      id => isShownRef.current(id) && !(id === 'coffee' && isKnocked('mug')),
    )
    if (!intro) {
      const feelings = getPipMood().feelings
      const tone = feelings ? toneFor(feelings).tone : 'warm'
      const brag = isPositiveTone(tone) ? pickDeskBrag(stop, braggedRef.current) : null
      if (brag && emitPipSequence({ lineId: `brag_${brag.id}`, mood: faceForTone(tone, feelings), style: 'brag', lines: [brag[lang]] }, { minGapMs: 12_000 })) {
        braggedRef.current.add(brag.id)
      }
      const unfinished = !brag && isPositiveTone(tone) ? pickUnfinishedNearby(stop, craftingToldRef.current, isShownRef.current) : null
      if (unfinished && emitPipSequence({ lineId: `crafting_${unfinished}`, mood: faceForTone(tone, feelings), style: 'brag', lines: [craftingTalk(lang, unfinished)] }, { minGapMs: 12_000, next: () => nextThing(unfinished) })) {
        craftingToldRef.current.add(unfinished)
      }
      return
    }
    const said = emitPipSequence(
      { lineId: `intro_${intro.id}`, mood: 'curious', style: 'tease', lines: [intro[lang]] },
      { minGapMs: 12_000, focus: intro.id },
    )
    if (!said) return
    introduced.add(intro.id)
    saveIntroduced(introduced)
  }, [lang, canPipSpeakFreely, emitPipSequence, craftingTalk, nextThing])

  // Late at night PIP says once to get some rest; after that it is itself again.
  const saidLateRef = useRef(false)
  // Greeting on entering the 3D room: follows PIP's real feelings, with favorite/late-night only when upbeat.
  useEffect(() => {
    if (!ready || !visible || failed || greetedRoomRef.current) return
    // Waiting for the room to load is not sitting still.
    lastUserActionAtRef.current = Date.now()
    // Tried a few times: something PIP happened to be saying would else cost the visitor the greeting. Later it is no greeting.
    const until = Date.now() + 20_000
    const timer = window.setInterval(() => {
      if (greetedRoomRef.current || Date.now() > until) {
        window.clearInterval(timer)
        return
      }
      if (!canPipSpeakFreely() || !pipDialogueRef.current || pipSpeechActiveRef.current) return
      greetedRoomRef.current = true
      const now = Date.now()
      // Returning visitor after >= 30 min away: one tailored opening line from bond memory.
      if (pipBondStore.hasPendingReturnGreeting()) {
        const greeting = pipBondStore.consumePendingReturnGreeting(lang, now)
        if (greeting) {
          requestBondGreet(greeting.stance)
          const said = emitPipSequence(
            {
              lineId: greeting.lineId,
              mood: greeting.mood,
              tone: greeting.stance === 'cool' ? 'huffy' : greeting.stance === 'eager' ? 'hyped' : 'warm',
              style: greeting.style,
              lines: [greeting.text],
            },
            { urgent: true, next: greeting.stance === 'cool' ? undefined : () => nextThing() },
          )
          if (said) playPipEmotionSound(greeting.mood)
          return
        }
      }
      const feelings = getPipMood().feelings
      const tone = feelings ? toneFor(feelings).tone : 'warm'
      const late = isLateNightHour(now)
      const favorite = late || !isPositiveTone(tone) ? null : favoriteWorkspace(getPipRoomVisits())
      const favoriteObject = favorite && objectOfWorkspace(favorite)
      if (favorite && favoriteObject && toolAvailable(controlsRef.current, favorite)) {
        const name = getWorkspaceDisplayName(favorite, lang)
        emitPipSequence(
          {
            lineId: 'habit_favorite',
            mood: faceForTone(tone, feelings),
            style: 'nosy',
            lines: [lang === 'vi' ? `Lại ghé nè! Nay vẫn ${name} như mọi khi hả?` : `Back again! ${name} as usual?`],
          },
          { urgent: true, action: { label: lang === 'vi' ? 'Mở' : 'Open', onClick: () => openFromPip(favoriteObject) } },
        )
        return
      }
      const caring = late && (isPositiveTone(tone) || tone === 'drowsy')
      const seq = pipDialogueRef.current.speakSituation(caring ? 'late_night' : 'room_enter', lang, { nowMs: now, feelings })
      if (caring) saidLateRef.current = true
      emitPipSequence(seq, { urgent: true, next: !caring && isPositiveTone(tone) ? () => nextThing() : undefined })
    }, 1400)
    return () => window.clearInterval(timer)
  }, [ready, visible, failed, canPipSpeakFreely, emitPipSequence, lang, openFromPip, nextThing])

  /** In a good mood PIP does not talk about its mood: it teases the visitor to try something. */
  const teaseToTry = useCallback((feelings: ReturnType<typeof getPipMood>['feelings']) => emitPipSequence(
    { lineId: 'nudge', mood: feelings ? faceForTone(toneFor(feelings).tone, feelings) : 'happy', style: 'tease', lines: [] },
    { minGapMs: ROOM_NUDGE_GAP_MS, next: () => nextThing() },
  ), [emitPipSequence, nextThing])

  const lastEmotion3dRef = useRef<Pip3DEmotionId>('happy')
  const pettingPipRef = useRef(false)

  // Sync 3D PIP's speech bubble & voice chirp whenever PIP's shared mood / 6-emotion state changes while the room is live.
  useEffect(() => watchPipMood((state, prevMood) => {
    const next3d = state.emotion3d?.emotion
    if (pettingPipRef.current) {
      // handlePetPip speaks and chirps once for the click itself; skip the synchronous mood-bridge echo.
      if (next3d) lastEmotion3dRef.current = next3d
      return
    }
    if (next3d && next3d !== lastEmotion3dRef.current) {
      lastEmotion3dRef.current = next3d
      if (speakGateRef.current && pipMayTalk(getPipPresence())) {
        playPipEmotionSound(next3d)
      }
    }
    if (state.mood === prevMood) return
    if (!canPipSpeakFreely() || !pipDialogueRef.current) return
    if (!state.feelings || isPositiveTone(toneFor(state.feelings).tone)) {
      teaseToTry(state.feelings)
      return
    }
    emitPipSequence(pipDialogueRef.current.speakSpontaneous(state.feelings, lang), { minGapMs: ROOM_MOOD_SPEECH_GAP_MS })
  }), [lang, canPipSpeakFreely, emitPipSequence, teaseToTry])

  // What PIP says as the lights change
  useEffect(() => softlabCore.readOnlyEvents.onAny(event => {
    const dlg = pipDialogueRef.current
    if (!dlg) return
    const now = event.timestamp
    if (event.type === 'room.preference.changed') {
      const p = event.payload as CoreEventMap['room.preference.changed']
      if (p.key === 'lighting_preset' || p.key === 'desk_lamp' || p.key === 'light_bar') {
        const turnedOff = p.value === false || p.value === 'night'
        if (canPipSpeakFreely()) {
          const feelings = getPipMood().feelings
          const upbeat = !feelings || isPositiveTone(toneFor(feelings).tone)
          if (turnedOff && !upbeat) return
          const seq = turnedOff
            ? dlg.speakTease('lights_off', lang, { nowMs: now })
            : dlg.speakSituation('lighting_change', lang, { nowMs: now })
          emitPipSequence(seq, { minGapMs: 11_000 })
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
      if (hiddenAt > 0 && Date.now() - hiddenAt >= 180_000 && canPipSpeakFreely() && pipDialogueRef.current && !pipSpeechActiveRef.current) {
        const now = Date.now()
        const feelings = refreshPipMood(now).feelings
        pipBondStore.startOrResumeVisit(now)
        if (pipBondStore.hasPendingReturnGreeting()) {
          const greeting = pipBondStore.consumePendingReturnGreeting(lang, now)
          if (greeting) {
            requestBondGreet(greeting.stance)
            const said = emitPipSequence(
              {
                lineId: greeting.lineId,
                mood: greeting.mood,
                tone: greeting.stance === 'cool' ? 'huffy' : greeting.stance === 'eager' ? 'hyped' : 'warm',
                style: greeting.style,
                lines: [greeting.text],
              },
              { urgent: true },
            )
            if (said) playPipEmotionSound(greeting.mood)
            hiddenAt = 0
            return
          }
        }
        const tone = feelings ? toneFor(feelings).tone : 'warm'
        const seq = isLateNightHour(now) && (isPositiveTone(tone) || tone === 'drowsy')
          ? pipDialogueRef.current.speakSituation('late_night', lang, { nowMs: now })
          : pipDialogueRef.current.speakGreeting(feelings, lang)
        emitPipSequence(seq, { urgent: true })
      }
      hiddenAt = 0
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [canPipSpeakFreely, emitPipSequence, lang])

  // One-time friendship stage celebration in 3D Room 01, waiting for a quiet moment.
  const speechClear = pipSpeech === null
  useEffect(() => {
    if (!ready || !visible || failed || !speechClear) return
    let timer: number | null = null
    const scheduleCheck = () => {
      if (timer !== null || pipBondStore.peekPendingCelebration() === null) return
      timer = window.setTimeout(() => {
        timer = null
        if (pipBondStore.peekPendingCelebration() === null) return
        if (!canPipSpeakFreely() || pipSpeechActiveRef.current) return
        if (feelingsOverrideBond(getPipMood().feelings)) return
        const cel = pipBondStore.consumePendingCelebration(lang)
        if (!cel) return
        const said = emitPipSequence(
          { lineId: `bond_stage_${cel.stage}`, mood: 'excited', tone: 'hyped', style: 'brag', lines: [cel.text] },
          { urgent: true },
        )
        if (said) {
          playPipEmotionSound('excited')
          requestMove('victory')
        }
      }, 2400)
    }
    scheduleCheck()
    const unsub = pipBondStore.subscribe(scheduleCheck)
    return () => {
      unsub()
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [ready, visible, failed, speechClear, lang, canPipSpeakFreely, emitPipSequence])

  // PIP asks the visitor into its MacBook and to one of its games, in a quiet moment.
  useEffect(() => watchHandsMoment(moment => {
    if (moment.kind === 'match_played') gameInviter.finished(Date.now(), moment.winner)
    if (moment.kind === 'says_played') gameInviter.finished(Date.now(), moment.record ? 'player' : 'pip', 'says')
  }), [])
  useEffect(() => watchSeekEvent(event => {
    if (event.kind === 'started') gameInviter.opened(Date.now())
    if (event.kind === 'found' || event.kind === 'pip_won') noteGame('seek', event.kind === 'found')
    if (event.kind === 'found' || event.kind === 'pip_won') gameInviter.finished(Date.now(), event.kind === 'found' ? 'player' : 'pip', 'seek')
  }), [])
  useEffect(() => { if (vision.handsGame) gameInviter.opened(Date.now()) }, [vision.handsGame])
  useEffect(() => { if (vision.openedObject && OBJECT_PANELS[vision.openedObject] === 'pip') macbookInviter.done() }, [vision.openedObject])
  useEffect(() => {
    if (!ready || !visible || failed) return
    const vi = lang === 'vi'
    const macbookOpens = () => toolAvailable(controlsRef.current, INTERACTIVE_REGISTRY.macbook.workspace)
    const review = (scope: QuizScope | null): Pip3DBubbleAction => ({
      label: vi ? 'Ôn luôn' : 'Review now', onClick: () => { setPipSpeech(null); requestQuiz(scope) },
    })
    /** The first that is due and possible is asked; `action` is what a yes does, null when there is nothing to say yes to. */
    const invitations: { id: string; inviter: Inviting; focus?: InteractiveId; possible: () => boolean; action: () => Pip3DBubbleAction | null }[] = [
      {
        id: 'week_recap', inviter: weekInviter, possible: macbookOpens,
        action: () => {
          const lesson = shakyLesson()
          return lesson && review({ lessons: [lesson], count: LESSON_QUESTIONS })
        },
      },
      { id: 'review_invite', inviter: reviewInviter, possible: macbookOpens, action: () => review(null) },
      {
        id: 'macbook_invite', inviter: macbookInviter, focus: 'macbook',
        possible: () => isShownRef.current('macbook'),
        action: () => ({ label: vi ? 'Mở MacBook' : 'Open the MacBook', onClick: () => openFromPip('macbook') }),
      },
      {
        id: 'game_invite', inviter: gameInviter,
        possible: () => toolAvailable(controlsRef.current, 'vision_workspace'),
        action: () => ({
          label: vi ? 'Chơi luôn' : 'Let’s play',
          onClick: () => { setPipSpeech(null); if (gameInviter.game === 'seek') requestSeekGame(); else requestHandsGame(gameInviter.game) },
        }),
      },
    ]
    for (const { inviter } of invitations) inviter.arrive(Date.now())
    const timer = window.setInterval(() => {
      const now = Date.now()
      const invitation = invitations.find(({ inviter, possible }) => inviter.due(now) && possible())
      if (!invitation || !canPipSpeakFreely() || pipSpeechActiveRef.current || now - lastPipSpokeAtRef.current < 10_000) return
      const { id, inviter, focus } = invitation
      const action = invitation.action()
      const feelings = getPipMood().feelings
      const face = feelings ? faceForTone(toneFor(feelings).tone, feelings) : 'excited'
      const said = emitPipSequence(
        { lineId: id, mood: face, style: 'tease', lines: [...inviter.lines(lang, feelings)] },
        {
          urgent: true,
          focus,
          action: action ?? undefined,
          secondary: {
            label: action ? (vi ? 'Để sau' : 'Later') : (vi ? 'Ok nè' : 'Okay'),
            onClick: () => {
              setPipSpeech(null)
              inviter.later(Date.now())
            },
          },
        },
      )
      if (!said) return
      inviter.asked(now)
      // One thing at a time: the others wait their turn.
      for (const other of invitations) if (other.inviter !== inviter && other.inviter.due(now)) other.inviter.later(now)
      playPipEmotionSound(face)
      requestMove('wiggle')
    }, 3000)
    return () => window.clearInterval(timer)
  }, [ready, visible, failed, canPipSpeakFreely, emitPipSequence, lang, openFromPip])

  // Gentle idle / late-night check when user sits still in the 3D room
  useEffect(() => {
    if (!ready || !visible || failed) return
    const id = window.setInterval(() => {
      if (!canPipSpeakFreely() || !pipDialogueRef.current) return
      const now = Date.now()
      const idleMs = now - lastUserActionAtRef.current
      if (idleMs < IDLE_AFTER_MS) return
      const feelings = getPipMood().feelings
      const tone = feelings ? toneFor(feelings).tone : 'warm'
      const late = isLateNightHour(now)
      const restNow = late && !saidLateRef.current && isPositiveTone(tone)
      if (isPositiveTone(tone) && !restNow) {
        teaseToTry(feelings)
        return
      }
      const seq = restNow
        ? pipDialogueRef.current.speakSituation('late_night', lang, { nowMs: now })
        : pipDialogueRef.current.speakSpontaneous(feelings, lang)
      if (emitPipSequence(seq, { minGapMs: ROOM_IDLE_SPEECH_GAP_MS }) && restNow) saidLateRef.current = true
    }, 20_000)
    return () => window.clearInterval(id)
  }, [ready, visible, failed, canPipSpeakFreely, emitPipSequence, lang, teaseToTry])

  // PIP's antics (zap, chair nap, knocking mug/tape) all speak through PIP's 3D speech bubble in cheeky voice.
  useEffect(() => watchMischief(event => {
    const vi = lang === 'vi'
    if (event.kind === 'antic') {
      if (event.antic === 'zap') {
        emitPipSequence(
          {
            lineId: 'antic_zap',
            mood: 'sulky',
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
          mood: 'sleepy',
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
    if (event.kind === 'hide') {
      const linesBySpot = {
        shelf: vi ? 'Tui núp sau kệ sách đây, ló đầu nhìn trộm bạn chút thôi!' : 'Hiding behind the shelf—just peeking my head out!',
        chair: vi ? 'Trốn sau cái ghế xoay nè, đố bạn tìm thấy tui!' : 'Ducked behind the chair—bet you can’t spot me!',
        plant: vi ? 'Trốn sau chậu cây lưỡi hổ rồi, tui tàng hình luôn nha!' : 'Hiding behind the snake plant—totally invisible now!',
      } as const
      emitPipSequence(
        { lineId: `hide_${event.spot}`, mood: 'happy', style: 'tease', lines: [linesBySpot[event.spot]] },
        event.source === 'command' ? { urgent: true } : { minGapMs: 9_000 },
      )
      return
    }
    if (event.kind === 'prop') {
      const propLines = {
        turntable: {
          mood: 'excited' as Pip3DEmotionId,
          vi: 'Ối trời ngồi lên đĩa than quay vòng vòng, chóng mặt mà đã ghê!',
          en: 'Whoa, riding the spinning vinyl—dizzy but totally worth it!',
        },
        speakers: {
          mood: 'excited' as Pip3DEmotionId,
          vi: 'Loa đập sung quá, để tui nhún theo nhịp cho nóng phòng!',
          en: 'Speakers are pumping—bouncing right along to the beat!',
        },
        lamp: {
          mood: 'sleepy' as Pip3DEmotionId,
          vi: 'Đèn ấm quá… mắt tui cứ díp lại, ngủ gật cạnh đèn xíu nha…',
          en: 'Warm lamp glow… nodding off right beside it for a sec…',
        },
        plant: {
          mood: 'happy' as Pip3DEmotionId,
          vi: 'Tui núp sau chậu cây lưỡi hổ đây, hóa trang thành lá luôn!',
          en: 'Ducked behind the snake plant—leaf camouflage activated!',
        },
        porsche: {
          mood: 'excited' as Pip3DEmotionId,
          vi: 'Vroom vroom! Tui lái thử con Porsche 911 xíu, bám chắc nha!',
          en: 'Vroom vroom! Taking this Porsche 911 for a quick spin—hold tight!',
        },
        guitar: {
          mood: 'shy' as Pip3DEmotionId,
          vi: 'Á á giật cả mình! Bạn gảy đàn bất ngờ rung hết ăng-ten tui rồi!',
          en: 'Whoa, you startled me! That guitar strum rattled my antenna!',
        },
      } as const
      const entry = propLines[event.prop]
      emitPipSequence(
        { lineId: `prop_${event.prop}`, mood: entry.mood, style: 'tease', lines: [vi ? entry.vi : entry.en] },
        // Asked for, it is an answer; on its own, it does not talk over the one just given.
        event.source === 'command' ? { urgent: true } : { minGapMs: 9_000 },
      )
      return
    }
    if (event.kind === 'found') {
      const said = emitPipSequence(
        {
          lineId: `found_${event.spot}`,
          mood: 'shy',
          style: 'tease',
          lines: [vi ? 'Á, bạn tìm ra tui rồi! Ngượng quá, mắt bạn tinh ghê á!' : 'Aha, you found me! Blushing over here—sharp eyes!'],
        },
        { urgent: true },
      )
      // Its chirp comes with what it says, never alone.
      if (said) playPipEmotionSound('shy')
      return
    }
    if (event.kind === 'woke') return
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
        lineId: `antic_knock_${event.item}`,
        mood: 'shy',
        style: 'tease',
        lines: [mischiefLine(event, vi)],
      },
      { urgent: true },
    )
  }), [lang, canPipSpeakFreely, emitPipSequence])

  const handlePetPip = useCallback((stage: PokeStage, chargingInDock = false) => {
    const dlg = pipDialogueRef.current
    if (!dlg) return
    const now = Date.now()
    lastUserActionAtRef.current = now
    const seek = seekSnapRef.current
    if (seek.phase === 'seeking' && seek.spot) {
      guessSeek(seek.spot)
      return
    }
    // A click shows the battery for a moment
    setPipBatteryPeek(true)
    if (pipBatteryPeekTimerRef.current) window.clearTimeout(pipBatteryPeekTimerRef.current)
    pipBatteryPeekTimerRef.current = window.setTimeout(() => {
      setPipBatteryPeek(false)
      pipBatteryPeekTimerRef.current = null
    }, 4500)
    // Poked while the whole room sleeps: it mumbles, and sleeps on.
    if (isRoomAsleep()) {
      const line = macStudioLine({ kind: 'room', asleep: true }, lang, pipTone())
      if (line && emitPipSequence({ lineId: 'room_sleep', mood: 'sleepy', style: 'nosy', lines: [line] }, { urgent: true })) playPipEmotionSound('sleepy')
      return
    }
    // Disturbed while standing in its dock charging: PIP grumbles instead of playing (no pat for the network, no reward).
    if (chargingInDock) {
      if (emitPipSequence(dlg.speakBattery('charging_grumble', lang), { urgent: true })) playPipEmotionSound('sulky')
      return
    }
    pettingPipRef.current = true
    try {
      if (stage === 1 || stage === 2) handleHeadPat(lang)
      else handlePokeAnnoy(stage)
    } finally {
      pettingPipRef.current = false
    }
    const feelings = getPipMood().feelings
    const tone = feelings ? toneFor(feelings).tone : 'warm'
    // Gentle tap right after PIP spoke counts as positive style preference feedback
    if (stage === 1 && now - lastPipSpokeAtRef.current < 15_000) {
      dlg.recordPreferenceFeedback(true)
    }
    const seq = stage === 1 || (stage === 2 && !isPositiveTone(tone))
      ? dlg.speakPat(feelings, lang)
      : dlg.speakPoke(stage, lang)
    const soundEmotion: Pip3DEmotionId =
      seq.mood === 'happy' || seq.mood === 'sad' || seq.mood === 'sulky' || seq.mood === 'excited' || seq.mood === 'shy' || seq.mood === 'sleepy'
        ? seq.mood
        : stage <= 2 ? 'happy' : 'sulky'
    // Its chirp comes with what it says: with the tour on, or out of the room, there is neither.
    if (emitPipSequence(seq, { urgent: true })) playPipEmotionSound(soundEmotion)
  }, [lang, emitPipSequence, handleHeadPat, handlePokeAnnoy, guessSeek])

  const handleSelectInteractive = useCallback((id: InteractiveId) => {
    setHoveredObject(null)
    setHotspotHoveredId(null)
    setCursorPos(null)
    setPipAnchor(null)
    // While hide-and-seek is active, clicks are guesses and never open popups or trigger room actions.
    const currentSeek = seekSnapRef.current.phase
    if (currentSeek === 'countdown') return
    if (currentSeek === 'seeking') {
      lastUserActionAtRef.current = Date.now()
      guessSeek(id)
      return
    }
    if (currentSeek === 'found' || currentSeek === 'lost') {
      stopSeekRef.current(false)
    }
    const vi = lang === 'vi'
    if (id === 'coffee' && isKnocked('mug')) {
      // Knocked over: a click mends it, like its box's button.
      requestRight('mug')
      return
    }
    markUsed(id)
    if (id === 'electric-guitar') {
      strumGuitar()
      requestProp('guitar', 'trigger')
    } else if (id === 'porsche-911' && !reducedMotion && pipActsAlone(getPipPresence())) {
      requestProp('porsche', 'trigger')
    } else if (id === 'speakers' && !reducedMotion && pipActsAlone(getPipPresence())) {
      requestProp('speakers', 'trigger')
    } else if (id === 'snake-plant' && !reducedMotion && pipActsAlone(getPipPresence())) {
      requestProp('plant', 'trigger')
    } else if ((id === 'bench-lamp' || id === 'lighting_lamp') && !reducedMotion && pipActsAlone(getPipPresence())) {
      requestProp('lamp', 'trigger')
    } else if (id === 'turntable' && !reducedMotion && pipActsAlone(getPipPresence())) {
      requestProp('turntable', 'trigger')
    }
    // Track rapid clicking around the room to tease random clicking or rapid toggling.
    const clickNow = Date.now()
    lastUserActionAtRef.current = clickNow
    const recent = recentRoomClicksRef.current.filter(entry => clickNow - entry.at <= 7_000)
    recent.push({ id, at: clickNow })
    recentRoomClicksRef.current = recent
    const clickFeelings = getPipMood().feelings
    const clickUpbeat = !clickFeelings || isPositiveTone(toneFor(clickFeelings).tone)
    if (pipDialogueRef.current && canPipSpeakFreely() && clickUpbeat) {
      const sameCount = recent.filter(entry => entry.id === id).length
      const uniqueCount = new Set(recent.map(entry => entry.id)).size
      if (sameCount >= 3) {
        recentRoomClicksRef.current = []
        emitPipSequence(
          pipDialogueRef.current.speakTease('rapid_toggling', lang, { nowMs: clickNow }),
          { minGapMs: 10_000 },
        )
      } else if (uniqueCount >= 4 || recent.length >= 5) {
        recentRoomClicksRef.current = []
        emitPipSequence(
          pipDialogueRef.current.speakTease('random_clicking', lang, { nowMs: clickNow }),
          { minGapMs: 10_000, next: () => nextThing(id) },
        )
      }
    }
    // What the click does in the room; most objects then open their popup, or bring the camera up to them; the door leads out.
    const reaction = sceneReact.current?.(id) ?? null
    if (reaction?.kind === 'blind' && reaction.closure >= 0.9 && pipDialogueRef.current && canPipSpeakFreely() && clickUpbeat) {
      emitPipSequence(
        pipDialogueRef.current.speakTease('lights_off', lang, { nowMs: clickNow }),
        { minGapMs: 10_000 },
      )
    }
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
    if (reaction?.kind === 'pip') {
      const bat = getPipBattery()
      if (reaction.status === 'returning' && bat.charging && bat.energy < 0.995 && pipDialogueRef.current) {
        heldLineRef.current = pipDialogueRef.current.speakBattery('charging_grumble', lang)
      } else {
        const line = reaction.status === 'leaving'
          ? (vi ? 'Thoát khỏi dock rồi! Chờ tui đi tuần một vòng lab coi!' : 'Free from the dock! Time to patrol the lab!')
          : reaction.status === 'returning'
            ? (vi ? 'Gọi tui về sạc hả? Rồi rồi, lết về ổ nạp pin đây…' : 'Calling me home? Fine, shuffling back to my charger…')
            : (vi ? 'Đang tắt chuyển động nên tui nằm lì trong dock nha bạn.' : 'Motion’s off, so I’m staying parked right in my dock.')
        heldLineRef.current = {
          lineId: `pip_dock_${reaction.status}`,
          mood: reaction.status === 'leaving' ? 'excited' : 'sleepy',
          style: reaction.status === 'leaving' ? 'brag' : 'blunt',
          lines: [line],
        }
      }
    } else if (reaction && !LOOK_AT.has(id)) {
      showRoomToast(reactionToast(reaction, vi))
    }
    showObject(id)
  }, [lang, reducedMotion, canPipSpeakFreely, emitPipSequence, showRoomToast, showObject, markUsed, nextThing, guessSeek])
  clickFromPipRef.current = handleSelectInteractive

  useEffect(() => () => {
    if (leavingRef.current !== null) window.clearTimeout(leavingRef.current)
  }, [])

  // Back in the room while it sleeps: how to wake it.
  const sleepsHere = vision.asleep && view === 'room'
  useEffect(() => {
    if (sleepsHere) showRoomToast(lang === 'vi' ? 'Phòng đang ngủ. Bấm nút nguồn sau lưng Mac Studio để gọi dậy.' : 'The room is asleep. The power button behind the Mac Studio wakes it.')
  }, [sleepsHere, lang, showRoomToast])

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      setFullError(t.room.fullscreenUnavailable)
    }
  }

  const exploring = view === 'room'
  const isFocused = !viewedObject && (view === 'focused' || view === 'focusing')
  const canFullscreen = typeof document !== 'undefined' && Boolean(document.fullscreenEnabled)
  const showHotspots = ready && exploring && !failed && revealStage === 'active' && !vision.expanded && !vision.activeWorkspace && seekSnap.phase !== 'countdown'
  const pointedId = hotspotHoveredId ?? hoveredObject
  // What PIP is talking about is outlined, unless the pointer is on something.
  const pipFocus = tour.focus ?? (pipSpeech && lastLineOf === pipSpeech.id ? pipSpeech.focus : null) ?? null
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
  // One button for all the room's sounds: the music, the guitar, the clock's chime and PIP.
  const soundOn = !musicEngine.silent()
  const toggleRoomSound = () => {
    if (soundOn) return musicEngine.setMuted(true)
    if (music.volume <= 0) musicEngine.setVolume(0.55)
    else musicEngine.setMuted(false)
  }
  useEffect(() => {
    const started = music.playing && !prevMusicPlayingRef.current
    prevMusicPlayingRef.current = music.playing
    if (!started || !pipDialogueRef.current) return
    const now = Date.now()
    if (canPipSpeakFreely()) {
      emitPipSequence(pipDialogueRef.current.speakSituation('music_play', lang, { nowMs: now }), { minGapMs: 14_000 })
    }
  }, [music.playing, lang, canPipSpeakFreely, emitPipSequence])

  return (
    <main
      className={`lab view-${view} ${revealClass}${takenBook ? ' is-reading' : ''}`}
      data-daypart={vision.daypart}
      data-asleep={vision.asleep || undefined}
      style={{ '--hud-top': `${hudInsets.top}px`, '--hud-bottom': `${hudInsets.bottom}px` } as CSSProperties}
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

        {/* While anything is open only its own button is in play. */}
        <div className="top-actions" inert={viewedObject !== null || vision.openedObject !== null} role="toolbar" aria-label={lang === 'vi' ? 'Công cụ không gian' : 'Workspace utilities'}>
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
            className="ui-btn ui-btn--secondary ui-btn--icon hud-sound-btn"
            aria-pressed={soundOn}
            onClick={toggleRoomSound}
            title={soundOn ? t.room.soundOff : t.room.soundOn}
            aria-label={soundOn ? t.room.soundOff : t.room.soundOn}
          >
            {soundOn ? <Volume2 size={14} strokeWidth={1.75} aria-hidden="true" /> : <VolumeX size={14} strokeWidth={1.75} aria-hidden="true" />}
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
          {phoneGuard.status === 'watching' && (
            <button
              type="button"
              className="ui-btn ui-btn--secondary"
              onClick={() => switchPhoneGuard(false)}
              title={lang === 'vi' ? 'Camera đang bật để PIP nhắc bỏ điện thoại. Bấm để tắt.' : 'The camera is on so PIP can spot a phone. Click to turn it off.'}
            >
              <Smartphone size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{lang === 'vi' ? 'Tắt camera' : 'Camera off'}</span>
            </button>
          )}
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
      <PipPeek lang={lang} />
      {roomToast && (
        <div className="room-action-toast" role="status" aria-live="polite">
          <span>{roomToast}</span>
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
                  paused={vision.expanded || painting || Boolean(vision.activeWorkspace)}
                  revealStage={revealStage}
                  reconstructionRef={reconstructionRef}
                  view={view}
                  lookAt={lookAt}
                  covered={covered}
                  apart={apart}
                  onPart={setPart}
                  shelf={shelf}
                  vision={vision}
                  commandRef={command}
                  reactRef={sceneReact}
                  activeHotspotId={activeHotspotId}
                  frameInsets={hudInsets}
                  onModelsProgress={handleModelsProgress}
                  onHoverInteractive={setHoveredObject}
                  onSelectInteractive={handleSelectInteractive}
                  onPetPip={handlePetPip}
                  seekHiding={seekPlaying ? seekSnap.spot : null}
                  seekReveal={seekReveal}
                  seekPeek={seekSnap.giveawaySeq}
                  speakingMood={
                    seekSnap.phase === 'found'
                      ? (seekSnap.fast ? 'shy' : 'excited')
                      : seekSnap.phase === 'lost'
                        ? 'happy'
                        : pipSpeech?.mood ?? null
                  }
                  trackPipBubble={
                    !seekPlaying &&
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
          {showPipBattery && pipBubblePos && inRoom && !seekPlaying && !tour.bubble && !pipSpeech && (
            <div className="pip-battery-float" style={{ left: `${pipBubblePos.x}px`, top: `${pipBubblePos.y}px` }}>
              <PipBattery battery={pipBattery} lang={lang} />
            </div>
          )}
          {(tour.bubble || pipSpeech) && pipBubblePos && !seekPlaying && view === 'room' && !vision.expanded && !vision.activeWorkspace && (
            <Pip3DBubble
              {...(tour.bubble
                ? { ...tour.bubble, sticky: true }
                : { mood: pipSpeech!.mood, lines: pipSpeech!.lines, sequenceId: pipSpeech!.id, action: pipSpeech!.action, secondary: pipSpeech!.secondary })}
              key={tour.bubble ? 'tour' : `speech-${pipSpeech!.id}`}
              battery={showPipBattery ? <PipBattery battery={pipBattery} lang={lang} /> : undefined}
              pos={pipBubblePos}
              stageSize={stageSize}
              safeTop={hudInsets.top}
              safeBottom={hudInsets.bottom}
              lang={lang}
              reducedMotion={reducedMotion}
              onLastLine={handleLastLine}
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
          <PipSeekHud
            snap={seekSnap}
            lang={lang}
            onStop={() => stopSeek(true)}
            onPlayAgain={() => { startSeek() }}
            onDone={() => stopSeek(false)}
          />
        </div>
        {viewedObject === 'bookshelf' ? (
          <BookshelfView bottom={hudInsets.bottom} in3d={!failed} near={nearBook} taken={takenBook} onNear={setNearBook} onTake={setTakenBook} onAside={setShelfAside} onClose={unfocusMonitor} onCover={setCovered} />
        ) : viewedObject === 'keyboard' ? (
          <TypingView bottom={hudInsets.bottom} onClose={unfocusMonitor} />
        ) : viewedObject === 'pcb-bench' ? (
          <CircuitView bottom={hudInsets.bottom} onGo={showObject} onClose={unfocusMonitor} />
        ) : viewedObject && isNotebook(viewedObject) ? (
          <NotebookView key={viewedObject} object={viewedObject} in3d={!failed} atToday={writeToday} onClose={() => { setWriteToday(false); unfocusMonitor() }} />
        ) : viewedObject && isRobotThing(viewedObject) ? (
          painting ? (
            <PaintView bottom={hudInsets.bottom} onClose={() => setPainting(false)} />
          ) : (
            <RobotView object={viewedObject} bottom={hudInsets.bottom} onGo={showObject} onPaint={() => setPainting(true)} onClose={unfocusMonitor} />
          )
        ) : viewedObject && (
          <ObjectView key={viewedObject} object={viewedObject} top={hudInsets.top} bottom={hudInsets.bottom} pipTalks={pipTalks} apart={apart} part={part} onApart={failed || ZOOM_TO.has(viewedObject) ? undefined : setApart} onClose={unfocusMonitor} onCover={setCovered} />
        )}
      </section>

      <MobileInteractionDock
        ready={ready}
        failed={failed}
        isFocused={isFocused}
        viewedObject={viewedObject}
        onOpenStudio={failed ? openStudio : () => handleSelectInteractive('main_computer')}
        onToggleMonitorFocus={isFocused ? unfocusMonitor : focusMonitor}
        onSelectObject={handleSelectInteractive}
        unavailable={missingObjects}
      />

      <footer className="control-bar" ref={controlBarRef}>
        <span className="credit-mark room-credit">{t.terminal.credit}</span>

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
      <ObjectPopup />
      <PipGame />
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
  const [lookAt, setLookAt] = useState<InteractiveId>('main_computer')
  const focused = view === 'focused' || view === 'focusing'
  const viewedObject = focused && lookAt !== 'main_computer' ? lookAt : null
  const focusMonitor = useCallback(() => {
    setLookAt('main_computer')
    setView('focusing')
  }, [])
  const unfocusMonitor = useCallback(() => setView('returning'), [])

  return (
    <VisionProvider
      focused={focused && !viewedObject}
      viewedObject={viewedObject}
      focusMonitor={focusMonitor}
      unfocusMonitor={unfocusMonitor}
    >
      <VisionRoomShell
        visible={visible}
        revealStage={revealStage}
        reconstructionRef={reconstructionRef}
        view={view}
        setView={setView}
        lookAt={lookAt}
        setLookAt={setLookAt}
        viewedObject={viewedObject}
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
    return mug
      ? 'Ơ kìa cốc cà phê tự ngã đó! Không phải tui đâu, tui chuồn đây!'
      : 'Cuộn băng tự lăn ra đó nha! Tui vô tội, tui biến trước đây!'
  }
  return mug
    ? 'Whoa, that mug tripped on its own! Wasn’t me, I’m outta here!'
    : 'That tape rolled off by itself! I’m innocent—vanishing now!'
}

function reactionToast(reaction: Exclude<SceneReaction, { kind: 'pip' }>, vi: boolean): string {
  switch (reaction.kind) {
    case 'blind': {
      const step = reaction.closure <= 0 ? (vi ? 'Mở' : 'Open') : reaction.closure < 0.9 ? (vi ? 'Nửa chừng · 50%' : 'Half · 50%') : (vi ? 'Đóng · 95%' : 'Closed · 95%')
      return vi ? `Rèm cửa sổ: ${step}` : `Window blind: ${step}`
    }
    case 'chair': {
      const name = (vi ? CHAIR_POSE_NAMES.vi : CHAIR_POSE_NAMES.en)[reaction.pose] ?? ''
      return vi ? `Ghế xoay → ${name}` : `Office chair → ${name}`
    }
    case 'drawer':
      return vi ? (reaction.open ? 'Ngăn kéo bàn: Mở' : 'Ngăn kéo bàn: Đóng') : (reaction.open ? 'Desk drawer: Open' : 'Desk drawer: Closed')
    case 'plant':
      return vi ? 'Cây lưỡi hổ · Đã tưới nước' : 'Snake plant · Watered'
    case 'car':
      return vi ? 'Porsche 911 · Đã khoá xe' : 'Porsche 911 · Locked'
    case 'arm':
      return vi ? 'Tay robot · Đang kiểm tra bo mạch' : 'Robot arm · Checking the board'
    case 'solder':
      return vi ? (reaction.on ? 'Trạm hàn: Bật · mỏ hàn đang nóng' : 'Trạm hàn: Tắt · mỏ hàn đang nguội') : (reaction.on ? 'Soldering station: On · tip heating' : 'Soldering station: Off · tip cooling')
    case 'door':
      return vi ? 'Rời phòng lab' : 'Leaving the lab'
  }
}
