import { usePublicControls, toolAvailable } from '../../shared/config/publicControls'
import { track } from '../../shared/analyticsEvents'
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useI18n, type Dictionary, type Lang } from '../../shared/i18n'
import { useWebcam, type FacingMode, type Webcam } from '../camera/useWebcam'
import type { Hand } from '../camera/hands'
import type { GestureSnapshot } from '../camera/gesture'
import type { InteractiveId, WorkspaceId } from './interactions'
import type { Daypart, LightingMode } from '../scene/lighting'
import {
  DEFAULT_SETTINGS,
  INITIAL_SCENE_METRICS,
  type LightingState,
  type MonitorTab,
  type SceneMetrics,
  type Settings,
  type VisionTelemetry,
  type WebGLStatus,
} from './visionModel'
import type { FocusMoment, Pomodoro } from './focusSession'
import { useRoomPreferences } from './useRoomPreferences'
import { useVisionMedia } from './useVisionMedia'
import { useVisionPipeline } from './useVisionPipeline'
import { useVisionWorkspace } from './useVisionWorkspace'
import type { HandsGame } from '../../pip/hands/bridge'

export * from './visionModel'

export interface VisionContextValue {
  getGestureSnapshot: () => GestureSnapshot
  lang: Lang
  t: Dictionary
  webcam: Webcam
  settings: Settings
  toggleSetting: (id: keyof Settings) => void
  activeTab: MonitorTab
  setActiveTab: (tab: MonitorTab) => void
  /** A popup with the camera in it is open: Vision Studio, or the game with PIP. */
  expanded: boolean
  /** Opens Vision Studio; closes either. */
  setExpanded: (open: boolean) => void
  /** The game with PIP is what is open. */
  handsGame: HandsGame | null
  registerHandSampleListener: (listener: ((hands: readonly Hand[], nowMs: number, isDrawing: boolean) => void) | null) => () => void
  focused: boolean
  focusMonitor: () => void
  unfocusMonitor: () => void
  telemetry: VisionTelemetry
  webglStatus: WebGLStatus
  playBlocked: boolean
  retryPlay: () => void
  retryTracking: () => void
  registerCompositeCanvas: (canvas: HTMLCanvasElement | null, expectedExisting?: HTMLCanvasElement | null) => void
  registerOverlayCanvas: (canvas: HTMLCanvasElement | null, expectedExisting?: HTMLCanvasElement | null) => void
  facing: FacingMode
  /** The object whose popup is open. */
  openedObject: InteractiveId | null
  /** The workspace that object belongs to. */
  activeWorkspace: WorkspaceId | null
  openObject: (id: InteractiveId) => void
  closeWorkspace: () => void
  lighting: LightingState
  daypart: Daypart
  setLighting: (patch: Partial<LightingState>) => void
  applyLightingPreset: (preset: LightingMode) => void
  /** The desk clock's Pomodoro. */
  timer: Pomodoro
  /** The last thing that happened to it: PIP has a word for it. */
  focusMoment: FocusMoment | null
  /** The computer-vision screen on the main display is on. */
  screenOn: boolean
  /** The room sleeps. */
  asleep: boolean
  sceneMetrics: SceneMetrics
  setSceneMetrics: (metrics: SceneMetrics) => void
  cameraFps: number | null
  videoResolution: { width: number; height: number }
  captureSharedFrame: (mirror?: boolean) => HTMLCanvasElement | null
}

const VisionContext = createContext<VisionContextValue | null>(null)

export function VisionBridge({ value, children }: { value: VisionContextValue; children: ReactNode }) {
  return <VisionContext.Provider value={value}>{children}</VisionContext.Provider>
}

export function useVision() {
  const ctx = useContext(VisionContext)
  if (!ctx) throw new Error('useVision must be used inside VisionProvider')
  return ctx
}

interface VisionProviderProps {
  children: ReactNode
  focused: boolean
  /** The object the camera is up close to, the main display aside. */
  viewedObject: InteractiveId | null
  focusMonitor: () => void
  unfocusMonitor: () => void
}

