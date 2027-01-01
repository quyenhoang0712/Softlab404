import { handFamily, LINE, SIZE } from './paper'

// Where the browser breaks writing into lines. The ink is drawn line by line on the paper while the visitor types in a
// see-through field over it, so both must break alike: the breaks are read off a copy of the field.

/** Where each line of `text` starts, in a field `width` wide. There is always a first line. */
export type LinesOf = (text: string, width: number) => readonly number[]

const KEPT = 400

/** Breaks each paragraph by `measure`, and remembers: only the paragraph being typed is measured again. */
export function createLines(measure: (paragraph: string, width: number) => readonly number[]): LinesOf & { forget: () => void } {
  const known = new Map<string, readonly number[]>()
  const linesOf = (text: string, width: number) => {
    const starts: number[] = []
    let at = 0
    for (const paragraph of text.split('\n')) {
      const key = `${width}|${paragraph}`
      let breaks = known.get(key)
      if (!breaks) {
        breaks = paragraph ? measure(paragraph, width) : [0]
        if (known.size > KEPT) known.clear()
        known.set(key, breaks)
      }
      for (const start of breaks) starts.push(at + start)
      at += paragraph.length + 1
    }
    return starts
  }
  // Once its font is in, everything breaks elsewhere.
  return Object.assign(linesOf, { forget: () => known.clear() })
}

/** As CSS gives it to the fields: notebook.css. */
function copyOfField(): HTMLElement {
  const copy = document.createElement('div')
  copy.setAttribute('aria-hidden', 'true')
  copy.style.cssText = `position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;margin:0;padding:0;border:0;white-space:pre-wrap;overflow-wrap:break-word;word-break:normal;letter-spacing:normal;word-spacing:normal;text-indent:0;text-align:left;text-transform:none;text-rendering:geometricPrecision;font:400 ${SIZE}px/${LINE}px ${handFamily}`
  return copy
}

let copy: HTMLElement | null = null
const range = typeof document === 'undefined' ? null : document.createRange()

/** Asks the browser. A line is found by halves: what comes after a break is never above it. */
function measured(paragraph: string, width: number): readonly number[] {
  if (!copy?.isConnected) document.body.append(copy = copyOfField())
  copy.style.width = `${width}px`
  copy.textContent = paragraph
  const ink = copy.firstChild!
  const count = Math.round(copy.offsetHeight / LINE)
  const top = copy.getBoundingClientRect().top
  const rowOf = (i: number) => {
    range!.setStart(ink, i)
    range!.setEnd(ink, i + 1)
    const rects = range!.getClientRects()
    // A letter of two parts has its box with the first.
    return rects.length ? Math.floor((rects[rects.length - 1].top - top + LINE / 2) / LINE) : -1
  }
  const starts = [0]
  for (let row = 1; row < count; row++) {
    let low = starts[row - 1] + 1, high = paragraph.length
    while (low < high) {
      const middle = (low + high) >> 1
      let probe = middle, at = rowOf(probe)
      while (at < 0 && probe > low) at = rowOf(--probe)
      if (at >= row) high = probe
      else low = middle + 1
    }
    if (low >= paragraph.length) break
    starts.push(low)
  }
  return starts
}

export const linesOf = createLines(measured)

/** The words of each line, without the break that ends it. */
export function cut(text: string, starts: readonly number[]): string[] {
  return starts.map((start, i) => text.slice(start, starts[i + 1] ?? text.length).replace(/\n$/, ''))
}

/** The line the caret is in: at the end of a full line it stands on the next one. */
export function lineAt(starts: readonly number[], caret: number): number {
  let line = 0
  while (line + 1 < starts.length && starts[line + 1] <= caret) line++
  return line
}
