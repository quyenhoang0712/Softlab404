import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { PopupClose } from './PopupClose'

/** A popup over the room, with its way out: the button at the right, Escape, and (unless told not to) a press beside it. */
export function PopupDialog({ className = '', labelledBy, onClose, outsideCloses = true, children }: {
  className?: string
  labelledBy: string
  onClose: () => void
  outsideCloses?: boolean
  children: ReactNode
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const pressedOutsideRef = useRef(false)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className={`popup ${className}`}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onCancel={e => {
        e.preventDefault()
        onClose()
      }}
      // Pressed and let go outside: text selected past the popup's edge does not close it.
      onPointerDown={e => { pressedOutsideRef.current = e.target === dialogRef.current }}
      onClick={e => {
        if (outsideCloses && e.target === dialogRef.current && pressedOutsideRef.current) onClose()
      }}
    >
      <PopupClose onClose={onClose} autoFocus />
      {children}
    </dialog>
  )
}
