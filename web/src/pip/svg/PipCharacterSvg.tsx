import type { PipExpressionId } from '../animation/expressions'
import type { PipMoodId } from '../autonomy/emotionEngine'
import type { PipPose, PipThemeMode } from '../types'
import { PipMlOverlay } from './PipMlOverlay'
import { PIP_COLORS } from '../palette'

export interface PipCharacterSvgProps {
  expression?: PipExpressionId
  mood?: PipMoodId
  pose: PipPose
  timeSec: number
  theme: PipThemeMode
  reducedMotion: boolean
  size?: number
  className?: string
  label?: string
}

interface PixelCell {
  x: number
  y: number
  dx: number
  dy: number
  rot: number
}

// 4x3 geometric pixel grid covering PIP's rounded rectangular torso (x: 22..78, y: 26..74)
const PIXEL_CELLS: readonly PixelCell[] = [
  { x: 24, y: 28, dx: -16, dy: -14, rot: -28 },
  { x: 38, y: 28, dx: -5, dy: -18, rot: 14 },
  { x: 52, y: 28, dx: 6, dy: -16, rot: -16 },
  { x: 66, y: 28, dx: 17, dy: -12, rot: 25 },
  { x: 24, y: 44, dx: -20, dy: -2, rot: -18 },
  { x: 38, y: 44, dx: -7, dy: -5, rot: 12 },
  { x: 52, y: 44, dx: 8, dy: 4, rot: -11 },
  { x: 66, y: 44, dx: 20, dy: 2, rot: 22 },
  { x: 24, y: 60, dx: -15, dy: 14, rot: 20 },
  { x: 38, y: 60, dx: -4, dy: 16, rot: -15 },
  { x: 52, y: 60, dx: 5, dy: 17, rot: 18 },
  { x: 66, y: 60, dx: 16, dy: 13, rot: -24 },
]

