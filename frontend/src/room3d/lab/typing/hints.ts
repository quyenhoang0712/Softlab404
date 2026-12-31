/** The lines on show, with where each begins in the text: the one being typed, one before it and one after. */
export function linesAround(text: string, at: number): { line: string; from: number; now: boolean }[] {
  let from = 0
  const lines = text.split('\n').map(line => {
    const start = from
    from += line.length + 1
    return { line, from: start, now: at >= start && at <= start + line.length }
  })
  const here = Math.max(0, lines.findIndex(({ now }) => now))
  const first = Math.max(0, Math.min(here - 1, lines.length - 3))
  return lines.slice(first, first + 3)
}
