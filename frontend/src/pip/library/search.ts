import type { ShelfBook } from '../host'
import type { Lesson } from '../host/books'
import { damerauLevenshteinDistance } from '../commands/commandDistance'
import { splitLessonIntoPassages } from './passages'
import { collectTaughtTerms, namesTaughtTerm, type TaughtTerms } from './subject'
import {
  CONCEPT_SYNONYMS,
  STOPWORDS,
  detectQueryKind,
  foldVietnamese,
  hasDiacritics,
  isStopword,
  normalizeExact,
  shouldKeepDualUseWord,
} from './synonyms'
import type { BookId, BookPassage, LibraryQueryKind, LibrarySearchHit, LibrarySearchResult } from './types'

/**
 * Calibrated confidence threshold in [0, 1].
 * Calibrated on the 181-question dev set (121 book + 60 out-of-domain/command/small-talk)
 * so real book questions sit cleanly above it while passing body-only mentions stay below it.
 */
const LIBRARY_CONFIDENCE_THRESHOLD = 0.51

/** Maximum character budget for the verbatim prose excerpt shown in Terminal. */
export const MAX_EXCERPT_CHARS = 320

/** BM25F field weights and length normalization (b) parameters. */
const FIELD_CONFIG = {
  title: { weight: 3.4, b: 0.45 },
  heading: { weight: 2.9, b: 0.5 },
  bold: { weight: 2.4, b: 0.4 },
  body: { weight: 1.0, b: 0.7 },
  code: { weight: 0.85, b: 0.35 },
} as const

type FieldName = keyof typeof FIELD_CONFIG
const FIELD_NAMES: readonly FieldName[] = ['title', 'heading', 'bold', 'body', 'code']
const BM25_K1 = 1.35

/** Weight split between diacritic-folded matching and exact-diacritic matching. */
const FOLDED_CHANNEL_WEIGHT = 0.78
const EXACT_CHANNEL_WEIGHT = 0.22

interface TokenizedText {
  foldedUnigrams: string[]
  exactUnigrams: string[]
  foldedBigrams: string[]
  exactBigrams: string[]
}

interface FieldBag {
  tf: Map<string, number>
  length: number
}

interface IndexedPassage {
  passage: BookPassage
  foldedFields: Record<FieldName, FieldBag>
  exactFields: Record<FieldName, FieldBag>
  /** All folded unigrams present in prominent fields (title, heading, bold). */
  prominentTerms: Set<string>
  /** All folded unigrams present in any field. */
  allTerms: Set<string>
  /** Pre-tokenized sentences for fast verbatim excerpt ranking. */
  sentenceTerms: readonly Set<string>[]
}

interface QueryTerm {
  term: string
  exactTerm: string | null
  weight: number
  isBigram: boolean
  isOriginal: boolean
  /** Concept slots covered when this term matches (allows VI<->EN synonym matches to credit source phrase words). */
  conceptIds: readonly number[]
}

/** Extracts word tokens keeping technical hyphens/underscores (e.g. f-string, u-net, scikit-learn, map50-95). */
function extractRawWords(text: string): string[] {
  const matches = text.match(/[\p{L}\p{N}]+(?:[-_][\p{L}\p{N}]+)*/gu) ?? []
  const out: string[] = []
  for (const token of matches) {
    out.push(token)
    // Also index hyphen/underscore parts so "f-string" matches "f string" and "train_test_split" matches "train test split".
    if (token.includes('-') || token.includes('_')) {
      for (const part of token.split(/[-_]+/)) {
        if (part.length >= 2) out.push(part)
      }
    }
  }
  return out
}

function tokenizeDocumentText(text: string): TokenizedText {
  const exactNorm = normalizeExact(text)
  const rawWords = extractRawWords(exactNorm)
  const foldedUnigrams: string[] = []
  const exactUnigrams: string[] = []
  // Keep linear sequence of content tokens for Vietnamese compound bigrams.
  const linearFolded: string[] = []
  const linearExact: string[] = []

  // Simple contiguous words (without split duplicates) for accurate adjacency bigrams.
  const seqWords = exactNorm.match(/[\p{L}\p{N}_-]+/gu) ?? []
  for (const w of seqWords) {
    const folded = foldVietnamese(w)
    if (folded.length < 2 && !/^[a-z0-9]$/.test(folded)) continue
    if (STOPWORDS.has(folded)) continue
    linearFolded.push(folded)
    linearExact.push(w)
  }

  for (const w of rawWords) {
    const folded = foldVietnamese(w)
    if (folded.length < 2 && !['x', 'y'].includes(folded)) continue
    if (STOPWORDS.has(folded)) continue
    foldedUnigrams.push(folded)
    exactUnigrams.push(w)
  }

  const foldedBigrams: string[] = []
  const exactBigrams: string[] = []
  for (let i = 0; i + 1 < linearFolded.length; i++) {
    foldedBigrams.push(`${linearFolded[i]}_${linearFolded[i + 1]}`)
    exactBigrams.push(`${linearExact[i]}_${linearExact[i + 1]}`)
  }

  return { foldedUnigrams, exactUnigrams, foldedBigrams, exactBigrams }
}

