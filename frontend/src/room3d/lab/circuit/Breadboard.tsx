import type { Lang } from '../../../shared/i18n'
import {
  ALL_HOLES,
  BOT_ROWS,
  COLUMNS,
  isResistorKind,
  legsOf,
  parseHole,
  TOP_ROWS,
  type Hole,
  type PartKind,
  type Point,
  type ResistorKind,
} from '../../../shared/circuit/board'
import { isPartDead, occupiedPoints, type Bench, type Placed, type Wire, type WireColour } from '../../../shared/circuit/bench'
import type { PartReading, Solution } from '../../../shared/circuit/solve'
import type { RunResult } from '../../../shared/circuit/run'
import { isProbeTool, isTwoLeadTool, type Tool } from './benchGame'
import {
  bareNodePoints,
  BOARD_RECT,
  COL_START,
  COL_STEP,
  colX,
  pointAt,
  ROW_Y,
  wirePath,
  type Coord,
} from './layout'
import { RESISTOR_BANDS, RESISTOR_SHORT, UI_WORDS, WIRE_STYLES } from './words'

/*
 * Top-down cream MB-102 breadboard, internal copper strip/rail lighting, placed components
 * (4-band resistors, glowing/charred LED, polarised 470 uF cap, 6-pin motor driver), curved
 * jumper wires, pointer-following previews, multimeter probes, and keyboard focus cursor.
 */

const COL_NUMBERS = [1, 5, 10, 15, 20, 25, 30] as const
const MAIN_ROW_LIST = [...TOP_ROWS, ...BOT_ROWS] as const

export interface BreadboardProps {
  lang: Lang
  bench: Bench
  power: boolean
  playing: boolean
  solution: Solution | null
  run: RunResult | null
  tool: Tool
  wireColour: WireColour
  turned: boolean
  pendingFrom: Point | null
  selectedId: string | null
  cursor: Point
  svgFocused: boolean
  hoveredPoint: Point | null
  pointer: Coord | null
  driverGhostAnchor: Hole | null
  litPoints: ReadonlySet<Point>
  secondHoles: ReadonlySet<Hole> | null
  probes: { red: Point | null; black: Point | null }
  reducedMotion: boolean
  guideFrom?: Point | null
  guideTo?: Point | null
  guideDriverAnchor?: Hole | null
  guideDimming?: boolean
  wrongWireId?: string | null
  wrongPartId?: string | null
}

function internalStrips(litPoints: ReadonlySet<Point>): { x: number; y: number; w: number; h: number; key: string }[] {
  const strips: { x: number; y: number; w: number; h: number; key: string }[] = []
  const seen = new Set<string>()
  for (const point of litPoints) {
    const hole = parseHole(point)
    if (!hole) continue
    if (hole.row === 't+' || hole.row === 't-' || hole.row === 'b+' || hole.row === 'b-') {
      const key = `rail:${hole.row}`
      if (seen.has(key)) continue
      seen.add(key)
      strips.push({
        key,
        x: COL_START - 8,
        y: ROW_Y[hole.row] - 8,
        w: (COLUMNS - 1) * COL_STEP + 16,
        h: 16,
      })
    } else {
      const isTop = (TOP_ROWS as readonly string[]).includes(hole.row)
      const key = `${isTop ? 'top' : 'bot'}:${hole.col}`
      if (seen.has(key)) continue
      seen.add(key)
      const topY = isTop ? ROW_Y.a : ROW_Y.f
      const botY = isTop ? ROW_Y.e : ROW_Y.j
      strips.push({
        key,
        x: colX(hole.col) - 8,
        y: topY - 8,
        w: 16,
        h: botY - topY + 16,
      })
    }
  }
  return strips
}

function ResistorGraphic({
  kind,
  a,
  b,
  ghost = false,
}: {
  kind: ResistorKind
  a: Coord
  b: Coord
  ghost?: boolean
}) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const dist = Math.hypot(dx, dy)
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI
  const midX = (a.x + b.x) / 2
  const midY = (a.y + b.y) / 2
  const bodyLen = Math.min(34, Math.max(18, dist - 8))
  const bands = RESISTOR_BANDS[kind]
  const bandPositions = [-0.3, -0.1, 0.1, 0.3]

  return (
    <g opacity={ghost ? 0.72 : 1}>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#bfc5cc" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx={a.x} cy={a.y} r="2.6" fill="#d8dde2" />
      <circle cx={b.x} cy={b.y} r="2.6" fill="#d8dde2" />
      <g transform={`translate(${midX}, ${midY}) rotate(${angle})`}>
        <rect
          x={-bodyLen / 2}
          y="-5.5"
          width={bodyLen}
          height="11"
          rx="4.2"
          fill="#d9c091"
          stroke="#7d6a49"
          strokeWidth="1"
        />
        {bandPositions.map((pos, i) => (
          <rect
            key={i}
            x={pos * bodyLen - 1.5}
            y="-5.2"
            width="3"
            height="10.4"
            fill={bands[i]}
          />
        ))}
        <line
          x1={-bodyLen / 2 + 3}
          y1="-2.8"
          x2={bodyLen / 2 - 3}
          y2="-2.8"
          stroke="#fff6e3"
          strokeWidth="1.2"
          opacity="0.45"
          strokeLinecap="round"
        />
      </g>
      {/* Keep the value upright so it is always readable regardless of orientation */}
      <g transform={`translate(${midX}, ${midY - 12})`} pointerEvents="none">
        <rect x="-15" y="-7.5" width="30" height="12.5" rx="3" fill="rgb(24 21 17 / 0.84)" />
        <text y="1.5" textAnchor="middle" className="cb-part-tag">{RESISTOR_SHORT[kind]}</text>
      </g>
    </g>
  )
}

