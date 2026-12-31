import { useId } from 'react'
import { blendFeelings, TO_3D_EMOTION } from '../body/buddyFeelings'
import type { PipExpressionId } from '../animation/expressions'
import type { Pip3DEmotionId, PipMoodId } from '../autonomy/emotionEngine'
import type { Feelings } from '../feelings/feelingsModel'
import type { PipPose, PipThemeMode } from '../types'
import { PipMlOverlay } from './PipMlOverlay'
import { PIP_COLORS, PIP_GEAR } from '../palette'

export interface PipCharacterSvgProps {
  expression?: PipExpressionId
  mood?: PipMoodId
  feelings?: Feelings
  emotion3d?: Pip3DEmotionId
  pose: PipPose
  timeSec: number
  theme: PipThemeMode
  reducedMotion: boolean
  size?: number
  className?: string
  label?: string
  /** True when wrapped inside a labelled button so screen readers ignore the inner SVG. */
  decorative?: boolean
  /** At work: a yellow hard hat on, a wrench in its right hand. */
  builder?: boolean
}

export interface Pip2DFaceState {
  transient: boolean
  feeling: Pip3DEmotionId | null
  lid: number
  browDeg: number
  cheek: number
  smile: number
  smirk: number
  blush: number
  mouthScaleX: number
  mouthScaleY: number
}

const RAD_TO_DEG = 180 / Math.PI

/**
 * Resolves the 2D face parameters from transient expressions first, then the 6-feeling
 * distribution/label (sharing the same lid, brow, cheek, smile, smirk and blush language as 3D PIP).
 */
