import { useLayoutEffect, useRef, useState } from 'react'
import { ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { useI18n } from '../i18n'
import { rectOverlapsZone, type RectBox } from './spatial/terminalEnvironment'

export interface PipSpeechChoice {
  label: string
  primary?: boolean
  onSelect: () => void
}

export interface PipSpeechBubble {
  id: number
  text: string
  command?: string | null
  autoDismissMs?: number
  stepLabel?: string
  choices?: readonly PipSpeechChoice[]
  onNext?: () => void
  onSkip?: () => void
  onVoluntaryFeedback?: (helpful: boolean) => void
}

interface FloatingDialogueProps {
  bubble: PipSpeechBubble
  pipX: number
  pipY: number
  containerWidth: number
  containerHeight: number
  stageTop?: number
  noGoZones?: readonly RectBox[]
  onRunCommand?: (cmd: string) => void
  onClose: () => void
}

/**
 * Phase 7 & Intro: Minimal Softlab-themed Floating Speech Bubble.
 * Always follows PIP's live coordinates and chooses a placement that avoids
 * overlapping terminal text, command input, and control buttons.
 */
export function FloatingDialogue({
  bubble,
  pipX,
  pipY,
  containerWidth,
  containerHeight,
  stageTop = 80,
  noGoZones = [],
  onRunCommand,
  onClose,
}: FloatingDialogueProps) {
  const { lang } = useI18n()
  const bubbleRef = useRef<HTMLDivElement | null>(null)
  const fallbackW = 248
  const fallbackH = bubble.choices?.length ? 104 : bubble.command ? 82 : 56
  const [measured, setMeasured] = useState<{ w: number; h: number }>({ w: fallbackW, h: fallbackH })

  useLayoutEffect(() => {
    const el = bubbleRef.current
    if (!el) return
    const update = () => {
      const r = el.getBoundingClientRect()
      if (r.width > 10 && r.height > 10) {
        const w = Math.ceil(r.width)
        const h = Math.ceil(r.height)
        setMeasured(prev => (Math.abs(prev.w - w) > 2 || Math.abs(prev.h - h) > 2 ? { w, h } : prev))
      }
    }
    update()
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update)
      ro.observe(el)
      return () => ro.disconnect()
    }
  }, [bubble.id, bubble.text, bubble.command, bubble.choices?.length])

  const estW = measured.w
  const estH = measured.h
  const nearRight = pipX > containerWidth * 0.56
  const nearBottom = pipY > containerHeight - 110
  const hasTopRoom = stageTop + pipY - 36 - estH >= 8

  const clampedX = Math.max(12, Math.min(containerWidth - 12, pipX))

  type Placement = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
  const candidates: { left: number; top: number; placement: Placement }[] = []

  // Prefer placing ABOVE the roof/PIP when there is viewport headroom so terminal text is never covered.
  if (hasTopRoom || nearBottom) {
    candidates.push({ left: clampedX, top: pipY - 36, placement: nearRight ? 'top-left' : 'top-right' })
    candidates.push({ left: clampedX, top: pipY - 36, placement: nearRight ? 'top-right' : 'top-left' })
  }
  candidates.push({ left: clampedX, top: pipY + 34, placement: nearRight ? 'bottom-left' : 'bottom-right' })
  candidates.push({ left: clampedX, top: pipY + 34, placement: nearRight ? 'bottom-right' : 'bottom-left' })
  // Safe roof fallback centered above the terminal header (always outside terminal text no-go zones)
  if (stageTop - 14 - estH >= 8) {
    candidates.push({ left: Math.min(containerWidth - 12, Math.max(estW + 12, containerWidth - 24)), top: -14, placement: 'top-left' })
    candidates.push({ left: 12, top: -14, placement: 'top-right' })
  }

  const bubbleBox = (c: { left: number; top: number; placement: Placement }) => ({
    x: c.placement.endsWith('left') ? c.left - estW : c.left,
    y: c.placement.startsWith('top') ? c.top - estH : c.top,
    width: estW,
    height: estH,
  })

  const fitsViewport = (box: { x: number; y: number; width: number; height: number }) =>
    stageTop + box.y >= 8 &&
    box.x >= 4 &&
    box.x + box.width <= containerWidth - 4

  const isSafeCandidate = (c: { left: number; top: number; placement: Placement }) => {
    const box = bubbleBox(c)
    return fitsViewport(box) && !noGoZones.some(z => rectOverlapsZone(box, z))
  }

  const best =
    candidates.find(isSafeCandidate) ??
    candidates.find(c => !noGoZones.some(z => rectOverlapsZone(bubbleBox(c), z))) ??
    null

  // Never use an unsafe fallback that covers terminal text/controls.
  // For non-interactive chatter, defer completely; for critical interactive choices, pin to top safe margin outside terminal body.
  if (!best) {
    if (!bubble.choices?.length && !bubble.onNext) {
      return null
    }
    const safeRoofTop = Math.max(estH + 8 - stageTop, -12)
    const safeRoofLeft = Math.min(containerWidth - 8, Math.max(estW + 8, containerWidth - 16))
    const roofBox = { x: safeRoofLeft - estW, y: safeRoofTop - estH, width: estW, height: estH }
    if (noGoZones.some(z => rectOverlapsZone(roofBox, z))) {
      return null
    }
    return (
      <div
        ref={bubbleRef}
        className="pip-speech pip-speech--top-left"
        style={{ left: `${safeRoofLeft}px`, top: `${safeRoofTop}px` }}
        role="status"
        aria-live="polite"
        onMouseDown={e => e.preventDefault()}
      >
        <div className="pip-speech-row">
          <span className="pip-speech-text">{bubble.text}</span>
          <button
            type="button"
            className="pip-speech-close"
            onClick={bubble.onSkip ?? onClose}
            aria-label={lang === 'vi' ? 'Đóng lời thoại' : 'Close message'}
          >
            <X size={11} aria-hidden="true" />
          </button>
        </div>
        {bubble.choices && bubble.choices.length > 0 && (
          <div className="pip-speech-choices">
            {bubble.choices.map((ch, idx) => (
              <button
                key={idx}
                type="button"
                className={`pip-speech-choice ${ch.primary ? 'is-primary' : ''}`}
                onClick={ch.onSelect}
              >
                {ch.label}
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }

  const chosen = best
  const rawBox = bubbleBox(chosen)
  const clampedLeft =
    chosen.placement.endsWith('left')
      ? Math.min(containerWidth - 8, Math.max(estW + 8, chosen.left))
      : Math.max(8, Math.min(containerWidth - estW - 8, chosen.left))
  const clampedTop =
    chosen.placement.startsWith('top')
      ? Math.max(estH + 8 - stageTop, chosen.top)
      : rawBox.y + stageTop < 8
        ? 8 - stageTop
        : chosen.top
  const placement = chosen.placement

  return (
    <div
      ref={bubbleRef}
      className={`pip-speech pip-speech--${placement}`}
      style={{ left: `${clampedLeft}px`, top: `${clampedTop}px` }}
      role="status"
      aria-live="polite"
      onMouseDown={e => e.preventDefault()}
    >
      <div className="pip-speech-row">
        <span className="pip-speech-text">{bubble.text}</span>
        <button
          type="button"
          className="pip-speech-close"
          onClick={bubble.onSkip ?? onClose}
          aria-label={lang === 'vi' ? 'Đóng lời thoại' : 'Close message'}
        >
          <X size={11} aria-hidden="true" />
        </button>
      </div>

      {bubble.command && onRunCommand && (
        <div className="pip-speech-actions">
          <code className="pip-speech-cmd">{bubble.command}</code>
          <div className="pip-speech-nav">
            {bubble.onVoluntaryFeedback && (
              <>
                <button
                  type="button"
                  className="pip-speech-close"
                  onClick={() => bubble.onVoluntaryFeedback!(true)}
                  title={lang === 'vi' ? 'Hữu ích' : 'Helpful'}
                  aria-label={lang === 'vi' ? 'Đánh dấu hữu ích' : 'Mark helpful'}
                >
                  <ThumbsUp size={11} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="pip-speech-close"
                  onClick={() => bubble.onVoluntaryFeedback!(false)}
                  title={lang === 'vi' ? 'Chưa phù hợp' : 'Not helpful'}
                  aria-label={lang === 'vi' ? 'Đánh dấu chưa phù hợp' : 'Mark not helpful'}
                >
                  <ThumbsDown size={11} aria-hidden="true" />
                </button>
              </>
            )}
            <button
              type="button"
              className="pip-speech-run"
              onClick={() => onRunCommand(bubble.command!)}
            >
              {lang === 'vi' ? 'Chạy' : 'Run'}
            </button>
          </div>
        </div>
      )}

      {bubble.choices && bubble.choices.length > 0 && (
        <div className="pip-speech-choices">
          {bubble.choices.map((ch, idx) => (
            <button
              key={idx}
              type="button"
              className={`pip-speech-choice ${ch.primary ? 'is-primary' : ''}`}
              onClick={ch.onSelect}
            >
              {ch.label}
            </button>
          ))}
        </div>
      )}

      {(bubble.stepLabel || bubble.onNext || bubble.onSkip) && !bubble.choices && (
        <div className="pip-speech-footer">
          {bubble.stepLabel && <span className="pip-speech-step">{bubble.stepLabel}</span>}
          <div className="pip-speech-nav">
            {bubble.onSkip && (
              <button type="button" className="pip-speech-link" onClick={bubble.onSkip}>
                {lang === 'vi' ? 'Bỏ qua' : 'Skip'}
              </button>
            )}
            {bubble.onNext && (
              <button type="button" className="pip-speech-run" onClick={bubble.onNext}>
                {lang === 'vi' ? 'Tiếp' : 'Next'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