function LedGraphic({
  anode,
  cathode,
  reading,
  dead,
  justDied,
  reducedMotion,
  lang,
  ghost = false,
}: {
  anode: Coord
  cathode: Coord
  reading?: PartReading
  dead: boolean
  justDied: boolean
  reducedMotion: boolean
  lang: Lang
  ghost?: boolean
}) {
  const midX = (anode.x + cathode.x) / 2
  const midY = (anode.y + cathode.y) / 2
  const angle = (Math.atan2(cathode.y - anode.y, cathode.x - anode.x) * 180) / Math.PI
  const amps = !dead && !ghost ? (reading?.amps ?? 0) : 0
  const lit = amps >= 0.001
  const brightness = lit ? Math.min(1, Math.max(0.28, amps / 0.014)) : 0

  return (
    <g opacity={ghost ? 0.72 : 1}>
      <line x1={anode.x} y1={anode.y} x2={midX} y2={midY} stroke="#d4d8dc" strokeWidth="2.4" strokeLinecap="round" />
      <line x1={cathode.x} y1={cathode.y} x2={midX} y2={midY} stroke="#aeb4bc" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx={anode.x} cy={anode.y} r="2.7" fill="#dfe4e8" />
      <circle cx={cathode.x} cy={cathode.y} r="2.5" fill="#b7bdc4" />

      {/* Glow ONLY when the LED is actually conducting */}
      {lit && (
        <circle
          cx={midX}
          cy={midY}
          r={13 + brightness * 12}
          fill="#ff4e33"
          opacity={0.16 + brightness * 0.34}
          pointerEvents="none"
        />
      )}

      <g transform={`translate(${midX}, ${midY}) rotate(${angle})`}>
        {/* Flat cathode rim at +x side */}
        <path
          d="M -10.5 0 A 10.5 10.5 0 1 1 8.4 6.3 L 8.4 -6.3 A 10.5 10.5 0 0 1 -10.5 0 Z"
          fill={dead ? '#2b2422' : lit ? '#f03e2c' : '#852522'}
          stroke={dead ? '#5e4c44' : lit ? '#ff9985' : '#4a1412'}
          strokeWidth="1.2"
        />
        {!dead && (
          <circle
            cx="-1.5"
            cy="-1.5"
            r={lit ? 5.5 : 4.2}
            fill={lit ? '#ffccb8' : '#b83c36'}
            opacity={lit ? 0.45 + brightness * 0.5 : 0.45}
          />
        )}
        {dead && (
          <path d="M -5 -4 L 0 1 L 4 -3 M -3 4 L 2 0 L 5 5" stroke="#141110" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        )}
      </g>

      {/* Clear polarity marker (+) on anode side */}
      <text
        x={anode.x + (anode.x - midX) * 0.38}
        y={anode.y + (anode.y - midY) * 0.38 + 3}
        textAnchor="middle"
        className="cb-pol-plus"
        pointerEvents="none"
      >
        +
      </text>

      {justDied && !reducedMotion && (
        <g transform={`translate(${midX}, ${midY})`} pointerEvents="none">
          <g className="cb-smoke">
            <circle cx="-4" cy="-6" r="6" fill="#9a958e" opacity="0.65" />
            <circle cx="5" cy="-11" r="8" fill="#827d77" opacity="0.52" />
            <circle cx="0" cy="-18" r="10" fill="#6f6a64" opacity="0.38" />
          </g>
        </g>
      )}

      {dead && (
        <g transform={`translate(${midX}, ${midY - 17})`} pointerEvents="none">
          <rect x="-20" y="-7.5" width="40" height="12.5" rx="3" fill="#3a1b16" stroke="#d95c45" strokeWidth="0.9" />
          <text y="1.5" textAnchor="middle" className="cb-part-dead">{UI_WORDS.burnt[lang]}</text>
        </g>
      )}
    </g>
  )
}