function buildFieldBag(tokens: readonly string[], bigrams: readonly string[]): FieldBag {
  const tf = new Map<string, number>()
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1)
  for (const bg of bigrams) tf.set(bg, (tf.get(bg) ?? 0) + 1)
  return { tf, length: tokens.length + bigrams.length * 0.5 }
}

interface SynonymExpansion {
  term: string
  weight: number
  sourceWords: readonly string[]
}

/**
 * Looks up bidirectional synonym phrases matching the folded query string.
 * Multi-word phrases emit only their compound bigrams (never isolated ambiguous Vietnamese syllables
 * like 'tu' or 'dien'); single-word technical terms emit themselves directly.
 */
function findSynonymExpansions(foldedQuery: string): SynonymExpansion[] {
  const padded = ` ${foldedQuery.replace(/[^a-z0-9_-]+/g, ' ').trim()} `
  const expanded = new Map<string, { weight: number; sourceWords: Set<string> }>()
  for (const group of CONCEPT_SYNONYMS) {
    let matchedPhrase: string | null = null
    for (const phrase of group) {
      const needle = ` ${phrase} `
      if (padded.includes(needle)) {
        matchedPhrase = phrase
        break
      }
    }
    if (!matchedPhrase) continue
    const sourceWords = matchedPhrase.split(/\s+/).filter(t => t.length >= 2 && !STOPWORDS.has(t))
    for (const alt of group) {
      if (alt === matchedPhrase) continue
      const tokens = alt.split(/\s+/).filter(t => t.length >= 2 && !STOPWORDS.has(t))
      const addTerm = (term: string, weight: number) => {
        const cur = expanded.get(term)
        if (!cur) expanded.set(term, { weight, sourceWords: new Set(sourceWords) })
        else {
          cur.weight = Math.max(cur.weight, weight)
          for (const sw of sourceWords) cur.sourceWords.add(sw)
        }
      }
      if (tokens.length >= 2) {
        for (let i = 0; i + 1 < tokens.length; i++) {
          addTerm(`${tokens[i]}_${tokens[i + 1]}`, 0.85)
        }
      } else if (tokens.length === 1) {
        addTerm(tokens[0], 0.72)
      }
    }
  }
  return [...expanded.entries()].map(([term, info]) => ({
    term,
    weight: info.weight,
    sourceWords: [...info.sourceWords],
  }))
}

/** Pure in-memory BM25F search index over all passages of the books on the shelf. */
export class BookLibraryIndex {
  readonly passages: readonly BookPassage[]
  private readonly docs: readonly IndexedPassage[]
  private readonly foldedIdf = new Map<string, number>()
  private readonly exactIdf = new Map<string, number>()
  private readonly avgLen: Record<FieldName, number>
  /** Folded unigram vocabulary (length >= 5) for bounded typo correction. */
  private readonly longVocab: readonly string[]
  private readonly vocabSet: ReadonlySet<string>
  private readonly taughtTerms: TaughtTerms

