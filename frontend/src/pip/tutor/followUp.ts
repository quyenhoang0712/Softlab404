import { BOOK_LESSON_NUMBERS, hasLesson, isBookId } from '../library/bookCatalog'
import { foldVietnamese } from '../library/textFold'
import type { BookId } from '../library/types'
import { STUDY_MINUTES } from '../room/studySession'
import { classifyTutorIntent, scoreFollowUp } from './intentClassifier'
import { BOOKS, GAMES, levelIn, requestedCommand } from './pipRequests'

/*
 * Sentences that only mean something after the one before: 'bài kế đi', 'giải thích lại coi', 'ván nữa'. A small model
 * (pip-ml/tutor/train_follow_ups.py) says what kind of sentence it is; what was just done says which kinds make sense, and
 * what they come to. 'tiếp đi' is the next lesson after a lesson, and another round after a game.
 */

/** What was just done or talked about. */
export type Topic =
  /** PIP did it. */
  | { kind: 'done'; command: string }
  /** PIP proposed it: a yes or a no may come back. */
  | { kind: 'offer'; command: string }
  /** PIP answered out of this lesson. */
  | { kind: 'about'; book: BookId; day: number }
  /** PIP answered something else. */
  | { kind: 'answer' }

export type FollowUp =
  | { kind: 'do'; command: string }
  /** The same thing, more of it or put another way. */
  | { kind: 'explain' }
  | { kind: 'repeat' }
  /** Never mind. */
  | { kind: 'drop' }
  /** The same question about something else, in the visitor's own words. */
  | { kind: 'ask'; about: string }

/** As likely as this, and likelier than a sentence of its own. */
const SURE = 0.3
const MAX_WORDS = 10
/** 'khó hơn đi', 'dễ thôi': no longer than this, a level named after a game is for that game. */
const LEVEL_WORDS = 6
/** 'trốn tìm mức khó' while PIP offers another game, or 'đố tui câu khó', is not about that one. */
const NAMES: Readonly<Record<string, RegExp>> = {
  'pip game': /\b(?:oan tu ti|keo bua bao|bua bao keo|bua keo bao|rock paper|rps)\b/,
  'pip says': /\b(?:pip (?:bao|says?)|simon)\b/,
  'pip seek': /\b(?:tron|hide|seek)\b/,
  other: /\b(?:do tui|do toi|do minh|cau|hoi|quiz|question|lenh|command|doc|hoc|giai thich|explain)\b/,
}
const namesAnother = (message: string, last: string) => {
  const words = foldVietnamese(message)
  return Object.entries(NAMES).some(([command, name]) => command !== last && name.test(words))
}

/** The intent model at least this sure that it is one of these, the sentence has a meaning of its own. */
const OWN_SURE = 0.87
const OWN_COMMANDS = new Set([
  'pip diary', 'pip feel', 'pip us', 'pip memory', 'pip game', 'pip says', 'pip seek', 'pip play', 'pip read', 'pip quiz',
  'pip focus', 'pip focus stop', 'pip mute', 'pip hide', 'say:love', 'say:goodbye', 'say:how_are_you', 'say:cv', 'say:contact',
])
const OWN_INTENTS = new Set(['command_explanation', 'command_syntax', 'typo_correction', 'error_recognition', 'unknown_unsupported'])

const UNDONE: Readonly<Record<string, string>> = {
  'pip mute': 'pip unmute', 'pip unmute': 'pip mute', 'pip hide': 'pip show', 'pip show': 'pip hide',
  'pip sleep': 'pip wake', 'pip wake': 'pip sleep', 'pip auto on': 'pip auto off', 'pip auto off': 'pip auto on',
}
/** What there is another go of. */
const REPEATABLE = new Set(['game', 'says', 'seek', 'quiz', 'play'])

/** The lesson before (-1) or after (1) in the same book; the book's numbers have gaps. */
export function lessonBeside(book: BookId, day: number, by: 1 | -1): number | null {
  const numbers = BOOK_LESSON_NUMBERS[book]
  return (by > 0 ? numbers.find(n => n > day) : [...numbers].reverse().find(n => n < day)) ?? null
}

type Meant = FollowUp | null
/** What each kind of sentence comes to after `topic`. */
type Ways = Partial<Record<string, () => Meant>>
interface Said { number: number | null; book: BookId | null }

const does = (command: string): FollowUp => ({ kind: 'do', command })
const drop = (): FollowUp => ({ kind: 'drop' })