function CapacitorGraphic({
  plus,
  minus,
  dead,
  justDied,
  reducedMotion,
  lang,
  ghost = false,
}: {
  plus: Coord
  minus: Coord
  dead: boolean
  justDied: boolean
  reducedMotion: boolean
  lang: Lang
  ghost?: boolean
}) {
  const midX = (plus.x + minus.x) / 2
  const midY = (plus.y + minus.y) / 2
  const angle = (Math.atan2(minus.y - plus.y, minus.x - plus.x) * 180) / Math.PI

  return (
    <g opacity={ghost ? 0.72 : 1}>
      <line x1={plus.x} y1={plus.y} x2={midX} y2={midY} stroke="#d4d8dc" strokeWidth="2.4" strokeLinecap="round" />
      <line x1={minus.x} y1={minus.y} x2={midX} y2={midY} stroke="#adb3ba" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx={plus.x} cy={plus.y} r="2.7" fill="#dfe4e8" />
      <circle cx={minus.x} cy={minus.y} r="2.7" fill="#b7bdc4" />

      <g transform={`translate(${midX}, ${midY}) rotate(${angle})`}>
        {/* Navy electrolytic sleeve */}
        <circle r="13" fill={dead ? '#2b2421' : '#1b2b3d'} stroke={dead ? '#c85b42' : '#4a6482'} strokeWidth="1.4" />
        {/* Silver polarity stripe along cathode (+x) edge */}
        <path d="M 7.5 -10.4 A 12.8 12.8 0 0 1 7.5 10.4 L 5 8.5 L 5 -8.5 Z" fill="#c7ced6" />
        {/* Aluminum scored vent top */}
        <circle r="8.4" fill={dead ? '#4d413b' : '#b7bec6'} stroke="#666d75" strokeWidth="0.9" />
        {dead ? (
          <path d="M -5 -5 L 5 5 M 5 -5 L -5 5" stroke="#1a1412" strokeWidth="2.1" strokeLinecap="round" />
        ) : (
          <path d="M -5 0 L 5 0 M 0 -5 L 0 5" stroke="#7d858e" strokeWidth="1" />
        )}
      </g>

      {/* Clear + and - polarity markings */}
      <text
        x={plus.x + (plus.x - midX) * 0.45}
        y={plus.y + (plus.y - midY) * 0.45 + 3}
        textAnchor="middle"
        className="cb-pol-plus"
        pointerEvents="none"
      >
        +
      </text>
      <text
        x={minus.x + (minus.x - midX) * 0.45}
        y={minus.y + (minus.y - midY) * 0.45 + 3}
        textAnchor="middle"
        className="cb-pol-minus"
        pointerEvents="none"
      >
        −
      </text>

      {justDied && !reducedMotion && (
        <g transform={`translate(${midX}, ${midY})`} pointerEvents="none">
          <g className="cb-smoke">
            <circle cx="-5" cy="-7" r="7" fill="#9a958e" opacity="0.68" />
            <circle cx="5" cy="-13" r="9" fill="#827d77" opacity="0.54" />
            <circle cx="0" cy="-21" r="11" fill="#6f6a64" opacity="0.4" />
          </g>
        </g>
      )}

      {dead ? (
        <g transform={`translate(${midX}, ${midY - 19})`} pointerEvents="none">
          <rect x="-22" y="-7.5" width="44" height="12.5" rx="3" fill="#3a1b16" stroke="#d95c45" strokeWidth="0.9" />
          <text y="1.5" textAnchor="middle" className="cb-part-dead">{UI_WORDS.vented[lang]}</text>
        </g>
      ) : (
        <g transform={`translate(${midX}, ${midY + 21})`} pointerEvents="none">
          <rect x="-17" y="-7.5" width="34" height="12" rx="3" fill="rgb(24 21 17 / 0.82)" />
          <text y="1.2" textAnchor="middle" className="cb-part-tag">470µF</text>
        </g>
      )}
    </g>
  )
}

