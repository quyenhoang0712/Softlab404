import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Lang } from '../host'
import { createNeutralPose } from '../animation/pose'
import { getPipPresence, pipMayTalk } from '../presence'
import { type Peek, watchPeek } from '../room/peek'
import { phoneLine, watchPhone } from '../room/phoneLines'
import { PipCharacterSvg } from '../svg/PipCharacterSvg'
import { playPipEmotionSound } from './pipVoice'
import './pipPeek.css'

const SHOWN_MS = 6500
const ASKED_MS = 25_000
const PHONE_FACES = { picked: 'sulky', still: 'sad', down: 'happy' } as const

/** Where it goes: a window that is open over the room switches off everything outside it, buttons too. */
const topWindow = () => [...document.querySelectorAll('dialog:modal')].at(-1) ?? document.body

/** PIP looks in from the top of the screen, over whatever is open: about the phone, or with a question once time is up. */
export function PipPeek({ lang }: { lang: Lang }) {
  const ref = useRef<HTMLDivElement>(null)
  const [peek, setPeek] = useState<Peek | null>(null)
  const [host, setHost] = useState<Element | null>(null)
  useEffect(() => {
    const show = (next: Peek | null) => {
      if (next && !pipMayTalk(getPipPresence())) return
      setPeek(next)
      if (!next) return
      setHost(topWindow())
      // Heard as well: the book being read may be in another window.
      playPipEmotionSound(next.face)
    }
    const offPhone = watchPhone(moment => show({ text: phoneLine(moment, lang), face: PHONE_FACES[moment] }))
    const offPeek = watchPeek(show)
    return () => {
      offPhone()
      offPeek()
    }
  }, [lang])
  useEffect(() => {
    if (!peek) return
    // Shown anew each time, so it is above a popup opened since.
    ref.current?.showPopover?.()
    const id = window.setTimeout(() => setPeek(null), peek.answers ? ASKED_MS : SHOWN_MS)
    return () => window.clearTimeout(id)
  }, [peek])
  const pose = useMemo(() => createNeutralPose(), [])
  if (!peek || !host) return null
  return createPortal(
    <div key={peek.text} ref={ref} popover="manual" className={`pip-peek${peek.answers ? ' is-asking' : ''}`} role="status">
      <PipCharacterSvg pose={pose} emotion3d={peek.face} timeSec={0} theme="night" reducedMotion size={64} decorative />
      <div>
        <p>{peek.text}</p>
        {peek.answers && (
          <div className="pip-peek-answers">
            {peek.answers.map(({ label, onClick }, i) => (
              <button
                key={label}
                type="button"
                className={`pip-3d-bubble-action${i === 0 ? '' : ' is-quiet'}`}
                onClick={() => {
                  setPeek(null)
                  onClick()
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>,
    host,
  )
}
