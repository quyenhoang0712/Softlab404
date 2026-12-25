import { useCallback, useState, type Dispatch, type SetStateAction } from 'react'
import type { Lang } from '../../i18n'
import type { PipSpeechBubble } from '../FloatingDialogue'
import {
  classifyVisitor,
  getReturningGreeting,
  loadVisitorProfile,
  PIP_INTRO_STEPS,
  saveVisitorProfile,
  type VisitorTier,
} from '../intro/pipIntro'
import { getPipPresence, rousePip } from '../presence'
import type { SpatialAnchorId } from '../spatial/terminalEnvironment'
import type { PipAnimationId } from '../types'
import type { PipEngines } from './engines'
import type { PipRefs } from './refs'

interface IntroDeps {
  reducedMotion: boolean
  setSpeechBubble: Dispatch<SetStateAction<PipSpeechBubble | null>>
  playAnimation: (id: PipAnimationId) => void
  navigateToAnchor: (anchor: SpatialAnchorId, urgent?: boolean, onArrive?: () => void) => void
  moveToAndSpeak: (anchor: SpatialAnchorId, text: string, opts?: { command?: string | null; urgent?: boolean; autoDismissMs?: number }) => void
}

/** The first-visit walkthrough and the greeting for visitors who come back. */
export function usePipIntro(engines: PipEngines, refs: PipRefs, deps: IntroDeps) {
  const { reducedMotion, setSpeechBubble, playAnimation, navigateToAnchor, moveToAndSpeak } = deps
  const [visitorTier, setVisitorTier] = useState<VisitorTier>('first_visit')

  const clearIntroTimer = useCallback(() => {
    if (refs.introTimer.current !== null) {
      window.clearTimeout(refs.introTimer.current)
      refs.introTimer.current = null
    }
  }, [refs])

  const skipIntro = useCallback(() => {
    clearIntroTimer()
    refs.introActive.current = false
    const profile = loadVisitorProfile()
    saveVisitorProfile({ ...profile, introSeen: true, lastVisitMs: Date.now() })
    setSpeechBubble(null)
    navigateToAnchor('top_right', false, () => playAnimation('sitting'))
  }, [clearIntroTimer, navigateToAnchor, playAnimation, refs, setSpeechBubble])

  const setOnboardingDisabled = useCallback(
    (disabled: boolean) => {
      const profile = loadVisitorProfile()
      saveVisitorProfile({ ...profile, onboardingDisabled: disabled, introSeen: disabled ? true : profile.introSeen })
      if (disabled) {
        clearIntroTimer()
        refs.introActive.current = false
        setSpeechBubble(null)
      }
    },
    [clearIntroTimer, refs, setSpeechBubble],
  )

  const startIntro = useCallback(
    (lang: Lang, forceReplay = false) => {
      clearIntroTimer()
      const profile = loadVisitorProfile()
      if (!forceReplay && profile.onboardingDisabled) return

      rousePip()
      refs.introActive.current = true

      // Start behind the Terminal edge so PIP visibly climbs up to greet the user
      const map = refs.spatialMap.current
      if (map && !reducedMotion) {
        engines.movement.navigateTo('behind_edge', map, { reducedMotion: true })
      }

      const runStep = (idx: number) => {
        if (!refs.introActive.current) return
        const step = PIP_INTRO_STEPS[idx]
        if (!step) {
          refs.introActive.current = false
          return
        }

        const isLast = idx === PIP_INTRO_STEPS.length - 1
        const showStepBubble = () => {
          if (!refs.introActive.current) return
          playAnimation(step.animation)
          refs.speechId.current += 1
          const nextStep = () => {
            clearIntroTimer()
            runStep(idx + 1)
          }

          if (step.hasChoices) {
            const markSeen = () => {
              refs.introActive.current = false
              const p = loadVisitorProfile()
              saveVisitorProfile({ ...p, introSeen: true, lastVisitMs: Date.now() })
            }
            setSpeechBubble({
              id: refs.speechId.current,
              text: step.text[lang],
              onSkip: skipIntro,
              choices: [
                {
                  label: lang === 'vi' ? 'Khám phá cùng PIP' : 'Explore with PIP',
                  primary: true,
                  onSelect: () => {
                    markSeen()
                    setSpeechBubble(null)
                    // The front Terminal is greeting + help only; lessons wait for the lab's own Terminal.
                    refs.commandRunner.current?.('help')
                    navigateToAnchor('help_btn', true, () => playAnimation('curious'))
                  },
                },
                {
                  label: lang === 'vi' ? 'Vào thẳng Lab' : 'Straight to the lab',
                  onSelect: () => {
                    markSeen()
                    setSpeechBubble(null)
                    navigateToAnchor('join_btn', false, () => playAnimation('greeting'))
                    refs.commandRunner.current?.('join lab')
                  },
                },
                {
                  label: lang === 'vi' ? 'Tìm hiểu về PIP' : 'Learn about PIP',
                  onSelect: () => {
                    markSeen()
                    setSpeechBubble(null)
                    navigateToAnchor('top_center', false, () => {
                      playAnimation('learning')
                      refs.commandRunner.current?.('pip help')
                    })
                  },
                },
              ],
            })
            return
          }

          setSpeechBubble({
            id: refs.speechId.current,
            text: step.text[lang],
            stepLabel: `${idx + 1}/${PIP_INTRO_STEPS.length}`,
            onNext: isLast ? undefined : nextStep,
            onSkip: skipIntro,
          })

          if (!isLast && step.holdMs > 0) {
            refs.introTimer.current = window.setTimeout(() => {
              runStep(idx + 1)
            }, step.holdMs)
          }
        }

        navigateToAnchor(step.anchor, idx === 0, showStepBubble)
      }

      runStep(0)
    },
    [clearIntroTimer, reducedMotion, playAnimation, navigateToAnchor, skipIntro, engines, refs, setSpeechBubble],
  )

  const notifyBootComplete = useCallback(
    (lang: Lang) => {
      if (refs.bootNotified.current) return
      refs.bootNotified.current = true

      const profile = loadVisitorProfile()
      const updated = { ...profile, visits: profile.visits + 1, lastVisitMs: Date.now() }
      const tier = classifyVisitor(updated, engines.tutor.getBktSnapshot())
      setVisitorTier(tier)
      saveVisitorProfile(updated)

      const { visible, asleep } = getPipPresence()
      if (updated.onboardingDisabled || !visible || asleep) return

      if (tier === 'first_visit') {
        // Gentle pause after Terminal boot settles, then PIP climbs up to introduce itself
        refs.introTimer.current = window.setTimeout(() => {
          refs.introTimer.current = null
          // Already typing: yield, as an intro under way does, or it would talk over the answer.
          if (refs.lastKeystrokeMs.current > 0) saveVisitorProfile({ ...loadVisitorProfile(), introSeen: true })
          else startIntro(lang, false)
        }, 380)
      } else if (tier === 'returning') {
        moveToAndSpeak('top_right', getReturningGreeting(lang, 'returning'), {
          urgent: false,
          autoDismissMs: 4800,
        })
        playAnimation('greeting')
      } else {
        // Experienced user: subtle quiet wave on roof, never re-teach mastered basics
        playAnimation('greeting')
      }
    },
    [startIntro, moveToAndSpeak, playAnimation, engines, refs],
  )

  return { visitorTier, clearIntroTimer, skipIntro, setOnboardingDisabled, startIntro, notifyBootComplete }
}