function DriverGraphic({
  legs,
  turned,
  powered,
  ghost = false,
  valid = true,
}: {
  legs: Readonly<Record<string, Hole>>
  turned: boolean
  powered: boolean
  ghost?: boolean
  valid?: boolean
}) {
  const pts = Object.entries(legs).map(([name, hole]) => ({ name, ...pointAt(hole) }))
  const minX = Math.min(...pts.map(p => p.x))
  const maxX = Math.max(...pts.map(p => p.x))
  const minY = Math.min(...pts.map(p => p.y))
  const maxY = Math.max(...pts.map(p => p.y))
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  const bodyX = minX - 9
  const bodyW = maxX - minX + 18
  const bodyY = minY + 5
  const bodyH = maxY - minY - 10
  const stroke = ghost ? (valid ? '#84d896' : '#e0634e') : '#4a4f57'

  return (
    <g opacity={ghost ? 0.72 : 1}>
      {/* Six silver DIP pins reaching cleanly into rows e and f */}
      {pts.map(pin => (
        <rect
          key={pin.name}
          x={pin.x - 2.6}
          y={pin.y < cy ? pin.y - 3 : pin.y - 8}
          width="5.2"
          height="11"
          rx="1"
          fill="#c3c8ce"
        />
      ))}
      <rect x={bodyX} y={bodyY} width={bodyW} height={bodyH} rx="4" fill="#1b1e22" stroke={stroke} strokeWidth={ghost ? 1.8 : 1.3} />
      {/* Orientation notch: left when un-turned, right when turned 180 deg */}
      {turned ? (
        <path d={`M ${bodyX + bodyW} ${cy - 5} A 5 5 0 0 0 ${bodyX + bodyW} ${cy + 5}`} fill="#32373e" />
      ) : (
        <path d={`M ${bodyX} ${cy - 5} A 5 5 0 0 1 ${bodyX} ${cy + 5}`} fill="#32373e" />
      )}
      <text x={cx} y={cy + 3} textAnchor="middle" className="cb-ic-tiny">DRV</text>
      {powered && !ghost && <circle cx={cx + 18} cy={cy} r="2.6" fill="#4ae078" />}

      {pts.map(pin => (
        <text
          key={pin.name}
          x={pin.x}
          y={pin.y < cy ? bodyY + 10.5 : bodyY + bodyH - 3.5}
          textAnchor="middle"
          className="cb-drv-pin"
        >
          {pin.name}
        </text>
      ))}
    </g>
  )
}

function ProbeGraphic({
  at,
  colour,
  ghost = false,
}: {
  at: Coord
  colour: 'red' | 'black'
  ghost?: boolean
}) {
  const isRed = colour === 'red'
  const angle = isRed ? -42 : 42
  return (
    <g transform={`translate(${at.x}, ${at.y}) rotate(${angle})`} opacity={ghost ? 0.7 : 1} pointerEvents="none">
      {/* Contact ring right on the probed point */}
      <circle r="5.5" fill="none" stroke={isRed ? '#e55449' : '#c6ccd4'} strokeWidth="1.8" />
      {/* Stainless needle tip */}
      <line x1="0" y1="0" x2="0" y2="-16" stroke="#d9dfe6" strokeWidth="2.2" strokeLinecap="round" />
      {/* Insulated handle */}
      <path
        d="M -3.5 -16 L -5.5 -52 Q 0 -57 5.5 -52 L 3.5 -16 Z"
        fill={isRed ? '#c83b32' : '#25292f'}
        stroke={isRed ? '#f08b82' : '#858e99'}
        strokeWidth="1.3"
      />
      <text x="0" y="-34" textAnchor="middle" className="cb-probe-mark">
        {isRed ? '+' : '−'}
      </text>
    </g>
  )
}

