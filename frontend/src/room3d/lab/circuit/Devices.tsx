import type { Lang } from '../../../shared/i18n'
import { GPIO_PINS, type GpioPin, type Point, type Terminal } from '../../../shared/circuit/board'
import { isPinDead, type Bench } from '../../../shared/circuit/bench'
import type { Solution } from '../../../shared/circuit/solve'
import { pointAt } from './layout'
import { printedTerminal, UI_WORDS } from './words'

/*
 * Left and right bench instruments drawn inside the 1200 x 640 bench SVG:
 * power supply, 5 V / 3.3 V controller board, DC motor, arm servo, and ultrasonic sensor.
 * Every terminal carries only its printed silkscreen name, never an internal point id.
 */

const MOTOR_TURN_AMPS = 0.06

const MCU_TERMINALS: readonly Terminal[] = [
  'mcu.5V',
  'mcu.3V3',
  'mcu.GND1',
  ...GPIO_PINS,
  'mcu.GND2',
]

const MOTOR_TERMINALS: readonly Terminal[] = ['motor.M1', 'motor.M2']
const SERVO_TERMINALS: readonly Terminal[] = ['servo.SIG', 'servo.5V', 'servo.GND']
const SENSOR_TERMINALS: readonly Terminal[] = ['sensor.VCC', 'sensor.TRIG', 'sensor.ECHO', 'sensor.GND']

