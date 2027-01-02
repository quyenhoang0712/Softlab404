import type { Lang } from '../../../shared/i18n'
import { GPIO_PINS, type GpioPin, type Point, type Terminal } from '../../../shared/circuit/board'
import { isPinDead, type Bench } from '../../../shared/circuit/bench'
import type { CircuitId } from '../../../shared/circuit/circuits'
import type { Solution } from '../../../shared/circuit/solve'
import type { Robot } from '../../../shared/robot/robotData'
import { pointAt } from './layout'
import { RobotDevice } from './RobotDevice'
import { printedTerminal, UI_WORDS } from './words'

/*
 * Left and right bench instruments drawn inside the 1200 x 640 bench SVG:
 * power supply and 5 V / 3.3 V controller board on the left, and the visitor's own robot
 * (with its wheels, arm, eyes, and distance sensor cables) on the right.
 */

const MCU_TERMINALS: readonly Terminal[] = [
  'mcu.5V',
  'mcu.3V3',
  'mcu.GND1',
  ...GPIO_PINS,
  'mcu.GND2',
]

export interface DevicesProps {
  lang: Lang
  robot: Robot | null
  bench: Bench
  circuitId: CircuitId
  passed: readonly CircuitId[]
  power: boolean
  solution: Solution | null
  litPoints: ReadonlySet<Point>
  hoveredPoint: Point | null
  pendingFrom: Point | null
  reducedMotion: boolean
  guidePoints?: ReadonlySet<Point> | null
}

function isGpio(terminal: Terminal): terminal is GpioPin {
  return (GPIO_PINS as readonly string[]).includes(terminal)
}

function formatReadout(value: number): string {
  const clean = Math.abs(value) < 0.005 ? 0 : value
  return clean.toFixed(2)
}

