import { useCallback, type Dispatch, type SetStateAction } from 'react'
import type { Lang } from '../../i18n'
import type { PipExpressionId } from '../animation/expressions'
import type { PipDialogue } from '../autonomy/dialogue'
import type { PipSpeechBubble } from '../FloatingDialogue'
import { loadVisitorProfile, saveVisitorProfile } from '../intro/pipIntro'
import type { SpatialAnchorId } from '../spatial/terminalEnvironment'
import { loadIntentModel } from '../tutor/intentClassifier'
import type { PipAnimationId, PipCommandPrediction } from '../types'
import type { PipEngines } from './engines'
import type { PipRefs } from './refs'

/** What PIP should say after a failed command: a command to try, or a problem that has no command to fix it. */
export type TerminalRecovery = string | { kind: 'api_unreachable' }

interface BridgeDeps {
  interfaceLang: Lang
  dialogue: PipDialogue
  visible: boolean
  asleep: boolean
  paused: boolean
  muted: boolean
  autoMode: boolean
  activeSuggestion: PipCommandPrediction | null
  setActiveSuggestion: Dispatch<SetStateAction<PipCommandPrediction | null>>
  setSpeechBubble: Dispatch<SetStateAction<PipSpeechBubble | null>>
  clearIntroTimer: () => void
  playAnimation: (id: PipAnimationId) => void
  setExpression: (expr: PipExpressionId) => void
  quip: (topic: Parameters<PipDialogue['next']>[0]) => void
  navigateToAnchor: (anchor: SpatialAnchorId, urgent?: boolean, onArrive?: () => void) => void
  moveToAndSpeak: (anchor: SpatialAnchorId, text: string, opts?: { command?: string | null; urgent?: boolean; autoDismissMs?: number }) => void
  persistModel: () => void
}

