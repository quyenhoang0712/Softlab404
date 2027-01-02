import type { Lang } from '../host'
import { BOOK_IDS } from '../library/bookCatalog'
import { PIP_ANIMATION_IDS } from '../types'
import { LEVELS } from '../game/level'
import { STUDY_MINUTES } from '../room/studySession'

export interface HelpGroup {
  name: string
  vi: string
  en: string
  example: Record<Lang, string>
}

function group(name: string, vi: string, en: string, example: string, exampleEn = example): HelpGroup {
  return { name, vi, en, example: { vi: example, en: exampleEn } }
}

/** Commands for PIP's app on the MacBook in the lab. The Terminal's PIP is a guide: it lists them, and says where to go. */
const LAB = 'lab'

export const groups = [
  group('ask', 'Hỏi về Terminal hoặc sách trên kệ', 'Ask about the Terminal or the books', 'ask làm sao vào phòng 01?', 'ask how do I enter room 01?'),
  group('tutor', 'Bật/tắt gợi ý khi gõ sai lệnh', 'Hints when a command goes wrong', 'tutor on'),
  group('settings', 'Chỉnh cách PIP hoạt động', 'Adjust companion preferences', 'settings auto off'),
  group(LAB, 'Chơi với PIP trong lab, ở app PIP trên MacBook', 'Play with PIP in the lab, in its app on the MacBook', 'play dance'),
]

interface Command {
  group: string
  path: string
  action: string
  vi: string
  en: string
  options: readonly string[]
}

function entry(group: string, path: string, action: string, vi: string, en: string, options: readonly string[] = []): Command {
  return { group, path, action, vi, en, options }
}

export const commands = [
  entry('ask', 'explain', 'explain', 'Giải thích một lệnh, ví dụ pip explain joinroom', 'Explain a command, e.g. pip explain joinroom'),
  entry('ask', 'suggest', 'suggest', 'Gợi ý lệnh tiếp theo', 'Suggest the next command'),
  entry('tutor', 'tutor on', 'tutor on', 'Bật gợi ý sửa lỗi', 'Enable error hints'),
  entry('tutor', 'tutor off', 'tutor off', 'Tắt gợi ý sửa lỗi', 'Disable error hints'),
  entry('ask', 'read', 'read', 'Mở sách trên kệ để đọc (ai20k, python, cv)', 'Open a book from the shelf (ai20k, python, cv)', BOOK_IDS),
  entry('settings', 'settings mute', 'mute', 'Tắt lời thoại', 'Mute dialogue'),
  entry('settings', 'settings unmute', 'unmute', 'Bật lời thoại', 'Unmute dialogue'),
  entry('settings', 'settings hide', 'hide', 'Ẩn PIP', 'Hide PIP'),
  entry('settings', 'settings show', 'show', 'Hiện PIP', 'Show PIP'),
  entry('settings', 'settings sleep', 'sleep', 'Cho PIP ngủ', 'Put PIP to sleep'),
  entry('settings', 'settings wake', 'wake', 'Đánh thức PIP', 'Wake PIP'),
  entry('settings', 'settings auto', 'auto', 'Bật/tắt hành vi tự chủ', 'Toggle autonomous behavior', ['on', 'off']),
  entry('settings', 'settings reset', 'reset', 'Xoá những gì PIP nhớ về bạn, có hỏi lại', 'Erase what PIP remembers of you, after asking'),
  entry(LAB, 'play', 'play', 'Nhờ PIP diễn một động tác', 'Have PIP do a move', ['list', ...PIP_ANIMATION_IDS]),
  entry(LAB, 'game', 'game', 'Chơi oẳn tù tì với PIP', 'Play rock-paper-scissors with PIP', LEVELS),
  entry(LAB, 'says', 'says', 'Chơi “PIP bảo”: chỉ làm theo khi PIP nói “PIP bảo”', 'Play “PIP says”: only do it when PIP says so', LEVELS),
  entry(LAB, 'seek', 'seek', 'Chơi trốn tìm với PIP trong phòng', 'Play hide and seek with PIP in the room', LEVELS),
  entry(LAB, 'focus', 'focus', 'PIP ngồi học cùng bạn theo đồng hồ', 'PIP studies along with you by the clock', [...STUDY_MINUTES.map(String), 'stop']),
  entry(LAB, 'quiz', 'quiz', 'Ôn bài đã đọc và ghi chú cùng PIP', 'Review lessons you read and your notes with PIP', BOOK_IDS),
  entry(LAB, 'week', 'week', 'Tuần này bạn học được gì', 'How your week of study went'),
  entry(LAB, 'feel', 'feel', 'PIP đang cảm thấy gì, vì sao', 'How PIP feels, and why'),
  entry(LAB, 'us', 'us', 'Tình bạn giữa bạn và PIP', 'Your friendship with PIP'),
  entry(LAB, 'diary', 'diary', 'Đọc nhật ký của PIP', 'Read PIP’s diary', ['list']),
  entry(LAB, 'status', 'status', 'Tình trạng của PIP', 'How PIP is doing'),
  entry(LAB, 'memory', 'memory', 'PIP nhớ gì về căn phòng', 'What PIP remembers of the room'),
  entry(LAB, 'stats', 'stats', 'PIP đã học được bao nhiêu', 'How much PIP has learned'),
  entry(LAB, 'model', 'model', 'Mô hình bên trong PIP', 'The model inside PIP'),
]

