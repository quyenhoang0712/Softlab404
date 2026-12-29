import { useCallback, type Dispatch, type SetStateAction } from 'react'
import type { Lang } from '../../i18n'
import type { PipExpressionId } from '../animation/expressions'
import type { PipDialogue } from '../autonomy/dialogue'
import type { PipSpeechBubble } from '../FloatingDialogue'
import { requestHide } from '../labMischief'
import { computeBoundedReward } from '../ml/reward'
import { getPipPresence, rousePip, updatePipPresence } from '../presence'
import type { SpatialAnchorId } from '../spatial/terminalEnvironment'
import { alignReplyAnimation, replyExpressionForFeeling } from '../tutor/tutorEngine'
import type { PipAnimationId, PipCommandPrediction } from '../types'
import type { PipEngines } from './engines'
import type { PipRefs } from './refs'

interface CareDeps {
  interfaceLang: Lang
  dialogue: PipDialogue
  paused: boolean
  setPausedState: Dispatch<SetStateAction<boolean>>
  setActiveSuggestion: Dispatch<SetStateAction<PipCommandPrediction | null>>
  setSpeechBubble: Dispatch<SetStateAction<PipSpeechBubble | null>>
  playAnimation: (id: PipAnimationId) => void
  setExpression: (expr: PipExpressionId) => void
  quip: (topic: Parameters<PipDialogue['next']>[0]) => void
  navigateToAnchor: (anchor: SpatialAnchorId, urgent?: boolean, onArrive?: () => void) => void
  moveToAndSpeak: (anchor: SpatialAnchorId, text: string, opts?: { command?: string | null; urgent?: boolean; autoDismissMs?: number }) => void
  flashNote: (text: string, durationMs?: number) => void
  persistModel: () => void
  syncSnapshot: () => void
}

