import { PIP_MOVE_CATALOG } from '../commands/moveCatalog'
import { levelBeside, type Level, type LeveledGame } from '../game/level'
import { hasLesson } from '../library/bookCatalog'
import { foldVietnamese } from '../library/textFold'
import type { BookId } from '../library/types'
import { STUDY_MINUTES } from '../room/studySession'
import type { IntentPrediction } from './intentClassifier'

/*
 * Things asked of PIP itself: 'đọc nhật ký đi', 'study with me for 25 minutes'. The model says which of PIP's commands it is;
 * the words say the rest. In the lab a clear request is done at once, as all of it can be undone as easily; wiping what PIP
 * remembers is not among them.
 */

/** Answered by telling: a question will do as well as a request. */
const TELLS = new Set(['pip diary', 'pip week', 'pip feel', 'pip us', 'pip memory'])
const DOES = new Set([
  'pip game', 'pip says', 'pip seek', 'pip quiz', 'pip read', 'pip focus', 'pip focus stop', 'pip play', 'pip mute', 'pip unmute',
  'pip hide', 'pip show', 'pip sleep', 'pip wake', 'pip auto on', 'pip auto off',
])
/** Less sure than this, PIP only offers it; telling something by mistake does no harm. */
const SURE = { does: 0.5, tells: 0.35 }
/** 'mở sách ở đâu' wants to be told how. */
const ASKS_HOW = /\b(?:o dau|cho nao|la gi|lam sao|sao de|the nao|kieu gi|cach|where|how (?:do|does|can|to)|what (?:is|does|are)|can i)\b/

export const BOOKS: readonly [BookId, RegExp][] = [
  ['ai20k', /\bai ?20 ?k\b|\b20k\b/],
  ['cv', /\bcv\b|computer vision|thi giac may/],
  ['python', /\bpython\b/],
]

const lessonIn = (words: string) => Number(/\b(?:bai|ngay|lesson|day)\s*(?:so\s*)?(\d{1,2})\b/.exec(words)?.[1])

export const GAMES: Readonly<Record<string, LeveledGame>> = { 'pip game': 'rps', 'pip says': 'says', 'pip seek': 'seek' }

/** 'mức khó', 'dễ thôi', 'khó hơn nữa'; 'khó quá' asks for an easier one. Unaccented 'de' and 'vua' are mostly other words ('để', 'vừa nãy'), so those need 'mức'. */
export function levelIn(query: string, game: LeveledGame): Level | null {
  const words = foldVietnamese(query), spelled = query.toLowerCase().normalize('NFC')
  const easy = /(?<!\p{L})dễ(?!\p{L})/u.test(spelled) || /\b(?:(?:muc|kieu|che do) de|easy|easier)\b/.test(words)
  const hard = /(?<!\p{L})khó(?!\p{L})/u.test(spelled) || /\b(?:(?:muc|kieu|che do) kho|hard|harder)\b/.test(words)
  const tooMuch = /\b(de|kho) (?:qua|ec|xiu)\b|\btoo (easy|hard)\b/.exec(words)
  if (tooMuch) return levelBeside(game, tooMuch[1] === 'de' || tooMuch[2] === 'easy' ? 1 : -1)
  const more = /\b(de|kho) hon\b|\b(easi|hard)er\b/.exec(words)
  if (more) return levelBeside(game, more[1] === 'kho' || more[2] === 'hard' ? 1 : -1)
  if (easy !== hard) return easy ? 'easy' : 'hard'
  return /\b(?:(?:muc|kieu|che do) (?:vua|thuong)|binh thuong|normal|medium)\b/.test(words) ? 'normal' : null
}

/** The command with what the request says of it: which book and lesson, for how long, which move. */
export function completeCommand(command: string, query: string): string {
  const words = foldVietnamese(query)
  const game = GAMES[command]
  if (game) {
    const level = levelIn(query, game)
    return level ? `${command} ${level}` : command
  }
  if (command === 'pip read') {
    const book = BOOKS.find(([, name]) => name.test(words))?.[0]
    if (!book) return command
    const lesson = lessonIn(words)
    return hasLesson(book, lesson) ? `${command} ${book} ${lesson}` : `${command} ${book}`
  }
  if (command === 'pip quiz') {
    const book = BOOKS.find(([, name]) => name.test(words))?.[0]
    const lesson = lessonIn(words)
    return book && hasLesson(book, lesson) ? `${command} ${book} ${lesson}` : command
  }
  if (command === 'pip focus') {
    const asked = /\b(?:tieng|hour)\b/.test(words) ? 50 : Number(/\b(\d{1,3})\b/.exec(words)?.[1] ?? 25)
    const nearest = [...STUDY_MINUTES].sort((a, b) => Math.abs(a - asked) - Math.abs(b - asked))[0]
    return `${command} ${nearest}`
  }
  if (command === 'pip play') {
    const move = PIP_MOVE_CATALOG.find(({ id, vi, aliases = [] }) =>
      [id.replace(/_/g, ' '), vi, ...aliases].some(name => ` ${words} `.includes(` ${foldVietnamese(name)} `)))
    return move ? `${command} ${move.id}` : command
  }
  return command
}

/** The command PIP is plainly asked to carry out; null when it is asked something else, or PIP is not sure. */
export function requestedCommand(query: string, { command, confidence, modelReady }: IntentPrediction): string | null {
  if (!modelReady || !command) return null
  const clear = TELLS.has(command)
    ? confidence >= SURE.tells
    : DOES.has(command) && confidence >= SURE.does && !ASKS_HOW.test(foldVietnamese(query))
  if (!clear) return null
  return completeCommand(command, query)
}
