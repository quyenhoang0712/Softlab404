import type { Lang } from '../host'
import type { PipContextValue } from '../PipContext'
import { executePipCommand } from '../commands/pipCommands'
import { resolvePipPath } from '../commands/registry'
import { isBookId } from '../library/bookCatalog'
import { loadBookLibrary } from '../library/libraryLoader'
import { getLastBookmark, getReadingProgress } from '../library/readingProgress'
import type { PipPresence } from '../presence'
import { followUp, type FollowUp, type Topic } from '../tutor/followUp'
import { loadFollowModel, loadIntentModel } from '../tutor/intentClassifier'
import { nameMeaning, readMeaning } from '../tutor/meanings'
import { pickReply } from '../tutor/replies'
import type { Asked, PipTutorEngine } from '../tutor/tutorEngine'
import type { PipAnimationId } from '../types'

/** Longest PIP thinks while what it needs to answer downloads; past this it answers with what it has. */
const LOAD_WAIT_MS = 2500

/** Asked for a dance or a trick and no more, PIP does one of its best. */
const SHOWN_OFF = ['robot_dance', 'backflip', 'twirl', 'jumping_jacks', 'victory', 'clap']

type Words = Record<Lang, string>

// PIP's commands, as its app in the lab shows them. At the Terminal PIP is only a guide.

/** A button in PIP's app. `run` is as typed after 'pip '. */
export interface AppCommand {
  run: string
  label: Words
}

export const PLAY_COMMANDS: readonly AppCommand[] = [
  { run: 'game', label: { vi: 'Oẳn tù tì với PIP', en: 'Rock-paper-scissors with PIP' } },
  { run: 'says', label: { vi: 'Chơi “PIP bảo”', en: 'Play “PIP says”' } },
  { run: 'seek', label: { vi: 'Trốn tìm với PIP', en: 'Hide and seek with PIP' } },
]

export const BOOK_COMMANDS: readonly AppCommand[] = [
  { run: 'read ai20k', label: { vi: 'AI20K', en: 'AI20K' } },
  { run: 'read python', label: { vi: 'Python', en: 'Python' } },
  { run: 'read cv', label: { vi: 'Computer Vision', en: 'Computer Vision' } },
]

/** The one that would change something is the one shown. */
export const STUDY_COMMANDS: { start: AppCommand; stop: AppCommand } = {
  start: { run: 'focus 25', label: { vi: 'Học chung 25 phút', en: 'Study together for 25 minutes' } },
  stop: { run: 'focus stop', label: { vi: 'Dừng buổi học', en: 'Stop studying' } },
}

export const QUIZ_COMMAND: AppCommand = {
  run: 'quiz',
  label: { vi: 'Ôn bài với PIP', en: 'Review with PIP' },
}

export const WEEK_COMMAND: AppCommand = {
  run: 'week',
  label: { vi: 'Tuần này học được gì?', en: 'How did my week go?' },
}

export const TALK_COMMANDS: readonly AppCommand[] = [
  { run: 'feel', label: { vi: 'PIP đang thấy sao?', en: 'How does PIP feel?' } },
  { run: 'us', label: { vi: 'Hai đứa mình thân cỡ nào?', en: 'How close are we?' } },
  { run: 'diary', label: { vi: 'Đọc nhật ký của PIP', en: 'Read PIP’s diary' } },
]

export const BRAIN_COMMANDS: readonly AppCommand[] = [
  { run: 'status', label: { vi: 'Tình trạng hiện giờ', en: 'How it is doing now' } },
  { run: 'memory', label: { vi: 'PIP nhớ gì về căn phòng', en: 'What it remembers of the room' } },
  { run: 'stats', label: { vi: 'PIP đã học được bao nhiêu', en: 'How much it has learned' } },
  { run: 'model', label: { vi: 'Mô hình bên trong', en: 'The model inside' } },
]

/** What PIP is set to: each says what it is when on, and the command that changes it. */
export interface AppSwitch {
  label: Words
  on: (presence: PipPresence) => boolean
  turnOn: string
  turnOff: string
}

