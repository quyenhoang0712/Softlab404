import { useCallback, useEffect, useRef, useState } from 'react'

const MAX_HISTORY = 40

const storageKey = 'softlab.terminal.history.v1'
export function readHistory(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === 'string').slice(-MAX_HISTORY) : []
  } catch { return [] }
}

export function useCommandHistory() {
  const [history, setHistory] = useState<string[]>(readHistory)
  const [historyIndex, setHistoryIndex] = useState(-1)
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(history)) } catch { /* Storage can be disabled. */ }
  }, [history])
  const draftRef = useRef('')

  const pushCommand = useCallback((rawCommand: string) => {
    const trimmed = rawCommand.trim()
    if (!trimmed) return
    setHistory(prev => [...prev, trimmed].slice(-MAX_HISTORY))
    setHistoryIndex(-1)
    draftRef.current = ''
  }, [])

  const clearHistory = useCallback(() => {
    setHistory([])
    setHistoryIndex(-1)
    draftRef.current = ''
  }, [])

  const stepUp = useCallback(
    (currentInput: string): string | null => {
      if (history.length === 0) return null
      if (historyIndex === -1) {
        draftRef.current = currentInput
        const nextIndex = history.length - 1
        setHistoryIndex(nextIndex)
        return history[nextIndex]
      }
      const nextIndex = Math.max(0, historyIndex - 1)
      setHistoryIndex(nextIndex)
      return history[nextIndex]
    },
    [history, historyIndex],
  )

  const stepDown = useCallback((): string | null => {
    if (historyIndex === -1) return null
    if (historyIndex >= history.length - 1) {
      setHistoryIndex(-1)
      return draftRef.current
    }
    const nextIndex = historyIndex + 1
    setHistoryIndex(nextIndex)
    return history[nextIndex]
  }, [history, historyIndex])

  const resetCursor = useCallback(() => {
    setHistoryIndex(-1)
  }, [])

  return {
    history,
    pushCommand,
    clearHistory,
    stepUp,
    stepDown,
    resetCursor,
  }
}
