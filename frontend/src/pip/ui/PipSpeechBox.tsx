import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Lang } from '../host'
import type { Pip3DEmotionId } from '..'
import { PIP_MOOD_TAG } from './pipMoodTag'
import { createPipTalkTracker } from './pipVoice'

const TICK_MS = 24
/** However long the text, it is all there by then. */
const LONGEST_MS = 1600

/** How far in the second column of a table's row begins, so that a row too long for the box goes on under it; 0 for talk. */
const hang = (line: string) => /^\s{2,}\S.*?\s{2,}(?=\S)/.exec(line)?.[0].length ?? 0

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
  const talkRef = useRef({ text, count: 0, tracker: createPipTalkTracker() })

  useEffect(() => {
    onTypingRef.current?.(typing)
    if (!typing) return
    const step = Math.max(1, Math.ceil(text.length / (LONGEST_MS / TICK_MS)))
    const id = window.setInterval(() => setShown(n => Math.min(text.length, n + step)), TICK_MS)
    return () => window.clearInterval(id)
  }, [typing, text])

  // Tiny voice beeps in step with letter-by-letter reveal; silent under reduced motion.
  useEffect(() => {
    const state = talkRef.current
    if (reducedMotion || state.text !== text || shown <= state.count) {
      state.text = text
      state.count = shown
      state.tracker.reset()
      return
    }
    state.tracker.advance(text, state.count, shown, face)
    state.count = shown
  }, [face, reducedMotion, shown, text])

  return (
    <div className={`pip-3d-bubble is-standing is-${face}${children ? ' has-actions' : ''}`}>
      <span className="pip-3d-bubble-side">
        <span className="pip-3d-bubble-tag">{PIP_MOOD_TAG[face][lang]}</span>
        {battery}
      </span>
      {/* Read out once, whole; the letters coming in one by one are for the eye. */}
      <span className="sr-only" role="status">{text}</span>
      <span className="pip-3d-bubble-text" aria-hidden="true">
        {(typing ? text.slice(0, shown) : text).split('\n').map((line, i) => {
          const at = hang(line)
          return <span key={i} style={at ? { paddingLeft: `${at}ch`, textIndent: `${-at}ch` } : undefined}>{line || ' '}</span>
        })}
      </span>
      {children && <span className="pip-3d-bubble-actions">{children}</span>}
    </div>
  )
}
