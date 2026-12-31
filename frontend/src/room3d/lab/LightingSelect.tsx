import { ChevronDown, Moon, Sun, Sunrise, Sunset } from 'lucide-react'
import { lightingModes } from '../scene/lighting'
import { useVision } from './VisionContext'

const names = {
  en: { auto: 'Auto', morning: 'Morning', day: 'Day', sunset: 'Sunset', night: 'Night' },
  vi: { auto: 'Tự động', morning: 'Sáng', day: 'Ngày', sunset: 'Chiều', night: 'Đêm' },
}
const icons = { morning: Sunrise, day: Sun, sunset: Sunset, night: Moon }

export function LightingSelect() {
  const { lighting, daypart, lang, applyLightingPreset } = useVision()
  const Icon = icons[daypart]
  const title = lang === 'vi' ? 'Chế độ ánh sáng' : 'Lighting mode'
  const tooltip = `${title}: ${names[lang][lighting.preset]}${lighting.preset === 'auto' ? ` (${names[lang][daypart]})` : ''}`
  return (
    <label className="lighting-select ui-btn ui-btn--secondary" title={tooltip}>
      <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
      <span aria-hidden="true" className="lighting-value">
        {names[lang][lighting.preset]}
      </span>
      <select aria-label={title} value={lighting.preset} onChange={event => {
        const mode = lightingModes.find(value => value === event.currentTarget.value)
        if (mode) applyLightingPreset(mode)
      }}>
        {lightingModes.map(mode => (
          <option value={mode} key={mode}>
            {names[lang][mode]}
          </option>
        ))}
      </select>
      <ChevronDown size={12} strokeWidth={1.75} aria-hidden="true" />
    </label>
  )
}
