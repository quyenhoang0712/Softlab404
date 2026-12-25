import { useCallback, useEffect, useRef, useState } from 'react'
import { usePip } from '../../../../pip'
import { buildRoom01ContextualLine } from '../../../../pip/autonomy/dialogue'
import { autocompletePipCommand, executePipCommand } from '../../../../pip/commands/pipCommands'
import { useVision } from '../VisionContext'
import { WorkspaceDialog } from './WorkspaceDialog'

interface PipTermLine {
  kind: 'cmd' | 'out' | 'accent' | 'muted' | 'error'
  text: string
}

// Session-scoped history & log persisted across MacBook modal close/reopen.
let pipTermHistory: string[] = []
let pipTermLines: PipTermLine[] | null = null

function defaultBanner(vi: boolean): PipTermLine[] {
  return [
    { kind: 'accent', text: 'softlab · PIP Terminal (node_01)' },
    {
      kind: 'muted',
      text: vi
        ? 'Lệnh PIP: status, memory, observe, stats, predict, play, help · Tab tự hoàn thành.'
        : 'PIP commands: status, memory, observe, stats, predict, play, help · Tab to autocomplete.',
    },
  ]
}

function toneToKind(tone?: string): PipTermLine['kind'] {
  if (tone === 'error') return 'error'
  if (tone === 'sage' || tone === 'sand' || tone === 'amber') return 'accent'
  if (tone === 'muted') return 'muted'
  return 'out'
}

export default function DevTerminalModal({ onExitRoom: _onExitRoom }: { onExitRoom: () => void }) {
  const { lang, closeWorkspace } = useVision()
  const pip = usePip()
  const vi = lang === 'vi'
  const [input, setInput] = useState('')
  const [history, setHistory] = useState<string[]>(() => pipTermHistory)
  const [historyIndex, setHistoryIndex] = useState(-1)
  const [lines, setLines] = useState<PipTermLine[]>(() => pipTermLines ?? defaultBanner(vi))
  const logRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    pipTermHistory = history
  }, [history])

  useEffect(() => {
    pipTermLines = lines
  }, [lines])

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight })
  }, [lines])

  useEffect(() => {
    inputRef.current?.focus()
    pip.playAnimation('greeting')
    const contextual = buildRoom01ContextualLine(pip.longTermMemory.room01, lang)
    if (contextual) {
      pip.moveToAndSpeak('top_right', contextual, { autoDismissMs: 5200 })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // React gently to newly observed Room 01 events while PIP Terminal is open.
  const obsCount = pip.longTermMemory.room01.totalObservations
  const prevObsRef = useRef(obsCount)
  const { playAnimation } = pip
  useEffect(() => {
    if (obsCount > prevObsRef.current) {
      prevObsRef.current = obsCount
      playAnimation('curious')
    }
  }, [obsCount, playAnimation])

  const runCommand = useCallback((raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) return

    // Move PIP to a safe roof/edge spot before appending new terminal output so PIP never covers fresh text.
    const curAnchor = pip.movement.getCurrentAnchor()
    if (curAnchor !== 'top_right' && curAnchor !== 'top_left' && curAnchor !== 'top_center') {
      pip.navigateToAnchor('top_right')
    }

    setHistory(prev => [trimmed, ...prev.filter(item => item !== trimmed)].slice(0, 40))
    setHistoryIndex(-1)
    setInput('')

    const lower = trimmed.toLowerCase()
    if (lower === 'clear') {
      setLines([])
      pip.notifyClearCommand()
      return
    }
    if (lower === 'exit' || lower === 'close') {
      closeWorkspace()
      return
    }

    const tokens = trimmed.split(/\s+/)
    const args = tokens[0]?.toLowerCase() === 'pip' ? tokens.slice(1) : tokens
    const out = executePipCommand(args, lang, pip)
    const hadError = out.some(l => l.tone === 'error')
    if (hadError) {
      pip.playAnimation('confused')
    } else if (args[0] === 'memory' || args[0] === 'observe' || args[0] === 'stats') {
      pip.playAnimation('scanning')
    }

    setLines(prev => [
      ...prev,
      { kind: 'cmd', text: `pip@node_01:~$ ${trimmed}` },
      ...out.map(line => ({ kind: toneToKind(line.tone), text: line.text })),
    ])
  }, [closeWorkspace, lang, pip])

  useEffect(() => {
    pip.registerCommandRunner(runCommand)
    return () => pip.registerCommandRunner(null)
  }, [pip, runCommand])

  const r01 = pip.longTermMemory.room01

  return (
    <WorkspaceDialog
      title="PIP Terminal"
      darkTerminal
      autoFocusBack={false}
      pipHost
      headerExtra={
        <span className="ws-path">
          {vi
            ? `Room 01: ${r01.totalObservations} quan sát · Lịch sử: ${pip.snapshot.sampleCount} reward`
            : `Room 01: ${r01.totalObservations} obs · Historical: ${pip.snapshot.sampleCount} rewards`}
        </span>
      }
    >
      <div className="ws-chip-row" aria-label={vi ? 'Lệnh nhanh PIP' : 'Quick PIP commands'}>
        {(['status', 'memory', 'observe', 'stats', 'predict', 'help', 'clear'] as const).map(cmd => (
          <button key={cmd} type="button" className="ws-chip" onClick={() => runCommand(cmd)}>
            {cmd}
          </button>
        ))}
      </div>

      <div
        ref={logRef}
        className="ws-dev-log"
        style={{ minHeight: 280 }}
        role="log"
        aria-live="polite"
        onClick={() => inputRef.current?.focus()}
        onDoubleClick={e => {
          const host = e.currentTarget.closest<HTMLElement>('[data-pip-terminal-host="true"]')
          if (!host) return
          const r = host.getBoundingClientRect()
          pip.callPipToPoint(e.clientX - r.left, e.clientY - r.top)
        }}
      >
        {lines.map((line, i) => (
          <div key={i} className={`ws-dev-line is-${line.kind}`}>
            {line.text}
          </div>
        ))}
      </div>

      <form
        className="ws-dev-form"
        onSubmit={e => {
          e.preventDefault()
          runCommand(input)
        }}
      >
        <span className="object-tooltip-prefix" aria-hidden="true">pip@node_01:~$</span>
        <input
          ref={inputRef}
          type="text"
          className="ws-dev-input"
          value={input}
          onChange={e => {
            setInput(e.target.value)
            // Everything typed here is a PIP command, with or without the 'pip'.
            pip.notifyTyping(`pip ${e.target.value}`)
          }}
          placeholder={vi ? 'nhập lệnh PIP (memory, observe, status, stats...)' : 'enter PIP command (memory, observe, status, stats...)'}
          aria-label={vi ? 'Dòng lệnh PIP Terminal' : 'PIP Terminal command input'}
          autoComplete="off"
          spellCheck={false}
          onKeyDown={e => {
            if (e.key === 'Tab') {
              e.preventDefault()
              const raw = input.trim()
              const prefixed = raw.startsWith('pip ') ? raw : `pip ${raw}`
              const match = autocompletePipCommand(prefixed)
              if (match) setInput(raw.startsWith('pip ') ? match : match.replace(/^pip\s+/, ''))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              const next = Math.min(history.length - 1, historyIndex + 1)
              if (next >= 0 && history[next]) {
                setHistoryIndex(next)
                setInput(history[next])
              }
            } else if (e.key === 'ArrowDown') {
              e.preventDefault()
              const next = historyIndex - 1
              setHistoryIndex(next)
              setInput(next >= 0 && history[next] ? history[next] : '')
            }
          }}
        />
      </form>
    </WorkspaceDialog>
  )
}