  constructor(books: readonly { book: ShelfBook; lessons: readonly Lesson[] }[]) {
    const allPassages: BookPassage[] = []
    for (const { book, lessons } of books) {
      for (const lesson of lessons) {
        allPassages.push(...splitLessonIntoPassages(book, lesson))
      }
    }
    this.passages = allPassages
    this.taughtTerms = collectTaughtTerms(allPassages)

    const foldedDf = new Map<string, number>()
    const exactDf = new Map<string, number>()
    const lenTotals: Record<FieldName, number> = { title: 0, heading: 0, bold: 0, body: 0, code: 0 }
    const vocab = new Set<string>()

    const docs: IndexedPassage[] = allPassages.map(passage => {
      const titleTok = tokenizeDocumentText(passage.lessonTitle)
      const headingTok = tokenizeDocumentText(passage.heading)
      const boldTok = tokenizeDocumentText(passage.boldTerms.join(' · '))
      const bodyTok = tokenizeDocumentText(passage.prose)
      const codeFolded = passage.codeIdentifiers.map(foldVietnamese).filter(t => t.length >= 2)
      const codeBigrams: string[] = []
      for (let i = 0; i + 1 < codeFolded.length; i++) {
        if ((codeFolded[i] === 'with' && codeFolded[i + 1] === 'open') || codeFolded[i].length >= 3) {
          codeBigrams.push(`${codeFolded[i]}_${codeFolded[i + 1]}`)
        }
      }

      const foldedFields: Record<FieldName, FieldBag> = {
        title: buildFieldBag(titleTok.foldedUnigrams, titleTok.foldedBigrams),
        heading: buildFieldBag(headingTok.foldedUnigrams, headingTok.foldedBigrams),
        bold: buildFieldBag(boldTok.foldedUnigrams, boldTok.foldedBigrams),
        body: buildFieldBag(bodyTok.foldedUnigrams, bodyTok.foldedBigrams),
        code: buildFieldBag(codeFolded, codeBigrams),
      }
      const exactFields: Record<FieldName, FieldBag> = {
        title: buildFieldBag(titleTok.exactUnigrams, titleTok.exactBigrams),
        heading: buildFieldBag(headingTok.exactUnigrams, headingTok.exactBigrams),
        bold: buildFieldBag(boldTok.exactUnigrams, boldTok.exactBigrams),
        body: buildFieldBag(bodyTok.exactUnigrams, bodyTok.exactBigrams),
        code: buildFieldBag(codeFolded, codeBigrams),
      }

      const seenFolded = new Set<string>()
      const seenExact = new Set<string>()
      const prominentTerms = new Set<string>()
      const allTerms = new Set<string>()

      for (const f of FIELD_NAMES) {
        lenTotals[f] += foldedFields[f].length
        for (const t of foldedFields[f].tf.keys()) {
          seenFolded.add(t)
          if (!t.includes('_')) {
            vocab.add(t)
            allTerms.add(t)
            if (f === 'title' || f === 'heading' || f === 'bold') prominentTerms.add(t)
          }
        }
        for (const t of exactFields[f].tf.keys()) seenExact.add(t)
      }
      for (const t of seenFolded) foldedDf.set(t, (foldedDf.get(t) ?? 0) + 1)
      for (const t of seenExact) exactDf.set(t, (exactDf.get(t) ?? 0) + 1)

      const sentenceTerms = passage.sentences.map(s => {
        const tok = tokenizeDocumentText(s)
        return new Set([...tok.foldedUnigrams, ...tok.foldedBigrams])
      })

      return { passage, foldedFields, exactFields, prominentTerms, allTerms, sentenceTerms }
    })

    this.docs = docs
    const n = Math.max(docs.length, 1)
    this.avgLen = {
      title: Math.max(lenTotals.title / n, 1),
      heading: Math.max(lenTotals.heading / n, 1),
      bold: Math.max(lenTotals.bold / n, 1),
      body: Math.max(lenTotals.body / n, 1),
      code: Math.max(lenTotals.code / n, 1),
    }
    for (const [t, df] of foldedDf) {
      this.foldedIdf.set(t, Math.log(1 + (n - df + 0.5) / (df + 0.5)))
    }
    for (const [t, df] of exactDf) {
      this.exactIdf.set(t, Math.log(1 + (n - df + 0.5) / (df + 0.5)))
    }
    this.vocabSet = vocab
    this.longVocab = [...vocab].filter(w => w.length >= 6)
  }

  /** Finds a close in-vocabulary spelling for a long unknown term (typo tolerance without short-word collisions). */
  private correctLongTypo(foldedToken: string): string | null {
    if (foldedToken.length < 6 || this.vocabSet.has(foldedToken)) return null
    const maxDist = foldedToken.length >= 8 ? 2 : 1
    let best: { term: string; dist: number } | null = null
    for (const cand of this.longVocab) {
      if (Math.abs(cand.length - foldedToken.length) > maxDist) continue
      // First two chars must share a letter so unrelated words never cross-match.
      if (cand[0] !== foldedToken[0] && cand[0] !== foldedToken[1] && cand[1] !== foldedToken[0]) continue
      const dist = damerauLevenshteinDistance(foldedToken, cand)
      if (dist <= maxDist && (!best || dist < best.dist || (dist === best.dist && (this.foldedIdf.get(cand) ?? 0) > (this.foldedIdf.get(best.term) ?? 0)))) {
        best = { term: cand, dist }
      }
    }
    return best?.term ?? null
  }

