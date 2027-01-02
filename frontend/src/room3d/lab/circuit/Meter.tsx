import { Volume2, X } from 'lucide-react'
import type { Lang } from '../../../shared/i18n'
import type { Point } from '../../../shared/circuit/board'
import type { MeterReading, Tool } from './benchGame'
import { shortPointLabel, UI_WORDS } from './words'

/*
 * Bench multimeter control strip: sage-grey LCD (DC volts with power on, continuity with
 * power off) and red / black probe buttons that tell which point each probe sits on.
 */

export interface MeterProps {
  lang: Lang
  reading: MeterReading
  tool: Tool
  probes: { red: Point | null; black: Point | null }
  onPickProbe: (probe: 'probe-red' | 'probe-black') => void
  onClearProbes: () => void
}

function formatVolts(volts: number): string {
  const clean = Math.abs(volts) < 0.005 ? 0 : volts
  return `${clean.toFixed(2)} V`
}

export function Meter({
  lang,
  reading,
  tool,
  probes,
  onPickProbe,
  onClearProbes,
}: MeterProps) {
  const isVolts = reading.mode === 'volts'
  const hasAnyProbe = probes.red !== null || probes.black !== null

  return (
    <div className="cb-meter" role="group" aria-label={UI_WORDS.meter[lang]}>
      <div className="cb-meter-lcd" aria-live="polite">
        <span className="cb-meter-mode">
          {isVolts ? UI_WORDS.voltsMode[lang] : UI_WORDS.contMode[lang]}
        </span>
        {isVolts ? (
          <output className="cb-meter-value">{formatVolts(reading.volts ?? 0)}</output>
        ) : reading.beeps ? (
          <output className="cb-meter-value is-beep">
            <Volume2 size={13} strokeWidth={2.2} aria-hidden="true" />
            <span>0.0 Ω</span>
            <span className="sr-only"> {UI_WORDS.beep[lang]}</span>
          </output>
        ) : (
          <output className="cb-meter-value">OL</output>
        )}
      </div>

      <div className="cb-meter-probes">
        <button
          type="button"
          className="popup-btn cb-probe-btn is-red"
          aria-pressed={tool === 'probe-red'}
          onClick={() => onPickProbe('probe-red')}
        >
          <i className="cb-probe-dot is-red" aria-hidden="true" />
          <span>{UI_WORDS.redProbe[lang]}</span>
          {probes.red && <small>{shortPointLabel(probes.red, lang)}</small>}
        </button>

        <button
          type="button"
          className="popup-btn cb-probe-btn is-black"
          aria-pressed={tool === 'probe-black'}
          onClick={() => onPickProbe('probe-black')}
        >
          <i className="cb-probe-dot is-black" aria-hidden="true" />
          <span>{UI_WORDS.blackProbe[lang]}</span>
          {probes.black && <small>{shortPointLabel(probes.black, lang)}</small>}
        </button>

        {hasAnyProbe && (
          <button
            type="button"
            className="popup-btn is-icon cb-probe-clear"
            title={UI_WORDS.liftProbes[lang]}
            aria-label={UI_WORDS.liftProbes[lang]}
            onClick={onClearProbes}
          >
            <X size={13} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  )
}
