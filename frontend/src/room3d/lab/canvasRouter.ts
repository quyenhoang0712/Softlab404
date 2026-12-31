export type CanvasRole = 'composite' | 'overlay'
export type ActiveVisionTab = 'camera' | 'pipeline' | 'tracking' | 'system'

export interface CanvasSlots<T = HTMLCanvasElement> {
  composite: T | null
  overlay: T | null
}

export interface CanvasTarget<T = HTMLCanvasElement> {
  canvas: T | null
  mode: CanvasRole
}

export function createCanvasSlots<T = HTMLCanvasElement>(): CanvasSlots<T> {
  return { composite: null, overlay: null }
}

export function setCanvasSlot<T>(
  slots: CanvasSlots<T>,
  role: CanvasRole,
  canvas: T | null,
  expectedExisting?: T | null,
): void {
  if (canvas === null && expectedExisting !== undefined && slots[role] !== expectedExisting) {
    return
  }
  slots[role] = canvas
}

export function resolveCanvasTarget<T>(
  slots: CanvasSlots<T>,
  state: { expanded: boolean; activeTab: ActiveVisionTab },
): CanvasTarget<T> {
  if (state.activeTab !== 'camera') {
    return { canvas: null, mode: state.expanded ? 'overlay' : 'composite' }
  }
  if (state.expanded) {
    return { canvas: slots.overlay, mode: 'overlay' }
  }
  return { canvas: slots.composite, mode: 'composite' }
}
