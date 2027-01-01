import { useState } from 'react'
import { X } from 'lucide-react'
import { usePip } from '..'
import { useVision } from '../host/room'
import { nameMeaning } from '../tutor/meanings'
import { answerWasRight, answerWasWrong, teachPip, teachPipSame, type PipAsks, type PipReply } from './pipChat'

/** Under what PIP said: whether that was it, and if not, what was meant. Each button gives PIP's next line. */
export function PipAsksBack({ asks, onReply }: { asks: PipAsks; onReply: (reply: PipReply) => void }) {
  const { lang } = useVision()
  const vi = lang === 'vi'
  const pip = usePip()
  const button = (label: string, reply: () => PipReply, quiet = false) => (
    <button key={label} type="button" className={`pip-3d-bubble-action${quiet ? ' is-quiet' : ''}`} onClick={() => onReply(reply())}>{label}</button>
  )
  if (asks.kind === 'right') return (
    <>
      {button(vi ? 'Đúng ý tui' : 'That’s it', () => answerWasRight(asks.asked, lang, pip), true)}
      {button(vi ? 'Chưa đúng' : 'Not quite', () => answerWasWrong(asks.asked, lang, pip), true)}
    </>
  )
  if (asks.kind === 'same') return (
    <>
      {button(vi ? 'Ừ, cùng một ý' : 'Yes, the same', () => teachPipSame(asks.missed, asks.meaning, lang, pip))}
      {button(vi ? 'Không, khác mà' : 'No, another one', () => ({ text: vi ? 'Ờ, vậy tui để riêng hai câu nha.' : 'Okay, I will keep them apart.', command: null, animation: 'head_tilt', asks: null }), true)}
    </>
  )
  return (
    <>
      {asks.guesses.map(({ meaning, name }) => button(name, () => teachPip(asks.asked, meaning, lang, pip)))}
      {button(vi ? 'Không phải mấy cái này' : 'None of these', () => teachPip(asks.asked, null, lang, pip), true)}
    </>
  )
}

/** What PIP was taught: each question can be asked again, or taken back. */
export function TaughtList({ onAsk }: { onAsk: (question: string) => void }) {
  const { lang } = useVision()
  const vi = lang === 'vi'
  const { taught } = usePip().tutor
  const [, redraw] = useState(0)
  const list = taught.list()
  if (list.length === 0) return (
    <p className="pip-taught-none">
      {vi ? 'Chưa có gì. Hỏi PIP một câu, trả lời trật thì bấm “Chưa đúng” rồi chỉ cho nó.' : 'Nothing yet. Ask PIP something; if it gets it wrong, press “Not quite” and show it.'}
    </p>
  )
  return (
    <ul className="pip-taught">
      {list.map(({ question, meaning }) => (
        <li key={question}>
          <button type="button" onClick={() => onAsk(question)}>
            <span>{question}</span>
            <small>{meaning ? nameMeaning(meaning, lang) : (vi ? 'PIP chưa biết trả lời' : 'PIP has no answer yet')}</small>
          </button>
          <button
            type="button"
            className="pip-taught-forget"
            aria-label={vi ? `Quên câu “${question}”` : `Forget “${question}”`}
            title={vi ? 'Quên câu này' : 'Forget this one'}
            onClick={() => { taught.forget(question); redraw(n => n + 1) }}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  )
}
