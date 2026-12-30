import type { Lang } from '../../i18n'
import { BOOK_IDS, BOOK_LESSON_NUMBERS } from '../library/bookCatalog'
import { PIP_ANIMATION_IDS } from '../types'
import { INTERACTIVE_LESSONS } from '../tutor/lessons'
import { STUDY_MINUTES } from '../studySession'

export interface HelpGroup {
  name: string
  vi: string
  en: string
  example: Record<Lang, string>
}

function group(name: string, vi: string, en: string, example: string, exampleEn = example): HelpGroup {
  return { name, vi, en, example: { vi: example, en: exampleEn } }
}

export const groups = [
  group('ask', 'Hỏi về Terminal hoặc sách trên kệ', 'Ask about the Terminal or the books', 'ask làm sao vào phòng 01?', 'ask how do I enter room 01?'),
  group('tutor', 'Học lệnh và theo dõi tiến độ', 'Practice commands and track progress', 'tutor lesson 1'),
  group('interact', 'Chơi và di chuyển cùng PIP', 'Play and move with PIP', 'interact play dance'),
  group('settings', 'Chỉnh cách PIP hoạt động', 'Adjust companion preferences', 'settings auto off'),
  group('ml', 'Tìm hiểu mô hình học máy', 'Explore learning and predictions', 'ml model'),
  group('dev', 'Trạng thái và chẩn đoán', 'Status and diagnostics', 'dev status'),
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
  entry('tutor', 'tutor lesson', 'lesson', 'Chọn bài học', 'Choose a lesson', INTERACTIVE_LESSONS.map(l => String(l.number))),
  entry('tutor', 'tutor practice', 'practice', 'Luyện tập', 'Practice'),
  entry('tutor', 'tutor progress', 'progress', 'Xem tiến độ', 'View progress'),
  entry('tutor', 'tutor skills', 'skills', 'Xem kỹ năng', 'View skills'),
  entry('interact', 'interact feel', 'feel', 'PIP đang cảm thấy gì, vì sao', 'How PIP feels, and why'),
  entry('interact', 'interact us', 'us', 'Tình bạn giữa bạn và PIP', 'Your friendship with PIP'),
  entry('interact', 'interact diary', 'diary', 'Đọc nhật ký của PIP', 'Read PIP’s diary', ['list']),
  entry('interact', 'interact home', 'home', 'Về nóc Terminal', 'Return home'),
  entry('interact', 'interact explore', 'explore', 'Đi khám phá', 'Explore'),
  entry('interact', 'interact follow', 'follow', 'Bật/tắt đi theo', 'Toggle follow mode'),
  entry('interact', 'interact play', 'play', 'Phát hoạt ảnh hoặc nhập list', 'Play an animation or enter list', ['list', ...PIP_ANIMATION_IDS]),
  entry('interact', 'interact focus', 'focus', 'PIP ngồi học cùng bạn theo đồng hồ', 'PIP studies along with you by the clock', [...STUDY_MINUTES.map(String), 'stop']),
  entry('interact', 'interact game', 'game', 'Chơi oẳn tù tì với PIP trong lab', 'Play rock-paper-scissors with PIP in the lab'),
  entry('interact', 'interact read', 'read', 'Mở sách trên kệ để đọc (ai20k, python, cv)', 'Open a book from the shelf (ai20k, python, cv)', BOOK_IDS),
  entry('interact', 'interact sleep', 'sleep', 'Cho PIP ngủ', 'Put PIP to sleep'),
  entry('interact', 'interact wake', 'wake', 'Đánh thức PIP', 'Wake PIP'),
  entry('settings', 'settings mute', 'mute', 'Tắt lời thoại','Mute dialogue'),
  entry('settings', 'settings unmute', 'unmute', 'Bật lời thoại','Unmute dialogue'),
  entry('settings', 'settings hide', 'hide', 'Ẩn PIP', 'Hide PIP'),
  entry('settings', 'settings show', 'show', 'Hiện PIP', 'Show PIP'),
  entry('settings', 'settings auto', 'auto', 'Bật/tắt hành vi tự chủ', 'Toggle autonomous behavior', ['on','off']),
  entry('ml', 'ml learn', 'learn', 'Củng cố mô hình', 'Consolidate learning'),
  entry('ml', 'ml predict', 'predict', 'Dự đoán lệnh', 'Predict a command'),
  entry('ml', 'ml feedback', 'feedback', 'Gửi đánh giá', 'Give feedback', ['good','bad']),
  entry('ml', 'ml model', 'model', 'Xem kiến trúc mô hình', 'Inspect the model'),
  entry('ml', 'ml stats', 'stats', 'Xem thống kê', 'Inspect learning statistics'),
  entry('ml', 'ml memory', 'memory', 'Xem bộ nhớ quan sát Room 01', 'Inspect Room 01 behavioral memory'),
  entry('ml', 'ml observe', 'observe', 'Xem hoặc bật/tắt quan sát Room 01', 'Inspect or toggle Room 01 observation', ['on', 'off']),
  entry('dev', 'dev status', 'status', 'Xem trạng thái', 'Inspect status'),
  entry('dev', 'dev debug', 'debug', 'Mở bảng chẩn đoán', 'Open diagnostics'),
  entry('dev', 'dev spatial debug', 'debug spatial', 'Bật/tắt lớp tọa độ', 'Toggle the spatial overlay'),
  entry('dev', 'dev reset', 'reset', 'Đặt lại dữ liệu ML sau khi xác nhận', 'Reset learned data after confirmation'),
]

