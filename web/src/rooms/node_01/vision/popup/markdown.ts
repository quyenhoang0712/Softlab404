/**
 * Enough Markdown for a lesson, read into plain data that the page draws as React elements: no HTML from the text is ever
 * put into the page. Headings, paragraphs, lists (nested by indent), quotes, code, rules and tables; inside them bold, italic,
 * struck-through, code and links. A link goes out only to http(s) or mailto; an image shows as a link to it (the page may
 * show no pictures from elsewhere).
 */

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'code'; v: string }
  | { t: 'strong' | 'em' | 'del'; c: Inline[] }
  | { t: 'link'; href: string; c: Inline[] }
  | { t: 'br' }

export type Align = 'left' | 'center' | 'right' | null

export type Block =
  | { type: 'heading'; level: number; text: Inline[] }
  | { type: 'paragraph'; text: Inline[] }
  | { type: 'list'; ordered: boolean; start: number; items: Block[][] }
  | { type: 'quote'; blocks: Block[] }
  | { type: 'code'; lang: string; code: string }
  | { type: 'rule' }
  | { type: 'table'; align: Align[]; head: Inline[][]; rows: Inline[][][] }

/** A link that may be followed from the page, or null. */
export function safeHref(href: string): string | null {
  const url = href.trim()
  return /^(?:https?:\/\/|mailto:)/i.test(url) ? url : null
}

const BULLET = /^( *)([-*+]|\d{1,9}[.)])[ \t]+(.*)$/
const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+-]*)/
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/
const QUOTE = /^ {0,3}> ?(.*)$/
const TABLE_RULE = /^ *\|? *:?-+:? *(?:\| *:?-+:? *)*\|? *$/

const indentOf = (line: string) => line.length - line.trimStart().length
const blank = (line: string) => line.trim() === ''

function cells(line: string): string[] {
  let row = line.trim()
  if (row.startsWith('|')) row = row.slice(1)
  if (row.endsWith('|') && !row.endsWith('\\|')) row = row.slice(0, -1)
  const out: string[] = []
  let cell = ''
  let inCode = false
  for (let i = 0; i < row.length; i++) {
    const ch = row[i]
    if (ch === '\\' && row[i + 1] === '|') {
      cell += '|'
      i++
    } else if (ch === '`') {
      inCode = !inCode
      cell += ch
    } else if (ch === '|' && !inCode) {
      out.push(cell.trim())
      cell = ''
    } else cell += ch
  }
  out.push(cell.trim())
  return out
}

/** Whether `line` would start some block other than a paragraph, and so ends the paragraph before it. */
function startsBlock(line: string, next: string | undefined): boolean {
  return HEADING.test(line) || FENCE.test(line) || RULE.test(line) || QUOTE.test(line) || BULLET.test(line)
    || (line.includes('|') && next !== undefined && TABLE_RULE.test(next) && next.includes('-'))
}

