import { getServiceHealth, refreshPublicControls, usePublicControls, workspaceAvailable } from '../config/publicControls'
import { softlabCore } from '../core'
import { adminModeEvent, inAdminMode, switchTerminalMode } from './adminMode'
import { lazy, Suspense } from 'react'
import { track } from '../analytics/events'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { CornerDownLeft, ArrowLeft, ArrowRight, Volume2, VolumeX } from 'lucide-react'
import { getSessionIdentity, SYSTEM_CONFIG } from '../config/system'
import { detectRuntimeEnvironment } from './runtimeEnv'
import { useI18n } from '../i18n'
import { executePipCommand, PipLoader, usePip } from '../pip'
import { applyRoomOverrides, isRoomAvailable, resolveRoomTarget, type RoomId } from '../rooms/registry'
import {
  suggestCommands,
  getInlineSuggestion,
  QUICK_PREFILL_COMMANDS,
  QUICK_TERMINAL_COMMANDS,
  TOP_LEVEL_COMMANDS,
  runTerminalCommand,
  type TerminalLine,
} from './commands'
import { ASCII_REVEAL_DELAYS_MS, BOOT_STEP_DELAYS_MS, SOFTLAB_ASCII_LOGO } from './TerminalBoot'
import { nextOption } from './keyboard'
import { useCommandHistory } from './useCommandHistory'
import { softlabSound } from './sound'
import type { ConnectionLogLine } from '../transition/ConnectionSequence'
import { isTransitionRunning, type TransitionPhase } from '../transition/types'

const Admin = lazy(() => import('../admin/Admin'))
export interface TerminalWindowProps {
  phase: TransitionPhase
  selectingRoom: boolean
  alreadyBooted: boolean
  soundEnabled: boolean
  connectionLines: readonly ConnectionLogLine[]
  connectionProgress: number
  sceneError: string | null
  onBootComplete: () => void
  onToggleSound: () => void
  onOpenSelector: () => void
  onCloseSelector: () => void
  onSelectRoom: (roomId: RoomId) => void
  onSkipTransition: () => void
  onCancelEnter: () => void
  onRetryEnter: () => void
}

