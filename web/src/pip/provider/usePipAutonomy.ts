import { useCallback, useEffect, useRef } from 'react'
import { softlabCore } from '../../core'
import type { Lang } from '../../i18n'
import type { PipExpressionId } from '../animation/expressions'
import { PipIdleBudget } from '../autonomy/idleBudget'
import { buildRoom01ContextualLine, type VoiceCategory } from '../autonomy/dialogue'
import type { AutonomousDecisionRecord } from '../autonomy/decisionEngine'
import type { Feelings } from '../feelings/feelingsModel'
import { isPositiveTone, toneFor } from '../feelings/voice'
import type { SpatialAnchorId } from '../spatial/terminalEnvironment'
import type { PipAnimationId } from '../types'
import type { PipEngines } from './engines'
import type { PipRefs } from './refs'

interface AutonomyDeps {
  interfaceLang: Lang
  muted: boolean
  visible: boolean
  asleep: boolean
  paused: boolean
  autoMode: boolean
  setExpression: (expr: PipExpressionId) => void
  playAnimation: (id: PipAnimationId) => void
  speakVoice: (category: VoiceCategory, feelings: Feelings | undefined, nowMs?: number) => void
  navigateToAnchor: (anchor: SpatialAnchorId, urgent?: boolean, onArrive?: () => void) => void
  moveToAndSpeak: (anchor: SpatialAnchorId, text: string, opts?: { command?: string | null; urgent?: boolean; autoDismissMs?: number; soft?: boolean }) => void
  syncSnapshot: () => void
}

export const IGNORED_INTERVAL_MS = 120_000
/** Minimum spacing between autonomous spontaneous lines in the Terminal (unchanged by feelings voice). */
export const SPONTANEOUS_SPEECH_COOLDOWN_MS = 45_000
export const AUTONOMY_IDLE_BUDGET_MS = 30_000

/** True once a further 120 s have passed with no visitor activity while the page is visible and PIP is awake. */
export function shouldRecordIgnored(params: {
  nowMs: number
  lastActivityMs: number
  lastIgnoredAtMs: number
  pageVisible: boolean
  isSleeping: boolean
}): boolean {
  if (!params.pageVisible || params.isSleeping) return false
  const quietSince = Math.max(params.lastActivityMs, params.lastIgnoredAtMs)
  return params.nowMs - quietSince >= IGNORED_INTERVAL_MS
}

