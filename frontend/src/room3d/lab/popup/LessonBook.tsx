import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink, List, Undo2 } from 'lucide-react'
import { type ShelfBook } from '../../../shared/config/shelfBooks'
import type { Lang } from '../../../shared/i18n'
import { clothUrl, drawFront } from '../../scene/props/bookCover'
import { isBookId } from '../../../pip/library/bookCatalog'
import { getBookLessons } from '../../../pip/library/booksData'
import {
  getReadingProgress,
  markLessonCompleted,
  markLessonOpened,
  subscribeReadingProgress,
} from '../../../pip/library/readingProgress'
import { lessonsRead, type LessonPage, type ReadingMoment } from '../../../pip/library/readAlong'
import { type Lesson } from '../../../shared/content/lessons'
import type { Block, Inline } from '../../../shared/content/markdown'
import { ReadingPip } from '../../../pip/ui/ReadingPip'
import './lessonBook.css'

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const numbered = (lang: Lang, book: ShelfBook, lesson: Lesson) => `${book.unit[lang]} ${lesson.day}`

/** The page's size, and its text's: a lesson runs on from page to page as columns of this width. */
interface Layout {
  /** Two pages side by side, or one at a time. */
  spread: boolean
  pageW: number
  pageH: number
  padX: number
  textW: number
  textH: number
}

function layoutFor(w: number, h: number): Layout {
  const spread = w >= 760 && h >= 440
  const spreadH = Math.min(h - 110, 640)
  const pageW = Math.round(spread ? Math.min((w - 72) / 2, spreadH * 0.74, 480) : Math.min(w - 28, 500))
  // One page at a time, it is a page's shape still, with room below for the controls.
  const pageH = Math.round(spread ? spreadH : Math.min(h - 104, pageW * 1.55, 760))
  const padX = Math.round(Math.max(18, pageW * 0.08))
  return { spread, pageW, pageH, padX, textW: pageW - 2 * padX, textH: pageH - 30 - 42 }
}

/** What runs over pages: the title page, the contents, then each day. */
type Flow = { kind: 'title' } | { kind: 'contents' } | { kind: 'lesson'; lesson: Lesson }

type Turn = { from: number; to: number; forward: boolean }