export const paths = new Map<string, Command>()
for (const cmd of commands) {
  paths.set(cmd.path, cmd)
  paths.set(cmd.action, cmd)
}
const ALIASES: Readonly<Record<string, readonly string[]>> = {
  game: ['rps', 'oan tu ti', 'oẳn tù tì'],
  says: ['simon', 'simon says'],
  seek: ['tron tim', 'trốn tìm', 'hide and seek'],
  read: ['doc', 'đọc'],
  quiz: ['on bai', 'ôn bài', 'quiz me'],
  us: ['bond', 'ban be', 'bạn bè'],
  diary: ['nhat ky', 'nhật ký'],
}
for (const [action, aliases] of Object.entries(ALIASES)) {
  for (const alias of aliases) paths.set(alias, paths.get(action)!)
}

const longestPath = Math.max(...[...paths.keys()].map(path => path.split(' ').length))

export function resolvePipPath(words: readonly string[]) {
  for (let length = Math.min(longestPath, words.length); length > 0; length--) {
    const path = words.slice(0, length).join(' ').toLowerCase()
    const command = paths.get(path)
    if (command) return { command, length }
  }
  return null
}

export const isLabCommand = (command: Command) => command.group === LAB

/** What to type at the Terminal for `command`: one that is for the lab becomes the way into it. */
export function atTerminal(command: string): string {
  const [name, ...words] = command.split(' ')
  const route = name === 'pip' ? resolvePipPath(words) : null
  return route && isLabCommand(route.command) ? 'join lab' : command
}

/** Looking at PIP's data or changing a setting is not something done to PIP: it feels nothing about it. */
const UNFELT = new Set(['mute', 'unmute', 'hide', 'show', 'auto', 'reset', 'feel', 'us', 'status', 'memory', 'stats', 'model'])

export function isUnfeltPipCommand(rawCommand: string): boolean {
  const [name, ...words] = rawCommand.trim().toLowerCase().split(/\s+/)
  return name === 'pip' && UNFELT.has(resolvePipPath(words)?.command.action ?? '')
}

export const PIP_SUBCOMMANDS = [...new Set(['help', ...groups.map(g => g.name), ...paths.keys(), 'auto on', 'auto off'])]

export function buildPipHelpLines(lang: Lang, topic?: string) {
  if (!topic) return [
    { text: lang === 'vi' ? 'Hừm… chọn một nhóm nhé.' : 'Hmph… pick a group.' },
    ...groups.map(g => ({ text: `  pip ${g.name}  ·  ${g[lang]}` })),
    { text: lang === 'vi' ? 'Xem toàn bộ bằng pip help all.' : 'See every command with pip help all.' },
  ]
  const all = topic === 'all'
  const rows = groups.filter(g => all || g.name === topic).flatMap(g => [
    { text: `pip ${g.name}  ·  ${g[lang]}` },
    ...commands.filter(cmd => cmd.group === g.name).map(cmd => {
      const aliases = all ? [...paths].filter(([path, entry]) => entry === cmd && path !== cmd.path).map(([path]) => 'pip ' + path) : []
      const alias = aliases.length ? ' (' + aliases.join(', ') + ')' : ''
      const options = cmd.action === 'play' ? ' [list|' + (lang === 'vi' ? 'tên' : 'name') + ']'
        : cmd.options.length ? ' [' + cmd.options.join('|') + ']' : ''
      return { text: `  pip ${cmd.path}${options}${alias}  ·  ${cmd[lang]}` }
    }),
    { text: `${lang === 'vi' ? 'Ví dụ' : 'Example'} → pip ${g.example[lang]}` },
  ])
  if (all) rows.unshift({ text: 'pip · pip help · pip help all · pip help <' + groups.map(g => g.name).join('|') + '>' })
  return rows
}
