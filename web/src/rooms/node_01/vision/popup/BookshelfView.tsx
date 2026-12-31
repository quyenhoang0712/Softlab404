import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type CSSProperties } from 'react'
import { SHELF_BOOKS, shelfBook, type ShelfBook } from '../../../../config/shelfBooks'
import type { Lang } from '../../../../i18n'
import type { Area } from '../../../../scene/heldObject'
import { INTERACTIVE_REGISTRY } from '../interactions'
import { useVision } from '../VisionContext'
import { PopupPip } from './CornerPip'
import { ModelCredits } from './ModelCredits'
import './bookshelf.css'
import { PopupClose } from './PopupClose'

/** How long a book takes to come off the shelf before it opens, in ms. */
const PULL_MS = 420
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The book in the visitor's hands: on its way off the shelf, then open. */
export interface TakenBook {
  id: string
  open: boolean
  initialDay?: number | null
  requestSeq?: number
}

type BookProps = {
  lang: Lang
  book: ShelfBook
  initialDay?: number | null
  requestSeq?: number
  onClose: () => void
}
let loadedBook: ComponentType<BookProps> | null = null

/**
 * The screen's part while the bookcase is held out of the room: its name with a way back, as the clock's; the books again as
 * buttons, for the keyboard and for screen readers (and for everyone where there is no 3D); and the open book.
 */
