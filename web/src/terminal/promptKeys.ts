import type { KeyboardEvent } from 'react'
import { nextOption } from './keyboard'
import { softlabSound } from './sound'

/** The prompt's state and actions a key can use. */
export interface PromptKeyContext {
  input: string
  setInput: (value: string) => void
  options: readonly string[]
  activeOption: number
  setActiveOption: (update: number | ((current: number) => number)) => void
  dismissed: boolean
  setDismissed: (dismissed: boolean) => void
  searchHistory: boolean
  setSearchHistory: (on: boolean) => void
  /** The inline completion after the cursor ('' when there is none). */
  suggestion: string
  stepUp: (current: string) => string | null
  stepDown: () => string | null
  resetCursor: () => void
  execute: (command: string) => void
  /** Cancels an API probe still running ('api ping', 'api retry'). */
  abortProbe: () => void
  soundEnabled: boolean
}

/**
 * A key in the Terminal's prompt: Ctrl+L clears, Ctrl+C drops the line, Ctrl+R searches history,
 * Tab and → complete, ↑ ↓ walk the suggestions or the history, Enter runs the chosen one, Esc closes them.
 */
export function handlePromptKey(e: KeyboardEvent<HTMLInputElement>, {
  input, setInput, options, activeOption, setActiveOption, dismissed, setDismissed, searchHistory, setSearchHistory,
  suggestion, stepUp, stepDown, resetCursor, execute, abortProbe, soundEnabled,
}: PromptKeyContext) {
  if (e.nativeEvent.isComposing || e.keyCode === 229) {
    if (e.key === 'Enter') e.preventDefault()
    return
  }
  const key = e.key.toLowerCase()
  if ((e.ctrlKey || e.metaKey) && !e.altKey && ['l', 'c', 'r'].includes(key)) {
    if (key === 'c' && e.currentTarget.selectionStart !== e.currentTarget.selectionEnd) return
    e.preventDefault()
    if (key === 'r') {
      setSearchHistory(true)
      setActiveOption(0)
      setDismissed(false)
    } else {
      abortProbe()
      if (key === 'l') execute('clear')
      setInput('')
      setSearchHistory(false)
      setDismissed(true)
      resetCursor()
    }
    return
  }
  if (key === 'escape' && (!dismissed || searchHistory)) {
    e.preventDefault()
    e.stopPropagation()
    setDismissed(true)
    setSearchHistory(false)
    setActiveOption(-1)
    return
  }
  if (options.length && (key === 'arrowdown' || key === 'arrowup')) {
    e.preventDefault()
    const direction = key === 'arrowdown' ? 1 : -1
    setActiveOption(i => nextOption(i, options.length, direction))
    return
  }
  // Tab never leaves the prompt: complete when there is something to complete, otherwise reopen suggestions.
  // (Shift+Tab keeps its native behaviour so keyboard users can still move focus out.)
  if (key === 'tab' && !e.shiftKey && !options.length) {
    e.preventDefault()
    if (suggestion) {
      setInput(input + suggestion)
      setDismissed(true)
    } else if (input.trim()) {
      setDismissed(false)
      setActiveOption(-1)
    }
    return
  }
  if ((key === 'tab' && !e.shiftKey) || (key === 'enter' && (searchHistory || activeOption >= 0))) {
    e.preventDefault()
    const selected = options[Math.max(0, activeOption)]
    if (selected && key === 'enter' && !searchHistory) {
      execute(selected)
      return
    }
    if (selected) setInput(selected)
    setDismissed(true)
    setSearchHistory(false)
    setActiveOption(-1)
    resetCursor()
    return
  }
  if (key === 'arrowright' && suggestion && e.currentTarget.selectionStart === input.length) {
    e.preventDefault()
    setInput(input + suggestion)
    setDismissed(true)
    return
  }
  if (key === 'arrowup' || key === 'arrowdown') {
    e.preventDefault()
    const previous = key === 'arrowup' ? stepUp(input) : stepDown()
    if (previous !== null) setInput(previous)
    setDismissed(true)
    return
  }
  if (e.key.length === 1 && soundEnabled) {
    softlabSound.playKeystroke()
  }
}