export const APP_SWITCHES: readonly AppSwitch[] = [
  { label: { vi: 'PIP nói chuyện', en: 'PIP talks' }, on: p => !p.muted, turnOn: 'unmute', turnOff: 'mute' },
  { label: { vi: 'PIP tự đi dạo', en: 'PIP strolls on its own' }, on: p => p.autoMode, turnOn: 'auto on', turnOff: 'auto off' },
  { label: { vi: 'PIP đang thức', en: 'PIP is awake' }, on: p => !p.asleep, turnOn: 'wake', turnOff: 'sleep' },
  { label: { vi: 'PIP có mặt trong phòng', en: 'PIP is in the room' }, on: p => p.visible, turnOn: 'show', turnOff: 'hide' },
]

/** Things to ask PIP, for whoever does not know where to start. */
export const STARTERS: Record<Lang, readonly string[]> = {
  vi: ['casablanca. là ai?', 'Luyện gõ 10 ngón ở đâu?', 'Agent là gì?', 'Bạn làm được gì?'],
  en: ['Who is casablanca.?', 'Where can I practise typing?', 'What is an agent?', 'What can you do?'],
}

export interface PipReply {
  text: string
  /** A 'pip …' command PIP proposes with it. */
  command: string | null
  animation: PipAnimationId | null
  /** What PIP wants to hear about its answer, so as to learn from it. */
  asks: PipAsks | null
}

/** Whether that was it; what was meant; or whether the question missed just before meant the same. */
export type PipAsks =
  | { kind: 'right'; asked: Asked }
  | { kind: 'which'; asked: Asked; guesses: readonly { meaning: string; name: string }[] }
  | { kind: 'same'; missed: string; meaning: string }

/** What was typed, as the arguments of 'pip …': 'pip <command>' is one, anything else is a question. */
export function readMessage(message: string): string[] {
  const words = message.trim().split(/\s+/)
  // 'pip' and a known command; 'pip ơi, …' is talk.
  if (words.length > 1 && words[0].toLowerCase() === 'pip' && (words[1].toLowerCase() === 'ask' || words[1].toLowerCase() === 'help' || resolvePipPath(words.slice(1)))) return words.slice(1)
  return ['ask', ...words]
}

/** What was said last, for a sentence that leans on it ('bài kế đi'). Kept with the tutor it was said to, never saved. */
interface Talk {
  at: number
  /** The nearest first. */
  topics: readonly Topic[]
  reply: PipReply
  question: string
  meaning: string | null
  /** Passages already read out of the lesson. */
  told: Set<string>
}

const talks = new WeakMap<PipTutorEngine, Talk>()
/** Long enough to read a lesson and come back for the next. */
const TALK_LASTS_MS = 45 * 60_000

const bookmarkTopic = (): Topic | null => {
  const mark = getLastBookmark()
  return mark && { kind: 'done', command: `pip read ${mark.bookId} ${mark.day}` }
}

/** Since PIP opened the book they may have read on: 'bài kế' is the one after where they are now. */
function whereTheyAre(topic: Topic, since: number): Topic {
  const book = topic.kind === 'done' ? /^pip read (\w+)/.exec(topic.command)?.[1] : undefined
  if (!book || !isBookId(book)) return topic
  const { lastLesson, updatedAt } = getReadingProgress().books[book]
  return lastLesson !== null && (updatedAt > since || topic.kind === 'done' && topic.command === `pip read ${book}`)
    ? { kind: 'done', command: `pip read ${book} ${lastLesson}` } : topic
}

/** What `question` leans on, if on anything. `offered` is what PIP proposes on the screen, asked by nobody. */
function readTalk(question: string, talk: Talk | null, offered: string | null): FollowUp | null {
  const topics = [
    ...(offered ? [{ kind: 'offer', command: offered } as const] : []),
    ...(talk?.topics.map(topic => whereTheyAre(topic, talk.at)) ?? []),
  ]
  const found = followUp(question, topics, bookmarkTopic())
  return topics.length > 0 || found?.kind === 'do' ? found : null
}