export const paths = new Map<string, Command>()
for (const cmd of commands) {
  paths.set(cmd.path, cmd)
  paths.set(cmd.action, cmd)
}
const spatial = paths.get('debug spatial')!
for (const alias of ['debug overlay', 'dev debug overlay', 'dev debug spatial', 'spatial debug']) paths.set(alias, spatial)
const gameCmd = paths.get('game')!
for (const alias of ['rps', 'oan tu ti', 'oẳn tù tì', 'interact rps', 'interact oan tu ti', 'interact oẳn tù tì']) paths.set(alias, gameCmd)
const readCmd = paths.get('read')!
for (const alias of ['doc', 'đọc', 'interact doc', 'interact đọc']) paths.set(alias, readCmd)
const bondCmd = paths.get('us')!
for (const alias of ['bond', 'ban be', 'bạn bè', 'interact bond', 'interact ban be', 'interact bạn bè']) paths.set(alias, bondCmd)

const diaryCmd = paths.get('diary')!
for (const alias of ['nhat ky', 'nhật ký', 'interact nhat ky', 'interact nhật ký']) paths.set(alias, diaryCmd)

const longestPath = Math.max(...[...paths.keys()].map(path => path.split(' ').length))

export function resolvePipPath(words: readonly string[]) {
  for (let length = Math.min(longestPath, words.length); length > 0; length--) {
    const path = words.slice(0, length).join(' ').toLowerCase()
    const command = paths.get(path)
    if (command) return { command, length }
  }
  return null
}

/** Looking at PIP's data or changing a setting is not something done to PIP: it feels nothing about it. */
const UNFELT_GROUPS = new Set(['settings', 'ml', 'dev'])

export function isUnfeltPipCommand(rawCommand: string): boolean {
  const [name, ...words] = rawCommand.trim().toLowerCase().split(/\s+/)
  const command = resolvePipPath(words)?.command
  return name === 'pip' && (command?.action === 'feel' || command?.action === 'us' || UNFELT_GROUPS.has(command?.group ?? words[0]))
}

export const PIP_SUBCOMMANDS = [...new Set(['help', ...groups.map(g => g.name), ...paths.keys(), 'auto on', 'auto off'])]
export const pipCompletions = ['help', 'status', 'help all', ...groups.map(g => 'help ' + g.name), ...PIP_SUBCOMMANDS, ...groups.flatMap(g => Object.values(g.example)), ...groups.map(g => 'ask pip ' + g.name)]
for (const [path, cmd] of paths) pipCompletions.push(...cmd.options.map(opt => path + ' ' + opt))

export function autocompletePipCommand(raw: string) {
  if (raw === 'pip') return raw
  if (!raw.startsWith('pip ')) return null
  const prefix = raw.slice(4).replace(/\s+/g, ' ')
  let match = pipCompletions.find(cmd => cmd === prefix) ?? pipCompletions.find(cmd => cmd.startsWith(prefix))
  if (!match) {
    // Allow hyphen or space separators when completing underscored animation ids under 'play'.
    const playPrefix = prefix.match(/^(interact play |play )(.+)$/)
    if (playPrefix) {
      const normalized = playPrefix[1] + playPrefix[2].replace(/[-\s]+/g, '_')
      match = pipCompletions.find(cmd => cmd === normalized) ?? pipCompletions.find(cmd => cmd.startsWith(normalized))
    }
    // Complete valid lesson numbers after 'pip [interact] read|doc|đọc <book> [num]'.
    const readPrefix = prefix.match(/^((?:interact )?(?:read|doc|đọc) )(ai20k|python|cv) (\d*)$/)
    if (readPrefix) {
      const bookId = readPrefix[2] as (typeof BOOK_IDS)[number]
      const numPrefix = readPrefix[3]
      const foundDay = BOOK_LESSON_NUMBERS[bookId].map(String).find(n => n.startsWith(numPrefix))
      if (foundDay) match = `${readPrefix[1]}${bookId} ${foundDay}`
    }
  }
  return match ? 'pip ' + match : null
}

export function buildPipHelpLines(lang: Lang, topic?: string) {
  if (!topic) return [
    { text: lang === 'vi' ? 'Hừm… chọn một nhóm nhé.' : 'Hmph… pick a group.' },
    ...groups.filter(g => g.name !== 'dev').map(g => ({ text: `  pip ${g.name}  ·  ${g[lang]}` })),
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
