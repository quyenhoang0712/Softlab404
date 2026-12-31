import { useCallback, type Dispatch, type SetStateAction } from 'react'
import type { Lang } from '../host'
import type { PipExpressionId } from '../animation/expressions'
import type { PipDialogue, VoiceCategory } from '../autonomy/dialogue'
import { isUnfeltPipCommand } from '../commands/registry'
import type { PipMoodState } from '../autonomy/emotionEngine'
import type { BondEventKind } from '../bond/bondModel'
import type { Feelings } from '../feelings/feelingsModel'
import { isPositiveTone, toneFor } from '../feelings/voice'
import type { CommandOutcome } from '../intro/pipIntro'
import { getPipPresence } from '../presence'
import type { SpatialAnchorId } from '../spatial/terminalEnvironment'
import { loadBookLibrary } from '../library/libraryLoader'
import { loadIntentModel } from '../tutor/intentClassifier'
import {
  SMALL_TALK_ANIMATION,
  alignReplyAnimation,
  replyExpressionForFeeling,
  smallTalkToActivityKind,
} from '../tutor/tutorEngine'
import type { PipAnimationId, PipCommandPrediction } from '../types'
import type { PipEngines } from './engines'
import type { PipCommandRunner, PipRefs } from './refs'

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
  noteTyping: () => void
  noteCommand: (rawCmd: string, outcome: CommandOutcome) => void
  playAnimation: (id: PipAnimationId) => void
  setExpression: (expr: PipExpressionId) => void
  quip: (topic: Parameters<PipDialogue['next']>[0]) => void
  speakVoice: (category: VoiceCategory, feelings: Feelings | undefined, nowMs?: number) => void
  navigateToAnchor: (anchor: SpatialAnchorId, urgent?: boolean, onArrive?: () => void) => void
  moveToAndSpeak: (anchor: SpatialAnchorId, text: string, opts?: { command?: string | null; urgent?: boolean; autoDismissMs?: number; animation?: PipAnimationId }) => void
  persistModel: () => void
}

/** Maps small-talk feeling kinds onto their corresponding bond event kind (omitting goodbye). */
function toSmallTalkBondEvent(kind: string | null | undefined): BondEventKind | null {
  switch (kind) {
    case 'say_greeting':
    case 'say_how_are_you':
    case 'say_thanks':
    case 'say_praise':
    case 'say_love':
    case 'say_laugh':
    case 'say_sorry':
    case 'say_insult':
      return kind
    default:
      return null
  }
}

