import type { CSSProperties } from 'react'
import type { Lang } from '../../../shared/i18n'
import type { Point, Terminal } from '../../../shared/circuit/board'
import type { CircuitId } from '../../../shared/circuit/circuits'
import { isPartDead, type Bench } from '../../../shared/circuit/bench'
import type { Solution } from '../../../shared/circuit/solve'
import type { Robot } from '../../../shared/robot/robotData'
import { BARE_METAL, findRobotPart, type RobotSlot } from '../../../shared/robot/robotParts'
import { pointAt } from './layout'
import { printedTerminal, UI_WORDS } from './words'

/*
 * The visitor's own robot standing at the right of the circuit bench, drawn in SVG from the part ids
 * in shared/robot/robotParts.ts (or a plain bare-metal robot when none is built yet). Its three cable
 * harnesses use the exact motor, servo, and sensor terminals from layout.ts, and each part reacts live.
 */

const MOTOR_TURN_AMPS = 0.06
const WHEEL_TERMINALS: readonly Terminal[] = ['motor.M1', 'motor.M2']
const ARM_TERMINALS: readonly Terminal[] = ['servo.SIG', 'servo.5V', 'servo.GND']
const SENSE_TERMINALS: readonly Terminal[] = ['sensor.VCC', 'sensor.TRIG', 'sensor.ECHO', 'sensor.GND']

/** The colour most of a part was painted, set by `painted`; a panel is a shade darker. */
const METAL_SHELL = 'var(--part)'
const METAL_PANEL = 'color-mix(in srgb, var(--part) 83%, black)'
const METAL_JOINT = '#7b838d'
const METAL_EDGE = '#dce2e8'
const DARK_SCREEN = '#0d1014'
const RUBBER = '#26292d'