/** What the next sentence may lean on, after PIP did `command` or answered. */
function topicsAfter(command: string | null, reply: PipReply, asked: Asked | null): readonly Topic[] {
  const offer: readonly Topic[] = reply.command ? [{ kind: 'offer', command: reply.command }] : []
  if (command) return [...offer, { kind: 'done', command }]
  const about = asked?.meaning ? readMeaning(asked.meaning) : null
  return about?.kind === 'lesson' ? [{ kind: 'about', book: about.book, day: about.day }] : [...offer, { kind: 'answer' }]
}

/** Sends `message` to PIP and gives back its answer, instead of having the Terminal's PIP say it. */
export async function askPip(message: string, lang: Lang, pip: () => PipContextValue, offered: string | null = null): Promise<PipReply> {
  const parsed = readMessage(message)
  const typedCommand = parsed[0].toLowerCase() !== 'ask'
  if (!typedCommand) {
    await Promise.race([
      Promise.allSettled([loadIntentModel(), loadFollowModel(), loadBookLibrary()]),
      new Promise(resolve => setTimeout(resolve, LOAD_WAIT_MS)),
    ])
  }
  const now = pip()
  let question = parsed.slice(1).join(' ')
  const before = talks.get(now.tutor)
  const talk = before && Date.now() - before.at < TALK_LASTS_MS ? before : null
  // What the visitor taught PIP about these very words goes first.
  const leans = typedCommand || now.tutor.taught.recall(question) ? null : readTalk(question, talk, offered)
  const keep = (reply: PipReply, change: Partial<Talk>): PipReply => {
    talks.set(now.tutor, { topics: [], question, meaning: null, told: new Set(), ...change, reply, at: Date.now() })
    return reply
  }
  if (leans?.kind === 'repeat' && talk) return keep({ ...talk.reply, asks: null }, talk)
  if (leans?.kind === 'drop') return keep({ text: say('say:dropped', lang), command: null, animation: 'head_tilt', asks: null }, {})
  if (leans?.kind === 'explain' && talk?.meaning) {
    const more = now.tutor.tellMore(talk.meaning, talk.question, talk.told, lang)
    const command = more?.suggestedCommand ?? talk.reply.command
    if (more) return keep({ text: withoutCommand(more.lines.map(line => line.text.trim()), command), command, animation: more.animation, asks: null }, talk)
    if (readMeaning(talk.meaning)?.kind === 'lesson') return keep({ text: say('book:told_all', lang), command, animation: 'head_tilt', asks: null }, { ...talk, topics: command ? [{ kind: 'offer', command }, ...talk.topics] : talk.topics })
  }
  if (leans?.kind === 'ask') question = lang === 'vi' ? `${leans.about} là gì` : `what is ${leans.about}`

  // Asked in words for something PIP does, it does it.
  const wish = leans?.kind === 'do' ? leans.command : typedCommand || leans?.kind === 'ask' ? null : now.tutor.requestIn(question)
  const args = wish ? (wish === 'pip play' ? ['play', SHOWN_OFF[Math.floor(Math.random() * SHOWN_OFF.length)]] : wish.split(' ').slice(1))
    : typedCommand ? parsed : ['ask', ...question.split(' ')]
  const reply: PipReply = { text: '', command: null, animation: null, asks: null }
  const here: PipContextValue = {
    ...now,
    playAnimation: id => { reply.animation = id },
    proposeSuggestion: command => { reply.command = command.startsWith('pip ') ? command : null },
    moveToAndSpeak: () => {},
  }
  const typed = `pip ${args.join(' ')}`
  now.recordTerminalCommand(typed, 'ok')
  const lines = executePipCommand(args, lang, here, 'lab')
  now.observeTerminalResult(typed, lines.some(line => line.tone === 'error'), lang)
  const asked = args[0].toLowerCase() === 'ask'
  const command = asked ? null : commandWords(args)
  // A move speaks for itself: PIP does it right there.
  if (args.length > 1 && resolvePipPath(args)?.command.action === 'play' && reply.animation) {
    reply.text = lang === 'vi' ? 'Coi nè!' : 'Watch this!'
    return keep(reply, { topics: topicsAfter(command, reply, null) })
  }
  // Tables keep their indent; talk needs none.
  reply.text = withoutCommand(lines.map(line => (asked ? line.text.trim() : line.text.replace(/^\[ OK \] /, ''))), reply.command)
  const done = wish && pickReply(`done:${wish}`)
  if (done) reply.text = done[lang]
  const about = asked ? now.tutor.asked : null
  if (about) reply.asks = about.meaning ? { kind: 'right', asked: about } : whichOne(about, lang, now)
  return keep(reply, { topics: topicsAfter(command, reply, about), meaning: about?.meaning ?? null, told: new Set(about?.passage ? [about.passage] : []) })
}

