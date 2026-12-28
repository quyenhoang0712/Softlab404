import { useEffect, type RefObject } from 'react'
import type { RoomCommand } from '../../../scene/RoomScene'

/** The most one event may zoom by: a mouse wheel with Ctrl held sends far bigger steps than a trackpad. */
const MAX_STEP = 20

type GestureEvent = UIEvent & { scale: number }

/**
 * A pinch in the room zooms the room, never the web page: wherever the pointer is (a button, a popup) and also while
 * the camera is held still. A trackpad's pinch comes as a wheel event with ctrlKey set, or in Safari as gesture
 * events. Two fingers on a touch screen are OrbitControls' own, so there the page is only kept from zooming.
 * The browser's own zoom (Ctrl/⌘ with + and −) still works.
 */
export function usePinchZoom(active: boolean, command: RefObject<((command: RoomCommand) => void) | null>) {
  useEffect(() => {
    if (!active) return
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return
      event.preventDefault()
      // OrbitControls would zoom by a fixed step on top.
      event.stopPropagation()
      const delta = Math.max(-MAX_STEP, Math.min(MAX_STEP, event.deltaY))
      command.current?.({ zoomBy: Math.exp(-delta * 0.01) })
    }
    let scale = 1
    const gestureStart = (event: Event) => {
      event.preventDefault()
      scale = 1
    }
    const gestureChange = (event: Event) => {
      event.preventDefault()
      const now = (event as GestureEvent).scale
      if (navigator.maxTouchPoints === 0 && now > 0) command.current?.({ zoomBy: now / scale })
      scale = now
    }
    const options = { capture: true, passive: false }
    window.addEventListener('wheel', wheel, options)
    window.addEventListener('gesturestart', gestureStart, options)
    window.addEventListener('gesturechange', gestureChange, options)
    return () => {
      window.removeEventListener('wheel', wheel, options)
      window.removeEventListener('gesturestart', gestureStart, options)
      window.removeEventListener('gesturechange', gestureChange, options)
    }
  }, [active, command])
}
