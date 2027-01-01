import { damerauLevenshteinDistance } from '../commands/commandDistance'
import type { Notes } from '../host/notes'
import { foldVietnamese, hasDiacritics, normalizeExact } from '../library/textFold'

export interface NoteMatch {
  day: string
  line: string
  score: number
}

interface Token {
  exact: string
  folded: string
}

// Only safe framing words that do not collide with common markless Vietnamese nouns (e.g. "tao" = "táo").
const FRAMING_WORDS = new Set([
  've', 'cua', 'trong', 'gi', 'khong', 'ko', 'nhung', 'cac', 'mot',
  'minh', 'tui', 'toi', 'em', 'mk', 'ghi', 'viet', 'tim', 'xem', 'coi', 'duoc', 'chua',
  'the', 'a', 'an', 'about', 'on', 'of', 'in', 'at', 'by', 'for', 'to', 'from', 'with',
  'but', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'i', 'me', 'my', 'we', 'our', 'it', 'its', 'this', 'that', 'these', 'those',
  'what', 'when', 'which', 'where', 'how', 'did', 'do', 'does', 'have', 'has', 'had',
  'note', 'notes', 'noted', 'notebook', 'write', 'wrote', 'written', 'learn', 'learned',
  'learnt', 'study', 'studied', 'find', 'search', 'look', 'show', 'tell', 'check',
  'anything', 'something', 'word', 'term', 'topic',
])

const EXACT_VI_FRAMING = new Set([
  'về', 'chữ', 'từ', 'cái', 'vụ', 'phần', 'bài', 'món', 'của', 'trong', 'ở',
  'là', 'gì', 'có', 'không', 'những', 'các', 'một', 'này', 'đó', 'đây',
  'mình', 'tui', 'tôi', 'tớ', 'em', 'tao', 'ghi', 'viết', 'sổ', 'tìm', 'tra',
  'xem', 'coi', 'đọc', 'hôm', 'ngày', 'bữa', 'nào', 'khi', 'lúc', 'đã', 'được',
  'chưa', 'rồi', 'nha', 'nhé', 'vậy', 'hả', 'nhỉ', 'ta', 'để', 'lại', 'thêm', 'nữa',
])

const LEADING_FRAMING_RE =
  /^(?:(?:hoc|ghi|viet|note|tim|tra|kiem|xem|coi|doc)(?:\s+(?:lai|duoc|bai))?\s+)*(?:ve|chu|tu\s+khoa)\s+/