  private buildQueryTerms(rawQuery: string): { terms: QueryTerm[]; originalConceptCount: number; hasConceptTerms: boolean; queryUsesDiacritics: boolean } {
    // "X hoạt động sao" asks about X; the verb names no concept.
    const exactNorm = normalizeExact(rawQuery).replace(/hoạt động|hoat dong/g, ' ')
    const foldedFull = foldVietnamese(exactNorm)
    const queryUsesDiacritics = hasDiacritics(exactNorm)
    const seqWords = exactNorm.match(/[\p{L}\p{N}_-]+/gu) ?? []
    const seqFolded = seqWords.map(foldVietnamese)

    const contentSeq: { folded: string; exact: string }[] = []
    for (let i = 0; i < seqWords.length; i++) {
      const folded = seqFolded[i]
      if (folded.length < 2) continue
      if (isStopword(seqWords[i], folded, queryUsesDiacritics)) continue
      if (!shouldKeepDualUseWord(folded, seqFolded, foldedFull)) continue
      contentSeq.push({ folded, exact: seqWords[i] })
    }

    const terms: QueryTerm[] = []
    const seenTerm = new Set<string>()
    const wordToConceptIds = new Map<string, number[]>()
    let conceptId = 0

    // 1. Original unigrams (+ plural normalization & typo fix for long terms + hyphenated parts).
    for (const item of contentSeq) {
      const cid = conceptId++
      const list = wordToConceptIds.get(item.folded) ?? []
      list.push(cid)
      wordToConceptIds.set(item.folded, list)

      // When the visitor is typing with Vietnamese diacritics, require exact spelling on short words
      // too (so 'ngon' in "tối nay ăn gì ngon" never collides with 'ngôn' in "ngôn ngữ").
      const exactTerm = hasDiacritics(item.exact) || queryUsesDiacritics ? item.exact : null
      let resolved = item.folded
      let corrected = false
      if (!this.vocabSet.has(resolved)) {
        // Basic English plural stripping (exceptions -> exception, keypoints -> keypoint)
        if (resolved.length >= 5 && resolved.endsWith('s') && this.vocabSet.has(resolved.slice(0, -1))) {
          resolved = resolved.slice(0, -1)
          corrected = true
        } else {
          const typoFix = this.correctLongTypo(resolved)
          if (typoFix) {
            resolved = typoFix
            corrected = true
          }
        }
      }
      const weight = corrected ? 0.9 : 1.0
      if (!seenTerm.has(resolved)) {
        seenTerm.add(resolved)
        terms.push({
          term: resolved,
          exactTerm: corrected ? null : exactTerm,
          weight,
          isBigram: false,
          isOriginal: true,
          conceptIds: [cid],
        })
      }
      if (item.folded.includes('-') || item.folded.includes('_')) {
        for (const part of item.folded.split(/[-_]+/)) {
          if (part.length >= 2 && !STOPWORDS.has(part) && !seenTerm.has(part)) {
            seenTerm.add(part)
            terms.push({ term: part, exactTerm: null, weight: 0.65, isBigram: false, isOriginal: true, conceptIds: [cid] })
          }
        }
      }
    }

    // 2. Adjacent Vietnamese / technical compound bigrams.
    for (let i = 0; i + 1 < contentSeq.length; i++) {
      const a = this.correctLongTypo(contentSeq[i].folded) ?? contentSeq[i].folded
      const b = this.correctLongTypo(contentSeq[i + 1].folded) ?? contentSeq[i + 1].folded
      const bg = `${a}_${b}`
      const exactBg = hasDiacritics(contentSeq[i].exact) || hasDiacritics(contentSeq[i + 1].exact)
        ? `${contentSeq[i].exact}_${contentSeq[i + 1].exact}`
        : null
      if (!seenTerm.has(bg) && this.foldedIdf.has(bg)) {
        seenTerm.add(bg)
        terms.push({ term: bg, exactTerm: exactBg, weight: 1.35, isBigram: true, isOriginal: false, conceptIds: [i, i + 1] })
      }
    }

    // 3. VI <-> EN concept expansions (crediting the source phrase's concept slots when matched).
    const correctedSentence = contentSeq.map(item => this.correctLongTypo(item.folded) ?? item.folded).join(' ')
    const expansions = findSynonymExpansions(`${foldedFull} ${correctedSentence}`)
    for (const exp of expansions) {
      if (seenTerm.has(exp.term)) continue
      if (!this.foldedIdf.has(exp.term)) continue
      seenTerm.add(exp.term)
      const cids = new Set<number>()
      for (const sw of exp.sourceWords) {
        for (const cid of wordToConceptIds.get(sw) ?? []) cids.add(cid)
      }
      terms.push({
        term: exp.term,
        exactTerm: null,
        weight: exp.weight,
        isBigram: exp.term.includes('_'),
        isOriginal: false,
        conceptIds: [...cids],
      })
    }

    return { terms, originalConceptCount: conceptId, hasConceptTerms: contentSeq.length > 0, queryUsesDiacritics }
  }

