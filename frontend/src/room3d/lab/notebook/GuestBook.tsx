import { useEffect, useState } from 'react'
import { reportPopup } from '../../../pip/host/popups'
import type { Lang } from '../../../shared/i18n'
import { useVision } from '../VisionContext'
import type { PageInk, Side } from './book'
import { guestPages, MESSAGE_MAX, NAME_MAX, readGuests, signGuestbook, type Guest, type GuestRow, type Refusal } from './guests'
import { cut, linesOf } from './lines'
import { BookFrame } from './NotebookView'
import { handIn, heading, INK, LINE, lineTop, stamp, TEXT, textX, write, type Spot } from './paper'
import { dayName, dayOf } from './study'

const WORDS = {
  guests: { vi: 'Ai đã ghé lab', en: 'Who came by' },
  loading: { vi: 'Đang mở sổ…', en: 'Opening the book…' },
  nobody: { vi: 'Chưa có ai ký. Bạn mở hàng nhé?', en: 'Nobody has signed yet. Will you be the first?' },
  unread: { vi: 'Chưa đọc được sổ lúc này. Lát nữa mở lại nhé.', en: 'The book cannot be read right now. Try again later.' },
  sign: { vi: 'Ký sổ lưu bút', en: 'Sign the guestbook' },
  how: { vi: 'Để lại tên và một câu cho lab', en: 'Leave your name and a line for the lab' },
  name: { vi: 'Tên:', en: 'Name:' },
  nameField: { vi: 'Tên của bạn', en: 'Your name' },
  messageField: { vi: 'Một câu cho lab', en: 'A line for the lab' },
  message: { vi: 'Viết một câu ở đây…', en: 'Write a line here…' },
  send: { vi: 'Ký sổ', en: 'Sign' },
  sending: { vi: 'Đang ký…', en: 'Signing…' },
  waiting: { vi: 'chờ duyệt', en: 'waiting for approval' },
  note: { vi: 'Câu của bạn sẽ hiện cho mọi người sau khi được duyệt.', en: 'Everyone gets to read it once it is approved.' },
  signed: { vi: 'Ký xong rồi, cảm ơn bạn! Câu của bạn đang chờ duyệt.', en: 'Signed, thank you! Your line is waiting for approval.' },
  missing: { vi: 'Còn thiếu tên hoặc câu muốn nhắn.', en: 'Your name or your line is still missing.' },
  often: { vi: 'Bạn vừa ký mấy lần rồi. Nghỉ một chút rồi ký tiếp nhé.', en: 'You have signed a few times already. Try again in a while.' },
  words: { vi: 'Sổ không nhận được câu này. Bạn viết lại giúp nhé.', en: 'The book cannot take this line. Please write it another way.' },
  away: { vi: 'Chưa gửi được. Chữ vẫn còn đây, lát nữa bấm lại nhé.', en: 'It did not go through. Your words are still here, try again later.' },
} as const

/** Where things are on the page to sign: lines of the page. */
const NAME_ROW = 0
const MESSAGE_ROW = 2
const MESSAGE_ROWS = 7
const SEND_ROW = 10
const SAID_ROW = 13
const NAME_X = 54
const sendSpot = (side: Side): Spot => ({ x: textX(side) + TEXT.width - 128, y: lineTop(SEND_ROW) - 2, width: 124, height: 46 })

type Said = 'note' | 'signed' | 'missing' | Refusal

/** What the visitor signed since the page was loaded: they see it at once, others once it is approved. */
let mine: readonly Guest[] = []

function guestsInk(rows: readonly GuestRow[], side: Side, first: boolean, state: 'loading' | 'unread' | 'read', lang: Lang): PageInk {
  const x = textX(side)
  return {
    key: JSON.stringify(['guests', rows, first, state]),
    paint: ctx => {
      if (first) heading(ctx, side, WORDS.guests[lang])
      if (!rows.length && first) {
        const words = WORDS[state === 'read' ? 'nobody' : state][lang]
        cut(words, linesOf(words, TEXT.width)).forEach((line, i) => write(ctx, line, x, lineTop(i), { color: INK.pencil }))
      }
      for (const { guest, row, lines, pen } of rows) {
        lines.forEach((line, i) => write(ctx, line, x, lineTop(row + i), { color: pen }))
        const under = lineTop(row + lines.length)
        write(ctx, guest.name, x + TEXT.width, under, { color: pen, align: 'right', room: 210 })
        write(ctx, guest.waiting ? WORDS.waiting[lang] : dateOf(guest, lang), x, under, { size: 14, color: guest.waiting ? INK.red : INK.pencil, room: 142 })
      }
    },
  }
}

const dateOf = ({ at }: Guest, lang: Lang) => {
  const date = new Date(at)
  return Number.isNaN(+date) ? '' : dayName(dayOf(date), lang).split(', ')[1]
}

