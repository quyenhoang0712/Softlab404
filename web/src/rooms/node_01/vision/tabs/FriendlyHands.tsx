import { useCallback, useEffect, useRef, useState } from 'react'
import { reportHandsMoment } from '../../../../pip/hands/bridge'
import { createFriendlyHandReactor } from '../../../../pip/hands/friendlyHands'
import { createHandSignTracker } from '../../../../pip/hands/handSigns'
import { createHandsDialoguePicker, type PickedHandsReaction } from '../../../../pip/hands/rpsDialogue'
import { getPipMood } from '../../../../pip/moodBridge'
import { PipCharacterSvg } from '../../../../pip/svg/PipCharacterSvg'
import type { PipAnimationId } from '../../../../pip/types'
import { playPipEmotionSound } from '../pipVoice'
import { usePrefersReducedMotion } from '../usePrefersReducedMotion'
import { useTransientPipPose } from '../useTransientPipPose'
import { useVision } from '../VisionContext'
import { pickPrimaryHand } from './primaryHand'

const SHOWN_MS = 4200

/**
 * In Vision Studio, while the camera is live: PIP answers a friendly wave or thumbs-up (at most once per 20 s, never
 * while drawing).
 */
export function FriendlyHands() {
  const { lang, webcam, settings, registerHandSampleListener } = useVision()
  const reducedMotion = usePrefersReducedMotion()
  const live = webcam.state.status === 'live'
  const [picker] = useState(createHandsDialoguePicker)
  const [reactor] = useState(createFriendlyHandReactor)
  const [toast, setToast] = useState<{ id: number; reaction: PickedHandsReaction } | null>(null)
  const [anim, setAnim] = useState<{ id: PipAnimationId; seq: number } | null>(null)
  const idRef = useRef(0)
  const langRef = useRef(lang)
  langRef.current = lang

  const react = useCallback((kind: 'wave' | 'thumbs_up') => {
    reportHandsMoment({ kind })
    const reaction = picker.pick(kind, langRef.current, getPipMood().feelings)
    playPipEmotionSound(reaction.face)
    idRef.current += 1
    setToast({ id: idRef.current, reaction })
    setAnim({ id: reaction.animation, seq: idRef.current })
  }, [picker])

  // Listens ONLY while the camera is live and tracking is enabled (0 work when the camera is off).
  useEffect(() => {
    if (!live || !settings.tracking) return
    const tracker = createHandSignTracker({ steadyFrames: 4 })
    return registerHandSampleListener((hands, nowMs, isDrawing) => {
      const primary = pickPrimaryHand(hands)
      const seen = tracker.observe(primary ? primary.p : null, nowMs, { aspect: 1, handScore: primary ? primary.score : 0 })
      const trigger = reactor.observe({ sign: seen.sign, confidence: seen.confidence, isDrawing, inGame: false, nowMs })
      if (trigger) react(trigger.kind)
    })
  }, [live, settings.tracking, registerHandSampleListener, reactor, react])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), SHOWN_MS)
    return () => window.clearTimeout(id)
  }, [toast])

  const { pose, timeSec } = useTransientPipPose(anim, reducedMotion)
  if (!toast) return null
  return (
    <aside key={toast.id} className="hands-friendly-toast" role="status" aria-live="polite" aria-atomic="true">
      <div className="hands-friendly-avatar" aria-hidden="true">
        <PipCharacterSvg
          pose={pose}
          feelings={getPipMood().feelings}
          emotion3d={toast.reaction.face}
          timeSec={timeSec}
          theme="night"
          reducedMotion={reducedMotion}
          size={44}
          decorative
        />
      </div>
      <p className="hands-friendly-text">{toast.reaction.text}</p>
    </aside>
  )
}