function readingWays(book: BookId | null, day: number | null, said: Said): Ways {
  const ways: Ways = { book: () => said.book && does(`pip read ${said.book}`) }
  if (!book) return ways
  const open = (lesson: number | null) => (lesson !== null && hasLesson(book, lesson) ? does(`pip read ${book} ${lesson}`) : null)
  ways.number = () => open(said.number)
  if (day === null) return ways
  return {
    ...ways,
    next: () => open(lessonBeside(book, day, 1)),
    previous: () => open(lessonBeside(book, day, -1)),
    open: () => open(day),
    quiz: () => does(`pip quiz ${book} ${day}`),
  }
}

function studyWays(minutes: number, { number }: Said): Ways {
  const at = STUDY_MINUTES.findIndex(n => n === minutes)
  const by = (step: number) => () => does(`pip focus ${STUDY_MINUTES[Math.min(Math.max(at + step, 0), STUDY_MINUTES.length - 1)]}`)
  const stop = () => does('pip focus stop')
  return {
    number: () => (number === null ? null : does(`pip focus ${[...STUDY_MINUTES].sort((a, b) => Math.abs(a - number) - Math.abs(b - number))[0]}`)),
    longer: by(1), shorter: by(-1), stop, no: stop,
  }
}

function waysAfter(topic: Topic, said: Said): Ways {
  const more: Ways = { explain: () => ({ kind: 'explain' }), repeat: () => ({ kind: 'repeat' }) }
  if (topic.kind === 'answer') return more
  if (topic.kind === 'about') return { ...more, ...readingWays(topic.book, topic.day, said) }
  const [, action, value, day] = topic.command.split(' ')
  const book = value && isBookId(value) ? value : null
  const read = action === 'read' || (action === 'quiz' && book) ? readingWays(book, day ? Number(day) : null, said) : {}
  if (topic.kind === 'offer') {
    const yes = () => does(topic.command)
    return { ...read, yes, open: yes, no: drop, stop: drop }
  }
  if (UNDONE[topic.command]) {
    const undo = () => does(UNDONE[topic.command])
    return { undo, no: undo, stop: undo }
  }
  if (action === 'focus' && value !== 'stop') return studyWays(Number(value ?? 25), said)
  if (action === 'diary') {
    const older = () => does(`pip diary ${Number(value ?? 1) + 1}`)
    return { next: older, previous: older, no: drop }
  }
  if (!REPEATABLE.has(action)) return { ...read, no: drop, stop: drop }
  const again = () => does(topic.command)
  return { ...read, again, next: again, no: drop, stop: drop }
}

/** Numbers and names of books stand aside as 'nnn' and 'bbb', as in training: what kind of sentence it is does not hang on which. */
function takeOut(message: string, reading: BookId | null, studying: boolean): { text: string; said: Said } {
  const said: Said = { number: null, book: null }
  // Folding keeps every letter in its place, so what is found in one is cut out of the other.
  let text = message.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim()
  const cut = (found: RegExp, by: string): string | null => {
    const match = found.exec(foldVietnamese(text))
    if (!match) return null
    text = `${text.slice(0, match.index)}${by}${text.slice(match.index + match[0].length)}`
    return match[0]
  }
  if (!studying) said.book = BOOKS.find(([, name]) => cut(name, 'bbb') !== null)?.[0] ?? null
  if (studying) {
    if (cut(/\bnua (?:tieng|gio)\b|\bhalf an hour\b/, 'nnn phút')) said.number = 30
    else if (cut(/\b(?:mot|1|2|hai) (?:tieng|gio)\b|\b(?:an|one|1|2|two) hours?\b/, 'nnn phút')) said.number = 60
  }
  if (reading && !said.book) {
    const numbers = BOOK_LESSON_NUMBERS[reading]
    if (cut(/\bdau tien\b|\b(?<=bai )dau\b|\bfirst\b/, 'nnn')) said.number = numbers[0]
    else if (cut(/\b(?<=bai )cuoi(?: cung)?\b|\bfinal\b/, 'nnn')) said.number = numbers[numbers.length - 1]
  }
  const number = said.number === null ? cut(/\b\d{1,3}\b/, 'nnn') : null
  if (number && !studying && /nnn (?:phut|phút|p|tiếng|tieng|min)/.test(text)) return { text, said }
  if (number) said.number = Number(number)
  return { text, said }
}

