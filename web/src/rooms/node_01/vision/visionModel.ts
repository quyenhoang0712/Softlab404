import type { Hand } from '../../../camera/vision/hands'
import type { LightingMode } from '../../../scene/lighting'

export type MonitorTab = 'camera' | 'pipeline' | 'tracking' | 'system'
export interface Settings {
  tracking: boolean
  skeleton: boolean
}
export const DEFAULT_SETTINGS: Settings = { tracking: true, skeleton: true }
export type ModelStatus = 'idle' | 'loading' | 'ready' | 'error'
export type WebGLStatus = 'webgl2' | 'webgl' | 'unavailable'

export interface LightingState {
  lightBarOn: boolean
  deskLampOn: boolean
  /** The lamp on the lab bench, and the warm light pooled over the bench. */
  benchLampOn: boolean
  /** How bright each lamp is while it is on, 0 to 1. */
  deskLampLevel: number
  lightBarLevel: number
  benchLampLevel: number
  brightness: number
  warmth: number
  preset: LightingMode
}

export const DEFAULT_LIGHTING: LightingState = {
  lightBarOn: true,
  deskLampOn: true,
  benchLampOn: true,
  deskLampLevel: 1,
  lightBarLevel: 1,
  benchLampLevel: 1,
  brightness: 1,
  warmth: 0.45,
  preset: 'auto',
}


export interface SceneMetrics {
  renderFps: number
  frameTimeMs: number
  drawCalls: number
  geometries: number
  textures: number
}

export const INITIAL_SCENE_METRICS: SceneMetrics = {
  renderFps: 0,
  frameTimeMs: 0,
  drawCalls: 0,
  geometries: 0,
  textures: 0,
}

export interface TrackedHandSummary {
  label: Hand['label']
  fingers: number | null
  confidence: number
  landmarks: number
}

export interface VisionTelemetry {
  modelStatus: ModelStatus
  backend: string
  inferenceFps: number
  renderFps: number
  latencyMs: number
  hands: TrackedHandSummary[]
  totalLandmarks: number
  totalFingers: string
  gesture: string
  activeEffect: string
}

export const INITIAL_TELEMETRY: VisionTelemetry = {
  modelStatus: 'idle',
  backend: 'idle',
  inferenceFps: 0,
  renderFps: 0,
  latencyMs: 0,
  hands: [],
  totalLandmarks: 0,
  totalFingers: '',
  gesture: '',
  activeEffect: '',
}

export function detectWebGL(): WebGLStatus {
  try {
    const canvas = document.createElement('canvas')
    if (canvas.getContext('webgl2')) return 'webgl2'
    if (canvas.getContext('webgl')) return 'webgl'
    return 'unavailable'
  } catch {
    return 'unavailable'
  }
}