/** The Terminal's side of PIP: typing, results, suggestions it accepts or dismisses, and the runner PIP types into. */
export function usePipTerminalBridge(engines: PipEngines, refs: PipRefs, deps: BridgeDeps) {
  const {
    interfaceLang, dialogue, visible, asleep, paused, muted, autoMode, activeSuggestion, setActiveSuggestion,
    noteTyping, noteCommand, playAnimation, setExpression, quip, speakVoice, navigateToAnchor, moveToAndSpeak, persistModel,
  } = deps

  const notifyTyping = useCallback((text?: string) => {
    // Someone typing a PIP command may be about to ask something: fetch the intent model (and books for 'pip ask')
    // now, so questions rarely wait. Nobody else pays for it.
    if (text && /^\s*pip\b/i.test(text)) loadIntentModel().catch(() => {})
    if (text && /^\s*pip\s+ask\b/i.test(text)) loadBookLibrary().catch(() => {})
    const now = Date.now()
    const wasLongIdle = now - refs.lastActivityMs.current > 28_000
    refs.lastKeystrokeMs.current = now
    refs.lastActivityMs.current = now
    noteTyping()
    if (wasLongIdle && visible && !asleep) {
      const moodState = engines.emotion.getState()
      const feeling = moodState.emotion3d?.emotion ?? moodState.feelings?.top
      setExpression(
        engines.machine.getCurrentAnimation() === 'sleep'
          ? 'annoyed'
          : replyExpressionForFeeling(feeling) ?? 'embarrassed',
      )
      speakVoice('greeting', moodState.feelings, now)
      playAnimation(alignReplyAnimation('surprised', feeling))
    }
  }, [noteTyping, playAnimation, visible, asleep, setExpression, speakVoice, engines, refs])

  const notifyClearCommand = useCallback(() => {
    if (!visible || asleep || refs.introActive.current) return
    playAnimation('surprised')
    setExpression('surprised')
    quip('clear')
    navigateToAnchor('top_center', true, () => playAnimation('bounce'))
  }, [visible, asleep, playAnimation, navigateToAnchor, setExpression, quip, refs])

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

  const recordSmallTalk = useCallback(
    (topic: string, rawInput?: string): PipMoodState | null => {
      if (getPipPresence().asleep) return null
      const kind = smallTalkToActivityKind(topic)
      if (!kind) return null
      const now = Date.now()
      refs.lastActivityMs.current = now
      const bondKind = toSmallTalkBondEvent(kind)
      if (bondKind) engines.bond.recordEvent(bondKind, now)
      const nextMood = engines.emotion.recordActivity(
        { kind, detail: rawInput ?? topic, nowMs: now },
        engines.internal.getState(),
      )
      persistModel()
      return nextMood
    },
    [engines, refs, persistModel],
  )

  const observeTerminalResult = useCallback(
    (rawCmd: string, wasError: boolean, lang: Lang, recovery?: TerminalRecovery) => {
      const now = Date.now()
      refs.lastActivityMs.current = now
      const tutor = engines.tutor
      const obs = tutor.observeTerminalExecution(rawCmd, wasError, lang, engines.emotion.getState().feelings)
      const smallTalkTopic = wasError ? obs.correction?.smallTalkTopic : undefined
      const smallTalkKind = smallTalkToActivityKind(smallTalkTopic)
      const answeredQuestion = Boolean(wasError && obs.correction?.answeredQuestion)
      const talkedToPip = Boolean(smallTalkTopic || answeredQuestion)
      if (!wasError) {
        refs.recentErrorCount.current = 0
        refs.recentSuccessCount.current += 1
      } else if (!talkedToPip) {
        refs.recentErrorCount.current += 1
        refs.recentSuccessCount.current = 0
      }
      let currentMood = engines.emotion.getState()
      const visitorAsleep = getPipPresence().asleep
      // Run as a pip command, as the prompt reads it: 'pip' and a space. 'pip, how are you' is a sentence to PIP, no command.
      const toPip = /^pip(?:\s|$)/i.test(rawCmd.trim())
      // One command is one event: "pip ask sorry" was already felt as an apology, "pip interact sleep" as a rest.
      // While the visitor has PIP asleep, passive commands never step or wake the feelings network (SPEC: rest until wake).
      const alreadyFelt = toPip && engines.emotion.feltCount !== refs.feltBeforeCommand.current
      if (visitorAsleep || alreadyFelt || (toPip && isUnfeltPipCommand(rawCmd))) {
        // nothing more to feel
      } else if (toPip && !wasError) {
        currentMood = engines.emotion.recordActivity(
          { kind: 'pip_command', detail: rawCmd, nowMs: now },
          engines.internal.getState(),
        )
      } else if (smallTalkKind) {
        const bondKind = toSmallTalkBondEvent(smallTalkKind)
        if (bondKind) engines.bond.recordEvent(bondKind, now)
        currentMood = engines.emotion.recordActivity(
          { kind: smallTalkKind, detail: rawCmd, nowMs: now },
          engines.internal.getState(),
        )
      } else if (answeredQuestion || smallTalkTopic) {
        // A question understood at the prompt is someone talking to PIP, the same kind of visit as 'pip ask'.
        const nextInternal = engines.internal.onInteraction('pip_command')
        currentMood = engines.emotion.recordActivity(
          { kind: 'pip_command', detail: rawCmd, nowMs: now },
          nextInternal,
        )
      } else {
        if (!wasError) engines.bond.recordEvent('command_ok', now)
        const nextInternal = engines.internal.onInteraction(wasError ? 'command_err' : 'command_ok')
        currentMood = engines.emotion.recordActivity(
          { kind: wasError ? 'command_err' : 'command_ok', detail: rawCmd, nowMs: now },
          nextInternal,
        )
      }
      if (wasError && (muted || !tutor.isTutorEnabled() || (!talkedToPip && now < refs.errorHintAt.current))) {
        persistModel()
        return []
      }
      if (wasError && !talkedToPip) refs.errorHintAt.current = now + 12000
      // Skip the bubble, face and motion while hidden, asleep, paused or mid-tour (muting is what silences Terminal lines).
      if (!visible || asleep || visitorAsleep || paused || refs.introActive.current) { persistModel(); return obs.feedbackLines }
      if (obs.lessonCompleted) {
        setExpression('smug')
        engines.bond.recordEvent('lesson_pass', now)
        const afterLesson = engines.internal.onInteraction('lesson_pass')
        engines.emotion.recordActivity({ kind: 'lesson_pass', nowMs: now }, afterLesson)
        moveToAndSpeak(
          'top_center',
          dialogue.next('lesson', lang) + ' ' + obs.lessonCompleted.feedbackOnPass[lang],
          { urgent: true, autoDismissMs: 7000 },
        )
        playAnimation('celebration')
      } else if (wasError && smallTalkTopic && obs.correction) {
        const voiced = currentMood.feelings
          ? tutor.voiceSmallTalk(smallTalkTopic, currentMood.feelings, lang, dialogue)
          : null
        const feeling = voiced?.mood ?? currentMood.emotion3d?.emotion ?? currentMood.feelings?.top
        const anim = alignReplyAnimation(SMALL_TALK_ANIMATION[smallTalkTopic] ?? 'head_tilt', feeling)
        const expr = replyExpressionForFeeling(feeling)
        const spokenText = voiced?.lines[0] ?? obs.correction.reason[lang]
        if (voiced?.lines[0]) {
          obs.feedbackLines = [{ text: `PIP: ${voiced.lines[0]}`, tone: 'amber' }]
        }
        if (expr) setExpression(expr)
        playAnimation(anim)
        moveToAndSpeak('input_edge', spokenText, {
          urgent: true,
          autoDismissMs: 6500,
          animation: anim,
        })
      } else if (wasError && answeredQuestion && obs.correction) {
        const feeling = currentMood.emotion3d?.emotion ?? currentMood.feelings?.top
        const anim = alignReplyAnimation(obs.animation ?? 'curious', feeling)
        const expr = replyExpressionForFeeling(feeling)
        if (expr) setExpression(expr)
        playAnimation(anim)
        const bubbleText =
          obs.spoken ??
          (obs.correction.suggestedCommand
            ? lang === 'vi'
              ? `Thử lệnh '${obs.correction.suggestedCommand}' nhé?`
              : `Try '${obs.correction.suggestedCommand}'?`
            : obs.correction.reason[lang])
        moveToAndSpeak('input_edge', bubbleText, {
          command: obs.correction.suggestedCommand,
          urgent: true,
          autoDismissMs: 14_000,
          animation: anim,
        })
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
      } else if (!wasError && !toPip) {
        const positive = !currentMood.feelings || isPositiveTone(toneFor(currentMood.feelings).tone)
        if (positive) {
          setExpression('proud')
          if (refs.recentSuccessCount.current === 1) quip('proud')
        }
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
    engines.bond.recordEvent('suggestion_accept', now)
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
    (rawCmd: string, outcome: CommandOutcome) => {
      const now = Date.now()
      noteCommand(rawCmd, outcome)
      const model = engines.model
      const verb = model.recordCommand(rawCmd, now)
      if (verb === 'pip') {
        // Felt once its answer is known, in observeTerminalResult.
        refs.feltBeforeCommand.current = engines.emotion.feltCount
        if (!getPipPresence().asleep && !isUnfeltPipCommand(rawCmd)) engines.internal.onInteraction('pip_command')
      } else if (visible && !asleep && !getPipPresence().asleep && autoMode && !paused && !refs.introActive.current) {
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
    [visible, asleep, autoMode, paused, playAnimation, persistModel, engines, refs, noteCommand],
  )

  const registerCommandRunner = useCallback((runner: PipCommandRunner | null) => {
    refs.commandRunner.current = runner
  }, [refs])

  return {
    notifyTyping, notifyClearCommand, proposeSuggestion, recordSmallTalk, observeTerminalResult, acceptSuggestion, dismissSuggestion,
    recordTerminalCommand, registerCommandRunner,
  }
}