export function Devices({
  lang,
  robot,
  bench,
  circuitId,
  passed,
  power,
  solution,
  litPoints,
  hoveredPoint,
  pendingFrom,
  reducedMotion,
  guidePoints = null,
}: DevicesProps) {
  const dimActive = guidePoints !== null && guidePoints.size > 0
  const needsPrefix = (prefix: string) => !dimActive || [...guidePoints].some(p => p.startsWith(prefix))
  const psuDim = !needsPrefix('psu.')
  const mcuDim = !needsPrefix('mcu.')
  const termOpacity = (term: Terminal, deviceDim: boolean) =>
    !dimActive || deviceDim || guidePoints.has(term) ? 1 : 0.42

  const psuVolts = power && solution ? formatReadout(solution.supply.volts) : '0.00'
  const psuAmps = power && solution ? formatReadout(solution.supply.amps) : '0.00'
  const psuMode = power && solution ? solution.supply.mode : null

  const mcuRunning = Boolean(power && solution?.mcu.running)
  const mcuBrownout = Boolean(power && solution?.mcu.brownout)

  const highlightFor = (point: Point) => {
    if (pendingFrom === point) return 'pending'
    if (hoveredPoint === point) return 'hover'
    if (litPoints.has(point)) return 'lit'
    return null
  }

  return (
    <g className="cb-devices">
      {/* ── Power supply (top left) ─────────────────────────────────────────── */}
      <g className={psuDim ? 'cb-psu is-dimmed' : 'cb-psu'}>
        <rect x="22" y="24" width="204" height="162" rx="8" fill="#2a2d32" stroke="#4a4f57" strokeWidth="1.5" />
        <rect x="28" y="30" width="192" height="150" rx="5" fill="#1d2024" stroke="#363a41" strokeWidth="1" />
        {/* Top bezel vents */}
        {[46, 62, 78, 94, 110, 126].map(vx => (
          <rect key={vx} x={vx} y="34" width="10" height="3" rx="1.5" fill="#121417" />
        ))}
        <text x="38" y="47" className="cb-engraving">{UI_WORDS.supplyLabel[lang]}</text>
        <text x="210" y="47" textAnchor="end" className="cb-engraving-dim">5.0V · 0.80A</text>

        {/* Recessed LED readout window */}
        <rect x="36" y="54" width="176" height="60" rx="4" fill="#090c0b" stroke="#383d44" strokeWidth="1.2" />
        <text
          x="148"
          y="79"
          textAnchor="end"
          className={`cb-psu-digits${power ? ' is-volts' : ' is-off'}`}
        >
          {psuVolts} V
        </text>
        <text
          x="148"
          y="104"
          textAnchor="end"
          className={`cb-psu-digits${power ? ' is-amps' : ' is-off'}`}
        >
          {psuAmps} A
        </text>

        {/* CV and CC indicator lamps (never colour alone: always labelled CV / CC) */}
        <g transform="translate(164, 66)">
          <circle
            cx="6"
            cy="6"
            r="5"
            className={psuMode === 'cv' ? 'cb-lamp is-cv' : 'cb-lamp'}
          />
          <text x="16" y="10" className={psuMode === 'cv' ? 'cb-lamp-label is-on' : 'cb-lamp-label'}>CV</text>
        </g>
        <g transform="translate(164, 91)">
          <circle
            cx="6"
            cy="6"
            r="5"
            className={psuMode === 'cc' ? 'cb-lamp is-cc' : 'cb-lamp'}
          />
          <text x="16" y="10" className={psuMode === 'cc' ? 'cb-lamp-label is-cc' : 'cb-lamp-label'}>CC</text>
        </g>

        {/* Voltage & current set knobs */}
        {([
          { cx: 60, label: 'V-SET', angle: -35 },
          { cx: 112, label: 'I-LIM', angle: 25 },
        ] as const).map(knob => (
          <g key={knob.label} transform={`translate(${knob.cx}, 148)`}>
            <circle r="15" fill="#141619" stroke="#4d535c" strokeWidth="1.5" />
            <circle r="11" fill="#25282e" stroke="#393e46" strokeWidth="1" />
            <line
              x1="0"
              y1="-2"
              x2="0"
              y2="-10"
              stroke="#dcd6c8"
              strokeWidth="2"
              strokeLinecap="round"
              transform={`rotate(${knob.angle})`}
            />
            <text y="24" textAnchor="middle" className="cb-engraving-dim">{knob.label}</text>
          </g>
        ))}

        {/* Shrouded binding posts (+ and -) */}
        {(['psu.+', 'psu.-'] as const).map(term => {
          const p = pointAt(term)
          const isPos = term === 'psu.+'
          const hl = highlightFor(term)
          return (
            <g key={term} className="cb-terminal" opacity={termOpacity(term, psuDim)}>
              {hl && <circle cx={p.x} cy={p.y} r="13.5" className={`cb-pt-ring is-${hl}`} />}
              <text x={p.x - 19} y={p.y + 4.5} textAnchor="end" className={isPos ? 'cb-term-pos' : 'cb-term-neg'}>
                {printedTerminal(term)}
              </text>
              <circle
                cx={p.x}
                cy={p.y}
                r="10.5"
                fill={isPos ? '#c63b32' : '#1b1e23'}
                stroke={isPos ? '#e57b73' : '#6b727d'}
                strokeWidth="1.6"
              />
              <circle cx={p.x} cy={p.y} r="6.2" fill="#c7a24b" />
              <circle cx={p.x} cy={p.y} r="3.4" fill="#161513" />
            </g>
          )
        })}
      </g>

      {/* ── Controller / MCU board (bottom left) ────────────────────────────── */}
      <g className={mcuDim ? 'cb-mcu is-dimmed' : 'cb-mcu'}>
        <rect x="22" y="216" width="204" height="396" rx="7" fill="#1b4d33" stroke="#2c6f4b" strokeWidth="1.6" />
        {/* Mounting holes */}
        {[[34, 228], [190, 228], [34, 600], [190, 600]].map(([mx, my]) => (
          <g key={`${mx}-${my}`}>
            <circle cx={mx} cy={my} r="5.5" fill="#c9a54e" />
            <circle cx={mx} cy={my} r="3" fill="#151816" />
          </g>
        ))}

        {/* Brushed aluminum USB-C connector */}
        <rect x="84" y="210" width="44" height="22" rx="4" fill="#9ca3ab" stroke="#5b626b" strokeWidth="1.2" />
        <rect x="92" y="214" width="28" height="10" rx="2" fill="#5e656e" />

        {/* Subtle copper traces from QFP chip toward header */}
        <g stroke="#256343" strokeWidth="1.6" fill="none" opacity="0.9">
          {[342, 372, 402, 432, 462, 492, 522, 552].map((ty, i) => (
            <path key={ty} d={`M 134 ${378 + i * 7} L ${156 + (i % 3) * 6} ${378 + i * 7} L ${166 + (i % 3) * 6} ${ty} L 204 ${ty}`} />
          ))}
        </g>

        <text x="36" y="254" className="cb-silk-title">SOFTLAB MCU</text>
        <text x="36" y="268" className="cb-silk-sub">{UI_WORDS.mcuLabel[lang]} · 3.3V IO</text>

        {/* 3.3V regulator SOT-223 */}
        <rect x="40" y="286" width="26" height="34" rx="2" fill="#1c1f22" stroke="#3c4248" strokeWidth="1" />
        <rect x="46" y="281" width="14" height="5" fill="#b4bac0" />
        <text x="53" y="307" textAnchor="middle" className="cb-ic-tiny">3V3</text>

        {/* Crystal oscillator */}
        <rect x="82" y="310" width="32" height="14" rx="5" fill="#adb4bc" stroke="#646b73" strokeWidth="1" />
        <text x="98" y="320" textAnchor="middle" className="cb-ic-dark">16M</text>

        {/* Main QFP microcontroller package */}
        <g transform="translate(62, 368)">
          {/* Gull-wing pins */}
          {[8, 16, 24, 32, 40, 48, 56, 64].map(offset => (
            <g key={offset} fill="#b8bec5">
              <rect x={offset} y="-6" width="3.2" height="6" />
              <rect x={offset} y="74" width="3.2" height="6" />
              <rect x="-6" y={offset} width="6" height="3.2" />
              <rect x="74" y={offset} width="6" height="3.2" />
            </g>
          ))}
          <rect x="0" y="0" width="74" height="74" rx="3" fill="#181b1e" stroke="#3c424a" strokeWidth="1.2" />
          <circle cx="10" cy="10" r="2.6" fill="#3a4048" />
          <text x="37" y="35" textAnchor="middle" className="cb-ic-label">MCU-32</text>
          <text x="37" y="49" textAnchor="middle" className="cb-ic-tiny">5V / 3.3V</text>
        </g>

        {/* Power / Run status SMD LED */}
        <g transform="translate(130, 282)">
          <rect x="-6" y="-5" width="12" height="10" rx="1.5" fill="#c7ccd1" />
          <rect
            x="-3.5"
            y="-3.5"
            width="7"
            height="7"
            rx="1"
            className={
              mcuBrownout
                ? `cb-mcu-led is-brownout${reducedMotion ? ' is-still' : ''}`
                : mcuRunning
                  ? 'cb-mcu-led is-on'
                  : 'cb-mcu-led'
            }
          />
          <text x="11" y="3.5" className="cb-silk-sub">RUN</text>
        </g>
        {mcuBrownout && (
          <g transform="translate(36, 540)">
            <rect width="114" height="22" rx="4" fill="#3f1e18" stroke="#e0674f" strokeWidth="1.2" />
            <text x="57" y="15" textAnchor="middle" className="cb-badge-warn">
              {UI_WORDS.brownout[lang]}
            </text>
          </g>
        )}

        {/* Right-edge female pin header facing the breadboard */}
        <rect x="204" y="236" width="22" height="360" rx="3" fill="#181a1d" stroke="#3b4047" strokeWidth="1" />
        {MCU_TERMINALS.map(term => {
          const p = pointAt(term)
          const hl = highlightFor(term)
          const gpioPin = isGpio(term) ? term : null
          const dead = gpioPin !== null && isPinDead(bench, gpioPin)
          const mode = gpioPin !== null && mcuRunning && solution ? solution.mcu.pinModes[gpioPin] : 'off'
          return (
            <g key={term} className="cb-terminal" opacity={termOpacity(term, mcuDim)}>
              {hl && <circle cx={p.x} cy={p.y} r="12" className={`cb-pt-ring is-${hl}`} />}
              <text x={p.x - 18} y={p.y + 4} textAnchor="end" className={dead ? 'cb-silk-pin is-board is-dead' : 'cb-silk-pin is-board'}>
                {printedTerminal(term)}
              </text>
              {/* Subtle GPIO logic state dot when running */}
              {gpioPin !== null && mcuRunning && (mode === 'high' || mode === 'low') && !dead && (
                <circle
                  cx={p.x - 42}
                  cy={p.y}
                  r="3"
                  fill={mode === 'high' ? '#e8b548' : '#3a5a48'}
                />
              )}
              <rect x={p.x - 6} y={p.y - 6} width="12" height="12" rx="1.8" fill="#272b30" stroke="#4f565f" strokeWidth="0.9" />
              <rect x={p.x - 3} y={p.y - 3} width="6" height="6" rx="0.8" fill={dead ? '#3a2420' : '#c9a44c'} />
              {dead && (
                <g>
                  <circle cx={p.x} cy={p.y} r="9" fill="rgb(32 18 15 / 0.72)" stroke="#e05c45" strokeWidth="1.5" />
                  <path d={`M ${p.x - 4} ${p.y - 4} L ${p.x + 4} ${p.y + 4} M ${p.x + 4} ${p.y - 4} L ${p.x - 4} ${p.y + 4}`} stroke="#ff7a61" strokeWidth="1.8" strokeLinecap="round" />
                </g>
              )}
            </g>
          )
        })}
      </g>

      {/* ── Visitor's own robot (right side) ────────────────────────────────── */}
      <RobotDevice
        lang={lang}
        robot={robot}
        bench={bench}
        circuitId={circuitId}
        passed={passed}
        power={power}
        solution={solution}
        litPoints={litPoints}
        hoveredPoint={hoveredPoint}
        pendingFrom={pendingFrom}
        reducedMotion={reducedMotion}
        guidePoints={guidePoints}
      />
    </g>
  )
}
