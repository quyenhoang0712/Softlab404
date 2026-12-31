import { useRef } from 'react'
import { usePublicControls } from '../../shared/config/publicControls'
import { VisionScreen } from './VisionScreen'
import { VisionBridge, type VisionContextValue } from './VisionContext'

// 21-point MediaPipe hand topology in normalized SVG coordinates (viewBox 0 0 220 180)
const STANDBY_POINTS: readonly (readonly [number, number])[] = [
  [110, 152], // 0 wrist
  [84, 138], [66, 118], [54, 98], [46, 80],     // 1-4 thumb
  [88, 102], [80, 72], [75, 50], [72, 32],      // 5-8 index
  [106, 96], [105, 62], [105, 38], [105, 20],   // 9-12 middle
  [124, 100], [128, 68], [131, 46], [133, 29],  // 13-16 ring
  [142, 110], [150, 86], [156, 68], [161, 53],  // 17-20 pinky
]

const STANDBY_CHAINS: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [5, 9, 10, 11, 12],
  [9, 13, 14, 15, 16],
  [13, 17, 18, 19, 20],
  [17, 0],
]

export function MonitorOS({ vision, onHoverChange, onActivate }: {
  vision: VisionContextValue
  onHoverChange?: (hovered: boolean) => void
  onActivate?: () => void
}) {
  const { controls } = usePublicControls()
  const downPos = useRef<{ x: number; y: number } | null>(null)
  const canOpen = controls.vision_workspace !== false
  const vi = vision.lang === 'vi'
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
      className={`monitor-os monitor-standby${vision.screenOn ? ' is-on' : ''}${vision.asleep ? ' is-asleep' : ''}`}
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
      <header className="monitor-standby-head">
        <span className="monitor-standby-brand">VISION STUDIO</span>
        <span className="monitor-standby-node">NODE_01</span>
      </header>

      {vision.screenOn ? <VisionScreen /> : <div className="monitor-standby-stage" aria-hidden="true">
        <div className="monitor-standby-scan" />
        <svg className="monitor-standby-svg" viewBox="0 0 220 180" fill="none">
          <g className="monitor-standby-hand">
            {STANDBY_CHAINS.map((chain, idx) => (
              <polyline
                key={idx}
                className="monitor-standby-bone"
                points={chain.map(i => `${STANDBY_POINTS[i][0]},${STANDBY_POINTS[i][1]}`).join(' ')}
              />
            ))}
            {STANDBY_POINTS.map(([x, y], idx) => (
              <circle
                key={idx}
                cx={x}
                cy={y}
                r={idx === 8 || idx === 4 ? 3.2 : 2.2}
                className={`monitor-standby-node-pt ${idx === 8 ? 'is-accent' : ''}`}
              />
            ))}
          </g>
        </svg>
      </div>}

      <footer className="monitor-standby-foot">
        <span className="monitor-standby-status" data-state={canOpen ? camStatus : 'offline'}>
          {statusLabel}
        </span>
        <span className="monitor-standby-hint">
          {canOpen ? (vi ? 'Nhấn để mở' : 'Click to open') : '—'}
        </span>
      </footer>
    </div>
  </VisionBridge>
}
