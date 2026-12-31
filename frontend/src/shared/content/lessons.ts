import { parseMarkdown, plainText, safeHref, type Block } from './markdown'

/** One lesson of a book, from `src/shared/content/ai20k/day-NN.md` or `src/shared/content/python/lesson-NN.md`. */
export interface Lesson {
  /** Its number in the book. */
  day: number
  /** Empty if the file gives none: the page names it by its day. */
  title: string
  /** Where the day was first taught; absent if the file names none that may be followed. */
  source?: string
  blocks: Block[]
}

/** `key: value` lines between two `---`, at the top of the file; values may be quoted. */
function frontmatter(raw: string): { fields: Record<string, string>; body: string } {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const m = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(text)
  if (!m) return { fields: {}, body: text }
  const fields: Record<string, string> = {}
  for (const line of m[1].split('\n')) {
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*?)\s*$/.exec(line)
    if (!kv) continue
    let value = kv[2]
    const quoted = /^"((?:[^"\\]|\\.)*)"$|^'((?:[^']|'')*)'$/.exec(value)
    if (quoted) value = quoted[1] !== undefined ? quoted[1].replace(/\\(.)/g, '$1') : quoted[2].replace(/''/g, "'")
    else value = value.replace(/\s+#.*$/, '')
    fields[kv[1].toLowerCase()] = value
  }
  return { fields, body: text.slice(m[0].length) }
}

/** A lesson from its file's path and text; null if no day can be told from either. */
export function parseLesson(path: string, raw: string): Lesson | null {
  const { fields, body } = frontmatter(raw)
  const fromName = /(?:day|lesson)-0*(\d+)\.md$/i.exec(path)?.[1]
  const day = Number(fields.day || fromName)
  if (!Number.isInteger(day) || day < 0) return null
  const blocks = parseMarkdown(body)
  // A heading on top is the title again, which the page shows already; or the title, if the file gives none above.
  const top = blocks[0]?.type === 'heading' && blocks[0].level === 1 ? blocks.shift() : undefined
  const title = fields.title?.trim() || (top?.type === 'heading' ? plainText(top.text).trim() : '')
  const source = fields.source ? safeHref(fields.source) ?? undefined : undefined
  return { day, title, source, blocks }
}

/** The book's lessons in order of their days; of two for the same day, the first file's. */
export function lessonsOf(files: Record<string, string>): Lesson[] {
  const byDay = new Map<number, Lesson>()
  for (const path of Object.keys(files).sort()) {
    const lesson = parseLesson(path, files[path])
    if (lesson && !byDay.has(lesson.day)) byDay.set(lesson.day, lesson)
  }
  return [...byDay.values()].sort((a, b) => a.day - b.day)
}
