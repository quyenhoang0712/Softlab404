import { useCallback, useEffect, useRef, useState } from 'react'
import { Play, RotateCcw, X } from 'lucide-react'
import type { Hand } from '../../../../camera/vision/hands'
import type { Lang } from '../../../../i18n'
import { PIP_ANIMATIONS } from '../../../../pip/animation/animations'
import { createNeutralPose } from '../../../../pip/animation/pose'
import type { Pip3DEmotionId } from '../../../../pip/autonomy/emotionEngine'
import { reportHandsMoment } from '../../../../pip/hands/bridge'
import { createFriendlyHandReactor } from '../../../../pip/hands/friendlyHands'
import { createHandSignTracker, type RpsSign } from '../../../../pip/hands/handSigns'
import {
  RPS_BEATS,
  RPS_SIGN_LABELS,
  createRpsGame,
  loadRpsLearner,
  saveRpsLearner,
  type RpsSnapshot,
} from '../../../../pip/hands/rps'
import {
  HABIT_TEASE_LINES,
  createHandsDialoguePicker,
  type PickedHandsReaction,
  type RpsDialogueOutcome,
} from '../../../../pip/hands/rpsDialogue'
import { getPipMood, watchPipMood } from '../../../../pip/moodBridge'
import { PipCharacterSvg } from '../../../../pip/svg/PipCharacterSvg'
import type { PipAnimationId, PipPose } from '../../../../pip/types'
import { PipSpeechBox } from '../PipSpeechBox'
import { PipStage } from '../PipStage'
import { playPipBeat, playPipEmotionSound } from '../pipVoice'
import { usePrefersReducedMotion } from '../usePrefersReducedMotion'
import { useVision } from '../VisionContext'

function useTransientPipPose(
  anim: { id: PipAnimationId; seq: number } | null,
  reducedMotion: boolean,
): { pose: PipPose; timeSec: number } {
  const [state, setState] = useState<{ pose: PipPose; timeSec: number }>(() => ({
    pose: createNeutralPose(),
    timeSec: 0,
  }))

  useEffect(() => {
    if (!anim || reducedMotion) {
      setState({ pose: createNeutralPose(), timeSec: 0 })
      return
    }
    const spec = PIP_ANIMATIONS[anim.id]
    if (!spec) return
    let raf = 0
    const start = performance.now()
    const durMs = Math.max(400, Math.min(2600, spec.durationSec * 1000))

    const step = (now: number) => {
      const elapsedMs = now - start
      if (elapsedMs >= durMs) {
        setState({ pose: createNeutralPose(), timeSec: 0 })
        return
      }
      const t = elapsedMs / 1000
      const p = Math.min(1, elapsedMs / durMs)
      setState({ pose: spec.evaluate({ t, p, gazeX: 0, gazeY: 0 }), timeSec: t })
      raf = window.requestAnimationFrame(step)
    }
    raf = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(raf)
  }, [anim, reducedMotion])

  return state
}

/** Clean geometric hand-sign icons in warm workspace stroke styling. */
export function RpsSignIcon({ sign, size = 18 }: { sign: RpsSign; size?: number }) {
  if (sign === 'rock') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6.5 11V9a1.5 1.5 0 0 1 3 0v1.5" />
        <path d="M9.5 9.5V8a1.5 1.5 0 0 1 3 0v2" />
        <path d="M12.5 10V8.5a1.5 1.5 0 0 1 3 0v2" />
        <path d="M15.5 10.5V9.5a1.5 1.5 0 0 1 3 0V14a5.5 5.5 0 0 1-5.5 5.5h-1.8A5.2 5.2 0 0 1 6 14.3V12a1.5 1.5 0 0 1 3 0" />
        <path d="M6.5 13h5.5" />
      </svg>
    )
  }
  if (sign === 'paper') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 12V5.5a1.25 1.25 0 0 1 2.5 0V11" />
        <path d="M10.5 11V4.5a1.25 1.25 0 0 1 2.5 0V11" />
        <path d="M13 11V5.5a1.25 1.25 0 0 1 2.5 0V11.5" />
        <path d="M15.5 11.5V8a1.25 1.25 0 0 1 2.5 0v6.2a5.8 5.8 0 0 1-5.8 5.8h-.7A5.5 5.5 0 0 1 6 14.5v-2.2a1.25 1.25 0 0 1 2.5 0" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.8 11.5 7 5.2a1.3 1.3 0 0 1 2.5-.7l1.6 6" />
      <path d="M11.6 11 13.4 4.8a1.3 1.3 0 0 1 2.5.7L14 11.5" />
      <path d="M14 11.5a1.4 1.4 0 0 1 2.8 0v2.8a5.7 5.7 0 0 1-5.7 5.7h-.6A4.5 4.5 0 0 1 6 15.5v-2a1.4 1.4 0 0 1 2.8 0" />
      <path d="M9.5 13.8h4.2" />
    </svg>
  )
}

