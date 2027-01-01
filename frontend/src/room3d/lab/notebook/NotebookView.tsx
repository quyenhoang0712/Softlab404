import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { PopupPip } from '../../../pip/ui/CornerPip'
import { INTERACTIVE_REGISTRY } from '../interactions'
import { PopupClose } from '../popup/PopupClose'
import { useVision } from '../VisionContext'
import { closeBook, getBook, openBook, setBook, SIDES, watchBook, type NotebookId, type PageInk, type Sheet, type Side } from './book'
import { GuestBook } from './GuestBook'
import { linesOf } from './lines'
import { corner, cornerSpot, footLink, FOOT_SPOT, PAGE, paper, type Spot } from './paper'
import { StudyBook } from './StudyBook'
import '@fontsource-variable/playpen-sans'
import './notebook.css'

/** A notebook taken out of the room: its 3D is scene/props/notebook, what is written on it is here. */
export function NotebookView({ object, in3d, atToday, onClose }: { object: NotebookId; in3d: boolean; atToday: boolean; onClose: () => void }) {
  return object === 'notebook' ? <StudyBook in3d={in3d} atToday={atToday} onClose={onClose} /> : <GuestBook in3d={in3d} onClose={onClose} />
}

/** Redrawn whenever more of the handwriting font has come: until then lines break elsewhere. */
export function useHand(): number {
  const [came, setCame] = useState(0)
  useEffect(() => {
    const more = () => {
      linesOf.forget()
      setCame(n => n + 1)
    }
    document.fonts.addEventListener('loadingdone', more)
    return () => document.fonts.removeEventListener('loadingdone', more)
  }, [])
  return came
}

const sheetsNow = () => getBook().sheets
const matrix = (sheet: Sheet, { left, top }: { left: number; top: number }) => {
  const [a, b, c, d, e, f] = sheet
  return `matrix(${a},${b},${c},${d},${e - left},${f - top})`
}
const place = ({ x, y, width, height }: Spot): CSSProperties => ({ left: x, top: y, width, height })

/** What lies over the paper, exactly as the paper does: in page units, on the left page or the right one. */
export type Layer = (props: { side: Side; children: ReactNode }) => ReactNode

export interface FootLink { text: string; spread: number }

/**
 * The open book: its pages are painted by `ink`, and `children` lays the fields and buttons over them. Leaves are turned
 * at the corners of the pages, with Page Up and Page Down, or with the arrow keys when nothing is being written.
 */
