import type { Lang } from '../../../../i18n'
import type { PipContextValue } from '../../../../pip/PipContext'
import { executePipCommand } from '../../../../pip/commands/pipCommands'
import { resolvePipPath } from '../../../../pip/commands/registry'
import { loadBookLibrary } from '../../../../pip/library/libraryLoader'
import type { PipPresence } from '../../../../pip/presence'
import { loadIntentModel } from '../../../../pip/tutor/intentClassifier'
import type { PipAnimationId } from '../../../../pip/types'

/** Longest PIP thinks while what it needs to answer downloads; past this it answers with what it has. */
const LOAD_WAIT_MS = 2500

type Words = Record<Lang, string>

export interface AppCommand {
  /** As typed after 'pip '. */
  run: string
  /** What it does, where the command list's own words do not say which of its options this is. */
  label?: Words
  /** Only while it would change something. */
  when?: (presence: PipPresence) => boolean
}

/** PIP's commands that do something here in the room. Those for the Terminal (its lessons, PIP's walks round it) stay there. */
export const APP_COMMANDS: readonly { title: Words; commands: readonly AppCommand[] }[] = [
  {
    title: { vi: 'Chơi với PIP', en: 'Play with PIP' },
    commands: [{ run: 'game', label: { vi: 'Oẳn tù tì với PIP', en: 'Rock-paper-scissors with PIP' } }],
  },
  {
    title: { vi: 'Học cùng PIP', en: 'Study with PIP' },
    commands: [
      { run: 'read ai20k', label: { vi: 'Mở sách AI20K', en: 'Open the AI20K book' } },
      { run: 'read python', label: { vi: 'Mở sách Python', en: 'Open the Python book' } },
      { run: 'read cv', label: { vi: 'Mở sách Computer Vision', en: 'Open the Computer Vision book' } },
      { run: 'focus 25', label: { vi: 'Ngồi học chung 25 phút', en: 'Study together for 25 minutes' } },
      { run: 'focus stop', label: { vi: 'Nghỉ học', en: 'Stop studying' } },
    ],
  },
  {
    title: { vi: 'Hỏi thăm PIP', en: 'Get to know PIP' },
    commands: [{ run: 'feel' }, { run: 'us' }, { run: 'diary' }],
  },
  {
    title: { vi: 'Bật tắt', en: 'Switches' },
    commands: [
      { run: 'mute', when: p => !p.muted },
      { run: 'unmute', when: p => p.muted },
      { run: 'sleep', when: p => p.visible && !p.asleep },
      { run: 'wake', when: p => p.asleep },
      { run: 'hide', when: p => p.visible },
      { run: 'show', when: p => !p.visible },
      { run: 'auto off', label: { vi: 'Đừng tự đi lung tung', en: 'No strolling on its own' }, when: p => p.autoMode },
      { run: 'auto on', label: { vi: 'Cho tự do đi chơi', en: 'Free to stroll' }, when: p => !p.autoMode },
    ],
  },
  {
    title: { vi: 'Bộ não của PIP', en: 'PIP’s brain' },
    commands: [{ run: 'status' }, { run: 'model' }, { run: 'stats' }, { run: 'memory' }],
  },
]

export function commandLabel({ run, label }: AppCommand, lang: Lang): string {
  return (label ?? resolvePipPath(run.split(' '))!.command)[lang]
}

/** Things to ask PIP, for whoever does not know where to start. */
export const STARTERS: Record<Lang, readonly string[]> = {
  vi: ['Hôm nay bạn thế nào?', 'Agent là gì?', 'Embedding là gì?', 'Bạn làm được gì?'],
  en: ['How are you today?', 'What is an agent?', 'What is an embedding?', 'What can you do?'],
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