export interface RobotDeviceProps {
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

function eyeGlowColor(brightness: number, redTint: boolean): string {
  if (brightness <= 0) return '#1f2528'
  return redTint ? '#ff6954' : '#a8e8b6'
}

function RobotHead({
  headId,
  eyeBrightness,
  redEyes,
  mcuRunning,
  mcuBrownout,
  reducedMotion,
}: {
  headId: string | null
  eyeBrightness: number
  redEyes: boolean
  mcuRunning: boolean
  mcuBrownout: boolean
  reducedMotion: boolean
}) {
  const eyeFill = eyeGlowColor(eyeBrightness, redEyes)
  const lit = eyeBrightness > 0
  const aerialFill = mcuRunning ? '#ffb04a' : '#4a3d2d'

  return (
    <g className="cb-robot-head">
      {/* Brain PCB cartridge slotted into the top of the head */}
      <g transform="translate(1094, 108)">
        <rect x="-19" y="-20" width="38" height="22" rx="3" fill="#1b5438" stroke="#2d7a53" strokeWidth="1.2" />
        <rect x="-15" y="-24" width="30" height="5" rx="2" fill={METAL_PANEL} stroke="#5d656e" strokeWidth="0.9" />
        {[-12, -6, 0, 6, 12].map(gx => (
          <rect key={gx} x={gx - 1.5} y="-2" width="3" height="4" fill="#d9b04c" />
        ))}
        <circle
          cx="0"
          cy="-11"
          r="3.2"
          className={
            mcuBrownout
              ? `cb-mcu-led is-brownout${reducedMotion ? ' is-still' : ''}`
              : mcuRunning
                ? 'cb-mcu-led is-on'
                : 'cb-mcu-led'
          }
        />
      </g>

      {/* Neck bellows */}
      <rect x="1084" y="210" width="20" height="24" rx="3" fill={METAL_JOINT} stroke="#4e555e" strokeWidth="1.1" />
      {[215, 221, 227].map(ny => (
        <line key={ny} x1="1084" y1={ny} x2="1104" y2={ny} stroke="#2a2e33" strokeWidth="2" />
      ))}

      {headId === 'goggles' ? (
        <g>
          {/* Long central neck stalk & right-leaning aerial */}
          <rect x="1089" y="182" width="10" height="30" rx="2" fill={METAL_JOINT} />
          <line x1="1126" y1="138" x2="1136" y2="116" stroke={METAL_EDGE} strokeWidth="2" strokeLinecap="round" />
          <rect x="1133" y="109" width="8" height="8" rx="1.5" fill={aerialFill} stroke="#6b563a" strokeWidth="0.9" />
          {/* Bridge bar */}
          <rect x="1082" y="160" width="24" height="12" rx="3" fill={METAL_JOINT} stroke="#505760" strokeWidth="1" />
          {/* Twin angled goggle housings */}
          {([-1, 1] as const).map(side => (
            <g key={side} transform={`translate(${1094 + side * 24}, 168) rotate(${side * 7})`}>
              <rect x="-21" y="-22" width="42" height="44" rx="9" fill={METAL_SHELL} stroke="#6a737d" strokeWidth="1.4" />
              <rect x="-16" y="-17" width="32" height="34" rx="6" fill={METAL_PANEL} />
              <rect x="-13" y="-14" width="26" height="28" rx="5" fill={DARK_SCREEN} />
              {lit && <circle cx="0" cy="0" r="12" fill={eyeFill} opacity={0.22 * eyeBrightness} />}
              <path d="M -5 -8 H 5 V 8 H -5 V -2 H -2 V -5 H -5 Z" fill={eyeFill} />
              {/* Top brow visor */}
              <rect x="-22" y="-24" width="44" height="5" rx="2" fill={METAL_PANEL} stroke="#5c646d" strokeWidth="0.9" />
            </g>
          ))}
        </g>
      ) : headId === 'dome' ? (
        <g>
          {/* Right aerial */}
          <line x1="1124" y1="130" x2="1136" y2="110" stroke={METAL_EDGE} strokeWidth="2" strokeLinecap="round" />
          <rect x="1133" y="104" width="8" height="8" rx="1.5" fill={aerialFill} stroke="#6b563a" strokeWidth="0.9" />
          {/* Over-head headphone band */}
          <path d="M 1046 168 A 48 44 0 0 1 1142 168" fill="none" stroke={METAL_JOINT} strokeWidth="5.5" strokeLinecap="round" />
          {/* Round helmet shell */}
          <rect x="1050" y="128" width="88" height="80" rx="34" fill={METAL_SHELL} stroke="#6a737d" strokeWidth="1.5" />
          {/* Visor brim */}
          <path d="M 1062 146 Q 1094 136 1126 146" fill="none" stroke={METAL_PANEL} strokeWidth="4.5" strokeLinecap="round" />
          {/* Recessed pill screen */}
          <rect x="1062" y="152" width="64" height="36" rx="14" fill={DARK_SCREEN} stroke={METAL_PANEL} strokeWidth="2" />
          {lit && (
            <>
              <circle cx="1081" cy="168" r="10" fill={eyeFill} opacity={0.22 * eyeBrightness} />
              <circle cx="1107" cy="168" r="10" fill={eyeFill} opacity={0.22 * eyeBrightness} />
            </>
          )}
          <rect x="1077" y="160" width="8" height="13" rx="2" fill={eyeFill} />
          <rect x="1103" y="160" width="8" height="13" rx="2" fill={eyeFill} />
          <path d="M 1088 180 Q 1094 184 1100 180" fill="none" stroke={eyeFill} strokeWidth="2" strokeLinecap="round" />
          {/* Round headphone cups */}
          {([1047, 1141] as const).map(cx => (
            <g key={cx}>
              <rect x={cx - 6} y="152" width="12" height="32" rx="5" fill={METAL_PANEL} stroke="#5d656e" strokeWidth="1.2" />
              <circle cx={cx} cy="168" r="4" fill={mcuRunning ? '#ffb04a' : '#5e503f'} />
            </g>
          ))}
        </g>
      ) : headId === 'screen' ? (
        <g>
          {/* Left-leaning aerial */}
          <line x1="1066" y1="126" x2="1058" y2="106" stroke={METAL_EDGE} strokeWidth="2" strokeLinecap="round" />
          <rect x="1054" y="100" width="8" height="8" rx="1.5" fill={aerialFill} stroke="#6b563a" strokeWidth="0.9" />
          {/* Side ear blocks */}
          <rect x="1040" y="154" width="10" height="28" rx="3" fill={METAL_PANEL} stroke="#5b636c" strokeWidth="1.1" />
          <rect x="1138" y="154" width="10" height="28" rx="3" fill={METAL_PANEL} stroke="#5b636c" strokeWidth="1.1" />
          {/* Cut-corner PIP octagonal head */}
          <polygon
            points="1058,126 1130,126 1140,136 1140,198 1130,208 1058,208 1048,198 1048,136"
            fill={METAL_SHELL}
            stroke="#6a737d"
            strokeWidth="1.5"
          />
          <polygon
            points="1064,134 1124,134 1132,142 1132,192 1124,200 1064,200 1056,192 1056,142"
            fill={DARK_SCREEN}
            stroke={METAL_PANEL}
            strokeWidth="1.8"
          />
          {lit && (
            <>
              <circle cx="1079" cy="164" r="12" fill={eyeFill} opacity={0.22 * eyeBrightness} />
              <circle cx="1109" cy="164" r="12" fill={eyeFill} opacity={0.22 * eyeBrightness} />
            </>
          )}
          {/* Upright eyes with PIP corner nick */}
          {([1079, 1109] as const).map(ex => (
            <path key={ex} d={`M ${ex - 5} 154 H ${ex + 5} V 172 H ${ex - 5} V 160 H ${ex - 2} V 157 H ${ex - 5} Z`} fill={eyeFill} />
          ))}
          {/* Small friendly smile */}
          <path d="M 1085 182 L 1087 185 H 1101 L 1103 182" fill="none" stroke={eyeFill} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : (
        /* Plain robot head when no robot is built yet */
        <g>
          <line x1="1094" y1="126" x2="1094" y2="112" stroke={METAL_EDGE} strokeWidth="2" />
          <circle cx="1094" cy="109" r="3.5" fill={aerialFill} />
          <rect x="1054" y="130" width="80" height="78" rx="12" fill={METAL_SHELL} stroke="#6a737d" strokeWidth="1.5" />
          <rect x="1064" y="144" width="60" height="44" rx="7" fill={DARK_SCREEN} stroke={METAL_PANEL} strokeWidth="1.5" />
          {lit && (
            <>
              <circle cx="1081" cy="166" r="10" fill={eyeFill} opacity={0.22 * eyeBrightness} />
              <circle cx="1107" cy="166" r="10" fill={eyeFill} opacity={0.22 * eyeBrightness} />
            </>
          )}
          <circle cx="1081" cy="166" r="5.5" fill={eyeFill} />
          <circle cx="1107" cy="166" r="5.5" fill={eyeFill} />
        </g>
      )}
    </g>
  )
}

function RobotBody({
  bodyId,
  mcuRunning,
  sensorPowered,
  sensorTriggered,
  reducedMotion,
}: {
  bodyId: string | null
  mcuRunning: boolean
  sensorPowered: boolean
  sensorTriggered: boolean
  reducedMotion: boolean
}) {
  const gaugeLit = mcuRunning ? '#ffb04a' : '#3a3328'

  return (
    <g className="cb-robot-body">
      {/* Neck collar */}
      <rect x="1076" y="230" width="36" height="8" rx="3" fill={METAL_JOINT} stroke="#4e555e" strokeWidth="1" />

      {bodyId === 'suitcase' ? (
        <g>
          <rect x="1048" y="236" width="92" height="132" rx="18" fill={METAL_SHELL} stroke="#6a737d" strokeWidth="1.5" />
          {/* Two vertical luggage straps and clasps */}
          {([1068, 1120] as const).map(sx => (
            <g key={sx}>
              <rect x={sx - 5} y="235" width="10" height="134" rx="3" fill={METAL_PANEL} stroke="#666f79" strokeWidth="0.9" />
              <rect x={sx - 7} y="274" width="14" height="10" rx="2" fill={METAL_EDGE} stroke="#68707a" strokeWidth="0.9" />
            </g>
          ))}
          {/* Battery gauge */}
          <rect x="1080" y="250" width="28" height="12" rx="3" fill="#1c1f24" />
          {[0, 1, 2, 3].map(i => (
            <rect key={i} x={1083 + i * 6} y="253" width="4" height="6" rx="1" fill={i < 3 ? gaugeLit : '#3a4048'} />
          ))}
          {/* Circular dial port */}
          <circle cx="1094" cy="296" r="14" fill="#1b1f24" stroke={METAL_JOINT} strokeWidth="2.4" />
          <circle cx="1094" cy="296" r="5" className={mcuRunning ? 'cb-lamp is-cv' : 'cb-lamp'} />
        </g>
      ) : bodyId === 'toolbox' ? (
        <g>
          {/* Narrower top lid */}
          <rect x="1054" y="236" width="80" height="44" rx="8" fill={METAL_SHELL} stroke="#6a737d" strokeWidth="1.5" />
          {/* Wider lower tool chest */}
          <rect x="1048" y="276" width="92" height="92" rx="6" fill={METAL_SHELL} stroke="#6a737d" strokeWidth="1.5" />
          {/* Gauge & status lamp on lid */}
          <rect x="1064" y="250" width="28" height="12" rx="3" fill="#1c1f24" />
          {[0, 1, 2, 3].map(i => (
            <rect key={i} x={1067 + i * 6} y="253" width="4" height="6" rx="1" fill={i < 3 ? gaugeLit : '#3a4048'} />
          ))}
          <circle cx="1116" cy="256" r="5.5" className={mcuRunning ? 'cb-lamp is-cv' : 'cb-lamp'} />
          {/* Two drawer fronts */}
          {[286, 314].map(dy => (
            <g key={dy}>
              <rect x="1056" y={dy} width="76" height="22" rx="3" fill={METAL_PANEL} stroke="#636b74" strokeWidth="1" />
              <rect x="1080" y={dy + 8} width="28" height="4.5" rx="2" fill={METAL_EDGE} />
            </g>
          ))}
        </g>
      ) : bodyId === 'crate' ? (
        <g>
          {/* Cut-corner crate box */}
          <polygon
            points="1056,236 1132,236 1140,244 1140,360 1132,368 1056,368 1048,360 1048,244"
            fill={METAL_SHELL}
            stroke="#6a737d"
            strokeWidth="1.5"
          />
          {/* Top gauge, vents, and chest lamp */}
          <rect x="1058" y="248" width="26" height="12" rx="2.5" fill="#1c1f24" />
          {[0, 1, 2, 3].map(i => (
            <rect key={i} x={1061 + i * 5.5} y="251" width="3.8" height="6" rx="0.8" fill={i < 3 ? gaugeLit : '#3a4048'} />
          ))}
          {[249, 254, 259].map(vy => (
            <line key={vy} x1="1090" y1={vy} x2="1104" y2={vy} stroke="#4e555e" strokeWidth="1.5" />
          ))}
          <circle cx="1122" cy="254" r="5.5" className={mcuRunning ? 'cb-lamp is-cv' : 'cb-lamp'} />
          {/* Front hatch panel with handle and corner screws */}
          <rect x="1058" y="274" width="72" height="54" rx="5" fill={METAL_PANEL} stroke="#636b74" strokeWidth="1.2" />
          <rect x="1079" y="283" width="30" height="6" rx="2.5" fill={METAL_JOINT} />
          {[[1063, 280], [1125, 280], [1063, 322], [1125, 322]].map(([sx, sy]) => (
            <circle key={`${sx}-${sy}`} cx={sx} cy={sy} r="2" fill={METAL_EDGE} stroke="#525a63" strokeWidth="0.6" />
          ))}
        </g>
      ) : (
        /* Plain body when no robot is built yet */
        <g>
          <rect x="1050" y="236" width="88" height="132" rx="10" fill={METAL_SHELL} stroke="#6a737d" strokeWidth="1.5" />
          <rect x="1062" y="250" width="64" height="64" rx="5" fill={METAL_PANEL} stroke="#666e77" strokeWidth="1.1" />
          <circle cx="1094" cy="282" r="6" className={mcuRunning ? 'cb-lamp is-cv' : 'cb-lamp'} />
        </g>
      )}

      {/* Chest ultrasonic distance sensor window (reacts live to circuit 5) */}
      <g transform="translate(1094, 348)">
        <rect x="-28" y="-12" width="56" height="24" rx="5" fill="#1b436e" stroke="#366aa0" strokeWidth="1.2" />
        {([-13, 13] as const).map(cx => (
          <g key={cx} transform={`translate(${cx}, 0)`}>
            <circle r="8.5" fill="#aeb5bd" stroke="#5b636d" strokeWidth="1.1" />
            <circle r="5.2" fill="#25292e" />
            <circle r="2" fill="#777f88" />
          </g>
        ))}
        <circle
          cx="0"
          cy="-7.5"
          r="2.4"
          className={sensorTriggered ? 'cb-lamp is-cv' : sensorPowered ? 'cb-lamp is-dim-on' : 'cb-lamp'}
        />
        {sensorTriggered && (
          <g className={reducedMotion ? 'cb-ping is-still' : 'cb-ping'}>
            <path d="M 32 -12 A 18 18 0 0 1 32 12" fill="none" stroke="#8fe3a1" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M 39 -18 A 26 26 0 0 1 39 18" fill="none" stroke="#8fe3a1" strokeWidth="1.7" strokeLinecap="round" opacity="0.72" />
          </g>
        )}
      </g>
    </g>
  )
}

function HandShape({ armsId, side }: { armsId: string | null; side: -1 | 1 }) {
  if (armsId === 'claw') {
    return (
      <g>
        <rect x="-7" y="0" width="14" height="7" rx="2" fill={METAL_PANEL} stroke="#5d656e" strokeWidth="1" />
        <path d="M -5 6 L -8 15 L -3 21" fill="none" stroke={METAL_SHELL} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M 5 6 L 8 15 L 3 21" fill="none" stroke={METAL_SHELL} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    )
  }
  if (armsId === 'mitten') {
    return (
      <g>
        <rect x="-6.5" y="0" width="13" height="9" rx="2.5" fill={METAL_PANEL} stroke="#5d656e" strokeWidth="1" />
        {[-4, 0, 4].map(fx => (
          <line key={fx} x1={fx} y1="8" x2={fx} y2="19" stroke={METAL_EDGE} strokeWidth="2.8" strokeLinecap="round" />
        ))}
        <line x1={-side * 6} y1="6" x2={-side * 10} y2="13" stroke={METAL_EDGE} strokeWidth="2.6" strokeLinecap="round" />
      </g>
    )
  }
  if (armsId === 'tripod') {
    return (
      <g>
        {/* Dark rubber air hose */}
        <path d={`M ${-side * 3} -22 Q ${side * 8} -11 0 2`} fill="none" stroke={RUBBER} strokeWidth="2.2" />
        <circle cx="0" cy="4" r="6" fill={METAL_PANEL} stroke="#5d656e" strokeWidth="1.1" />
        <line x1="-4" y1="8" x2="-7" y2="19" stroke={METAL_EDGE} strokeWidth="2.4" strokeLinecap="round" />
        <line x1="0" y1="9" x2="0" y2="20" stroke={METAL_EDGE} strokeWidth="2.4" strokeLinecap="round" />
        <line x1="4" y1="8" x2="7" y2="19" stroke={METAL_EDGE} strokeWidth="2.4" strokeLinecap="round" />
      </g>
    )
  }
  return (
    <g>
      <rect x="-6" y="0" width="12" height="7" rx="2" fill={METAL_PANEL} stroke="#5d656e" strokeWidth="1" />
      <path d="M -4.5 7 V 18 H -1 M 4.5 7 V 18 H 1" fill="none" stroke={METAL_SHELL} strokeWidth="3" strokeLinecap="round" />
    </g>
  )
}

function RobotArms({
  armsId,
  servoActive,
  reducedMotion,
}: {
  armsId: string | null
  servoActive: boolean
  reducedMotion: boolean
}) {
  return (
    <g className="cb-robot-arms">
      {/* Side mounting rails */}
      <rect x="1040" y="254" width="8" height="34" rx="2" fill={METAL_JOINT} />
      <rect x="1140" y="254" width="8" height="34" rx="2" fill={METAL_JOINT} />

      {/* Left arm (at rest) */}
      <g transform="translate(1040, 268)">
        <circle r="7" fill={METAL_JOINT} stroke="#4e555e" strokeWidth="1.1" />
        <line x1="0" y1="3" x2="-6" y2="25" stroke={METAL_JOINT} strokeWidth="6.5" strokeLinecap="round" />
        <circle cx="-6" cy="25" r="5.5" fill={METAL_SHELL} stroke="#5c646d" strokeWidth="1" />
        <line x1="-6" y1="29" x2="-6" y2="46" stroke={METAL_SHELL} strokeWidth="7" strokeLinecap="round" />
        <g transform="translate(-6, 48)">
          <HandShape armsId={armsId} side={-1} />
        </g>
      </g>

      {/* Right arm (waves up when the arm servo circuit is active, staying inside the right bay) */}
      <g transform="translate(1146, 268)">
        {servoActive && (
          <g className="cb-motion-arrow">
            <path d="M 14 14 A 24 24 0 0 0 18 -24" fill="none" stroke="#8fe3a1" strokeWidth="2.2" strokeLinecap="round" />
            <polygon points="15,-30 23,-20 12,-19" fill="#8fe3a1" />
          </g>
        )}
        <g
          className={reducedMotion ? 'cb-robot-arm is-still' : 'cb-robot-arm'}
          style={{ transform: `rotate(${servoActive ? -148 : 0}deg)` }}
        >
          <circle r="7" fill={METAL_JOINT} stroke="#4e555e" strokeWidth="1.1" />
          <line x1="0" y1="3" x2="5" y2="25" stroke={METAL_JOINT} strokeWidth="6.5" strokeLinecap="round" />
          <circle cx="5" cy="25" r="5.5" fill={METAL_SHELL} stroke="#5c646d" strokeWidth="1" />
          <line x1="5" y1="29" x2="5" y2="46" stroke={METAL_SHELL} strokeWidth="7" strokeLinecap="round" />
          <g transform="translate(5, 48)">
            <HandShape armsId={armsId} side={1} />
          </g>
        </g>
      </g>
    </g>
  )
}

function SpinningHub({ cx, cy, r, rotorClass }: { cx: number; cy: number; r: number; rotorClass: string }) {
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      <g className={rotorClass}>
        <circle r={r} fill={METAL_PANEL} stroke="#5a626b" strokeWidth="1.2" />
        <line x1={-r + 2} y1="0" x2={r - 2} y2="0" stroke="#31363c" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="0" y1={-r + 2} x2="0" y2={r - 2} stroke="#31363c" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="0" cy={-r * 0.55} r={Math.max(1.8, r * 0.16)} fill="#d2463a" />
        <circle r={Math.max(2.2, r * 0.25)} fill={METAL_EDGE} />
      </g>
    </g>
  )
}

function RobotWheels({
  wheelsId,
  motorDir,
  reducedMotion,
}: {
  wheelsId: string | null
  motorDir: 'fwd' | 'rev' | 'stop'
  reducedMotion: boolean
}) {
  const rotorClass = motorDir === 'stop' || reducedMotion
    ? 'cb-rotor'
    : motorDir === 'fwd'
      ? 'cb-rotor is-fwd'
      : 'cb-rotor is-rev'

  return (
    <g className="cb-robot-wheels">
      {/* Chassis bed */}
      <rect x="1046" y="368" width="96" height="14" rx="4" fill={METAL_JOINT} stroke="#4e555e" strokeWidth="1.2" />

      {wheelsId === 'tracks' ? (
        <g>
          {/* Left and right caterpillar tracks */}
          {([1056, 1132] as const).map(cx => (
            <g key={cx}>
              <rect x={cx - 18} y="382" width="36" height="68" rx="16" fill={RUBBER} stroke="#4b5058" strokeWidth="1.6" />
              {[392, 404, 416, 428, 440].map(ty => (
                <line key={ty} x1={cx - 18} y1={ty} x2={cx + 18} y2={ty} stroke="#16181b" strokeWidth="2" />
              ))}
              <rect x={cx - 12} y="388" width="24" height="56" rx="11" fill={METAL_SHELL} stroke="#5d656e" strokeWidth="1" />
              <SpinningHub cx={cx} cy={400} r={8.5} rotorClass={rotorClass} />
              <SpinningHub cx={cx} cy={432} r={8.5} rotorClass={rotorClass} />
            </g>
          ))}
          <rect x="1074" y="408" width="40" height="10" rx="2" fill={METAL_JOINT} />
        </g>
      ) : wheelsId === 'duo' ? (
        <g>
          {/* Mudguards over two large rubber tyres */}
          {([-1, 1] as const).map(side => {
            const cx = 1094 + side * 48
            return (
              <g key={side}>
                <path
                  d={`M ${cx - 18} 386 Q ${cx} 372 ${cx + 18} 386`}
                  fill="none"
                  stroke={METAL_SHELL}
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <circle cx={cx} cy="418" r="29" fill={RUBBER} stroke="#4b5058" strokeWidth="1.8" />
                <SpinningHub cx={cx} cy={418} r={17} rotorClass={rotorClass} />
              </g>
            )
          })}
          <rect x="1068" y="413" width="52" height="10" rx="3" fill={METAL_JOINT} />
        </g>
      ) : wheelsId === 'rover' ? (
        <g>
          {/* Rocker-bogie struts and six small wheels */}
          {([-1, 1] as const).map(side => {
            const wx = 1094 + side * 46
            return (
              <g key={side}>
                <path
                  d={`M ${1094 + side * 32} 382 L ${wx} 396 L ${wx} 438`}
                  fill="none"
                  stroke={METAL_EDGE}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {[394, 417, 440].map(wy => (
                  <g key={wy}>
                    <circle cx={wx} cy={wy} r="11" fill={RUBBER} stroke="#4e545c" strokeWidth="1.3" />
                    <SpinningHub cx={wx} cy={wy} r={6.5} rotorClass={rotorClass} />
                  </g>
                ))}
              </g>
            )
          })}
          <rect x="1062" y="382" width="64" height="10" rx="3" fill={METAL_PANEL} />
        </g>
      ) : (
        /* Plain wheels when no robot is built yet */
        <g>
          <rect x="1058" y="408" width="72" height="10" rx="3" fill={METAL_JOINT} />
          {([1056, 1132] as const).map(cx => (
            <g key={cx}>
              <circle cx={cx} cy="414" r="24" fill={RUBBER} stroke="#4b5058" strokeWidth="1.6" />
              <SpinningHub cx={cx} cy={414} r={14} rotorClass={rotorClass} />
            </g>
          ))}
        </g>
      )}

      {/* Direction arrow under wheels (also serves as primary indicator under prefers-reduced-motion) */}
      {motorDir !== 'stop' && (
        <g className="cb-motion-arrow" transform="translate(1094, 464)">
          {motorDir === 'fwd' ? (
            <>
              <line x1="-26" y1="0" x2="22" y2="0" stroke="#8fe3a1" strokeWidth="2.4" strokeLinecap="round" />
              <polygon points="30,0 18,-6 18,6" fill="#8fe3a1" />
            </>
          ) : (
            <>
              <line x1="26" y1="0" x2="-22" y2="0" stroke="#f0b65a" strokeWidth="2.4" strokeLinecap="round" />
              <polygon points="-30,0 -18,-6 -18,6" fill="#f0b65a" />
            </>
          )}
        </g>
      )}
    </g>
  )
}

export function RobotDevice({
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
}: RobotDeviceProps) {
  const mcuRunning = Boolean(power && solution?.mcu.running)
  const mcuBrownout = Boolean(power && solution?.mcu.brownout)

  const motorAmps = power && solution ? solution.motor.amps : 0
  const motorDir: 'fwd' | 'rev' | 'stop' = Math.abs(motorAmps) >= MOTOR_TURN_AMPS
    ? (motorAmps > 0 ? 'fwd' : 'rev')
    : 'stop'

  const servoActive = Boolean(power && solution?.servo.active && !solution.mcu.brownout)
  const sensorTriggered = Boolean(power && solution?.sensor.triggered)
  const sensorPowered = Boolean(power && solution?.sensor.powered)

  // Robot eyes follow the live LED current on the breadboard; on later circuits, stay softly lit once eyes are passed.
  let maxLedAmps = 0
  if (power && solution) {
    for (const part of bench.parts) {
      if (part.kind !== 'led' || isPartDead(bench, part.id)) continue
      const amps = solution.parts[part.id]?.amps ?? 0
      if (amps > maxLedAmps) maxLedAmps = amps
    }
  }
  const ledLit = maxLedAmps >= 0.001
  const eyeBrightness = ledLit
    ? Math.min(1, Math.max(0.4, maxLedAmps / 0.012))
    : circuitId !== 'eyes' && mcuRunning && passed.includes('eyes')
      ? 0.55
      : 0

  const headId = robot && findRobotPart('head', robot.parts.head.id) ? robot.parts.head.id : null
  const bodyId = robot && findRobotPart('body', robot.parts.body.id) ? robot.parts.body.id : null
  const armsId = robot && findRobotPart('arms', robot.parts.arms.id) ? robot.parts.arms.id : null
  const wheelsId = robot && findRobotPart('wheels', robot.parts.wheels.id) ? robot.parts.wheels.id : null

  const painted = (slot: RobotSlot) => ({ '--part': robot?.parts[slot].colour ?? BARE_METAL }) as CSSProperties
  const bayTitle = robot
    ? (robot.name ? robot.name.toUpperCase() : UI_WORDS.yourRobotLabel[lang])
    : UI_WORDS.plainRobotLabel[lang]

  const dimActive = guidePoints !== null && guidePoints.size > 0
  const hasMotorGuide = dimActive && [...guidePoints].some(p => p.startsWith('motor.'))
  const hasServoGuide = dimActive && [...guidePoints].some(p => p.startsWith('servo.'))
  const hasSensorGuide = dimActive && [...guidePoints].some(p => p.startsWith('sensor.'))
  const robotBayDim = dimActive && !hasMotorGuide && !hasServoGuide && !hasSensorGuide

  const blockOpacity = (activeBlock: boolean) => (!dimActive || robotBayDim || activeBlock ? 1 : 0.36)
  const termOpacity = (term: Terminal, activeBlock: boolean) =>
    !dimActive || robotBayDim || !activeBlock || guidePoints.has(term) ? 1 : 0.42

  const highlightFor = (point: Point) => {
    if (pendingFrom === point) return 'pending'
    if (hoveredPoint === point) return 'hover'
    if (litPoints.has(point)) return 'lit'
    return null
  }

  return (
    <g className={robotBayDim ? 'cb-robot-bay is-dimmed' : 'cb-robot-bay'}>
      {/* Right-side robot test bay housing */}
      <rect x="944" y="24" width="236" height="588" rx="8" fill="#21252a" stroke="#424952" strokeWidth="1.5" />
      <rect x="1014" y="54" width="158" height="436" rx="6" fill="#181c20" stroke="#313740" strokeWidth="1" />
      <text x="1168" y="44" textAnchor="end" className="cb-engraving">{bayTitle}</text>

      {/* Cable harnesses from the three terminal blocks into the robot */}
      <g opacity={blockOpacity(hasMotorGuide)}>
        <path d="M 964 92 C 1002 92, 1004 396, 1048 402" fill="none" stroke="#c96b2b" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M 964 136 C 996 136, 998 416, 1048 418" fill="none" stroke="#b9b5aa" strokeWidth="2.6" strokeLinecap="round" />
      </g>
      <g opacity={blockOpacity(hasServoGuide)}>
        <path d="M 964 274 C 998 274, 1012 288, 1048 290" fill="none" stroke="#e09a30" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M 964 314 C 998 314, 1012 302, 1048 302" fill="none" stroke="#cc3f35" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M 964 354 C 998 354, 1012 316, 1048 314" fill="none" stroke="#5b4636" strokeWidth="2.5" strokeLinecap="round" />
      </g>
      <g opacity={blockOpacity(hasSensorGuide)}>
        <path d="M 964 474 C 1004 474, 1014 344, 1066 344" fill="none" stroke="#cc3f35" strokeWidth="2" strokeLinecap="round" />
        <path d="M 964 508 C 1008 508, 1018 350, 1066 350" fill="none" stroke="#3c7bd4" strokeWidth="2" strokeLinecap="round" />
        <path d="M 964 542 C 1012 542, 1022 356, 1066 356" fill="none" stroke="#3da862" strokeWidth="2" strokeLinecap="round" />
        <path d="M 964 576 C 1016 576, 1026 362, 1066 362" fill="none" stroke="#454a52" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Stand pad shadow */}
      <ellipse cx="1094" cy="454" rx="58" ry="8" fill="rgb(0 0 0 / 0.35)" />

      {/* Visitor's own robot parts */}
      <g style={painted('wheels')}>
        <RobotWheels wheelsId={wheelsId} motorDir={motorDir} reducedMotion={reducedMotion} />
      </g>
      <g style={painted('arms')}>
        <RobotArms armsId={armsId} servoActive={servoActive} reducedMotion={reducedMotion} />
      </g>
      <g style={painted('body')}>
        <RobotBody
          bodyId={bodyId}
          mcuRunning={mcuRunning}
          sensorPowered={sensorPowered}
          sensorTriggered={sensorTriggered}
          reducedMotion={reducedMotion}
        />
      </g>
      <g style={painted('head')}>
        <RobotHead
          headId={headId}
          eyeBrightness={eyeBrightness}
          redEyes={ledLit}
          mcuRunning={mcuRunning}
          mcuBrownout={mcuBrownout}
          reducedMotion={reducedMotion}
        />
      </g>

      {/* Live status readouts below the robot (clear of all three terminal headers) */}
      <g transform="translate(1026, 498)">
        {motorDir !== 'stop' && (
          <g transform="translate(0, 0)">
            <rect width="136" height="20" rx="4" fill="#182b1e" stroke={motorDir === 'fwd' ? '#6cc782' : '#e0a94d'} strokeWidth="1.1" />
            <text x="68" y="13.5" textAnchor="middle" className="cb-badge-ok">
              {motorDir === 'fwd' ? `↻ ${UI_WORDS.fwd[lang]}` : `↺ ${UI_WORDS.rev[lang]}`}
            </text>
          </g>
        )}
        {servoActive && (
          <g transform="translate(0, 26)">
            <rect width="136" height="20" rx="4" fill="#182b1e" stroke="#6cc782" strokeWidth="1.1" />
            <text x="68" y="13.5" textAnchor="middle" className="cb-badge-ok">
              → {UI_WORDS.swing[lang]}
            </text>
          </g>
        )}
        {sensorTriggered && (
          <g transform="translate(0, 52)">
            <rect width="136" height="20" rx="4" fill="#182b1e" stroke="#6cc782" strokeWidth="1.1" />
            <text x="68" y="13.5" textAnchor="middle" className="cb-badge-ok">
              {UI_WORDS.ping[lang]}
            </text>
          </g>
        )}
        {mcuBrownout && (
          <g transform="translate(0, 78)">
            <rect width="136" height="20" rx="4" fill="#3f1e18" stroke="#e0674f" strokeWidth="1.1" />
            <text x="68" y="13.5" textAnchor="middle" className="cb-badge-warn">
              {UI_WORDS.brownout[lang]}
            </text>
          </g>
        )}
      </g>

      {/* ── Cable 1: Wheels terminals (M1, M2) ──────────────────────────────── */}
      <g opacity={blockOpacity(hasMotorGuide)}>
        <text x="950" y="68" className="cb-engraving-dim">{UI_WORDS.robotWheelsCable[lang]}</text>
        {WHEEL_TERMINALS.map(term => {
          const p = pointAt(term)
          const hl = highlightFor(term)
          return (
            <g key={term} className="cb-terminal" opacity={termOpacity(term, hasMotorGuide)}>
              {hl && <circle cx={p.x} cy={p.y} r="12.5" className={`cb-pt-ring is-${hl}`} />}
              <rect x={p.x - 7} y={p.y - 7} width="14" height="14" rx="2.5" fill="#181b1e" stroke="#59606a" strokeWidth="1.1" />
              <circle cx={p.x} cy={p.y} r="3.6" fill="#caa44c" />
              <text x={p.x + 15} y={p.y + 4} className="cb-silk-pin">{printedTerminal(term)}</text>
            </g>
          )
        })}
      </g>

      {/* ── Cable 2: Arm servo terminals (SIG, 5V, GND) ─────────────────────── */}
      <g opacity={blockOpacity(hasServoGuide)}>
        <text x="950" y="250" className="cb-engraving-dim">{UI_WORDS.robotArmCable[lang]}</text>
        {ARM_TERMINALS.map(term => {
          const p = pointAt(term)
          const hl = highlightFor(term)
          return (
            <g key={term} className="cb-terminal" opacity={termOpacity(term, hasServoGuide)}>
              {hl && <circle cx={p.x} cy={p.y} r="12.5" className={`cb-pt-ring is-${hl}`} />}
              <rect x={p.x - 7} y={p.y - 7} width="14" height="14" rx="2.5" fill="#181b1e" stroke="#59606a" strokeWidth="1.1" />
              <circle cx={p.x} cy={p.y} r="3.6" fill="#caa44c" />
              <text x={p.x + 15} y={p.y + 4} className="cb-silk-pin">{printedTerminal(term)}</text>
            </g>
          )
        })}
      </g>

      {/* ── Cable 3: Distance sensor terminals (VCC, TRIG, ECHO, GND) ───────── */}
      <g opacity={blockOpacity(hasSensorGuide)}>
        <text x="950" y="452" className="cb-engraving-dim">{UI_WORDS.robotSenseCable[lang]}</text>
        <rect x="948" y="462" width="20" height="126" rx="3" fill="#181a1d" stroke="#3b4047" strokeWidth="1" />
        {SENSE_TERMINALS.map(term => {
          const p = pointAt(term)
          const hl = highlightFor(term)
          return (
            <g key={term} className="cb-terminal" opacity={termOpacity(term, hasSensorGuide)}>
              {hl && <circle cx={p.x} cy={p.y} r="12" className={`cb-pt-ring is-${hl}`} />}
              <rect x={p.x - 5.5} y={p.y - 5.5} width="11" height="11" rx="1.6" fill="#272b30" stroke="#4f565f" strokeWidth="0.9" />
              <rect x={p.x - 2.8} y={p.y - 2.8} width="5.6" height="5.6" rx="0.6" fill="#c9a44c" />
              <text x={p.x + 14} y={p.y + 4} className="cb-silk-pin">{printedTerminal(term)}</text>
            </g>
          )
        })}
      </g>
    </g>
  )
}