function pickPrimaryHand(hands: readonly Hand[]): Hand | null {
  if (hands.length === 0) return null
  let best = hands[0]
  for (let i = 1; i < hands.length; i++) {
    if (hands[i].score > best.score) best = hands[i]
  }
  return best
}

function snapshotVisiblyChanged(a: RpsSnapshot, b: RpsSnapshot): boolean {
  return (
    a.phase !== b.phase ||
    a.round !== b.round ||
    a.beat !== b.beat ||
    a.pipScore !== b.pipScore ||
    a.playerScore !== b.playerScore ||
    a.pipSign !== b.pipSign ||
    a.playerSign !== b.playerSign ||
    a.outcome !== b.outcome ||
    a.seenSign !== b.seenSign ||
    a.chosenSign !== b.chosenSign ||
    a.resultSeq !== b.resultSeq ||
    Math.round(a.windowProgress * 10) !== Math.round(b.windowProgress * 10)
  )
}

function buildResultAnnouncement(snap: RpsSnapshot, lang: Lang): string {
  const vi = lang === 'vi'
  if (snap.outcome === 'retry') {
    return vi
      ? 'Chưa nhìn rõ dấu tay, chơi lại ván này không tính thua.'
      : 'No clear hand sign seen, friendly retry with no point lost.'
  }
  if (!snap.playerSign || !snap.pipSign || !snap.outcome) return ''
  const yours = RPS_SIGN_LABELS[snap.playerSign][lang]
  const pips = RPS_SIGN_LABELS[snap.pipSign][lang]
  const verdict =
    snap.phase === 'match_over'
      ? snap.matchWinner === 'player'
        ? (vi ? 'Bạn thắng chung cuộc!' : 'You win the match!')
        : (vi ? 'PIP thắng chung cuộc!' : 'PIP wins the match!')
      : snap.outcome === 'player_win'
        ? (vi ? 'Bạn thắng ván này.' : 'You win the round.')
        : snap.outcome === 'pip_win'
          ? (vi ? 'PIP thắng ván này.' : 'PIP wins the round.')
          : (vi ? 'Hòa ván này.' : 'Round draw.')
  const score = vi
    ? `Tỉ số Bạn ${snap.playerScore}, PIP ${snap.pipScore}.`
    : `Score You ${snap.playerScore}, PIP ${snap.pipScore}.`
  return vi
    ? `Bạn ra ${yours}, PIP ra ${pips}. ${verdict} ${score}`
    : `You played ${yours}, PIP played ${pips}. ${verdict} ${score}`
}

interface FriendlyToastState {
  readonly id: number
  readonly reaction: PickedHandsReaction
}

/**
 * Vision Studio's hand-interaction layer:
 * - While the RPS game is open: PIP on the left third and the player's side over the camera on the right; handles
 *   keys 1/2/3 and camera hand reads.
 * - Outside the game while the camera is live: watches for a friendly wave or thumbs-up (max once per 20 s,
 *   never while drawing) and responds with PIP waving or reacting happily.
 */
