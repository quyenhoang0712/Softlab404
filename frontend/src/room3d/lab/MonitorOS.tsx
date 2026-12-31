import { useRef } from 'react'
import { usePublicControls } from '../../shared/config/publicControls'
import { VisionScreen } from './VisionScreen'
import { VisionBridge, type VisionContextValue } from './VisionContext'

/** The main display: black until the Mac Studio's power button turns it on, and black again while the room sleeps. A click opens it either way. */
export function MonitorOS({ vision, onHoverChange, onActivate }: {
  vision: VisionContextValue
  onHoverChange?: (hovered: boolean) => void
  onActivate?: () => void
}) {
  const { controls } = usePublicControls()
  const downPos = useRef<{ x: number; y: number } | null>(null)
  const canOpen = controls.vision_workspace !== false
  const vi = vision.lang === 'vi'
  const lit = vision.screenOn && !vision.asleep
  const camStatus = vision.webcam.state.status

  const statusLabel = !canOpen
    ? (vi ? 'CAMERA NGOẠI TUYẾN' : 'CAMERA OFFLINE')
    : camStatus === 'live'
      ? (vi ? 'CAMERA HOẠT ĐỘNG' : 'CAMERA LIVE')
      : camStatus === 'requesting'
        ? (vi ? 'ĐANG KẾT NỐI CAMERA' : 'CAMERA REQUESTING')
        : camStatus === 'error'
          ? (vi ? 'CAMERA CHƯA SẴN SÀNG' : 'CAMERA UNAVAILABLE')
          : (vi ? 'CAMERA CHỜ' : 'CAMERA STANDBY')

  return <VisionBridge value={vision}>
    <div
      className={`monitor-os${lit ? '' : ' is-off'}`}
      style={{ cursor: canOpen ? 'pointer' : 'default' }}
      onPointerDown={e => {
        downPos.current = { x: e.clientX, y: e.clientY }
        e.stopPropagation()
      }}
      onClick={e => {
        e.stopPropagation()
        if (!canOpen) return
        const start = downPos.current
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return
        onHoverChange?.(false)
        onActivate?.()
      }}
      onMouseEnter={() => { if (canOpen) onHoverChange?.(true) }}
      onMouseLeave={() => onHoverChange?.(false)}
    >
      {lit && <>
        <header className="monitor-standby-head">
          <span className="monitor-standby-brand">VISION STUDIO</span>
          <span className="monitor-standby-node">NODE_01</span>
        </header>
        <VisionScreen />
        <footer className="monitor-standby-foot">
          <span className="monitor-standby-status" data-state={canOpen ? camStatus : 'offline'}>
            {statusLabel}
          </span>
          <span className="monitor-standby-hint">
            {canOpen ? (vi ? 'Nhấn để mở' : 'Click to open') : '—'}
          </span>
        </footer>
      </>}
    </div>
  </VisionBridge>
}
