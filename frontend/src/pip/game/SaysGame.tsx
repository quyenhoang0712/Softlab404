import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Heart, Play, RotateCcw, ThumbsUp } from 'lucide-react'
import { reportHandsMoment } from '../hands/bridge'
import type { HandSign } from '../hands/handSigns'
import { asSaysSign, loadSaysBest, SAYS_LIVES, SAYS_SIGNS, SaysGame as Rules, saveSaysBest, type SaysSign, type SaysState } from '../hands/saysGame'
import { createSaysTalk, SAYS_SIGN_NAMES, sayOrder, type SaysWords } from '../hands/saysLines'
import { usePrefersReducedMotion, useVision } from '../host/room'
import { getPipMood, watchPipMood } from '../moodBridge'
import { PipCharacterSvg } from '../svg/PipCharacterSvg'
import type { PipAnimationId } from '../types'
import { PipSpeechBox } from '../ui/PipSpeechBox'
import { PipStage } from '../ui/PipStage'
import { playPipBeat, playPipGameSound } from '../ui/pipVoice'
import { useTransientPipPose } from '../ui/useTransientPipPose'
import { GameCameraView, useGameCamera } from './GameCamera'
import { getLevel, noteGame, watchLevels } from './level'
import { LevelPick } from './LevelPick'
import { RpsSignIcon } from './RpsSignIcon'

const SIGN_ICONS: Record<SaysSign, ReactNode> = {
  fist: <RpsSignIcon sign="rock" />,
  open: <RpsSignIcon sign="paper" />,
  two: <RpsSignIcon sign="scissors" />,
  thumb: <ThumbsUp size={16} strokeWidth={1.8} aria-hidden="true" />,
}
const TICK_MS = 50
/** Points that make a game go well, and below which it went badly: PIP offers another level after a few alike. */
const WELL = 15
const BADLY = 5