  /** BM25F score for one passage against parsed query terms, plus coverage/salience signals. */
  private scorePassage(doc: IndexedPassage, queryTerms: readonly QueryTerm[], queryKind: LibraryQueryKind) {
    let bm25Folded = 0
    let bm25Exact = 0
    let prominentHitCount = 0
    let bodyMultiHitCount = 0
    let codeHitCount = 0
    let highIdfUnigramHitCount = 0
    const matchedConceptIds = new Set<number>()
    const matchedTerms = new Set<string>()
    const matchedUnigrams = new Set<string>()
    let matchedOriginalCount = 0
    let matchedExpansionCount = 0

    for (const qt of queryTerms) {
      const idf = this.foldedIdf.get(qt.term)
      if (idf === undefined) continue

      let weightedTf = 0
      for (const f of FIELD_NAMES) {
        const tf = doc.foldedFields[f].tf.get(qt.term)
        if (!tf) continue
        const cfg = FIELD_CONFIG[f]
        const norm = 1 - cfg.b + cfg.b * (doc.foldedFields[f].length / this.avgLen[f])
        weightedTf += (cfg.weight * tf) / norm
      }

      if (weightedTf > 0) {
        let exactWeightedTf = 0
        if (qt.exactTerm) {
          for (const f of FIELD_NAMES) {
            const tf = doc.exactFields[f].tf.get(qt.exactTerm)
            if (!tf) continue
            const cfg = FIELD_CONFIG[f]
            const norm = 1 - cfg.b + cfg.b * (doc.exactFields[f].length / this.avgLen[f])
            exactWeightedTf += (cfg.weight * tf) / norm
          }
          // When the visitor explicitly typed Vietnamese diacritics (e.g. "phở") and the doc only matches
          // a different accented word via folding (e.g. "phổ"), treat short-word collisions as non-matches.
          if (exactWeightedTf === 0 && !qt.isBigram && qt.term.length <= 5) {
            continue
          }
        }

        const sat = (weightedTf * (BM25_K1 + 1)) / (weightedTf + BM25_K1)
        const diacriticPenalty = qt.exactTerm && exactWeightedTf === 0 ? 0.35 : 1.0
        bm25Folded += qt.weight * idf * sat * diacriticPenalty
        matchedTerms.add(qt.term)
        if (!qt.isBigram) matchedUnigrams.add(qt.term)
        for (const cid of qt.conceptIds) matchedConceptIds.add(cid)
        if (qt.isOriginal) matchedOriginalCount++
        else matchedExpansionCount++
        if (!qt.isBigram && doc.prominentTerms.has(qt.term)) prominentHitCount++
        if (!qt.isBigram && (doc.foldedFields.body.tf.get(qt.term) ?? 0) >= 2) bodyMultiHitCount++
        if (!qt.isBigram && (doc.foldedFields.code.tf.get(qt.term) ?? 0) >= 1) codeHitCount++
        if (!qt.isBigram && idf >= 2.2) highIdfUnigramHitCount++

        // Exact-diacritic channel: matching Vietnamese accents ranks strictly higher than accent-stripped fallback.
        if (qt.exactTerm && exactWeightedTf > 0) {
          const exactIdf = this.exactIdf.get(qt.exactTerm) ?? idf
          const exactSat = (exactWeightedTf * (BM25_K1 + 1)) / (exactWeightedTf + BM25_K1)
          bm25Exact += qt.weight * exactIdf * exactSat
        }
      }
    }

    const baseScore = bm25Folded * FOLDED_CHANNEL_WEIGHT + bm25Exact * EXACT_CHANNEL_WEIGHT
    if (baseScore <= 0) {
      return {
        baseScore: 0,
        adjustedScore: 0,
        matchedConceptIds,
        matchedTerms,
        matchedUnigrams,
        prominentHitCount,
        bodyMultiHitCount,
        codeHitCount,
        highIdfUnigramHitCount,
        matchedOriginalCount,
        matchedExpansionCount,
      }
    }

    // Passage-kind & query-intent multipliers.
    let mult = 1.0
    const { sectionKind, prose, heading } = doc.passage
    const foldedProse = foldVietnamese(prose)
    const foldedHeading = foldVietnamese(heading)

    if (sectionKind === 'pitfalls') {
      mult *= queryKind === 'pitfalls' ? 1.18 : queryKind === 'definition' ? 0.52 : 0.72
    } else if (sectionKind === 'summary') {
      mult *= queryKind === 'definition' ? 0.6 : 0.78
    }

    if (queryKind === 'definition') {
      if (sectionKind === 'intro' && prominentHitCount > 0) mult *= 1.28
      // Prefer passages that explicitly define a matched term ("**X** là ...", "là **X**", "X ( ... )").
      const definesTerm = [...matchedTerms].some(term => {
        if (term.includes('_')) return false
        const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        return new RegExp(`\\b${esc}\\b\\s*(?:la\\b|\\(|:|-|–|—)|\\b(?:la|goi la|do la)\\s+${esc}\\b`).test(foldedProse)
      })
      if (definesTerm) mult *= 1.2
    } else if (queryKind === 'comparison') {
      if (/\b(?:hay|khac|so voi|trong khi|con)\b/.test(foldedHeading) || /\b(?:khac|so voi|trong khi|con|nguoc lai)\b/.test(foldedProse)) {
        mult *= 1.18
      }
      if (matchedConceptIds.size >= 2) mult *= 1.12
    } else if (queryKind === 'howto') {
      if (/\b(?:tinh|buoc|cach|dung|chay|bang|chia|giai|kiem|xu ly|tranh|sua)\b/.test(foldedHeading)
        || /[÷=]|(?:buoc 1|bang |chia cho|cong thuc)/.test(foldedProse)) {
        mult *= 1.16
      }
    }

    return {
      baseScore,
      adjustedScore: baseScore * mult,
      matchedConceptIds,
      matchedTerms,
      matchedUnigrams,
      prominentHitCount,
      bodyMultiHitCount,
      codeHitCount,
      highIdfUnigramHitCount,
      matchedOriginalCount,
      matchedExpansionCount,
    }
  }

