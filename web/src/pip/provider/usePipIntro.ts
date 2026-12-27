import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { softlabCore } from '../../core'
import type { Lang } from '../../i18n'
import type { PipSpeechBubble } from '../FloatingDialogue'
import {
  PIP_INTRO_CHOICES,
  PIP_INTRO_GREETING,
  PIP_TOUR_CHEER,
  PIP_TOUR_NUDGE,
  type CommandOutcome,
  type PipIntroChoice,
  type PipTourStep,
} from '../intro/pipIntro'
import { getPipPresence, pipMayTalk } from '../presence'
import type { SpatialAnchorId } from '../spatial/terminalEnvironment'
import type { PipAnimationId } from '../types'
import type { PipEngines } from './engines'
import type { PipRefs } from './refs'

/** A moment for the Terminal to settle after its boot, before PIP comes in. */
const ENTRANCE_DELAY_MS = 380
const ENTRANCE_RUN_SEC = 1.8
/** PIP speaks when it arrives, or after this long if something held it up on the way. */
const ENTRANCE_LIMIT_MS = 2500
const CHEER_MS = 4000
/** PIP's run to the button it presses; the pressing and typing after it are in usePressedCommand. */
const PIP_PRESS_RUN_SEC = 3

/** Where the greeting stands. PIP's bubble is worked out from this, so nothing else it says can replace it. */
type IntroView =
  | { kind: 'arriving' }
  | { kind: 'asking' }
  | { kind: 'tour'; steps: readonly PipTourStep[]; index: number; nudged: boolean }
  | { kind: 'cheer' }

interface IntroDeps {
  interfaceLang: Lang
  reducedMotion: boolean
  setSpeechBubble: Dispatch<SetStateAction<PipSpeechBubble | null>>
  playAnimation: (id: PipAnimationId) => void
  navigateToAnchor: (anchor: SpatialAnchorId, urgent?: boolean, onArrive?: () => void, withinSec?: number) => void
}

/** PIP's greeting and its choices and the hands-on tour. */
export function usePipIntro(engines: PipEngines, refs: PipRefs, deps: IntroDeps) {
  const { interfaceLang, reducedMotion, setSpeechBubble, playAnimation, navigateToAnchor } = deps
  const [shown, setShown] = useState<{ id: number; view: IntroView } | null>(null)
  // The same view, for the handlers that run before React renders the new one.
  const current = useRef<IntroView | null>(null)

  const clearIntroTimer = useCallback(() => {
    if (refs.introTimer.current !== null) {
      window.clearTimeout(refs.introTimer.current)
      refs.introTimer.current = null
    }
  }, [refs])

  const show = useCallback((view: IntroView | null) => {
    clearIntroTimer()
    current.current = view
    refs.introActive.current = view !== null
    setSpeechBubble(null)
    setShown(view && { id: ++refs.speechId.current, view })
  }, [clearIntroTimer, refs, setSpeechBubble])

  useEffect(() => clearIntroTimer, [clearIntroTimer])

  const skipIntro = useCallback(() => {
    show(null)
    navigateToAnchor('top_right', false, () => playAnimation('sitting'))
  }, [navigateToAnchor, playAnimation, show])

  const startIntro = useCallback(() => {
    show({ kind: 'arriving' })
    refs.introTimer.current = window.setTimeout(() => {
      // Start behind the Terminal edge so PIP visibly climbs up to greet the visitor
      const map = refs.spatialMap.current
      if (map && !reducedMotion) engines.movement.navigateTo('behind_edge', map, { reducedMotion: true })
      const ask = () => {
        if (current.current?.kind !== 'arriving') return
        show({ kind: 'asking' })
        playAnimation('greeting')
      }
      refs.introTimer.current = window.setTimeout(ask, ENTRANCE_LIMIT_MS)
      // On the left, its bubble keeps clear of the language buttons.
      navigateToAnchor('top_left', true, ask, ENTRANCE_RUN_SEC)
    }, ENTRANCE_DELAY_MS)
  }, [engines, refs, reducedMotion, show, navigateToAnchor, playAnimation])

  const goToStep = useCallback((steps: readonly PipTourStep[], index: number) => {
    const step = steps[index]
    if (!step) {
      show(null)
      return
    }
    show({ kind: 'tour', steps, index, nudged: false })
    navigateToAnchor(step.anchor, true, () => playAnimation(step.animation))
  }, [show, navigateToAnchor, playAnimation])

  const choose = useCallback(({ action }: PipIntroChoice) => {
    if (action.kind === 'tour') {
      goToStep(action.steps, 0)
      return
    }
    show(null)
    refs.commandRunner.current?.(action.command, arrived => {
      navigateToAnchor(action.button, true, () => {
        playAnimation('bounce')
        arrived()
      }, PIP_PRESS_RUN_SEC)
    })
  }, [goToStep, navigateToAnchor, playAnimation, refs, show])

  /** Typing is an answer to the greeting: PIP gets out of the way. The tour stays. */
  const noteTyping = useCallback(() => {
    const view = current.current
    if (view?.kind === 'arriving' || view?.kind === 'asking') show(null)
  }, [show])

  /** Every command run in the front Terminal, typed or pressed. It has already run: PIP only comments. */
  const noteCommand = useCallback((rawCmd: string, outcome: CommandOutcome) => {
    const view = current.current
    if (!view || view.kind === 'cheer') return
    if (view.kind !== 'tour') {
      show(null)
    } else if (outcome === 'entered-room') {
      show({ kind: 'cheer' })
      refs.introTimer.current = window.setTimeout(() => show(null), CHEER_MS)
      playAnimation('celebration')
    } else if (view.steps[view.index].passes?.(rawCmd, outcome)) {
      goToStep(view.steps, view.index + 1)
    } else if (outcome === 'ok') {
      show({ ...view, nudged: true })
    }
  }, [goToStep, playAnimation, refs, show])

  // In the room, by whatever way (the room cards run no command): nothing left to ask.
  useEffect(() => softlabCore.events.on('room.enter', () => show(null)), [show])

  const introBubble = useMemo<PipSpeechBubble | null>(() => {
    if (!shown || shown.view.kind === 'arriving') return null
    const { id, view } = shown
    if (view.kind === 'cheer') return { id, text: PIP_TOUR_CHEER[interfaceLang] }
    if (view.kind === 'asking') {
      return {
        id,
        text: PIP_INTRO_GREETING[interfaceLang],
        onSkip: skipIntro,
        choices: PIP_INTRO_CHOICES.map((choice, i) => ({
          label: choice.label[interfaceLang],
          primary: i === 0,
          onSelect: () => choose(choice),
        })),
      }
    }
    const { steps, index, nudged } = view
    const step = steps[index]
    const touch = window.matchMedia('(pointer: coarse)').matches
    const text = ((touch && step.touchText) || step.text)[interfaceLang]
    return {
      id,
      text: nudged ? `${PIP_TOUR_NUDGE[interfaceLang]} ${text}` : text,
      stepLabel: `${index + 1}/${steps.length}`,
      onNext: step.passes ? undefined : () => goToStep(steps, index + 1),
      onSkip: skipIntro,
    }
  }, [shown, interfaceLang, skipIntro, choose, goToStep])

  /** Every time the Terminal boots, unless the visitor muted PIP or put it away. */
  const notifyBootComplete = useCallback(() => {
    // Coming back from the room is not a boot.
    if (refs.bootNotified.current) return
    refs.bootNotified.current = true
    if (pipMayTalk(getPipPresence())) startIntro()
  }, [startIntro, refs])

  return { introBubble, notifyBootComplete, noteTyping, noteCommand }
}