export function parseMarkdown(source: string): Block[] {
  return blocks(source.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n'))
}

function blocks(lines: string[]): Block[] {
  const out: Block[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (blank(line)) {
      i++
      continue
    }
    const fence = FENCE.exec(line)
    if (fence) {
      const close = new RegExp(`^ {0,3}${fence[1][0] === '`' ? '`' : '~'}{${fence[1].length},}\\s*$`)
      const code: string[] = []
      i++
      while (i < lines.length && !close.test(lines[i])) code.push(lines[i++])
      i++
      out.push({ type: 'code', lang: fence[2], code: code.join('\n') })
      continue
    }
    const heading = HEADING.exec(line)
    if (heading) {
      out.push({ type: 'heading', level: heading[1].length, text: inline(heading[2]) })
      i++
      continue
    }
    if (RULE.test(line)) {
      out.push({ type: 'rule' })
      i++
      continue
    }
    if (QUOTE.test(line)) {
      const quoted: string[] = []
      while (i < lines.length && !blank(lines[i])) {
        const m = QUOTE.exec(lines[i])
        quoted.push(m ? m[1] : lines[i])
        i++
      }
      out.push({ type: 'quote', blocks: blocks(quoted) })
      continue
    }
    const next = lines[i + 1]
    if (line.includes('|') && next !== undefined && TABLE_RULE.test(next) && next.includes('-')) {
      const head = cells(line)
      const align: Align[] = cells(next).map(c => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : null))
      const rows: Inline[][][] = []
      i += 2
      while (i < lines.length && !blank(lines[i]) && lines[i].includes('|')) {
        const row = cells(lines[i++])
        rows.push(head.map((_, k) => inline(row[k] ?? '')))
      }
      out.push({ type: 'table', align: head.map((_, k) => align[k] ?? null), head: head.map(c => inline(c)), rows })
      continue
    }
    const bullet = BULLET.exec(line)
    if (bullet) {
      const base = bullet[1].length
      const ordered = /\d/.test(bullet[2])
      const items: Block[][] = []
      while (i < lines.length) {
        const m = BULLET.exec(lines[i])
        if (!m || m[1].length !== base || /\d/.test(m[2]) !== ordered) break
        // The item's own lines: its first, and after it whatever is indented past its bullet (blank lines too, if more follows).
        const contentIndent = base + m[2].length + 1
        const own = [m[3]]
        i++
        while (i < lines.length) {
          const l = lines[i]
          if (blank(l)) {
            const after = lines.slice(i + 1).find(x => !blank(x))
            if (after === undefined || indentOf(after) <= base) break
            own.push('')
            i++
            continue
          }
          if (indentOf(l) > base) {
            own.push(l.slice(Math.min(indentOf(l), contentIndent)))
            i++
            continue
          }
          // A lazy line goes on the item's paragraph.
          if (!startsBlock(l, lines[i + 1]) && !blank(own[own.length - 1])) {
            own.push(l)
            i++
            continue
          }
          break
        }
        items.push(blocks(own))
        while (i < lines.length && blank(lines[i])) {
          const after = lines.slice(i).find(x => !blank(x))
          const m2 = after === undefined ? null : BULLET.exec(after)
          if (!m2 || m2[1].length !== base) break
          i++
        }
      }
      out.push({ type: 'list', ordered, start: ordered ? parseInt(bullet[2], 10) : 1, items })
      continue
    }
    const para: string[] = []
    while (i < lines.length && !blank(lines[i]) && (para.length === 0 || !startsBlock(lines[i], lines[i + 1]))) para.push(lines[i++])
    out.push({ type: 'paragraph', text: paragraphInline(para) })
  }
  return out
}

function paragraphInline(lines: string[]): Inline[] {
  const out: Inline[] = []
  lines.forEach((line, k) => {
    const last = k === lines.length - 1
    const hard = !last && (/ {2,}$/.test(line) || /\\$/.test(line))
    const text = hard ? line.replace(/(?: {2,}|\\)$/, '') : line
    out.push(...inline(last ? text.trim() : `${text.trim()}${hard ? '' : ' '}`))
    if (hard) out.push({ t: 'br' })
  })
  return merge(out)
}

function merge(list: Inline[]): Inline[] {
  const out: Inline[] = []
  for (const piece of list) {
    const last = out[out.length - 1]
    if (piece.t === 'text' && last?.t === 'text') out[out.length - 1] = { t: 'text', v: last.v + piece.v }
    else if (piece.t !== 'text' || piece.v) out.push(piece)
  }
  return out
}

const ESCAPABLE = '\\`*_{}[]()#+-.!|~<>'

/** Where the `]` closing the `[` at `open` is, minding nesting and code; -1 if none. */
function closingBracket(text: string, open: number): number {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    const ch = text[i]
    if (ch === '\\') i++
    else if (ch === '`') {
      const end = text.indexOf('`', i + 1)
      if (end > 0) i = end
    } else if (ch === '[') depth++
    else if (ch === ']' && --depth === 0) return i
  }
  return -1
}

