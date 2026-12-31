import { useEffect, useState, type RefObject } from 'react'
import { isRoomAvailable, resolveRoomTarget, type RoomId, type RoomNode } from '../../room3d/registry'

/**
 * Where the Terminal's focus and size go: the page follows the on-screen keyboard (visualViewport),
 * the prompt takes focus when it can and lets go during a transition, and while the room list is
 * open, Esc closes it and a digit picks a room.
 */
export function useTerminalFocus({
  pageRef,
  bodyRef,
  inputRef,
  admin,
  booted,
  transitioning,
  isLocked,
  selectingRoom,
  rooms,
  onCloseSelector,
  onSelectRoom,
}: {
  pageRef: RefObject<HTMLElement | null>
  bodyRef: RefObject<HTMLDivElement | null>
  inputRef: RefObject<HTMLInputElement | null>
  admin: boolean
  booted: boolean
  transitioning: boolean
  isLocked: boolean
  selectingRoom: boolean
  rooms: readonly RoomNode[]
  onCloseSelector: () => void
  onSelectRoom: (roomId: RoomId) => void
}) {
  const [keyboardOpen, setKeyboardOpen] = useState(false)

  useEffect(() => {
    const vv = window.visualViewport
    const page = pageRef.current
    if (!vv || !page) return
    const syncViewport = () => {
      const h = Math.round(vv.height)
      const top = Math.max(0, Math.round(vv.offsetTop))
      const kbd = window.innerHeight - vv.height > 120
      page.style.setProperty('--vv-height', `${h}px`)
      page.style.setProperty('--vv-top', `${top}px`)
      setKeyboardOpen(kbd)
      if (kbd && document.activeElement === inputRef.current) {
        window.requestAnimationFrame(() => {
          const out = bodyRef.current
          if (out) out.scrollTop = out.scrollHeight
        })
      }
    }
    syncViewport()
    vv.addEventListener('resize', syncViewport)
    vv.addEventListener('scroll', syncViewport)
    return () => {
      vv.removeEventListener('resize', syncViewport)
      vv.removeEventListener('scroll', syncViewport)
      page.style.removeProperty('--vv-height')
      page.style.removeProperty('--vv-top')
    }
  }, [pageRef, bodyRef, inputRef])

  useEffect(() => {
    if (!transitioning) return
    inputRef.current?.blur()
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  }, [transitioning, inputRef])

  useEffect(() => {
    if (admin || !selectingRoom || isLocked) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (e.target instanceof Element && e.target !== document.body && !pageRef.current?.contains(e.target)) return
      if (e.key === 'Escape') {
        e.preventDefault()
        onCloseSelector()
        return
      }
      if (/^[1-9]$/.test(e.key) && document.activeElement !== inputRef.current) {
        const room = resolveRoomTarget(e.key, rooms)
        if (room && isRoomAvailable(room)) {
          e.preventDefault()
          onSelectRoom(room.id)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [admin, selectingRoom, isLocked, onCloseSelector, onSelectRoom, rooms, pageRef, inputRef])

  useEffect(() => {
    if (admin || !booted || isLocked) return
    if (!window.matchMedia('(pointer: coarse)').matches) {
      inputRef.current?.focus({ preventScroll: true })
    }
  }, [admin, booted, isLocked, selectingRoom, inputRef])

  return { keyboardOpen }
}