  /** Selects 1–3 verbatim whole sentences (<= MAX_EXCERPT_CHARS) most relevant to the query. */
  private pickExcerpt(doc: IndexedPassage, queryTerms: readonly QueryTerm[], queryKind: LibraryQueryKind): string {
    const sentences = doc.passage.sentences
    if (sentences.length === 0) return doc.passage.prose.slice(0, MAX_EXCERPT_CHARS)

    const scores = sentences.map((sentence, idx) => {
      const bag = doc.sentenceTerms[idx]
      let score = 0
      for (const qt of queryTerms) {
        if (bag.has(qt.term)) {
          score += qt.weight * (this.foldedIdf.get(qt.term) ?? 1)
        }
      }
      const folded = foldVietnamese(sentence)
      // Favor early lead sentences slightly when tied, and definitional/formula sentences for definition/how-to.
      if (idx === 0) score += 0.35
      if (queryKind === 'definition' && /\b(?:la|goi la|do la|nghia la)\b|\([^)]{4,}\)/.test(folded)) score += 0.7
      if (queryKind === 'howto' && /[÷=]|(?:bang |chia |dung |cach |buoc )/.test(folded)) score += 0.7
      if (queryKind === 'comparison' && /\b(?:khac|con|trong khi|so voi|hay)\b/.test(folded)) score += 0.7
      // Avoid picking pure intro-to-code lead-ins like "Ví dụ:" or "Duyệt qua từng cặp:" as the sole answer.
      if (sentence.endsWith(':') && sentence.length < 70) score -= 1.2
      return score
    })

    // Pick the strongest non-stub sentence that fits the character budget.
    let bestIdx = 0
    for (let i = 1; i < sentences.length; i++) {
      if (scores[i] > scores[bestIdx]) bestIdx = i
    }
    if (sentences[bestIdx].endsWith(':') && bestIdx + 1 < sentences.length && sentences[bestIdx].length < 70) {
      const combined = `${sentences[bestIdx]} ${sentences[bestIdx + 1]}`
      if (combined.length > MAX_EXCERPT_CHARS) bestIdx += 1
    }

