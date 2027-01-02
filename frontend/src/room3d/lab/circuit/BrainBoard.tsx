import type { Lang } from '../../../shared/i18n'
import { CIRCUIT_IDS, type CircuitId } from '../../../shared/circuit/circuits'
import { MODULE_META, UI_WORDS } from './words'

/*
 * Top-down drawing of the robot's green brain PCB (the cartridge fitted into its head in 3D),
 * showing five module bays that click into place and light up as each circuit passes.
 */

export interface BrainBoardProps {
  lang: Lang
  passed: readonly CircuitId[]
  currentId: CircuitId
  justPassedId: CircuitId | null
  reducedMotion: boolean
  large?: boolean
}

function ModuleGlyph({ id, lit }: { id: CircuitId; lit: boolean }) {
  const stroke = lit ? '#b8f0c3' : '#5f7a68'
  const fill = lit ? '#8be09e' : '#4a6453'
  switch (id) {
    case 'power':
      return <path d="M 1 -7 L -4 1 L 0 1 L -1 7 L 4 -1 L 0 -1 Z" fill={fill} />
    case 'eyes':
      return (
        <g fill="none" stroke={stroke} strokeWidth="1.4">
          <path d="M -7 0 Q 0 -6 7 0 Q 0 6 -7 0 Z" />
          <circle cx="0" cy="0" r="2.2" fill={fill} stroke="none" />
        </g>
      )
    case 'wheels':
      return (
        <g fill="none" stroke={stroke} strokeWidth="1.4">
          <circle cx="0" cy="0" r="6" />
          <circle cx="0" cy="0" r="2" fill={fill} stroke="none" />
          <line x1="-6" y1="0" x2="6" y2="0" />
          <line x1="0" y1="-6" x2="0" y2="6" />
        </g>
      )
    case 'arms':
      return (
        <g fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M -5 5 L -1 -1 L 5 -4" />
          <circle cx="-1" cy="-1" r="1.6" fill={fill} stroke="none" />
          <path d="M 3 -6 L 6 -5 L 5 -2" />
        </g>
      )
    case 'sense':
      return (
        <g fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round">
          <circle cx="-4" cy="0" r="1.8" fill={fill} stroke="none" />
          <path d="M 0 -3.5 A 4.5 4.5 0 0 1 0 3.5" />
          <path d="M 3.5 -6 A 7.5 7.5 0 0 1 3.5 6" />
        </g>
      )
  }
}

export function BrainBoard({
  lang,
  passed,
  currentId,
  justPassedId,
  reducedMotion,
  large = false,
}: BrainBoardProps) {
  const allDone = CIRCUIT_IDS.every(id => passed.includes(id))
  const slotWidth = 42
  const slotGap = 6
  const startX = 13

  return (
    <svg
      viewBox="0 0 260 92"
      className={`cb-brain-svg${large ? ' is-large' : ''}`}
      role="img"
      aria-label={`${UI_WORDS.brainBoardAria[lang]}: ${passed.length}/${CIRCUIT_IDS.length}`}
    >
      {/* Brushed silver top grip bar (matches robotBrainModel in 3D) */}
      <rect x="44" y="2" width="172" height="10" rx="3.5" fill="#9ea6af" stroke="#646d76" strokeWidth="1" />
      <rect x="64" y="5" width="132" height="3" rx="1.5" fill="#707882" />

      {/* Green PCB cartridge body */}
      <rect x="6" y="10" width="248" height="72" rx="6" fill="#1b5438" stroke="#2d7a53" strokeWidth="1.5" />

      {/* Subtle copper traces */}
      <g stroke="#246c48" strokeWidth="1.2" fill="none">
        {CIRCUIT_IDS.map((id, i) => {
          const cx = startX + i * (slotWidth + slotGap) + slotWidth / 2
          return <path key={id} d={`M ${cx} 22 L ${cx} 74`} />
        })}
      </g>

      {/* Gold edge connector fingers at the bottom that slide into the robot head */}
      {Array.from({ length: 11 }, (_, i) => (
        <rect
          key={i}
          x={28 + i * 19}
          y="76"
          width="10"
          height="13"
          rx="1.5"
          fill="#d9b04c"
          stroke="#96772c"
          strokeWidth="0.7"
        />
      ))}

      {/* Master ready lamp in upper-right corner when all 5 modules are in */}
      <circle
        cx="244"
        cy="18"
        r="3.2"
        className={allDone ? 'cb-brain-lamp is-master' : 'cb-brain-lamp'}
      />

      {/* Five module slots, each with its own status lamp */}
      {CIRCUIT_IDS.map((id, i) => {
        const x = startX + i * (slotWidth + slotGap)
        const cx = x + slotWidth / 2
        const done = passed.includes(id)
        const active = !large && id === currentId && !done
        const justDropped = id === justPassedId && !reducedMotion
        const label = MODULE_META[id].module[lang]

        return (
          <g key={id}>
            <title>{label}</title>
            {/* Status LED over each bay */}
            <circle
              cx={cx}
              cy="19"
              r="2.8"
              className={done ? 'cb-brain-lamp is-on' : active ? 'cb-brain-lamp is-active' : 'cb-brain-lamp'}
            />

            {/* Empty PCB footprint bay */}
            <rect
              x={x}
              y="26"
              width={slotWidth}
              height="44"
              rx="4"
              fill="#143c28"
              stroke={active ? '#f5cb5c' : '#2d724e'}
              strokeWidth={active ? 1.5 : 1}
              strokeDasharray={done ? undefined : '3 2.5'}
            />
            {/* Solder pads visible when empty */}
            {!done && (
              <g fill="#a38a49" opacity="0.65">
                {[32, 42, 52, 62].map(py => (
                  <g key={py}>
                    <rect x={x + 2} y={py} width="3" height="2" rx="0.5" />
                    <rect x={x + slotWidth - 5} y={py} width="3" height="2" rx="0.5" />
                  </g>
                ))}
              </g>
            )}

            {/* Fitted module chip drops in once passed */}
            {done ? (
              <g className={justDropped ? 'cb-brain-module is-drop' : 'cb-brain-module'}>
                <rect
                  x={x + 3}
                  y="29"
                  width={slotWidth - 6}
                  height="38"
                  rx="3"
                  fill="#22272c"
                  stroke="#6cc782"
                  strokeWidth="1.2"
                />
                {/* Tiny metallic pins along sides */}
                {[35, 44, 53, 60].map(py => (
                  <g key={py} fill="#c0c7cf">
                    <rect x={x + 1} y={py} width="2.2" height="2" />
                    <rect x={x + slotWidth - 3.2} y={py} width="2.2" height="2" />
                  </g>
                ))}
                <g transform={`translate(${cx}, 48)`}>
                  <ModuleGlyph id={id} lit />
                </g>
              </g>
            ) : (
              <g transform={`translate(${cx}, 48)`} opacity={active ? 0.9 : 0.45}>
                <ModuleGlyph id={id} lit={false} />
              </g>
            )}
          </g>
        )
      })}
    </svg>
  )
}
