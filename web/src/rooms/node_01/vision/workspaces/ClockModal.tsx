import { useEffect, useState } from 'react'
import { useVision } from '../VisionContext'
import { WorkspaceDialog } from './WorkspaceDialog'

export default function ClockModal() {
  const { lang, clock24h, setClock24h } = useVision()
  const vi = lang === 'vi'
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const locale = vi ? 'vi-VN' : 'en-US'
  const timeText = now.toLocaleTimeString(locale, {
    hour12: !clock24h,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
  const dateText = now.toLocaleDateString(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local'

  return (
    <WorkspaceDialog
      title={vi ? 'Đồng hồ' : 'Desk Clock'}
      compact
      headerExtra={<span className="ws-path">{tz}</span>}
    >
      <div className="ws-card" style={{ alignItems: 'center', textAlign: 'center', gap: 12, padding: '22px 16px' }}>
        <div className="ws-clock-readout">{timeText}</div>
        <div className="ws-muted">{dateText}</div>
        <div className="ws-chip-row" style={{ marginTop: 4 }}>
          <button type="button" className="ws-chip" aria-pressed={clock24h} onClick={() => setClock24h(true)}>
            24h
          </button>
          <button type="button" className="ws-chip" aria-pressed={!clock24h} onClick={() => setClock24h(false)}>
            12h
          </button>
        </div>
      </div>
    </WorkspaceDialog>
  )
}