/** PIP acting on its own: every 11 to 19 s it perceives, picks a goal, moves and learns, unless it is busy or hidden. */
export function usePipAutonomy(engines: PipEngines, refs: PipRefs, deps: AutonomyDeps) {
  const { interfaceLang, muted, visible, asleep, paused, autoMode, setExpression, playAnimation, speakVoice, navigateToAnchor, moveToAndSpeak, syncSnapshot } = deps

  // The last thing PIP said it noticed about the room, so it isn't said again and again.
  const lastObservationRef = useRef<string | null>(null)
  const idleBudgetRef = useRef(new PipIdleBudget(AUTONOMY_IDLE_BUDGET_MS))

  const runAutonomousCycle = useCallback((): AutonomousDecisionRecord | null => {
    const now = Date.now()
    const model = engines.model
    const map = refs.spatialMap.current
    const idleSec = (now - refs.lastActivityMs.current) / 1000
    const isTyping = now - refs.lastKeystrokeMs.current < 4_500
    const isReading = now - refs.lastScrollMs.current < 5_000

    const isSleeping = asleep || engines.machine.getCurrentAnimation() === 'sleep'
    const pageVisible = typeof document === 'undefined' || document.visibilityState !== 'hidden'
    const internal = engines.internal.tick(12, {
      isSleeping,
      isMoving: engines.movement.isMoving(),
      idleSec,
    })
    const ignoredNow = shouldRecordIgnored({
      nowMs: now,
      lastActivityMs: refs.lastActivityMs.current,
      lastIgnoredAtMs: refs.lastIgnoredAtMs.current,
      pageVisible,
      isSleeping,
    })
    if (ignoredNow) {
      refs.lastIgnoredAtMs.current = now
    }
    const moodState = engines.emotion.recordActivity(
      { kind: ignoredNow ? 'ignored' : 'tick', idleSec, nowMs: now },
      internal,
    )

    const snap = model.getSnapshot(now, engines.storage.backend)
    const bkt = engines.tutor.getBktSnapshot()
    const decision = engines.decision.decide(
      {
        nowMs: now,
        pointerNearPip: refs.pointerNear.current,
        isUserTyping: isTyping,
        isUserReading: isReading,
        idleSec,
        recentErrorCount: refs.recentErrorCount.current,
        recentSuccessCount: refs.recentSuccessCount.current,
        roomOnline: refs.roomOnline.current,
        isCompactViewport: map?.isCompact ?? false,
        currentAnchor: engines.movement.getCurrentAnchor(),
        bktOverallMastery: bkt.overallMastery,
        activeLesson: Boolean(engines.tutor.getActiveLesson()),
      },
      internal,
      snap.armScores,
      moodState,
    )

    softlabCore.events.emit(
      'pip.action.selected',
      'pip',
      {
        goal: decision.plan.goal,
        action: decision.plan.targetAnchor,
        animation: decision.plan.animation,
      },
      { dedupeKey: `pip.action:${decision.plan.goal}:${decision.plan.targetAnchor}`, dedupeWindowMs: 500 },
    )

    const canSpeakAutonomously =
      !isTyping &&
      !isReading &&
      !muted &&
      !engines.tutor.getActiveLesson() &&
      now - refs.lastMoodSpokeAt.current >= SPONTANEOUS_SPEECH_COOLDOWN_MS &&
      idleBudgetRef.current.left(refs.lastActivityMs.current, now) > 0
    const spoke = () => {
      refs.lastMoodSpokeAt.current = now
      idleBudgetRef.current.take(1, refs.lastActivityMs.current, now)
    }

    const tone = moodState.feelings ? toneFor(moodState.feelings).tone : 'warm'
    if (canSpeakAutonomously && decision.plan.goal === 'explore_terminal' && idleSec > 30 && internal.socialPreference >= 0.55) {
      spoke()
      const r01Line = isPositiveTone(tone) ? buildRoom01ContextualLine(engines.memory.getState().room01, interfaceLang) : null
      if (r01Line && r01Line !== lastObservationRef.current && moodState.mood === 'curious') {
        lastObservationRef.current = r01Line
        moveToAndSpeak(decision.plan.targetAnchor, r01Line, { autoDismissMs: 5200, soft: true })
      } else {
        speakVoice('spontaneous', moodState.feelings, now)
      }
    } else if (canSpeakAutonomously && (decision.plan.goal === 'rest' || decision.plan.goal === 'sleep') && moodState.mood === 'tired') {
      spoke()
      speakVoice('spontaneous', moodState.feelings, now)
    } else if (canSpeakAutonomously && decision.plan.goal === 'play' && moodState.mood === 'happy') {
      spoke()
      speakVoice('spontaneous', moodState.feelings, now)
    }
    setExpression(decision.plan.expression)
    if (map && decision.plan.targetAnchor !== engines.movement.getCurrentAnchor() && !isTyping && !isReading) {
      navigateToAnchor(decision.plan.targetAnchor, false, () => playAnimation(decision.plan.animation))
    } else {
      playAnimation(decision.plan.animation)
    }

    refs.pointerNear.current = false
    syncSnapshot()
    return decision
  }, [interfaceLang, muted, asleep, setExpression, navigateToAnchor, moveToAndSpeak, playAnimation, syncSnapshot, speakVoice, engines, refs])

  // Time spent hidden or asleep does not count toward being ignored.
  useEffect(() => {
    refs.lastIgnoredAtMs.current = Date.now()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refs.lastIgnoredAtMs.current = Date.now()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [asleep, refs])

  // Track user reading/scrolling in terminal-body for environmental awareness
  useEffect(() => {
    const onScroll = () => {
      refs.lastScrollMs.current = Date.now()
    }
    // A moving pointer is someone there. Keys count through notifyTyping, which needs the idle time before them.
    const onPointer = () => {
      refs.lastActivityMs.current = Date.now()
    }
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('pointermove', onPointer, { passive: true })
    window.addEventListener('pointerdown', onPointer, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('pointerdown', onPointer)
    }
  }, [refs])

  // Autonomous Cognitive Loop (Perception -> Memory -> Goal Selection -> Planning -> Action -> Feedback -> Learning)
  useEffect(() => {
    if (!autoMode || !visible || asleep || paused) return
    let timerId = 0

    const scheduleNext = () => {
      const mood = engines.emotion.getState().mood
      const baseMs = mood === 'tired' ? 18_000 : mood === 'bored' ? 12_000 : 10_500
      const jitterMs = mood === 'tired' ? 8_000 : 5_500
      const delayMs = baseMs + Math.floor(Math.random() * jitterMs)
      timerId = window.setTimeout(() => {
        const cur = engines.machine.getCurrentAnimation()
        if (
          document.visibilityState === 'hidden' ||
          refs.introActive.current ||
          engines.movement.isMoving() ||
          cur === 'training' ||
          cur === 'learning' ||
          cur === 'model_update'
        ) {
          scheduleNext()
          return
        }
        runAutonomousCycle()
        scheduleNext()
      }, delayMs)
    }

    scheduleNext()
    return () => window.clearTimeout(timerId)
  }, [autoMode, visible, asleep, paused, runAutonomousCycle, engines, refs])

  return { runAutonomousCycle }
}