function tokenize(text: string): Token[] {
  const raw = normalizeExact(text).match(/[\p{L}\p{N}]+(?:[-_+#][\p{L}\p{N}+#]*)*/gu) ?? []
  const tokens: Token[] = []
  for (const exact of raw) {
    const folded = foldVietnamese(exact)
    if (!folded) continue
    tokens.push({ exact, folded })
    if (exact.includes('-') || exact.includes('_')) {
      for (const part of exact.split(/[-_]+/)) {
        const partFolded = foldVietnamese(part)
        if (partFolded.length >= 2) tokens.push({ exact: part, folded: partFolded })
      }
    }
  }
  return tokens
}

/** Splits "git với docker" / "A or B" into independent subject clauses; lines on either count. */
function splitSubjects(subject: string): string[] {
  const norm = subject.normalize('NFC').trim()
  const sep = hasDiacritics(norm) ? /\s+(?:với|và|hoặc|hay|and|or)\s+/iu : /\s+(?:voi|va|hoac|hay|and|or)\s+/i
  const parts = norm.split(sep).map(s => s.trim()).filter(Boolean)
  return parts.length >= 2 ? parts : [norm]
}

function extractClauseTokens(clause: string): Token[] {
  let clean = clause.trim()
  const folded = foldVietnamese(clean)
  const lead = folded.match(LEADING_FRAMING_RE)
  if (lead && clean.length === folded.length) clean = clean.slice(lead[0].length).trim()

  const all = tokenize(clean)
  const accented = hasDiacritics(clean)
  const filtered = all.filter(tok => {
    if (tok.folded.length < 2 && !/^[a-z0-9]$/.test(tok.folded)) return false
    if (accented) {
      if (EXACT_VI_FRAMING.has(tok.exact)) return false
      return hasDiacritics(tok.exact) || !FRAMING_WORDS.has(tok.folded)
    }
    return !FRAMING_WORDS.has(tok.folded)
  })

  const seen = new Set<string>()
  const unique: Token[] = []
  for (const tok of filtered.length > 0 ? filtered : all.filter(t => t.folded.length >= 2)) {
    if (seen.has(tok.folded)) continue
    seen.add(tok.folded)
    unique.push(tok)
  }
  return unique
}

function tokenMatchQuality(query: Token, cand: Token, queryAccented: boolean, lineAccented: boolean): number {
  if (query.exact === cand.exact) return hasDiacritics(query.exact) ? 1.15 : queryAccented ? 1.05 : 1.0
  if (query.folded === cand.folded) {
    // When both query and note use Vietnamese marks, distinct accented words ("táo" vs "tạo") do not match.
    return hasDiacritics(query.exact) ? (lineAccented ? 0 : 0.85) : 1.0
  }
  if (query.folded.length >= 4 && cand.folded.length >= 4) {
    if (`${query.folded}s` === cand.folded || `${cand.folded}s` === query.folded) return 0.95
  }
  if (query.folded.length >= 5 && cand.folded.length >= 5) {
    const maxDist = query.folded.length >= 8 ? 2 : 1
    if (Math.abs(query.folded.length - cand.folded.length) > maxDist) return 0
    if (query.folded[0] !== cand.folded[0] && query.folded[0] !== cand.folded[1] && query.folded[1] !== cand.folded[0]) return 0
    const dist = damerauLevenshteinDistance(query.folded, cand.folded)
    if (dist <= maxDist) return dist === 1 ? 0.85 : 0.72
  }
  return 0
}

/**
 * Searches non-empty note lines for `subject`.
 * Each conjunction-split clause requires a line to cover strictly more than half its IDF weight
 * (words absent from every note carry the highest weight) so one common word never causes a false claim.
 */
export function searchNotes(notes: Notes, subject: string): NoteMatch[] {
  const clauses = splitSubjects(subject)
    .map(raw => ({ tokens: extractClauseTokens(raw), accented: hasDiacritics(raw) }))
    .filter(c => c.tokens.length > 0)
  if (clauses.length === 0) return []

  const docs: { day: string; line: string; lineIdx: number; tokens: Token[]; foldedLine: string; accented: boolean }[] = []
  for (const [day, raw] of Object.entries(notes)) {
    if (typeof raw !== 'string') continue
    const lines = raw.split(/\r?\n/)
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()
      if (!line) continue
      const tokens = tokenize(line)
      if (tokens.length === 0) continue
      const foldedLine = foldVietnamese(line).replace(/[^a-z0-9\s/_+-]+/g, ' ').replace(/\s+/g, ' ').trim()
      docs.push({ day, line, lineIdx: i, tokens, foldedLine, accented: hasDiacritics(line) })
    }
  }
  if (docs.length === 0) return []

  const n = docs.length
  const idf = (df: number) => Math.log(1 + (n - df + 0.5) / (df + 0.5))
  const scores = new Map<number, number>()

  for (const clause of clauses) {
    const weights = clause.tokens.map(qt => {
      let df = 0
      for (const doc of docs) {
        if (doc.tokens.some(cand => tokenMatchQuality(qt, cand, clause.accented, doc.accented) > 0)) df += 1
      }
      return idf(df)
    })
    const totalWeight = weights.reduce((a, b) => a + b, 0)
    const phrase = clause.tokens.length >= 2 ? clause.tokens.map(t => t.folded).join(' ') : ''

    for (let d = 0; d < docs.length; d++) {
      const doc = docs[d]
      let matchedWeight = 0
      let clauseScore = 0
      for (let i = 0; i < clause.tokens.length; i++) {
        let best = 0
        let tf = 0
        for (const cand of doc.tokens) {
          const q = tokenMatchQuality(clause.tokens[i], cand, clause.accented, doc.accented)
          if (q <= 0) continue
          tf += 1
          if (q > best) best = q
        }
        if (best > 0) {
          matchedWeight += weights[i]
          clauseScore += weights[i] * best * ((tf * 2.2) / (tf + 1.2))
        }
      }
      if (matchedWeight <= totalWeight * 0.5) continue
      if (phrase && doc.foldedLine.includes(phrase)) clauseScore *= 1.15
      scores.set(d, (scores.get(d) ?? 0) + clauseScore)
    }
  }

  return [...scores.entries()]
    .map(([d, score]) => ({ day: docs[d].day, line: docs[d].line, score: Number(score.toFixed(6)), lineIdx: docs[d].lineIdx }))
    .sort((a, b) => (Math.abs(b.score - a.score) > 1e-6 ? b.score - a.score : b.day !== a.day ? b.day.localeCompare(a.day) : a.lineIdx - b.lineIdx))
    .map(({ day, line, score }) => ({ day, line, score }))
}
