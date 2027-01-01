import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { ArrowUp, BookOpen, CalendarDays, ChevronDown, ChevronRight, ChevronUp, EyeOff, GraduationCap, Hand, HeartHandshake, Megaphone, NotebookPen, Smile, Square, Timer, Volume2, VolumeX, type LucideIcon } from 'lucide-react'
import { usePip, type Pip3DEmotionId } from '..'
import { isBuddyMoveId } from '../body/buddyMoves'
import { PIP_MOVE_CATALOG } from '../commands/moveCatalog'
import { loadBookLibrary } from '../library/libraryLoader'
import { getPipBattery, getPipMood, watchPipBattery, watchPipMood } from '../moodBridge'
import { getPipPresence, rousePip, updatePipPresence, watchPipPresence, type PipPresence } from '../presence'
import { attachQuizApp, type QuizScope, takePendingQuizStart } from '../quiz/bridge'
import { loadFollowModel, loadIntentModel } from '../tutor/intentClassifier'
import type { PipAnimationId } from '../types'
import { FOCUS_LINES, usePrefersReducedMotion, useVision, useRoomy } from '../host/room'
import { PipBattery } from '../ui/PipBattery'
import { PipSpeechBox } from '../ui/PipSpeechBox'
import { PipStage } from '../ui/PipStage'
import { playPipEmotionSound } from '../ui/pipVoice'
import {
  APP_SWITCHES, askPip, BOOK_COMMANDS, BRAIN_COMMANDS, PLAY_COMMANDS, QUIZ_COMMAND, readMessage, STARTERS, STUDY_COMMANDS, TALK_COMMANDS, WEEK_COMMAND,
  type AppCommand, type PipReply,
} from './pipChat'
import { PipAsksBack, TaughtList } from './PipLearning'
import { PipQuiz } from './PipQuiz'

const MESSAGE_MAX = 300

const feltFace = (): Pip3DEmotionId => {
  const mood = getPipMood()
  return mood.emotion3d?.emotion ?? mood.feelings?.top ?? 'happy'
}

/**
 * PIP's own app on the MacBook: PIP large in front of the blurred room, a small panel under it to talk to it, and its
 * commands in a card on the left.
 */
