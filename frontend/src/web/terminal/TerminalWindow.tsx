import { refreshPublicControls, usePublicControls, workspaceAvailable } from '../../shared/config/publicControls'
import { adminModeEvent, inAdminMode, switchTerminalMode } from './adminMode'
import { lazy, Suspense } from 'react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { CornerDownLeft, ArrowLeft, ArrowRight, Volume2, VolumeX } from 'lucide-react'
import { getSessionIdentity } from '../../shared/config/system'
import { detectRuntimeEnvironment, environmentName } from './runtimeEnv'
import { useI18n } from '../../shared/i18n'
import { PipLoader, usePip } from '../../pip'
import { applyRoomOverrides, isRoomAvailable, type RoomId } from '../../room3d/registry'
import { QUICK_TERMINAL_COMMANDS, stateWord, type TerminalLine } from './commands'
import { SOFTLAB_ASCII_LOGO } from './TerminalBoot'
import { handlePromptKey } from './promptKeys'
import { bootLine, renderLineTokens, statusClass as statusClassFor, statusText as statusTextFor } from './terminalStatus'
import { usePressedCommand } from './usePressedCommand'
import { usePromptCompletion } from './usePromptCompletion'
import { useTerminalBoot } from './useTerminalBoot'
import { useTerminalExecute } from './useTerminalExecute'
import { useTerminalFocus } from './useTerminalFocus'
import type { ConnectionLogLine } from '../transition/ConnectionSequence'
import { isTransitionRunning, type TransitionPhase } from '../../shared/transition'

const JOIN_COMMAND = 'join lab'

const Admin = lazy(() => import('../admin/Admin'))
export interface TerminalWindowProps {
  phase: TransitionPhase
  selectingRoom: boolean
  /** Covered by the intro: drawn, but out of reach and not booting yet. */
  behindIntro: boolean
  alreadyBooted: boolean
  soundEnabled: boolean
  connectionLines: readonly ConnectionLogLine[]
  connectionProgress: number
  /** What the bar is waiting on, beside the percentage: "5/12 models". */
  connectionDetail?: string
  sceneError: string | null
  onBootComplete: () => void
  onToggleSound: () => void
  onOpenSelector: () => void
  onCloseSelector: () => void
  onSelectRoom: (roomId: RoomId) => void
  onCancelEnter: () => void
  onRetryEnter: () => void
}

