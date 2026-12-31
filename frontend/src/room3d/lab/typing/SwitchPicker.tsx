import { useEffect, useRef, useState } from 'react'
import { SWITCHES, playKey, setSwitch, type SwitchInfo } from '../../../typing'
import { reportPopup } from '../../../pip/host/popups'
import { useVision } from '../VisionContext'

const FEEL = { linear: { en: 'linear', vi: 'trơn' }, tactile: { en: 'tactile', vi: 'có khấc' }, clicky: { en: 'clicky', vi: 'lách cách' } }
/** How long the key of a switch being tried stays down, ms. */
const TRY_MS = 110

/** The switches under the keys: a click puts them in, and lets them be heard. */
export function SwitchPicker({ chosen, onChoose }: { chosen: string; onChoose: (id: string) => void }) {
  const { lang } = useVision()
  const vi = lang === 'vi'
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [trying, setTrying] = useState<string | null>(null)
  const askRef = useRef(0)
  const timerRef = useRef(0)

  const put = (id: string, then?: () => void) => {
    const ask = ++askRef.current
    setStatus('loading')
    setSwitch(id).then(
      () => {
        if (ask !== askRef.current) return
        setStatus('ready')
        then?.()
      },
      () => { if (ask === askRef.current) setStatus('failed') },
    )
  }
  const firstRef = useRef(() => put(chosen))
  useEffect(() => {
    firstRef.current()
    return () => {
      askRef.current = 0
      window.clearTimeout(timerRef.current)
    }
  }, [])

  const tryOut = ({ id, feel }: SwitchInfo) => {
    if (id !== chosen) reportPopup({ kind: 'switch', feel })
    onChoose(id)
    put(id, () => {
      window.clearTimeout(timerRef.current)
      setTrying(id)
      playKey('KeyF', 'press')
      timerRef.current = window.setTimeout(() => {
        setTrying(null)
        playKey('KeyF', 'release')
      }, TRY_MS)
    })
  }

  return (
    <section className="typing-card typing-switches" aria-labelledby="typing-switches-title">
      <h3 id="typing-switches-title">Switch</h3>
      <ul>
        {SWITCHES.map(info => (
          <li key={info.id}>
            <button type="button" aria-pressed={info.id === chosen} onClick={() => tryOut(info)}>
              <SwitchDrawing info={info} down={trying === info.id} />
              <span>
                {info.name}
                <small>{FEEL[info.feel][lang]}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p role="status">{status === 'failed' ? (vi ? 'Chưa tải được tiếng của switch này.' : 'The sounds of this switch could not be loaded.') : ''}</p>
    </section>
  )
}

/** A switch from the front: the stem in its colour, the two halves of the housing, the legs. */
function SwitchDrawing({ info, down }: { info: SwitchInfo; down: boolean }) {
  return (
    <svg className={down ? 'is-down' : undefined} viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">
      <g className="typing-stem" fill={info.stem}>
        <rect x="12" y="8" width="16" height="12" rx="1.5" />
        <rect x="17.5" y="2" width="5" height="8" rx="0.8" />
        <rect x="13.5" y="4" width="13" height="4" rx="0.8" />
      </g>
      <path d="M10 13h20l4 10H6z" fill={info.top} />
      <path d="M12.5 15h15l0.8 2h-16.6z" fill="#fff" opacity="0.22" />
      <path d="M5 23h30v3H5z" fill={info.bottom} />
      <path d="M8 26h24l-1.5 7h-21z" fill={info.bottom} />
      <path d="M5 23h30v1H5z" fill="#000" opacity="0.2" />
      <path d="M13 33h2v5h-2zM25 33h2v4h-2z" fill="#c9a15a" />
      <rect x="18" y="33" width="4" height="4" rx="1" fill={info.bottom} />
    </svg>
  )
}