/** Direct care of PIP: show, hide, sleep, pet and play with it, and the ML commands that train, predict or reset it. */
export function usePipCare(engines: PipEngines, refs: PipRefs, deps: CareDeps) {
  const {
    interfaceLang, dialogue, paused, setPausedState, setActiveSuggestion, setSpeechBubble, playAnimation,
    setExpression, quip, navigateToAnchor, moveToAndSpeak, flashNote, persistModel, syncSnapshot,
  } = deps

  const showPip = useCallback(() => {
    rousePip()
    playAnimation('peek')
  }, [playAnimation])

  const hidePip = useCallback(() => {
    const model = engines.model
    const ctx = model.computeContextVector(Date.now())
    model.recordFeedback(computeBoundedReward('hidden_penalty', ctx), 'hidden_penalty')
    persistModel()
    setActiveSuggestion(null)
    updatePipPresence({ visible: false })
  }, [persistModel, engines, setActiveSuggestion])

  const sleepPip = useCallback(() => {
    updatePipPresence({ visible: true, asleep: true })
    setActiveSuggestion(null)
    setSpeechBubble(null)
    engines.emotion.recordActivity({ kind: 'rest' }, engines.internal.getState())
    playAnimation('sleep')
    syncSnapshot()
  }, [playAnimation, setActiveSuggestion, setSpeechBubble, engines, syncSnapshot])

  const wakePip = useCallback(() => {
    rousePip()
    const next = engines.internal.onInteraction('return_wake')
    engines.emotion.recordActivity({ kind: 'wake' }, next)
    playAnimation('wake_up')
    syncSnapshot()
  }, [playAnimation, engines, syncSnapshot])

  const setAutoMode = useCallback((enabled: boolean) => {
    updatePipPresence({ autoMode: enabled })
    if (!enabled) setActiveSuggestion(null)
  }, [setActiveSuggestion])

  const setPaused = useCallback((nextPaused: boolean) => {
    setPausedState(nextPaused)
    engines.machine.setPaused(nextPaused)
  }, [engines, setPausedState])

  const runPredict = useCallback(() => {
    const model = engines.model
    model.recordInteraction(Date.now())
    const pred = model.predict(Date.now())
    playAnimation('prediction')
    if (pred.suggestedCommand) {
      model.recordSuggestionShown()
      setActiveSuggestion(pred.suggestedCommand)
    }
    persistModel()
    return pred
  }, [playAnimation, persistModel, engines, setActiveSuggestion])

  const runLearn = useCallback(() => {
    const model = engines.model
    const res = model.consolidate(Date.now())
    playAnimation('training')
    flashNote(`LinUCB consolidated (${res.sampleCount} samples)`)
    persistModel()
    return res
  }, [playAnimation, flashNote, persistModel, engines])

  const giveFeedback = useCallback(
    (positive: boolean) => {
      const model = engines.model
      const tutor = engines.tutor
      const entry = model.recordFeedback(
        positive ? 1.0 : -1.0,
        positive ? 'explicit_positive' : 'explicit_negative',
      )
      tutor.teaching.recordOutcome(positive ? 1.0 : -1.0)
      dialogue.recordPreferenceFeedback(positive)
      engines.memory.recordVoluntaryFeedback(positive, 'cli_feedback')
      if (!getPipPresence().asleep) {
        engines.bond.recordEvent(positive ? 'feedback_pos' : 'feedback_neg')
        const next = engines.internal.onInteraction(positive ? 'feedback_pos' : 'feedback_neg')
        engines.emotion.recordActivity({ kind: positive ? 'feedback_pos' : 'feedback_neg' }, next)
      }
      engines.decision.attachActualReward(entry.reward)
      playAnimation(positive ? 'learning' : 'error_recovery')
      flashNote(positive ? `Reward +1.0 -> ${entry.arm}` : `Reward -1.0 -> ${entry.arm}`)
      persistModel()
      return entry
    },
    [playAnimation, flashNote, persistModel, engines, dialogue],
  )

  const handlePetClick = useCallback(() => {
    const now = Date.now()
    if (now < refs.nextPoke.current || paused) return
    updatePipPresence({ asleep: false })
    refs.lastActivityMs.current = now
    const model = engines.model
    model.recordInteraction(now)
    engines.memory.recordPattern('clicks', now)

    // Hide-and-seek discovery!
    if (engines.movement.getCurrentAnchor() === 'behind_edge' && !refs.introActive.current) {
      engines.memory.recordPattern('hideAndSeekFinds', now)
      engines.bond.recordEvent('found_hiding', now)
      const afterFind = engines.internal.onInteraction('click')
      engines.emotion.recordActivity({ kind: 'found_hiding', nowMs: now }, afterFind)
      const entry = model.recordFeedback(0.75, 'interaction_click')
      engines.decision.attachActualReward(entry.reward)
      setExpression('excited')
      moveToAndSpeak('top_right', interfaceLang === 'vi' ? 'Tìm thấy tôi rồi!' : 'You found me!', { urgent: true, autoDismissMs: 3600 })
      playAnimation('celebration')
      persistModel()
      return
    }

    // Track rapid repeated poking (4+ clicks within 3.5s -> annoyed reaction)
    refs.recentClickTimestamps.current = refs.recentClickTimestamps.current.filter(t => now - t <= 3500)
    refs.recentClickTimestamps.current.push(now)
    if (refs.recentClickTimestamps.current.length >= Math.round(3 + engines.internal.getState().patience * 2)) {
      refs.recentClickTimestamps.current = []
      refs.nextPoke.current = now + 10000
      engines.memory.recordPattern('pokeSpams', now)
      engines.bond.recordEvent('poke_spam', now)
      const mood = engines.internal.onInteraction('poke_spam')
      engines.emotion.recordActivity({ kind: 'poke_spam', nowMs: now }, mood)
      setExpression(mood.anger > 0.9 ? 'rage' : 'angry')
      quip('poke')
      playAnimation('angry')
      // Storming off mid-walkthrough would cancel the intro's next step, so PIP stays put until it ends.
      if (!refs.introActive.current) {
        navigateToAnchor(engines.movement.getCurrentAnchor() === 'top_left' ? 'top_right' : 'top_left', true)
      }
      persistModel()
      return
    }

    const next = engines.internal.onInteraction('click')
    engines.bond.recordEvent('click', now)
    engines.emotion.recordActivity({ kind: 'click', nowMs: now }, next)
    const entry = model.recordFeedback(0.35, 'interaction_click')
    engines.decision.attachActualReward(entry.reward)
    const reactions: PipAnimationId[] = ['happy', 'bounce', 'curious', 'dance']
    const nextAnim = reactions[model.getSnapshot().sampleCount % reactions.length]
    setExpression(nextAnim === 'curious' ? 'curious' : 'happy')
    playAnimation(nextAnim)
    persistModel()
  }, [interfaceLang, paused, playAnimation, setExpression, moveToAndSpeak, navigateToAnchor, persistModel, quip, engines, refs])

  const handleHoverPip = useCallback(() => {
    if (getPipPresence().asleep) return
    const now = Date.now()
    refs.pointerNear.current = true
    engines.memory.recordPattern('hovers', now)
    const next = engines.internal.onInteraction('hover')
    engines.emotion.recordActivity({ kind: 'hover', nowMs: now }, next)
    const cur = engines.machine.getCurrentAnimation()
    if (cur === 'idle' || cur === 'sitting' || cur === 'breathing') {
      setExpression('curious')
    }
    syncSnapshot()
  }, [setExpression, engines, refs, syncSnapshot])

  const handleHeadPat = useCallback(
    (lang: Lang = 'en') => {
      const now = Date.now()
      refs.lastActivityMs.current = now
      updatePipPresence({ asleep: false })
      engines.memory.recordPattern('headPats', now)
      engines.bond.recordEvent('head_pat', now)
      const next = engines.internal.onInteraction('head_pat')
      const nextMood = engines.emotion.recordActivity({ kind: 'head_pat', nowMs: now }, next)
      const entry = engines.model.recordFeedback(0.55, 'interaction_click')
      engines.decision.attachActualReward(entry.reward)
      const feeling = nextMood.emotion3d?.emotion ?? nextMood.feelings?.top
      setExpression(feeling === 'happy' || !feeling ? 'proud' : replyExpressionForFeeling(feeling) ?? 'proud')
      playAnimation(alignReplyAnimation('happy', feeling))
      // A pat never covers the walkthrough, its choices or a command waiting to be run.
      if (!refs.introActive.current) {
        const seq = dialogue.speakPat(nextMood.feelings, lang, { nowMs: now })
        refs.speechId.current += 1
        const line = { id: refs.speechId.current, text: seq.lines[0], autoDismissMs: 2800 }
        setSpeechBubble(prev => (prev?.command || prev?.choices ? prev : line))
      }
      persistModel()
    },
    [dialogue, setExpression, playAnimation, persistModel, engines, refs, setSpeechBubble],
  )

  const requestRest = useCallback(() => {
    engines.memory.recordPattern('restRequests', Date.now())
    engines.emotion.recordActivity({ kind: 'rest' }, engines.internal.getState())
    quip('rest')
    setExpression('sleepy')
    navigateToAnchor('bottom_right', false, () => {
      setExpression('sleeping')
      updatePipPresence({ asleep: true })
      playAnimation('sleep')
    })
    persistModel()
  }, [setExpression, navigateToAnchor, playAnimation, persistModel, quip, engines])

  const playHideAndSeek = useCallback(() => {
    rousePip()
    const next = engines.internal.onInteraction('click')
    engines.emotion.recordActivity({ kind: 'hide_seek' }, next)
    setExpression('playful')
    navigateToAnchor('behind_edge', true, () => playAnimation('hiding'))
    requestHide()
    syncSnapshot()
  }, [setExpression, navigateToAnchor, playAnimation, engines, syncSnapshot])

  const handlePokeAnnoy = useCallback(
    (stage: 3 | 4) => {
      const now = Date.now()
      refs.lastActivityMs.current = now
      engines.memory.recordPattern('pokeSpams', now)
      engines.bond.recordEvent('poke_spam', now)
      const next = engines.internal.onInteraction('poke_spam')
      engines.emotion.recordActivity({ kind: 'poke_spam', detail: `stage_${stage}`, nowMs: now }, next)
      setExpression(stage === 4 ? 'bored' : 'annoyed')
      persistModel()
    },
    [engines, refs, setExpression, persistModel],
  )

  const callPipToPoint = useCallback(
    (localX: number, localY: number) => {
      const map = refs.spatialMap.current
      if (!map) return
      let closest: SpatialAnchorId = 'top_center'
      let bestDist = Infinity
      for (const anchor of Object.values(map.anchors)) {
        if (!anchor.safeRest) continue
        const d = Math.hypot(anchor.x - localX, anchor.y - localY)
        if (d < bestDist) {
          bestDist = d
          closest = anchor.id
        }
      }
      rousePip()
      setExpression('curious')
      navigateToAnchor(closest, true, () => playAnimation('greeting'))
    },
    [setExpression, navigateToAnchor, playAnimation, refs],
  )

  const resetModel = useCallback(async () => {
    const model = engines.model
    const tutor = engines.tutor
    const storage = engines.storage
    const now = Date.now()
    model.reset(now)
    tutor.reset()
    engines.internal.reset()
    engines.memory.reset(now)
    engines.bond.reset(now)
    engines.emotion.reset(now)
    engines.emotion.setFriendshipFamiliarity(0)
    await storage.clear()
    await storage.save({ ...model.exportState(), tutorState: tutor.exportState() })
    setActiveSuggestion(null)
    playAnimation('pixel_disintegration')
    flashNote('Model, BKT tutor & friendship reset')
    syncSnapshot()
  }, [playAnimation, flashNote, syncSnapshot, engines, setActiveSuggestion])

  return {
    showPip, hidePip, sleepPip, wakePip, setAutoMode, setPaused, runPredict, runLearn, giveFeedback, handlePetClick,
    handleHoverPip, handleHeadPat, handlePokeAnnoy, requestRest, playHideAndSeek, callPipToPoint, resetModel,
  }
}