export function inline(text: string): Inline[] {
  const out: Inline[] = []
  let plain = ''
  const flush = () => {
    if (plain) out.push({ t: 'text', v: plain })
    plain = ''
  }
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    const rest = text.slice(i)
    if (ch === '\\' && ESCAPABLE.includes(text[i + 1] ?? '')) {
      plain += text[i + 1]
      i += 2
      continue
    }
    if (ch === '`') {
      const run = /^`+/.exec(rest)![0]
      const end = text.indexOf(run, i + run.length)
      if (end > 0) {
        flush()
        out.push({ t: 'code', v: text.slice(i + run.length, end).replace(/^ (.*) $/, '$1') })
        i = end + run.length
        continue
      }
      plain += run
      i += run.length
      continue
    }
    const auto = /^<((?:https?:\/\/|mailto:)[^\s<>]+)>/i.exec(rest)
    if (auto) {
      flush()
      out.push({ t: 'link', href: auto[1], c: [{ t: 'text', v: auto[1].replace(/^mailto:/i, '') }] })
      i += auto[0].length
      continue
    }
    const image = ch === '!' && text[i + 1] === '['
    if (ch === '[' || image) {
      const open = image ? i + 1 : i
      const close = closingBracket(text, open)
      const target = close > 0 ? /^\(\s*<?([^\s()<>]*(?:\([^\s()]*\)[^\s()<>]*)*)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/.exec(text.slice(close + 1)) : null
      if (target) {
        flush()
        const label = text.slice(open + 1, close)
        const href = safeHref(target[1])
        const c = image ? [{ t: 'text' as const, v: label || target[1] }] : inline(label)
        if (href) out.push({ t: 'link', href, c })
        else out.push(...c)
        i = close + 1 + target[0].length
        continue
      }
    }
    const delim = /^(\*\*|__|~~|\*|_)/.exec(rest)?.[1]
    if (delim) {
      const before = text[i - 1] ?? ' '
      const after = text[i + delim.length] ?? ' '
      // `_` inside a word (snake_case) is no emphasis.
      const opens = !/\s/.test(after) && !(delim[0] === '_' && /[\p{L}\p{N}]/u.test(before))
      const end = opens ? findClose(text, i + delim.length, delim) : -1
      if (end > 0) {
        flush()
        out.push({ t: delim === '~~' ? 'del' : delim.length === 2 ? 'strong' : 'em', c: inline(text.slice(i + delim.length, end)) })
        i = end + delim.length
        continue
      }
      plain += delim
      i += delim.length
      continue
    }
    plain += ch
    i++
  }
  flush()
  return out
}

function findClose(text: string, from: number, delim: string): number {
  for (let i = from; i < text.length; i++) {
    const ch = text[i]
    if (ch === '\\') {
      i++
      continue
    }
    if (ch === '`') {
      const run = /^`+/.exec(text.slice(i))![0]
      const end = text.indexOf(run, i + run.length)
      if (end > 0) i = end + run.length - 1
      continue
    }
    if (!text.startsWith(delim, i) || i === from) continue
    // `*` alone must not be half of a `**`.
    if (delim.length === 1 && text[i + 1] === delim) {
      const pairEnd = findClose(text, i + 2, delim + delim)
      if (pairEnd > 0) {
        i = pairEnd + 1
        continue
      }
    }
    // Of `***`, a `**` closes on the last two: the first closes the `*` inside it.
    if (delim.length === 2) {
      let run = 2
      while (text[i + run] === delim[0]) run++
      i += run - 2
    }
    const after = text[i + delim.length] ?? ' '
    if (/\s/.test(text[i - 1])) continue
    if (delim[0] === '_' && /[\p{L}\p{N}]/u.test(after)) continue
    return i
  }
  return -1
}

/** The words of some inline text, for comparing a heading with a title. */
export function plainText(list: readonly Inline[]): string {
  return list.map(piece => (piece.t === 'text' || piece.t === 'code' ? piece.v : piece.t === 'br' ? ' ' : plainText(piece.c))).join('')
}