export function PipApp() {
  const { lang, focusMoment } = useVision()
  const vi = lang === 'vi'
  const pip = usePip()
  const pipRef = useRef(pip)
  pipRef.current = pip
  const presence = useSyncExternalStore(watchPipPresence, getPipPresence)
  const [battery, setBattery] = useState(getPipBattery)
  useEffect(() => watchPipBattery(setBattery), [])
  // Not an external store to React: each read of the mood is a new object.
  const [mood, setMood] = useState(getPipMood)
  useEffect(() => watchPipMood(() => setMood(getPipMood())), [])
  const reducedMotion = usePrefersReducedMotion()

  // The card is out where there is room for it, until it is put away; elsewhere it comes when asked for, over PIP.
  const roomy = useRoomy()
  const [cardAsked, setCardAsked] = useState<boolean | null>(null)
  const card = cardAsked ?? roomy

  const [asked, setAsked] = useState<string | null>(null)
  const [answer, setAnswer] = useState<(PipReply & { id: number; face: Pip3DEmotionId }) | null>(null)
  const [thinking, setThinking] = useState(false)
  const [typing, setTyping] = useState(false)
  const [act, setAct] = useState<{ id: PipAnimationId; seq: number } | null>({ id: 'greeting', seq: 0 })
  const [quizSession, setQuizSession] = useState(0)
  const [quizAbout, setQuizAbout] = useState<QuizScope | null>(null)
  const [quizFace, setQuizFace] = useState<Pip3DEmotionId | null>(null)
  const quizActive = quizSession > 0
  const turnRef = useRef(0)
  const offeredRef = useRef<string | null>(null)
  useEffect(() => () => { turnRef.current = -1 }, [])

  const startQuiz = useCallback((scope: QuizScope | null) => {
    // An answer still on its way is for before.
    turnRef.current += 1
    rousePip()
    setThinking(false)
    setAsked(null)
    setQuizFace('happy')
    setQuizAbout(scope)
    setQuizSession(n => n + 1)
  }, [])

  const leaveQuiz = useCallback(() => {
    setQuizSession(0)
    setQuizFace(null)
  }, [])

  const reactQuiz = useCallback((face: Pip3DEmotionId, animation: PipAnimationId) => {
    const turn = ++turnRef.current
    setQuizFace(face)
    setAct({ id: animation, seq: turn })
    playPipEmotionSound(face)
  }, [])

  useEffect(() => attachQuizApp({ startQuiz }), [startQuiz])

  // What answering takes, before the first question; also honor a queued 'pip quiz' launch.
  useEffect(() => {
    turnRef.current = 0
    loadIntentModel().catch(() => {})
    loadFollowModel().catch(() => {})
    loadBookLibrary().catch(() => {})
    const quiz = takePendingQuizStart()
    if (quiz) startQuiz(quiz.scope)
  }, [startQuiz])

  const say = useCallback((reply: PipReply) => {
    const turn = ++turnRef.current
    const face = feltFace()
    setAnswer({ ...reply, id: turn, face })
    if (reply.animation) setAct({ id: reply.animation, seq: turn })
    if (!isBuddyMoveId(reply.animation ?? undefined)) playPipEmotionSound(face)
  }, [])

  const send = useCallback(async (message: string) => {
    const parsed = readMessage(message)
    leaveQuiz()
    const turn = ++turnRef.current
    // Spoken to, PIP wakes and comes out; a command leaves it as it is.
    if (parsed[0] === 'ask') rousePip()
    setAsked(message)
    setThinking(true)
    const reply = await askPip(message, lang, () => pipRef.current, offeredRef.current).catch((): PipReply => ({
      text: lang === 'vi' ? 'Ủa, tui bị vấp chỗ nào rồi. Hỏi lại giúp tui nha.' : 'Oops, I tripped over something. Ask me again?',
      command: null,
      animation: 'confused',
      asks: null,
    }))
    // Closed, or asked something else meanwhile.
    if (turnRef.current !== turn) return
    setThinking(false)
    say(reply)
  }, [lang, leaveQuiz, say])

  const proposed = answer ? answer.command : focusMoment ? null : 'pip game'
  // What PIP asked last is answered with a plain 'ừ'; what it says in an answer, askPip remembers by itself.
  offeredRef.current = answer ? null : proposed
  const out = !presence.visible || presence.asleep
  const greeting = focusMoment
    ? FOCUS_LINES[focusMoment][lang]
    : (vi ? 'Tui ở đây nè! Hỏi gì cũng được, mà làm trận oẳn tù tì với tui trước hông? Cá là bạn thua!' : 'Right here! Ask me anything… or rock-paper-scissors first? Bet you lose!')

  return (
    <div className="pip-app">
      {card && (
        <Commands
          presence={presence}
          onRun={run => {
            if (!roomy) setCardAsked(false)
            void send(`pip ${run}`)
          }}
          onAsk={question => {
            if (!roomy) setCardAsked(false)
            void send(question)
          }}
        />
      )}
      <section className="pip-chat" aria-label={vi ? 'Nói chuyện với PIP' : 'Talk to PIP'}>
        <div className="pip-chat-says">
          {quizActive ? (
            <PipQuiz
              key={quizSession}
              scope={quizAbout}
              lang={lang}
              battery={<PipBattery battery={battery} lang={lang} />}
              onReact={reactQuiz}
              onOpenLesson={(book, lesson) => void send(`pip read ${book} ${lesson}`)}
              onLeave={leaveQuiz}
            />
          ) : thinking ? (
            <div className="pip-3d-bubble is-standing is-thinking" role="status" aria-label={vi ? 'PIP đang nghĩ' : 'PIP is thinking'}>
              <i /><i /><i />
            </div>
          ) : (
            <PipSpeechBox
              key={answer?.id ?? 0}
              face={answer?.face ?? feltFace()}
              text={answer?.text ?? greeting}
              lang={lang}
              reducedMotion={reducedMotion}
              battery={<PipBattery battery={battery} lang={lang} />}
              onTyping={setTyping}
            >
              {(proposed || answer?.asks) && (
                <>
                  {answer?.asks && <PipAsksBack asks={answer.asks} onReply={say} />}
                  {proposed && (
                    <button type="button" className="pip-3d-bubble-action" onClick={() => void send(proposed)}>
                      {proposed.startsWith('pip read') ? (vi ? 'Mở sách' : 'Open the book') : proposed.startsWith('pip quiz') ? (vi ? 'Ôn luôn' : 'Review now') : (proposed === 'pip game' || proposed === 'pip seek') ? (vi ? 'Chơi luôn' : 'Let’s play') : proposed}
                    </button>
                  )}
                </>
              )}
            </PipSpeechBox>
          )}
        </div>
        <div className="pip-chat-stage">
          <PipStage
            routine={!presence.visible ? 'away' : presence.asleep ? 'sleep' : 'stay'}
            feelings={mood.feelings}
            face={quizActive ? quizFace : typing ? answer?.face ?? null : null}
            reducedMotion={reducedMotion}
            sign={null}
            act={act}
          />
          {out && (
            <button type="button" className="popup-btn is-primary pip-chat-call" onClick={rousePip}>
              {presence.visible ? (vi ? 'Gọi PIP dậy' : 'Wake PIP') : (vi ? 'Gọi PIP ra' : 'Call PIP out')}
            </button>
          )}
        </div>
        {asked
          ? <p className="pip-chat-asked">{asked}</p>
          : (
            <div className="pip-chat-starters">
              {STARTERS[lang].map(question => (
                <button key={question} type="button" onClick={() => void send(question)}>{question}</button>
              ))}
            </div>
          )}
        <Composer muted={presence.muted} onType={quizActive ? leaveQuiz : undefined} onSend={message => void send(message)}>
          <button type="button" className="pip-composer-commands" aria-expanded={card} onClick={() => setCardAsked(!card)}>
            {vi ? 'Lệnh' : 'Commands'}
            {card ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronUp size={14} aria-hidden="true" />}
          </button>
        </Composer>
      </section>
    </div>
  )
}

