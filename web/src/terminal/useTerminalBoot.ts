import { useCallback, useEffect, useState, type RefObject } from 'react'
import type { Lang } from '../i18n'
import type { PipContextValue } from '../pip/PipContext'
import { ASCII_REVEAL_DELAYS_MS, BOOT_STEP_DELAYS_MS, SOFTLAB_ASCII_LOGO } from './TerminalBoot'

/**
 * The Terminal's boot: the logo row by row, then the boot lines, then PIP is told. Enter, Space or
 * Esc (or a click) skip it; a visit that already booted, reduced motion and /admin start booted.
 */
export function useTerminalBoot({
  initialBootDone,
  held,
  admin,
  transitioning,
  pageRef,
  lang,
  onBootComplete,
  pip,
}: {
  initialBootDone: boolean
  /** The boot waits, and no key skips it, while this is true. */
  held: boolean
  admin: boolean
  transitioning: boolean
  pageRef: RefObject<HTMLElement | null>
  lang: Lang
  onBootComplete: () => void
  /** PIP's context value: the boot follows it (as it always has), so a new value re-runs the boot effect. */
  pip: Pick<PipContextValue, 'notifyBootComplete'>
}) {
  const [booted, setBooted] = useState(initialBootDone)
  const [visibleAsciiCount, setVisibleAsciiCount] = useState(
    initialBootDone ? SOFTLAB_ASCII_LOGO.length : 0,
  )
  const [visibleBootCount, setVisibleBootCount] = useState(
    initialBootDone ? BOOT_STEP_DELAYS_MS.length : 0,
  )

  const skipBoot = useCallback(() => {
    setVisibleAsciiCount(SOFTLAB_ASCII_LOGO.length)
    setVisibleBootCount(BOOT_STEP_DELAYS_MS.length)
    setBooted(true)
    onBootComplete()
    pip.notifyBootComplete(lang)
  }, [onBootComplete, pip, lang])

  useEffect(() => {
    if (held) return
    if (booted) {
      onBootComplete()
      pip.notifyBootComplete(lang)
      return
    }
    const asciiTimers = ASCII_REVEAL_DELAYS_MS.map((delayMs, idx) =>
      window.setTimeout(() => {
        setVisibleAsciiCount(idx + 1)
      }, delayMs),
    )
    const timers = BOOT_STEP_DELAYS_MS.map((delayMs, idx) =>
      window.setTimeout(() => {
        setVisibleBootCount(idx + 1)
        if (idx === BOOT_STEP_DELAYS_MS.length - 1) {
          setBooted(true)
          onBootComplete()
          pip.notifyBootComplete(lang)
        }
      }, delayMs),
    )
    return () => {
      asciiTimers.forEach(id => window.clearTimeout(id))
      timers.forEach(id => window.clearTimeout(id))
    }
  }, [held, booted, onBootComplete, pip, lang])

  useEffect(() => {
    if (held || admin || (booted && !transitioning)) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (e.target instanceof Element && e.target !== document.body && !pageRef.current?.contains(e.target)) return
      if (!booted && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) {
        e.preventDefault()
        // Enter still held down from the intro repeats here: only a new press skips the boot.
        if (!e.repeat) skipBoot()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [held, admin, booted, transitioning, skipBoot, pageRef])

  return { booted, visibleAsciiCount, visibleBootCount, setVisibleBootCount, skipBoot }
}
