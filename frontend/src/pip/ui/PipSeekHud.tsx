import { useEffect, useRef } from 'react'
import { INTERACTIVE_REGISTRY, type Lang } from '../host'
import { LEVEL_NAMES } from '../game/level'
import { LevelPick } from '../game/LevelPick'
import { lineText, SEEK_RULES, SEEK_TEMP_LABELS, type SeekSnapshot } from '../room/seekGame'
import './pipSeek.css'

interface PipSeekHudProps {
  snap: SeekSnapshot
  lang: Lang
  onStop: () => void
  onPlayAgain: () => void
  onDone: () => void
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function guessesLabel(count: number, lang: Lang): string {
  if (lang === 'vi') return `${count} lần đoán`
  return count === 1 ? '1 guess' : `${count} guesses`
}

function leftLabel(left: number, lang: Lang): string {
  if (lang === 'vi') return `Còn ${left} lượt`
  return left === 1 ? '1 guess left' : `${left} guesses left`
}

/**
 * UI overlay for hide-and-seek ("Trốn tìm") in the 3D room:
 * - Opaque dark blindfold while PIP counts down 3, 2, 1 so its hiding place stays secret
 * - Top-centre bar with guesses left and a Stop button while playing
 * - Neutral bottom-centre voice caption while seeking (never pointing at the hiding spot)
 * - Compact result panel after found or timeout/out of guesses with Play again / Done
 * - Always-mounted aria-live region for every line PIP says
 */
export function PipSeekHud({ snap, lang, onStop, onPlayAgain, onDone }: PipSeekHudProps) {
  const vi = lang === 'vi'
  const againRef = useRef<HTMLButtonElement>(null)
  const playing = snap.phase === 'countdown' || snap.phase === 'seeking'
  const ended = snap.phase === 'found' || snap.phase === 'lost'

  // Move focus to the primary replay button when a round finishes so keyboard players can act immediately.
  useEffect(() => {
    if (ended) againRef.current?.focus()
  }, [ended])

  const spoken = snap.line ? lineText(snap.line, lang) : ''
  const countText = snap.phase === 'countdown' && typeof snap.countdown === 'number' ? String(snap.countdown) : ''
  const announcement = countText ? `${countText}…` : spoken
  const spotName = snap.spot ? INTERACTIVE_REGISTRY[snap.spot].name[lang] : ''
  const tempTag = snap.lastTemp ? SEEK_TEMP_LABELS[snap.lastTemp][lang] : 'PIP'

  return (
    <>
      <div
        className="sr-only seek-live"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-seek-spot={playing && snap.spot ? snap.spot : undefined}
      >
        {announcement}
      </div>

      {snap.phase === 'countdown' && (
        <div className="seek-blindfold" role="presentation">
          <div className="seek-blindfold-card">
            <span className="seek-tag">PIP</span>
            <p className="seek-blindfold-line">{spoken}</p>
            {countText && (
              <span key={countText} className="seek-countdown-num" aria-hidden="true">
                {countText}
              </span>
            )}
          </div>
        </div>
      )}

      {playing && (
        <div className="seek-bar" role="region" aria-label={vi ? 'Trốn tìm với PIP' : 'Hide and seek with PIP'}>
          <span className="seek-bar-title">{vi ? 'Trốn tìm' : 'Hide & seek'} · {LEVEL_NAMES[snap.level][lang]}</span>
          <span className="seek-bar-stat">{leftLabel(snap.guessesLeft, lang)}</span>
          {snap.phase === 'seeking' && (
            <span className="seek-bar-clock" aria-label={vi ? 'Thời gian còn lại' : 'Time remaining'}>
              {formatClock(snap.timeLeftMs)}
            </span>
          )}
          <button type="button" className="popup-btn seek-stop-btn" onClick={onStop}>
            {vi ? 'Dừng chơi' : 'Stop'}
          </button>
        </div>
      )}

      {snap.phase === 'seeking' && spoken && (
        <div className={`seek-caption${snap.lastTemp ? ` is-${snap.lastTemp}` : ''}`} aria-hidden="true">
          <span className="seek-tag">{tempTag}</span>
          <span className="seek-caption-text">{spoken}</span>
        </div>
      )}

      {ended && (
        <section
          className="seek-result"
          aria-label={vi ? 'Kết quả trốn tìm' : 'Hide and seek result'}
        >
          <header className="seek-result-head">
            <h2>
              {snap.phase === 'found'
                ? (vi ? 'Tìm thấy PIP rồi!' : 'You found PIP!')
                : (vi ? 'PIP thắng rồi!' : 'PIP wins!')}
            </h2>
            {snap.phase === 'found' && snap.isNewBest && (
              <span className="seek-best-badge">{vi ? 'Kỷ lục mới' : 'New best'}</span>
            )}
          </header>
          {spoken && <p className="seek-result-line">{spoken}</p>}
          <p className="seek-result-meta">
            {snap.phase === 'found' ? (
              <>
                <span>{guessesLabel(snap.totalGuesses, lang)}</span>
                {snap.stats.bestGuesses !== null && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>
                      {vi ? `Kỷ lục: ${guessesLabel(snap.stats.bestGuesses, lang)}` : `Best: ${guessesLabel(snap.stats.bestGuesses, lang)}`}
                    </span>
                  </>
                )}
              </>
            ) : (
              <>
                <span>
                  {snap.lossReason === 'timeout'
                    ? (vi ? `Hết ${SEEK_RULES[snap.level].durationMs / 1000} giây` : 'Time is up')
                    : (vi ? `Hết ${SEEK_RULES[snap.level].maxWrong} lượt đoán` : `${SEEK_RULES[snap.level].maxWrong} wrong guesses`)}
                </span>
                {spotName && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>{vi ? `PIP trốn ở ${spotName}` : `PIP hid by ${spotName}`}</span>
                  </>
                )}
                {snap.stats.bestGuesses !== null && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>
                      {vi ? `Kỷ lục: ${guessesLabel(snap.stats.bestGuesses, lang)}` : `Best: ${guessesLabel(snap.stats.bestGuesses, lang)}`}
                    </span>
                  </>
                )}
              </>
            )}
          </p>
          <LevelPick game="seek" lang={lang} />
          <div className="seek-result-actions">
            <button ref={againRef} type="button" className="popup-btn is-primary" onClick={onPlayAgain}>
              {vi ? 'Chơi lại' : 'Play again'}
            </button>
            <button type="button" className="popup-btn" onClick={onDone}>
              {vi ? 'Thôi' : 'Done'}
            </button>
          </div>
        </section>
      )}
    </>
  )
}
