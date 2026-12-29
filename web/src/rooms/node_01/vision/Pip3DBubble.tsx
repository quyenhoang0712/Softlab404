import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Lang } from '../../../i18n'
import { computeBubbleDurationMs, type Pip3DEmotionId, type PipMoodId } from '../../../pip'

const PIP_MOOD_TAG: Record<PipMoodId | Pip3DEmotionId, { vi: string; en: string }> = {
  happy: { vi: 'Vui', en: 'Happy' },
  sad: { vi: 'Buồn', en: 'Sad' },
  sulky: { vi: 'Dỗi', en: 'Sulky' },
  excited: { vi: 'Hào hứng', en: 'Excited' },
  shy: { vi: 'Ngượng', en: 'Shy' },
  sleepy: { vi: 'Buồn ngủ', en: 'Sleepy' },
  // PIP's older moods keep their own names, the same in both languages.
  bored: { vi: 'Chán', en: 'Bored' },
  tired: { vi: 'Mệt', en: 'Tired' },
  curious: { vi: 'Tò mò', en: 'Curious' },
}

export interface Pip3DBubbleAction {
  label: string
  onClick: () => void
}

export interface Pip3DBubbleProps {
  mood: PipMoodId | Pip3DEmotionId
  lines: readonly string[]
  sequenceId: number
  action?: Pip3DBubbleAction
  secondary?: Pip3DBubbleAction
  /** Replaces the mood label, e.g. a tour's "2/10". */
  tag?: string
  /** Shown under the mood label: PIP's battery, when there is something to show. */
  battery?: ReactNode
  /** Stays until a button is pressed instead of fading after a reading pause. */
  sticky?: boolean
  pos: { x: number; y: number }
  stageSize: { width: number; height: number }
  safeTop: number
  safeBottom: number
  lang: Lang
  reducedMotion: boolean
  onDone: () => void
}

const EDGE_PAD = 12
const CHAR_INTERVAL_MS = 24

/**
 * Floating speech bubble pinned above 3D PIP's head:
 * - Dark surface, warm gold border, left mood tag, downward pointer aimed at PIP.
 * - Progressive typewriter reveal (instant under prefers-reduced-motion).
 * - Clamps cleanly inside viewport & HUD insets (including narrow mobile screens).
 * - Supports chained 2-3 sentence banter with length-proportional display duration.
 */
export function Pip3DBubble({
  mood,
  lines,
  sequenceId,
  action,
  secondary,
  tag,
  battery,
  sticky = false,
  pos,
  stageSize,
  safeTop,
  safeBottom,
  lang,
  reducedMotion,
  onDone,
}: Pip3DBubbleProps) {
  const bubbleRef = useRef<HTMLDivElement>(null)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  const [lineIdx, setLineIdx] = useState(0)
  const [charCount, setCharCount] = useState(0)
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 240, h: 46 })

  const activeText = lines[lineIdx] ?? ''

  // Reset when a new speech sequence arrives
  useEffect(() => {
    setLineIdx(0)
    setCharCount(reducedMotion ? (lines[0]?.length ?? 0) : 0)
  }, [sequenceId, lines, reducedMotion])

  // Typewriter reveal + length-proportional advance to next chained line or dismiss
  useEffect(() => {
    if (!activeText) {
      onDoneRef.current()
      return
    }
    if (reducedMotion) {
      setCharCount(activeText.length)
    } else if (charCount < activeText.length) {
      const id = window.setTimeout(() => {
        setCharCount(c => Math.min(activeText.length, c + 1))
      }, CHAR_INTERVAL_MS)
      return () => window.clearTimeout(id)
    }

    if (sticky) return

    const baseHold = computeBubbleDurationMs(activeText)
    const holdMs = action ? Math.max(5400, baseHold) : baseHold
    const timer = window.setTimeout(() => {
      if (lineIdx + 1 < lines.length) {
        setLineIdx(i => i + 1)
        setCharCount(reducedMotion ? (lines[lineIdx + 1]?.length ?? 0) : 0)
      } else {
        onDoneRef.current()
      }
    }, holdMs)
    return () => window.clearTimeout(timer)
  }, [activeText, charCount, lineIdx, lines, reducedMotion, action, sticky])

  // Measure rendered bubble dimensions so clamping is exact on desktop & mobile
  useLayoutEffect(() => {
    const el = bubbleRef.current
    if (!el) return
    const w = el.offsetWidth
    const h = el.offsetHeight
    setBox(prev => (Math.abs(prev.w - w) > 2 || Math.abs(prev.h - h) > 2 ? { w, h } : prev))
  }, [activeText, mood, lang])

  if (!activeText) return null

  const sw = Math.max(stageSize.width, 320)
  const sh = Math.max(stageSize.height, 240)
  const halfW = box.w / 2
  const minX = EDGE_PAD + halfW
  const maxX = Math.max(minX, sw - EDGE_PAD - halfW)
  const clampedX = Math.max(minX, Math.min(maxX, pos.x))

  const minTopAbove = safeTop + 10 + box.h + 14
  const flipBelow = pos.y < minTopAbove
  const maxTop = Math.max(minTopAbove, sh - safeBottom - 16)
  const clampedY = flipBelow
    ? Math.min(sh - safeBottom - box.h - 24, Math.max(safeTop + 12, pos.y + 38))
    : Math.max(minTopAbove, Math.min(maxTop, pos.y))

  // Shift the pointer arrow so it still points directly at PIP even when clamped horizontally
  const arrowOffsetPx = Math.max(-halfW + 16, Math.min(halfW - 16, pos.x - clampedX))
  const shownText = reducedMotion ? activeText : activeText.slice(0, charCount)

  return (
    <div
      ref={bubbleRef}
      className={`pip-3d-bubble is-${mood}${flipBelow ? ' is-below' : ''}${action || secondary ? ' has-actions' : ''}`}
      style={{
        left: `${Math.round(clampedX)}px`,
        top: `${Math.round(clampedY)}px`,
        ['--pip-arrow-offset' as string]: `${Math.round(arrowOffsetPx)}px`,
      }}
      role="status"
      aria-live="polite"
    >
      <span className="pip-3d-bubble-side">
        <span className="pip-3d-bubble-tag">{tag ?? PIP_MOOD_TAG[mood][lang]}</span>
        {battery}
      </span>
      <span className="pip-3d-bubble-text">{shownText}</span>
      {(action || secondary) && (
        <span className="pip-3d-bubble-actions">
          {secondary && (
            <button type="button" className="pip-3d-bubble-action is-quiet" onClick={secondary.onClick}>
              {secondary.label}
            </button>
          )}
          {action && (
            <button type="button" className="pip-3d-bubble-action" onClick={action.onClick}>
              {action.label}
            </button>
          )}
        </span>
      )}
    </div>
  )
}
