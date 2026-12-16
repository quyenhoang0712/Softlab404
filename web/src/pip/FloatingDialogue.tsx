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

  const nearRight = pipX > containerWidth * 0.56
  const nearBottom = pipY > containerHeight - 110
  const hasTopRoom = stageTop + pipY > 88

  const estW = 240
  const estH = bubble.choices?.length ? 96 : bubble.command ? 78 : 50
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

  const bubbleBox = (c: { left: number; top: number; placement: Placement }) => ({
    x: c.placement.endsWith('left') ? c.left - estW : c.left,
    y: c.placement.startsWith('top') ? c.top - estH : c.top,
    width: estW,
    height: estH,
  })

  const best =
    candidates.find(c => !noGoZones.some(z => rectOverlapsZone(bubbleBox(c), z))) ??
    candidates[0]

  const { left, top, placement } = best

  return (
    <div
      className={`pip-speech pip-speech--${placement}`}
      style={{ left: `${left}px`, top: `${top}px` }}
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