    const picked: number[] = [bestIdx]
    let totalLen = sentences[bestIdx].length

    // If the best sentence starts with a backward pointer ("Đó là...", "Đây là...", "Từ đây..."), include its lead-in first.
    const startsWithRef = /^(?:do la|day la|tu day|nho vay|vi vay|do do|no |chung |cach nay)\b/.test(
      foldVietnamese(sentences[bestIdx]),
    )
    if (startsWithRef && bestIdx > 0) {
      const prev = sentences[bestIdx - 1]
      if (!prev.endsWith(':') && totalLen + 1 + prev.length <= MAX_EXCERPT_CHARS) {
        picked.unshift(bestIdx - 1)
        totalLen += 1 + prev.length
      }
    }

    // Expand forward (preferring contiguous context up to 3 sentences within MAX_EXCERPT_CHARS).
    for (let next = bestIdx + 1; next < sentences.length && picked.length < 3; next++) {
      const sent = sentences[next]
      // Never end the excerpt with a dangling colon lead-in pointing to an omitted code block.
      if (sent.endsWith(':')) break
      const candidateLen = totalLen + 1 + sent.length
      if (candidateLen > MAX_EXCERPT_CHARS) break
      picked.push(next)
      totalLen = candidateLen
    }
    if (picked.length === 1 && bestIdx > 0 && scores[bestIdx - 1] > 0) {
      const prev = sentences[bestIdx - 1]
      if (!prev.endsWith(':') && totalLen + 1 + prev.length <= MAX_EXCERPT_CHARS) {
        picked.unshift(bestIdx - 1)
      }
    }

