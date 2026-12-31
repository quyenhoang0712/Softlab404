import type { Lang } from '../host'
import type { PipContextValue } from '../PipContext'
import { executePipCommand } from '../commands/pipCommands'
import { resolvePipPath } from '../commands/registry'
import { loadBookLibrary } from '../library/libraryLoader'
import type { PipPresence } from '../presence'
import { loadIntentModel } from '../tutor/intentClassifier'
import type { PipAnimationId } from '../types'

/** Longest PIP thinks while what it needs to answer downloads; past this it answers with what it has. */
const LOAD_WAIT_MS = 2500

type Words = Record<Lang, string>

/*
 * PIP's commands that do something here in the room. Those for the Terminal (its lessons, PIP's walks round it) stay
 * there.
 */

/** A button in PIP's app. `run` is as typed after 'pip '. */
export interface AppCommand {
  run: string
  label: Words
}

export const PLAY_COMMAND: AppCommand = { run: 'game', label: { vi: 'Oẳn tù tì với PIP', en: 'Rock-paper-scissors with PIP' } }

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
}

/** What was typed, as the arguments of 'pip …': 'pip <command>' is one, anything else is a question. */
export function readMessage(message: string): string[] {
  const words = message.trim().split(/\s+/)
  // 'pip' and a known command; 'pip ơi, …' is talk.
  if (words.length > 1 && words[0].toLowerCase() === 'pip' && (words[1].toLowerCase() === 'ask' || words[1].toLowerCase() === 'help' || resolvePipPath(words.slice(1)))) return words.slice(1)
  return ['ask', ...words]
}

/** Sends `message` to PIP and gives back its answer, instead of having the Terminal's PIP say it. */
export async function askPip(message: string, lang: Lang, pip: () => PipContextValue): Promise<PipReply> {
  const args = readMessage(message)
  if (args[0].toLowerCase() === 'ask') {
    await Promise.race([
      Promise.allSettled([loadIntentModel(), loadBookLibrary()]),
      new Promise(resolve => setTimeout(resolve, LOAD_WAIT_MS)),
    ])
  }
  const reply: PipReply = { text: '', command: null, animation: null }
  const now = pip()
  const here: PipContextValue = {
    ...now,
    playAnimation: id => { reply.animation = id },
    proposeSuggestion: command => { reply.command = command.startsWith('pip ') ? command : null },
    moveToAndSpeak: () => {},
  }
  const typed = `pip ${args.join(' ')}`
  now.recordTerminalCommand(typed, 'ok')
  const lines = executePipCommand(args, lang, here)
  now.observeTerminalResult(typed, lines.some(line => line.tone === 'error'), lang)
  const asked = args[0].toLowerCase() === 'ask'
  // A move speaks for itself: PIP does it right there.
  if (args.length > 1 && resolvePipPath(args)?.command.action === 'play' && reply.animation) {
    reply.text = lang === 'vi' ? 'Coi nè!' : 'Watch this!'
    return reply
  }
  reply.text = lines
    // Tables keep their indent; talk needs none.
    .map(line => (asked ? line.text.trim() : line.text.replace(/^\[ OK \] /, '')))
    // The command is a button under the answer.
    .filter(text => !(reply.command && text.trimEnd().endsWith(`: ${reply.command}`)))
    .join('\n')
  return reply
}
