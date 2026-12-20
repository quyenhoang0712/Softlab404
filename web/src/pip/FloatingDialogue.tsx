import { useLayoutEffect, useRef, useState } from 'react'
import { ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { useI18n } from '../i18n'
import type { RectBox } from './spatial/terminalEnvironment'
import { placeSpeechBubble } from './speechPlacement'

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
  stageLeft?: number
  stageTop?: number
  spriteSize?: number
  noGoZones?: readonly RectBox[]
  onRunCommand?: (cmd: string) => void
  onClose: () => void
}

/**
 * Phase 7 & Intro: Minimal Softlab-themed Floating Speech Bubble.
 * Always sits right next to PIP's live position (above, beside or below, see
 * placeSpeechBubble), stays inside the viewport and keeps the input and controls clear.
 */
export function FloatingDialogue({
  bubble,
  pipX,
  pipY,
  containerWidth,
  stageLeft = 0,
  stageTop = 80,
  spriteSize,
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

  const { x, y, side } = placeSpeechBubble({
    pipX,
    pipY,
    bubbleWidth: measured.w,
    bubbleHeight: measured.h,
    stageWidth: containerWidth,
    stageLeft,
    stageTop,
    viewportWidth: typeof window !== 'undefined' ? window.innerWidth : containerWidth + stageLeft,
    viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 800,
    spriteSize,
    noGoZones,
  })

  return (
    <div
      ref={bubbleRef}
      className={`pip-speech pip-speech--${side}`}
      style={{ left: `${x}px`, top: `${y}px` }}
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
