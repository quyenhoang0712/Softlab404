import type { ComponentType } from 'react'
import { reportPopup } from '../../../pip/host/popups'
import { INTERACTIVE_REGISTRY, OBJECT_PANELS, type InteractiveId, type PanelId } from '../interactions'
import { useVision } from '../VisionContext'

const PANELS: Record<Exclude<PanelId, 'pip'>, ComponentType<{ object: InteractiveId }>> = { lights: Lights }

/** What is in an object's popup. PIP's app is a popup of its own: see ObjectPopup. */
export function Panel({ object }: { object: InteractiveId }) {
  const id = OBJECT_PANELS[object]
  const Content = id && id !== 'pip' && PANELS[id]
  return Content && <Content object={object} />
}

const LAMPS = [
  { object: 'lighting_lamp', on: 'deskLampOn', level: 'deskLampLevel' },
  { object: 'lighting_bar', on: 'lightBarOn', level: 'lightBarLevel' },
  { object: 'bench-lamp', on: 'benchLampOn', level: 'benchLampLevel' },
] as const

/** A row for each lamp; the one that was clicked stands out. */
function Lights({ object }: { object: InteractiveId }) {
  const { lang, lighting, setLighting } = useVision()
  return (
    <ul className="popup-lamps">
      {LAMPS.map(lamp => {
        const name = INTERACTIVE_REGISTRY[lamp.object].name[lang]
        const on = lighting[lamp.on]
        const percent = Math.round(lighting[lamp.level] * 100)
        return (
          <li key={lamp.object} aria-current={lamp.object === object || undefined}>
            <label className="popup-switch">
              <span>{name}</span>
              <input
                type="checkbox"
                role="switch"
                checked={on}
                // Switched on at 0 % it would stay dark.
                onChange={() => {
                  setLighting({ [lamp.on]: !on, ...(!on && percent === 0 && { [lamp.level]: 1 }) })
                  reportPopup({ kind: on ? 'lightOff' : 'lightOn' })
                }}
              />
            </label>
            <div className="popup-row">
              <input
                type="range"
                min={0}
                max={100}
                value={percent}
                // A lamp that is off comes on as its brightness is set.
                onChange={e => setLighting({ [lamp.level]: Number(e.target.value) / 100, ...(!on && { [lamp.on]: true }) })}
                aria-label={lang === 'vi' ? `Độ sáng ${name}` : `${name} brightness`}
              />
              <output className="popup-lamp-level">{percent}%</output>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