/** "PIP says": do as told when it says so, keep still when it does not. Keys 1 to 4, the buttons and the camera all play. */
export function SaysGame({ switcher }: { switcher: ReactNode }) {
  const { lang } = useVision()
  const vi = lang === 'vi'
  const reducedMotion = usePrefersReducedMotion()
  // Not an external store to React: each read of the mood is a new object.
  const [mood, setMood] = useState(getPipMood)
  useEffect(() => watchPipMood(() => setMood(getPipMood())), [])

  const level = useSyncExternalStore(watchLevels, () => getLevel('says'))
  const [rules] = useState(() => new Rules(loadSaysBest(getLevel('says'))))
  const [talk] = useState(() => createSaysTalk())
  const [state, setState] = useState<SaysState>(rules.state)
  const [seen, setSeen] = useState<SaysSign | null>(null)
  const [words, setWords] = useState<SaysWords | null>(null)
  const [act, setAct] = useState<{ id: PipAnimationId; seq: number } | null>(null)
  const startRef = useRef<HTMLButtonElement>(null)

  const camera = useGameCamera(useCallback((sign: HandSign) => {
    const shown = asSaysSign(sign)
    setSeen(shown)
    setState(rules.see(shown, performance.now()))
  }, [rules]))

  // The keyboard is on "Start", not on the way out.
  useEffect(() => startRef.current?.focus(), [])

  const { phase, turn, called, result, score, lives, record } = state
  const running = phase === 'call' || phase === 'told'
  // Another level has another best.
  const best = running ? state.best : loadSaysBest(level)
  useEffect(() => {
    if (!running) return
    const timer = window.setInterval(() => setState(rules.tick(performance.now())), TICK_MS)
    return () => window.clearInterval(timer)
  }, [running, rules])

  const move = useCallback((id: PipAnimationId) => setAct(before => ({ id, seq: (before?.seq ?? 0) + 1 })), [])
  // Once for each call, and once for how it went.
  const langRef = useRef(lang)
  useEffect(() => { langRef.current = lang })
  useEffect(() => {
    if (phase === 'call') {
      setWords(null)
      move('bounce')
      playPipBeat(turn % 2 ? 0 : 1)
    } else if (phase === 'told' || phase === 'over') {
      const said = talk(phase === 'told' ? rules.state.result! : rules.state.record ? 'record' : 'over', langRef.current)
      setWords(said)
      move(said.animation)
      const good = rules.state.result === 'did' || rules.state.result === 'still'
      playPipGameSound(phase === 'over' ? (rules.state.record ? 'match_player_win' : 'match_pip_win') : good ? 'player_win' : 'pip_win')
      if (phase === 'over') {
        // No level can be chosen while a game is on, so this is the one it was played at.
        saveSaysBest(rules.state.best, getLevel('says'))
        noteGame('says', rules.state.score >= WELL ? true : rules.state.score < BADLY ? false : null)
        reportHandsMoment({ kind: 'says_played', record: rules.state.record })
      }
    }
  }, [phase, turn, rules, talk, move])

  const press = useCallback((sign: SaysSign) => setState(rules.press(sign, performance.now())), [rules])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
      const sign = SAYS_SIGNS[Number(event.key) - 1]
      if (!sign) return
      event.preventDefault()
      press(sign)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [press])

  const { pose, timeSec } = useTransientPipPose(act, reducedMotion)
  const face = words?.face ?? null
  const order = called && phase === 'call' ? sayOrder(called, lang) : null
  const speech = order ?? words?.text ?? (vi
    ? 'Tui nói “PIP bảo” thì bạn làm theo. Tui hổng nói mà bạn làm là thua đó nha!'
    : 'When I say “PIP says”, do it. If I do not and you do it anyway, you lose!')
  const call = order ?? {
    ready: vi ? 'Sẵn sàng chưa?' : 'Ready?',
    over: record ? (vi ? 'Kỷ lục mới!' : 'New best!') : (vi ? `Được ${score} điểm` : `${score} points`),
    told: result === 'did' ? (vi ? 'Đúng! +1' : 'Right! +1') : result === 'still' ? (vi ? 'Không bị lừa! +1' : 'Not fooled! +1')
      : result === 'missed' ? (vi ? 'Trật rồi' : 'Missed') : (vi ? 'Bị lừa rồi!' : 'Fooled!'),
    call: '',
  }[phase]

  return (
    <>
      <div className="rps-pip">
        {switcher}
        <header className="rps-title-wrap">
          <h1 id="pip-game-title" className="rps-title">{vi ? 'Chơi “PIP bảo”' : 'Play “PIP says”'}</h1>
          <span className="rps-best-of">{vi ? `Sai ${SAYS_LIVES} lần là hết ván` : `${SAYS_LIVES} mistakes end the game`}</span>
        </header>
        <LevelPick game="says" lang={lang} playing={running} />
        <div className="rps-score">
          <span>{vi ? 'Điểm' : 'Score'} <b>{score}</b></span>
          <span className="says-lives" role="img" aria-label={vi ? `Còn ${lives} lượt sai` : `${lives} mistakes left`}>
            {Array.from({ length: SAYS_LIVES }, (_, i) => <Heart key={i} size={15} className={i < lives ? 'is-left' : ''} aria-hidden="true" />)}
          </span>
          <span>{vi ? 'Kỷ lục' : 'Best'} <b>{best}</b></span>
        </div>
        <div className="rps-says">
          <PipSpeechBox key={`${turn}:${speech}`} face={face ?? mood.emotion3d?.emotion ?? mood.feelings?.top ?? 'happy'} text={speech} lang={lang} reducedMotion={reducedMotion} />
        </div>
        <div className="rps-stage">
          <PipStage
            routine="stay"
            feelings={mood.feelings}
            face={face}
            reducedMotion={reducedMotion}
            sign={null}
            act={act}
            fallback={
              <PipCharacterSvg pose={pose} feelings={mood.feelings} emotion3d={face ?? 'happy'} timeSec={timeSec} theme="night" reducedMotion={reducedMotion} size={160} decorative />
            }
          />
        </div>
        <div className="rps-flow-row">
          {!running && (
            <button ref={startRef} type="button" className="rps-primary-btn" onClick={() => setState(rules.start(performance.now(), level, loadSaysBest(level)))}>
              {phase === 'over' ? <RotateCcw size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
              <span>{phase === 'over' ? (vi ? 'Chơi lại' : 'Play again') : (vi ? 'Bắt đầu' : 'Start')}</span>
            </button>
          )}
        </div>
      </div>

      <div className="rps-you">
        <div className="rps-call" role="status" aria-live="assertive">
          <span key={`${turn}:${phase}`} className={`rps-beat is-order ${phase === 'told' && (result === 'did' || result === 'still') ? 'is-window' : ''}`}>{call}</span>
          {phase === 'call' && (
            <div className="rps-window-bar" aria-hidden="true">
              <div key={turn} className="says-time" style={{ animationDuration: `${state.until - state.from}ms` }} />
            </div>
          )}
        </div>
        <GameCameraView camera={camera}>
          {camera.live && seen && <div className="rps-sign-chip is-revealed">{SAYS_SIGN_NAMES[seen][lang]}</div>}
        </GameCameraView>
        <div className="rps-actions">
          <div className="rps-choice-row is-four" role="group" aria-label={vi ? 'Làm theo PIP' : 'Do as PIP says'}>
            {SAYS_SIGNS.map((sign, i) => (
              <button key={sign} type="button" className="rps-choice-btn" aria-keyshortcuts={String(i + 1)} onClick={() => press(sign)}>
                <kbd>{i + 1}</kbd>
                {SIGN_ICONS[sign]}
                <span>{SAYS_SIGN_NAMES[sign][lang]}</span>
              </button>
            ))}
          </div>
          <span className="rps-hint">{camera.ready
            ? (vi ? 'Giơ tay trước camera và giữ yên một chút · hoặc bấm 1 2 3 4' : 'Show your hand and hold it a moment · or press 1 2 3 4')
            : (vi ? 'Bấm nút hoặc phím 1 2 3 4 để làm theo' : 'Use the buttons or keys 1 2 3 4')}</span>
        </div>
      </div>
    </>
  )
}
