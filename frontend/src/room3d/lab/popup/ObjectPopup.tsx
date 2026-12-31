import { INTERACTIVE_REGISTRY, isUnfinished, OBJECT_PANELS, type InteractiveId } from '../interactions'
import { useVision } from '../VisionContext'
import { PopupPip } from '../../../pip/ui/CornerPip'
import { CraftingPip } from '../../../pip/ui/CraftingPip'
import { Panel } from './panels'
import { PipApp } from '../../../pip/app/PipApp'
import { PopupDialog } from './PopupDialog'

/** The popup of the object that was clicked, over the dimmed room. */
export function ObjectPopup() {
  const { openedObject } = useVision()
  return openedObject && <Popup key={openedObject} object={openedObject} />
}

/**
 * A card headed with the object's name; the page under it is the object's own, or PIP at work on it until there is one.
 * PIP's app has no window: PIP floats over the blurred room, as the clock and the turntable do.
 */
function Popup({ object }: { object: InteractiveId }) {
  const { lang, closeWorkspace } = useVision()
  // The three lamps share one popup, small and to the side, so the room's light shows as it is set.
  const panel = OBJECT_PANELS[object]
  const lights = panel === 'lights'
  const unfinished = isUnfinished(object)
  const name = lights ? { en: 'Lights', vi: 'Đèn' } : INTERACTIVE_REGISTRY[object].name

  return (
    <PopupDialog className={lights ? 'is-lights' : panel === 'pip' ? 'is-pip' : ''} labelledBy="popup-title" onClose={closeWorkspace}>
      {panel === 'pip' ? <><h1 id="popup-title" className="sr-only">{name[lang]}</h1><PipApp /></> : (
        <>
          <div className="popup-window">
            <header className="popup-head"><h1 id="popup-title">{name[lang]}</h1></header>
            <div className="popup-page">{unfinished ? <CraftingPip object={object} lang={lang} /> : <Panel object={object} />}</div>
          </div>
          {!unfinished && <PopupPip object={object} lang={lang} />}
        </>
      )}
    </PopupDialog>
  )
}
