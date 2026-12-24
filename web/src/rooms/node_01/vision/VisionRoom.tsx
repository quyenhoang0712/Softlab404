import { copyTextSafely } from '../../../utils/clipboard'
import { usePublicControls } from '../../../config/publicControls'
import { track } from '../../../analytics/events'
import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react'
import { ArrowLeft, Check, Copy, Maximize, Maximize2, Minimize, Minus, Plus, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { SYSTEM_CONFIG } from '../../../config/system'
import { LightingSelect } from './LightingSelect'
import { useI18n } from '../../../i18n'
import type { FrameInsets, ReconstructionProgressState, RoomCommand, SceneReact, SceneReaction, View } from '../../../scene/RoomScene'
import type { GlbProgress } from '../../../scene/hybridProps'
import type { AssetProgress, ReconstructionStage } from '../../../transition/types'
import { getRoom } from '../../registry'
import { INTERACTIVE_REGISTRY, type InteractiveId } from './interactions'
import { detectWebGL, useVision, VisionProvider } from './VisionContext'
import { WorkspaceModal } from './WorkspaceModal'
import { WorkspaceHost } from './WorkspaceHost'
import { MobileInteractionDock } from './MobileInteractionDock'
import { RoomHotspots, type CursorPoint } from './RoomHotspots'
import { musicEngine } from './workspaces/musicEngine'
import { isKnocked, requestRight, requestWake, watchMischief, type MischiefEvent } from '../../../pip/labMischief'
import { PipDialogue, watchPipMood, type PipMoodId } from '../../../pip'

const PIP_MOOD_TAG: Record<PipMoodId, { vi: string; en: string }> = {
  happy: { vi: 'Vui', en: 'Happy' },
  bored: { vi: 'Chán', en: 'Bored' },
  tired: { vi: 'Mệt', en: 'Tired' },
  curious: { vi: 'Tò mò', en: 'Curious' },
}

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
  const [pipSpeech, setPipSpeech] = useState<{ mood: PipMoodId; text: string } | null>(null)
  const pipSpeechTimerRef = useRef<number | null>(null)
  const pipDialogueRef = useRef<PipDialogue | null>(null)
  if (!pipDialogueRef.current) pipDialogueRef.current = new PipDialogue()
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
  const openStudio = () => {
    vision.setExpanded(true)
  }
  const handleExit = () => {
    vision.webcam.stop()
    musicEngine.stopAndCleanup()
    vision.setExpanded(false)
    vision.closeWorkspace()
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

  const showPipSpeech = useCallback((mood: PipMoodId, text: string, durationMs = 4200) => {
    if (pipSpeechTimerRef.current) window.clearTimeout(pipSpeechTimerRef.current)
    setPipSpeech({ mood, text })
    pipSpeechTimerRef.current = window.setTimeout(() => {
      setPipSpeech(null)
      pipSpeechTimerRef.current = null
    }, durationMs)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
      if (pipSpeechTimerRef.current) window.clearTimeout(pipSpeechTimerRef.current)
      musicEngine.stopAndCleanup()
    }
  }, [])

  // Sync 3D PIP's speech bubble whenever PIP's shared mood changes while the room is live.
  useEffect(() => watchPipMood((state, prevMood) => {
    if (state.mood === prevMood) return
    if (vision.expanded || Boolean(vision.activeWorkspace) || view !== 'room') return
    const line = pipDialogueRef.current?.nextForMood(state.mood, lang)
    if (line) showPipSpeech(state.mood, line, 4400)
  }), [lang, showPipSpeech, view, vision.activeWorkspace, vision.expanded])

  // PIP knocked something over: its "oops", and a button that stands it back up. Asleep on the
  // chair: a button that wakes it. Shocked off the scope: just the "bzzt".
  useEffect(() => watchMischief(event => {
    const vi = lang === 'vi'
    if (event.kind === 'antic') {
      if (event.antic === 'zap') {
        showRoomToast(vi ? 'Bzzt! PIP chộp phải que đo của máy hiện sóng và bị giật điện ⚡😵' : 'Bzzt! PIP grabbed the scope’s probe and got a shock ⚡😵')
        return
      }
      showRoomToast(vi ? 'PIP leo lên ghế, nằm ngủ khò khò 💤' : 'PIP climbed onto the chair and dozed off 💤', {
        label: vi ? 'Đánh thức' : 'Wake it',
        onClick: () => {
          setRoomToast(null)
          requestWake()
        },
      })
      return
    }
    if (event.kind !== 'knocked') return
    showRoomToast(mischiefLine(event, vi), {
      label: vi ? 'Dựng lại' : 'Stand it up',
      onClick: () => {
        setRoomToast(null)
        requestRight(event.item)
      },
    })
  }), [lang, showRoomToast])

  const handlePetPip = useCallback(() => {
    const line = pipDialogueRef.current?.nextForMood('happy', lang) ?? (lang === 'vi' ? 'Dễ chịu quá!' : 'That feels nice!')
    showPipSpeech('happy', line, 3200)
  }, [lang, showPipSpeech])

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
      // Knocked over: a click stands it back up (the coffee break waits for the next one).
      requestRight('mug')
      showRoomToast(lang === 'vi' ? 'Đã lau bàn, dựng cốc lại · PIP rón rén ló ra' : 'Desk wiped, mug back up · PIP peeks out sheepishly')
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
  }, [lang, showRoomToast, vision])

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
  const activeHotspotId = showHotspots ? (hotspotHoveredId ?? hoveredObject) : null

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
                  trackPipBubble={Boolean(pipSpeech) && view === 'room' && !vision.expanded && !vision.activeWorkspace}
                  onPipScreenPos={setPipBubblePos}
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
          {pipSpeech && pipBubblePos && view === 'room' && !vision.expanded && !vision.activeWorkspace && (
            <div
              className={`pip-3d-bubble is-${pipSpeech.mood}`}
              style={{ left: `${pipBubblePos.x}px`, top: `${pipBubblePos.y}px` }}
              role="status"
              aria-live="polite"
            >
              <span className="pip-3d-bubble-tag">{PIP_MOOD_TAG[pipSpeech.mood][lang]}</span>
              <span className="pip-3d-bubble-text">{pipSpeech.text}</span>
            </div>
          )}
          <RoomHotspots
            lang={lang}
            visible={showHotspots}
            activeId={activeHotspotId}
            cursorPos={hotspotHoveredId ? null : pipAnchor && cursorPos ? { ...cursorPos, ...pipAnchor } : cursorPos}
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

