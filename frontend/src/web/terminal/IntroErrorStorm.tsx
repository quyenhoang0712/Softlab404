import { memo, useEffect, useState } from 'react'
import { useI18n } from '../../shared/i18n'
import { ERRORS_OPENING_MS } from './useTerminalIntro'

const TOTAL_ERRORS = 4096
const MIN_POPUPS = 48
const MAX_POPUPS = 120
/** Screen area per popup, in px², between those two. */
const AREA_PER_POPUP = 16_000
/** How far a popup may sit from the middle of its cell, as a share of the cell. */
const JITTER = 0.2
/** A popup's size, in cells. Above 1 + 2 × JITTER it covers its own cell wherever it lands, so all together cover the screen. */
const OVERSIZE = 1.5

interface Popup {
  left: string
  top: string
  width: string
  height: string
}

/** One popup per cell of a grid over the whole screen, nudged at random and opened in random order. */
function layOutPopups(screenWidth: number, screenHeight: number): Popup[] {
  const wanted = Math.min(MAX_POPUPS, Math.max(MIN_POPUPS, screenWidth * screenHeight / AREA_PER_POPUP))
  // Cells about twice as wide as they are tall, like the popups. Rounded down, so never more than MAX_POPUPS.
  const cols = Math.max(1, Math.floor(Math.sqrt(wanted * screenWidth / (2 * screenHeight))))
  const rows = Math.max(1, Math.floor(wanted / cols))
  const nudge = () => (Math.random() * 2 - 1) * JITTER
  const popups = Array.from({ length: cols * rows }, (_, i) => ({
    left: `${((i % cols) + 0.5 + nudge()) / cols * 100}%`,
    top: `${(Math.floor(i / cols) + 0.5 + nudge()) / rows * 100}%`,
    width: `${OVERSIZE / cols * 100}%`,
    height: `${OVERSIZE / rows * 100}%`,
  }))
  for (let i = popups.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[popups[i], popups[j]] = [popups[j], popups[i]]
  }
  return popups
}

const ErrorPopup = memo(function ErrorPopup({ popup, title, message }: { popup: Popup; title: string; message: string }) {
  return (
    <div className="intro-error" style={popup}>
      <div className="intro-error-head">
        <span className="terminal-dots"><i /><i /><i /></span>
        <span>{title}</span>
      </div>
      <p className="term-line tone-error">{message}</p>
    </div>
  )
})

/** The joke before the Terminal: fake error windows open faster and faster until they hide everything. Decoration only. */
export function IntroErrorStorm() {
  const { t } = useI18n()
  const { introErrorTitle, introErrorCount, introErrors } = t.terminal
  const [popups] = useState(() => layOutPopups(window.innerWidth, window.innerHeight))
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const start = performance.now()
    let raf = 0
    const step = () => {
      const next = Math.min(1, (performance.now() - start) / ERRORS_OPENING_MS)
      setProgress(next)
      if (next < 1) raf = window.requestAnimationFrame(step)
    }
    raf = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(raf)
  }, [])

  const opened = 1 + Math.floor((popups.length - 1) * progress ** 2.2)
  return (
    <div className="intro-errors" aria-hidden="true">
      {popups.slice(0, opened).map((popup, i) => (
        <ErrorPopup key={i} popup={popup} title={introErrorTitle} message={introErrors[i % introErrors.length]} />
      ))}
      <p className="intro-error-count">{introErrorCount(1 + Math.floor((TOTAL_ERRORS - 1) * progress ** 3))}</p>
    </div>
  )
}
