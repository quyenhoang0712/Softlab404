import { useCallback, useMemo, useState } from 'react'
import { getInlineSuggestion, suggestCommands } from './commands'
import { useCommandHistory } from './useCommandHistory'

/**
 * The prompt's line and what it offers: autocomplete suggestions (or, after Ctrl+R, matching history),
 * the option picked with the arrows, and the inline completion shown after the cursor.
 */
export function usePromptCompletion() {
  const [input, setInput] = useState('')
  const { history, pushCommand, stepUp, stepDown, resetCursor } = useCommandHistory()
  const [dismissed, setDismissed] = useState(true)
  const [searchHistory, setSearchHistory] = useState(false)
  const [activeOption, setActiveOption] = useState(-1)
  const options = useMemo(() => {
    if (dismissed) return []
    if (searchHistory) return [...new Set([...history].reverse())]
      .filter(command => command.toLowerCase().includes(input.toLowerCase())).slice(0, 5)
    return suggestCommands(input).filter(command => command !== input.trim().toLowerCase())
  }, [dismissed, searchHistory, history, input])
  const suggestion = dismissed || searchHistory ? '' : getInlineSuggestion(input)

  /** Hides the suggestions and leaves history search. */
  const closeOptions = useCallback(() => {
    setDismissed(true)
    setSearchHistory(false)
    setActiveOption(-1)
  }, [])

  return {
    input, setInput, history, pushCommand, stepUp, stepDown, resetCursor, dismissed, setDismissed, searchHistory,
    setSearchHistory, activeOption, setActiveOption, options, suggestion, closeOptions,
  }
}
