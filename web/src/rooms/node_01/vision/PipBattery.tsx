import { Zap } from 'lucide-react'
import type { Lang } from '../../../i18n'
import { batteryBars, type PipBatterySnapshot } from '../../../pip'

/** PIP's battery at a glance: three bars, red when low, a bolt while it charges. No number. */
export function PipBattery({ battery, lang }: { battery: PipBatterySnapshot; lang: Lang }) {
  const { energy, charging, low } = battery
  const bars = batteryBars(energy)
  const vi = lang === 'vi'
  const label = `${vi ? `Pin PIP: ${bars}/3 vạch` : `PIP battery: ${bars} of 3 bars`}${low ? (vi ? ', sắp hết' : ', low') : ''}${charging ? (vi ? ', đang sạc' : ', charging') : ''}`
  return (
    <span className={`pip-battery${low ? ' is-low' : ''}${charging ? ' is-charging' : ''}`} role="img" aria-label={label}>
      <span className="pip-battery-shell">
        {[1, 2, 3].map(n => <span key={n} className={n <= bars ? 'is-on' : undefined} />)}
      </span>
      {charging && <Zap size={10} strokeWidth={0} fill="currentColor" aria-hidden="true" />}
    </span>
  )
}