export interface DevicesProps {
  lang: Lang
  bench: Bench
  power: boolean
  solution: Solution | null
  litPoints: ReadonlySet<Point>
  hoveredPoint: Point | null
  pendingFrom: Point | null
  reducedMotion: boolean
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
  bench,
  power,
  solution,
  litPoints,
  hoveredPoint,
  pendingFrom,
  reducedMotion,
}: DevicesProps) {
  const psuVolts = power && solution ? formatReadout(solution.supply.volts) : '0.00'
  const psuAmps = power && solution ? formatReadout(solution.supply.amps) : '0.00'
  const psuMode = power && solution ? solution.supply.mode : null

  const mcuRunning = Boolean(power && solution?.mcu.running)
  const mcuBrownout = Boolean(power && solution?.mcu.brownout)

  const motorAmps = power && solution ? solution.motor.amps : 0
  const motorDir: 'fwd' | 'rev' | 'stop' = Math.abs(motorAmps) >= MOTOR_TURN_AMPS
    ? (motorAmps > 0 ? 'fwd' : 'rev')
    : 'stop'

  const servoActive = Boolean(power && solution?.servo.active && !solution.mcu.brownout)
  const sensorTriggered = Boolean(power && solution?.sensor.triggered)
  const sensorPowered = Boolean(power && solution?.sensor.powered)

  const highlightFor = (point: Point) => {
    if (pendingFrom === point) return 'pending'
    if (hoveredPoint === point) return 'hover'
    if (litPoints.has(point)) return 'lit'
    return null
  }

  return (
    <g className="cb-devices">
      {/* ── Power supply (top left) ─────────────────────────────────────────── */}
      <g className="cb-psu">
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
            <g key={term} className="cb-terminal">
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
      <g className="cb-mcu">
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
            <g key={term} className="cb-terminal">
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

      {/* ── DC Motor (top right) ────────────────────────────────────────────── */}
      <g className="cb-motor">
        <rect x="946" y="28" width="232" height="166" rx="8" fill="#24272c" stroke="#454a52" strokeWidth="1.5" />
        <text x="1164" y="48" textAnchor="end" className="cb-engraving">{UI_WORDS.motorLabel[lang]}</text>
        <text x="1164" y="61" textAnchor="end" className="cb-engraving-dim">33 Ω</text>

        {/* Lead wires from left pads into motor housing */}
        <path d="M 964 92 C 994 92, 1004 98, 1034 102" fill="none" stroke="#c96b2b" strokeWidth="3" strokeLinecap="round" />
        <path d="M 964 136 C 994 136, 1004 126, 1034 122" fill="none" stroke="#b9b5aa" strokeWidth="3" strokeLinecap="round" />

        {/* Brushed aluminum motor body and spinning rotor wheel */}
        <g transform="translate(1092, 114)">
          <circle r="50" fill="#777e86" stroke="#a6aeb7" strokeWidth="2" />
          <circle r="44" fill="#5b626a" stroke="#41474e" strokeWidth="1.2" />
          {/* Mounting bolts */}
          {[-45, 45, 135, -135].map(deg => (
            <circle
              key={deg}
              cx={Math.cos((deg * Math.PI) / 180) * 38}
              cy={Math.sin((deg * Math.PI) / 180) * 38}
              r="2.6"
              fill="#c5cbd2"
            />
          ))}
          <g
            className={
              motorDir === 'stop' || reducedMotion
                ? 'cb-rotor'
                : motorDir === 'fwd'
                  ? 'cb-rotor is-fwd'
                  : 'cb-rotor is-rev'
            }
          >
            <circle r="29" fill="#d9c698" stroke="#8a7c5d" strokeWidth="1.6" />
            <line x1="0" y1="-26" x2="0" y2="26" stroke="#36342e" strokeWidth="4.5" strokeLinecap="round" />
            <line x1="-26" y1="0" x2="26" y2="0" stroke="#36342e" strokeWidth="4.5" strokeLinecap="round" />
            <circle cx="0" cy="-16" r="4" fill="#c94438" />
            <circle r="7.5" fill="#b4bac2" stroke="#535961" strokeWidth="1.5" />
            <circle r="3" fill="#2a2d31" />
          </g>

          {/* Direction arc shown whenever turning (primary indicator under prefers-reduced-motion) */}
          {motorDir !== 'stop' && (
            <g className="cb-motion-arrow">
              {motorDir === 'fwd' ? (
                <>
                  <path d="M -32 -36 A 48 48 0 0 1 32 -36" fill="none" stroke="#8fe3a1" strokeWidth="2.4" strokeLinecap="round" />
                  <polygon points="36,-33 25,-42 29,-29" fill="#8fe3a1" />
                </>
              ) : (
                <>
                  <path d="M 32 -36 A 48 48 0 0 0 -32 -36" fill="none" stroke="#f0b65a" strokeWidth="2.4" strokeLinecap="round" />
                  <polygon points="-36,-33 -25,-42 -29,-29" fill="#f0b65a" />
                </>
              )}
            </g>
          )}
        </g>

        {motorDir !== 'stop' && (
          <g transform="translate(972, 160)">
            <rect width="74" height="20" rx="4" fill="#182b1e" stroke={motorDir === 'fwd' ? '#6cc782' : '#e0a94d'} strokeWidth="1.1" />
            <text x="37" y="13.5" textAnchor="middle" className="cb-badge-ok">
              {motorDir === 'fwd' ? `↻ ${UI_WORDS.fwd[lang]}` : `↺ ${UI_WORDS.rev[lang]}`}
            </text>
          </g>
        )}

        {MOTOR_TERMINALS.map(term => {
          const p = pointAt(term)
          const hl = highlightFor(term)
          return (
            <g key={term} className="cb-terminal">
              {hl && <circle cx={p.x} cy={p.y} r="12.5" className={`cb-pt-ring is-${hl}`} />}
              <rect x={p.x - 7} y={p.y - 7} width="14" height="14" rx="2.5" fill="#181b1e" stroke="#59606a" strokeWidth="1.1" />
              <circle cx={p.x} cy={p.y} r="3.6" fill="#caa44c" />
              <text x={p.x + 16} y={p.y + 4} className="cb-silk-pin">{printedTerminal(term)}</text>
            </g>
          )
        })}
      </g>

      {/* ── Arm Servo (middle right) ────────────────────────────────────────── */}
      <g className="cb-servo">
        <rect x="946" y="224" width="232" height="182" rx="8" fill="#232830" stroke="#454c57" strokeWidth="1.5" />
        <text x="1164" y="244" textAnchor="end" className="cb-engraving">{UI_WORDS.servoLabel[lang]}</text>
        <text x="1164" y="257" textAnchor="end" className="cb-engraving-dim">5V · 0.65A PEAK</text>

        {/* Three-wire servo pigtail */}
        <path d="M 964 274 C 992 274, 1002 292, 1036 296" fill="none" stroke="#e09a30" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M 964 314 L 1036 314" fill="none" stroke="#cc3f35" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M 964 354 C 992 354, 1002 336, 1036 332" fill="none" stroke="#5b4636" strokeWidth="2.8" strokeLinecap="round" />

        {/* Blue-slate micro-servo housing and swing horn */}
        <rect x="1036" y="274" width="116" height="82" rx="5" fill="#243c59" stroke="#456589" strokeWidth="1.4" />
        {/* Mounting ears */}
        <rect x="1028" y="294" width="8" height="42" rx="2" fill="#1d3149" stroke="#456589" strokeWidth="1" />
        <rect x="1152" y="294" width="8" height="42" rx="2" fill="#1d3149" stroke="#456589" strokeWidth="1" />
        <circle cx="1108" cy="315" r="24" fill="#1a2c42" stroke="#4c6f96" strokeWidth="1.4" />

        {/* Servo horn pivoted around (1108, 315) */}
        <g transform="translate(1108, 315)">
          {servoActive && (
            <g className="cb-motion-arrow">
              <path d="M -26 -24 A 36 36 0 0 1 28 -22" fill="none" stroke="#8fe3a1" strokeWidth="2.2" strokeLinecap="round" />
              <polygon points="32,-19 20,-28 24,-15" fill="#8fe3a1" />
            </g>
          )}
          <g
            className={reducedMotion ? 'cb-servo-horn is-still' : 'cb-servo-horn'}
            style={{ transform: `rotate(${servoActive ? 42 : -36}deg)` }}
          >
            <path d="M -9 -6 L -6 -44 Q 0 -50 6 -44 L 9 -6 Q 10 10 0 10 Q -10 10 -9 -6 Z" fill="#eae4d5" stroke="#9e9582" strokeWidth="1.2" />
            <circle cx="0" cy="-36" r="2.2" fill="#4f4a40" />
            <circle cx="0" cy="-26" r="2.2" fill="#4f4a40" />
            <circle cx="0" cy="0" r="6.5" fill="#c7a34b" stroke="#6d5929" strokeWidth="1.2" />
          </g>
        </g>

        {servoActive && (
          <g transform="translate(972, 374)">
            <rect width="84" height="20" rx="4" fill="#182b1e" stroke="#6cc782" strokeWidth="1.1" />
            <text x="42" y="13.5" textAnchor="middle" className="cb-badge-ok">
              → {UI_WORDS.swing[lang]}
            </text>
          </g>
        )}

        {SERVO_TERMINALS.map(term => {
          const p = pointAt(term)
          const hl = highlightFor(term)
          return (
            <g key={term} className="cb-terminal">
              {hl && <circle cx={p.x} cy={p.y} r="12.5" className={`cb-pt-ring is-${hl}`} />}
              <rect x={p.x - 7} y={p.y - 7} width="14" height="14" rx="2.5" fill="#181b1e" stroke="#59606a" strokeWidth="1.1" />
              <circle cx={p.x} cy={p.y} r="3.6" fill="#caa44c" />
              <text x={p.x + 16} y={p.y + 4} className="cb-silk-pin">{printedTerminal(term)}</text>
            </g>
          )
        })}
      </g>

      {/* ── Ultrasonic Distance Sensor (bottom right) ───────────────────────── */}
      <g className="cb-sensor">
        <rect x="946" y="436" width="232" height="176" rx="8" fill="#1b436e" stroke="#366aa0" strokeWidth="1.6" />
        {/* Mounting holes */}
        {[[958, 448], [1166, 448], [958, 600], [1166, 600]].map(([mx, my]) => (
          <g key={`${mx}-${my}`}>
            <circle cx={mx} cy={my} r="4.5" fill="#c9a54e" />
            <circle cx={mx} cy={my} r="2.2" fill="#151816" />
          </g>
        ))}

        <text x="1156" y="456" textAnchor="end" className="cb-silk-title">HC-SR04</text>
        <text x="1156" y="470" textAnchor="end" className="cb-silk-sub">{UI_WORDS.sensorLabel[lang]} · 5V ECHO</text>

        {/* Twin metallic ultrasonic transducer cans (T and R) */}
        {[
          { cx: 1064, cy: 526, mark: 'T' },
          { cx: 1134, cy: 526, mark: 'R' },
        ].map(can => (
          <g key={can.mark} transform={`translate(${can.cx}, ${can.cy})`}>
            <circle r="27" fill="#aeb5bd" stroke="#6c747e" strokeWidth="1.8" />
            <circle r="21" fill="#32373d" stroke="#858d96" strokeWidth="1.4" />
            <circle r="14" fill="#23272c" stroke="#5b626b" strokeWidth="1" strokeDasharray="3 2" />
            <circle r="6" fill="#777f88" />
            <text y="41" textAnchor="middle" className="cb-silk-sub">{can.mark}</text>
          </g>
        ))}

        {/* Status lamp and sonar ping arcs */}
        <circle
          cx="1099"
          cy="486"
          r="3.8"
          className={sensorTriggered ? 'cb-lamp is-cv' : sensorPowered ? 'cb-lamp is-dim-on' : 'cb-lamp'}
        />
        {sensorTriggered && (
          <g transform="translate(1064, 526)" className={reducedMotion ? 'cb-ping is-still' : 'cb-ping'}>
            <path d="M -14 -34 A 34 34 0 0 1 14 -34" fill="none" stroke="#8fe3a1" strokeWidth="2" strokeLinecap="round" />
            <path d="M -22 -42 A 44 44 0 0 1 22 -42" fill="none" stroke="#8fe3a1" strokeWidth="1.6" strokeLinecap="round" opacity="0.72" />
          </g>
        )}
        {sensorTriggered && (
          <g transform="translate(1058, 578)">
            <rect width="84" height="20" rx="4" fill="#182b1e" stroke="#6cc782" strokeWidth="1.1" />
            <text x="42" y="13.5" textAnchor="middle" className="cb-badge-ok">{UI_WORDS.ping[lang]}</text>
          </g>
        )}

        {/* 4-pin header */}
        <rect x="948" y="462" width="20" height="126" rx="3" fill="#181a1d" stroke="#3b4047" strokeWidth="1" />
        {SENSOR_TERMINALS.map(term => {
          const p = pointAt(term)
          const hl = highlightFor(term)
          return (
            <g key={term} className="cb-terminal">
              {hl && <circle cx={p.x} cy={p.y} r="12" className={`cb-pt-ring is-${hl}`} />}
              <rect x={p.x - 5.5} y={p.y - 5.5} width="11" height="11" rx="1.6" fill="#272b30" stroke="#4f565f" strokeWidth="0.9" />
              <rect x={p.x - 2.8} y={p.y - 2.8} width="5.6" height="5.6" rx="0.6" fill="#c9a44c" />
              <text x={p.x + 15} y={p.y + 4} className="cb-silk-pin is-board">{printedTerminal(term)}</text>
            </g>
          )
        })}
      </g>
    </g>
  )
}