export function TerminalWindow({
  phase,
  selectingRoom,
  alreadyBooted,
  soundEnabled,
  connectionLines,
  connectionProgress,
  sceneError,
  onBootComplete,
  onToggleSound,
  onOpenSelector,
  onCloseSelector,
  onSelectRoom,
  onSkipTransition,
  onCancelEnter,
  onRetryEnter,
}: TerminalWindowProps) {
  const { lang, setLang, t } = useI18n()
  const pip = usePip()
  const config = usePublicControls()
  const online = workspaceAvailable(config)
  const rooms = useMemo(() => applyRoomOverrides([{ id: 'node_01', status: online ? 'active' : 'offline' }]), [online])
  // The selector only offers rooms a visitor can enter; 'room status' still reports every room.
  const openRooms = useMemo(() => rooms.filter(isRoomAvailable), [rooms])
  const sessionRooms = useMemo(
    () => rooms.filter(room => room.implemented).map(room => `${room.id}: ${isRoomAvailable(room) ? 'online' : 'offline'}`).join(' · '),
    [rooms],
  )
  const prefersReduced = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  )
  const [admin, setAdmin] = useState(inAdminMode)
  const [rootSession, setRootSession] = useState(false)
  const leaveAdmin = useCallback(() => switchTerminalMode(false), [])
  useEffect(() => {
    const sync = () => {
      setAdmin(inAdminMode())
      if (!inAdminMode()) setRootSession(false)
    }
    window.addEventListener(adminModeEvent, sync)
    window.addEventListener('popstate', sync)
    return () => {
      window.removeEventListener(adminModeEvent, sync)
      window.removeEventListener('popstate', sync)
    }
  }, [])
  const initialBootDone = alreadyBooted || prefersReduced || admin
  const [booted, setBooted] = useState(initialBootDone)
  const [visibleAsciiCount, setVisibleAsciiCount] = useState(
    initialBootDone ? SOFTLAB_ASCII_LOGO.length : 0,
  )
  const [visibleBootCount, setVisibleBootCount] = useState(
    initialBootDone ? BOOT_STEP_DELAYS_MS.length : 0,
  )
  const [lines, setLines] = useState<TerminalLine[]>([])
  const [input, setInput] = useState('')
  const [keyboardOpen, setKeyboardOpen] = useState(false)

  const { history, pushCommand, stepUp, stepDown, resetCursor } = useCommandHistory()

  const [dismissed, setDismissed] = useState(true)
  const [searchHistory, setSearchHistory] = useState(false)
  const [activeOption, setActiveOption] = useState(-1)
  const pendingProbe = useRef<AbortController | null>(null)
  useEffect(() => () => pendingProbe.current?.abort(), [])
  const options = useMemo(() => {
    if (dismissed) return []
    if (searchHistory) return [...new Set([...history].reverse())]
      .filter(command => command.toLowerCase().includes(input.toLowerCase())).slice(0, 5)
    return suggestCommands(input).filter(command => command !== input.trim().toLowerCase())
  }, [dismissed, searchHistory, history, input])

  const nextId = useRef(0)
  const pageRef = useRef<HTMLElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const transitioning = isTransitionRunning(phase)
  const isFailed = phase === 'failed'
  const isLocked = transitioning || isFailed
  const isDissolving = phase === 'wireframe' || phase === 'materials' || phase === 'lighting' || phase === 'completed'

  const makeLines = useCallback(
    (items: Omit<TerminalLine, 'id'>[]): TerminalLine[] =>
      items.map(item => ({ ...item, id: `ln-${++nextId.current}` })),
    [],
  )

  const skipBoot = useCallback(() => {
    setVisibleAsciiCount(SOFTLAB_ASCII_LOGO.length)
    setVisibleBootCount(BOOT_STEP_DELAYS_MS.length)
    setBooted(true)
    onBootComplete()
    pip.notifyBootComplete(lang)
  }, [onBootComplete, pip, lang])

  useEffect(() => {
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
  }, [booted, onBootComplete, pip, lang])

  useEffect(() => {
    const el = bodyRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [visibleBootCount, lines, booted, selectingRoom, connectionLines.length, phase, sceneError, options.length, searchHistory])

  useEffect(() => {
    const vv = window.visualViewport
    const page = pageRef.current
    if (!vv || !page) return
    const syncViewport = () => {
      const h = Math.round(vv.height)
      const top = Math.max(0, Math.round(vv.offsetTop))
      const kbd = window.innerHeight - vv.height > 120
      page.style.setProperty('--vv-height', `${h}px`)
      page.style.setProperty('--vv-top', `${top}px`)
      setKeyboardOpen(kbd)
      if (kbd && document.activeElement === inputRef.current) {
        window.requestAnimationFrame(() => {
          const out = bodyRef.current
          if (out) out.scrollTop = out.scrollHeight
        })
      }
    }
    syncViewport()
    vv.addEventListener('resize', syncViewport)
    vv.addEventListener('scroll', syncViewport)
    return () => {
      vv.removeEventListener('resize', syncViewport)
      vv.removeEventListener('scroll', syncViewport)
      page.style.removeProperty('--vv-height')
      page.style.removeProperty('--vv-top')
    }
  }, [])

  useEffect(() => {
    if (!transitioning) return
    inputRef.current?.blur()
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
  }, [transitioning])

  useEffect(() => {
    if (admin || (booted && !transitioning)) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (e.target instanceof Element && e.target !== document.body && !pageRef.current?.contains(e.target)) return
      if (!booted && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) {
        e.preventDefault()
        skipBoot()
      } else if (transitioning && (e.key === 'Escape' || e.key === ' ')) {
        e.preventDefault()
        onSkipTransition()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [admin, booted, transitioning, skipBoot, onSkipTransition])

  useEffect(() => {
    if (admin || !selectingRoom || isLocked) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (e.target instanceof Element && e.target !== document.body && !pageRef.current?.contains(e.target)) return
      if (e.key === 'Escape') {
        e.preventDefault()
        onCloseSelector()
        return
      }
      if (/^[1-9]$/.test(e.key) && document.activeElement !== inputRef.current) {
        const room = resolveRoomTarget(e.key, rooms)
        if (room && isRoomAvailable(room)) {
          e.preventDefault()
          onSelectRoom(room.id)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [admin, selectingRoom, isLocked, onCloseSelector, onSelectRoom, rooms])

  useEffect(() => {
    if (admin || !booted || isLocked) return
    if (!window.matchMedia('(pointer: coarse)').matches) {
      inputRef.current?.focus({ preventScroll: true })
    }
  }, [admin, booted, isLocked, selectingRoom])

  const execute = useCallback(
    (rawValue: string) => {
      if (isLocked) return
      setDismissed(true)
      setSearchHistory(false)
      setActiveOption(-1)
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
        setLines(prev => [...prev, ...makeLines([promptEcho, { text: 'sound ' + (result.enabled ? 'on' : 'off'), tone: 'sage' }])])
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
          const feedback = pip.observeTerminalResult(trimmed, !ok && !lite, lang, 'api retry')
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
        setLines(prev => [...prev, ...makeLines([promptEcho])])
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

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!booted) {
      skipBoot()
      return
    }
    if (!searchHistory) execute(input)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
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
        pendingProbe.current?.abort()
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

  const runtimeEnv = useMemo(
    () => detectRuntimeEnvironment(typeof window !== 'undefined' ? window.location.hostname : undefined),
    [],
  )

  const suggestion = dismissed || searchHistory ? '' : getInlineSuggestion(input)
  const renderedBoot = t.terminal.bootLines.slice(0, visibleBootCount).map((line): Omit<TerminalLine, 'id'> => {
    if (line.kind !== 'api') return line
    if (config.state === 'local' || config.state === 'lite') {
      return {
        text: lang === 'vi' ? `[ OK ] môi trường ${runtimeEnv} đã sẵn sàng` : `[ OK ] ${runtimeEnv} environment ready`,
        tone: 'sage',
      }
    }
    if (config.state === 'ready') {
      return {
        text: lang === 'vi'
          ? `[ OK ] ${runtimeEnv} · máy chủ điều khiển (API) đã kết nối`
          : `[ OK ] ${runtimeEnv} · control API connected`,
        tone: 'sage',
      }
    }
    if (config.state === 'error') {
      return {
        text: lang === 'vi'
          ? `[ OK ] môi trường ${runtimeEnv} đã sẵn sàng (API ngoại tuyến) · gõ 'status' để xem dịch vụ`
          : `[ OK ] ${runtimeEnv} workspace ready (API offline) · type 'status' for service status`,
        tone: 'sage',
      }
    }
    return line
  })

  const statusText = useMemo(() => {
    if (phase === 'connecting') return t.terminal.connecting
    if (phase === 'wireframe') return t.terminal.reconstructing
    if (phase === 'materials') return t.terminal.mapping
    if (phase === 'lighting') return t.terminal.calibrating
    if (phase === 'failed') return 'error'
    if (config.state === 'local' || config.state === 'lite') return lang === 'vi' ? `${runtimeEnv} · sẵn sàng` : `${runtimeEnv} · ready`
    if (config.state === 'loading') return lang === 'vi' ? `${runtimeEnv} · đang kiểm tra api` : `${runtimeEnv} · checking api`
    if (config.state === 'error') {
      if (config.health.api === 'timeout') return lang === 'vi' ? `${runtimeEnv} · api timeout` : `${runtimeEnv} · degraded`
      if (config.health.api === 'degraded') return lang === 'vi' ? `${runtimeEnv} · gián đoạn` : `${runtimeEnv} · degraded`
      return lang === 'vi' ? `${runtimeEnv} · api ngoại tuyến` : `${runtimeEnv} · api offline`
    }
    return lang === 'vi' ? `${runtimeEnv} · trực tuyến` : `${runtimeEnv} · online`
  }, [phase, t, config.state, config.health.api, lang, runtimeEnv])

  const statusClass =
    phase === 'failed'
      ? 'is-critical'
      : transitioning || config.state === 'error' || config.state === 'loading'
        ? 'is-amber'
        : 'is-ready'

  return (
    <main
      ref={pageRef}
      className={[
        'terminal-page',
        admin ? 'admin-terminal' : '',
        rootSession && admin ? 'has-root' : '',
        keyboardOpen ? 'is-kbd-open' : '',
        isDissolving ? 'is-dissolving' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="terminal-backdrop" aria-hidden="true" />

      <div className="terminal-shell">
        <section
          className={`terminal-window ${isDissolving ? 'is-dissolving' : ''}`}
          aria-label="softlab interactive terminal"
          aria-hidden={isDissolving}
          onClick={() => {
            if (admin) return
            if (!booted) skipBoot()
            else if (!isLocked && !window.matchMedia('(pointer: coarse)').matches) {
              inputRef.current?.focus({ preventScroll: true })
            }
          }}
        >
          <div className="terminal-chrome">
            <div className="terminal-chrome-left">
              <span className="terminal-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span className="terminal-session-title">{rootSession && admin ? 'root@softlab' : getSessionIdentity()}</span>
            </div>

            <div className="terminal-chrome-right" onClick={e => e.stopPropagation()}>
              <span className={`terminal-status ${statusClass}`}>
                <span className="status-dot" aria-hidden="true" />
                <span>{admin ? (rootSession ? (lang === 'vi' ? 'Phiên quản trị' : 'Root session') : (lang === 'vi' ? 'Hạn chế truy cập' : 'Restricted access')) : statusText}</span>
              </span>

              {!admin && config.state === 'error' && config.health.mode !== 'lite' && (
                <button
                  type="button"
                  className="terminal-skip"
                  onClick={() => void refreshPublicControls(true)}
                >
                  {lang === 'vi' ? 'Thử lại API' : 'Retry API'}
                </button>
              )}

              <button
                type="button"
                className="term-ctrl-btn"
                aria-pressed={soundEnabled}
                aria-label={soundEnabled ? t.terminal.soundOn : t.terminal.soundOff}
                title={soundEnabled ? t.terminal.soundOn : t.terminal.soundOff}
                onClick={onToggleSound}
              >
                {soundEnabled ? <Volume2 size={13} aria-hidden="true" /> : <VolumeX size={13} aria-hidden="true" />}
              </button>

              <div className="lang-switch" role="group" aria-label="Language">
                <button
                  type="button"
                  className="lang-btn"
                  aria-pressed={lang === 'en'}
                  disabled={isLocked}
                  onClick={() => setLang('en')}
                >
                  en
                </button>
                <button
                  type="button"
                  className="lang-btn"
                  aria-pressed={lang === 'vi'}
                  disabled={isLocked}
                  onClick={() => setLang('vi')}
                >
                  vi
                </button>
              </div>

              {!booted && (
                <button type="button" className="terminal-skip" onClick={skipBoot}>
                  {t.terminal.skip}
                </button>
              )}
            </div>
          </div>

          <div className="terminal-body" ref={bodyRef} hidden={admin && rootSession}>
            <div className="ascii-banner" aria-label="SOFTLAB">
              <pre className="ascii-logo" aria-hidden="true">
                {SOFTLAB_ASCII_LOGO.map((row, idx) => (
                  <span
                    key={idx}
                    className={`ascii-logo-line ${idx < visibleAsciiCount ? 'is-visible' : ''}`}
                  >
                    {row}
                    {idx < SOFTLAB_ASCII_LOGO.length - 1 ? '\n' : ''}
                  </span>
                ))}
              </pre>
            </div>

            {!admin && renderedBoot.map((line, i) => (
              <p key={`boot-${i}`} className={`term-line term-line-enter ${line.tone && line.tone !== 'default' ? `tone-${line.tone}` : ''}`}>
                {line.text ? renderLineTokens(line.text) : '\u00A0'}
              </p>
            ))}

            {!admin && config.controls.notice?.[lang] && <p className="term-line tone-sage">{config.controls.notice[lang]}</p>}
            {!admin && config.controls.maintenance && <p className="term-line tone-amber">{lang === 'vi' ? 'Hệ thống đang bảo trì. Các phòng tạm ngừng hoạt động.' : 'Maintenance in progress. Room access is paused.'}</p>}
            {!admin && lines.map(line => (
              <p key={line.id} className={`term-line term-line-enter ${line.tone ? `tone-${line.tone}` : ''}`}>
                {line.text ? renderLineTokens(line.text) : '\u00A0'}
              </p>
            ))}

            {selectingRoom && !isLocked && (
              <div className="room-selector-block" onClick={e => e.stopPropagation()}>
                <p className="term-line tone-sand">{t.terminal.availableRoomsTitle}</p>
                {openRooms.length === 0 && <p className="term-line tone-amber">{t.terminal.noRoomsOnline}</p>}
                <div className="room-cards">
                  {openRooms.map(room => {
                    const available = isRoomAvailable(room)
                    return (
                      <button
                        key={room.id}
                        type="button"
                        className={`room-card ${available ? '' : 'is-offline'}`}
                        disabled={!available}
                        onClick={() => {
                          if (available) onSelectRoom(room.id)
                        }}
                      >
                        <div className="room-card-head">
                          <strong>{room.shortPath}</strong>
                          <span className={`room-badge ${available ? '' : 'is-offline'}`}>
                            {available ? t.terminal.availableBadge : t.terminal.offlineBadge}
                          </span>
                        </div>
                        <span className="room-card-desc">{room.description[lang]}</span>
                        {room.capabilities.length > 0 && (
                          <span className="room-card-caps">{room.capabilities.join(' · ')}</span>
                        )}
                      </button>
                    )
                  })}
                </div>
                <p className="term-line tone-muted">{t.terminal.selectRoomPrompt}</p>
              </div>
            )}

            {connectionLines.length > 0 && (
              <div className="connection-sequence" role="status" aria-live="polite">
                {connectionLines.map(item => (
                  <p key={item.id} className={`term-line tone-${item.tone}`}>
                    {renderLineTokens(item.text)}
                  </p>
                ))}
                {transitioning && (
                  <div className="connection-progress-row" aria-label={`${connectionProgress}%`}>
                    <span className="connection-progress-track">
                      <span
                        className="connection-progress-fill"
                        style={{ width: `${connectionProgress}%` }}
                      />
                    </span>
                    <span className="connection-progress-pct">{connectionProgress}%</span>
                  </div>
                )}
              </div>
            )}

            {isFailed && (
              <div className="term-error-box" onClick={e => e.stopPropagation()}>
                <p className="term-line tone-error">{t.terminal.loadErrorTitle}</p>
                <p className="term-line tone-muted">{sceneError || t.terminal.loadErrorHint}</p>
                <div className="term-error-actions">
                  <button type="button" className="button primary" onClick={onRetryEnter}>
                    {t.terminal.retryBtn}
                  </button>
                  <button type="button" className="button" onClick={onCancelEnter}>
                    {t.terminal.backBtn}
                  </button>
                </div>
              </div>
            )}

            {!booted && (
              <p className="term-line tone-muted">
                <span className="cursor-block blink-cursor" aria-hidden="true" />
              </p>
            )}

            {!admin && booted && !isLocked && (
              <>
              <form className="terminal-prompt-row" onSubmit={onSubmit}>
                <label htmlFor="terminal-cmd" className="prompt-prefix">
                  {getSessionIdentity()}:~$
                </label>
                <span className="prompt-input-wrap">
                  <span className="prompt-mirror" aria-hidden="true">
                    <span className="mirror-typed">{input}</span>
                    {suggestion && <span className="mirror-suggestion">{suggestion}</span>}
                    <span className="cursor-block blink-cursor" />
                  </span>
                  <input
                    id="terminal-cmd"
                    ref={inputRef}
                    type="text"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={options.length > 0}
                    aria-controls="terminal-suggestions"
                    aria-activedescendant={options[activeOption] ? 'terminal-option-' + activeOption : undefined}
                    onBlur={() => { setDismissed(true); setSearchHistory(false); setActiveOption(-1) }}
                    value={input}
                    onChange={e => {
                      setDismissed(false)
                      setActiveOption(searchHistory ? 0 : -1)
                      setInput(e.target.value)
                      resetCursor()
                      pip.notifyTyping(e.target.value)
                    }}
                    onFocus={() => {
                      window.setTimeout(() => {
                        const out = bodyRef.current
                        if (out) out.scrollTop = out.scrollHeight
                      }, 150)
                    }}
                    onKeyDown={onKeyDown}
                    placeholder={selectingRoom ? t.terminal.selectRoomPlaceholder : t.terminal.promptPlaceholder}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="send"
                    aria-label="Terminal command input"
                  />
                </span>
                <button
                  type="submit"
                  className="terminal-send-btn"
                  aria-label={lang === 'vi' ? 'Chạy lệnh' : 'Run command'}
                  title={lang === 'vi' ? 'Chạy lệnh' : 'Run command'}
                >
                  <CornerDownLeft size={14} aria-hidden="true" />
                  <span>{lang === 'vi' ? 'Chạy' : 'Run'}</span>
                </button>
              </form>
              <div id="terminal-suggestions" role="listbox" aria-label={searchHistory ? t.terminal.historyHeader : 'Autocomplete'} hidden={!options.length} className="terminal-options">
                {options.map((command, i) => <div key={command} id={'terminal-option-' + i} role="option"
                  aria-selected={activeOption === i} onMouseDown={e => e.preventDefault()}
                  onClick={() => { setInput(command); setDismissed(true); setSearchHistory(false); setActiveOption(-1); inputRef.current?.focus() }}>
                  {command}
                </div>)}
              </div>
              {searchHistory && <small role="status">{lang === 'vi' ? 'Tìm lịch sử' : 'History search'} · {options.length}</small>}
              {!searchHistory && !options.length && <p className="term-line tone-muted terminal-keys-hint">{t.terminal.keysHint}</p>}
              </>
            )}
          </div>

            {admin ? (
            <Suspense fallback={<p className="term-line admin-pending"><PipLoader size={20} label={lang === 'vi' ? 'Đang kiểm tra phiên…' : 'Checking session…'} /> {lang === 'vi' ? 'Đang kiểm tra phiên…' : 'Checking session…'}</p>}>
              <Admin lang={lang} onGuest={leaveAdmin} onRoot={setRootSession} />
            </Suspense>
          ) : <>
          <div className="terminal-footer" onClick={e => e.stopPropagation()}>
            <div className="quick-commands" role="region" aria-label="Quick commands">
              {QUICK_TERMINAL_COMMANDS.map(cmd => (
                <button
                  key={cmd}
                  type="button"
                  className="chip-btn"
                  disabled={isLocked}
                  onClick={() => {
                    if (!booted) skipBoot()
                    if (QUICK_PREFILL_COMMANDS.has(cmd)) {
                      // Commands that need the visitor's own words start in the prompt instead of running empty.
                      setInput(cmd + ' ')
                      setDismissed(true)
                      inputRef.current?.focus()
                      return
                    }
                    execute(cmd)
                  }}
                >
                  {cmd}
                </button>
              ))}
            </div>

            {selectingRoom ? (
              <button
                type="button"
                className="ui-btn ui-btn--secondary enter-node-btn"
                disabled={isLocked}
                onClick={onCloseSelector}
              >
                <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>{t.terminal.backBtn}</span>
              </button>
            ) : (
              <button
                type="button"
                className="ui-btn ui-btn--primary enter-node-btn"
                disabled={isLocked || !online}
                onClick={() => {
                  if (!booted) skipBoot()
                  execute('joinroom 01')
                }}
              >
                <span>{t.terminal.joinPrimaryBtn}</span>
                <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="terminal-session-bar">
            <a href="/privacy" className="session-info">Privacy</a>
            <span className="session-info">
              session: {getSessionIdentity()} · {sessionRooms}
            </span>
            <span className="credit-mark">{SYSTEM_CONFIG.creditText}</span>
          </div>
          </>}
        </section>
      </div>
    </main>
  )
}

function renderLineTokens(text: string) {
  if (text.startsWith('[ OK ]')) {
    return (
      <>
        <span className="status-ok">[ OK ]</span>
        <span>{text.slice(6)}</span>
      </>
    )
  }
  if (text.startsWith('[ WARN ]')) {
    return (
      <>
        <span className="status-amber">[ WARN ]</span>
        <span>{text.slice(8)}</span>
      </>
    )
  }
  if (text.startsWith('[ OFFLINE ]')) {
    return (
      <>
        <span className="status-amber">[ OFFLINE ]</span>
        <span>{text.slice(11)}</span>
      </>
    )
  }
  return text
}
