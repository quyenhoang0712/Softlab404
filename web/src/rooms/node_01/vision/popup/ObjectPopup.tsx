import { useLayoutEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { INTERACTIVE_REGISTRY, OBJECT_PANELS, type InteractiveId } from '../interactions'
import { useVision } from '../VisionContext'
import { BookshelfStage } from './BookshelfStage'
import { Panel } from './panels'

/** The popup of the object that was clicked, over the dimmed room; for the bookshelf, a bookshelf that comes out to the visitor. */
export function ObjectPopup() {
  const { openedObject } = useVision()
  if (!openedObject) return null
  if (OBJECT_PANELS[openedObject] === 'library') return <BookshelfStage key={openedObject} />
  return <Popup key={openedObject} object={openedObject} />
}

/** Like a browser window with one tab: the tab names the object and closes it, the page under it is the object's own. */
function Popup({ object }: { object: InteractiveId }) {
  const { lang, closeWorkspace } = useVision()
  // The three lamps share one popup, small and to the side, so the room's light shows as it is set.
  const lights = OBJECT_PANELS[object] === 'lights'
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

  return (
    <dialog
      ref={dialogRef}
      className={`popup ${lights ? 'is-lights' : ''}`}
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
      <div className="popup-window">
        <header className="popup-strip">
          <div className="popup-tab">
            <h1 id="popup-title">{name[lang]}</h1>
            <button type="button" className="popup-close" onClick={closeWorkspace} autoFocus aria-label={lang === 'vi' ? 'Đóng' : 'Close'}>
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        </header>
        <div className="popup-page"><Panel object={object} /></div>
      </div>
    </dialog>
  )
}
