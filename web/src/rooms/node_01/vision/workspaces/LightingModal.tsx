import { RotateCcw } from 'lucide-react'
import { LightingSelect } from '../LightingSelect'
import { DEFAULT_LIGHTING, useVision } from '../VisionContext'
import { WorkspaceDialog } from './WorkspaceDialog'

export default function LightingModal() {
  const { lang, lighting, setLighting, applyLightingPreset } = useVision()
  const vi = lang === 'vi'

  return (
    <WorkspaceDialog
      title={vi ? 'Ánh sáng Phòng' : 'Room Lighting'}
      compact
      headerExtra={
        <button
          type="button"
          className="ws-chip"
          onClick={() => {
            applyLightingPreset(DEFAULT_LIGHTING.preset)
            setLighting({
              lightBarOn: DEFAULT_LIGHTING.lightBarOn,
              deskLampOn: DEFAULT_LIGHTING.deskLampOn,
              benchLampOn: DEFAULT_LIGHTING.benchLampOn,
              brightness: DEFAULT_LIGHTING.brightness,
              warmth: DEFAULT_LIGHTING.warmth,
            })
          }}
          title={vi ? 'Đặt lại mặc định' : 'Reset lighting'}
        >
          <RotateCcw size={13} aria-hidden="true" />
          <span>{vi ? 'Mặc định' : 'Reset'}</span>
        </button>
      }
    >
      <div className="ws-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <LightingSelect />
          <div className="ws-chip-row">
            <button
              type="button"
              className="ws-chip"
              aria-pressed={lighting.deskLampOn}
              onClick={() => setLighting({ deskLampOn: !lighting.deskLampOn })}
            >
              {vi ? 'Đèn bàn' : 'Desk Lamp'}: {lighting.deskLampOn ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className="ws-chip"
              aria-pressed={lighting.lightBarOn}
              onClick={() => setLighting({ lightBarOn: !lighting.lightBarOn })}
            >
              {vi ? 'Thanh đèn' : 'Light Bar'}: {lighting.lightBarOn ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              className="ws-chip"
              aria-pressed={lighting.benchLampOn}
              onClick={() => setLighting({ benchLampOn: !lighting.benchLampOn })}
            >
              {vi ? 'Đèn bàn lab' : 'Bench Lamp'}: {lighting.benchLampOn ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </div>

      <div className="ws-card">
        <div className="ws-range-row">
          <div className="ws-range-label">
            <label htmlFor="lighting-brightness">{vi ? 'Độ sáng' : 'Brightness'}</label>
            <span>{Math.round(lighting.brightness * 100)}%</span>
          </div>
          <input
            id="lighting-brightness"
            type="range"
            className="ws-slider"
            min={0.4}
            max={1.35}
            step={0.05}
            value={lighting.brightness}
            onChange={e => setLighting({ brightness: Number(e.target.value) })}
          />
        </div>

        <div className="ws-range-row">
          <div className="ws-range-label">
            <label htmlFor="lighting-warmth">{vi ? 'Nhiệt độ màu' : 'Warmth'}</label>
            <span>{Math.round(4200 - lighting.warmth * 1500)} K</span>
          </div>
          <input
            id="lighting-warmth"
            type="range"
            className="ws-slider"
            min={0}
            max={1}
            step={0.05}
            value={lighting.warmth}
            onChange={e => setLighting({ warmth: Number(e.target.value) })}
          />
        </div>
      </div>
    </WorkspaceDialog>
  )
}