/** The toast for what a click did in the room, and the button it carries (a station's details, the lighting panel). */
/** PIP's "oops" for what it knocked over: panicked, then off to hide (sheepish when it was not asked to). */
function mischiefLine(event: Extract<MischiefEvent, { kind: 'knocked' }>, vi: boolean) {
  const mug = event.item === 'mug'
  if (vi) {
    const what = mug ? 'đổ cốc cà phê rồi, cà phê tràn hết ra bàn' : 'cuộn băng Kapton lăn mất rồi, băng tuột ra dài cả bàn'
    return event.source === 'stroll'
      ? `PIP: Á á á! ${what[0].toUpperCase()}${what.slice(1)}… Không phải mình đâu 🙈 (chạy đi trốn)`
      : `PIP: Ối ối! Mình làm ${what} 😱 …trốn đã!`
  }
  const what = mug ? 'knocked the coffee over, it is all over the desk' : 'sent the Kapton tape rolling, it unspooled all over the bench'
  return event.source === 'stroll'
    ? `PIP: Eek! ${what[0].toUpperCase()}${what.slice(1)}… wasn't me 🙈 (runs off to hide)`
    : `PIP: Uh-oh! I ${what} 😱 …hiding now!`
}

function reactionToast(reaction: SceneReaction, vi: boolean): [string, 'details' | 'lighting' | null] {
  switch (reaction.kind) {
    case 'pip':
      return [
        reaction.status === 'leaving'
          ? (vi ? 'PIP rời dock sạc · đi dạo quanh phòng' : 'PIP leaves its dock · off for a stroll')
          : reaction.status === 'returning'
            ? (vi ? 'PIP đang về dock để sạc pin' : 'PIP is heading home to charge')
            : (vi ? 'PIP đang nghỉ trong dock (chuyển động đang tắt)' : 'PIP is resting in its dock (motion is off)'),
        'details',
      ]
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