export function BookFrame({ object, in3d, spread, spreads, ink, foot, write, onTurn, onClose, children }: {
  object: NotebookId
  in3d: boolean
  spread: number
  spreads: number
  /** What is written on a page; the paper under it and the corners are drawn here. */
  ink: (spread: number, side: Side) => PageInk
  /** Words at the foot of a page that lead to another. */
  foot?: (spread: number, side: Side) => FootLink | null
  /** Of the fields to write in (data-write), the one to go to first. */
  write?: string
  onTurn: (spread: number) => void
  onClose: () => void
  children: (layer: Layer) => ReactNode
}) {
  const { lang } = useVision()
  const vi = lang === 'vi'
  const came = useHand()
  const rootRef = useRef<HTMLDivElement>(null)
  const sheets = useSyncExternalStore(watchBook, sheetsNow)
  /** Where they lay last: what is being written in keeps the keyboard while a leaf turns. */
  const lastRef = useRef(sheets)
  if (sheets) lastRef.current = sheets
  const lie = lastRef.current
  const [origin, setOrigin] = useState({ left: 0, top: 0 })

  const turns = useCallback((at: number, side: Side) => side === 'left' ? at > 0 : at + 1 < spreads, [spreads])
  const page = (at: number, side: Side): PageInk => {
    const { key, paint } = ink(at, side)
    const turning = turns(at, side), link = foot?.(at, side)
    return {
      key: `${lang}|${came}|${side}|${turning}|${link?.text ?? ''}|${key}`,
      paint: ctx => {
        paper(ctx, side)
        paint(ctx)
        if (link) footLink(ctx, link.text)
        if (turning) corner(ctx, side)
      },
    }
  }

  useLayoutEffect(() => {
    openBook()
    return closeBook
  }, [])
  useLayoutEffect(() => setBook({ spread, spreads, ink: page }))
  useLayoutEffect(() => {
    const { left, top } = rootRef.current!.getBoundingClientRect()
    setOrigin(now => now.left === left && now.top === top ? now : { left, top })
  }, [sheets])

  // As a dialog does: the keyboard goes to it, and back where it was.
  useEffect(() => {
    const before = document.activeElement
    return () => { if (before instanceof HTMLElement) before.focus({ preventScroll: true }) }
  }, [])
  // On the pages turned to, where there is something to write in (data-write), the caret is there already.
  const turnedRef = useRef(-1)
  useEffect(() => {
    const root = rootRef.current!
    const on = document.activeElement
    const turned = turnedRef.current !== spread
    turnedRef.current = spread
    // Or the field it was in went with its page.
    if (on instanceof HTMLTextAreaElement && root.contains(on) || !turned && on !== document.body) return
    const field = (write && root.querySelector<HTMLTextAreaElement>(`[data-write="${write}"]`)) || root.querySelector<HTMLTextAreaElement>('[data-write]')
    if (!field) return root.focus({ preventScroll: true })
    field.focus({ preventScroll: true })
    field.setSelectionRange(field.value.length, field.value.length)
  })

  const turn = (by: number) => {
    const to = spread + by
    if (to < 0 || to >= spreads) return
    // What was being written in goes out of sight.
    if (document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur()
    onTurn(to)
  }

  const layer: Layer = ({ side, children: on }) => (
    <div className="notebook-page" style={{ width: PAGE.width, height: PAGE.height, transform: lie ? matrix(lie[side], origin) : undefined }}>{on}</div>
  )
  return (
    <div
      ref={rootRef}
      className={`notebook${sheets ? '' : ' is-moving'}`}
      style={lie ? { '--book-left': `${Math.round(lie.left[4] - origin.left)}px` } as CSSProperties : undefined}
      role="group"
      aria-label={INTERACTIVE_REGISTRY[object].name[lang]}
      tabIndex={-1}
      onKeyDown={event => {
        const { key, nativeEvent } = event
        // Escape in the middle of a word belongs to Unikey and the like; the other keys to what is written.
        if (key !== 'Escape' || nativeEvent.isComposing) event.stopPropagation()
        if (nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
        const writing = event.target instanceof HTMLTextAreaElement
        const by = key === 'PageDown' || (!writing && key === 'ArrowRight') ? 1 : key === 'PageUp' || (!writing && key === 'ArrowLeft') ? -1 : 0
        if (!by) return
        event.preventDefault()
        turn(by)
      }}
    >
      <PopupPip object={object} lang={lang} above />
      <PopupClose onClose={onClose} />
      {!in3d && <FlatPages spread={spread} page={page} />}
      {children(layer)}
      {SIDES.map(side => {
        const link = foot?.(spread, side)
        return (
          <div key={side}>
            {layer({
              side,
              children: (
                <>
                  {link && <button type="button" className="notebook-press" style={place(FOOT_SPOT)} onClick={() => turn(link.spread - spread)}>{link.text}</button>}
                  {turns(spread, side) && (
                    <button type="button" className="notebook-press is-corner" style={place(cornerSpot(side))} onClick={() => turn(side === 'left' ? -1 : 1)}>
                      {side === 'left' ? (vi ? 'Trang trước' : 'Previous page') : (vi ? 'Trang sau' : 'Next page')}
                    </button>
                  )}
                </>
              ),
            })}
          </div>
        )
      })}
    </div>
  )
}

/** Where there is no 3D the same pages lie flat on the screen. */
function FlatPages({ spread, page }: { spread: number; page: (spread: number, side: Side) => PageInk }) {
  const areaRef = useRef<HTMLDivElement>(null)
  const canvases = useRef<Partial<Record<Side, HTMLCanvasElement | null>>>({})
  const [scale, setScale] = useState(0)
  useLayoutEffect(() => {
    const area = areaRef.current!
    const measure = () => {
      const { left, top, width, height } = area.getBoundingClientRect()
      const fits = Math.min(width / (2 * PAGE.width), height / PAGE.height)
      const x = left + width / 2, y = top + (height - fits * PAGE.height) / 2
      setBook({ sheets: { left: [fits, 0, 0, fits, x - fits * PAGE.width, y], right: [fits, 0, 0, fits, x, y] } })
      setScale(fits)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(area)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    for (const side of SIDES) {
      const canvas = canvases.current[side]
      if (!canvas || !scale) continue
      const sharp = scale * Math.min(3, window.devicePixelRatio || 1)
      canvas.width = Math.round(PAGE.width * sharp)
      canvas.height = Math.round(PAGE.height * sharp)
      const ctx = canvas.getContext('2d')
      if (!ctx) continue
      ctx.setTransform(sharp, 0, 0, sharp, 0, 0)
      page(spread, side).paint(ctx)
    }
  })
  return (
    <div ref={areaRef} className="notebook-flat" aria-hidden="true">
      {SIDES.map(side => <canvas key={side} ref={canvas => { canvases.current[side] = canvas }} style={{ width: PAGE.width * scale, height: PAGE.height * scale }} />)}
    </div>
  )
}
