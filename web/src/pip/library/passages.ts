import type { ShelfBook } from '../../config/shelfBooks'
import type { Lesson } from '../../rooms/node_01/vision/popup/lessons'
import { plainText, type Block, type Inline } from '../../rooms/node_01/vision/popup/markdown'
import { foldVietnamese } from './synonyms'
import type { BookId, BookPassage, PassageSectionKind } from './types'

const ABBREVIATION_END = /(?:^|[\s(])(?:vd|e\.g|i\.e|v\.v|tp|dr|mr|ms|mrs|no|fig|vs)\.$/i

/**
 * Splits clean plain prose into whole sentences without cutting decimals (0.50),
 * Python dotted expressions (np.array, user.get), or common abbreviations.
 */
export function splitSentences(text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return []

  const out: string[] = []
  let start = 0
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (ch !== '.' && ch !== '!' && ch !== '?') continue
    const next = clean[i + 1]
    // Must end the string or be followed by whitespace (never split inside 0.50, a.txt, json.loads, etc.).
    if (next !== undefined && !/\s/.test(next)) continue
    // Allow closing quotes/parens right before space? Already skipped if next is quote; check next after whitespace.
    const candidate = clean.slice(start, i + 1).trim()
    if (ch === '.' && ABBREVIATION_END.test(candidate)) continue
    if (candidate.length >= 2) out.push(candidate)
    start = i + 1
    while (start < clean.length && /\s/.test(clean[start])) start++
    i = start - 1
  }
  const tail = clean.slice(start).trim()
  if (tail.length >= 2) out.push(tail)
  return out
}

/** Collects bold (`strong`) phrases and inline `code` snippets from an inline tree. */
function collectInlineSignals(nodes: readonly Inline[], boldOut: string[], codeOut: string[]): void {
  for (const node of nodes) {
    if (node.t === 'strong') {
      const text = plainText(node.c).replace(/\s+/g, ' ').trim()
      if (text) boldOut.push(text)
      collectInlineSignals(node.c, boldOut, codeOut)
    } else if (node.t === 'code') {
      const text = node.v.trim()
      if (text) codeOut.push(text)
    } else if (node.t === 'em' || node.t === 'del' || node.t === 'link') {
      collectInlineSignals(node.c, boldOut, codeOut)
    }
  }
}

/**
 * Extracts code identifiers from a code block while stripping string literals and `#` comments,
 * so example strings like `"phở"` or `"Lan"` never pollute search.
 */
export function extractCodeIdentifiers(code: string, lang: string): string[] {
  // 'text' blocks hold printed program output or directory trees, not source code identifiers.
  if (lang.toLowerCase() === 'text') return []
  // Strip triple-quoted strings, single/double-quoted strings, and line comments.
  const stripped = code
    .replace(/"""[\s\S]*?"""|'''[\s\S]*?'''/g, ' ')
    .replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, ' ')
    .replace(/#[^\n]*/g, ' ')

  const found = new Set<string>()
  const matches = stripped.match(/[A-Za-z_][A-Za-z0-9_]{1,}/g) ?? []
  // Skip trivial loop variables and boilerplate that carry no topical signal.
  const IGNORE = new Set([
    'x', 'y', 'i', 'j', 'k', 'n', 'm', 'a', 'b', 'c', 'd', 'e', 'f', 'p', 'q', 'r', 's', 't', 'v', 'w',
    'in', 'is', 'or', 'and', 'not', 'as', 'from', 'pass', 'none', 'true', 'false', 'self', 'out', 'res',
    'val', 'item', 'items', 'row', 'rows', 'line', 'lines', 'text', 'data', 'name', 'word', 'words',
  ])
  for (const raw of matches) {
    const lower = raw.toLowerCase()
    if (IGNORE.has(lower)) continue
    found.add(lower)
    // Also split snake_case and camelCase pieces for matching queries like "train test split" or "test client".
    const parts = raw
      .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
      .toLowerCase()
      .split('_')
      .filter(part => part.length >= 2 && !IGNORE.has(part))
    for (const part of parts) found.add(part)
  }
  return [...found]
}

function classifySectionKind(heading: string): PassageSectionKind {
  if (!heading) return 'intro'
  const folded = foldVietnamese(heading).trim()
  if (/^de nham\b/.test(folded)) return 'pitfalls'
  if (/^nho nhanh\b/.test(folded)) return 'summary'
  return 'body'
}

