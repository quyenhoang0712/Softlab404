export type CoreSource = 'system' | 'room' | 'vision' | 'terminal' | 'pip' | 'core'

export type CorePermission =
  | 'vision.camera'
  | 'room.navigate'
  | 'terminal.exec'
  | 'pip.read'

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

export interface CoreState {
  readonly systemReady: boolean
  readonly activeRoom: string | null
  readonly cameraLive: boolean
  readonly cameraFacing: 'user' | 'environment'
  readonly activeGesture: string | null
  readonly lastCommand: string | null
  readonly lastPipAction: string | null
}

export interface CoreCommandContext {
  source: CoreSource
  timestamp: number
  state: CoreState
}

export interface CoreCommandResult<T = unknown> {
  ok: boolean
  code: 'OK' | 'NOT_FOUND' | 'INVALID_PAYLOAD' | 'PERMISSION_DENIED' | 'DUPLICATE_IGNORED' | 'EXECUTION_ERROR'
  message: string
  data?: T
}

export interface CoreCommandDefinition<TPayload = unknown, TData = unknown> {
  id: string
  description: string
  permissions?: readonly CorePermission[]
  dedupeMs?: number
  validate?: (payload: unknown) => payload is TPayload
  execute: (payload: TPayload, ctx: CoreCommandContext) => CoreCommandResult<TData> | void
}

export interface CoreModule {
  readonly id: string
  readonly scope: string
  init: () => void | Unsubscribe
}

export interface ReadOnlyCoreEvents {
  on<K extends CoreEventType>(type: K, handler: CoreEventHandler<K>): Unsubscribe
  onAny(handler: CoreAnyEventHandler): Unsubscribe
  getRecentEvents(limit?: number): readonly CoreEvent[]
}
