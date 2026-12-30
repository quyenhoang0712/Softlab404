import { useLayoutEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { INTERACTIVE_REGISTRY, OBJECT_PANELS, type InteractiveId } from '../interactions'
import { useVision } from '../VisionContext'
import { Panel } from './panels'
import { PipApp } from './PipApp'

/** The popup of the object that was clicked, over the dimmed room. */
export function ObjectPopup() {
  const { openedObject } = useVision()
  return openedObject && <Popup key={openedObject} object={openedObject} />
}

/**
 * Like a browser window with one tab: the tab names the object and closes it, the page under it is the object's own.
 * PIP's app has no window: PIP floats over the blurred room, as the clock and the turntable do.
 */
function Popup({ object }: { object: InteractiveId }) {
  const { lang, closeWorkspace } = useVision()
  // The three lamps share one popup, small and to the side, so the room's light shows as it is set.
  const panel = OBJECT_PANELS[object]
  const lights = panel === 'lights'
  const name = lights ? { en: 'Lights', vi: 'Đèn' } : INTERACTIVE_REGISTRY[object].name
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

  const tab = (
    <div className="popup-tab">
      <h1 id="popup-title">{name[lang]}</h1>
      <button type="button" className="popup-close" onClick={closeWorkspace} autoFocus aria-label={lang === 'vi' ? 'Đóng' : 'Close'}>
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  )
  return (
    <dialog
      ref={dialogRef}
      className={`popup ${lights ? 'is-lights' : panel === 'pip' ? 'is-pip' : ''}`}
      aria-labelledby="popup-title"
      onClose={closeWorkspace}
      onCancel={e => {
        e.preventDefault()
        closeWorkspace()
      }}
      // Pressed and let go outside: text selected past the popup's edge does not close it.
      onPointerDown={e => { pressedOutsideRef.current = e.target === dialogRef.current }}
      onClick={e => {
        if (e.target === dialogRef.current && pressedOutsideRef.current) closeWorkspace()
      }}
    >
      {panel === 'pip' ? <PipApp tab={tab} /> : (
        <div className="popup-window">
          <header className="popup-strip">{tab}</header>
          <div className="popup-page"><Panel object={object} /></div>
        </div>
      )}
    </dialog>
  )
}