/** The notebook on the lab bench: what others signed on the left, a page to sign on the right, and more of them behind. */
export function GuestBook({ in3d, onClose }: { in3d: boolean; onClose: () => void }) {
  const { lang } = useVision()
  const [spread, setSpread] = useState(0)
  const [state, setState] = useState<'loading' | 'unread' | 'read'>('loading')
  const [approved, setApproved] = useState<readonly Guest[]>([])
  const [own, setOwn] = useState(mine)
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [said, setSaid] = useState<Said>('note')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    const stop = new AbortController()
    let gone = false
    const late = window.setTimeout(() => stop.abort(), 12_000)
    readGuests(stop.signal).then(guests => {
      if (gone) return
      setApproved(guests)
      setState('read')
      // Some letters are in a file of their own.
      void handIn(guests.map(guest => guest.name + guest.message).join('').slice(0, 20_000))
    }, () => { if (!gone) setState('unread') }).finally(() => window.clearTimeout(late))
    return () => {
      gone = true
      stop.abort()
    }
  }, [])

  const waiting = own.filter(({ id }) => !approved.some(guest => guest.id === id))
  const filled = guestPages([...waiting, ...approved], linesOf)
  // The newest on the left, the page to sign on the right, then the others.
  const spreads = 1 + Math.ceil((filled.length - 1) / 2)
  const shown = Math.min(spread, spreads - 1)
  const rowsOn = (at: number, side: Side): readonly GuestRow[] => filled[at === 0 ? 0 : 2 * at - 1 + (side === 'right' ? 1 : 0)] ?? []
  const signs = (at: number, side: Side) => at === 0 && side === 'right'

  const send = async () => {
    if (sending) return
    const signed = { name: name.trim(), message: message.trim() }
    if (!signed.name || !signed.message) return setSaid('missing')
    setSending(true)
    const answer = await signGuestbook(signed.name, signed.message)
    setSending(false)
    if (typeof answer === 'string') return setSaid(answer)
    mine = [{ ...signed, id: answer.id, at: new Date().toISOString(), waiting: true }, ...mine]
    setOwn(mine)
    setName('')
    setMessage('')
    setSaid('signed')
    reportPopup({ kind: 'guestSigned' })
  }

  const signInk = (side: Side): PageInk => ({
    key: JSON.stringify(['sign', name, message, said, sending]),
    paint: ctx => {
      const x = textX(side)
      heading(ctx, side, WORDS.sign[lang], WORDS.how[lang])
      write(ctx, WORDS.name[lang], x, lineTop(NAME_ROW), { color: INK.soft })
      write(ctx, name, x + NAME_X, lineTop(NAME_ROW))
      if (!message) write(ctx, WORDS.message[lang], x, lineTop(MESSAGE_ROW), { color: INK.pencil })
      cut(message, linesOf(message, TEXT.width)).forEach((line, i) => write(ctx, line, x, lineTop(MESSAGE_ROW + i)))
      write(ctx, `${[...message].length}/${MESSAGE_MAX}`, x, lineTop(SEND_ROW), { size: 14, color: INK.pencil })
      stamp(ctx, sendSpot(side), WORDS[sending ? 'sending' : 'send'][lang], sending)
      const color = said === 'signed' ? INK.green : said === 'note' ? INK.soft : INK.red
      cut(WORDS[said][lang], linesOf(WORDS[said][lang], TEXT.width)).forEach((line, i) => write(ctx, line, x, lineTop(SAID_ROW + i), { color }))
    },
  })
  const line = (text: string) => text.replace(/\s*\n\s*/g, ' ')

  return (
    <div className="notebook-root">
      <BookFrame
        object="bench-notebook"
        in3d={in3d}
        spread={shown}
        spreads={spreads}
        ink={(at, side) => signs(at, side) ? signInk(side) : guestsInk(rowsOn(at, side), side, at === 0, state, lang)}
        onTurn={setSpread}
        onClose={onClose}
      >
        {layer => <>
          <div className="sr-only">
            <h2>{WORDS.guests[lang]}</h2>
            {shown === 0 && !filled[0].length && <p>{WORDS[state === 'read' ? 'nobody' : state][lang]}</p>}
            <ul>
              {[...rowsOn(shown, 'left'), ...(shown ? rowsOn(shown, 'right') : [])].map(({ guest }) => (
                <li key={guest.id}>{guest.message} ({guest.name}, {guest.waiting ? WORDS.waiting[lang] : dateOf(guest, lang)})</li>
              ))}
            </ul>
          </div>
          {shown === 0 && layer({
          side: 'right',
          children: (
            <>
              <h2 className="sr-only">{WORDS.sign[lang]}</h2>
              <textarea
                className="notebook-field"
                style={{ left: textX('right') + NAME_X, top: lineTop(NAME_ROW), width: TEXT.width - NAME_X, height: LINE }}
                value={name}
                rows={1}
                spellCheck={false}
                autoComplete="off"
                data-write="name"
                aria-label={WORDS.nameField[lang]}
                onChange={event => {
                  const next = line(event.target.value)
                  if ([...next].length <= NAME_MAX && linesOf(next, TEXT.width - NAME_X).length === 1) setName(next)
                }}
                onKeyDown={event => {
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                  event.preventDefault()
                  event.currentTarget.parentElement?.querySelector<HTMLTextAreaElement>('[data-message]')?.focus({ preventScroll: true })
                }}
              />
              <textarea
                className="notebook-field"
                style={{ left: textX('right'), top: lineTop(MESSAGE_ROW), width: TEXT.width, height: MESSAGE_ROWS * LINE }}
                value={message}
                spellCheck={false}
                autoComplete="off"
                data-message=""
                aria-label={WORDS.messageField[lang]}
                onChange={event => {
                  const next = line(event.target.value)
                  if ([...next].length <= MESSAGE_MAX && linesOf(next, TEXT.width).length <= MESSAGE_ROWS) setMessage(next)
                }}
                onKeyDown={event => {
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                  event.preventDefault()
                  event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('[data-send]')?.focus({ preventScroll: true })
                }}
              />
              <button type="button" className="notebook-press is-stamp" data-send="" style={{ left: sendSpot('right').x, top: sendSpot('right').y, width: sendSpot('right').width, height: sendSpot('right').height }} disabled={sending} onClick={() => void send()}>{WORDS.send[lang]}</button>
              <p className="sr-only" role="status">{WORDS[sending ? 'sending' : said][lang]}</p>
            </>
          ),
        })}
        </>}
      </BookFrame>
    </div>
  )
}
