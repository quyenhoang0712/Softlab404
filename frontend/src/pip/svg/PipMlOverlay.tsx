import type { PipMlOverlayMode, PipThemeMode } from '../types'

interface PipMlOverlayProps {
  mode: PipMlOverlayMode
  timeSec: number
  scanProgress: number
  theme: PipThemeMode
  reducedMotion: boolean
}

/**
 * Pure SVG ML visual indicators overlaid around PIP.
 * Clearly visual/illustrative cues tied to real ML engine states
 * (training, inference, prediction, learning, error recovery, model update).
 */
export function PipMlOverlay({ mode, timeSec, scanProgress, theme, reducedMotion }: PipMlOverlayProps) {
  if (mode === 'none') return null

  const accent = theme === 'day' ? '#58704F' : '#9EB492'
  const warm = theme === 'day' ? '#9C6D38' : '#E3CFB1'
  const warn = theme === 'day' ? '#B34D3C' : '#D98574'
  const t = reducedMotion ? 0 : timeSec

  if (mode === 'training') {
    // Moving pixel nodes connected by edges above PIP
    const dx = Math.sin(t * 3.4) * 3.2
    const dy = Math.cos(t * 2.8) * 2.1
    const pts = [
      { x: 30 + dx, y: 12 - dy },
      { x: 50 - dx * 0.6, y: 7 + dy * 0.7 },
      { x: 70 + dx * 0.8, y: 12 + dy },
      { x: 40 - dx * 0.5, y: 19 + dy * 0.5 },
      { x: 60 + dx * 0.5, y: 19 - dy * 0.5 },
    ]
    return (
      <g className="pip-ml-overlay pip-ml-training" aria-hidden="true">
        <line x1={pts[0].x} y1={pts[0].y} x2={pts[1].x} y2={pts[1].y} stroke={accent} strokeWidth="1.2" strokeOpacity="0.65" />
        <line x1={pts[1].x} y1={pts[1].y} x2={pts[2].x} y2={pts[2].y} stroke={accent} strokeWidth="1.2" strokeOpacity="0.65" />
        <line x1={pts[0].x} y1={pts[0].y} x2={pts[3].x} y2={pts[3].y} stroke={warm} strokeWidth="1.1" strokeOpacity="0.55" />
        <line x1={pts[1].x} y1={pts[1].y} x2={pts[3].x} y2={pts[3].y} stroke={accent} strokeWidth="1.1" strokeOpacity="0.5" />
        <line x1={pts[1].x} y1={pts[1].y} x2={pts[4].x} y2={pts[4].y} stroke={accent} strokeWidth="1.1" strokeOpacity="0.5" />
        <line x1={pts[2].x} y1={pts[2].y} x2={pts[4].x} y2={pts[4].y} stroke={warm} strokeWidth="1.1" strokeOpacity="0.55" />
        <line x1={pts[3].x} y1={pts[3].y} x2={pts[4].x} y2={pts[4].y} stroke={warm} strokeWidth="1.1" strokeOpacity="0.45" />
        {pts.map((p, i) => (
          <rect
            key={i}
            x={p.x - 2.1}
            y={p.y - 2.1}
            width="4.2"
            height="4.2"
            rx="1"
            fill={i % 2 === 0 ? accent : warm}
          />
        ))}
      </g>
    )
  }

  if (mode === 'inference') {
    // Eye scanning beam sweeping across PIP's face area
    const beamY = 39 + scanProgress * 22
    return (
      <g className="pip-ml-overlay pip-ml-inference" aria-hidden="true">
        <line
          x1="28"
          y1={beamY}
          x2="72"
          y2={beamY}
          stroke={accent}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeOpacity="0.88"
        />
        <rect
          x="29"
          y={Math.max(38, beamY - 4)}
          width="42"
          height="5"
          rx="2"
          fill={accent}
          fillOpacity="0.18"
        />
        <circle cx="28" cy={beamY} r="1.6" fill={accent} />
        <circle cx="72" cy={beamY} r="1.6" fill={accent} />
      </g>
    )
  }

  if (mode === 'prediction') {
    // Small geometric signal arcs pulsing above PIP
    const pulse = reducedMotion ? 0.85 : 0.45 + 0.55 * Math.abs(Math.sin(t * 4.2))
    return (
      <g className="pip-ml-overlay pip-ml-prediction" aria-hidden="true">
        <circle cx="50" cy="14" r="2.6" fill={accent} fillOpacity={pulse} />
        <path
          d="M42 14 A8 8 0 0 1 58 14"
          stroke={accent}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeOpacity={pulse * 0.85}
          fill="none"
        />
        <path
          d="M36.5 14 A13.5 13.5 0 0 1 63.5 14"
          stroke={warm}
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeOpacity={pulse * 0.6}
          fill="none"
        />
      </g>
    )
  }

  if (mode === 'learning') {
    // Compact 3-layer mini neural graph forming above PIP
    const wave = reducedMotion ? 0.8 : 0.45 + 0.55 * ((Math.sin(t * 3.8) + 1) / 2)
    return (
      <g className="pip-ml-overlay pip-ml-learning" aria-hidden="true">
        {/* Layer 1 -> Layer 2 edges */}
        <line x1="34" y1="10" x2="50" y2="7" stroke={accent} strokeWidth="1.15" strokeOpacity={0.35 + wave * 0.5} />
        <line x1="34" y1="10" x2="50" y2="16" stroke={warm} strokeWidth="1.15" strokeOpacity="0.45" />
        <line x1="34" y1="18" x2="50" y2="7" stroke={warm} strokeWidth="1.15" strokeOpacity="0.45" />
        <line x1="34" y1="18" x2="50" y2="16" stroke={accent} strokeWidth="1.15" strokeOpacity={0.35 + wave * 0.5} />
        {/* Layer 2 -> Layer 3 edges */}
        <line x1="50" y1="7" x2="66" y2="14" stroke={accent} strokeWidth="1.25" strokeOpacity={0.4 + wave * 0.55} />
        <line x1="50" y1="16" x2="66" y2="14" stroke={accent} strokeWidth="1.25" strokeOpacity={0.4 + wave * 0.55} />
        {/* Nodes */}
        <circle cx="34" cy="10" r="2.2" fill={warm} />
        <circle cx="34" cy="18" r="2.2" fill={warm} />
        <circle cx="50" cy="7" r="2.4" fill={accent} />
        <circle cx="50" cy="16" r="2.4" fill={accent} />
        <circle cx="66" cy="14" r="2.7" fill={accent} fillOpacity={0.6 + wave * 0.4} />
      </g>
    )
  }

  if (mode === 'error') {
    // Brief geometric glitch bars
    const shift = reducedMotion ? 0 : Math.sin(t * 28) * 3
    return (
      <g className="pip-ml-overlay pip-ml-error" aria-hidden="true">
        <rect x={24 + shift} y="42" width="18" height="2.4" rx="1" fill={warn} fillOpacity="0.78" />
        <rect x={56 - shift} y="53" width="20" height="2.4" rx="1" fill={warn} fillOpacity="0.65" />
        <path d="M47 10 L53 16 M53 10 L47 16" stroke={warn} strokeWidth="2" strokeLinecap="round" />
      </g>
    )
  }

  if (mode === 'update') {
    // Model update: geometric pixel reconstruction brackets around PIP
    const shimmer = reducedMotion ? 0.75 : 0.4 + 0.6 * Math.abs(Math.sin(t * 4.5))
    return (
      <g className="pip-ml-overlay pip-ml-update" aria-hidden="true">
        <path d="M18 32 V24 H26" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeOpacity={shimmer} />
        <path d="M82 32 V24 H74" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeOpacity={shimmer} />
        <path d="M18 70 V78 H26" stroke={warm} strokeWidth="1.8" strokeLinecap="round" strokeOpacity={shimmer} />
        <path d="M82 70 V78 H74" stroke={warm} strokeWidth="1.8" strokeLinecap="round" strokeOpacity={shimmer} />
        <rect x="47" y="10" width="6" height="6" rx="1.2" fill={accent} fillOpacity={shimmer} />
      </g>
    )
  }

  return null
}
