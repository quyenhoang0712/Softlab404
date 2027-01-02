import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { ArrowRight, Check, Lock, RotateCcw, Wrench } from 'lucide-react'
import {
  isHole,
  isResistorKind,
  parseHole,
  PART_KINDS,
  type Hole,
  type PartKind,
  type Point,
} from '../../../shared/circuit/board'
import { WIRE_COLOURS, type Bench } from '../../../shared/circuit/bench'
import { CIRCUIT_IDS, CIRCUITS, describeSymptom, getCircuit, type CircuitId } from '../../../shared/circuit/circuits'
import { getRobotData, watchRobotData } from '../../../shared/robot/robotStore'
import { PopupPip } from '../../../pip/ui/CornerPip'
import type { InteractiveId } from '../interactions'
import { PopupClose } from '../popup/PopupClose'
import { useVision } from '../VisionContext'
import {
  displaySolution,
  hasInHand,
  isCircuitUnlocked,
  isTwoLeadTool,
  meterReading,
  nextCircuitId,
  orderedSymptoms,
  ownerAtPoint,
  play,
  start,
  STEP_MS,
  validSecondHoles,
  type BenchGameState,
} from './benchGame'
import { getBenchSave, saveBenchSave, watchBenchSave } from './benchStore'
import { Breadboard } from './Breadboard'
import { Devices } from './Devices'
import {
  bareNodePoints,
  BENCH_HEIGHT,
  BENCH_WIDTH,
  driverAnchorNear,
  nearestPoint,
  type Coord,
  type Direction,
} from './layout'
import { Meter } from './Meter'
import {
  describeCursorStatus,
  describeDeadSwap,
  fitBrainOnRobotLabel,
  leadPrompt,
  MESSAGES,
  PART_META,
  printedTerminal,
  RESISTOR_BANDS,
  seeOnRobotLabel,
  UI_WORDS,
  WIRE_STYLES,
} from './words'
import './circuit.css'

function watchReducedMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function getReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function svgCoord(svg: SVGSVGElement, clientX: number, clientY: number): Coord | null {
  const ctm = svg.getScreenCTM()
  if (!ctm) return null
  const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse())
  return { x: pt.x, y: pt.y }
}

/** Miniature top-down part drawing inside each parts-tray button so bands and polarity read at a glance. */
function PartTrayIcon({ kind }: { kind: PartKind }) {
  if (isResistorKind(kind)) {
    const bands = RESISTOR_BANDS[kind]
    return (
      <svg viewBox="0 0 36 16" width="32" height="14" aria-hidden="true">
        <line x1="2" y1="8" x2="34" y2="8" stroke="#bfc5cc" strokeWidth="1.8" strokeLinecap="round" />
        <rect x="8" y="3" width="20" height="10" rx="3.5" fill="#d9c091" stroke="#7d6a49" strokeWidth="0.9" />
        {[-6, -2, 2, 6].map((dx, i) => (
          <rect key={i} x={18 + dx - 1.2} y="3.3" width="2.4" height="9.4" fill={bands[i]} />
        ))}
      </svg>
    )
  }
  if (kind === 'led') {
    return (
      <svg viewBox="0 0 36 16" width="32" height="14" aria-hidden="true">
        <line x1="4" y1="8" x2="32" y2="8" stroke="#bfc5cc" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M 11 8 A 7 7 0 1 1 23.6 12.2 L 23.6 3.8 A 7 7 0 0 1 11 8 Z" fill="#d63b2f" stroke="#f08f82" strokeWidth="1" />
        <circle cx="16.5" cy="6.5" r="2.2" fill="#ffc9b8" opacity="0.7" />
        <text x="5" y="6" fontSize="6.5" fontWeight="700" fill="#e58678">+</text>
      </svg>
    )
  }
  if (kind === 'cap470') {
    return (
      <svg viewBox="0 0 36 16" width="32" height="14" aria-hidden="true">
        <line x1="4" y1="8" x2="32" y2="8" stroke="#bfc5cc" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="18" cy="8" r="7" fill="#1b2b3d" stroke="#5c799b" strokeWidth="1.1" />
        <path d="M 22 2.4 A 7 7 0 0 1 22 13.6 L 20.5 12 L 20.5 4 Z" fill="#ccd3db" />
        <circle cx="18" cy="8" r="4.2" fill="#b7bec6" />
        <text x="5" y="6" fontSize="6.5" fontWeight="700" fill="#e58678">+</text>
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 36 16" width="32" height="14" aria-hidden="true">
      {[10, 18, 26].map(x => (
        <g key={x} fill="#bfc5cc">
          <rect x={x - 1.5} y="1" width="3" height="3" rx="0.5" />
          <rect x={x - 1.5} y="12" width="3" height="3" rx="0.5" />
        </g>
      ))}
      <rect x="6" y="3.5" width="24" height="9" rx="1.8" fill="#1d2025" stroke="#6d7480" strokeWidth="1" />
      <path d="M 6 6.2 A 1.8 1.8 0 0 1 6 9.8" fill="#4f5660" />
    </svg>
  )
}

function RedoIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13 6H6.5a3.5 3.5 0 1 0 0 7H10" />
      <path d="M10.5 3.5 13 6l-2.5 2.5" />
    </svg>
  )
}