function extractBlocks(
  blocks: readonly Block[],
  proseParts: string[],
  sentences: string[],
  boldTerms: string[],
  codeIds: string[],
): void {
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]
    switch (block.type) {
      case 'heading': {
        const text = plainText(block.text).replace(/\s+/g, ' ').trim()
        if (text) {
          proseParts.push(text)
          boldTerms.push(text)
        }
        collectInlineSignals(block.text, boldTerms, codeIds)
        break
      }
      case 'paragraph': {
        const text = plainText(block.text).replace(/\s+/g, ' ').trim()
        if (text) {
          proseParts.push(text)
          const split = splitSentences(text)
          // Drop short dangling lead-ins whose only job was introducing an omitted fenced code block (e.g. "Duyệt qua từng cặp:").
          const nextIsCode = blocks[i + 1]?.type === 'code'
          for (let s = 0; s < split.length; s++) {
            const sent = split[s]
            const isCodeLeadIn = nextIsCode && s === split.length - 1 && sent.endsWith(':') && sent.length < 55
            if (!isCodeLeadIn) sentences.push(sent)
          }
        }
        collectInlineSignals(block.text, boldTerms, codeIds)
        break
      }
      case 'list': {
        for (const item of block.items) {
          const itemProse: string[] = []
          const itemSentences: string[] = []
          extractBlocks(item, itemProse, itemSentences, boldTerms, codeIds)
          const joined = itemProse.join(' ').replace(/\s+/g, ' ').trim()
          if (joined) {
            proseParts.push(joined)
            // Keep each bullet item's sentences verbatim.
            if (itemSentences.length > 0) sentences.push(...itemSentences)
            else sentences.push(joined)
          }
        }
        break
      }
      case 'quote': {
        extractBlocks(block.blocks, proseParts, sentences, boldTerms, codeIds)
        break
      }
      case 'table': {
        // Tables define crisp mappings (e.g. TP/FP/FN, HTTP codes); turn each row into a searchable line.
        for (const row of block.rows) {
          const cells = row.map(cell => plainText(cell).replace(/\s+/g, ' ').trim()).filter(Boolean)
          for (const cell of row) collectInlineSignals(cell, boldTerms, codeIds)
          if (cells.length >= 2) {
            const line = `${cells[0]}: ${cells.slice(1).join(' — ')}.`.replace(/\.\.+$/, '.')
            proseParts.push(line)
            sentences.push(line)
          }
        }
        break
      }
      case 'code': {
        codeIds.push(...extractCodeIdentifiers(block.code, block.lang))
        break
      }
      case 'rule':
        break
    }
  }
}

/** Splits one lesson at its `##` headings into searchable passages. */
export function splitLessonIntoPassages(book: ShelfBook, lesson: Lesson): BookPassage[] {
  const sections: { heading: string; blocks: Block[] }[] = []
  let current: { heading: string; blocks: Block[] } = { heading: '', blocks: [] }

  for (const block of lesson.blocks) {
    if (block.type === 'heading' && block.level === 2) {
      if (current.heading || current.blocks.length > 0) sections.push(current)
      current = { heading: plainText(block.text).replace(/\s+/g, ' ').trim(), blocks: [] }
    } else {
      current.blocks.push(block)
    }
  }
  if (current.heading || current.blocks.length > 0) sections.push(current)

  const passages: BookPassage[] = []
  sections.forEach((sec, idx) => {
    // A list of links, or of questions to test yourself with, explains nothing.
    if (/^(?:doc them|muoi cau tu kiem)$/.test(foldVietnamese(sec.heading).trim())) return
    const proseParts: string[] = []
    const sentences: string[] = []
    const boldTerms: string[] = []
    const codeIds: string[] = []
    extractBlocks(sec.blocks, proseParts, sentences, boldTerms, codeIds)
    const prose = proseParts.join(' ').replace(/\s+/g, ' ').trim()
    if (!prose && codeIds.length === 0) return

    const uniqueCodeIds = [...new Set(codeIds.flatMap(id => extractCodeIdentifiers(id, 'python').concat(id.toLowerCase())))]
    passages.push({
      id: `${book.id}:${lesson.day}:${idx}`,
      bookId: book.id as BookId,
      bookName: book.name,
      day: lesson.day,
      lessonTitle: lesson.title,
      heading: sec.heading,
      sectionKind: classifySectionKind(sec.heading),
      prose,
      sentences,
      boldTerms,
      codeIdentifiers: uniqueCodeIds,
    })
  })
  return passages
}
