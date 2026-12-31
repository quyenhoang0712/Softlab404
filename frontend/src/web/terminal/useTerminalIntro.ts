import { useCallback, useEffect, useState } from 'react'

// With the typing (about 3 s), the whole intro stays under 8 seconds, not counting the wait for Enter.
const START_DELAY_MS = 1000
const CHAR_DELAY_MS = 26
const LINE_DELAY_MS = 110
export const ERRORS_OPENING_MS = 2000
/** How long the screen stays full of errors before they all close. */
const ERRORS_HOLD_MS = 300

/**
 * The intro's sequence: a blank second, the greeting typed out, a wait for Enter, Space or a click
 * (`advance`), the fake errors, then `onDone`. Pressing while it types shows the rest at once. `onErrors`
 * says the errors have started. Reduced motion has the greeting whole from the start, and no errors.
 */
export function useTerminalIntro(text: string, onErrors: () => void, onDone: () => void) {
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [phase, setPhase] = useState<'typing' | 'ready' | 'errors'>(reducedMotion ? 'ready' : 'typing')
  const [typed, setTyped] = useState(0)

  useEffect(() => {
    if (phase !== 'typing') return
    const delayMs = typed === 0 ? START_DELAY_MS : text[typed - 1] === '\n' ? LINE_DELAY_MS : CHAR_DELAY_MS
    const id = window.setTimeout(() => {
      setTyped(typed + 1)
      if (typed + 1 >= text.length) setPhase('ready')
    }, delayMs)
    return () => window.clearTimeout(id)
  }, [phase, typed, text])

  useEffect(() => {
    if (phase !== 'errors') return
    const id = window.setTimeout(onDone, ERRORS_OPENING_MS + ERRORS_HOLD_MS)
    return () => window.clearTimeout(id)
  }, [phase, onDone])

  const advance = useCallback(() => {
    if (phase === 'typing') setPhase('ready')
    else if (phase === 'ready' && reducedMotion) onDone()
    else if (phase === 'ready') {
      setPhase('errors')
      onErrors()
    }
  }, [phase, reducedMotion, onErrors, onDone])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'Enter' && e.key !== ' ')) return
      // A focused language button keeps its own Enter and Space.
      if (e.target instanceof Element && e.target.closest('button')) return
      // Without this, the key that leaves would go on to the Terminal's prompt.
      e.preventDefault()
      // A key held down counts once.
      if (!e.repeat) advance()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [advance])

  return { phase, shown: phase === 'typing' ? text.slice(0, typed) : text, advance }
}