export function StudioHandsLayer() {
  const { lang, t, webcam, telemetry, settings, rpsOpen, setRpsOpen, registerHandSampleListener } = useVision()
  // Not an external store to React: each read of the mood is a new object.
  const [mood, setMood] = useState(getPipMood)
  useEffect(() => watchPipMood(() => setMood(getPipMood())), [])
  const reducedMotion = usePrefersReducedMotion()

  const live = webcam.state.status === 'live'
  const cameraReady = live && settings.tracking && telemetry.modelStatus === 'ready'
  const vi = lang === 'vi'

  const gameRef = useRef<ReturnType<typeof createRpsGame> | null>(null)
  if (!gameRef.current) {
    gameRef.current = createRpsGame({
      clock: () => performance.now(),
      learner: loadRpsLearner(),
    })
  }
  const pickerRef = useRef<ReturnType<typeof createHandsDialoguePicker> | null>(null)
  if (!pickerRef.current) {
    pickerRef.current = createHandsDialoguePicker()
  }
  const friendlyReactorRef = useRef<ReturnType<typeof createFriendlyHandReactor> | null>(null)
  if (!friendlyReactorRef.current) {
    friendlyReactorRef.current = createFriendlyHandReactor()
  }

  const [snap, setSnap] = useState<RpsSnapshot>(() => gameRef.current!.getSnapshot())
  const [reaction, setReaction] = useState<PickedHandsReaction | null>(null)
  const [habitLine, setHabitLine] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const [pipAnim, setPipAnim] = useState<{ id: PipAnimationId; seq: number } | null>(null)
  const [friendlyToast, setFriendlyToast] = useState<FriendlyToastState | null>(null)

  const animSeqRef = useRef(0)
  const handledResultSeqRef = useRef(0)
  const friendlyTimerRef = useRef<number | null>(null)
  const friendlyIdRef = useRef(0)
  const langRef = useRef(lang)
  langRef.current = lang
  const rpsOpenRef = useRef(rpsOpen)
  rpsOpenRef.current = rpsOpen

  const triggerAnim = useCallback((id: PipAnimationId) => {
    animSeqRef.current += 1
    setPipAnim({ id, seq: animSeqRef.current })
  }, [])

  const syncSnap = useCallback((next: RpsSnapshot) => {
    setSnap(prev => (snapshotVisiblyChanged(prev, next) ? next : prev))
  }, [])

  // Handle newly resolved round/match outcomes exactly once per resultSeq.
  useEffect(() => {
    if (!rpsOpen || snap.resultSeq === 0 || snap.resultSeq === handledResultSeqRef.current) return
    handledResultSeqRef.current = snap.resultSeq

    const game = gameRef.current!
    const picker = pickerRef.current!
    const currentFeelings = getPipMood().feelings

    let dialogueKey: RpsDialogueOutcome
    if (snap.phase === 'match_over') {
      dialogueKey = snap.matchWinner === 'pip' ? 'match_pip_win' : 'match_player_win'
    } else if (snap.outcome === 'retry') {
      dialogueKey = 'retry'
    } else if (snap.outcome === 'pip_win') {
      dialogueKey = 'pip_win'
    } else if (snap.outcome === 'player_win') {
      dialogueKey = 'player_win'
    } else {
      dialogueKey = 'draw'
    }

    const picked = picker.pick(dialogueKey, langRef.current, currentFeelings)
    setReaction(picked)
    triggerAnim(picked.animation)
    setAnnouncement(buildResultAnnouncement(snap, langRef.current))

    if (snap.outcome && snap.outcome !== 'retry') {
      saveRpsLearner(game.learner)
    }

    // Feelings event fires once per completed match, never per individual round.
    if (snap.phase === 'match_over' && snap.matchWinner) {
      reportHandsMoment({ kind: 'match_played', winner: snap.matchWinner })
      playPipEmotionSound(picked.face)
      setHabitLine(snap.habit ? HABIT_TEASE_LINES[snap.habit.kind][langRef.current] : null)
    } else {
      setHabitLine(null)
    }
  }, [rpsOpen, snap, triggerAnim])

  // Paused: PIP has nothing more to say of the last round.
  useEffect(() => {
    if (snap.phase !== 'paused') return
    setReaction(null)
    setHabitLine(null)
    setAnnouncement(langRef.current === 'vi' ? 'Trò chơi tạm dừng vì chưa thấy bạn ra tay.' : 'The game is paused: no hand was seen.')
    triggerAnim('head_tilt')
  }, [snap.phase, triggerAnim])

  // Stop any lingering match state when closing the game; dismiss friendly toast when opening it.
  useEffect(() => {
    if (rpsOpen) {
      if (friendlyTimerRef.current !== null) {
        window.clearTimeout(friendlyTimerRef.current)
        friendlyTimerRef.current = null
      }
      setFriendlyToast(null)
      return
    }
    const next = gameRef.current?.stop()
    if (next) setSnap(next)
    setReaction(null)
    setHabitLine(null)
    setAnnouncement('')
    setPipAnim(null)
  }, [rpsOpen])

  // Clean up friendly toast timeout on unmount.
  useEffect(() => () => {
    if (friendlyTimerRef.current !== null) window.clearTimeout(friendlyTimerRef.current)
  }, [])

  // Lightweight phase timer: runs ONLY during countdown, window, or reveal; zero ticks in idle/match_over.
  useEffect(() => gameRef.current!.setCamera(cameraReady), [cameraReady])
  const timedPhase = rpsOpen && (snap.phase === 'countdown' || snap.phase === 'window' || snap.phase === 'reveal')
  useEffect(() => {
    if (!timedPhase) return
    const id = window.setInterval(() => {
      const game = gameRef.current!
      syncSnap(game.tick())
      // Nothing more comes of time alone: a press or the camera goes on from here.
      if (!game.isTimed()) window.clearInterval(id)
    }, 40)
    return () => window.clearInterval(id)
  }, [timedPhase, snap.phase, snap.round, cameraReady, syncSnap])

  // Attach hand-sign listener ONLY while the camera is live and tracking is enabled (0 work when camera is off).
  useEffect(() => {
    if (!live || !settings.tracking) return
    const tracker = createHandSignTracker({ steadyFrames: rpsOpen ? 3 : 4 })
    return registerHandSampleListener((hands, nowMs, isDrawing) => {
      const primary = pickPrimaryHand(hands)
      const signSnap = tracker.observe(primary ? primary.p : null, nowMs, {
        aspect: 1,
        handScore: primary ? primary.score : 0,
      })

      if (rpsOpenRef.current) {
        const game = gameRef.current!
        const next = game.observeHand(signSnap.sign, signSnap.confidence, nowMs)
        syncSnap(next)
        return
      }

      // Outside a game: react to a friendly wave or thumbs-up (at most once per 20 s, never while drawing).
      const trigger = friendlyReactorRef.current!.observe({
        sign: signSnap.sign,
        confidence: signSnap.confidence,
        isDrawing,
        inGame: false,
        nowMs,
      })
      if (!trigger) return

      reportHandsMoment({ kind: trigger.kind })
      const picked = pickerRef.current!.pick(trigger.kind, langRef.current, getPipMood().feelings)
      playPipEmotionSound(picked.face)
      friendlyIdRef.current += 1
      setFriendlyToast({ id: friendlyIdRef.current, reaction: picked })
      triggerAnim(picked.animation)
      if (friendlyTimerRef.current !== null) window.clearTimeout(friendlyTimerRef.current)
      friendlyTimerRef.current = window.setTimeout(() => {
        setFriendlyToast(null)
        friendlyTimerRef.current = null
      }, 4200)
    })
  }, [live, settings.tracking, rpsOpen, registerHandSampleListener, syncSnap, triggerAnim])

  const handleStartOrRematch = useCallback(() => {
    const game = gameRef.current!
    setReaction(null)
    setHabitLine(null)
    const next = game.startMatch()
    setSnap(next)
  }, [])

  const handleNextRound = useCallback(() => {
    const game = gameRef.current!
    setReaction(null)
    setHabitLine(null)
    const next = game.nextRound()
    setSnap(next)
  }, [])

  const handleChoose = useCallback((sign: RpsSign) => {
    const game = gameRef.current!
    const next = game.submitChoice(sign)
    setSnap(next)
  }, [])

  // Keyboard shortcuts 1 / 2 / 3 play rock / paper / scissors when the game overlay is open.
  useEffect(() => {
    if (!rpsOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return
      }
      if (e.key === '1') {
        e.preventDefault()
        handleChoose('rock')
      } else if (e.key === '2') {
        e.preventDefault()
        handleChoose('paper')
      } else if (e.key === '3') {
        e.preventDefault()
        handleChoose('scissors')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [rpsOpen, handleChoose])

  // PIP counts: a hop and a note on each beat.
  useEffect(() => {
    if (snap.beat === null) return
    // What it said of the last round makes way for the count, also where the next round began by itself.
    setReaction(null)
    setHabitLine(null)
    triggerAnim('bounce')
    playPipBeat(snap.beat)
  }, [snap.round, snap.beat, triggerAnim])

  const { pose, timeSec } = useTransientPipPose(pipAnim, reducedMotion)
  const activeFace: Pip3DEmotionId =
    friendlyToast?.reaction.face ?? reaction?.face ?? mood.emotion3d?.emotion ?? mood.feelings?.top ?? 'happy'

  if (!rpsOpen) {
    if (!friendlyToast) return null
    return (
      <aside key={friendlyToast.id} className="hands-friendly-toast" role="status" aria-live="polite" aria-atomic="true">
        <div className="hands-friendly-avatar" aria-hidden="true">
          <PipCharacterSvg
            pose={pose}
            feelings={mood.feelings}
            emotion3d={activeFace}
            timeSec={timeSec}
            theme="night"
            reducedMotion={reducedMotion}
            size={44}
            decorative
          />
        </div>
        <p className="hands-friendly-text">{friendlyToast.reaction.text}</p>
      </aside>
    )
  }

  const counting = snap.beat !== null ? RPS_BEATS[lang][snap.beat] : null
  const over = snap.phase === 'reveal' || snap.phase === 'match_over'
  // Large over the player's side: the count, then how the round went.
  const callText = counting
    ?? (snap.phase === 'window'
      ? (cameraReady ? (vi ? 'Giữ yên tay…' : 'Hold still…') : (vi ? 'Ra tay!' : 'Show!'))
      : snap.phase === 'paused'
        ? (vi ? 'Tạm dừng' : 'Paused')
      : snap.phase === 'match_over'
        ? snap.matchWinner === 'player'
          ? (vi ? 'Bạn thắng!' : 'You won!')
          : (vi ? 'PIP thắng!' : 'PIP won!')
        : snap.outcome === 'retry'
          ? (vi ? 'Chưa thấy tay bạn' : 'No hand seen')
          : snap.outcome === 'player_win'
            ? (vi ? 'Bạn +1' : 'You +1')
            : snap.outcome === 'pip_win'
              ? 'PIP +1'
              : snap.outcome === 'draw'
                ? (vi ? 'Hòa!' : 'Draw!')
                : (vi ? 'Sẵn sàng chưa?' : 'Ready?'))

  const hintText = cameraReady
    ? (vi ? 'Ra tay đúng lúc PIP hô “Tì!” rồi giữ yên một chút · hoặc bấm 1 2 3' : 'Throw on PIP’s “Scissors!” and hold your sign still for a moment · or press 1 2 3')
    : live && telemetry.modelStatus === 'loading'
      ? (vi ? 'Đang tải nhận diện tay · chơi trước bằng nút hoặc phím 1 2 3' : 'Hand model loading · play with the buttons or keys 1 2 3 meanwhile')
      : (vi ? 'Bấm nút hoặc phím 1 2 3 để chơi' : 'Play with the buttons or keys 1 2 3')

  const playerSign = snap.seenSign ?? snap.chosenSign ?? (over ? snap.playerSign : null)
  const speech = counting
    ?? (snap.phase === 'window'
      ? (snap.pipSign
          ? (vi ? `Tui ra ${RPS_SIGN_LABELS[snap.pipSign].vi} rồi nè, giữ yên tay nha!` : `I threw ${RPS_SIGN_LABELS[snap.pipSign].en}. Hold your hand still!`)
          : (vi ? 'Ra tay đi!' : 'Show me your hand!'))
      : snap.phase === 'paused'
        ? (vi ? 'Không thấy bạn ra tay nên tui tạm dừng, tỉ số còn nguyên. Giơ tay lên hoặc bấm “Chơi tiếp” nha!' : 'I saw no hand, so I paused. The score stands. Hold up a hand or press “Resume”!')
      : reaction?.text ?? (vi ? 'Sẵn sàng oẳn tù tì 5 ván với tui chưa? Tui hô “Tì!” là hai đứa cùng ra tay nha!' : 'Ready for a best-of-5 match? We both throw on “Scissors!”'))
  const pipCommitted = snap.phase === 'countdown' || snap.phase === 'window'
  const cameraNote = live
    ? null
    : webcam.state.status === 'error'
      ? t.camera.errors[webcam.state.errorKey]
      : webcam.state.status === 'requesting'
        ? t.camera.awaitingHint
        : (vi ? 'Bật camera ở dưới để giơ tay chơi với PIP.' : 'Start the camera below to play with your hand.')

  return (
    <section
      className="rps-overlay"
      aria-label={vi ? 'Trò chơi oẳn tù tì với PIP' : 'Rock-paper-scissors with PIP'}
    >
      <div className="rps-sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <div className="rps-pip">
        <div className="rps-top">
          <div className="rps-title-wrap">
            <strong className="rps-title">{vi ? 'Oẳn tù tì' : 'Rock-paper-scissors'}</strong>
            <span className="rps-best-of">{vi ? `Chạm ${snap.winsNeeded}` : `First to ${snap.winsNeeded}`}</span>
          </div>
          <button
            type="button"
            className="rps-close"
            onClick={() => setRpsOpen(false)}
            aria-label={vi ? 'Đóng trò chơi' : 'Close game'}
            title={vi ? 'Đóng trò chơi' : 'Close game'}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
        <div className="rps-score" aria-label={vi ? `Tỉ số Bạn ${snap.playerScore} - PIP ${snap.pipScore}` : `Score You ${snap.playerScore} to PIP ${snap.pipScore}`}>
          <span>PIP <b>{snap.pipScore}</b></span>
          <span className="rps-score-sep" aria-hidden="true">:</span>
          <span><b>{snap.playerScore}</b> {vi ? 'Bạn' : 'You'}</span>
        </div>

        <div className="rps-says">
          <PipSpeechBox key={`${snap.round}:${speech}`} face={activeFace} text={speech} lang={lang} reducedMotion={reducedMotion} />
        </div>
        <div className="rps-stage">
          <PipStage
            routine="stay"
            feelings={mood.feelings}
            face={reaction?.face ?? null}
            reducedMotion={reducedMotion}
            sign={snap.pipSign}
            act={pipAnim}
            fallback={
              <PipCharacterSvg
                pose={pose}
                feelings={mood.feelings}
                emotion3d={activeFace}
                timeSec={timeSec}
                theme="night"
                reducedMotion={reducedMotion}
                size={160}
                decorative
              />
            }
          />
        </div>
        <SignChip
          sign={snap.pipSign}
          label={snap.pipSign ? `PIP: ${RPS_SIGN_LABELS[snap.pipSign][lang]}` : pipCommitted ? (vi ? 'PIP đã chọn' : 'PIP is ready') : 'PIP'}
        />
        {habitLine && <p className="rps-habit">{habitLine}</p>}

        <div className="rps-flow-row">
          {snap.phase === 'idle' && (
            <button type="button" className="rps-primary-btn" onClick={handleStartOrRematch}>
              <Play size={13} aria-hidden="true" />
              <span>{vi ? 'Bắt đầu' : 'Start round'}</span>
            </button>
          )}
          {snap.phase === 'paused' && (
            <button type="button" className="rps-primary-btn" onClick={handleNextRound}>
              <Play size={13} aria-hidden="true" />
              <span>{vi ? 'Chơi tiếp' : 'Resume'}</span>
            </button>
          )}
          {snap.phase === 'reveal' && (
            <button type="button" className="rps-primary-btn" onClick={handleNextRound}>
              <Play size={13} aria-hidden="true" />
              <span>{snap.outcome === 'retry' ? (vi ? 'Thử lại' : 'Try again') : (vi ? 'Ván tiếp' : 'Next round')}</span>
            </button>
          )}
          {snap.phase === 'match_over' && (
            <button type="button" className="rps-primary-btn" onClick={handleStartOrRematch}>
              <RotateCcw size={13} aria-hidden="true" />
              <span>{vi ? 'Chơi lại' : 'Rematch'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="rps-you">
        <div className="rps-call">
          <span key={`${snap.phase}:${callText}`} className={`rps-beat ${snap.phase === 'window' ? 'is-window' : ''}`}>{callText}</span>
          {snap.phase === 'window' && cameraReady && (
            <div className="rps-window-bar" aria-hidden="true">
              <div className="rps-window-fill" style={{ width: `${Math.round((1 - snap.windowProgress) * 100)}%` }} />
            </div>
          )}
        </div>
        <div className="rps-you-view">
          {cameraNote && <p className="rps-camera-note">{cameraNote}</p>}
          <SignChip
            sign={playerSign}
            label={`${vi ? 'Bạn' : 'You'}${playerSign ? `: ${RPS_SIGN_LABELS[playerSign][lang]}` : ''}`}
          />
        </div>
        <div className="rps-actions">
          <div className="rps-choice-row" role="group" aria-label={vi ? 'Chọn Búa, Bao hoặc Kéo' : 'Choose Rock, Paper, or Scissors'}>
            {(['rock', 'paper', 'scissors'] as const).map((sign, idx) => (
              <button
                key={sign}
                type="button"
                className={`rps-choice-btn ${playerSign === sign ? 'is-selected' : ''}`}
                aria-keyshortcuts={String(idx + 1)}
                onClick={() => handleChoose(sign)}
              >
                <kbd>{idx + 1}</kbd>
                <RpsSignIcon sign={sign} size={15} />
                <span>{RPS_SIGN_LABELS[sign][lang]}</span>
              </button>
            ))}
          </div>
          <span className="rps-hint">{hintText}</span>
        </div>
      </div>
    </section>
  )
}

/** Whose sign it is, and which once it shows. */
function SignChip({ sign, label }: { sign: RpsSign | null; label: string }) {
  return (
    <div className={`rps-sign-chip ${sign ? 'is-revealed' : ''}`}>
      {sign && <RpsSignIcon sign={sign} size={20} />}
      <span>{label}</span>
    </div>
  )
}