function PowerIcon() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
      <path d="M8 2.2v5.2" />
      <path d="M4.6 4.4a5.2 5.2 0 1 0 6.8 0" />
    </svg>
  )
}

function FlipIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12.8 8a4.8 4.8 0 1 1-1.3-3.3" />
      <path d="M12.8 2.6v2.8H10" />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.8 4.5h10.4" />
      <path d="M6 4.5V3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5" />
      <path d="M4.2 4.5l.7 8.4a1.2 1.2 0 0 0 1.2 1.1h3.8a1.2 1.2 0 0 0 1.2-1.1l.7-8.4" />
    </svg>
  )
}

const ARROW_DIRECTIONS: Readonly<Record<string, Direction>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

/**
 * Interactive top-down circuit bench over the blurred room: wire the robot's five circuits
 * on a 30-column breadboard, measure with the multimeter, and diagnose live faults.
 */
export function CircuitView({ bottom, onGo, onClose }: {
  /** Pixels the HUD takes at the bottom. */
  bottom: number
  onGo: (id: InteractiveId) => void
  onClose: () => void
}) {
  const { lang } = useVision()
  const { robot } = useSyncExternalStore(watchRobotData, getRobotData)
  const reducedMotion = useSyncExternalStore(watchReducedMotion, getReducedMotion)
  const [state, dispatch] = useReducer(play, undefined, () => start(getBenchSave()))
  const [pointer, setPointer] = useState<Coord | null>(null)
  const [hoveredPoint, setHoveredPoint] = useState<Point | null>(null)
  const [driverGhost, setDriverGhost] = useState<Hole | null>(null)
  const [svgFocused, setSvgFocused] = useState(false)

  const pageRef = useRef<HTMLElement>(null)
  const stateRef = useRef<BenchGameState>(state)
  const savedRef = useRef<{ bench: Bench; passed: readonly CircuitId[] } | null>(null)
  const dragRef = useRef<{ point: Point; startedWire: boolean } | null>(null)

  useLayoutEffect(() => {
    stateRef.current = state
  })

  // As a dialog does: the keyboard moves into the bench and returns where it was on close.
  useEffect(() => {
    const before = document.activeElement
    pageRef.current?.focus({ preventScroll: true })
    return () => {
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [])

  // Persist bench edits and passed circuits, and follow changes from other tabs.
  useEffect(() => {
    if (savedRef.current === null) {
      savedRef.current = { bench: state.bench, passed: state.passed }
      return
    }
    if (savedRef.current.bench === state.bench && savedRef.current.passed === state.passed) return
    savedRef.current = { bench: state.bench, passed: state.passed }
    saveBenchSave({ bench: state.bench, passed: state.passed })
  }, [state.bench, state.passed])

  useEffect(() => watchBenchSave(() => {
    const next = getBenchSave()
    if (savedRef.current && savedRef.current.bench === next.bench && savedRef.current.passed === next.passed) return
    savedRef.current = { bench: next.bench, passed: next.passed }
    dispatch({ type: 'sync-saved', saved: next })
  }), [])

  // Advance step-by-step test playback at 800 ms per step, or hold straight away under reduced motion.
  useEffect(() => {
    if (!state.power || !state.playing) return
    const id = window.setTimeout(() => dispatch({ type: 'step-tick' }), reducedMotion ? 0 : STEP_MS)
    return () => window.clearTimeout(id)
  }, [state.power, state.playing, state.stepIndex, reducedMotion])

  // Capture-phase keyboard handler: first Escape puts down what is in hand before VisionRoom's bubble listener closes the view.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const cur = stateRef.current
      if (event.key === 'Escape') {
        if (hasInHand(cur)) {
          event.preventDefault()
          event.stopImmediatePropagation()
          dispatch({ type: 'escape' })
        }
        return
      }

      if ((event.ctrlKey || event.metaKey) && !event.altKey) {
        const lower = event.key.toLowerCase()
        if (lower === 'z') {
          event.preventDefault()
          event.stopImmediatePropagation()
          dispatch({ type: event.shiftKey ? 'redo' : 'undo' })
          return
        }
        if (lower === 'y' && !event.shiftKey) {
          event.preventDefault()
          event.stopImmediatePropagation()
          dispatch({ type: 'redo' })
          return
        }
      }

      if (event.ctrlKey || event.metaKey || event.altKey) return

      if ((event.key === 'Delete' || event.key === 'Backspace') && cur.selectedId !== null) {
        event.preventDefault()
        event.stopImmediatePropagation()
        dispatch({ type: 'remove' })
        return
      }

      if ((event.key === 'r' || event.key === 'R') && (cur.tool === 'driver' || cur.tool === 'led' || cur.tool === 'cap470')) {
        event.preventDefault()
        event.stopImmediatePropagation()
        dispatch({ type: 'turn' })
      }
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  const circuit = getCircuit(state.circuitId)
  const solution = displaySolution(state)
  const reading = meterReading(state)
  const secondHoles = useMemo(() => validSecondHoles(state), [state])
  const symptoms = useMemo(
    () => (state.run ? orderedSymptoms(state.run.symptoms) : []),
    [state.run],
  )
  const nextId = nextCircuitId(state.circuitId)
  const allPassed = CIRCUIT_IDS.every(id => state.passed.includes(id))
  const hintsRevealed = state.hintsShown[state.circuitId]

  // Keyboard cursor acts as the driver ghost anchor when focused on row e.
  const kbdDriverAnchor = useMemo<Hole | null>(() => {
    if (!svgFocused || state.tool !== 'driver' || !isHole(state.cursor)) return null
    const parsed = parseHole(state.cursor)
    if (!parsed || parsed.row !== 'e' || parsed.col > 28) return null
    return state.cursor
  }, [svgFocused, state.tool, state.cursor])

  const activeDriverGhost = driverGhost ?? kbdDriverAnchor

  // Light up the internal strip or rail of whichever point is hovered, keyboard-focused, or anchored.
  const litPoints = useMemo<ReadonlySet<Point>>(() => {
    const out = new Set<Point>()
    const focusPoint = hoveredPoint ?? (svgFocused ? state.cursor : null)
    if (focusPoint) {
      for (const p of bareNodePoints(focusPoint)) out.add(p)
    }
    if (state.pendingFrom) {
      for (const p of bareNodePoints(state.pendingFrom)) out.add(p)
    }
    return out
  }, [hoveredPoint, svgFocused, state.cursor, state.pendingFrom])

  const cursorAnnouncement = useMemo(() => {
    const owner = ownerAtPoint(state.bench, state.cursor)
    return describeCursorStatus(state.cursor, owner, state.bench, lang)
  }, [state.bench, state.cursor, lang])

  const handleSvgPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const coord = svgCoord(event.currentTarget, event.clientX, event.clientY)
    if (!coord) return
    setPointer(coord)
    if (state.tool === 'driver') {
      const anchor = driverAnchorNear(coord.x, coord.y)
      setDriverGhost(anchor)
      setHoveredPoint(anchor)
    } else {
      setDriverGhost(null)
      setHoveredPoint(nearestPoint(coord.x, coord.y, 15))
    }
  }

  const handleSvgPointerLeave = () => {
    setPointer(null)
    setHoveredPoint(null)
    setDriverGhost(null)
  }

  const handleSvgPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return
    const coord = svgCoord(event.currentTarget, event.clientX, event.clientY)
    if (!coord) return

    if (state.tool === 'driver') {
      const anchor = driverAnchorNear(coord.x, coord.y)
      if (anchor) {
        dispatch({ type: 'press-point', point: anchor })
        return
      }
      const fallback = nearestPoint(coord.x, coord.y, 15)
      if (fallback) dispatch({ type: 'press-point', point: fallback })
      return
    }

    // A free hole under a wire or a part can still be used, as on a real board: only a press beside it takes the item.
    const item = event.target instanceof Element ? event.target.closest('[data-item]')?.getAttribute('data-item') : null
    const under = nearestPoint(coord.x, coord.y, 8.5)
    if (item && (under === null || ownerAtPoint(state.bench, under) !== null)) {
      dispatch({ type: 'select', id: item })
      return
    }

    const hit = nearestPoint(coord.x, coord.y, 15)
    if (!hit) {
      if (state.selectedId !== null && !state.power) {
        dispatch({ type: 'select', id: null })
      } else if (state.tool === 'hand' && state.pendingFrom !== null) {
        dispatch({ type: 'escape' })
      }
      return
    }

    const startedWire = !state.power
      && state.tool === 'hand'
      && state.pendingFrom === null
      && ownerAtPoint(state.bench, hit) === null

    dragRef.current = { point: hit, startedWire }
    if (startedWire && typeof event.currentTarget.setPointerCapture === 'function') {
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // Synthetic pointer events in tests may not have an active pointer id.
      }
    }
    dispatch({ type: 'press-point', point: hit })
  }

  const handleSvgPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const down = dragRef.current
    dragRef.current = null
    if (!down || !down.startedWire) return
    const coord = svgCoord(event.currentTarget, event.clientX, event.clientY)
    if (!coord) return
    const hit = nearestPoint(coord.x, coord.y, 16)
    if (hit && hit !== down.point) {
      dispatch({ type: 'press-point', point: hit })
    }
  }

  const handleSvgKeyDown = (event: ReactKeyboardEvent<SVGSVGElement>) => {
    const dir = ARROW_DIRECTIONS[event.key]
    if (dir) {
      event.preventDefault()
      dispatch({ type: 'move-cursor', direction: dir })
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      dispatch({ type: 'press-point', point: state.cursor })
    }
  }

  // Contextual helper line for whatever is currently in hand.
  const handGuidance = state.message
    ? MESSAGES[state.message][lang]
    : state.tool === 'probe-red'
      ? UI_WORDS.probePromptRed[lang]
      : state.tool === 'probe-black'
        ? UI_WORDS.probePromptBlack[lang]
        : state.tool === 'driver' || isTwoLeadTool(state.tool)
          ? leadPrompt(state.tool, state.pendingFrom !== null, state.turned, lang)
          : state.pendingFrom !== null
            ? UI_WORDS.wiringPrompt[lang]
            : state.selectedId !== null
              ? UI_WORDS.selectedPrompt[lang]
              : null

  const canRotate = !state.power && (state.tool === 'driver' || state.tool === 'led' || state.tool === 'cap470')
  const showSteps = state.power && state.heldSteps.length > 0

  const swapButtons = state.bench.dead.length > 0 ? (
    <div className="cb-swaps">
      {state.bench.dead.map(item => {
        const target = item.kind === 'part' ? item.id : item.pin
        return (
          <button
            key={target}
            type="button"
            className="popup-btn cb-swap-btn"
            onClick={() => dispatch({ type: 'replace-dead', target })}
          >
            <Wrench size={12} strokeWidth={2} aria-hidden="true" />
            <span>{describeDeadSwap(item, lang)}</span>
          </button>
        )
      })}
    </div>
  ) : null

  return (
    <>
      <PopupPip object="pcb-bench" lang={lang} />
      <PopupClose onClose={onClose} />
      <section
        ref={pageRef}
        className="circuit"
        style={{ bottom: Math.max(bottom + 8, 86) }}
        tabIndex={-1}
        aria-labelledby="circuit-view-title"
      >
        <div className="cb-main">
          {/* ── Top-down bench mat and SVG workbench ─────────────────────────── */}
          <div className="cb-stage">
            <svg
              viewBox={`0 0 ${BENCH_WIDTH} ${BENCH_HEIGHT}`}
              preserveAspectRatio="xMidYMid meet"
              className={`cb-svg${state.tool === 'probe-red' || state.tool === 'probe-black' ? ' is-probing' : ''}`}
              role="application"
              tabIndex={0}
              aria-label={UI_WORDS.benchAria[lang]}
              aria-describedby="cb-live-point"
              onFocus={() => setSvgFocused(true)}
              onBlur={() => setSvgFocused(false)}
              onPointerMove={handleSvgPointerMove}
              onPointerLeave={handleSvgPointerLeave}
              onPointerDown={handleSvgPointerDown}
              onPointerUp={handleSvgPointerUp}
              onPointerCancel={() => { dragRef.current = null }}
              onKeyDown={handleSvgKeyDown}
            >
              {/* Subtle ESD bench mat grid and perimeter ruler */}
              <defs>
                <pattern id="cb-mat-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgb(180 198 186 / 0.055)" strokeWidth="1" />
                </pattern>
              </defs>
              <rect x="0" y="0" width={BENCH_WIDTH} height={BENCH_HEIGHT} fill="#161b18" />
              <rect x="0" y="0" width={BENCH_WIDTH} height={BENCH_HEIGHT} fill="url(#cb-mat-grid)" />
              <rect x="8" y="8" width={BENCH_WIDTH - 16} height={BENCH_HEIGHT - 16} rx="8" fill="none" stroke="rgb(180 198 186 / 0.1)" strokeWidth="1" />

              <Devices
                lang={lang}
                bench={state.bench}
                power={state.power}
                solution={solution}
                litPoints={litPoints}
                hoveredPoint={hoveredPoint}
                pendingFrom={state.pendingFrom}
                reducedMotion={reducedMotion}
              />

              <Breadboard
                lang={lang}
                bench={state.bench}
                power={state.power}
                playing={state.playing}
                solution={solution}
                run={state.run}
                tool={state.tool}
                wireColour={state.wireColour}
                turned={state.turned}
                pendingFrom={state.pendingFrom}
                selectedId={state.selectedId}
                cursor={state.cursor}
                svgFocused={svgFocused}
                hoveredPoint={hoveredPoint}
                pointer={pointer}
                driverGhostAnchor={activeDriverGhost}
                litPoints={litPoints}
                secondHoles={secondHoles}
                probes={state.probes}
                reducedMotion={reducedMotion}
              />
            </svg>

            <p id="cb-live-point" className="sr-only" aria-live="polite">
              {cursorAnnouncement}
            </p>
          </div>

          {/* ── Narrow side column: 5 circuits and active circuit card ────────── */}
          <aside className="cb-side">
            <header className="cb-side-head">
              <h2 id="circuit-view-title">{UI_WORDS.benchTitle[lang]}</h2>
            </header>

            <nav className="cb-circuits" aria-label={UI_WORDS.circuitsLabel[lang]}>
              {CIRCUITS.map((spec, idx) => {
                const isDone = state.passed.includes(spec.id)
                const isCurrent = spec.id === state.circuitId
                const unlocked = isCircuitUnlocked(state.passed, spec.id)
                return (
                  <button
                    key={spec.id}
                    type="button"
                    className={`cb-circuit-tab${isCurrent ? ' is-current' : ''}${isDone ? ' is-passed' : ''}`}
                    aria-current={isCurrent ? 'step' : undefined}
                    disabled={!unlocked}
                    onClick={() => dispatch({ type: 'select-circuit', circuitId: spec.id })}
                  >
                    <span className="cb-circuit-mark" aria-hidden="true">
                      {isDone ? (
                        <Check size={11} strokeWidth={3} />
                      ) : unlocked ? (
                        idx + 1
                      ) : (
                        <Lock size={10} strokeWidth={2.2} />
                      )}
                    </span>
                    <span className="cb-circuit-name">{spec.name[lang]}</span>
                  </button>
                )
              })}
            </nav>

            <div className="cb-card">
              <div className="cb-section">
                <h3>{UI_WORDS.goal[lang]}</h3>
                <p className="cb-goal">{circuit.goal[lang]}</p>
              </div>

              <div className="cb-section">
                <h3>{UI_WORDS.pinMap[lang]}</h3>
                <dl className="cb-pinmap">
                  {circuit.pinMap.map(entry => (
                    <div key={entry.pin}>
                      <dt>{printedTerminal(entry.pin)}</dt>
                      <dd>{entry.role[lang]}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="cb-section cb-hints">
                <div className="cb-hints-head">
                  <h3>{UI_WORDS.hints[lang]}</h3>
                  {hintsRevealed < 3 && (
                    <button
                      type="button"
                      className="popup-btn cb-hint-btn"
                      onClick={() => dispatch({ type: 'reveal-hint' })}
                    >
                      {UI_WORDS.askHint[lang]} ({hintsRevealed + 1}/3)
                    </button>
                  )}
                </div>
                {hintsRevealed > 0 && (
                  <ol className="cb-hint-list">
                    {circuit.hints.slice(0, hintsRevealed).map((hint, i) => (
                      <li key={i}>{hint[lang]}</li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </aside>
        </div>

        {/* ── Bottom control row: parts tray, wires, meter, edit, power ──────── */}
        <div className="cb-dock">
          <div className="cb-group cb-parts" role="group" aria-label={UI_WORDS.parts[lang]}>
            {PART_KINDS.map(kind => (
              <button
                key={kind}
                type="button"
                className="popup-btn cb-part-btn"
                aria-pressed={state.tool === kind}
                title={PART_META[kind].name[lang]}
                onClick={() => dispatch({ type: 'pick-tool', tool: kind })}
              >
                <PartTrayIcon kind={kind} />
                <span>{PART_META[kind].short[lang]}</span>
              </button>
            ))}
            {canRotate && (
              <button
                type="button"
                className="popup-btn cb-flip-btn"
                title="R"
                onClick={() => dispatch({ type: 'turn' })}
              >
                <FlipIcon />
                <span>{UI_WORDS.rotate[lang]}</span>
              </button>
            )}
          </div>

          <span className="cb-divider" aria-hidden="true" />

          <div className="cb-group cb-colours" role="group" aria-label={UI_WORDS.wires[lang]}>
            {WIRE_COLOURS.map(colour => {
              const info = WIRE_STYLES[colour]
              const active = state.wireColour === colour
              return (
                <button
                  key={colour}
                  type="button"
                  className={`cb-swatch${active ? ' is-active' : ''}`}
                  aria-pressed={active}
                  aria-label={`${UI_WORDS.wires[lang]}: ${info.name[lang]}`}
                  title={info.name[lang]}
                  onClick={() => dispatch({ type: 'wire-colour', colour })}
                >
                  <i
                    style={{
                      background: info.stroke,
                      color: colour === 'white' || colour === 'yellow' ? '#181612' : '#f7f3ea',
                    }}
                    aria-hidden="true"
                  >
                    {active && <Check size={10} strokeWidth={3} />}
                  </i>
                </button>
              )
            })}
          </div>

          <span className="cb-divider" aria-hidden="true" />

          <Meter
            lang={lang}
            reading={reading}
            tool={state.tool}
            probes={state.probes}
            onPickProbe={probe => dispatch({ type: 'pick-tool', tool: probe })}
            onClearProbes={() => dispatch({ type: 'clear-probes' })}
          />

          <span className="cb-divider" aria-hidden="true" />

          <div className="cb-group cb-edit">
            <button
              type="button"
              className="popup-btn is-icon"
              disabled={state.power || state.past.length === 0}
              title={`${UI_WORDS.undo[lang]} (Ctrl+Z)`}
              aria-label={UI_WORDS.undo[lang]}
              onClick={() => dispatch({ type: 'undo' })}
            >
              <RotateCcw size={14} strokeWidth={1.8} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="popup-btn is-icon"
              disabled={state.power || state.future.length === 0}
              title={`${UI_WORDS.redo[lang]} (Ctrl+Shift+Z)`}
              aria-label={UI_WORDS.redo[lang]}
              onClick={() => dispatch({ type: 'redo' })}
            >
              <RedoIcon />
            </button>
            {state.selectedId && !state.power && (
              <button
                type="button"
                className="popup-btn cb-remove-btn"
                title="Delete"
                onClick={() => dispatch({ type: 'remove' })}
              >
                <TrashIcon />
                <span>{UI_WORDS.remove[lang]}</span>
              </button>
            )}
          </div>

          <span className="cb-divider" aria-hidden="true" />

          <div className="cb-group cb-power-group">
            {showSteps && (
              <div className="cb-steps" role="group" aria-label={UI_WORDS.steps[lang]}>
                {circuit.program.map((step, index) => (
                  <button
                    key={step.id}
                    type="button"
                    className="popup-btn cb-step-btn"
                    aria-pressed={state.stepIndex === index}
                    onClick={() => dispatch({ type: 'hold-step', index })}
                  >
                    {step.label[lang]}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              className={`cb-power-btn${state.power ? ' is-on' : ''}`}
              aria-pressed={state.power}
              onClick={() => dispatch({ type: 'toggle-power' })}
            >
              <PowerIcon />
              <span>{state.power ? UI_WORDS.powerOn[lang] : UI_WORDS.powerOff[lang]}</span>
            </button>
          </div>
        </div>

        {/* ── Bench log: symptoms, swap buttons, passed lesson, hand status ──── */}
        <div className="cb-log" role="status" aria-live="polite">
          {handGuidance && (
            <p className={`cb-log-msg${state.message ? ' is-warn' : ''}`}>{handGuidance}</p>
          )}

          {state.run ? (
            state.run.passed ? (
              <div className="cb-log-pass">
                <span className="cb-pass-badge">
                  <Check size={12} strokeWidth={3} aria-hidden="true" />
                  {UI_WORDS.passed[lang]}
                </span>
                <p className="cb-lesson">
                  {nextId ? circuit.lesson[lang] : `${circuit.lesson[lang]} ${UI_WORDS.allPassed[lang]}`}
                </p>
                {swapButtons}
                {robot && (robot.brain || allPassed) && (
                  <button
                    type="button"
                    className="popup-btn cb-robot-btn"
                    onClick={() => onGo('my-robot')}
                  >
                    <span>{robot.brain ? seeOnRobotLabel(robot.name, lang) : fitBrainOnRobotLabel(robot.name, lang)}</span>
                  </button>
                )}
                {nextId && (
                  <button
                    type="button"
                    className="object-view-action cb-next-btn"
                    onClick={() => dispatch({ type: 'select-circuit', circuitId: nextId })}
                  >
                    <span>{UI_WORDS.nextCircuit[lang]}</span>
                    <ArrowRight size={14} strokeWidth={1.9} aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : (
              <div className="cb-log-faults">
                <ul className="cb-symptoms">
                  {symptoms.map((symptom, idx) => (
                    <li key={`${symptom.id}-${idx}`}>{describeSymptom(symptom, lang)}</li>
                  ))}
                </ul>
                {swapButtons}
              </div>
            )
          ) : swapButtons ? (
            <div className="cb-log-faults">
              <p className="cb-lesson">{UI_WORDS.readyPrompt[lang]}</p>
              {swapButtons}
            </div>
          ) : !handGuidance ? (
            <div className="cb-log-idle">
              <p>{UI_WORDS.readyPrompt[lang]}</p>
              <span className="cb-kbd-help">{UI_WORDS.keyboardHint[lang]}</span>
            </div>
          ) : null}
        </div>
      </section>
    </>
  )
}