/** The Terminal's side of PIP: typing, results, suggestions it accepts or dismisses, and the runner PIP types into. */
export function usePipTerminalBridge(engines: PipEngines, refs: PipRefs, deps: BridgeDeps) {
  const {
    interfaceLang, dialogue, visible, asleep, paused, muted, autoMode, activeSuggestion, setActiveSuggestion, setSpeechBubble,
    clearIntroTimer, playAnimation, setExpression, quip, navigateToAnchor, moveToAndSpeak, persistModel,
  } = deps

  const notifyTyping = useCallback((text?: string) => {
    // Someone typing a PIP command may be about to ask something: fetch the intent model now,
    // so 'pip ask' rarely hits basic mode. Nobody else pays for it.
    if (text && /^\s*pip\b/i.test(text)) loadIntentModel().catch(() => {})
    const now = Date.now()
    const wasLongIdle = now - refs.lastActivityMs.current > 28_000
    refs.lastKeystrokeMs.current = now
    refs.lastActivityMs.current = now
    // If user starts typing during intro, gracefully yield without blocking them
    if (refs.introActive.current) {
      clearIntroTimer()
      refs.introActive.current = false
      const profile = loadVisitorProfile()
      saveVisitorProfile({ ...profile, introSeen: true, lastVisitMs: now })
      setSpeechBubble(null)
    }
    if (wasLongIdle && visible && !asleep) {
      setExpression(engines.machine.getCurrentAnimation() === 'sleep' ? 'annoyed' : 'embarrassed')
      quip('back')
      playAnimation('surprised')
    }
  }, [clearIntroTimer, playAnimation, visible, asleep, setExpression, quip, engines, refs, setSpeechBubble])

  const notifyClearCommand = useCallback(() => {
    if (!visible || asleep) return
    playAnimation('surprised')
    setExpression('surprised')
    quip('clear')
    navigateToAnchor('top_center', true, () => playAnimation('bounce'))
  }, [visible, asleep, playAnimation, navigateToAnchor, setExpression, quip])

  const proposeSuggestion = useCallback(
    (command: string, probability = 0.85, reason: PipCommandPrediction['reason'] = 'markov', words?: string) => {
      setActiveSuggestion({ command, probability, reason })
      const targetAnchor: SpatialAnchorId =
        command.startsWith('join') || command.startsWith('enter')
          ? 'join_btn'
          : command === 'help'
            ? 'help_btn'
            : 'input_edge'
      moveToAndSpeak(targetAnchor, words ?? (interfaceLang === 'vi' ? `Thử lệnh '${command}' nhé?` : `Try '${command}'?`), {
        command,
        urgent: true,
        autoDismissMs: 14_000,
      })
    },
    [moveToAndSpeak, interfaceLang, setActiveSuggestion],
  )

  const observeTerminalResult = useCallback(
    (rawCmd: string, wasError: boolean, lang: Lang, recovery?: TerminalRecovery) => {
      refs.lastActivityMs.current = Date.now()
      const tutor = engines.tutor
      const obs = tutor.observeTerminalExecution(rawCmd, wasError, lang)
      refs.recentErrorCount.current = wasError ? refs.recentErrorCount.current + 1 : 0
      refs.recentSuccessCount.current = wasError ? 0 : refs.recentSuccessCount.current + 1
      const nextInternal = engines.internal.onInteraction(wasError ? 'command_err' : 'command_ok')
      engines.emotion.recordActivity({ kind: wasError ? 'command_err' : 'command_ok', detail: rawCmd }, nextInternal)
      if (wasError && (muted || !tutor.isTutorEnabled() || Date.now() < refs.errorHintAt.current)) {
        persistModel()
        return []
      }
      if (wasError) refs.errorHintAt.current = Date.now() + 12000
      if (!visible || asleep || paused) { persistModel(); return obs.feedbackLines }
      if (obs.lessonCompleted) {
        setExpression('smug')
        const afterLesson = engines.internal.onInteraction('lesson_pass')
        engines.emotion.recordActivity({ kind: 'lesson_pass' }, afterLesson)
        moveToAndSpeak(
          'top_center',
          dialogue.next('lesson', lang) + ' ' + obs.lessonCompleted.feedbackOnPass[lang],
          { urgent: true, autoDismissMs: 7000 },
        )
        playAnimation('celebration')
      } else if (wasError && recovery && typeof recovery !== 'string') {
        // A dropped API connection is not the visitor's mistake: say so plainly, no command to type.
        setExpression('confused')
        moveToAndSpeak(
          'error_spot',
          lang === 'vi'
            ? 'Có vẻ kết nối API đang gián đoạn, thử lại sau chút nhé.'
            : 'Looks like the API connection dropped. Give it a moment and try again.',
          { autoDismissMs: 5000 },
        )
      } else if (wasError && recovery) {
        moveToAndSpeak('error_spot', (lang === 'vi' ? 'Hừm… thử ' : 'Hmph… try ') + `'${recovery}'`, { autoDismissMs: 4000 })
      } else if (wasError && obs.correction && obs.correction.kind !== 'valid') {
        const repeated = refs.recentErrorCount.current > 1
        setExpression(repeated ? 'annoyed' : 'confused')
        moveToAndSpeak(
          'error_spot',
          // Not a slip: the reason is an answer in itself.
          (obs.correction.kind === 'unsupported' ? '' : dialogue.next(repeated ? 'repeat' : 'typo', lang) + ' ') + obs.correction.reason[lang],
          {
            command: obs.correction.suggestedCommand,
            urgent: true,
            autoDismissMs: 14_000,
          },
        )
        playAnimation('head_tilt')
      } else if (/^(help|pip (help|explain|practice|lesson))\b/i.test(rawCmd)) {
        setExpression('focused')
        quip('help')
      } else if (!wasError && !/^pip\b/i.test(rawCmd)) {
        setExpression('proud')
        if (refs.recentSuccessCount.current === 1) quip('proud')
      } else if (obs.animation && visible) {
        playAnimation(obs.animation)
      }
      persistModel()
      return obs.feedbackLines
    },
    [visible, asleep, paused, muted, playAnimation, moveToAndSpeak, persistModel, setExpression, quip, dialogue, engines, refs],
  )

  const acceptSuggestion = useCallback((confirmedCommand?: string) => {
    const command = confirmedCommand ?? activeSuggestion?.command
    if (!command) return
    const now = Date.now()
    const model = engines.model
    model.recordSuggestionOutcome(true, now)
    const next = engines.internal.onInteraction('command_ok')
    engines.emotion.recordActivity({ kind: 'suggestion_accept', detail: command, nowMs: now }, next)
    setActiveSuggestion(null)
    playAnimation('celebration')
    persistModel()
    if (refs.commandRunner.current) {
      refs.commandRunner.current(command)
    }
  }, [activeSuggestion, playAnimation, persistModel, engines, refs, setActiveSuggestion])

  const dismissSuggestion = useCallback(() => {
    if (!activeSuggestion) return
    const now = Date.now()
    const model = engines.model
    model.recordSuggestionOutcome(false, now)
    const next = engines.internal.onInteraction('suggestion_dismiss')
    engines.emotion.recordActivity({ kind: 'suggestion_dismiss', detail: activeSuggestion.command, nowMs: now }, next)
    setActiveSuggestion(null)
    playAnimation('head_tilt')
    persistModel()
  }, [activeSuggestion, playAnimation, persistModel, engines, setActiveSuggestion])

  const recordTerminalCommand = useCallback(
    (rawCmd: string) => {
      const now = Date.now()
      // A command run by a button (not typed) also means the visitor moved on from the walkthrough:
      // end it here, or it stays half-open and keeps PIP's quips and idle life switched off.
      if (refs.introActive.current) {
        clearIntroTimer()
        refs.introActive.current = false
        const profile = loadVisitorProfile()
        saveVisitorProfile({ ...profile, introSeen: true, lastVisitMs: now })
        setSpeechBubble(null)
      }
      const model = engines.model
      const verb = model.recordCommand(rawCmd, now)
      if (verb === 'pip') {
        const next = engines.internal.onInteraction('pip_command')
        engines.emotion.recordActivity({ kind: 'pip_command', detail: rawCmd, nowMs: now }, next)
      } else if (visible && autoMode && !paused) {
        if (verb === 'joinroom' || verb === 'enterroom' || verb === 'enter') {
          playAnimation('scanning')
        } else if (verb === 'help' || verb === 'rooms' || verb === 'ls') {
          playAnimation('curious')
        } else if (verb === 'other') {
          playAnimation('confused')
        }
      }
      persistModel()
    },
    [visible, autoMode, paused, playAnimation, persistModel, engines, refs, clearIntroTimer, setSpeechBubble],
  )

  const registerCommandRunner = useCallback((runner: ((cmd: string) => void) | null) => {
    refs.commandRunner.current = runner
  }, [refs])

  return {
    notifyTyping, notifyClearCommand, proposeSuggestion, observeTerminalResult, acceptSuggestion, dismissSuggestion,
    recordTerminalCommand, registerCommandRunner,
  }
}