export function BookshelfView({ bottom, in3d, near, taken, onNear, onTake, onAside, onClose, onCover }: {
  /** Pixels the HUD takes at the bottom. */
  bottom: number
  in3d: boolean
  /** The book under the pointer, or with the keyboard on it. */
  near: string | null
  taken: TakenBook | null
  onNear: (id: string | null) => void
  onTake: (book: TakenBook | null) => void
  /** Where the bookcase goes to leave room for the open book; null while none is. */
  onAside: (area: Area | null) => void
  onClose: () => void
  onCover: (pixels: number) => void
}) {
  const { lang } = useVision()
  const vi = lang === 'vi'
  const viewRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const creditsRef = useRef<HTMLDialogElement>(null)
  const backToRef = useRef<string | null>(null)
  const aside = useAside()
  // On a narrow screen the credits go under the bar, where there is no room beside it.
  const lift = bottom + (aside.narrow ? 38 : 12)
  const reading = Boolean(taken)

  useLayoutEffect(() => {
    onAside(reading ? aside.area : null)
  }, [reading, aside.area, onAside])
  useLayoutEffect(() => {
    const view = viewRef.current
    if (!view) return
    const measure = () => onCover(view.offsetHeight + lift)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(view)
    return () => {
      observer.disconnect()
      onCover(0)
    }
  }, [lift, onCover])

  // As a dialog does: the keyboard goes to it, and back where it was.
  useEffect(() => {
    const before = document.activeElement
    closeRef.current?.focus({ preventScroll: true })
    return () => {
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [])

  const pulling = taken && !taken.open ? taken : null
  useEffect(() => {
    if (!pulling) return
    const id = window.setTimeout(
      () => onTake({ ...pulling, open: true }),
      still() ? 0 : PULL_MS,
    )
    return () => window.clearTimeout(id)
  }, [pulling, onTake])

  // Put back, the keyboard is on its button again.
  useEffect(() => {
    if (taken) backToRef.current = taken.id
    else if (backToRef.current) {
      viewRef.current?.querySelector<HTMLElement>(`[data-book="${backToRef.current}"]`)?.focus({ preventScroll: true })
      backToRef.current = null
    }
  }, [taken])

  const putBack = useCallback(() => onTake(null), [onTake])
  const open = taken?.open ? shelfBook(taken.id) : undefined
  const pointed = near ? shelfBook(near) : undefined
  return (
    <>
      {/* An open book has PIP reading along: see LessonBook. */}
      {!open && <PopupPip object="bookshelf" lang={lang} />}
      {!reading && <PopupClose ref={closeRef} onClose={onClose} />}
      <section ref={viewRef} className="object-view is-panel is-shelf" style={{ bottom: lift }} aria-labelledby="object-view-title" inert={reading}>
        <header className="popup-strip">
          <div className="popup-tab">
            <h2 id="object-view-title">{INTERACTIVE_REGISTRY.bookshelf.name[lang]}</h2>
          </div>
          <span className={`object-view-hint${pointed ? ' is-part' : ''}`}>
            {pointed ? `${pointed.name} · ${pointed.title[lang]}` : vi ? 'Chọn một cuốn sách' : 'Pick a book'}
          </span>
        </header>
        <ul className={in3d ? 'sr-only' : 'shelf-list'} aria-label={vi ? 'Sách trên kệ' : 'Books on the shelf'}>
          {SHELF_BOOKS.map(book => (
            <li key={book.id}>
              <button
                type="button"
                className="popup-btn"
                data-book={book.id}
                onFocus={() => onNear(book.id)}
                onBlur={() => onNear(null)}
                onClick={() => onTake({ id: book.id, open: false })}
              >
                {vi ? 'Mở sách' : 'Open'} {book.name}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <button type="button" className={`shelf-credits${aside.narrow ? ' is-under' : ''}`} style={{ bottom: aside.narrow ? bottom + 6 : lift }} inert={reading} onClick={() => creditsRef.current?.showModal()}>
        {vi ? 'Ghi công mô hình 3D' : '3D model credits'}
      </button>
      <dialog
        ref={creditsRef}
        className="shelf-card"
        aria-labelledby="shelf-credits-title"
        // Escape closes the card, not the bookcase behind it.
        onKeyDown={e => { if (e.key === 'Escape') e.stopPropagation() }}
        onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close() }}
      >
        <div>
          <h2 id="shelf-credits-title">{vi ? 'Ghi công mô hình 3D' : '3D model credits'}</h2>
          <ModelCredits lang={lang} />
          <button type="button" className="popup-btn" onClick={() => creditsRef.current?.close()}>{vi ? 'Đóng' : 'Close'}</button>
        </div>
      </dialog>
      {open && (
        <Reading
          lang={lang}
          book={open}
          initialDay={taken?.initialDay}
          requestSeq={taken?.requestSeq}
          vars={aside.vars}
          onClose={putBack}
        />
      )}
    </>
  )
}

/** Room for the open book: the bookcase in a column on the left of a wide screen, or above the book on a phone. */
function useAside() {
  const measure = () => {
    const w = window.innerWidth, h = window.innerHeight
    // The bookcase is drawn on the room's canvas, which on a phone starts below the header.
    const canvas = document.querySelector('.scene-viewport')?.getBoundingClientRect()
    const from = Math.max(0, canvas?.top ?? 0), to = Math.min(h, canvas?.bottom ?? h)
    // Beside the book on a wide screen, and on a short one held sideways, where above it would leave the book no height.
    const wide = w >= 1100 || (w > h && h < 560)
    const column = Math.round(Math.min(0.32 * w, 460))
    const strip = Math.round(from) + 124
    const area: Area = wide ? { left: 16, top: from + 8, width: column - 16, height: to - from - 16 } : { left: 12, top: from + 4, width: w - 24, height: 116 }
    return { area, narrow: w <= 700, vars: { '--book-left': wide ? `${column}px` : '0px', '--book-top': wide ? '0px' : `${strip}px` } as CSSProperties }
  }
  const [aside, setAside] = useState(measure)
  useEffect(() => {
    const resize = () => setAside(measure())
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  return aside
}

/** The open book, over everything. Its pages are fetched the first time a book is opened, with all their lessons. */
function Reading({ lang, book, initialDay, requestSeq, vars, onClose }: BookProps & { vars: CSSProperties }) {
  const vi = lang === 'vi'
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [Book, setBook] = useState<ComponentType<BookProps> | null>(() => loadedBook)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])
  useEffect(() => {
    if (Book) return
    let current = true
    import('./LessonBook').then(
      module => {
        loadedBook = module.default
        if (current) setBook(() => module.default)
      },
      () => { if (current) setFailed(true) },
    )
    return () => { current = false }
  }, [Book, attempt])
  return (
    <dialog
      ref={dialogRef}
      className="shelf-reading"
      style={vars}
      aria-label={book.name}
      onCancel={e => {
        // Escape puts the book back; the bookcase stays.
        e.preventDefault()
        onClose()
      }}
    >
      {Book ? <Book key={book.id} lang={lang} book={book} initialDay={initialDay} requestSeq={requestSeq} onClose={onClose} /> : (
        <div className="shelf-wait" role={failed ? 'alert' : 'status'}>
          {failed ? (
            <>
              <p>{vi ? 'Chưa mở được sách. Kiểm tra mạng rồi thử lại nhé.' : 'The book could not be opened. Check the connection and try again.'}</p>
              <div className="popup-row">
                <button type="button" className="popup-btn is-primary" onClick={() => { setFailed(false); setAttempt(n => n + 1) }}>{vi ? 'Thử lại' : 'Try again'}</button>
                <button type="button" className="popup-btn" onClick={onClose}>{vi ? 'Cất sách' : 'Put the book back'}</button>
              </div>
            </>
          ) : <p>{vi ? 'Đang mở sách…' : 'Opening the book…'}</p>}
        </div>
      )}
    </dialog>
  )
}
