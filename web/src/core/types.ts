export type CoreSource = 'system' | 'room' | 'vision' | 'terminal' | 'pip' | 'core'

/**
 * Typed Core Event Contracts (Core Engine V1).
 * Raw camera frames and biometric hand landmarks are strictly prohibited in event payloads.
 */
export interface CoreEventMap {
  'system.ready': {
    version: string
    mode: string
  }
  'room.enter': {
    roomId: string
    attempt: number
  }
  'room.exit': {
    roomId: string
  }
  'room.workspace.opened': {
    roomId: string
    workspace: string
  }
  'room.workspace.closed': {
    roomId: string
    workspace: string
    durationMs: number
  }
  'room.preference.changed': {
    roomId: string
    key: 'clock24h' | 'lighting_preset' | 'desk_lamp' | 'light_bar' | 'decorative_paused'
    value: string | boolean
  }
  'room.music.started': {
    roomId: string
    trackTitle?: string
  }
  'camera.started': {
    facing: 'user' | 'environment'
    width: number
    height: number
  }
  'camera.stopped': {
    reason: 'user' | 'exit' | 'error' | 'disabled'
  }
  'gesture.detected': {
    gestureId: string
    gestureName: string
    handLabel: 'Left' | 'Right' | '?'
    phase: string
    progress: number
  }
  'gesture.pinch.started': {
    gestureId: 'SGP-004'
    handLabel: 'Left' | 'Right'
    normalizedDistance: number
  }
  'gesture.pinch.ended': {
    gestureId: 'SGP-004'
    handLabel: 'Left' | 'Right'
    reason: 'released' | 'tracking_loss' | 'camera_stop' | 'reset'
    durationMs: number
  }
  'gesture.dualPinch.started': {
    gestureId: 'SGP-005'
    hands: readonly ['Left', 'Right']
  }
  'gesture.dualPinch.ended': {
    gestureId: 'SGP-005'
    reason: 'released' | 'tracking_loss' | 'camera_stop' | 'reset'
    remainingHand: 'Left' | 'Right' | null
    durationMs: number
  }
  'gesture.electricLink.started': {
    gestureId: 'SGP-006'
  }
  'gesture.electricLink.ended': {
    gestureId: 'SGP-006'
    reason: 'released' | 'tracking_loss' | 'camera_stop' | 'reset'
    durationMs: number
  }
  'terminal.command.executed': {
    command: string
    ok: boolean
    source: 'root' | 'dev'
  }
  'pip.action.selected': {
    goal: string
    action: string
    animation: string
  }
}

export type CoreEventType = keyof CoreEventMap

export interface CoreEvent<K extends CoreEventType = CoreEventType> {
  readonly id: string
  readonly type: K
  readonly source: CoreSource
  readonly timestamp: number
  readonly payload: Readonly<CoreEventMap[K]>
}

export interface EmitOptions {
  dedupeKey?: string
  dedupeWindowMs?: number
  timestamp?: number
}

export type CoreEventHandler<K extends CoreEventType = CoreEventType> = (event: CoreEvent<K>) => void
export type CoreAnyEventHandler = (event: CoreEvent) => void
export type Unsubscribe = () => void

export interface ReadOnlyCoreEvents {
  on<K extends CoreEventType>(type: K, handler: CoreEventHandler<K>): Unsubscribe
  onAny(handler: CoreAnyEventHandler): Unsubscribe
  getRecentEvents(limit?: number): readonly CoreEvent[]
}