export function resolvePip2DFace({
  expression = 'neutral',
  mood,
  feelings,
  emotion3d,
}: Pick<PipCharacterSvgProps, 'expression' | 'mood' | 'feelings' | 'emotion3d'>): Pip2DFaceState {
  const heated = expression === 'angry' || expression === 'rage'
  const transient =
    heated ||
    expression === 'surprised' ||
    expression === 'embarrassed' ||
    expression === 'confused' ||
    expression === 'annoyed' ||
    expression === 'focused' ||
    expression === 'smug' ||
    expression === 'sleeping'

  if (transient) {
    return {
      transient: true,
      feeling: null,
      lid: 0,
      browDeg: 0,
      cheek: 0,
      smile: 0,
      smirk: 0,
      blush: expression === 'embarrassed' ? 1 : 0,
      mouthScaleX: 1,
      mouthScaleY: 1,
    }
  }

  let profile = null
  let feeling: Pip3DEmotionId | null = null
  if (feelings) {
    profile = blendFeelings(feelings)
    feeling = feelings.top
  } else if (emotion3d) {
    profile = blendFeelings(emotion3d)
    feeling = emotion3d
  } else if (
    expression === 'bored' ||
    expression === 'sleepy' ||
    expression === 'happy' ||
    expression === 'excited' ||
    expression === 'curious'
  ) {
    profile = blendFeelings(expression)
    feeling = TO_3D_EMOTION[expression]
  } else if (expression === 'proud' || expression === 'playful') {
    profile = blendFeelings('happy')
    feeling = 'happy'
  } else if (mood) {
    profile = blendFeelings(mood)
    feeling = TO_3D_EMOTION[mood]
  }

  if (!profile) {
    return {
      transient: false,
      feeling: null,
      lid: 0,
      browDeg: 0,
      cheek: 0,
      smile: 0,
      smirk: 0,
      blush: 0,
      mouthScaleX: 1,
      mouthScaleY: 1,
    }
  }

  return {
    transient: false,
    feeling,
    lid: profile.lid,
    browDeg: profile.brow * RAD_TO_DEG,
    cheek: profile.cheek,
    smile: profile.smile,
    smirk: profile.smirk,
    blush: profile.blush,
    mouthScaleX: Math.max(0.6, Math.min(1.4, profile.mouth[0])),
    mouthScaleY: Math.max(0.55, Math.min(1.6, profile.mouth[1])),
  }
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
  feelings,
  emotion3d,
  timeSec,
  theme,
  reducedMotion,
  size = 88,
  className = '',
  label = 'PIP Machine Learning Companion',
  decorative = false,
  builder = false,
}: PipCharacterSvgProps) {
  const screenClipId = useId()
  const bodyFill = PIP_COLORS.body
  const bodyStroke = PIP_COLORS.trim
  const eyeFill = PIP_COLORS.screen
  const heated = expression === 'angry' || expression === 'rage'
  const face = resolvePip2DFace({ expression, mood, feelings, emotion3d })
  // When feelings or emotion3d drive the face, body bounce, tilt and props agree with that feeling
  // instead of a lingering non-transient expression (e.g. a sulky or sad PIP never hops or sparkles).
  const visualMood: PipMoodId | null = face.transient
    ? null
    : feelings || emotion3d
      ? face.feeling === 'sulky' || face.feeling === 'sad'
        ? 'bored'
        : face.feeling === 'sleepy'
          ? 'tired'
          : face.feeling === 'shy'
            ? null
            : mood === 'curious'
              ? 'curious'
              : 'happy'
      : expression === 'bored'
        ? 'bored'
        : expression === 'sleepy'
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
  // Keep secondary antenna lag within natural tilt bounds during full 360° body turns so it never flips into the torso.
  const wrappedBodyTilt = ((pose.bodyRotate + 180) % 360 + 360) % 360 - 180
  const antennaBodyTilt = Math.max(-28, Math.min(28, wrappedBodyTilt))

  const leftArmTransform = `translate(18 ${(44 + pose.leftEarY).toFixed(2)}) rotate(${(pose.leftEarRotate * (folded ? 0.08 : 1)).toFixed(2)}) translate(-18 -44)`
  const rightArmTransform = `translate(82 ${(44 + pose.rightEarY).toFixed(2)}) rotate(${(pose.rightEarRotate * (folded ? 0.08 : 1)).toFixed(2)}) translate(-82 -44)`

  const leftFootTransform = `translate(${pose.leftFootX.toFixed(2)} ${pose.leftFootY.toFixed(2)}) translate(37 78) rotate(${pose.leftFootRotate.toFixed(2)}) translate(-37 -78)`
  const rightFootTransform = `translate(${pose.rightFootX.toFixed(2)} ${pose.rightFootY.toFixed(2)}) translate(63 78) rotate(${pose.rightFootRotate.toFixed(2)}) translate(-63 -78)`

  const leftEyeTransform = `translate(${pose.leftEyeX.toFixed(2)} ${pose.leftEyeY.toFixed(2)}) translate(39 46) rotate(${pose.leftEyeRotate.toFixed(2)}) scale(${pose.leftEyeScaleX.toFixed(3)} ${pose.leftEyeScaleY.toFixed(3)}) translate(-39 -46)`
  const rightEyeTransform = `translate(${pose.rightEyeX.toFixed(2)} ${pose.rightEyeY.toFixed(2)}) translate(61 46) rotate(${pose.rightEyeRotate.toFixed(2)}) scale(${pose.rightEyeScaleX.toFixed(3)} ${pose.rightEyeScaleY.toFixed(3)}) translate(-61 -46)`

  const eyeHL = face.transient ? Math.max(2, 14 - pose.leftEyeSquint * 10) : Math.max(2, 12 - pose.leftEyeSquint * 8)
  const eyeHR = face.transient ? Math.max(2, 14 - pose.rightEyeSquint * 10) : Math.max(2, 12 - pose.rightEyeSquint * 8)
  const eyeTopY = face.transient ? 42 : 40
  const showLid = !face.transient && (face.lid > 0.015 || Math.abs(face.browDeg) > 0.5)
  const lidDropL = face.lid * eyeHL
  const lidDropR = face.lid * eyeHR
  // Keep cheek bar below the lid cut in mixed blends (e.g. happy + sleepy) so both stay readable.
  const cheekScaleL = !face.transient && face.cheek > 0.02 ? Math.min(face.cheek, Math.max(0, 0.72 - face.lid * 0.6)) : 0
  const cheekScaleR = cheekScaleL
  const mouthHalfW = 4 * face.mouthScaleX
  const leftCornerDir = Math.max(-1, Math.min(1, face.smile - face.smirk * 0.5))
  const rightCornerDir = Math.max(-1, Math.min(1, face.smile + face.smirk * 0.5))
  const leftCornerY = -leftCornerDir * 2.1
  const rightCornerY = -rightCornerDir * 2.1
  const blushOpacity = face.transient ? (expression === 'embarrassed' ? 0.78 : 0) : Math.min(0.78, face.blush * 0.78)

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      className={`pip-svg ${reducedMotion ? 'is-reduced-motion' : ''} ${className}`.trim()}
      data-expression={expression}
      data-feeling={face.feeling ?? undefined}
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}
    >
      <defs>
        <clipPath id={screenClipId}>
          <path d="M29 33h42v3h4v25h-4v4H29v-4h-4V36h4z" />
        </clipPath>
      </defs>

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
          <g className="pip-part-antenna" transform={`rotate(${antennaBodyTilt + pose.leftEarRotate * 0.28 + (expression === 'surprised' ? pulse * 9 : 0)} 52 29)`}>
            <path d="M50 29V15h4v14z" /><path fill={bodyFill} d="M47 10h10v8H47z" />
          </g>
          <g className="pip-part-body"><path fill={bodyFill} stroke={bodyStroke} strokeWidth="2" d="M28 25h44v4h6v6h3v31h-4v7h-6v3H29v-3h-6v-7h-4V35h3v-6h6z" /></g>
          <g className="pip-part-face-screen" transform={`translate(${heated ? pulse : 0} 0)`}>
            <path fill={eyeFill} d="M29 33h42v3h4v25h-4v4H29v-4h-4V36h4z" />
            <g clipPath={`url(#${screenClipId})`}>
              <g className="pip-part-left-eye" transform={leftEyeTransform}>
                <rect x="35" y={eyeTopY} width="8" height={eyeHL} fill={bodyFill} />
                {!face.transient && (
                  <>
                    <g transform={`translate(39 ${eyeTopY})`}>
                      <g
                        className="pip-part-lid-l pip-face-eased"
                        style={{
                          transform: `translateY(${lidDropL.toFixed(2)}px) rotate(${face.browDeg.toFixed(2)}deg)`,
                          opacity: showLid ? 1 : 0,
                        }}
                      >
                        <rect x="-6.5" y="-11" width="13" height="11" fill={eyeFill} />
                      </g>
                    </g>
                    <g transform={`translate(39 ${(eyeTopY + eyeHL).toFixed(2)})`}>
                      <g
                        className="pip-part-cheek-l pip-face-eased"
                        style={{
                          transform: `scaleY(${cheekScaleL.toFixed(3)})`,
                          opacity: cheekScaleL > 0.02 ? 1 : 0,
                        }}
                      >
                        <rect x="-2.1" y="-8" width="4.2" height="8" fill={eyeFill} />
                      </g>
                    </g>
                  </>
                )}
              </g>
              <g className="pip-part-right-eye" transform={rightEyeTransform}>
                <rect x="57" y={eyeTopY} width="8" height={eyeHR} fill={bodyFill} />
                {!face.transient && (
                  <>
                    <g transform={`translate(61 ${eyeTopY})`}>
                      <g
                        className="pip-part-lid-r pip-face-eased"
                        style={{
                          transform: `translateY(${lidDropR.toFixed(2)}px) rotate(${(-face.browDeg).toFixed(2)}deg)`,
                          opacity: showLid ? 1 : 0,
                        }}
                      >
                        <rect x="-6.5" y="-11" width="13" height="11" fill={eyeFill} />
                      </g>
                    </g>
                    <g transform={`translate(61 ${(eyeTopY + eyeHR).toFixed(2)})`}>
                      <g
                        className="pip-part-cheek-r pip-face-eased"
                        style={{
                          transform: `scaleY(${cheekScaleR.toFixed(3)})`,
                          opacity: cheekScaleR > 0.02 ? 1 : 0,
                        }}
                      >
                        <rect x="-2.1" y="-8" width="4.2" height="8" fill={eyeFill} />
                      </g>
                    </g>
                  </>
                )}
              </g>
              <g className="pip-part-blush pip-face-eased" fill={PIP_COLORS.heat} style={{ opacity: blushOpacity.toFixed(3) }}>
                <rect x="28.5" y="54" width="5.5" height="2.6" />
                <rect x="66" y="54" width="5.5" height="2.6" />
              </g>
              <g className="pip-part-mouth" fill={bodyFill}>
                {face.transient ? (
                  <>
                    <rect x="46" y="57" width="8" height={mouthHeight} />
                    {expression === 'smug' && <rect x="54" y="55" width="3" height="4" />}
                  </>
                ) : (
                  <g transform="translate(50 59)">
                    <g
                      className="pip-part-mouth-bar pip-face-eased"
                      style={{ transform: `scale(${face.mouthScaleX.toFixed(3)}, ${face.mouthScaleY.toFixed(3)})` }}
                    >
                      <rect x="-4" y="-1.4" width="8" height="2.8" />
                    </g>
                    <g
                      className="pip-part-mouth-l pip-face-eased"
                      style={{ transform: `translate(${(-mouthHalfW - 1.2).toFixed(2)}px, ${leftCornerY.toFixed(2)}px)` }}
                    >
                      <rect x="-1.2" y="-1.2" width="2.4" height="2.4" />
                    </g>
                    <g
                      className="pip-part-mouth-r pip-face-eased"
                      style={{ transform: `translate(${(mouthHalfW + 1.2).toFixed(2)}px, ${rightCornerY.toFixed(2)}px)` }}
                    >
                      <rect x="-1.2" y="-1.2" width="2.4" height="2.4" />
                    </g>
                  </g>
                )}
              </g>
            </g>
          </g>
          {builder && (
            <g className="pip-part-hard-hat" transform="translate(0 2)">
              <path fill={PIP_GEAR.hat} d="M36 8h28v3h5v5h3v8H28v-8h3v-5h5z" />
              <path fill={PIP_GEAR.hatShade} d="M64 11h5v5h3v8h-8zM22 24h56v5H22z" />
              <path fill={PIP_GEAR.hatLight} d="M45 5h10v19H45zM34 13h4v7h-4zM22 24h56v2H22z" />
            </g>
          )}
          <g className="pip-part-status-indicator"><rect x="61" y="68" width="8" height="3" fill={heated ? PIP_COLORS.heat : bodyStroke}/></g>
          <g className="pip-part-left-arm" transform={leftArmTransform}>{folded ? <path transform="rotate(7 35 66)" d="M17 61h13v3h21v7H24v-3h-7z"/> : <path d="M13 43h9v10h-3v7H9V48h4z"/>}</g>
          <g className="pip-part-right-arm" transform={rightArmTransform}>
            {builder && (
              // Upright once the arm is raised by about 120 degrees.
              <g className="pip-part-wrench" transform="translate(84.5 57) rotate(132)">
                <path fill={PIP_GEAR.steel} d="M-2.5 9V-17H-7V-31h5v8h4v-8h5v14H2.5V9H5v7H-5V9z" />
                <path fill={PIP_GEAR.steelShade} d="M.5 9V-17h2V9zM4.5-31H7v14H4.5zM-2 11h4v3h-4z" />
              </g>
            )}
            {folded ? <path transform="rotate(-7 65 66)" d="M83 61H70v3H48v7h28v-3h7z"/> : <path d="M78 43h9v5h4v12H81v-7h-3z"/>}</g>
          <g className="pip-part-emotion-effects" transform={`translate(0 ${(-pulse * 0.6 + moodFloat * 1.4).toFixed(2)})`}>
            {heated && <path fill={PIP_COLORS.heat} d="M75 22v-6h4v-5h4v7h-4v4zM84 26v-6h4v6z"/>}
            {expression === 'surprised' && <path fill={bodyFill} d="M25 42h12v2H25zM65 54h11v2H65z"/>}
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
