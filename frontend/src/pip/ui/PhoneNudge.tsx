import { useEffect, useMemo, useRef, useState } from 'react'
import type { Lang } from '../host'
import { createNeutralPose } from '../animation/pose'
import { getPipPresence, pipMayTalk } from '../presence'
import { phoneLine, watchPhone, type PhoneMoment } from '../room/phoneLines'
import { PipCharacterSvg } from '../svg/PipCharacterSvg'
import { playPipEmotionSound } from './pipVoice'
import './phoneNudge.css'

const SHOWN_MS = 6500
const FACES = { picked: 'sulky', still: 'sad', down: 'happy' } as const

/** PIP looks in from the top of the screen about the phone, over whatever is open: a book, more often than the room. */
export function PhoneNudge({ lang }: { lang: Lang }) {
  const ref = useRef<HTMLDivElement>(null)
  const [nudge, setNudge] = useState<{ moment: PhoneMoment; text: string } | null>(null)
  useEffect(() => watchPhone(moment => {
    if (!pipMayTalk(getPipPresence())) return
    setNudge({ moment, text: phoneLine(moment, lang) })
    // Heard as well: the book being read may be in another window.
    playPipEmotionSound(FACES[moment])
  }), [lang])
  useEffect(() => {
    if (!nudge) return
    // Shown anew each time, so it is above a popup opened since.
    ref.current?.showPopover?.()
    const id = window.setTimeout(() => setNudge(null), SHOWN_MS)
    return () => window.clearTimeout(id)
  }, [nudge])
  const pose = useMemo(() => createNeutralPose(), [])
  if (!nudge) return null
  return (
    <div key={nudge.text} ref={ref} popover="manual" className="phone-nudge" role="status">
      <PipCharacterSvg pose={pose} emotion3d={FACES[nudge.moment]} timeSec={0} theme="night" reducedMotion size={64} decorative />
      <p>{nudge.text}</p>
    </div>
  )
}
