import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { ArrowUp, ChevronDown, ChevronUp, Volume2, VolumeX } from 'lucide-react'
import { usePip, type Pip3DEmotionId } from '../../../../pip'
import { PIP_MOVE_CATALOG } from '../../../../pip/commands/handlers/companion'
import { loadBookLibrary } from '../../../../pip/library/libraryLoader'
import { getPipBattery, getPipMood, watchPipBattery, watchPipMood } from '../../../../pip/moodBridge'
import { getPipPresence, rousePip, updatePipPresence, watchPipPresence, type PipPresence } from '../../../../pip/presence'
import { loadIntentModel } from '../../../../pip/tutor/intentClassifier'
import type { PipAnimationId } from '../../../../pip/types'
import { FOCUS_LINES } from '../focusSession'
import { PipBattery } from '../PipBattery'
import { PipSpeechBox } from '../PipSpeechBox'
import { PipStage } from '../PipStage'
import { playPipEmotionSound } from '../pipVoice'
import { usePrefersReducedMotion } from '../usePrefersReducedMotion'
import { useVision } from '../VisionContext'
import { APP_COMMANDS, askPip, commandLabel, readMessage, STARTERS, type PipReply } from './pipChat'
import { useRoomy } from './roomy'

const MESSAGE_MAX = 300

const feltFace = (): Pip3DEmotionId => {
  const mood = getPipMood()
  return mood.emotion3d?.emotion ?? mood.feelings?.top ?? 'happy'
}

/**
 * PIP's own app on the MacBook: PIP large in front of the blurred room, a small panel under it to talk to it, and its
 * commands in a card on the left. `tab` names the app and closes it.
 */
export function PipApp({ tab }: { tab: ReactNode }) {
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
  const turnRef = useRef(0)
  useEffect(() => () => { turnRef.current = -1 }, [])

  // What answering takes, before the first question.
  useEffect(() => {
    turnRef.current = 0
    loadIntentModel().catch(() => {})
    loadBookLibrary().catch(() => {})
  }, [])

  const send = useCallback(async (message: string) => {
    const turn = ++turnRef.current
    // Spoken to, PIP wakes and comes out; a command leaves it as it is.
    if (readMessage(message)[0] === 'ask') rousePip()
    setAsked(message)
    setThinking(true)
    const reply = await askPip(message, lang, () => pipRef.current).catch((): PipReply => ({
      text: lang === 'vi' ? 'Ủa, tui bị vấp chỗ nào rồi. Hỏi lại giúp tui nha.' : 'Oops, I tripped over something. Ask me again?',
      command: null,
      animation: 'confused',
    }))
    // Closed, or asked something else meanwhile.
    if (turnRef.current !== turn) return
    const face = feltFace()
    setThinking(false)
    setAnswer({ ...reply, id: turn, face })
    if (reply.animation) setAct({ id: reply.animation, seq: turn })
    playPipEmotionSound(face)
  }, [lang])

  const proposed = answer ? answer.command : focusMoment ? null : 'pip game'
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
        />
      )}
      <section className="pip-chat" aria-label={vi ? 'Nói chuyện với PIP' : 'Talk to PIP'}>
        <div className="pip-chat-says">
          {thinking ? (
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
              {proposed && (
                <button type="button" className="pip-3d-bubble-action" onClick={() => void send(proposed)}>
                  {proposed.startsWith('pip read') ? (vi ? 'Mở sách' : 'Open the book') : proposed === 'pip game' ? (vi ? 'Chơi luôn' : 'Let’s play') : proposed}
                </button>
              )}
            </PipSpeechBox>
          )}
        </div>
        <div className="pip-chat-stage">
          <PipStage
            routine={!presence.visible ? 'away' : presence.asleep ? 'sleep' : 'stay'}
            feelings={mood.feelings}
            face={typing ? answer?.face ?? null : null}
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
        <div className="pip-chat-panel">
          <header className="popup-strip">
            {tab}
            <div className="turntable-drawers">
              <button type="button" className="popup-btn" aria-expanded={card} onClick={() => setCardAsked(!card)}>
                {vi ? 'Lệnh' : 'Commands'}
                {card ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronUp size={14} aria-hidden="true" />}
              </button>
            </div>
          </header>
          <div className="popup-page">
            <Composer muted={presence.muted} onSend={message => void send(message)} />
          </div>
        </div>
      </section>
    </div>
  )
}

function Commands({ presence, onRun }: { presence: PipPresence; onRun: (run: string) => void }) {
  const { lang } = useVision()
  const vi = lang === 'vi'
  return (
    <nav className="pip-commands" aria-label={vi ? 'Lệnh cho PIP' : 'Commands for PIP'}>
      {APP_COMMANDS.map(({ title, commands }) => (
        <section key={title.en}>
          <h2>{title[lang]}</h2>
          {commands.filter(({ when }) => !when || when(presence)).map(command => (
            <button key={command.run} type="button" className="pip-command" onClick={() => onRun(command.run)}>
              <span>{commandLabel(command, lang)}</span>
              <code>pip {command.run}</code>
            </button>
          ))}
        </section>
      ))}
      <section>
        <h2>{vi ? 'Động tác' : 'Moves'}</h2>
        <div className="pip-moves">
          {PIP_MOVE_CATALOG.map(move => (
            <button key={move.id} type="button" title={`pip play ${move.id}`} onClick={() => onRun(`play ${move.id}`)}>{move[lang]}</button>
          ))}
        </div>
      </section>
    </nav>
  )
}

function Composer({ muted, onSend }: { muted: boolean; onSend: (message: string) => void }) {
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
      <textarea
        ref={inputRef}
        rows={1}
        value={text}
        maxLength={MESSAGE_MAX}
        placeholder={vi ? 'Nhắn gì đó cho PIP…' : 'Message PIP…'}
        aria-label={vi ? 'Tin nhắn cho PIP' : 'Message to PIP'}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          // Enter that only ends a Vietnamese (or Japanese…) letter being composed does not send.
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e)
        }}
      />
      <div className="pip-composer-row">
        <button type="button" className="pip-composer-sound" aria-label={sound} title={sound} onClick={() => updatePipPresence({ muted: !muted })}>
          {muted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
        </button>
        <button type="submit" className="pip-composer-send" disabled={!ready} aria-label={vi ? 'Gửi' : 'Send'}>
          <ArrowUp size={17} aria-hidden="true" />
        </button>
      </div>
    </form>
  )
}
