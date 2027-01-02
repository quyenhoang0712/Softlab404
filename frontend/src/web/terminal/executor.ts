import { getServiceHealth } from '../../shared/config/publicControls'
import { getSessionIdentity, SYSTEM_CONFIG } from '../../shared/config/system'
import { getDictionary, type Lang } from '../../shared/i18n'
import { commandRegistry } from '../../shared/config/commandNames'
import { parseCommand } from './parser'
import { resolveCommand } from './resolver'
import { findClosestCommand, FRONT_COMMANDS } from './completion'
import { formatNodesSummary, isRoomAvailable, ROOM_REGISTRY, resolveRoomTarget, type RoomId } from '../../room3d/registry'

type TerminalTone = 'default' | 'muted' | 'sage' | 'sand' | 'amber' | 'error'

export interface TerminalLine {
  id: string
  text: string
  tone?: TerminalTone
}

export type CommandResult =
  | { kind: 'output'; lines: Omit<TerminalLine, 'id'>[] }
  | { kind: 'network'; probe: 'api ping' | 'api retry' }
  | { kind: 'sound'; enabled: boolean }
  | { kind: 'admin' }
  | { kind: 'clear' }
  | { kind: 'room-selector' }
  | { kind: 'back' }
  | { kind: 'pip'; args: string[] }
  | { kind: 'set-lang'; lang: Lang; lines: Omit<TerminalLine, 'id'>[] }
  | { kind: 'enter'; roomId: RoomId; lines: Omit<TerminalLine, 'id'>[] }

export { TOP_LEVEL_COMMANDS } from '../../shared/config/commandNames'

/** Quick-command chips under the Terminal, ordered for a first visit. */
export const QUICK_TERMINAL_COMMANDS: readonly string[] = ['join lab', 'help', 'lang']

/** A service's state in the visitor's language. */
export function stateWord(state: string, lang: Lang): string {
  return getDictionary(lang).terminal.states[state] ?? state
}

/** What the front Terminal shows for 'help': exactly FRONT_COMMANDS, with usage hints where useful. */
function frontHelpLines(lang: Lang): Omit<TerminalLine, 'id'>[] {
  const d = getDictionary(lang).terminal
  const usage: Record<(typeof FRONT_COMMANDS)[number], string> = {
    'join lab': 'join lab', help: 'help', about: 'about', status: 'status', lang: 'lang vi|en',
    sound: 'sound on|off', clear: 'clear', 'pip help': 'pip help',
  }
  const width = Math.max(...Object.values(usage).map(u => u.length)) + 2
  return [
    { text: d.helpHeader, tone: 'sand' },
    ...FRONT_COMMANDS.map(command => ({ text: '  ' + usage[command].padEnd(width) + '· ' + d.helpCommands[command] })),
    { text: d.helpFooter, tone: 'muted' },
  ]
}

/** PIP on the front Terminal is greeting + help only; its deeper groups run but are not advertised here. */
function frontPipHelpLines(lang: Lang): Omit<TerminalLine, 'id'>[] {
  const d = getDictionary(lang).terminal
  return [
    { text: d.pipFrontTitle, tone: 'sand' },
    { text: '  pip help  · ' + d.helpCommands['pip help'] },
    { text: d.pipFrontHint, tone: 'muted' },
  ]
}

function resolveRoomNavigation(target: string, lang: Lang, rooms: typeof ROOM_REGISTRY): CommandResult {
  const dict = getDictionary(lang)
  const room = resolveRoomTarget(target, rooms)
  if (!room) {
    return {
      kind: 'output',
      lines: [{ text: dict.terminal.nodeNotFound(target), tone: 'error' }],
    }
  }
  if (!isRoomAvailable(room)) {
    return {
      kind: 'output',
      lines: [{ text: room.implemented ? `[ OFFLINE ] ${room.shortPath} · ${lang === 'vi' ? 'tạm đóng' : 'temporarily closed'}` : dict.terminal.nodeOffline(room.shortPath), tone: 'amber' }],
    }
  }
  return { kind: 'enter', roomId: room.id, lines: [] }
}

