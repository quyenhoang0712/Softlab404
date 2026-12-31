import { useCallback, useEffect, useRef, useState } from 'react'
import type { PipContextValue } from '../../pip/PipContext'

// About 1.1 s from the press to the command running. PIP's run to the button (PIP_PRESS_RUN_SEC) comes before that.
const APPROACH_LIMIT_MS = 3500
const PRESS_MS = 220
const CHAR_MS = 70
const BEAT_MS = 350

/** Goes somewhere first, and calls back on arrival. */
export type Approach = (arrived: () => void) => void

/**
 * A command run by its button: the button sinks, the command types itself into the prompt, and after a beat it
 * runs. PIP can press the button too, once it has walked up to it (`approach`). Until it runs, `locked` keeps the
 * prompt and the buttons from taking anything else. Reduced motion runs the command straight away.
 */
export function usePressedCommand({ reducedMotion, booted, skipBoot, setInput, closeOptions, execute, pip, onStart }: {
  reducedMotion: boolean
  booted: boolean
  skipBoot: () => void
  setInput: (value: string) => void
  closeOptions: () => void
  execute: (command: string) => void
  pip: Pick<PipContextValue, 'notifyTyping' | 'registerCommandRunner'>
  /** Called as soon as a button starts typing a command, to drop any waiting sentence. */
  onStart?: () => void
}) {
  const [stage, setStage] = useState<'approach' | 'pressed' | 'typing' | null>(null)
  const busy = useRef(false)
  const timer = useRef(0)
  // The command runs with what the Terminal knows by then, not when the button was pressed.
  const latestExecute = useRef(execute)
  useEffect(() => { latestExecute.current = execute }, [execute])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const press = useCallback((command: string, approach?: Approach) => {
    if (busy.current) return
    onStart?.()
    if (!booted) skipBoot()
    if (reducedMotion) {
      latestExecute.current(command)
      return
    }
    const after = (ms: number, next: () => void) => { timer.current = window.setTimeout(next, ms) }
    const type = (length: number) => {
      setStage('typing')
      setInput(command.slice(0, length))
      if (length < command.length) after(CHAR_MS, () => type(length + 1))
      else after(BEAT_MS, () => {
        busy.current = false
        setStage(null)
        latestExecute.current(command)
      })
    }
    const sink = () => {
      setStage('pressed')
      after(PRESS_MS, () => type(1))
    }

    busy.current = true
    closeOptions()
    setInput('')
    pip.notifyTyping('')
    if (!approach) {
      sink()
      return
    }
    setStage('approach')
    let arrived = false
    const arrive = () => {
      if (arrived) return
      arrived = true
      window.clearTimeout(timer.current)
      sink()
    }
    // PIP held up on its way (paused, asleep) holds nobody else up.
    after(APPROACH_LIMIT_MS, arrive)
    approach(arrive)
  }, [booted, skipBoot, reducedMotion, setInput, closeOptions, pip, onStart])

  useEffect(() => {
    pip.registerCommandRunner((command, approach) => {
      if (approach) {
        press(command, approach)
        return
      }
      if (busy.current) return
      if (!booted) skipBoot()
      execute(command)
    })
    return () => pip.registerCommandRunner(null)
  }, [pip, press, booted, skipBoot, execute])

  return { press, locked: stage !== null, sunk: stage === 'pressed' }
}
