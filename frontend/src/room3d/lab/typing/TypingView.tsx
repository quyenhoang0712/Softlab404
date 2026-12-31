import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { LESSONS, SWITCHES, createSession, playKey, type TypingState } from '../../../typing'
import { PopupPip } from '../../../pip/ui/CornerPip'
import { reportPopup } from '../../../pip/host/popups'
import { INTERACTIVE_REGISTRY } from '../interactions'
import { PopupClose } from '../popup/PopupClose'
import { useVision } from '../VisionContext'
import { getBoard, holdKey, letGoOfKeys, resetBoard, setBoard } from './board'
import { linesAround } from './hints'
import { FINGER_NAMES, keyAt, keyName, shiftFor, type Finger } from './layout'
import { LessonPicker, stepThroughLessons } from './LessonPicker'
import { SwitchPicker } from './SwitchPicker'
import './typing.css'

const SAVED = 'softlab.typing.v1'
/** How often the speed is worked out again while no key is pressed, ms. */
const TICK_MS = 500
/** Caps Lock tells of being pressed only: it comes up again by itself, after this long, ms. */
const CAPS_MS = 120
/** Missed this often in a row, a key gets a word from PIP. */
const MISSED_OFTEN = 3

interface Choice {
  lesson: string
  switchId: string
}

function savedChoice(): Choice {
  let saved: Partial<Record<keyof Choice, unknown>> = {}
  try {
    saved = JSON.parse(localStorage.getItem(SAVED) ?? '{}') ?? {}
  } catch { /* Nothing to go by. */ }
  return {
    lesson: typeof saved.lesson === 'string' ? saved.lesson : '',
    switchId: SWITCHES.some(({ id }) => id === saved.switchId) ? String(saved.switchId) : SWITCHES[0].id,
  }
}

/** A key pressed on something else than the lesson: its buttons and the list of lessons keep their keys. */
const onControl = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest('button, input, textarea, a, [contenteditable="true"]'))

/**
 * The screen's part of a typing lesson, while the keyboard is held out of the room: the text over it, the switches on its
 * left, how it goes on its right. The keyboard itself is drawn in 3D (scene/props/typingBoard), in the room left between.
 */
