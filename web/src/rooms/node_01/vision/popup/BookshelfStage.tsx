import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react'
import { X } from 'lucide-react'
import { track } from '../../../../analytics/events'
import { TOPICS, type Topic } from '../../../../config/libraryTopics'
import { usePublicControls } from '../../../../config/publicControls'
import type { Lang } from '../../../../i18n'
import { INTERACTIVE_REGISTRY } from '../interactions'
import { useVision } from '../VisionContext'
import { ModelCredits } from './ModelCredits'
import './bookshelf.css'

/** Jackets of the shelf's books, as on the bookshelf in the room. */
const JACKETS = ['#596355', '#845b48', '#8c8a75', '#363e3a', '#b4795c', '#677673', '#afa382', '#4a392c']
/** How long the AI20K book takes to come off the shelf before it opens, in ms; as in bookshelf.css. */
const PULL_MS = 420
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

type BookProps = { lang: Lang; onClose: () => void }
let loadedBook: ComponentType<BookProps> | null = null

/**
 * The bookshelf's popup is no window: a bookshelf comes out of the room toward the visitor, with the AI20K book face out
 * on it. Taken from the shelf, that book opens and its pages turn through the days. Each other book is a chapter of the
 * library, and a plaque on the shelf credits the room's 3D models.
 */
export function BookshelfStage() {
  const { lang, closeWorkspace } = useVision()
  const vi = lang === 'vi'
  const { controls } = usePublicControls()
  const topics = TOPICS.filter(topic => controls[`chapter-${topic.id}`]?.published !== false)
  const titleOf = (topic: Topic) => (controls[`chapter-${topic.id}`]?.title ?? topic.title)[lang]
  const dialogRef = useRef<HTMLDialogElement>(null)
  const pressedOutsideRef = useRef(false)
  // Off the shelf in the hand ('pulling'), then open ('open'); or on the shelf.
  const [book, setBook] = useState<'shelf' | 'pulling' | 'open'>('shelf')
  // The chapter, or the credits, out on its card.
  const [card, setCard] = useState<string | null>(null)
  const returnFocusRef = useRef<string | null>(null)

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  useEffect(() => {
    if (book !== 'pulling') return
    const id = window.setTimeout(() => setBook('open'), still() ? 0 : PULL_MS)
    return () => window.clearTimeout(id)
  }, [book])

  // What was pressed goes out of sight and comes back: the keyboard goes back to it.
  useEffect(() => {
    const selector = returnFocusRef.current
    if (!selector || book !== 'shelf' || card) return
    returnFocusRef.current = null
    dialogRef.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })
  }, [book, card])

  const closeBook = useCallback(() => {
    returnFocusRef.current = '.shelf-cover'
    setBook('shelf')
  }, [])
  const openCard = (id: string) => {
    if (id !== 'credits') track('library_chapter_opened', id)
    setCard(id)
  }
  const closeCard = () => {
    returnFocusRef.current = `[data-card="${card}"]`
    setCard(null)
  }
  const topic = card && card !== 'credits' ? topics.find(t => t.id === card) : undefined
  const away = book !== 'shelf'
  const aside = useAside()

  // Tilts a little toward the pointer, as a thing held at arm's length does.
  const sceneRef = useRef<HTMLDivElement>(null)
  const tilt = (x?: number, y?: number) => {
    const scene = sceneRef.current
    if (!scene || still()) return
    const box = scene.getBoundingClientRect()
    scene.style.setProperty('--tx', x === undefined ? '0' : ((x - box.left) / box.width - 0.5).toFixed(3))
    scene.style.setProperty('--ty', y === undefined ? '0' : ((y - box.top) / box.height - 0.5).toFixed(3))
  }

  const rows = [topics.slice(0, 5), topics.slice(5)]
  const name = INTERACTIVE_REGISTRY.bookshelf.name[lang]
  return (
    <dialog
      ref={dialogRef}
      className={`shelf-stage${away ? ' is-reading' : ''}`}
      style={aside.vars}
      aria-labelledby="popup-title"
      onClose={closeWorkspace}
      onCancel={e => {
        e.preventDefault()
        // Escape puts back what is out, one thing at a time, then leaves.
        if (card) closeCard()
        else if (book === 'open') closeBook()
        else closeWorkspace()
      }}
      onPointerDown={e => { pressedOutsideRef.current = e.target === e.currentTarget }}
      onClick={e => {
        if (e.target === e.currentTarget && pressedOutsideRef.current && !away && !card) closeWorkspace()
      }}
    >
      <h1 id="popup-title" className="sr-only">{name}</h1>
      <button type="button" className="shelf-close" onClick={closeWorkspace} autoFocus aria-label={vi ? 'Đóng' : 'Close'}>
        <X size={18} aria-hidden="true" />
      </button>

      <div
        ref={sceneRef}
        className="shelf-scene"
        onPointerMove={e => { if (e.pointerType === 'mouse') tilt(e.clientX, e.clientY) }}
        onPointerLeave={() => tilt()}
        onClick={e => {
          if (e.target === e.currentTarget && !away && !card) closeWorkspace()
        }}
      >
        <div className={`shelf${away ? ' is-away' : ''}`} role="group" aria-label={name} inert={away || Boolean(card)}>
          <div className="shelf-face is-back" />
          <div className="shelf-face is-left" />
          <div className="shelf-face is-right" />
          <div className="shelf-face is-top" />
          <div className="shelf-face is-bottom" />
          <div className="shelf-face is-board" />
          {rows.map((row, r) => (
            <div key={r} className={`shelf-row is-row-${r}`}>
              {r === 0 && (
                <button
                  type="button"
                  className={`shelf-cover${book !== 'shelf' ? ' is-pulled' : ''}${book === 'open' ? ' is-taken' : ''}`}
                  onClick={() => setBook('pulling')}
                  aria-label={vi ? 'Mở sách AI20K' : 'Open the AI20K book'}
                >
                  <span className="shelf-cover-front">
                    <span className="shelf-cover-name">AI20K</span>
                    <span className="shelf-cover-note">{vi ? 'Học AI từng ngày' : 'AI, day by day'}</span>
                  </span>
                  <span className="shelf-cover-side" />
                  <span className="shelf-cover-top" />
                </button>
              )}
              {row.map((item, k) => {
                const n = r * 5 + k
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`shelf-book${card === item.id ? ' is-out' : ''}`}
                    data-card={item.id}
                    style={{ '--c': JACKETS[n % JACKETS.length], '--t': 4.4 + ((n * 7) % 5) * 0.55, '--h': 21 + ((n * 37) % 6) } as CSSProperties}
                    onClick={() => openCard(item.id)}
                    aria-label={titleOf(item)}
                  >
                    <span className="shelf-book-spine"><span>{titleOf(item)}</span></span>
                    <span className="shelf-book-side" />
                    <span className="shelf-book-top" />
                  </button>
                )
              })}
              {r === 1 && (
                <button type="button" className="shelf-plaque" data-card="credits" onClick={() => openCard('credits')}>
                  {vi ? 'Ghi công mô hình 3D' : '3D model credits'}
                </button>
              )}
            </div>
          ))}
        </div>
        {!away && !card && <p className="shelf-hint" aria-hidden="true">{vi ? 'Chọn một cuốn sách' : 'Pick a book'}</p>}
      </div>

      {card && (
        <section className="shelf-card" aria-labelledby="shelf-card-title">
          <h2 id="shelf-card-title">{topic ? titleOf(topic) : vi ? 'Ghi công mô hình 3D' : '3D model credits'}</h2>
          {topic ? <p>{topic.summary[lang]}</p> : <ModelCredits lang={lang} />}
          <button type="button" className="popup-btn" onClick={closeCard} autoFocus>{vi ? 'Cất lại lên kệ' : 'Put it back'}</button>
        </section>
      )}

      {book === 'open' && <OpenBook lang={lang} onClose={closeBook} />}
    </dialog>
  )
}