/** 'còn pooling thì sao', 'what about dropout': what is asked about, as it was typed. */
function askedInstead(message: string): string | null {
  const text = message.normalize('NFC').trim().replace(/[?!.…\s]+$/, '')
  const found = /^(?:(?:the|vay|a|ok|and|roi)\s+)*(?:con|what about|how about)\s+(?:(?:cai|vu|ve|phan|khuc)\s+)?(.+?)(?:\s+thi\s+sao)?$/.exec(foldVietnamese(text))
  const about = found?.[1]
  if (!about || about.split(' ').length > 4 || /\b(?:gi|nua|khong|ko|bao|ai|nao|tro|may)\b/.test(about)) return null
  const from = found[0].lastIndexOf(about)
  return text.slice(from, from + about.length)
}

/** 'bài kế đi' is about books, whatever was done last. */
const SPEAKS_OF_BOOKS = /\b(?:bai|cuon|sach|chuong|lesson|chapter|book)\b/

function bookOf(topic: Topic): BookId | null {
  if (topic.kind === 'about') return topic.book
  const book = topic.kind === 'answer' ? undefined : /^pip (?:read|quiz) (\w+)/.exec(topic.command)?.[1]
  return book && isBookId(book) ? book : null
}

const isReading = (topic: Topic) => topic.kind === 'about' || (topic.kind !== 'answer' && topic.command.startsWith('pip read'))

/**
 * What `message` asks for after `topics`, the nearest first; null when it stands on its own. `bookmark` is the lesson last
 * read, for when books are spoken of and nothing said before was about one.
 */
export function followUp(message: string, topics: readonly Topic[], bookmark: Topic | null = null): FollowUp | null {
  if (message.trim().split(/\s+/).length > MAX_WORDS) return null
  const ofBooks = SPEAKS_OF_BOOKS.test(foldVietnamese(message))
  let near = topics
  if (ofBooks || topics.length === 0) {
    const reading = topics.filter(isReading)
    near = [...(reading.length > 0 || !bookmark ? reading : [bookmark]), ...topics.filter(topic => !isReading(topic))]
  }
  if (near.length === 0) return null
  const last = near[0].kind === 'done' || near[0].kind === 'offer' ? near[0].command.split(' ').slice(0, 2).join(' ') : ''
  const level = GAMES[last] && !ofBooks && message.trim().split(/\s+/).length <= LEVEL_WORDS ? levelIn(message, GAMES[last]) : null
  if (level && !namesAnother(message, last)) return does(`${last} ${level}`)
  const reading = near.map(bookOf).find(book => book !== null) ?? null
  // '50 đi' while the clock runs is minutes, also with a book on offer.
  const clock = ofBooks ? undefined : near.find(topic => topic.kind === 'done' && /^pip focus(?: \d+)?$/.test(topic.command))
  const { text, said } = takeOut(message, reading, clock !== undefined)
  const answered = near.some(topic => topic.kind === 'about' || topic.kind === 'answer')
  const about = answered && !said.book && said.number === null ? askedInstead(message) : null
  if (about) return { kind: 'ask', about }
  const scores = scoreFollowUp(text)
  if (!scores) return null
  const ways: Ways = Object.assign({}, ...[...near].reverse().map(topic => waysAfter(topic, said)))
  if (clock) ways.number = waysAfter(clock, said).number
  const [best, score] = Object.keys(ways).map(kind => [kind, scores[kind] ?? 0] as const).reduce((a, b) => (b[1] > a[1] ? b : a))
  if (score < SURE || score <= scores.own) return null
  const meant = ways[best]!()
  // 'cuốn cv' is the book; 'cho xem cv' is not.
  if (best === 'book' && ofBooks) return meant
  return meant && standsAlone(message, meant) ? null : meant
}

function standsAlone(message: string, meant: FollowUp): boolean {
  const read = classifyTutorIntent(message)
  const { intent, command, confidence } = read
  // 'dừng đồng hồ học lại' is no 'never mind' while there is something it asks for.
  if (meant.kind === 'drop' && requestedCommand(message, read)) return true
  if (confidence < OWN_SURE) return false
  // 'trốn lại đi' after hide and seek is hide and seek both ways.
  const same = command !== null && meant.kind === 'do' && meant.command.startsWith(command)
  return !same && (OWN_INTENTS.has(intent) || (command !== null && OWN_COMMANDS.has(command)))
}