const PLAY_ICONS: Record<string, LucideIcon> = { game: Hand, says: Megaphone, seek: EyeOff }
const TALK_ICONS: Record<string, LucideIcon> = { feel: Smile, us: HeartHandshake, diary: NotebookPen }

/**
 * What PIP can be told to do, in plain words. The command itself shows on hover, and as the message once it is sent.
 * What few look for is folded away at the end.
 */
function Commands({ presence, onRun, onAsk }: { presence: PipPresence; onRun: (run: string) => void; onAsk: (question: string) => void }) {
  const { lang, timer } = useVision()
  const vi = lang === 'vi'
  const study = timer.endsAt === null ? STUDY_COMMANDS.start : STUDY_COMMANDS.stop
  const row = (command: AppCommand, Icon?: LucideIcon) => (
    <button key={command.run} type="button" className="pip-command" title={`pip ${command.run}`} onClick={() => onRun(command.run)}>
      {Icon && <Icon size={17} aria-hidden="true" />}
      <span>{command.label[lang]}</span>
      <ChevronRight className="pip-command-go" size={15} aria-hidden="true" />
    </button>
  )
  return (
    <nav className="pip-commands" aria-label={vi ? 'Lệnh cho PIP' : 'Commands for PIP'}>
      <div className="pip-play" role="group" aria-label={vi ? 'Chơi với PIP' : 'Play with PIP'}>
        {PLAY_COMMANDS.map(({ run, label }) => {
          const Icon = PLAY_ICONS[run]
          return (
            <button key={run} type="button" className="pip-command is-play" title={`pip ${run}`} onClick={() => onRun(run)}>
              <Icon size={19} aria-hidden="true" />
              <span>{label[lang]}</span>
              <ChevronRight className="pip-command-go" size={15} aria-hidden="true" />
            </button>
          )
        })}
      </div>
      <section>
        <h2>{vi ? 'Học cùng PIP' : 'Study with PIP'}</h2>
        {row(QUIZ_COMMAND, GraduationCap)}
        {row(WEEK_COMMAND, CalendarDays)}
        <div className="pip-books" role="group" aria-label={vi ? 'Mở sách' : 'Open a book'}>
          <span><BookOpen size={17} aria-hidden="true" />{vi ? 'Mở sách' : 'Open a book'}</span>
          <div className="pip-moves">
            {BOOK_COMMANDS.map(({ run, label }) => (
              <button key={run} type="button" title={`pip ${run}`} onClick={() => onRun(run)}>{label[lang]}</button>
            ))}
          </div>
        </div>
        {row(study, study === STUDY_COMMANDS.start ? Timer : Square)}
      </section>
      <section>
        <h2>{vi ? 'Hỏi thăm PIP' : 'Get to know PIP'}</h2>
        {TALK_COMMANDS.map(command => row(command, TALK_ICONS[command.run]))}
      </section>
      <section>
        <h2>{vi ? 'Cài đặt' : 'Settings'}</h2>
        {APP_SWITCHES.map(({ label, on, turnOn, turnOff }) => {
          const checked = on(presence)
          const run = checked ? turnOff : turnOn
          return (
            <label key={turnOn} className="popup-switch" title={`pip ${run}`}>
              <span>{label[lang]}</span>
              <input type="checkbox" role="switch" checked={checked} onChange={() => onRun(run)} />
            </label>
          )
        })}
      </section>
      <Fold title={vi ? 'Bảo PIP diễn trò' : 'Have PIP do a move'}>
        <div className="pip-moves">
          {PIP_MOVE_CATALOG.map(move => (
            <button key={move.id} type="button" title={`pip play ${move.id}`} onClick={() => onRun(`play ${move.id}`)}>{move[lang]}</button>
          ))}
        </div>
      </Fold>
      <Fold title={vi ? 'PIP học từ bạn' : 'What you taught PIP'}>
        <TaughtList onAsk={onAsk} />
      </Fold>
      <Fold title={vi ? 'Xem bộ não của PIP' : 'Look into PIP’s brain'}>
        {BRAIN_COMMANDS.map(command => row(command))}
      </Fold>
    </nav>
  )
}