function GuideArrow({ from, to, reducedMotion }: { from: Coord; to: Coord; reducedMotion: boolean }) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const dist = Math.hypot(dx, dy)
  if (dist < 4) return null

  const mx = (from.x + to.x) / 2
  const my = (from.y + to.y) / 2
  let nx = -dy / dist
  let ny = dx / dist
  if (Math.abs(dx) < 12) {
    if (nx * (mx >= BOARD_RECT.x + BOARD_RECT.width / 2 ? 1 : -1) < 0) {
      nx = -nx
      ny = -ny
    }
  } else if (ny > 0) {
    nx = -nx
    ny = -ny
  }
  const lift = Math.min(46, Math.max(16, dist * 0.2))
  const cx = Math.min(1184, Math.max(16, mx + nx * lift))
  const cy = Math.min(624, Math.max(16, my + ny * lift))

  const pad = Math.min(11, dist * 0.34)
  const headLen = Math.min(7, dist * 0.25)

  const sdx = cx - from.x
  const sdy = cy - from.y
  const sLen = Math.hypot(sdx, sdy) || 1
  const sx = from.x + (sdx / sLen) * pad
  const sy = from.y + (sdy / sLen) * pad

  const edx = to.x - cx
  const edy = to.y - cy
  const eLen = Math.hypot(edx, edy) || 1
  const ux = edx / eLen
  const uy = edy / eLen
  const tipX = to.x - ux * pad
  const tipY = to.y - uy * pad
  const endX = tipX - ux * headLen
  const endY = tipY - uy * headLen

  const px = -uy
  const py = ux
  const wing = Math.min(5.5, headLen * 0.85)
  const w1x = endX + px * wing
  const w1y = endY + py * wing
  const w2x = endX - px * wing
  const w2y = endY - py * wing

  const d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`
  const head = `${tipX.toFixed(1)},${tipY.toFixed(1)} ${w1x.toFixed(1)},${w1y.toFixed(1)} ${w2x.toFixed(1)},${w2y.toFixed(1)}`

  return (
    <g className="cb-guide-arrow" pointerEvents="none">
      <path d={d} fill="none" stroke="rgb(18 16 12 / 0.78)" strokeWidth="6" strokeLinecap="round" />
      <path
        d={d}
        fill="none"
        stroke="#f5cb5c"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeDasharray="7 5"
        className={reducedMotion ? 'cb-guide-dash is-still' : 'cb-guide-dash'}
      />
      <polygon points={head} fill="#f5cb5c" stroke="rgb(18 16 12 / 0.85)" strokeWidth="1.2" strokeLinejoin="round" />
    </g>
  )
}

function GuidePointPulse({ at, reducedMotion }: { at: Coord; reducedMotion: boolean }) {
  return (
    <g className="cb-guide-point" pointerEvents="none">
      <circle
        cx={at.x}
        cy={at.y}
        r="12.5"
        className={reducedMotion ? 'cb-guide-pulse is-still' : 'cb-guide-pulse'}
      />
      <circle cx={at.x} cy={at.y} r="8.2" fill="none" stroke="#f5cb5c" strokeWidth="2.2" />
    </g>
  )
}

export function Breadboard({
  lang,
  bench,
  power,
  playing,
  solution,
  run,
  tool,
  wireColour,
  turned,
  pendingFrom,
  selectedId,
  cursor,
  svgFocused,
  hoveredPoint,
  pointer,
  driverGhostAnchor,
  litPoints,
  secondHoles,
  probes,
  reducedMotion,
  guideFrom = null,
  guideTo = null,
  guideDriverAnchor = null,
  guideDimming = false,
  wrongWireId = null,
  wrongPartId = null,
}: BreadboardProps) {
  const strips = internalStrips(litPoints)
  const taken = occupiedPoints(bench)
  const canSelectItems = !power && tool === 'hand' && pendingFrom === null
  const freshlyDiedParts = new Set(
    playing && run
      ? run.died.filter(d => d.kind === 'part').map(d => d.id)
      : [],
  )

  const guideTargets = new Set<Point>()
  const guidePeers = new Set<Point>()
  if (guideFrom) {
    guideTargets.add(guideFrom)
    for (const peer of bareNodePoints(guideFrom)) guidePeers.add(peer)
  }
  if (guideTo) {
    guideTargets.add(guideTo)
    for (const peer of bareNodePoints(guideTo)) guidePeers.add(peer)
  }
  const driverTargetLegs = guideDriverAnchor ? legsOf('driver', guideDriverAnchor, false) : null
  if (driverTargetLegs) {
    for (const hole of Object.values(driverTargetLegs)) guideTargets.add(hole)
  }

  const renderPlacedPart = (part: Placed) => {
    const selected = selectedId === part.id
    const isWrong = wrongPartId === part.id
    const dead = isPartDead(bench, part.id)
    const justDied = freshlyDiedParts.has(part.id)
    const reading = power && solution ? solution.parts[part.id] : undefined
    const coords = Object.values(part.legs).map(pointAt)
    const minX = Math.min(...coords.map(c => c.x)) - 12
    const maxX = Math.max(...coords.map(c => c.x)) + 12
    const minY = Math.min(...coords.map(c => c.y)) - 12
    const maxY = Math.max(...coords.map(c => c.y)) + 12
    const dim = guideDimming && !selected && !isWrong && !dead

    return (
      <g
        key={part.id}
        className={canSelectItems ? 'cb-placed is-selectable' : 'cb-placed'}
        pointerEvents={canSelectItems ? 'auto' : 'none'}
        opacity={dim ? 0.42 : 1}
        data-item={part.id}
      >
        {isWrong && (
          <rect
            x={minX}
            y={minY}
            width={maxX - minX}
            height={maxY - minY}
            rx="6"
            className={reducedMotion ? 'cb-wrong-box is-still' : 'cb-wrong-box'}
          />
        )}
        {selected && (
          <rect
            x={minX}
            y={minY}
            width={maxX - minX}
            height={maxY - minY}
            rx="6"
            className="cb-selected-box"
          />
        )}
        {isResistorKind(part.kind) && (
          <ResistorGraphic kind={part.kind} a={pointAt(part.legs.a)} b={pointAt(part.legs.b)} />
        )}
        {part.kind === 'led' && (
          <LedGraphic
            anode={pointAt(part.legs.anode)}
            cathode={pointAt(part.legs.cathode)}
            reading={reading}
            dead={dead}
            justDied={justDied}
            reducedMotion={reducedMotion}
            lang={lang}
          />
        )}
        {part.kind === 'cap470' && (
          <CapacitorGraphic
            plus={pointAt(part.legs['+'])}
            minus={pointAt(part.legs['-'])}
            dead={dead}
            justDied={justDied}
            reducedMotion={reducedMotion}
            lang={lang}
          />
        )}
        {part.kind === 'driver' && (
          <DriverGraphic
            legs={part.legs}
            turned={part.turned}
            powered={Boolean(power && reading?.powered)}
          />
        )}
      </g>
    )
  }

  const renderWire = (wire: Wire) => {
    const d = wirePath(wire.from, wire.to)
    const style = WIRE_STYLES[wire.colour]
    const selected = selectedId === wire.id
    const isWrong = wrongWireId === wire.id
    const p1 = pointAt(wire.from)
    const p2 = pointAt(wire.to)
    const dim = guideDimming && !selected && !isWrong

    return (
      <g
        key={wire.id}
        className={canSelectItems ? 'cb-wire is-selectable' : 'cb-wire'}
        pointerEvents={canSelectItems ? 'stroke' : 'none'}
        opacity={dim ? 0.38 : 1}
      >
        {isWrong && (
          <path
            d={d}
            fill="none"
            className={reducedMotion ? 'cb-wrong-wire is-still' : 'cb-wrong-wire'}
          />
        )}
        {selected && (
          <path d={d} fill="none" stroke="#f0be59" strokeWidth="8.5" strokeLinecap="round" strokeDasharray="6 4" opacity="0.92" />
        )}
        <path d={d} fill="none" stroke="rgb(0 0 0 / 0.44)" strokeWidth="5.4" strokeLinecap="round" />
        <path d={d} fill="none" stroke={style.stroke} strokeWidth="3.6" strokeLinecap="round" />
        <path d={d} fill="none" stroke={style.highlight} strokeWidth="1" strokeLinecap="round" opacity="0.55" />
        {/* Dupont connector boots at each end */}
        <circle cx={p1.x} cy={p1.y} r="3.6" fill="#1f2226" stroke={style.stroke} strokeWidth="1.2" />
        <circle cx={p2.x} cy={p2.y} r="3.6" fill="#1f2226" stroke={style.stroke} strokeWidth="1.2" />
        {canSelectItems && (
          <path
            d={d}
            fill="none"
            stroke="transparent"
            strokeWidth="15"
            strokeLinecap="round"
            data-item={wire.id}
          />
        )}
      </g>
    )
  }

  const renderPreview = () => {
    if (power) return null

    // Live jumper wire following pointer before the second point is pressed.
    if (tool === 'hand' && pendingFrom) {
      const target = hoveredPoint && hoveredPoint !== pendingFrom
        ? pointAt(hoveredPoint)
        : pointer
      if (!target) return null
      const style = WIRE_STYLES[wireColour]
      const d = wirePath(pendingFrom, target)
      return (
        <g className="cb-preview" pointerEvents="none">
          <path d={d} fill="none" stroke="rgb(0 0 0 / 0.35)" strokeWidth="5" strokeLinecap="round" />
          <path d={d} fill="none" stroke={style.stroke} strokeWidth="3.4" strokeLinecap="round" strokeDasharray="7 4" />
          <circle cx={target.x} cy={target.y} r="4.5" fill={style.stroke} opacity="0.85" />
        </g>
      )
    }

    // Motor driver ghost snapped along row e.
    if (tool === 'driver' && driverGhostAnchor) {
      const ghostLegs = legsOf('driver', driverGhostAnchor, turned)
      if (!ghostLegs) return null
      const valid = !Object.values(ghostLegs).some(h => taken.has(h))
      return (
        <g pointerEvents="none">
          <DriverGraphic legs={ghostLegs} turned={turned} powered={false} ghost valid={valid} />
        </g>
      )
    }

    // Two-lead part ghost stretching from first hole to hovered valid hole or pointer.
    if (isTwoLeadTool(tool) && pendingFrom) {
      const first = pointAt(pendingFrom)
      const snappedHole = hoveredPoint && secondHoles?.has(hoveredPoint as Hole) ? (hoveredPoint as Hole) : null
      const target = snappedHole ? pointAt(snappedHole) : pointer
      if (!target) return null
      const dx = target.x - first.x
      const dy = target.y - first.y
      if (Math.hypot(dx, dy) < 6) return null
      const kind: PartKind = tool
      const pFirst = turned ? target : first
      const pSecond = turned ? first : target
      return (
        <g pointerEvents="none">
          {isResistorKind(kind) && <ResistorGraphic kind={kind} a={first} b={target} ghost />}
          {kind === 'led' && (
            <LedGraphic anode={pFirst} cathode={pSecond} dead={false} justDied={false} reducedMotion={reducedMotion} lang={lang} ghost />
          )}
          {kind === 'cap470' && (
            <CapacitorGraphic plus={pFirst} minus={pSecond} dead={false} justDied={false} reducedMotion={reducedMotion} lang={lang} ghost />
          )}
        </g>
      )
    }

    return null
  }

  const cursorCoord = pointAt(cursor)

  return (
    <g className="cb-board-layer">
      {/* ── Cream MB-102 breadboard body ────────────────────────────────────── */}
      <g className="cb-breadboard">
        {/* Side dovetail tabs */}
        <rect x={BOARD_RECT.x - 4} y="162" width="4" height="32" rx="1" fill="#d7ceb9" />
        <rect x={BOARD_RECT.x - 4} y="446" width="4" height="32" rx="1" fill="#d7ceb9" />
        <rect x={BOARD_RECT.x + BOARD_RECT.width} y="162" width="4" height="32" rx="1" fill="#d7ceb9" />
        <rect x={BOARD_RECT.x + BOARD_RECT.width} y="446" width="4" height="32" rx="1" fill="#d7ceb9" />

        <rect
          x={BOARD_RECT.x}
          y={BOARD_RECT.y}
          width={BOARD_RECT.width}
          height={BOARD_RECT.height}
          rx="9"
          fill="#ebe4d3"
          stroke="#c2b79f"
          strokeWidth="2"
        />
        {/* Rail divider grooves */}
        <rect x={BOARD_RECT.x + 8} y="154" width={BOARD_RECT.width - 16} height="4" rx="1.5" fill="#d4cab4" />
        <rect x={BOARD_RECT.x + 8} y="482" width={BOARD_RECT.width - 16} height="4" rx="1.5" fill="#d4cab4" />

        {/* Centre DIP channel separating rows e and f */}
        <rect x={BOARD_RECT.x + 8} y="309" width={BOARD_RECT.width - 16} height="22" rx="4" fill="#d6cdb7" stroke="#c3b8a0" strokeWidth="1" />
        <path d={`M ${BOARD_RECT.x + 8} 314 A 6 6 0 0 1 ${BOARD_RECT.x + 8} 326`} fill="#beb299" />

        {/* Red (+) and blue (-) rail stripes */}
        <line x1={COL_START - 8} y1="88" x2={colX(COLUMNS) + 8} y2="88" stroke="#c83f37" strokeWidth="2.4" strokeLinecap="round" />
        <line x1={COL_START - 8} y1="148" x2={colX(COLUMNS) + 8} y2="148" stroke="#3465a4" strokeWidth="2.4" strokeLinecap="round" />
        <line x1={COL_START - 8} y1="492" x2={colX(COLUMNS) + 8} y2="492" stroke="#c83f37" strokeWidth="2.4" strokeLinecap="round" />
        <line x1={COL_START - 8} y1="552" x2={colX(COLUMNS) + 8} y2="552" stroke="#3465a4" strokeWidth="2.4" strokeLinecap="round" />

        {/* Printed + and - signs at both ends of both rails */}
        {[BOARD_RECT.x + 14, BOARD_RECT.x + BOARD_RECT.width - 14].map(lx => (
          <g key={lx}>
            <text x={lx} y={ROW_Y['t+'] + 4.5} textAnchor="middle" className="cb-rail-plus">+</text>
            <text x={lx} y={ROW_Y['t-'] + 4.5} textAnchor="middle" className="cb-rail-minus">−</text>
            <text x={lx} y={ROW_Y['b+'] + 4.5} textAnchor="middle" className="cb-rail-plus">+</text>
            <text x={lx} y={ROW_Y['b-'] + 4.5} textAnchor="middle" className="cb-rail-minus">−</text>
          </g>
        ))}

        {/* Printed row letters a..j on left and right margins */}
        {MAIN_ROW_LIST.map(row => (
          <g key={row}>
            <text x={BOARD_RECT.x + 14} y={ROW_Y[row] + 3.5} textAnchor="middle" className="cb-board-label">{row}</text>
            <text x={BOARD_RECT.x + BOARD_RECT.width - 14} y={ROW_Y[row] + 3.5} textAnchor="middle" className="cb-board-label">{row}</text>
          </g>
        ))}

        {/* Printed column numbers (1, 5, 10, 15, 20, 25, 30) above row a and below row j */}
        {COL_NUMBERS.map(col => (
          <g key={col}>
            <text x={colX(col)} y="177" textAnchor="middle" className="cb-board-num">{col}</text>
            <text x={colX(col)} y="469" textAnchor="middle" className="cb-board-num">{col}</text>
          </g>
        ))}

        {/* Internal metal clips lighting up for the hovered / active bare node */}
        {strips.map(strip => (
          <rect
            key={strip.key}
            x={strip.x}
            y={strip.y}
            width={strip.w}
            height={strip.h}
            rx="5"
            className="cb-node-strip"
          />
        ))}

        {/* All 420 breadboard holes */}
        {ALL_HOLES.map(hole => {
          const p = pointAt(hole)
          const isPending = pendingFrom === hole
          const isHovered = hoveredPoint === hole
          const isLit = litPoints.has(hole)
          const isSecondDimmed = secondHoles !== null && !isPending && !secondHoles.has(hole)
          const isValidTarget = secondHoles !== null && secondHoles.has(hole)
          const isOccupied = taken.has(hole)
          const holeOpacity = isSecondDimmed
            ? 0.25
            : guideDimming
              ? (guideTargets.has(hole) || isPending || isHovered ? 1 : guidePeers.has(hole) ? 0.65 : 0.24)
              : 1

          return (
            <g key={hole} opacity={holeOpacity}>
              {isValidTarget && (
                <circle cx={p.x} cy={p.y} r="7.5" fill="none" stroke="#857452" strokeWidth="1.2" opacity="0.85" />
              )}
              {(isPending || isHovered) && (
                <circle cx={p.x} cy={p.y} r="8.5" className={isPending ? 'cb-pt-ring is-pending' : 'cb-pt-ring is-hover'} />
              )}
              <rect
                x={p.x - 4.4}
                y={p.y - 4.4}
                width="8.8"
                height="8.8"
                rx="1.6"
                fill={isLit ? '#c29246' : '#c6bca5'}
              />
              <rect
                x={p.x - 3.1}
                y={p.y - 3.1}
                width="6.2"
                height="6.2"
                rx="1"
                fill={isOccupied ? '#3f3b35' : '#26231e'}
              />
            </g>
          )
        })}
      </g>

      {/* Placed components */}
      <g className="cb-parts-layer">
        {bench.parts.map(renderPlacedPart)}
      </g>

      {/* Placed jumper wires */}
      <g className="cb-wires-layer">
        {bench.wires.map(renderWire)}
      </g>

      {/* Live pointer-following wire or ghost part */}
      {renderPreview()}

      {/* Guided step overlay: two pulsing points and arrow (or driver slot outline) */}
      {(guideFrom || guideTo || driverTargetLegs) && (
        <g className="cb-guide-overlay" pointerEvents="none">
          {driverTargetLegs && (() => {
            const pts = Object.values(driverTargetLegs).map(pointAt)
            const minX = Math.min(...pts.map(p => p.x)) - 10
            const maxX = Math.max(...pts.map(p => p.x)) + 10
            const minY = Math.min(...pts.map(p => p.y)) - 8
            const maxY = Math.max(...pts.map(p => p.y)) + 8
            return (
              <rect
                x={minX}
                y={minY}
                width={maxX - minX}
                height={maxY - minY}
                rx="6"
                className={reducedMotion ? 'cb-guide-slot is-still' : 'cb-guide-slot'}
              />
            )
          })()}
          {guideFrom && guideTo && (
            <GuideArrow from={pointAt(guideFrom)} to={pointAt(guideTo)} reducedMotion={reducedMotion} />
          )}
          {guideFrom && <GuidePointPulse at={pointAt(guideFrom)} reducedMotion={reducedMotion} />}
          {guideTo && <GuidePointPulse at={pointAt(guideTo)} reducedMotion={reducedMotion} />}
        </g>
      )}

      {/* Placed & active multimeter probes */}
      <g className="cb-probes-layer">
        {probes.black && <ProbeGraphic at={pointAt(probes.black)} colour="black" />}
        {probes.red && <ProbeGraphic at={pointAt(probes.red)} colour="red" />}
        {isProbeTool(tool) && pointer && (
          <ProbeGraphic
            at={hoveredPoint ? pointAt(hoveredPoint) : pointer}
            colour={tool === 'probe-red' ? 'red' : 'black'}
            ghost
          />
        )}
      </g>

      {/* Keyboard cursor ring when SVG holds focus */}
      {svgFocused && (
        <g className="cb-kbd-cursor" pointerEvents="none">
          <circle cx={cursorCoord.x} cy={cursorCoord.y} r="11.5" fill="none" stroke="#91a187" strokeWidth="2.4" />
          <circle cx={cursorCoord.x} cy={cursorCoord.y} r="8.5" fill="none" stroke="#f2ebd9" strokeWidth="1.2" />
        </g>
      )}
    </g>
  )
}