    return picked.map(i => sentences[i]).join(' ')
  }

  /** The part of one lesson that says most about `rawQuery` (its beginning when none does), without those in `told`; null when nothing is left. */
  lesson(bookId: BookId, day: number, rawQuery: string, told: ReadonlySet<string> = new Set()): LibrarySearchResult | null {
    const queryKind = detectQueryKind(rawQuery)
    const { terms } = this.buildQueryTerms(rawQuery)
    const scored = this.docs
      .filter(doc => doc.passage.bookId === bookId && doc.passage.day === day && !told.has(doc.passage.id))
      .map(doc => ({ doc, score: this.scorePassage(doc, terms, queryKind).adjustedScore }))
    if (scored.length === 0) return null
    const { doc, score } = scored.reduce((best, one) => (one.score > best.score ? one : best))
    const hit: LibrarySearchHit = {
      passage: doc.passage, confidence: 1, rawScore: score, lessonScore: score, excerpt: this.pickExcerpt(doc, terms, queryKind), matchedTerms: [],
    }
    return { hit, named: 'term', secondary: null, topLessons: [hit], confidence: 1, queryKind }
  }

  /**
   * Searches both books and returns the calibrated top hit, an optional close runner-up lesson,
   * and the top 3 distinct lessons.
   */
  search(rawQuery: string): LibrarySearchResult {
    const queryKind = detectQueryKind(rawQuery)
    const { terms, originalConceptCount, hasConceptTerms } = this.buildQueryTerms(rawQuery)
    if (!hasConceptTerms || terms.length === 0) {
      return { hit: null, named: null, secondary: null, topLessons: [], confidence: 0, queryKind }
    }

    // Group scored passages by distinct lesson (bookId:day).
    const byLesson = new Map<string, {
      bestPassage: { doc: IndexedPassage; scored: ReturnType<BookLibraryIndex['scorePassage']> }
      bestBase: { doc: IndexedPassage; scored: ReturnType<BookLibraryIndex['scorePassage']> }
      secondBaseScore: number
      lessonMatchedConcepts: Set<number>
      lessonMatchedTerms: Set<string>
      anyProminent: boolean
      anyHighIdf: boolean
      anyMultiBody: boolean
      anyCodeHit: boolean
    }>()

    for (const doc of this.docs) {
      const scored = this.scorePassage(doc, terms, queryKind)
      if (scored.baseScore <= 0) continue
      const key = `${doc.passage.bookId}:${doc.passage.day}`
      const existing = byLesson.get(key)
      if (!existing) {
        byLesson.set(key, {
          bestPassage: { doc, scored },
          bestBase: { doc, scored },
          secondBaseScore: 0,
          lessonMatchedConcepts: new Set(scored.matchedConceptIds),
          lessonMatchedTerms: new Set(scored.matchedTerms),
          anyProminent: scored.prominentHitCount > 0,
          anyHighIdf: scored.highIdfUnigramHitCount > 0,
          anyMultiBody: scored.bodyMultiHitCount > 0,
          anyCodeHit: scored.codeHitCount > 0,
        })
      } else {
        for (const cid of scored.matchedConceptIds) existing.lessonMatchedConcepts.add(cid)
        for (const t of scored.matchedTerms) existing.lessonMatchedTerms.add(t)
        if (scored.prominentHitCount > 0) existing.anyProminent = true
        if (scored.highIdfUnigramHitCount > 0) existing.anyHighIdf = true
        if (scored.bodyMultiHitCount > 0) existing.anyMultiBody = true
        if (scored.codeHitCount > 0) existing.anyCodeHit = true
        if (scored.adjustedScore > existing.bestPassage.scored.adjustedScore) {
          existing.bestPassage = { doc, scored }
        }
        if (scored.baseScore > existing.bestBase.scored.baseScore) {
          existing.secondBaseScore = existing.bestBase.scored.baseScore
          existing.bestBase = { doc, scored }
        } else if (scored.baseScore > existing.secondBaseScore) {
          existing.secondBaseScore = scored.baseScore
        }
      }
    }

    if (byLesson.size === 0) {
      return { hit: null, named: null, secondary: null, topLessons: [], confidence: 0, queryKind }
    }

    // Compute calibrated confidence per distinct lesson.
    const rankedHits: LibrarySearchHit[] = []
    for (const entry of byLesson.values()) {
      const lessonRaw = entry.bestBase.scored.baseScore + 0.16 * entry.secondBaseScore
      const passageRaw = entry.bestPassage.scored.adjustedScore
      const combinedScore = lessonRaw * 0.55 + passageRaw * 0.45

      // 1. Query concept coverage: if the visitor asked about unknown concepts ("react hook", "kubernetes pod", "docker compose"),
      // unmatched content concepts pull confidence sharply down.
      const matchedConcepts = entry.lessonMatchedConcepts.size
      const coverage = originalConceptCount > 0 ? Math.min(1, matchedConcepts / originalConceptCount) : 0
      const coverageFactor = 0.1 + 0.9 * coverage

      // 2. Structural salience: passing examples in body prose (not in title/heading/bold/code)
      // must not masquerade as taught concepts unless multiple high-IDF terms match with strong coverage.
      let salienceFactor = 1.0
      if (!entry.anyProminent && !entry.anyCodeHit) {
        if (!entry.anyMultiBody) {
          salienceFactor = entry.anyHighIdf ? 0.44 : 0.32
        } else if (coverage < 0.85 || entry.lessonMatchedConcepts.size < 2) {
          salienceFactor = 0.46
        } else if (!entry.anyHighIdf) {
          salienceFactor = 0.56
        } else {
          salienceFactor = 0.72
        }
      } else if (!entry.anyProminent && !entry.anyHighIdf) {
        salienceFactor = 0.72
      }

      // 3. Smooth saturation of BM25F into [0, 1].
      const strength = 1 - Math.exp(-combinedScore / 6.5)
      const confidence = Number(Math.max(0, Math.min(1, strength * coverageFactor * salienceFactor)).toFixed(4))

      rankedHits.push({
        passage: entry.bestPassage.doc.passage,
        confidence,
        rawScore: Number(combinedScore.toFixed(4)),
        lessonScore: Number(lessonRaw.toFixed(4)),
        excerpt: this.pickExcerpt(entry.bestPassage.doc, terms, queryKind),
        matchedTerms: [...entry.lessonMatchedTerms],
      })
    }

    rankedHits.sort((a, b) => b.confidence - a.confidence || b.rawScore - a.rawScore)
    const topLessons = rankedHits.slice(0, 3)
    const best = topLessons[0]
    const named = best ? namesTaughtTerm(rawQuery, best.matchedTerms, this.taughtTerms) : null
    if (!best || best.confidence < LIBRARY_CONFIDENCE_THRESHOLD || !named) {
      return { hit: null, named, secondary: null, topLessons, confidence: best?.confidence ?? 0, queryKind }
    }

    const runnerUp = topLessons[1]
    const secondary =
      runnerUp &&
      runnerUp.confidence >= LIBRARY_CONFIDENCE_THRESHOLD &&
      runnerUp.rawScore >= best.rawScore * 0.78
        ? runnerUp
        : null

    return {
      hit: best,
      named,
      secondary,
      topLessons,
      confidence: best.confidence,
      queryKind,
    }
  }
}