/** One of the folded parts: opening it closes the other, and brings what it holds into sight. */
function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details
      className="pip-fold"
      name="pip-commands"
      onToggle={e => { if (e.currentTarget.open) e.currentTarget.scrollIntoView({ block: 'nearest' }) }}
    >
      <summary>{title}<ChevronDown size={15} aria-hidden="true" /></summary>
      {children}
    </details>
  )
}

/** One line with everything in it, that grows with what is typed. */
function Composer({ muted, onType, onSend, children }: { muted: boolean; onType?: () => void; onSend: (message: string) => void; children: ReactNode }) {
  const vi = useVision().lang === 'vi'
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => inputRef.current?.focus(), [])
  // As tall as what is typed; the style sheet sets the limit.
  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.style.height = 'auto'
    input.style.height = `${input.scrollHeight}px`
  }, [text])
  const ready = text.trim().length > 0
  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    if (!ready) return
    onSend(text.trim())
    setText('')
  }
  const sound = muted ? (vi ? 'Cho PIP nói' : 'Unmute PIP') : (vi ? 'Tắt tiếng PIP' : 'Mute PIP')
  return (
    <form className="pip-composer" onSubmit={submit}>
      <button type="button" className="pip-composer-sound" aria-label={sound} title={sound} onClick={() => updatePipPresence({ muted: !muted })}>
        {muted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
      </button>
      <textarea
        ref={inputRef}
        rows={1}
        value={text}
        maxLength={MESSAGE_MAX}
        placeholder={vi ? 'Nhắn gì đó cho PIP…' : 'Message PIP…'}
        aria-label={vi ? 'Tin nhắn cho PIP' : 'Message to PIP'}
        onChange={e => {
          const next = e.target.value
          setText(next)
          if (next.trim().length > 0) onType?.()
        }}
        onKeyDown={e => {
          // Enter that only ends a Vietnamese (or Japanese…) letter being composed does not send.
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e)
        }}
      />
      {children}
      <button type="submit" className="pip-composer-send" disabled={!ready} aria-label={vi ? 'Gửi' : 'Send'}>
        <ArrowUp size={17} aria-hidden="true" />
      </button>
    </form>
  )
}
