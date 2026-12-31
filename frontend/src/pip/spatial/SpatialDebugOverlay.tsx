import type { PipModelSnapshot } from '../types'
import type { SpatialMotionSnapshot } from './movementEngine'
import type { TerminalSpatialMap } from './terminalEnvironment'

interface SpatialDebugOverlayProps {
  map: TerminalSpatialMap
  motion: SpatialMotionSnapshot
  animation: string
  snapshot: PipModelSnapshot
  fps: number
}

/**
 * Phase 10: Developer-only Spatial Debug Overlay.
 * Strictly hidden in default UI; only visible when enabled in debug mode.
 * Shows spatial anchors, active BFS path, collision no-go zones, current state, ML scores, and FPS.
 */
export function SpatialDebugOverlay({
  map,
  motion,
  animation,
  snapshot,
  fps,
}: SpatialDebugOverlayProps) {
  const pathPoints = motion.path
    .map(id => map.anchors[id])
    .filter(Boolean)
    .map(a => `${a.x.toFixed(1)},${a.y.toFixed(1)}`)
    .join(' ')

  const topArm = [...snapshot.armScores].sort((a, b) => b.ucbScore - a.ucbScore)[0]

  return (
    <div className="pip-spatial-debug" aria-hidden="true">
      <svg
        className="pip-spatial-debug-svg"
        width={map.width}
        height={map.height}
        viewBox={`0 0 ${map.width} ${map.height}`}
      >
        {/* Collision / No-Go Boundaries */}
        {map.noGoZones.map((zone, i) => (
          <g key={i}>
            <rect
              x={zone.x}
              y={zone.y}
              width={zone.width}
              height={zone.height}
              fill="rgba(196, 120, 105, 0.08)"
              stroke="rgba(196, 120, 105, 0.45)"
              strokeDasharray="4 3"
              strokeWidth="1"
            />
            <text x={zone.x + 4} y={zone.y + 11} fill="rgba(196, 120, 105, 0.8)" fontSize="9">
              no-go: {zone.label}
            </text>
          </g>
        ))}

        {/* Active BFS Movement Path */}
        {motion.path.length > 1 && (
          <polyline
            points={pathPoints}
            fill="none"
            stroke="#91A187"
            strokeWidth="1.8"
            strokeDasharray="5 3"
          />
        )}

        {/* Spatial Anchors */}
        {Object.values(map.anchors).map(a => {
          const isCurrent = a.id === motion.currentAnchor
          const isTarget = a.id === motion.targetAnchor
          return (
            <g key={a.id}>
              <circle
                cx={a.x}
                cy={a.y}
                r={isCurrent || isTarget ? 4.5 : 3}
                fill={isCurrent ? '#E3CFB1' : isTarget ? '#91A187' : 'rgba(227,207,177,0.45)'}
                stroke="#171410"
                strokeWidth="1"
              />
              <text x={a.x + 6} y={a.y + 3} fill="rgba(232,222,206,0.72)" fontSize="8.5">
                {a.id}
              </text>
            </g>
          )
        })}
      </svg>

      <div className="pip-spatial-debug-hud">
        <span>anchor: {motion.currentAnchor}</span>
        <span>mode: {motion.mode}</span>
        <span>anim: {animation}</span>
        <span>ml: {topArm ? `${topArm.arm} (${topArm.ucbScore.toFixed(2)})` : '—'}</span>
        <span>{fps} fps</span>
      </div>
    </div>
  )
}