export function runTerminalCommand(
  rawInput: string,
  lang: Lang = 'en',
  selectingRoom = false,
  commandHistory: readonly string[] = [],
  rooms = ROOM_REGISTRY,
  soundEnabled = false,
): CommandResult {
  const dict = getDictionary(lang)
  const trimmed = rawInput.trim()
  if (!trimmed) {
    return { kind: 'output', lines: [] }
  }

  const { tokens: parts, flags, unclosedQuote } = parseCommand(trimmed)
  const output = (text: string, tone: TerminalTone = 'sand'): CommandResult => ({ kind: 'output', lines: [{ text, tone }] })
  if (unclosedQuote) return output(lang === 'vi' ? 'Thiếu dấu nháy đóng.' : 'Unclosed quote.', 'error')
  const head = parts[0]?.toLowerCase()
  if (head === '/admin' && SYSTEM_CONFIG.features.adminControlCenter) return { kind: 'admin' }
  const route = resolveCommand(parts)
  const cmd = route?.entry.path ?? (head === 'secret' ? 'secret' : undefined)
  const args = route?.args ?? parts.slice(1)
  const rest = args.join(' ').toLowerCase()
  if (!route && parts.length === 1 && flags.every(flag => flag === '--help')) {
    const children = commandRegistry.filter(entry => entry.path.startsWith(head + ' '))
    if (children.length) return { kind: 'output', lines: children.map(entry => ({ text: entry.usage + ' · ' + entry[lang] })) }
  }
  if (flags.length) {
    if (route && flags.every(f => f === '--help')) return output(route.entry.usage + ' · ' + route.entry[lang])
    return output((lang === 'vi' ? 'Cờ không hợp lệ: ' : 'Invalid flag: ') + flags.join(' '), 'error')
  }
  if (selectingRoom && !route && resolveRoomTarget(trimmed, rooms)) {
    return resolveRoomNavigation(trimmed, lang, rooms)
  }

  if (route && args.length && !route.entry.acceptsArguments) {
    return output((lang === 'vi' ? 'Cú pháp: ' : 'Usage: ') + route.entry.usage, 'error')
  }

  switch (cmd) {
    case 'help': {
      if (!rest) return { kind: 'output', lines: frontHelpLines(lang) }
      if (rest === 'pip') return { kind: 'output', lines: frontPipHelpLines(lang) }
      // 'help <category>' still lists a registry category for anyone who knows it; unknown topics
      // fall back to the front help instead of advertising the category names.
      const entries = commandRegistry.filter(c => c.category === rest.toUpperCase())
      if (!entries.length) return { kind: 'output', lines: frontHelpLines(lang) }
      return { kind: 'output', lines: entries.map(c => ({ text: c.usage + '  ·  ' + c[lang] })) }
    }
    case 'version': return output(SYSTEM_CONFIG.osName + ' v' + SYSTEM_CONFIG.version)
    case 'room info': {
      const room = resolveRoomTarget(rest, rooms)
      return room ? output(room.shortPath + ' · ' + room.description[lang] + ' [' + room.statusLabel[lang] + ']') : output(dict.terminal.nodeNotFound(rest), 'error')
    }
    case 'api status': {
      const health = getServiceHealth()
      return output('API · ' + stateWord(health.api, lang), health.api === 'online' ? 'sage' : 'amber')
    }
    case 'api ping':
    case 'api retry':
      return { kind: 'network', probe: cmd }
    case 'config': return output((lang === 'vi' ? 'ngôn ngữ ' : 'lang ') + lang + (lang === 'vi' ? ' · âm thanh ' : ' · sound ') + stateWord(soundEnabled ? 'on' : 'off', lang) + ' · ' + getServiceHealth().mode)
    case 'sound':
      if (rest === 'on' || rest === 'off') return { kind: 'sound', enabled: rest === 'on' }
      // Bare 'sound' says how it stands and how to change it; anything else is a usage error.
      if (!rest) return output((lang === 'vi' ? 'âm thanh: ' : 'sound: ') + stateWord(soundEnabled ? 'on' : 'off', lang) + (lang === 'vi' ? " · gõ 'sound on' hoặc 'sound off'" : " · type 'sound on' or 'sound off'"))
      return output((lang === 'vi' ? 'Cú pháp: ' : 'Usage: ') + 'sound on|off', 'error')
    case 'about': {
      const intro = dict.terminal.aboutLines
      // Only the lab a visitor can enter is described; rooms still in development are not mentioned.
      const open = rooms.filter(isRoomAvailable).map(room => `${room.shortPath} — ${room.description[lang]}`).join(', ')
      return {
        kind: 'output',
        lines: [
          ...intro.slice(0, -1).map((text, idx) => ({ text, tone: idx === 0 ? ('sand' as const) : ('default' as const) })),
          { text: dict.terminal.aboutRooms(open), tone: 'default' },
          { text: intro[intro.length - 1], tone: 'muted' },
        ],
      }
    }

    // 'room list' (rooms / ls): only rooms a visitor can enter right now.
    case 'room list': {
      const open = rooms.filter(isRoomAvailable)
      if (!open.length) {
        return { kind: 'output', lines: [{ text: dict.terminal.noRoomsOnline, tone: 'amber' }] }
      }
      return {
        kind: 'output',
        lines: [
          { text: head !== 'ls' ? dict.terminal.roomsHeader : dict.terminal.lsHeader, tone: 'sand' },
          ...open.map((room, idx) => ({
            text: `${idx === open.length - 1 ? '└──' : '├──'} ${room.shortPath} — ${room.description[lang]} · join ${room.slug}`,
            tone: 'sage' as const,
          })),
        ],
      }
    }

    // 'room status' (hidden): availability of every implemented room; rooms still in development are not listed.
    case 'room status':
      return {
        kind: 'output',
        lines: [
          { text: dict.terminal.roomStatusHeader, tone: 'sand' },
          ...rooms.filter(room => room.implemented).map(room => {
            const available = isRoomAvailable(room)
            return {
              text: `  ${room.shortPath.padEnd(16)} ${stateWord(available ? 'online' : 'offline', lang)}`,
              tone: available ? ('sage' as const) : ('muted' as const),
            }
          }),
        ],
      }

    case 'enterroom':
      if (!rest) {
        return { kind: 'room-selector' }
      }
      return resolveRoomNavigation(rest, lang, rooms)

    case 'room join':
      return resolveRoomNavigation(rest, lang, rooms)

    case 'cd': {
      if (!rest || rest === '~' || rest === '/' || rest === '..') {
        if (selectingRoom) return { kind: 'back' }
        return {
          kind: 'output',
          lines: [{ text: dict.terminal.alreadyRoot, tone: 'muted' }],
        }
      }
      return resolveRoomNavigation(rest, lang, rooms)
    }

    case 'room exit':
      if (selectingRoom) return { kind: 'back' }
      return {
        kind: 'output',
        lines: [{ text: dict.terminal.alreadyRoot, tone: 'muted' }],
      }

    case 'lang': {
      if (!rest) {
        return {
          kind: 'output',
          lines: [
            { text: dict.terminal.langListHeader, tone: 'sand' },
            { text: `  en  English${lang === 'en' ? ' *' : ''}`, tone: lang === 'en' ? 'sage' : 'default' },
            { text: `  vi  Tiếng Việt${lang === 'vi' ? ' *' : ''}`, tone: lang === 'vi' ? 'sage' : 'default' },
            { text: dict.terminal.langUsage, tone: 'muted' },
          ],
        }
      }
      if (rest === 'vi' || rest === 'en') {
        const nextDict = getDictionary(rest)
        return {
          kind: 'set-lang',
          lang: rest,
          lines: [{ text: nextDict.terminal.langSwitched(rest), tone: 'sage' }],
        }
      }
      return {
        kind: 'output',
        lines: [{ text: dict.terminal.langUsage, tone: 'error' }],
      }
    }

    case 'history':
      if (commandHistory.length === 0) {
        return {
          kind: 'output',
          lines: [{ text: dict.terminal.historyEmpty, tone: 'muted' }],
        }
      }
      return {
        kind: 'output',
        lines: [
          { text: dict.terminal.historyHeader, tone: 'sand' },
          ...commandHistory.map((entry, idx) => ({
            text: `  ${String(idx + 1).padStart(2, '0')}  ${entry}`,
            tone: 'default' as const,
          })),
        ],
      }

    case 'neofetch':
      return {
        kind: 'output',
        lines: [
          { text: `  >_  ${SYSTEM_CONFIG.osName} v${SYSTEM_CONFIG.version}`, tone: 'sand' },
          { text: '  ─────────────────────────────', tone: 'muted' },
          { text: `  user     ${getSessionIdentity()}`, tone: 'default' },
          { text: `  env      ${SYSTEM_CONFIG.environmentName}`, tone: 'default' },
          { text: `  kernel   ${SYSTEM_CONFIG.kernelStack.join(' · ')}`, tone: 'default' },
          { text: `  nodes    ${formatNodesSummary(rooms.filter(room => room.implemented))}`, tone: 'sage' },
          { text: `  locale   ${lang === 'vi' ? 'vi (Tiếng Việt)' : 'en (English)'}`, tone: 'default' },
          { text: `  author   ${SYSTEM_CONFIG.author}`, tone: 'amber' },
        ],
      }

    case 'clear':
      return { kind: 'clear' }

    case 'whoami':
      return {
        kind: 'output',
        lines: [{ text: getSessionIdentity() }],
      }

    case 'date':
      return {
        kind: 'output',
        lines: [
          {
            text: new Date().toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US', {
              dateStyle: 'medium',
              timeStyle: 'medium',
            }),
          },
        ],
      }

    case 'status': {
      const h = getServiceHealth()
      const vi = lang === 'vi'
      /** The names' column; 'cơ sở dữ liệu' is the longest. */
      const NAME = vi ? 15 : 13
      const row = (name: string, state: string, tone: TerminalTone, note = '') =>
        ({ text: `  ${name.padEnd(NAME)}${stateWord(state, lang)}${note && ` (${note})`}`, tone })
      const service = (name: string, state: string) => row(name, state, state === 'online' ? 'sage' : 'muted')
      const statusLines: Omit<TerminalLine, 'id'>[] = [
        { text: vi ? 'trạng thái dịch vụ softlab:' : 'softlab service status:', tone: 'sand' },
        row(vi ? 'chế độ' : 'mode', h.mode, 'default'),
        row(vi ? 'giao diện' : 'frontend', h.frontend, 'sage'),
        row('pip_ml', h.pipMl, 'sage', vi ? 'chạy và lưu ngay trong trình duyệt' : 'IndexedDB · client-side'),
        // One row per implemented room, so new rooms appear here without editing this command.
        ...rooms.filter(room => room.implemented).map(room => {
          const online = isRoomAvailable(room)
          return row(room.slug, online ? 'online' : 'offline', online ? 'sage' : 'amber', online && h.database !== 'online' ? (vi ? 'chạy tại máy' : 'local') : '')
        }),
        service('api', h.api),
        service(vi ? 'cơ sở dữ liệu' : 'database', h.database),
        service('supabase', h.supabase),
        service(vi ? 'thống kê' : 'analytics', h.analytics),
        {
          text: `  ${(vi ? 'quản trị' : 'admin').padEnd(NAME)}${h.adminAvailable
            ? (vi ? 'dùng được' : 'available')
            : h.database === 'unconfigured'
              ? (vi ? 'chưa dùng được (chưa cài Supabase Cloud)' : 'unavailable (configure Supabase Cloud)')
              : (vi ? 'chưa dùng được (máy chủ ngoại tuyến)' : 'unavailable (cloud offline)')}`,
          tone: h.adminAvailable ? 'sage' : 'muted',
        },
      ]
      if (h.mode !== 'lite' && h.consecutiveFailures > 0) {
        statusLines.push({
          text:
            lang === 'vi'
              ? `  ${'kết nối lại'.padEnd(NAME)}thử sau ${Math.round(h.nextRetryMs / 1000)}s (lỗi liên tiếp: ${h.consecutiveFailures}, nguyên nhân: ${stateWord(h.lastErrorKind, lang)})`
              : `  backoff      next retry in ${Math.round(h.nextRetryMs / 1000)}s (failures: ${h.consecutiveFailures}, kind: ${h.lastErrorKind})`,
          tone: 'muted',
        })
      }
      return { kind: 'output', lines: statusLines }
    }

    case 'pip': {
      const pipArgs = parts.slice(1)
      if (!pipArgs.length || (pipArgs.length === 1 && pipArgs[0].toLowerCase() === 'help')) {
        return { kind: 'output', lines: frontPipHelpLines(lang) }
      }
      return { kind: 'pip', args: pipArgs }
    }

    case 'secret':
      return {
        kind: 'output',
        lines: dict.terminal.secretLines.map((text, idx) => ({
          text,
          tone: idx === 2 ? ('sage' as const) : ('sand' as const),
        })),
      }

    default: {
      const suggestion = findClosestCommand(trimmed)
      const lines: Omit<TerminalLine, 'id'>[] = [{ text: dict.terminal.commandNotFound(trimmed), tone: 'error' }]
      if (suggestion) {
        lines.push({ text: dict.terminal.didYouMean(suggestion), tone: 'muted' })
      }
      return { kind: 'output', lines }
    }
  }
}
