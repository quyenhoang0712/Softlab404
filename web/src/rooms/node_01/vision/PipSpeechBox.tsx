import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Lang } from '../../../i18n'
import type { Pip3DEmotionId } from '../../../pip'
import { PIP_MOOD_TAG } from './pipMoodTag'

const TICK_MS = 24
/** However long the text, it is all there by then. */
const LONGEST_MS = 1600

/**
 * PIP's speech box from the room, standing still above PIP: typed out letter by letter, and it stays.
 * Give it a new `key` for each thing PIP says.
 */
export function PipSpeechBox({ face, text, lang, reducedMotion, battery, onTyping, children }: {
  face: Pip3DEmotionId
  text: string
  lang: Lang
  reducedMotion: boolean
  battery?: ReactNode
  /** True while PIP is still saying it. */
  onTyping?: (typing: boolean) => void
  /** Buttons under the text. */
  children?: ReactNode
}) {
  const [shown, setShown] = useState(0)
  const typing = !reducedMotion && shown < text.length
  const onTypingRef = useRef(onTyping)
  onTypingRef.current = onTyping

  useEffect(() => {
    onTypingRef.current?.(typing)
    if (!typing) return
    const step = Math.max(1, Math.ceil(text.length / (LONGEST_MS / TICK_MS)))
    const id = window.setInterval(() => setShown(n => Math.min(text.length, n + step)), TICK_MS)
    return () => window.clearInterval(id)
  }, [typing, text])

  return (
    <div className={`pip-3d-bubble is-standing is-${face}${children ? ' has-actions' : ''}`}>
      <span className="pip-3d-bubble-side">
        <span className="pip-3d-bubble-tag">{PIP_MOOD_TAG[face][lang]}</span>
        {battery}
      </span>
      {/* Read out once, whole; the letters coming in one by one are for the eye. */}
      <span className="sr-only" role="status">{text}</span>
      <span className="pip-3d-bubble-text" aria-hidden="true">{typing ? text.slice(0, shown) : text}</span>
      {children && <span className="pip-3d-bubble-actions">{children}</span>}
    </div>
  )
}