/** A book taken from the shelf: its cover opens, and its pages turn through its lessons. */
export default function LessonBook({
  lang,
  book,
  initialDay,
  requestSeq = 0,
  onClose,
}: {
  lang: Lang
  book: ShelfBook
  /** When opened via 'pip read', jumps directly to this lesson (or contents if null); undefined starts on the cover/title. */
  initialDay?: number | null
  requestSeq?: number
  onClose: () => void
}) {
  const vi = lang === 'vi'
  const lessons = useMemo(() => getBookLessons(book.id), [book.id])
  const flows = useMemo<readonly Flow[]>(
    () => [{ kind: 'title' }, { kind: 'contents' }, ...lessons.map(lesson => ({ kind: 'lesson' as const, lesson }))],
    [lessons],
  )
  const readingProgress = useSyncExternalStore(subscribeReadingProgress, getReadingProgress)
  const bookProgress = isBookId(book.id) ? readingProgress.books[book.id] : null
  const completedDays = useMemo(() => new Set(bookProgress?.completed ?? []), [bookProgress?.completed])
  const bookmarkDay = bookProgress?.lastLesson ?? null
  const bookmarkIndex = useMemo(
    () => (bookmarkDay !== null ? lessons.findIndex(lesson => lesson.day === bookmarkDay) : -1),
    [lessons, bookmarkDay],
  )
  const stageRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight })
  const layout = layoutFor(size.w, size.h)
  const { spread, pageW, padX, textW } = layout
  // Pages of each flow, as laid out; one each until measured.
  const [counts, setCounts] = useState<readonly number[]>(() => flows.map(() => 1))
  const [measured, setMeasured] = useState(false)
  const [at, setAt] = useState(0)
  const [turn, setTurn] = useState<Turn | null>(null)
  const [opened, setOpened] = useState(still)
  const [leaving, setLeaving] = useState(false)
  const focusFlowRef = useRef<number | null>(null)
  const appliedRequestRef = useRef<string | null>(null)
  /** Where the reader went last: the page of its flow, which stays true when the pages are counted anew. */
  const placeRef = useRef<{ flow: number; k: number } | null>(null)
  /** The lesson being read, for PIP reading along; and whether it has seen the book open yet. */
  const readingDayRef = useRef<number | null>(null)
  const greetedRef = useRef(false)
  const [moment, setMoment] = useState<ReadingMoment | null>(null)

  useLayoutEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    // The room the book has: the stage less where the shelf stands beside it.
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }))
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  // Lays each flow out in columns a page wide, and counts them.
  const measure = useCallback(() => {
    const laid = measureRef.current?.children
    if (!laid || laid.length === 0) return
    const step = textW + 2 * padX
    const next = [...laid].map((el, i) => (flows[i].kind === 'title' ? 1 : Math.max(1, Math.round((el.scrollWidth + 2 * padX) / step))))
    setCounts(now => (now.length === next.length && now.every((n, i) => n === next[i]) ? now : next))
    setMeasured(true)
  }, [flows, padX, textW])
  useLayoutEffect(measure, [measure, layout.textH, lang])
  useEffect(() => {
    let current = true
    void document.fonts?.ready.then(() => { if (current) measure() })
    return () => { current = false }
  }, [measure])

  const pages = useMemo(() => flows.flatMap((_, flow) => Array.from({ length: counts[flow] ?? 1 }, (__, k) => ({ flow, k }))), [flows, counts])
  const firstPage = useMemo(() => {
    const first: number[] = []
    let n = 0
    for (const count of counts) {
      first.push(n)
      n += count
    }
    return first
  }, [counts])
  const last = pages.length - 1
  // A spread starts on an even page; one page at a time, on any.
  const startOf = useCallback((page: number) => {
    const p = Math.max(0, Math.min(page, last))
    return spread ? p - (p % 2) : p
  }, [last, spread])
  const shown = startOf(at)

  // Counted anew (its fonts came in, the window changed size), the book stays at the same place in the same lesson.
  useEffect(() => {
    const place = placeRef.current
    if (!place) return
    setTurn(null)
    setAt((firstPage[place.flow] ?? 0) + Math.min(place.k, (counts[place.flow] ?? 1) - 1))
  }, [firstPage, counts])

  // Jump once to the requested lesson (or contents) after page counts are measured, e.g. from 'pip read python 4'.
  useEffect(() => {
    if (!measured || initialDay === undefined) return
    const reqKey = `${book.id}:${initialDay}:${requestSeq}`
    if (appliedRequestRef.current === reqKey) return
    appliedRequestRef.current = reqKey
    if (initialDay === null) {
      placeRef.current = { flow: 1, k: 0 }
      setTurn(null)
      setAt(startOf(firstPage[1] ?? 0))
      return
    }
    const idx = lessons.findIndex(lesson => lesson.day === initialDay)
    if (idx === -1) return
    const targetFlow = idx + 2
    focusFlowRef.current = targetFlow
    placeRef.current = { flow: targetFlow, k: 0 }
    setTurn(null)
    setAt(startOf(firstPage[targetFlow] ?? 0))
  }, [measured, book.id, initialDay, requestSeq, lessons, firstPage, startOf])

  // Record bookmark and finished lessons whenever the reader lands on a measured lesson page.
  useEffect(() => {
    if (!measured || turn || !isBookId(book.id)) return
    const open = (spread ? [shown, shown + 1] : [shown]).flatMap((index): LessonPage[] => {
      const slot = pages[index]
      const item = slot && flows[slot.flow]
      return item?.kind === 'lesson' ? [{ day: item.lesson.day, k: slot.k, of: counts[slot.flow] ?? 1 }] : []
    })
    const id = book.id
    const before = getReadingProgress().books[id]
    // Begun in this sitting or the last: a lesson opened months ago and skipped past is not finished by its last page.
    const { opened: begun, finished } = lessonsRead(open, new Set(before.lastLesson === null ? [] : [before.lastLesson]))
    for (const day of begun) markLessonOpened(id, day)
    const newly = finished.filter(day => !before.completed.includes(day))
    for (const day of finished) markLessonCompleted(id, day)
    // The bookmark goes to what is being read, not to what has just ended.
    const now = begun.at(-1)
    if (now !== undefined) markLessonOpened(id, now)
    if (newly.length) setMoment({ kind: 'finished' })
    else if (now !== undefined && now !== readingDayRef.current) setMoment({ kind: 'lesson', book: id, day: now })
    else if (now === undefined && readingDayRef.current === null && before.lastLesson !== null && !greetedRef.current) {
      const lesson = lessons.find(l => l.day === before.lastLesson)
      if (lesson) setMoment({ kind: 'open', bookmark: numbered(lang, book, lesson).toLowerCase() })
    }
    greetedRef.current = true
    if (now !== undefined) readingDayRef.current = now
  }, [measured, turn, book, lang, lessons, spread, shown, pages, flows, counts])

  const go = useCallback((page: number) => {
    const to = startOf(page)
    if (turn) return
    placeRef.current = pages[page] ?? null
    if (to === shown) return
    if (still()) setAt(to)
    else setTurn({ from: shown, to, forward: to > shown })
  }, [pages, shown, startOf, turn])
  const finishTurn = useCallback(() => {
    if (!turn) return
    setAt(turn.to)
    setTurn(null)
  }, [turn])
  // Should the page's animation not end (a hidden tab), the turn still does.
  useEffect(() => {
    if (!turn) return
    const id = window.setTimeout(finishTurn, 1400)
    return () => window.clearTimeout(id)
  }, [turn, finishTurn])

  const step = spread ? 2 : 1
  const canBack = shown > 0
  const canOn = shown + step <= last
  const back = useCallback(() => { if (canBack) go(shown - step) }, [canBack, go, shown, step])
  const on = useCallback(() => { if (canOn) go(shown + step) }, [canOn, go, shown, step])

  const leave = useCallback(() => {
    if (still()) onClose()
    else setLeaving(true)
  }, [onClose])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') on()
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') back()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [back, on])

  // After a jump from the contents, the keyboard goes to the lesson's title.
  useEffect(() => {
    const flow = focusFlowRef.current
    if (flow === null || turn) return
    focusFlowRef.current = null
    const titles = stageRef.current?.querySelectorAll<HTMLElement>(`.book-page:not(.is-copy) [data-flow-title="${flow}"]`) ?? []
    ;[...titles].find(title => !title.closest('[inert]'))?.focus({ preventScroll: true })
  }, [shown, turn])

  // A page holds all its flow, moved along to show its own column of it: what lies in the other columns is out of
  // sight, so it is out of reach too, of the keyboard and of screen readers.
  useLayoutEffect(() => {
    const step = textW + 2 * padX
    stageRef.current?.querySelectorAll<HTMLElement>('.book-page:not(.is-copy) .book-flow[data-k]').forEach(flow => {
      const k = Number(flow.dataset.k)
      flow.querySelectorAll<HTMLElement>(':scope > * > :not(ol), :scope > * > ol > li').forEach(block => {
        const away = Math.floor((block.offsetLeft + 2) / step) !== k
        block.inert = away
        if (away) block.setAttribute('aria-hidden', 'true')
        else block.removeAttribute('aria-hidden')
      })
    })
  })

  const swipeRef = useRef<{ x: number; y: number } | null>(null)

  const content = (flow: number, live: boolean): ReactNode => {
    const item = flows[flow]
    if (item.kind === 'title') {
      return (
        <div className="book-title-page">
          <span className="book-title-name">{book.name}</span>
          <span className="book-title-rule" />
          <p>{lessons.length ? `${lessons.length} ${book.about[lang]}` : vi ? 'Cuốn sách này đang được viết.' : 'This book is still being written.'}</p>
          {lessons.length > 0 && <p className="book-title-turn">{vi ? 'Lật trang để bắt đầu' : 'Turn the page to begin'}</p>}
        </div>
      )
    }
    if (item.kind === 'contents') {
      const bookmarkedLesson = bookmarkIndex >= 0 ? lessons[bookmarkIndex] : null
      return (
        <div className="book-contents">
          <div className="book-contents-head">
            <h2 data-flow-title={flow} tabIndex={-1}>{vi ? 'Mục lục' : 'Contents'}</h2>
            {bookmarkedLesson && (
              <button
                type="button"
                className="book-continue"
                tabIndex={live ? undefined : -1}
                onClick={() => {
                  focusFlowRef.current = bookmarkIndex + 2
                  go(firstPage[bookmarkIndex + 2])
                }}
              >
                {vi
                  ? `Đọc tiếp ${numbered(lang, book, bookmarkedLesson)}`
                  : `Continue with ${numbered(lang, book, bookmarkedLesson)}`}
              </button>
            )}
          </div>
          {lessons.length === 0 ? (
            <p className="book-empty">{vi ? 'Từng bài sẽ có ở đây ngay khi viết xong.' : 'Each lesson will be here as soon as it is done.'}</p>
          ) : (
            <ol>
              {lessons.map((lesson, i) => {
                const done = completedDays.has(lesson.day)
                return (
                  <li key={lesson.day}>
                    <button
                      type="button"
                      className={done ? 'is-done' : undefined}
                      tabIndex={live ? undefined : -1}
                      onClick={() => {
                        focusFlowRef.current = i + 2
                        go(firstPage[i + 2])
                      }}
                    >
                      <span className="book-contents-day">
                        {numbered(lang, book, lesson)}
                        {done && <span className="book-contents-done" aria-label={vi ? 'Đã đọc xong' : 'Finished'}> ✓</span>}
                      </span>
                      <span className="book-contents-title">{lesson.title || numbered(lang, book, lesson)}</span>
                      <span className="book-contents-page">{firstPage[i + 2] + 1}</span>
                    </button>
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      )
    }
    const { lesson } = item
    return (
      <article className="book-lesson">
        <header>
          <span className="book-day">{numbered(lang, book, lesson)}</span>
          <h2 data-flow-title={flow} tabIndex={-1}>{lesson.title || numbered(lang, book, lesson)}</h2>
          {lesson.source && (
            <a className="book-source" href={lesson.source} target="_blank" rel="noopener noreferrer" tabIndex={live ? undefined : -1}>
              {vi ? 'Nguồn' : 'Source'}
              <ExternalLink size={12} aria-hidden="true" />
            </a>
          )}
        </header>
        {renderBlocks(lesson.blocks)}
      </article>
    )
  }

  /** Page `index` of the book: a page's width of its flow, or blank paper past the end. */
  const page = (index: number, side: 'left' | 'right' | 'single', copy = false) => {
    const slot = pages[index]
    const live = !copy
    return (
      <div className={`book-page is-${side}${copy ? ' is-copy' : ''}`} aria-hidden={copy || undefined} inert={copy || undefined}>
        {slot && (
          <>
            <div className="book-page-clip">
              <div
                className={`book-flow${flows[slot.flow].kind === 'title' ? ' is-title' : ''}`}
                data-k={flows[slot.flow].kind === 'title' ? undefined : slot.k}
                style={{ transform: `translateX(${-slot.k * (textW + 2 * padX)}px)` }}
              >
                {content(slot.flow, live)}
              </div>
            </div>
            <span className="book-page-number">{index + 1}</span>
          </>
        )}
      </div>
    )
  }

  // What lies open while a page turns, and the leaf that turns.
  let under: ReactNode
  let leaf: ReactNode = null
  if (turn && spread) {
    const { from, to, forward } = turn
    under = forward ? <>{page(from, 'left')}{page(to + 1, 'right')}</> : <>{page(to, 'left')}{page(from + 1, 'right')}</>
    leaf = (
      <div className={`book-leaf ${forward ? 'is-forward' : 'is-back'}`} onAnimationEnd={finishTurn} aria-hidden="true">
        <div className="book-leaf-face">{page(forward ? from + 1 : from, forward ? 'right' : 'left', true)}</div>
        <div className="book-leaf-face is-back">{page(forward ? to : to + 1, forward ? 'left' : 'right', true)}</div>
      </div>
    )
  } else if (turn) {
    const { from, to, forward } = turn
    under = page(forward ? to : from, 'single')
    leaf = (
      <div className={`book-leaf is-single ${forward ? 'is-forward' : 'is-back'}`} onAnimationEnd={finishTurn} aria-hidden="true">
        <div className="book-leaf-face">{page(forward ? from : to, 'single', true)}</div>
        <div className="book-leaf-face is-back"><div className="book-page is-single is-copy" /></div>
      </div>
    )
  } else {
    under = spread ? <>{page(shown, 'left')}{page(shown + 1, 'right')}</> : page(shown, 'single')
  }

  const vars = { '--pw': `${pageW}px`, '--ph': `${layout.pageH}px`, '--px': `${padX}px`, '--tw': `${textW}px`, '--th': `${layout.textH}px`, '--cover': book.color, '--cloth': `url(${clothUrl(book)})` } as CSSProperties
  const here = spread && shown + 1 <= last ? `${shown + 1}–${shown + 2}` : `${shown + 1}`
  return (
    <>
    <div
      ref={stageRef}
      className={`book-stage${leaving ? ' is-leaving' : ''}`}
      style={vars}
      onAnimationEnd={e => { if (leaving && e.target === e.currentTarget) onClose() }}
    >
      <div
        className={`book3d${spread ? ' is-spread' : ' is-single'}${opened ? ' is-open' : ''}`}
        role="region"
        aria-roledescription={vi ? 'sách' : 'book'}
        aria-label={book.name}
        onPointerDown={e => { swipeRef.current = { x: e.clientX, y: e.clientY } }}
        onPointerUp={e => {
          const from = swipeRef.current
          swipeRef.current = null
          if (!from || e.pointerType === 'mouse') return
          const dx = e.clientX - from.x
          if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(e.clientY - from.y)) {
            if (dx < 0) on()
            else back()
          }
        }}
      >
        <div className="book-board" />
        {under}
        {leaf}
        {!opened && (
          <div className="book-cover" onAnimationEnd={() => setOpened(true)} aria-hidden="true">
            <div className="book-cover-front"><FrontBoard book={book} lang={lang} w={pageW + 11} h={layout.pageH + 18} /></div>
            <div className="book-cover-back">{spread && page(shown, 'left', true)}</div>
          </div>
        )}
        {opened && !turn && canOn && (
          <button type="button" className="book-corner is-on" onClick={on} tabIndex={-1} aria-hidden="true" />
        )}
        {opened && !turn && canBack && spread && (
          <button type="button" className="book-corner is-back" onClick={back} tabIndex={-1} aria-hidden="true" />
        )}
      </div>

      <nav className="book-controls" aria-label={vi ? 'Lật trang' : 'Turn the pages'}>
        <button type="button" className="popup-btn" onClick={leave} aria-label={vi ? 'Cất sách' : 'Put the book back'}>
          <Undo2 size={14} aria-hidden="true" />
          <span className="book-label">{vi ? 'Cất sách' : 'Put the book back'}</span>
        </button>
        <span className="book-turns">
          <button type="button" className="popup-btn is-icon" onClick={back} disabled={!canBack} aria-label={vi ? 'Trang trước' : 'Previous page'}>
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <span className="book-where" role="status">{vi ? `Trang ${here} / ${pages.length}` : `Page ${here} of ${pages.length}`}</span>
          <button type="button" className="popup-btn is-icon" onClick={on} disabled={!canOn} aria-label={vi ? 'Trang sau' : 'Next page'}>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </span>
        <button type="button" className="popup-btn" onClick={() => go(firstPage[1])} disabled={shown === startOf(firstPage[1])} aria-label={vi ? 'Mục lục' : 'Contents'}>
          <List size={14} aria-hidden="true" />
          <span className="book-label">{vi ? 'Mục lục' : 'Contents'}</span>
        </button>
      </nav>

      {/* Every flow laid out once, out of sight, to count its pages. */}
      <div ref={measureRef} className="book-measure" aria-hidden="true" inert>
        {flows.map((item, flow) => <div key={flow} className={`book-flow${item.kind === 'title' ? ' is-title' : ''}`}>{content(flow, false)}</div>)}
      </div>
    </div>
    {/* Not on the stage: it stays put while the book comes and goes. */}
    <ReadingPip lang={lang} moment={moment} page={shown} />
    </>
  )
}

/** The board as it stands on the shelf: `w` by `h` px of the screen. */
function FrontBoard({ book, lang, w, h }: { book: ShelfBook; lang: Lang; w: number; h: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    const sharp = Math.min(2, window.devicePixelRatio || 1)
    if (canvas) drawFront(canvas, Math.round(w * sharp), Math.round(h * sharp), book, lang)
  }, [book, lang, w, h])
  return <canvas ref={ref} />
}

function renderBlocks(blocks: readonly Block[]): ReactNode {
  return blocks.map((block, key) => <Fragment key={key}>{renderBlock(block)}</Fragment>)
}

/** The page's own headings are the popup's (h1) and the day's (h2), so the lesson's start at h3. */
function renderBlock(block: Block): ReactNode {
  switch (block.type) {
    case 'heading': {
      const Heading = (['h3', 'h3', 'h4', 'h5', 'h6', 'h6'] as const)[block.level - 1]
      return <Heading>{renderInline(block.text)}</Heading>
    }
    case 'paragraph':
      return <p>{renderInline(block.text)}</p>
    case 'list': {
      // An item's first paragraph goes in without its own <p>, so lists stay close.
      const items = block.items.map((item, key) => {
        const [first, ...rest] = item
        return <li key={key}>{first?.type === 'paragraph' ? <>{renderInline(first.text)}{renderBlocks(rest)}</> : renderBlocks(item)}</li>
      })
      return block.ordered ? <ol start={block.start === 1 ? undefined : block.start}>{items}</ol> : <ul>{items}</ul>
    }
    case 'quote':
      return <blockquote>{renderBlocks(block.blocks)}</blockquote>
    case 'code':
      return <pre data-lang={block.lang || undefined}><code>{block.code}</code></pre>
    case 'rule':
      return <hr />
    case 'table':
      return (
        <div className="book-table">
          <table>
            <thead>
              <tr>{block.head.map((cell, k) => <th key={k} style={{ textAlign: block.align[k] ?? undefined }}>{renderInline(cell)}</th>)}</tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>{row.map((cell, k) => <td key={k} style={{ textAlign: block.align[k] ?? undefined }}>{renderInline(cell)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )
  }
}

function renderInline(list: readonly Inline[]): ReactNode {
  return list.map((piece, key) => {
    switch (piece.t) {
      case 'text': return piece.v
      case 'code': return <code key={key}>{piece.v}</code>
      case 'strong': return <strong key={key}>{renderInline(piece.c)}</strong>
      case 'em': return <em key={key}>{renderInline(piece.c)}</em>
      case 'del': return <del key={key}>{renderInline(piece.c)}</del>
      case 'link': return <a key={key} href={piece.href} target="_blank" rel="noopener noreferrer">{renderInline(piece.c)}</a>
      case 'br': return <br key={key} />
    }
  })
}