export function TypingView({ bottom, onClose }: { /** Pixels the HUD takes at the bottom. */ bottom: number; onClose: () => void }) {
  const { lang } = useVision()
  const vi = lang === 'vi'
  const [choice, setChoice] = useState(savedChoice)
  const [round, setRound] = useState(0)
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  const [away, setAway] = useState(false)
  const [picking, setPicking] = useState(false)
  /** The key that keeps being missed, and how often in a row. */
  const missRef = useRef({ code: '', times: 0 })
  /** Unikey was caught at work, and PIP told: once is enough. */
  const imeRef = useRef(false)
  const pageRef = useRef<HTMLElement>(null)
  const spotRef = useRef<HTMLDivElement>(null)

  const at = Math.max(0, LESSONS.findIndex(({ id }) => id === choice.lesson))
  const lesson = LESSONS[at]
  // A new round is a new session of the same lesson.
  const { session } = useMemo(() => ({ session: createSession(lesson), round }), [lesson, round])
  const state = session.state()
  const { finished, next, wrong } = state

  const choose = (patch: Partial<Choice>) => {
    setChoice(now => ({ ...now, ...patch }))
    if (!('switchId' in patch)) setRound(n => n + 1)
  }
  const goOn = () => {
    if (at + 1 < LESSONS.length) choose({ lesson: LESSONS[at + 1].id })
    else setRound(n => n + 1)
  }
  /** Back to the text: the next key is typed, not pressed on a button. */
  const toText = () => pageRef.current?.focus({ preventScroll: true })

  useEffect(() => {
    try {
      localStorage.setItem(SAVED, JSON.stringify(choice))
    } catch { /* Private windows: remembered until it is closed. */ }
  }, [choice])

  // As a dialog does: the keyboard goes to it, and back where it was.
  useEffect(() => {
    const before = document.activeElement
    pageRef.current?.focus({ preventScroll: true })
    return () => {
      resetBoard()
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [])

  // All keys are the lesson's while it is open: none of them reaches the room's shortcuts, or PIP's. Escape still closes.
  const pressRef = useRef<(event: KeyboardEvent) => void>(() => {})
  /** The keys of the open list of lessons: whether it took this one. Escape closes only the list then. */
  const listKeysRef = useRef<(event: KeyboardEvent) => boolean>(() => false)
  useLayoutEffect(() => {
    pressRef.current = event => {
      if (finished) {
        if (event.code === 'Enter') goOn()
        return
      }
      const wanted = session.state().next?.code ?? ''
      const came = session.press(event.code, event.shiftKey)
      refresh()
      if (came === 'ignored') return
      const miss = missRef.current
      missRef.current = { code: wanted, times: came === 'right' ? 0 : miss.code === wanted ? miss.times + 1 : 1 }
      if (missRef.current.times === MISSED_OFTEN) reportPopup({ kind: 'mistakes', key: keyName(wanted, vi) })
      const { finished: done, wpm, accuracy } = session.state()
      if (done) reportPopup({ kind: 'lessonDone', wpm: Math.round(wpm), accuracy, last: at + 1 >= LESSONS.length })
    }
    listKeysRef.current = event => {
      const list = pageRef.current?.querySelector('.typing-lesson-list')
      if (!list) return false
      if (event.key !== 'Escape') return stepThroughLessons(list, event.key)
      setPicking(false)
      toText()
      return true
    }
  })
  useEffect(() => {
    let caps = 0
    const down = (event: KeyboardEvent) => {
      if (listKeysRef.current(event)) {
        event.preventDefault()
        event.stopImmediatePropagation()
        return
      }
      if (event.key === 'Escape') return
      event.stopImmediatePropagation()
      if (onControl(event.target)) return
      // The browser's own shortcuts, and the way to the buttons, stay.
      const shortcut = event.ctrlKey || event.metaKey || event.altKey
      if (!shortcut && event.key !== 'Tab' && !/^F\d+$/.test(event.key)) event.preventDefault()
      if ((event.isComposing || event.key === 'Process') && !imeRef.current) {
        imeRef.current = true
        reportPopup({ kind: 'ime' })
      }
      if (!event.code || event.repeat) return
      holdKey(event.code, true)
      playKey(event.code, 'press')
      if (event.code === 'CapsLock') {
        window.clearTimeout(caps)
        caps = window.setTimeout(() => holdKey('CapsLock', false), CAPS_MS)
      }
      if (!shortcut) pressRef.current(event)
    }
    const up = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') event.stopImmediatePropagation()
      if (getBoard().down.has(event.code)) playKey(event.code, 'release')
      holdKey(event.code, false)
      // A Mac keeps the release of the keys pressed with Command to itself.
      if (event.key === 'Meta') letGoOfKeys()
    }
    const leave = () => {
      letGoOfKeys()
      setAway(true)
    }
    const back = () => setAway(false)
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    window.addEventListener('blur', leave)
    window.addEventListener('focus', back)
    return () => {
      window.clearTimeout(caps)
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
      window.removeEventListener('blur', leave)
      window.removeEventListener('focus', back)
    }
  }, [])

  useEffect(() => { setBoard({ next, wrong }) }, [next, wrong])
  useEffect(() => {
    if (finished) return
    const id = window.setInterval(refresh, TICK_MS)
    return () => window.clearInterval(id)
  }, [finished])

  // The keyboard fills what the lesson leaves free.
  useLayoutEffect(() => {
    const spot = spotRef.current, page = pageRef.current
    if (!spot || !page) return
    const measure = () => {
      const { left, top, width, height } = spot.getBoundingClientRect()
      setBoard({ spot: { left, top, width, height } })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(spot)
    observer.observe(page)
    return () => observer.disconnect()
  }, [bottom])

  return (
    <>
      {/* Its words go beside it: over it are the switches. */}
      <PopupPip object="keyboard" lang={lang} />
      <PopupClose onClose={onClose} />
      <section
        ref={pageRef}
        className="typing"
        style={{ bottom: bottom + 12 }}
        tabIndex={-1}
        aria-labelledby="typing-title"
        // A press of the mouse leaves the lists and buttons as soon as they have done their work.
        onClick={event => { if (event.detail > 0 && !(event.target instanceof Element && event.target.closest('.typing-lessons'))) toText() }}
      >
        <SwitchPicker chosen={choice.switchId} onChoose={switchId => choose({ switchId })} />

        <div className="typing-middle">
          <div className="typing-card typing-lesson">
            <header>
              <h2 id="typing-title" className="sr-only">{INTERACTIVE_REGISTRY.keyboard.description[lang]}</h2>
              <LessonPicker
                lesson={lesson}
                open={picking}
                onOpen={setPicking}
                onPick={id => {
                  choose({ lesson: id })
                  setPicking(false)
                  toText()
                }}
              />
              <button type="button" className="popup-btn" onClick={() => setRound(n => n + 1)}>{vi ? 'Gõ lại' : 'Start over'}</button>
            </header>
            {finished ? (
              <div className="typing-done" role="status">
                <p>{vi ? 'Xong bài!' : 'Lesson done!'} {Math.round(state.wpm)} WPM, {percent(state.accuracy)}.</p>
                <button type="button" className="popup-btn is-primary" onClick={goOn}>
                  {at + 1 < LESSONS.length ? (vi ? 'Bài tiếp theo (Enter)' : 'Next lesson (Enter)') : (vi ? 'Gõ lại bài này (Enter)' : 'Type it again (Enter)')}
                </button>
              </div>
            ) : <Text state={state} />}
          </div>
          <div ref={spotRef} className="typing-spot" />
          <div className="typing-card typing-hint">
            <Hint state={state} vi={vi} away={away} />
          </div>
        </div>

        <section className="typing-card typing-score" aria-label={vi ? 'Kết quả' : 'Results'}>
          <dl>
            <div><dt>WPM</dt><dd>{Math.round(state.wpm)}</dd></div>
            <div><dt>{vi ? 'Độ chính xác' : 'Accuracy'}</dt><dd>{percent(state.accuracy)}</dd></div>
          </dl>
          <h3>{vi ? 'Phím hay sai' : 'Often missed'}</h3>
          {state.missed.length ? (
            <ul>{state.missed.slice(0, 5).map(({ code, count }) => <li key={code}><kbd>{keyName(code, vi)}</kbd> {count} {vi ? 'lần' : count === 1 ? 'time' : 'times'}</li>)}</ul>
          ) : <p>{vi ? 'Chưa sai phím nào.' : 'None so far.'}</p>}
        </section>
      </section>
    </>
  )
}

const percent = (part: number) => `${Math.round(part * 100)}%`

function Text({ state }: { state: TypingState }) {
  const { text, marks, at, wrong } = state
  return (
    <div className="typing-text" lang="en">
      <p className="sr-only">{text}</p>
      {linesAround(text, at).map(({ line, from, now }) => (
        <p key={from} className={now ? 'is-now' : undefined} aria-hidden="true">
          {[...line, ...(from + line.length < text.length ? ['\n'] : [])].map((char, i) => {
            const here = from + i === at
            return <span key={i} className={`is-${marks[from + i]}${here ? ' is-here' : ''}${here && wrong ? ' is-wrong' : ''}`}>{char === '\n' ? '↵' : char}</span>
          })}
        </p>
      ))}
    </div>
  )
}

const HANDS: readonly { finger: Finger; tall: number }[] = [
  { finger: 'l5', tall: 14 }, { finger: 'l4', tall: 21 }, { finger: 'l3', tall: 24 }, { finger: 'l2', tall: 20 }, { finger: 'thumb', tall: 10 },
  { finger: 'thumb', tall: 10 }, { finger: 'r2', tall: 20 }, { finger: 'r3', tall: 24 }, { finger: 'r4', tall: 21 }, { finger: 'r5', tall: 14 },
]

/** Which key is next, and the finger for it. */
function Hint({ state, vi, away }: { state: TypingState; vi: boolean; away: boolean }) {
  const { next } = state
  const lang = vi ? 'vi' : 'en'
  const finger = next && keyAt(next.code)?.finger
  const shift = next?.shift ? keyAt(shiftFor(next.code))?.finger : undefined
  return (
    <>
      <svg viewBox="0 0 126 28" width="126" height="28" aria-hidden="true">
        {HANDS.map((hand, i) => (
          <rect key={i} className={hand.finger === finger ? 'is-on' : hand.finger === shift ? 'is-shift' : undefined} x={i * 12 + (i > 4 ? 8 : 0)} y={27 - hand.tall} width="9" height={hand.tall} rx="4.5" />
        ))}
      </svg>
      <p>
        {away ? (vi ? 'Bấm vào đây để gõ tiếp.' : 'Click here to go on typing.')
          : next && finger ? (
            <>
              {vi ? 'Phím' : 'Key'} <kbd>{keyName(next.code, vi)}</kbd>: {FINGER_NAMES[finger][lang]}
              {shift && (vi ? `, giữ Shift bằng ${FINGER_NAMES[shift].vi}` : `, with Shift held by the ${FINGER_NAMES[shift].en}`)}
            </>
          ) : (vi ? 'Đặt hai ngón trỏ lên phím F và J.' : 'Rest your index fingers on F and J.')}
      </p>
    </>
  )
}