export function VisionProvider({ children, focused, viewedObject, focusMonitor, unfocusMonitor }: VisionProviderProps) {
  const { lang, t } = useI18n()
  const { controls } = usePublicControls()
  const studioEnabled = toolAvailable(controls, 'vision_workspace')
  const webcam = useWebcam(studioEnabled)
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [activeTab, setActiveTab] = useState<MonitorTab>('camera')
  const media = useVisionMedia()
  // These run their effects in the order they had inline: the studio and workspace effects, the daypart
  // broadcast, then the camera pipeline.
  const { expanded, setExpanded, handsGame, openedObject, activeWorkspace, openObject, closeWorkspace } = useVisionWorkspace({
    controls, studioEnabled, webcam, media, viewedObject,
  })
  const {
    lighting, daypart, setLighting, applyLightingPreset, timer, focusMoment, screenOn, asleep,
  } = useRoomPreferences()
  const [sceneMetrics, setSceneMetrics] = useState<SceneMetrics>(INITIAL_SCENE_METRICS)
  const stream = webcam.state.status === 'live' ? webcam.state.stream : null
  useVisionPipeline({ expanded, activeTab, settings, facing: webcam.facing, stream, media })
  const {
    getGestureSnapshot, cameraFps, videoResolution, setVideoResolution, telemetry, setVideoPlaying, playBlocked,
    setPlayBlocked, webglStatus, sharedVideoRef, registerCompositeCanvas, registerOverlayCanvas, registerHandSampleListener,
    retryTracking, captureSharedFrame, retryPlay,
  } = media

  const toggleSetting = useCallback((id: keyof Settings) => {
    track('effect_selected',id)
    setSettings(prev => ({ ...prev, [id]: !prev[id] }))
  }, [])

  const value = useMemo<VisionContextValue>(() => ({
    lang,
    t,
    webcam,
    settings,
    toggleSetting,
    activeTab,
    setActiveTab,
    expanded,
    setExpanded,
    handsGame,
    registerHandSampleListener,
    focused,
    focusMonitor,
    unfocusMonitor,
    telemetry,
    webglStatus,
    playBlocked,
    retryPlay,
    retryTracking,
    registerCompositeCanvas,
    registerOverlayCanvas,
    facing: webcam.facing,
    openedObject,
    activeWorkspace,
    openObject,
    closeWorkspace,
    lighting,
    daypart,
    setLighting,
    applyLightingPreset,
    timer,
    focusMoment,
    screenOn,
    asleep,
    sceneMetrics,
    setSceneMetrics,
    getGestureSnapshot,
    cameraFps,
    videoResolution,
    captureSharedFrame,
  }), [
    lang,
    t,
    webcam,
    settings,
    toggleSetting,
    activeTab,
    expanded,
    setExpanded,
    handsGame,
    registerHandSampleListener,
    focused,
    focusMonitor,
    unfocusMonitor,
    telemetry,
    webglStatus,
    playBlocked,
    retryPlay,
    retryTracking,
    registerCompositeCanvas,
    registerOverlayCanvas,
    openedObject,
    activeWorkspace,
    openObject,
    closeWorkspace,
    lighting,
    daypart,
    setLighting,
    applyLightingPreset,
    timer,
    focusMoment,
    screenOn,
    asleep,
    sceneMetrics,
    getGestureSnapshot,
    cameraFps,
    videoResolution,
    captureSharedFrame,
  ])

  return (
    <VisionContext.Provider value={value}>
      {stream && (
        <video
          ref={sharedVideoRef}
          className="shared-video-source"
          autoPlay
          muted
          playsInline
          aria-hidden="true"
          onLoadedMetadata={e => {
            const v = e.currentTarget
            if (v.videoWidth && v.videoHeight) setVideoResolution({ width: v.videoWidth, height: v.videoHeight })
          }}
          onResize={e => {
            const v = e.currentTarget
            if (v.videoWidth && v.videoHeight) setVideoResolution({ width: v.videoWidth, height: v.videoHeight })
          }}
          onPlaying={e => {
            const v = e.currentTarget
            if (v.videoWidth && v.videoHeight) setVideoResolution({ width: v.videoWidth, height: v.videoHeight })
            setPlayBlocked(false)
            setVideoPlaying(true)
          }}
        />
      )}
      {children}
    </VisionContext.Provider>
  )
}