export function PipCharacterSvg({
  pose,
  expression = 'neutral',
  mood,
  timeSec,
  theme,
  reducedMotion,
  size = 88,
  className = '',
  label = 'PIP Machine Learning Companion',
}: PipCharacterSvgProps) {
  const bodyFill = PIP_COLORS.body
  const bodyStroke = PIP_COLORS.trim
  const eyeFill = PIP_COLORS.screen
  const heated = expression === 'angry' || expression === 'rage'
  const transient = heated || expression === 'surprised' || expression === 'embarrassed' || expression === 'confused' || expression === 'annoyed' || expression === 'focused' || expression === 'smug'
  const visualMood: PipMoodId | null = transient
    ? null
    : expression === 'bored'
      ? 'bored'
      : expression === 'sleepy' || expression === 'sleeping'
        ? 'tired'
        : expression === 'happy' || expression === 'excited' || expression === 'proud' || expression === 'playful'
          ? 'happy'
          : expression === 'curious' || expression === 'thinking'
            ? 'curious'
            : (mood ?? null)
  const pulse = reducedMotion ? 0 : Math.sin(timeSec * 10)
  const moodFloat = reducedMotion ? 0 : Math.sin(timeSec * (visualMood === 'happy' ? 5.5 : visualMood === 'tired' ? 1.8 : 3.2))
  const stomp = heated || expression === 'annoyed' ? Math.max(0, pulse) * 4 : 0
  const folded = expression === 'smug' || expression === 'annoyed'
  const mouthHeight = expression === 'surprised' || expression === 'excited' ? 7 : 3
  const groundShadow = theme === 'day' ? 'rgba(42, 31, 20, 0.16)' : 'rgba(0, 0, 0, 0.36)'

  const scatter = Math.max(0, Math.min(1, pose.pixelScatter))
  const solidOpacity = pose.bodyOpacity * Math.max(0, 1 - scatter * 1.45)
  const shadowScale = Math.max(0.45, 1 - Math.max(0, -pose.bodyY) * 0.024) * (1 - scatter * 0.5)

  const happyHop = visualMood === 'happy' && !reducedMotion ? -2.2 * Math.abs(Math.sin(timeSec * 5.2)) : 0
  const tiredSlump = visualMood === 'tired' ? 1.6 : 0
  const bounce = expression === 'smug' && !reducedMotion ? -2 * Math.abs(Math.sin(timeSec * 4)) : happyHop + tiredSlump
  const recoil = expression === 'embarrassed' ? -2 : 0
  const moodTilt = visualMood === 'curious' ? 4 : visualMood === 'bored' ? -3 : visualMood === 'tired' ? 3 : 0
  const bodyTransform = `translate(${(pose.bodyX + pose.glitchOffset + recoil).toFixed(2)} ${(pose.bodyY + bounce).toFixed(2)}) translate(50 52) rotate(${(pose.bodyRotate + moodTilt).toFixed(2)}) scale(${pose.bodyScaleX.toFixed(3)} ${pose.bodyScaleY.toFixed(3)}) translate(-50 -52)`

  const leftArmTransform = `translate(18 ${(44 + pose.leftEarY).toFixed(2)}) rotate(${(pose.leftEarRotate * (folded ? 0.08 : 1)).toFixed(2)}) translate(-18 -44)`
  const rightArmTransform = `translate(82 ${(44 + pose.rightEarY).toFixed(2)}) rotate(${(pose.rightEarRotate * (folded ? 0.08 : 1)).toFixed(2)}) translate(-82 -44)`

  const leftFootTransform = `translate(${pose.leftFootX.toFixed(2)} ${pose.leftFootY.toFixed(2)}) translate(37 78) rotate(${pose.leftFootRotate.toFixed(2)}) translate(-37 -78)`
  const rightFootTransform = `translate(${pose.rightFootX.toFixed(2)} ${pose.rightFootY.toFixed(2)}) translate(63 78) rotate(${pose.rightFootRotate.toFixed(2)}) translate(-63 -78)`

  const leftEyeTransform = `translate(${pose.leftEyeX.toFixed(2)} ${pose.leftEyeY.toFixed(2)}) translate(39 49) rotate(${pose.leftEyeRotate.toFixed(2)}) scale(${pose.leftEyeScaleX.toFixed(3)} ${pose.leftEyeScaleY.toFixed(3)}) translate(-39 -49)`
  const rightEyeTransform = `translate(${pose.rightEyeX.toFixed(2)} ${pose.rightEyeY.toFixed(2)}) translate(61 49) rotate(${pose.rightEyeRotate.toFixed(2)}) scale(${pose.rightEyeScaleX.toFixed(3)} ${pose.rightEyeScaleY.toFixed(3)}) translate(-61 -49)`

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      className={`pip-svg ${className}`.trim()}
      data-expression={expression}
      role="img"
      aria-label={label}
    >
      {/* Ground contact shadow */}
      <ellipse
        cx="50"
        cy="88"
        rx={22 * shadowScale}
        ry={3.8 * shadowScale}
        fill={groundShadow}
      />

      {/* Main articulated character assembly */}
      <g transform={bodyTransform}>
        <g opacity={solidOpacity} fill={bodyStroke}>
          <g className="pip-part-left-foot" transform={leftFootTransform}><path d="M32 72h12v12H29v-6h3z" /></g>
          <g className="pip-part-right-foot" transform={rightFootTransform}><path transform={`translate(0 ${-stomp})`} d="M56 72h12v6h3v6H56z" /></g>
          <g className="pip-part-antenna" transform={`rotate(${pose.bodyRotate + pose.leftEarRotate * 0.28 + (expression === 'surprised' ? pulse * 9 : 0)} 52 29)`}>
            <path d="M50 29V15h4v14z" /><path fill={bodyFill} d="M47 10h10v8H47z" />
          </g>
          <g className="pip-part-body"><path fill={bodyFill} stroke={bodyStroke} strokeWidth="2" d="M28 25h44v4h6v6h3v31h-4v7h-6v3H29v-3h-6v-7h-4V35h3v-6h6z" /></g>
          <g className="pip-part-face-screen" transform={`translate(${heated ? pulse : 0} 0)`}>
            <path fill={eyeFill} d="M29 33h42v3h4v25h-4v4H29v-4h-4V36h4z" />
            <g className="pip-part-left-eye" transform={leftEyeTransform}>
              <rect x="35" y="42" width="8" height={14 - pose.leftEyeSquint * 10} fill={bodyFill}/>
              {visualMood === 'bored' && <rect x="34" y="41" width="10" height="5" fill={eyeFill}/>}
            </g>
            <g className="pip-part-right-eye" transform={rightEyeTransform}>
              <rect x="57" y="42" width="8" height={14 - pose.rightEyeSquint * 10} fill={bodyFill}/>
              {visualMood === 'bored' && <rect x="56" y="41" width="10" height="5" fill={eyeFill}/>}
            </g>
            <g className="pip-part-mouth" fill={bodyFill}>
              {visualMood === 'bored' ? (
                <rect x="43" y="58" width="14" height="2" />
              ) : visualMood === 'tired' ? (
                <rect x="47" y="56" width="6" height="5" />
              ) : visualMood === 'happy' ? (
                <>
                  <rect x="45" y="57" width="10" height="3" />
                  <rect x="43" y="55" width="3" height="3" />
                  <rect x="54" y="55" width="3" height="3" />
                </>
              ) : (
                <>
                  <rect x="46" y="57" width="8" height={mouthHeight}/>
                  {expression === 'smug' && <rect x="54" y="55" width="3" height="4"/>}
                </>
              )}
            </g>
          </g>
          <g className="pip-part-status-indicator"><rect x="61" y="68" width="8" height="3" fill={heated ? PIP_COLORS.heat : bodyStroke}/></g>
          <g className="pip-part-left-arm" transform={leftArmTransform}>{folded ? <path transform="rotate(7 35 66)" d="M17 61h13v3h21v7H24v-3h-7z"/> : <path d="M13 43h9v10h-3v7H9V48h4z"/>}</g>
          <g className="pip-part-right-arm" transform={rightArmTransform}>{folded ? <path transform="rotate(-7 65 66)" d="M83 61H70v3H48v7h28v-3h7z"/> : <path d="M78 43h9v5h4v12H81v-7h-3z"/>}</g>
          <g className="pip-part-emotion-effects" transform={`translate(0 ${(-pulse * 0.6 + moodFloat * 1.4).toFixed(2)})`}>
            {heated && <path fill={PIP_COLORS.heat} d="M75 22v-6h4v-5h4v7h-4v4zM84 26v-6h4v6z"/>}
            {expression === 'surprised' && <path fill={bodyFill} d="M25 42h12v2H25zM65 54h11v2H65z"/>}
            {expression === 'embarrassed' && <path fill={PIP_COLORS.heat} d="M29 54h6v3h-6zM66 54h6v3h-6z"/>}
            {visualMood === 'happy' && (
              <path fill={PIP_COLORS.heat} d="M78 14h2v6h-2zM76 16h6v2h-6zM86 22h2v4h-2zM85 23h4v2h-4z"/>
            )}
            {visualMood === 'bored' && (
              <path fill={bodyStroke} d="M73 19h3v3h-3zM78 19h3v3h-3zM83 19h3v3h-3z"/>
            )}
            {visualMood === 'tired' && (
              <path fill={bodyStroke} d="M74 22h6v2h-3v2h3v2h-6v-2h3v-2h-3zM82 13h7v2h-4v2h4v2h-7v-2h4v-2h-4z"/>
            )}
            {visualMood === 'curious' && (
              <path fill={bodyStroke} d="M76 12h7v2h2v4h-2v2h-3v2h-2v-4h3v-2h2v-2h-5v2h-2zm2 12h3v3h-3z"/>
            )}
          </g>
        </g>

        {/* Pixel Disintegration / Reconstruction Layer */}
        {scatter > 0.01 && (
          <g className="pip-pixel-fragments">
            {PIXEL_CELLS.map((cell, idx) => {
              const px = cell.x + cell.dx * scatter
              const py = cell.y + cell.dy * scatter
              const rot = cell.rot * scatter
              const cellScale = 1 - scatter * 0.25
              const cellOpacity = Math.max(0, Math.min(1, (1 - scatter * 0.65) * pose.bodyOpacity))
              return (
                <rect
                  key={idx}
                  x={px}
                  y={py}
                  width={10 * cellScale}
                  height={11 * cellScale}
                  rx={2.2 * (1 - scatter * 0.5)}
                  fill={idx === 5 || idx === 6 ? eyeFill : bodyFill}
                  stroke={bodyStroke}
                  strokeWidth="0.9"
                  opacity={cellOpacity.toFixed(3)}
                  transform={`rotate(${rot.toFixed(1)} ${(px + 5).toFixed(1)} ${(py + 5.5).toFixed(1)})`}
                />
              )
            })}
          </g>
        )}
      </g>

      {/* ML state overlay rendered above PIP so inference scan & error glitch bars stay crisp */}
      <PipMlOverlay
        mode={pose.mlOverlay}
        timeSec={timeSec}
        scanProgress={pose.eyeScanProgress}
        theme={theme}
        reducedMotion={reducedMotion}
      />
    </svg>
  )
}