export function TerminalWindow({
  phase,
  selectingRoom,
  behindIntro,
  alreadyBooted,
  soundEnabled,
  connectionLines,
  connectionProgress,
  connectionDetail,
  sceneError,
  onBootComplete,
  onToggleSound,
  onOpenSelector,
  onCloseSelector,
  onSelectRoom,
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
    () => rooms.filter(room => room.implemented).map(room => `${room.id}: ${stateWord(isRoomAvailable(room) ? 'online' : 'offline', lang)}`).join(' · '),
    [rooms, lang],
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
  const [lines, setLines] = useState<TerminalLine[]>([])
  const {
    input, setInput, history, pushCommand, stepUp, stepDown, resetCursor, dismissed, setDismissed, searchHistory,
    setSearchHistory, activeOption, setActiveOption, options, suggestion, closeOptions,
  } = usePromptCompletion()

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

  const { booted, visibleAsciiCount, visibleBootCount, setVisibleBootCount, skipBoot } = useTerminalBoot({
    initialBootDone, held: behindIntro, admin, transitioning, pageRef, onBootComplete, pip,
  })

  useEffect(() => {
    const el = bodyRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [visibleBootCount, lines, booted, selectingRoom, connectionLines.length, phase, sceneError, options.length, searchHistory])

  const { keyboardOpen } = useTerminalFocus({
    pageRef, bodyRef, inputRef, admin, booted, transitioning, isLocked, selectingRoom, rooms, onCloseSelector, onSelectRoom,
  })

  const { execute, abortProbe, cancelPendingIntentWaits } = useTerminalExecute({
    isLocked, config, soundEnabled, onToggleSound, history, lang, selectingRoom, rooms, pushCommand, makeLines, setLines,
    setInput, closeOptions, setVisibleBootCount, inputRef, onOpenSelector, onCloseSelector, setLang, onSelectRoom, pip,
  })

  const { press, locked: typingItself, sunk } = usePressedCommand({
    reducedMotion: prefersReduced, booted, skipBoot, setInput, closeOptions, execute, pip, onStart: cancelPendingIntentWaits,
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (typingItself) return
    if (!booted) {
      skipBoot()
      return
    }
    if (!searchHistory) execute(input)
  }

  const onKeyDown = (e: Parameters<typeof handlePromptKey>[0]) => typingItself ? e.preventDefault() : handlePromptKey(e, {
    input, setInput, options, activeOption, setActiveOption, dismissed, setDismissed, searchHistory, setSearchHistory,
    suggestion, stepUp, stepDown, resetCursor, execute, abortProbe, soundEnabled,
  })

  const runtimeEnv = useMemo(
    () => environmentName(detectRuntimeEnvironment(typeof window !== 'undefined' ? window.location.hostname : undefined), lang),
    [lang],
  )

  const renderedBoot = t.terminal.bootLines.slice(0, visibleBootCount).map(line => bootLine(line, config, runtimeEnv, lang))
  const statusText = useMemo(
    () => statusTextFor(phase, t.terminal, config, lang, runtimeEnv),
    [phase, t, config, lang, runtimeEnv],
  )
  const statusClass = statusClassFor(phase, transitioning, config)

  return (
    <main
      ref={pageRef}
      inert={behindIntro}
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
          aria-label={t.terminal.windowLabel}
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

              <div className="lang-switch" role="group" aria-label={t.terminal.languageLabel}>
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
                          if (available) {
                            cancelPendingIntentWaits()
                            onSelectRoom(room.id)
                          }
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
                  <div
                    className="connection-progress-row"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={connectionProgress}
                    aria-valuetext={connectionDetail ? `${connectionProgress}% · ${connectionDetail}` : `${connectionProgress}%`}
                  >
                    <span className="connection-progress-track">
                      <span
                        className="connection-progress-fill"
                        style={{ width: `${connectionProgress}%` }}
                      />
                    </span>
                    <span className="connection-progress-pct">{connectionProgress}%</span>
                    {connectionDetail && <span className="connection-progress-detail">{connectionDetail}</span>}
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
                    onBlur={closeOptions}
                    value={input}
                    readOnly={typingItself}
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
                    aria-label={t.terminal.inputLabel}
                  />
                </span>
                <button
                  type="submit"
                  className="terminal-send-btn"
                  disabled={typingItself}
                  aria-label={lang === 'vi' ? 'Chạy lệnh' : 'Run command'}
                  title={lang === 'vi' ? 'Chạy lệnh' : 'Run command'}
                >
                  <CornerDownLeft size={14} aria-hidden="true" />
                  <span>{lang === 'vi' ? 'Chạy' : 'Run'}</span>
                </button>
              </form>
              <div id="terminal-suggestions" role="listbox" aria-label={searchHistory ? t.terminal.historyHeader : t.terminal.suggestionsLabel} hidden={!options.length} className="terminal-options">
                {options.map((command, i) => <div key={command} id={'terminal-option-' + i} role="option"
                  aria-selected={activeOption === i} onMouseDown={e => e.preventDefault()}
                  onClick={() => { setInput(command); closeOptions(); inputRef.current?.focus() }}>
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
            <div className="quick-commands" role="region" aria-label={t.terminal.quickCommandsLabel}>
              {QUICK_TERMINAL_COMMANDS.map(cmd => (
                <button
                  key={cmd}
                  type="button"
                  className="chip-btn"
                  disabled={isLocked || typingItself}
                  onClick={() => {
                    if (cmd === JOIN_COMMAND) {
                      press(cmd)
                      return
                    }
                    if (!booted) skipBoot()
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
                disabled={isLocked || typingItself}
                onClick={onCloseSelector}
              >
                <ArrowLeft size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>{t.terminal.backBtn}</span>
              </button>
            ) : (
              <button
                type="button"
                className={`ui-btn ui-btn--primary enter-node-btn ${sunk ? 'is-sunk' : ''}`}
                disabled={isLocked || !online || typingItself}
                onClick={() => press(JOIN_COMMAND)}
              >
                <span>{t.terminal.joinPrimaryBtn}</span>
                <ArrowRight size={14} strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="terminal-session-bar">
            <a href="/privacy" className="session-info">{t.terminal.privacy}</a>
            <span className="session-info">
              {t.terminal.session}: {getSessionIdentity()} · {sessionRooms}
            </span>
            <span className="credit-mark">{t.terminal.credit}</span>
          </div>
          </>}
        </section>
      </div>
    </main>
  )
}
