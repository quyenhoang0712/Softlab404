import { type InteractiveId, INTERACTIVE_REGISTRY, type Lang } from '../host'
import { getBookMeta, hasLesson, isBookId } from '../library/bookCatalog'
import { findLoadedLesson, searchLoadedBooks } from '../library/libraryLoader'
import { hasDiacritics } from '../library/textFold'
import type { BookId } from '../library/types'
import { HOW_TO } from '../room/howToData'
import { getCommandKnowledge } from './knowledgeBase'
import { REPLIES } from './replies'
import { likeness, type Taught, wordsOf } from './taughtQuestions'

/*
 * What a question can be about, as far as PIP has an answer: a thing in the lab (or one step of using it), a lesson in a
 * book, a command. Written as text, so that it can be saved: 'thing:turntable', 'thing:turntable:0', 'lesson:ai20k:12',
 * 'command:join lab'. Small talk ('say:contact') is what a question may wrongly be taken for, never what PIP is taught.
 */

export type Meaning =
  | { kind: 'thing'; object: InteractiveId; step: number | null }
  | { kind: 'lesson'; book: BookId; day: number }
  | { kind: 'command'; command: string }

export const thingMeaning = (object: InteractiveId, step: number | null) => `thing:${object}${step === null ? '' : `:${step}`}`
export const lessonMeaning = (book: string, day: number) => `lesson:${book}:${day}`
/** Nothing for a command PIP has no words of its own for. */
export const commandMeaning = (command: string | null) => (command && COMMANDS.includes(command) ? `command:${command}` : undefined)

/** The commands PIP answers with: in the replies, next to small talk ('say:…') and lines for one occasion ('miss:…'). */
const COMMANDS: readonly string[] = Object.keys(REPLIES).filter(key => !key.includes(':') && getCommandKnowledge(key.split(' ')[0]))

/** What a saved meaning stands for; null when the room, the books or the commands have it no more. */
export function readMeaning(meaning: string): Meaning | null {
  const [kind, name, number] = meaning.split(':')
  if (kind === 'command') return COMMANDS.includes(name) ? { kind, command: name } : null
  if (kind === 'lesson') return isBookId(name) && hasLesson(name, Number(number)) ? { kind, book: name, day: Number(number) } : null
  if (kind !== 'thing' || !Object.hasOwn(HOW_TO, name)) return null
  const object = name as InteractiveId
  if (number === undefined) return { kind, object, step: null }
  return HOW_TO[object]?.steps[Number(number)] ? { kind, object, step: Number(number) } : null
}

/** What PIP calls it, in a few words. */
export function nameMeaning(meaning: string, lang: Lang): string {
  const about = readMeaning(meaning)
  if (!about) return ''
  if (about.kind === 'command') return lang === 'vi' ? `Lệnh ${about.command}` : `The ${about.command} command`
  if (about.kind === 'thing') return INTERACTIVE_REGISTRY[about.object].name[lang]
  const book = getBookMeta(about.book)
  const title = findLoadedLesson(about.book, about.day, '')?.hit?.passage.lessonTitle
  return [book.name, title ?? `${book.unit[lang]} ${about.day}`].join(' · ')
}

/** Every thing and command with the words PIP uses about it, in both languages. Made on the first wrong answer. */
let subjects: { meaning: string; words: ReadonlySet<string> }[] | null = null
/** How much a word tells them apart, by the word. */
const rarity = new Map<string, number>()

function readSubjects() {
  if (subjects) return subjects
  // Each word as it is written and without its marks, for questions typed either way.
  const words = (texts: readonly string[]) => new Set(wordsOf(texts.join(' ')).flatMap(word => [word.raw, unmarked(word.folded)]))
  subjects = [
    ...Object.entries(HOW_TO).map(([id, know]) => {
      const { name, description } = INTERACTIVE_REGISTRY[id as InteractiveId]
      return { meaning: thingMeaning(id as InteractiveId, null), words: words([name.vi, name.en, description.vi, description.en, ...know.what, ...know.steps.flat()]) }
    }),
    ...COMMANDS.map(command => ({
      meaning: `command:${command}`,
      words: words([command, ...REPLIES[command].flatMap(reply => [reply.vi, reply.en])]),
    })),
  ]
  for (const subject of subjects) for (const word of subject.words) rarity.set(word, (rarity.get(word) ?? 0) + 1)
  for (const [word, count] of rarity) rarity.set(word, Math.log(1 + subjects.length / count))
  return subjects
}

/** A word without its marks, kept apart from one that has none: 'gia' is what 'giá' and 'gia' are typed as. */
const unmarked = (folded: string) => `~${folded}`

const GUESSES = 4
/** Less than this much of the question in it, or of what the best guess has, and it is no guess. */
const GUESS_FROM = 0.35
const NEXT_TO_BEST = 0.6
const LESSON_FROM = 0.45

/** What else `question` may be about, the likeliest first; never `not`. */
export function guessMeanings(question: string, not: string | null, taught: readonly Taught[]): string[] {
  const all = readSubjects()
  const marked = hasDiacritics(question)
  const asked = wordsOf(question).filter(word => word.weight === 1).map(word => (marked ? word.raw : unmarked(word.folded)))
  const scores = new Map<string, number>()
  const offer = (meaning: string, score: number) => {
    if (meaning !== not && score >= GUESS_FROM && score > (scores.get(meaning) ?? 0)) scores.set(meaning, score)
  }
  const weigh = (words: readonly string[]) => words.reduce((sum, word) => sum + (rarity.get(word) ?? Math.log(1 + all.length)), 0)
  const whole = weigh(asked)
  if (whole > 0) for (const { meaning, words } of all) offer(meaning, weigh(asked.filter(word => words.has(word))) / whole)
  // The books are long: something in them has to do with nearly anything, so the question has to name what they teach.
  const books = searchLoadedBooks(question)
  if (books?.named) for (const { passage, confidence } of books.topLessons) {
    if (confidence >= LESSON_FROM) offer(lessonMeaning(passage.bookId, passage.day), confidence)
  }
  for (const one of taught) if (one.meaning) offer(one.meaning, likeness(question, one.question))
  const ranked = [...scores].sort((a, b) => b[1] - a[1]).slice(0, GUESSES)
  return ranked.filter(([, score]) => score >= ranked[0][1] * NEXT_TO_BEST).map(([meaning]) => meaning)
}
