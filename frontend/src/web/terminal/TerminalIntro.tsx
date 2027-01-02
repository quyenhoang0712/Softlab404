import { useI18n } from '../../shared/i18n'
import { IntroErrorStorm } from './IntroErrorStorm'
import { useTerminalIntro } from './useTerminalIntro'

/**
 * What every load of "/" opens on: a dark, empty screen that types who lives here, waits for Enter, and
 * drowns in fake errors. The real Terminal is drawn underneath meanwhile, so it is there when they close.
 */
export function TerminalIntro({ onErrors, onDone }: { onErrors: () => void; onDone: () => void }) {
  const { lang, setLang, t } = useI18n()
  const { introLines } = t.terminal
  const { phase, shown, advance } = useTerminalIntro(introLines.join('\n'), onErrors, onDone)
  const typedLines = shown.split('\n')

  const renderLines = (lines: readonly string[], cursor: boolean) => lines.map((line, i) => {
    const hasCursor = cursor && i === lines.length - 1
    return (
      <p key={i} className={`term-line ${i === introLines.length - 1 ? 'tone-muted' : ''}`}>
        {line || (hasCursor ? '' : '\u00A0')}
        {hasCursor && <span className="cursor-block blink-cursor" />}
      </p>
    )
  })

  return (
    <>
      <main className="terminal-intro" aria-label="softlab intro" onClick={advance}>
        <div className="lang-switch" role="group" aria-label={t.terminal.languageLabel} onClick={e => e.stopPropagation()}>
          {(['en', 'vi'] as const).map(code => (
            <button
              key={code}
              type="button"
              className="lang-btn"
              aria-pressed={lang === code}
              // A mouse click leaves focus alone, so the next Enter still answers the intro.
              onMouseDown={e => e.preventDefault()}
              onClick={() => setLang(code)}
            >
              {code}
            </button>
          ))}
        </div>

        {/* Screen readers get the whole greeting at once, not letter by letter. */}
        <p className="sr-only">{introLines.filter(Boolean).join(' ')}</p>
        <div className="terminal-intro-block" aria-hidden="true">
          {/* The whole greeting, unseen, holds the block's size: centred, it would drift with every letter. */}
          <div className="terminal-intro-sizer">{renderLines(introLines, false)}</div>
          <div className="terminal-intro-text">{renderLines(typedLines, true)}</div>
        </div>
      </main>
      {phase === 'errors' && <IntroErrorStorm />}
    </>
  )
}
