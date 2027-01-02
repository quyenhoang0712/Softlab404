import { useCallback, useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from 'react'
import { track } from '../../shared/analyticsEvents'
import { getServiceHealth, refreshPublicControls, type PublicControlsSnapshot } from '../../shared/config/publicControls'
import { getSessionIdentity } from '../../shared/config/system'
import { softlabCore } from '../../shared/core'
import type { Lang } from '../../shared/i18n'
import { executePipCommand } from '../../pip/commands/pipCommands'
import { clearPendingBookRequest, peekPendingBookRequest } from '../../pip/library/bookChannel'
import { isBookLibraryReady, loadBookLibrary } from '../../pip/library/libraryLoader'
import type { PipContextValue } from '../../pip/PipContext'
import { needsBookLibrary, needsIntentModel } from '../../pip/tutor/errorCorrector'
import { isIntentModelReady, loadIntentModel } from '../../pip/tutor/intentClassifier'
import { isRoomAvailable, resolveRoomTarget, type RoomId, type RoomNode } from '../../room3d/registry'
import { switchTerminalMode } from './adminMode'
import { runTerminalCommand, stateWord, suggestCommands, TOP_LEVEL_COMMANDS, type TerminalLine } from './commands'

/** Longest we hold a sentence's PIP reply while the intent model downloads; past this we fall back as if unloaded. */
const INTENT_MODEL_WAIT_MS = 2500

/**
 * Running a command typed at the prompt (or sent by PIP, a chip or a button): echo it, run it, show
 * what it printed and tell PIP, analytics and the core bus. Network probes are cancelled by the next one.
 */
export function useTerminalExecute({
  isLocked,
  config,
  soundEnabled,
  onToggleSound,
  history,
  lang,
  selectingRoom,
  rooms,
  pushCommand,
  makeLines,
  setLines,
  setInput,
  closeOptions,
  setVisibleBootCount,
  inputRef,
  onOpenSelector,
  onCloseSelector,
  setLang,
  onSelectRoom,
  pip,
}: {
  isLocked: boolean
  config: PublicControlsSnapshot
  soundEnabled: boolean
  onToggleSound: () => void
  history: readonly string[]
  lang: Lang
  selectingRoom: boolean
  rooms: readonly RoomNode[]
  pushCommand: (command: string) => void
  makeLines: (items: Omit<TerminalLine, 'id'>[]) => TerminalLine[]
  setLines: Dispatch<SetStateAction<TerminalLine[]>>
  setInput: (value: string) => void
  closeOptions: () => void
  setVisibleBootCount: Dispatch<SetStateAction<number>>
  inputRef: RefObject<HTMLInputElement | null>
  onOpenSelector: () => void
  onCloseSelector: () => void
  setLang: (lang: Lang) => void
  onSelectRoom: (roomId: RoomId) => void
  pip: PipContextValue
}) {
  const pendingProbe = useRef<AbortController | null>(null)
  const pendingIntentWaits = useRef(new Set<() => void>())
  const pendingIntentLines = useRef(new Set<string>())
  const lockedRef = useRef(isLocked)
  lockedRef.current = isLocked
  const pipRef = useRef(pip)
  pipRef.current = pip
  const makeLinesRef = useRef(makeLines)
  makeLinesRef.current = makeLines

  const cancelPendingIntentWaits = useCallback(() => {
    for (const cancel of pendingIntentWaits.current) cancel()
    pendingIntentWaits.current.clear()
    pendingIntentLines.current.clear()
  }, [])

  // Drop waiting sentences as soon as the Terminal locks so nothing answers over the loading screen.
  useEffect(() => {
    if (isLocked) cancelPendingIntentWaits()
  }, [isLocked, cancelPendingIntentWaits])

  useEffect(() => () => {
    pendingProbe.current?.abort()
    cancelPendingIntentWaits()
  }, [cancelPendingIntentWaits])
  const abortProbe = useCallback(() => pendingProbe.current?.abort(), [])

  const execute = useCallback(
    (rawValue: string) => {
      if (isLocked) return
      closeOptions()
      const trimmed = rawValue.trim()
      // Ignore a repeat of a line already waiting on the intent model so rapid double-submits never run it twice.
      if (trimmed && pendingIntentLines.current.has(trimmed)) {
        setInput('')
        return
      }
      if (/^\/admin(?:\s|$)/i.test(trimmed) && runTerminalCommand(trimmed).kind === 'admin') {
        if (!config.health.adminAvailable) {
          const sessionId = getSessionIdentity()
          setLines(prev => [
            ...prev,
            ...makeLines([
              { text: `${sessionId}:~$ ${rawValue}`, tone: 'muted' },
              {
                text:
                  lang === 'vi'
                    ? `[ CHÚ Ý ] /admin tạm tắt vì máy chủ ${stateWord(config.health.api, lang)}. Terminal và PIP vẫn hoạt động bình thường.`
                    : `[ WARN ] /admin unavailable because Backend API/Auth is ${config.health.api} (mode: ${config.health.mode}). Terminal and PIP remain operational.`,
                tone: 'amber',
              },
            ]),
          ])
          setInput('')
          return
        }
        setInput('')
        cancelPendingIntentWaits()
        if (selectingRoom) onCloseSelector()
        switchTerminalMode(true)
        return
      }
      const name = trimmed.split(/\s+/)[0].toLowerCase()
      if (TOP_LEVEL_COMMANDS.includes(name)) track('terminal_command', name)
      else if (trimmed && !(selectingRoom && resolveRoomTarget(trimmed))) track('command_not_found')
      const sessionId = getSessionIdentity()
      const promptEcho: Omit<TerminalLine, 'id'> = {
        text: `${sessionId}:~$ ${rawValue}`,
        tone: 'muted',
      }
      const nextHistory = trimmed ? [...history, trimmed] : history
      const result = runTerminalCommand(rawValue, lang, selectingRoom, nextHistory, rooms, soundEnabled)

      if (trimmed) {
        pushCommand(trimmed)
        const ok = !(result.kind === 'output' && result.lines.some(l => l.tone === 'error'))
        pip.recordTerminalCommand(trimmed, result.kind === 'enter' ? 'entered-room' : ok ? 'ok' : 'error')
        softlabCore.events.emit(
          'terminal.command.executed',
          'terminal',
          { command: trimmed.split(/\s+/)[0].toLowerCase(), ok, source: 'root' },
        )
      }

      if (result.kind === 'admin') return
      if (result.kind === 'sound') {
        if (soundEnabled !== result.enabled) onToggleSound()
        const tutorFeedback = pip.observeTerminalResult(trimmed, false, lang)
        setLines(prev => [...prev, ...makeLines([promptEcho, { text: (lang === 'vi' ? 'âm thanh: ' : 'sound ') + stateWord(result.enabled ? 'on' : 'off', lang), tone: 'sage' }, ...tutorFeedback])])
        setInput('')
        return
      }
      if (result.kind === 'network') {
        pendingProbe.current?.abort()
        const controller = new AbortController()
        pendingProbe.current = controller
        setInput('')
        setLines(prev => [...prev, ...makeLines([promptEcho])])
        const started = performance.now()
        const lite = config.health.mode === 'lite'
        void (lite ? Promise.resolve() : refreshPublicControls(true, controller.signal)).then(() => {
          if (controller.signal.aborted) return
          pendingProbe.current = null
          const health = getServiceHealth()
          const ok = !lite && health.api === 'online'
          const latency = result.probe === 'api ping' ? ' · ' + Math.round(performance.now() - started) + ' ms' : ''
          const detail = lite ? (lang === 'vi' ? stateWord('lite', lang) : 'Lite Mode') : stateWord(health.api, lang) + latency
          const hint = !ok && !lite ? (lang === 'vi' ? " · kiểm tra kết nối rồi gõ 'api retry'" : ' · check connection, then use api retry') : ''
          const feedback = pip.observeTerminalResult(trimmed, !ok && !lite, lang, { kind: 'api_unreachable' })
          setLines(prev => [...prev, ...makeLines([{ text: 'API · ' + detail + hint, tone: ok ? 'sage' : 'amber' }, ...feedback])])
        })
        return
      }
      if (result.kind === 'pip') {
        const isPipAsk = result.args[0]?.toLowerCase() === 'ask' && result.args.length > 1
        if (isPipAsk && (!isIntentModelReady() || !isBookLibraryReady())) {
          const entryLines = makeLines([promptEcho])
          const anchorId = entryLines[entryLines.length - 1]?.id
          setLines(prev => [...prev, ...entryLines])
          setInput('')

          let settled = false
          let timer: ReturnType<typeof setTimeout> | null = null
          const cancel = () => {
            settled = true
            if (timer !== null) {
              clearTimeout(timer)
              timer = null
            }
            pendingIntentLines.current.delete(trimmed)
          }
          const finish = () => {
            if (settled || lockedRef.current) return
            settled = true
            if (timer !== null) {
              clearTimeout(timer)
              timer = null
            }
            pendingIntentWaits.current.delete(cancel)
            pendingIntentLines.current.delete(trimmed)
            const pipLines = executePipCommand(result.args, lang, pipRef.current)
            const tutorFeedback = pipRef.current.observeTerminalResult(trimmed, pipLines.some(line => line.tone === 'error'), lang)
            const added = makeLinesRef.current([...pipLines, ...tutorFeedback])
            if (!added.length || !anchorId) return
            setLines(prev => {
              const idx = prev.findIndex(line => line.id === anchorId)
              if (idx === -1) return prev
              return [...prev.slice(0, idx + 1), ...added, ...prev.slice(idx + 1)]
            })
          }

          pendingIntentWaits.current.add(cancel)
          pendingIntentLines.current.add(trimmed)
          timer = setTimeout(finish, INTENT_MODEL_WAIT_MS)
          const waiters: Promise<unknown>[] = []
          if (!isIntentModelReady()) waiters.push(loadIntentModel())
          if (!isBookLibraryReady()) waiters.push(loadBookLibrary())
          void Promise.allSettled(waiters).then(finish)
          return
        }

        const beforeBookReq = peekPendingBookRequest()
        const pipLines = executePipCommand(result.args, lang, pip)
        const afterBookReq = peekPendingBookRequest()
        const queuedNewBook = Boolean(afterBookReq && afterBookReq !== beforeBookReq)
        if (queuedNewBook) {
          const lab = rooms.find(r => r.id === 'node_01')
          if (!lab || !isRoomAvailable(lab)) {
            clearPendingBookRequest()
            const offlineLine = {
              text:
                lang === 'vi'
                  ? '[ OFFLINE ] 01 / lab hiện đang tạm đóng nên chưa mở kệ sách được.'
                  : '[ OFFLINE ] 01 / lab is currently closed, so the bookshelf is unavailable.',
              tone: 'amber' as const,
            }
            const tutorFeedback = pip.observeTerminalResult(trimmed, false, lang)
            setLines(prev => [...prev, ...makeLines([promptEcho, offlineLine, ...tutorFeedback])])
            setInput('')
            return
          }
          inputRef.current?.blur()
          cancelPendingIntentWaits()
          const tutorFeedback = pip.observeTerminalResult(trimmed, false, lang)
          setLines(prev => [...prev, ...makeLines([promptEcho, ...pipLines, ...tutorFeedback])])
          setInput('')
          onSelectRoom('node_01')
          return
        }

        const tutorFeedback = pip.observeTerminalResult(trimmed, pipLines.some(line => line.tone === 'error'), lang)
        setLines(prev => [...prev, ...makeLines([promptEcho, ...pipLines, ...tutorFeedback])])
        setInput('')
        return
      }
      if (result.kind === 'clear') {
        pendingProbe.current?.abort()
        cancelPendingIntentWaits()
        setVisibleBootCount(0)
        setLines([])
        setInput('')
        pip.notifyClearCommand()
        return
      }

      if (result.kind === 'room-selector') {
        inputRef.current?.blur()
        const tutorFeedback = pip.observeTerminalResult(trimmed, false, lang)
        setLines(prev => [...prev, ...makeLines([promptEcho, ...tutorFeedback])])
        onOpenSelector()
        setInput('')
        return
      }

      if (result.kind === 'back') {
        setLines(prev => [...prev, ...makeLines([promptEcho])])
        onCloseSelector()
        setInput('')
        return
      }

      if (result.kind === 'set-lang') {
        setLang(result.lang)
        setLines(prev => [...prev, ...makeLines([promptEcho, ...result.lines])])
        setInput('')
        return
      }

      if (result.kind === 'enter') {
        inputRef.current?.blur()
        cancelPendingIntentWaits()
        // At the room selector a bare '01' gets in as well: that is a choice, not a command to learn from.
        const tutorFeedback = TOP_LEVEL_COMMANDS.includes(name) ? pip.observeTerminalResult(trimmed, false, lang) : []
        setLines(prev => [...prev, ...makeLines([promptEcho, ...tutorFeedback])])
        setInput('')
        onSelectRoom(result.roomId)
        return
      }

      const isErrorResult = result.lines.some(line => line.tone === 'error')
      const recovery = isErrorResult ? suggestCommands(trimmed)[0] : undefined
      // Only fetch the model / books chunk when PIP is active and the line fell past commands and typos.
      const needIntent = isErrorResult && Boolean(trimmed) && needsIntentModel(trimmed)
      const needBooks = isErrorResult && Boolean(trimmed) && needsBookLibrary(trimmed)
      const shouldWaitForModel =
        isErrorResult &&
        Boolean(trimmed) &&
        !pip.muted &&
        pip.visible &&
        !pip.asleep &&
        pip.tutor.isTutorEnabled() &&
        (needIntent || needBooks)

      if (shouldWaitForModel) {
        const entryLines = makeLines([promptEcho, ...result.lines])
        const anchorId = entryLines[entryLines.length - 1]?.id
        // Echo and clear the prompt right away so typing the next line stays responsive and never replays this one.
        setLines(prev => [...prev, ...entryLines])
        setInput('')

        let settled = false
        let timer: ReturnType<typeof setTimeout> | null = null
        const cancel = () => {
          settled = true
          if (timer !== null) {
            clearTimeout(timer)
            timer = null
          }
          pendingIntentLines.current.delete(trimmed)
        }
        const finish = () => {
          if (settled || lockedRef.current) return
          settled = true
          if (timer !== null) {
            clearTimeout(timer)
            timer = null
          }
          pendingIntentWaits.current.delete(cancel)
          pendingIntentLines.current.delete(trimmed)
          const feedback = pipRef.current.observeTerminalResult(trimmed, isErrorResult, lang, recovery)
          if (!feedback.length || !anchorId) return
          const added = makeLinesRef.current(feedback)
          setLines(prev => {
            const idx = prev.findIndex(line => line.id === anchorId)
            if (idx === -1) return prev
            return [...prev.slice(0, idx + 1), ...added, ...prev.slice(idx + 1)]
          })
        }

        pendingIntentWaits.current.add(cancel)
        pendingIntentLines.current.add(trimmed)
        timer = setTimeout(finish, INTENT_MODEL_WAIT_MS)
        const waiters: Promise<unknown>[] = []
        if (needIntent) waiters.push(loadIntentModel())
        if (needBooks) waiters.push(loadBookLibrary())
        void Promise.allSettled(waiters).then(finish)
        return
      }

      const tutorFeedback = trimmed ? pip.observeTerminalResult(trimmed, isErrorResult, lang, recovery) : []
      setLines(prev => [...prev, ...makeLines([promptEcho, ...result.lines, ...tutorFeedback])])
      setInput('')
    },
    [
      isLocked, config.health.mode, config.health.adminAvailable, config.health.api, soundEnabled, onToggleSound,
      history,
      lang,
      selectingRoom,
      rooms,
      pushCommand,
      closeOptions, inputRef, setInput, setLines, setVisibleBootCount,
      makeLines,
      onOpenSelector,
      onCloseSelector,
      setLang,
      onSelectRoom,
      pip,
      cancelPendingIntentWaits,
    ],
  )

  return { execute, abortProbe, cancelPendingIntentWaits }
}
