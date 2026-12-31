import { useCallback, useEffect, useState } from 'react'
import type { Lang } from '../host'
import type { PipExpressionId } from '../animation/expressions'
import type { PipDialogue, VoiceCategory } from '../autonomy/dialogue'
import type { Feelings } from '../feelings/feelingsModel'
import type { PipSpeechBubble } from '../ui/FloatingDialogue'
import { getPipPresence } from '../presence'
import type { SpatialAnchorId } from '../spatial/terminalEnvironment'
import type { PipAnimationId, PipCommandPrediction } from '../types'
import type { PipEngines } from './engines'
import type { PipRefs } from './refs'

interface SpeechDeps {
  interfaceLang: Lang
  dialogue: PipDialogue
  visible: boolean
  paused: boolean
  autoMode: boolean
  followMode: boolean
  playAnimation: (id: PipAnimationId) => void
  setExpression: (expr: PipExpressionId) => void
  navigateToAnchor: (anchor: SpatialAnchorId, urgent?: boolean, onArrive?: () => void) => void
  exploreTerminal: () => SpatialAnchorId
  persistModel: () => void
}

/** What PIP says: its speech bubble, quips, and the command it suggests (which fades after 18 s). */
export function usePipSpeech(engines: PipEngines, refs: PipRefs, deps: SpeechDeps) {
  const { interfaceLang, dialogue, visible, paused, autoMode, followMode, playAnimation, setExpression, navigateToAnchor, exploreTerminal, persistModel } = deps
  const [activeSuggestion, setActiveSuggestion] = useState<PipCommandPrediction | null>(null)
  const [speechBubble, setSpeechBubble] = useState<PipSpeechBubble | null>(null)

  // Gently fade out unengaged suggestions after 18s WITHOUT treating ignore as negative feedback
  useEffect(() => {
    if (!activeSuggestion) return
    const timer = window.setTimeout(() => {
      setActiveSuggestion(null)
    }, 18_000)
    return () => window.clearTimeout(timer)
  }, [activeSuggestion])

  const quip = useCallback((topic: Parameters<PipDialogue['next']>[0]) => {
    const now = Date.now()
    if (now < (refs.nextQuip.current.get(topic) ?? 0) || !visible || getPipPresence().asleep || paused || refs.introActive.current) return
    const gap = engines.internal.getState().socialPreference < 0.5 ? 22000 : 9000
    refs.nextQuip.current.set(topic, now + gap)
    const text = dialogue.next(topic, interfaceLang)
    const line = { id: ++refs.speechId.current, text, autoDismissMs: 3400 }
    setSpeechBubble(prev => prev?.command || prev?.choices ? prev : line)
  }, [dialogue, interfaceLang, visible, paused, engines, refs])

  const speakVoice = useCallback((category: VoiceCategory, feelings: Feelings | undefined, nowMs = Date.now()) => {
    if (!visible || getPipPresence().asleep || paused || refs.introActive.current) return
    const seq = dialogue.speakVoice(category, feelings, interfaceLang, {
      nowMs,
      recentErrors: refs.recentErrorCount.current,
    })
    const line = { id: ++refs.speechId.current, text: seq.lines[0], autoDismissMs: 3600 }
    setSpeechBubble(prev => prev?.command || prev?.choices ? prev : line)
  }, [dialogue, interfaceLang, visible, paused, refs])

  const dismissSpeech = useCallback(() => {
    setSpeechBubble(null)
    setActiveSuggestion(null)
  }, [])

  const moveToAndSpeak = useCallback(
    (
      anchor: SpatialAnchorId,
      text: string,
      opts?: { command?: string | null; urgent?: boolean; autoDismissMs?: number; soft?: boolean; animation?: PipAnimationId },
    ) => {
      // Hidden or put to sleep by the visitor: a line is no reason to come out.
      const { visible: shown, asleep } = getPipPresence()
      if (!shown || asleep) return
      const show = () => {
        if (opts?.animation) playAnimation(opts.animation)
        refs.speechId.current += 1
        const bubble: PipSpeechBubble = {
          id: refs.speechId.current,
          text,
          command: opts?.command ?? null,
          autoDismissMs: opts?.autoDismissMs ?? (opts?.command ? 14_000 : 6_500),
          onVoluntaryFeedback: opts?.command
            ? helpful => {
                const entry = engines.model.recordFeedback(
                  helpful ? 1.0 : -1.0,
                  helpful ? 'explicit_positive' : 'explicit_negative',
                )
                engines.tutor.teaching.recordOutcome(helpful ? 1.0 : -1.0)
                engines.memory.recordVoluntaryFeedback(helpful, opts.command ?? anchor)
                dialogue.recordPreferenceFeedback(helpful)
                const next = engines.internal.onInteraction(helpful ? 'feedback_pos' : 'feedback_neg')
                engines.emotion.recordActivity({ kind: helpful ? 'feedback_pos' : 'feedback_neg' }, next)
                engines.decision.attachActualReward(entry.reward)
                setExpression(helpful ? 'proud' : 'confused')
                setSpeechBubble(null)
                persistModel()
              }
            : undefined,
        }
        // Idle chatter (soft) waits its turn instead of covering a suggestion or choices.
        setSpeechBubble(prev => (opts?.soft && (prev?.command || prev?.choices) ? prev : bubble))
      }
      navigateToAnchor(anchor, opts?.urgent ?? true, show)
    },
    [navigateToAnchor, playAnimation, setExpression, persistModel, engines, refs, setSpeechBubble, dialogue],
  )

  useEffect(() => {
    if (!speechBubble?.autoDismissMs) return
    const timer = window.setTimeout(() => {
      setSpeechBubble(null)
      if (speechBubble.command && visible && !getPipPresence().asleep && autoMode && !paused && !followMode &&
          Date.now() - refs.lastKeystrokeMs.current > 5000) {
        exploreTerminal()
      }
    }, speechBubble.autoDismissMs)
    return () => window.clearTimeout(timer)
  }, [speechBubble, visible, autoMode, paused, followMode, exploreTerminal, refs])

  return { activeSuggestion, setActiveSuggestion, speechBubble, setSpeechBubble, quip, speakVoice, dismissSpeech, moveToAndSpeak }
}