/**
 * Where the shelf stands while the book is open, beside it and smaller but in sight: in a column on the left of a wide
 * screen, with the book to its right; above the book, in the top left corner, on a phone or a narrow window.
 */
function useAside() {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight })
  useEffect(() => {
    const resize = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  const { w, h } = size
  // The shelf's width, as bookshelf.css sizes it: a hundred of its --u.
  const shelfW = 100 * Math.min(7.4, 0.0086 * w, 0.0125 * h)
  const shelfH = 0.66 * shelfW
  // Beside the book on a wide screen, and on a short one held sideways, where above it would leave the book no height.
  const wide = w >= 1100 || (w > h && h < 560)
  const column = Math.min(0.34 * w, 500)
  const scale = wide ? (column * 0.84) / shelfW : Math.min(0.4, 92 / shelfH)
  // The whole scene goes aside, its perspective with it, so the shelf's depth does not spread off the edge; turned toward the book, its near side still stands out a little past its width.
  const half = (shelfW * scale * 1.1) / 2
  const x = -w / 2 + half + (wide ? 24 : 16)
  const y = wide ? 0 : -h / 2 + (shelfH * scale) / 2 + 18
  return {
    vars: {
      '--aside': `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${scale.toFixed(3)})`,
      '--aside-turn': `rotateY(${wide ? 14 : 8}deg)`,
      '--book-left': wide ? `${Math.round(column)}px` : '0px',
      '--book-top': wide ? '0px' : `${Math.round(shelfH * scale + 28)}px`,
    } as CSSProperties,
  }
}

/** The AI20K book, fetched the first time it is taken from the shelf, with all its days. */
function OpenBook({ lang, onClose }: BookProps) {
  const vi = lang === 'vi'
  const [Book, setBook] = useState<ComponentType<BookProps> | null>(() => loadedBook)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (Book) return
    let current = true
    import('./Ai20kBook').then(
      module => {
        loadedBook = module.default
        if (current) setBook(() => module.default)
      },
      () => { if (current) setFailed(true) },
    )
    return () => { current = false }
  }, [Book, attempt])
  if (Book) return <Book lang={lang} onClose={onClose} />
  return (
    <div className="shelf-card is-small" role={failed ? 'alert' : 'status'}>
      {failed ? (
        <>
          <p>{vi ? 'Chưa mở được sách. Kiểm tra mạng rồi thử lại nhé.' : 'The book could not be opened. Check the connection and try again.'}</p>
          <div className="popup-row">
            <button type="button" className="popup-btn is-primary" onClick={() => { setFailed(false); setAttempt(n => n + 1) }}>{vi ? 'Thử lại' : 'Try again'}</button>
            <button type="button" className="popup-btn" onClick={onClose}>{vi ? 'Cất sách' : 'Put the book back'}</button>
          </div>
        </>
      ) : (
        <p>{vi ? 'Đang mở sách…' : 'Opening the book…'}</p>
      )}
    </div>
  )
}
