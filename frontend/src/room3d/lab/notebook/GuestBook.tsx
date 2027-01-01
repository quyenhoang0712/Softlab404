import { useEffect, useRef, useState } from 'react'
import { reportPopup } from '../../../pip/host/popups'
import type { Lang } from '../../../shared/i18n'
import { useVision } from '../VisionContext'
import type { PageInk, Side } from './book'
import { guestPages, MESSAGE_MAX, NAME_MAX, readGuests, signGuestbook, type Guest, type GuestRow } from './guests'
import { cut, linesOf } from './lines'
import { BookFrame } from './NotebookView'
import { handIn, heading, INK, LINE, lineTop, stamp, TEXT, textX, write, type Spot } from './paper'
import { dayName, dayOf } from './study'

const WORDS = {
  guests: { vi: 'Ai đã ghé lab', en: 'Who came by' },
  sign: { vi: 'Ký sổ lưu bút', en: 'Sign the guestbook' },
  how: { vi: 'Để lại tên và một câu cho lab', en: 'Leave your name and a line for the lab' },
  name: { vi: 'Tên:', en: 'Name:' },
  nameField: { vi: 'Tên của bạn', en: 'Your name' },
  messageField: { vi: 'Một câu cho lab', en: 'A line for the lab' },
  message: { vi: 'Viết một câu ở đây…', en: 'Write a line here…' },
  send: { vi: 'Ký sổ', en: 'Sign' },
  sending: { vi: 'Đang ký…', en: 'Signing…' },
  note: { vi: 'Ký cho vui thôi, tải lại trang là sổ mới tinh. Viết bậy là tui đóng sổ!', en: 'Just for fun: reload the page and the book is new again. Be rude and it shuts!' },
  signed: { vi: 'Ký xong rồi, cảm ơn bạn! Câu của bạn nằm ở trang bên.', en: 'Signed, thank you! Your line is on the other page.' },
  missing: { vi: 'Còn thiếu tên hoặc câu muốn nhắn.', en: 'Your name or your line is still missing.' },
  rude: { vi: 'Sổ không nhận lời vô văn hoá.', en: 'The book takes no such words.' },
  blocked: { vi: 'Sổ này đóng với bạn rồi.', en: 'This book no longer opens for you.' },
  away: { vi: 'Chưa ký được. Chữ vẫn còn đây, bấm lại nhé.', en: 'That did not work. Your words are still here, try again.' },
} as const

/** Where things are on the page to sign: lines of the page. */
const NAME_ROW = 0
const MESSAGE_ROW = 2
const MESSAGE_ROWS = 7
const SEND_ROW = 10
const SAID_ROW = 13
const NAME_X = 54
const sendSpot = (side: Side): Spot => ({ x: textX(side) + TEXT.width - 128, y: lineTop(SEND_ROW) - 2, width: 124, height: 46 })

type Said = 'note' | 'signed' | 'missing' | 'rude' | 'blocked' | 'away'

/** How long PIP has to tell a rude visitor off before the book shuts. */
const SHUT_MS = 2600

function guestsInk(rows: readonly GuestRow[], side: Side, first: boolean, lang: Lang): PageInk {
  const x = textX(side)
  return {
    key: JSON.stringify(['guests', rows, first]),
    paint: ctx => {
      if (first) heading(ctx, side, WORDS.guests[lang])
      for (const { guest, row, lines, pen } of rows) {
        lines.forEach((line, i) => write(ctx, line, x, lineTop(row + i), { color: pen }))
        const under = lineTop(row + lines.length)
        write(ctx, guest.name, x + TEXT.width, under, { color: pen, align: 'right', room: 210 })
        write(ctx, dateOf(guest, lang), x, under, { size: 14, color: INK.pencil, room: 142 })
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
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [said, setSaid] = useState<Said>(() => readGuests(lang) === 'blocked' ? 'blocked' : 'note')
  const [sending, setSending] = useState(false)

  const book = readGuests(lang)
  const guests = book === 'blocked' ? [] : book
  const letters = guests.map(guest => guest.name + guest.message).join('')
  // Some letters are in a file of their own.
  useEffect(() => { void handIn(letters) }, [letters])
  const turnedAway = book === 'blocked' && said === 'blocked'
  useEffect(() => { if (turnedAway) reportPopup({ kind: 'guestBlocked' }) }, [turnedAway])

  const filled = guestPages(guests, linesOf)
  // The newest on the left, the page to sign on the right, then the others.
  const spreads = 1 + Math.ceil((filled.length - 1) / 2)
  const shown = Math.min(spread, spreads - 1)
  const rowsOn = (at: number, side: Side): readonly GuestRow[] => filled[at === 0 ? 0 : 2 * at - 1 + (side === 'right' ? 1 : 0)] ?? []
  const signs = (at: number, side: Side) => at === 0 && side === 'right'

  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })
  const shut = said === 'rude' || said === 'blocked'
  useEffect(() => {
    if (!shut) return
    const timer = window.setTimeout(() => closeRef.current(), SHUT_MS)
    return () => window.clearTimeout(timer)
  }, [shut])

  const send = async () => {
    if (sending || shut) return
    if (!name.trim() || !message.trim()) return setSaid('missing')
    setSending(true)
    const answer = await signGuestbook(name.trim(), message.trim())
    setSending(false)
    setSaid(answer)
    if (answer === 'rude') reportPopup({ kind: 'guestRude' })
    if (answer !== 'signed') return
    setName('')
    setMessage('')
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
      stamp(ctx, sendSpot(side), WORDS[sending ? 'sending' : 'send'][lang], sending || shut)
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
        ink={(at, side) => signs(at, side) ? signInk(side) : guestsInk(rowsOn(at, side), side, at === 0, lang)}
        onTurn={setSpread}
        onClose={onClose}
      >
        {layer => <>
          <div className="sr-only">
            <h2>{WORDS.guests[lang]}</h2>
            <ul>
              {[...rowsOn(shown, 'left'), ...(shown ? rowsOn(shown, 'right') : [])].map(({ guest }) => (
                <li key={guest.id}>{guest.message} ({guest.name}, {dateOf(guest, lang)})</li>
              ))}
            </ul>
          </div>
          {shown === 0 && said !== 'blocked' && layer({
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
              <button type="button" className="notebook-press is-stamp" data-send="" style={{ left: sendSpot('right').x, top: sendSpot('right').y, width: sendSpot('right').width, height: sendSpot('right').height }} disabled={sending || shut} onClick={() => void send()}>{WORDS.send[lang]}</button>
              <p className="sr-only" role="status">{WORDS[sending ? 'sending' : said][lang]}</p>
            </>
          ),
        })}
        </>}
      </BookFrame>
    </div>
  )
}
