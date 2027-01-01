import type { InteractiveId } from '../interactions'

// A notebook held out of the room. What is written on it (NotebookView) is given here as pages to paint; its 3D
// (scene/props/notebook) paints them on the paper, turns them, and tells where on the screen each page lies.

/** The two notebooks. */
export type NotebookId = Extract<InteractiveId, 'notebook' | 'bench-notebook'>
export const isNotebook = (id: InteractiveId): id is NotebookId => id === 'notebook' || id === 'bench-notebook'

export type Side = 'left' | 'right'
export const SIDES = ['left', 'right'] as const
export type Ctx = CanvasRenderingContext2D

/** A page as it is now: painted again only when `key` changes. In page units (paper.ts). */
export interface PageInk {
  key: string
  paint: (ctx: Ctx) => void
}

/** What takes a page's own units to the window's pixels, as CSS matrix() has it: the book is seen without perspective. */
export type Sheet = readonly [a: number, b: number, c: number, d: number, e: number, f: number]

export interface BookState {
  /** The two pages it is to be open at, counted from 0. Changed, it turns a leaf to them. */
  spread: number
  /** How many pairs of pages it has. */
  spreads: number
  ink: (spread: number, side: Side) => PageInk
  /** Where the pages lie once the book is open and still; null while anything moves. */
  sheets: Readonly<Record<Side, Sheet>> | null
}

const BLANK: PageInk = { key: '', paint: () => {} }
const CLOSED: BookState = { spread: 0, spreads: 1, ink: () => BLANK, sheets: null }

let current = CLOSED
const listeners = new Set<() => void>()

export const getBook = (): BookState => current

export function setBook(patch: Partial<BookState>): void {
  current = { ...current, ...patch }
  for (const listener of [...listeners]) listener()
}

/** For the next one to open: at its first pages. What was written on this one stays on its paper as it closes. */
export const closeBook = (): void => setBook({ sheets: null })
export const openBook = (): void => setBook(CLOSED)

export function watchBook(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const sameSheets = (a: BookState['sheets'], b: BookState['sheets']): boolean =>
  a === b || Boolean(a && b && SIDES.every(side => a[side].every((n, i) => Math.abs(n - b[side][i]) < 0.01)))