/** 'pip on bai' is 'pip quiz': by its own name, whichever way it was typed. */
function commandWords(args: readonly string[]): string | null {
  const route = resolvePipPath(args.map(word => word.toLowerCase()))
  return route && ['pip', route.command.action, ...args.slice(route.length)].join(' ').toLowerCase()
}

/** The command is a button under the answer. */
const withoutCommand = (lines: readonly string[], command: string | null) =>
  lines.filter(text => !(command && text.trimEnd().endsWith(`: ${command}`))).join('\n')

function whichOne(asked: Asked, lang: Lang, pip: PipContextValue): PipAsks | null {
  const guesses = pip.tutor.guess(asked.question, asked.meaning).map(meaning => ({ meaning, name: nameMeaning(meaning, lang) }))
  return guesses.length > 0 ? { kind: 'which', asked, guesses } : null
}

const say = (key: string, lang: Lang) => pickReply(key)![lang]
const TITLE_MAX = 40

/** The answer was what they wanted to know. If PIP missed the question before, it asks whether that was the same one. */
export function answerWasRight({ question, meaning }: Asked, lang: Lang, pip: PipContextValue): PipReply {
  pip.tutor.teaching.recordOutcome(1)
  const missed = meaning && readMeaning(meaning) && pip.tutor.taught.takeMissed(question)
  if (!missed) return { text: say('taught:right', lang), command: null, animation: 'happy', asks: null }
  const title = missed.length > TITLE_MAX ? `${missed.slice(0, TITLE_MAX).trimEnd()}…` : missed
  return { text: say('taught:same', lang).replace('{question}', () => title), command: null, animation: 'curious', asks: { kind: 'same', missed, meaning } }
}

/** It was not: PIP asks what they meant. */
export function answerWasWrong(asked: Asked, lang: Lang, pip: PipContextValue): PipReply {
  pip.tutor.teaching.recordOutcome(-1)
  pip.tutor.taught.noteMissed(asked.question)
  const asks = whichOne(asked, lang, pip)
  if (!asks) pip.tutor.taught.teach(asked.question, null, asked.meaning)
  return { text: say(asks ? 'taught:which' : 'taught:no_guess', lang), command: null, animation: 'head_tilt', asks }
}

/** They meant `meaning`, or none of what PIP offered (null): it keeps that, and answers. */
export function teachPip({ question, meaning: not }: Asked, meaning: string | null, lang: Lang, pip: PipContextValue): PipReply {
  pip.tutor.taught.teach(question, meaning, not)
  const answer = meaning && pip.tutor.answerMeaning(meaning, question, lang, pip.mood?.feelings)
  if (!answer) return { text: say('taught:no_guess', lang), command: null, animation: 'thinking', asks: null }
  const command = answer.suggestedCommand?.startsWith('pip ') ? answer.suggestedCommand : null
  return {
    text: withoutCommand([say('taught:learned', lang), ...answer.lines.map(line => line.text.trim())], command),
    command,
    animation: 'celebration',
    asks: null,
  }
}

/** The question PIP missed was the same one, put another way. */
export function teachPipSame(missed: string, meaning: string, lang: Lang, pip: PipContextValue): PipReply {
  pip.tutor.taught.teach(missed, meaning, null)
  return { text: say('taught:noted', lang), command: null, animation: 'celebration', asks: null }
}
