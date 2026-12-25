import { useCallback, useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from 'react'
import { track } from '../analytics/events'
import { getServiceHealth, refreshPublicControls, type PublicControlsSnapshot } from '../config/publicControls'
import { getSessionIdentity } from '../config/system'
import { softlabCore } from '../core'
import type { Lang } from '../i18n'
import { executePipCommand } from '../pip'
import type { PipContextValue } from '../pip/PipContext'
import { resolveRoomTarget, type RoomId, type RoomNode } from '../rooms/registry'
import { switchTerminalMode } from './adminMode'
import { runTerminalCommand, suggestCommands, TOP_LEVEL_COMMANDS, type TerminalLine } from './commands'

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
  booted,
  skipBoot,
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
  booted: boolean
  skipBoot: () => void
}) {
  const pendingProbe = useRef<AbortController | null>(null)
  useEffect(() => () => pendingProbe.current?.abort(), [])
  const abortProbe = useCallback(() => pendingProbe.current?.abort(), [])

  const execute = useCallback(
    (rawValue: string) => {
      if (isLocked) return
      closeOptions()
      const trimmed = rawValue.trim()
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
                    ? `[ WARN ] /admin tạm tắt vì Backend API/Auth đang ${config.health.api} (mode: ${config.health.mode}). Terminal và PIP vẫn hoạt động bình thường.`
                    : `[ WARN ] /admin unavailable because Backend API/Auth is ${config.health.api} (mode: ${config.health.mode}). Terminal and PIP remain operational.`,
                tone: 'amber',
              },
            ]),
          ])
          setInput('')
          return
        }
        setInput('')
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
        pip.recordTerminalCommand(trimmed)
        const ok = !(result.kind === 'output' && result.lines.some(l => l.tone === 'error'))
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
        setLines(prev => [...prev, ...makeLines([promptEcho, { text: 'sound ' + (result.enabled ? 'on' : 'off'), tone: 'sage' }, ...tutorFeedback])])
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
          const detail = lite ? 'Lite Mode' : health.api + latency
          const hint = !ok && !lite ? (lang === 'vi' ? ' · kiểm tra kết nối rồi dùng api retry' : ' · check connection, then use api retry') : ''
          const feedback = pip.observeTerminalResult(trimmed, !ok && !lite, lang, { kind: 'api_unreachable' })
          setLines(prev => [...prev, ...makeLines([{ text: 'API · ' + detail + hint, tone: ok ? 'sage' : 'amber' }, ...feedback])])
        })
        return
      }
      if (result.kind === 'pip') {
        const pipLines = executePipCommand(result.args, lang, pip)
        const tutorFeedback = pip.observeTerminalResult(trimmed, pipLines.some(line => line.tone === 'error'), lang)
        setLines(prev => [...prev, ...makeLines([promptEcho, ...pipLines, ...tutorFeedback])])
        setInput('')
        return
      }
      if (result.kind === 'clear') {
        pendingProbe.current?.abort()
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
        // At the room selector a bare '01' gets in as well: that is a choice, not a command to learn from.
        const tutorFeedback = TOP_LEVEL_COMMANDS.includes(name) ? pip.observeTerminalResult(trimmed, false, lang) : []
        setLines(prev => [...prev, ...makeLines([promptEcho, ...tutorFeedback])])
        setInput('')
        onSelectRoom(result.roomId)
        return
      }

      const isErrorResult = result.lines.some(line => line.tone === 'error')
      const tutorFeedback = trimmed ? pip.observeTerminalResult(trimmed, isErrorResult, lang, isErrorResult ? suggestCommands(trimmed)[0] : undefined) : []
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
    ],
  )

  useEffect(() => {
    pip.registerCommandRunner(cmd => {
      if (!booted) skipBoot()
      execute(cmd)
    })
    return () => pip.registerCommandRunner(null)
  }, [pip, booted, skipBoot, execute])

  return { execute, abortProbe }
}
