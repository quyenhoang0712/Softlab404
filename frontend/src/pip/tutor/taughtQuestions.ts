import { damerauLevenshteinDistance } from '../commands/commandDistance'
import { foldVietnamese } from '../library/textFold'

/*
 * What visitors teach PIP with their own questions. Told that an answer missed the point, PIP asks what was meant and keeps
 * the question with its meaning; the same question, or one much like it, is then answered with that. Kept in this browser only.
 */

export interface Taught {
  question: string
  /** What it asks about (meanings.ts), or null while PIP has yet to find out. */
  meaning: string | null
  /** What PIP first took it for; null when it had no idea. */
  not: string | null
  at: number
}

const TAUGHT_MAX = 200
const QUESTION_MAX = 300
/** How alike two questions are for one's answer to be the other's, and to be as good as the same question. */
const ALIKE = 0.7
const SAME = 0.95
/** A question PIP could not answer is still what the next one is about for so long. */
const MISSED_FOR_MS = 5 * 60_000

/** Words a question is put with, which say little of what it is about. */
const FRAMING = new Set(
  `là gì làm sao cách thế nào ở đâu cho mình tui tôi t tớ bạn pip ơi à ạ ha hả nhỉ vậy z đi nè nha nhé với được đc không ko k hông hong
  cái của có thì mà để dùng xài biết chỉ giúp dùm giùm muốn cần phải hay như và một trong này kia đó đây ta em anh ai hỏi
  what whats is are how do does did i you can could where which who the an of in on for it this that my me please tell about with and
  should would want need there be have has`.split(/\s+/),
)
const FRAMING_UNMARKED = new Set([...FRAMING].map(foldVietnamese))
/** What turns a question round: with one in each, two questions are not alike whatever else they share. */
const OPPOSITES: readonly (readonly [string, string])[] = [
  ['bat', 'tat'], ['mo', 'dong'], ['mo', 'tat'], ['them', 'xoa'], ['them', 'bo'], ['tang', 'giam'], ['vao', 'ra'], ['viet', 'anh'],
  ['on', 'off'], ['open', 'close'], ['add', 'remove'], ['add', 'delete'], ['start', 'stop'], ['play', 'pause'], ['up', 'down'],
]

interface Word { raw: string; folded: string; weight: number }

export function wordsOf(text: string): Word[] {
  const seen = new Map<string, Word>()
  for (const raw of text.normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    const folded = foldVietnamese(raw)
    if (!seen.has(folded)) seen.set(folded, { raw, folded, weight: FRAMING.has(raw) || (raw === folded && FRAMING_UNMARKED.has(raw)) ? 0.15 : 1 })
  }
  return [...seen.values()]
}

/** The same word, also when one is typed without marks or a long one has a slip in it. 'bàn' and 'bán' are two words. */
function sameWord(a: Word, b: Word): boolean {
  if (a.folded === b.folded) return a.raw === b.raw || a.raw === a.folded || b.raw === b.folded
  return Math.min(a.folded.length, b.folded.length) >= 5 && !/\d/.test(a.folded + b.folded) && damerauLevenshteinDistance(a.folded, b.folded) === 1
}

/** How alike two questions are, 0 to 1: the words they share, those of the subject first. */
export function likeness(one: string, other: string): number {
  const a = wordsOf(one), b = wordsOf(other)
  const has = (words: readonly Word[], folded: string) => words.some(word => word.folded === folded)
  for (const [x, y] of OPPOSITES) {
    if ((has(a, x) && !has(b, x) && has(b, y) && !has(a, y)) || (has(a, y) && !has(b, y) && has(b, x) && !has(a, x))) return 0
  }
  const shared = a.filter(word => b.some(w => sameWord(word, w)))
  // 'bài 12' is not 'bài 13'.
  const numbers = (words: readonly Word[]) => words.filter(word => /\d/.test(word.folded)).map(word => word.folded).sort().join()
  if (numbers(a) !== numbers(b)) return 0
  const weigh = (words: readonly Word[]) => words.reduce((sum, word) => sum + word.weight, 0)
  const all = weigh(a) + weigh(b)
  return all ? (2 * weigh(shared)) / all : 0
}

export class TaughtQuestions {
  private taught: Taught[] = []
  private missed: { question: string; at: number } | null = null

  /** What PIP was taught of this question, or of the one most like it. `same`: it is that very question. */
  recall(question: string): { taught: Taught; same: boolean } | null {
    let best: Taught | null = null
    let top = 0
    for (const one of this.taught) {
      const alike = likeness(question, one.question)
      if (alike > top || (alike === top && best && one.at > best.at)) [best, top] = [one, alike]
    }
    // Nothing but framing ('cái này là gì') says too little to go by, unless it is word for word the same.
    const enough = wordsOf(question).some(word => word.weight === 1) ? ALIKE : SAME
    return best && top >= enough ? { taught: best, same: top >= SAME } : null
  }

  teach(question: string, meaning: string | null, not: string | null, now = Date.now()): void {
    const text = question.trim().slice(0, QUESTION_MAX)
    if (!text) return
    const before = this.taught.find(one => likeness(one.question, text) >= SAME)
    this.taught = [
      ...this.taught.filter(one => one !== before),
      // Put right twice, it is still the first guess that the question by itself leads to.
      { question: text, meaning, not: before?.not && before.not !== meaning ? before.not : not, at: now },
    ].slice(-TAUGHT_MAX)
    if (this.missed && meaning && likeness(this.missed.question, text) >= SAME) this.missed = null
  }

  forget(question: string): void {
    this.taught = this.taught.filter(one => one.question !== question)
  }

  /** The newest first. */
  list(): readonly Taught[] {
    return [...this.taught].reverse()
  }

  /** PIP had no good answer to this one: whoever asked may well put it another way next. */
  noteMissed(question: string, now = Date.now()): void {
    this.missed = { question, at: now }
  }

  /** The question missed just before `answered` went right, once: is it the same one? */
  takeMissed(answered: string, now = Date.now()): string | null {
    const missed = this.missed
    this.missed = null
    return missed && now - missed.at < MISSED_FOR_MS && likeness(missed.question, answered) < SAME ? missed.question : null
  }

  reset(): void {
    this.taught = []
    this.missed = null
  }

  exportState(): readonly Taught[] {
    return this.taught
  }

  importState(saved: unknown, known: (meaning: string) => boolean): void {
    if (!Array.isArray(saved)) return
    const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0
    this.taught = saved.flatMap((one: Partial<Taught> | null) =>
      one && text(one.question) && typeof one.at === 'number' && (one.meaning === null || (text(one.meaning) && known(one.meaning)))
        ? [{ question: one.question.slice(0, QUESTION_MAX), meaning: one.meaning, not: text(one.not) ? one.not : null, at: one.at }]
        : []).slice(-TAUGHT_MAX)
  }
}
