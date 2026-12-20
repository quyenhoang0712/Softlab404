import { damerauLevenshteinDistance } from '../commands/commandDistance'
export { damerauLevenshteinDistance } from '../commands/commandDistance'
import { commandCategories, TOP_LEVEL_COMMANDS } from '../../config/commandNames'
import { ROOM_REGISTRY, isRoomAvailable, resolveRoomTarget } from '../../rooms/registry'
import { PIP_SUBCOMMANDS, resolvePipPath, groups, paths } from '../commands/registry'
import { classifyTutorIntent } from './intentClassifier'

export type CommandErrorKind =
  | 'valid'
  | 'typo'
  | 'syntax'
  | 'missing_arg'
  | 'offline_target'
  | 'unsupported'

export interface CommandCorrectionResult {
  kind: CommandErrorKind
  originalInput: string
  suggestedCommand: string | null
  similarity: number
  requiresConfirmation: true
  reason: { en: string; vi: string }
}

const PUBLIC_COMMANDS = TOP_LEVEL_COMMANDS.filter(c => c !== 'secret')

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = 0; i <= m; i++) dp[i][0] = i
  for (let j = 0; j <= n; j++) dp[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    }
  }
  return dp[m][n]
}

export function commandSimilarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length, 1)
  const dist = Math.min(levenshteinDistance(a, b), damerauLevenshteinDistance(a, b))
  return Number((1 - dist / maxLen).toFixed(4))
}

function findClosestInList(token: string, candidates: readonly string[]): { match: string; dist: number; sim: number } | null {
  let best: { match: string; dist: number; sim: number } | null = null
  for (const cand of candidates) {
    const dist = damerauLevenshteinDistance(token, cand)
    const sim = commandSimilarity(token, cand)
    if (!best || dist < best.dist || (dist === best.dist && sim > best.sim)) {
      best = { match: cand, dist, sim }
    }
  }
  return best
}

const KNOWN_UNSUPPORTED_PREFIXES = new Set([
  'sudo', 'rm', 'git', 'npm', 'npx', 'yarn', 'pnpm', 'docker', 'kubectl',
  'ssh', 'curl', 'wget', 'python', 'python3', 'node', 'brew', 'apt', 'chmod',
])

/**
 * Phase 4: Command Error Correction & Validation.
 * Distinguishes typo, syntax error, missing argument, offline target, and unsupported command.
 * NEVER auto-executes; always sets `requiresConfirmation: true`.
 */
export function analyzeAndCorrectCommand(rawInput: string): CommandCorrectionResult {
  const trimmed = rawInput.trim()
  const lower = trimmed.toLowerCase()
  const parts = lower.split(/\s+/).filter(Boolean)
  const cmd = parts[0] ?? ''
  const arg1 = parts[1] ?? ''
  const rest = parts.slice(1).join(' ')

  if (!cmd) {
    return {
      kind: 'missing_arg',
      originalInput: rawInput,
      suggestedCommand: 'help',
      similarity: 0,
      requiresConfirmation: true,
      reason: { en: 'Empty command input.', vi: 'Chưa nhập lệnh.' },
    }
  }

  // Known unsupported OS/external commands
  if (KNOWN_UNSUPPORTED_PREFIXES.has(cmd)) {
    return {
      kind: 'unsupported',
      originalInput: rawInput,
      suggestedCommand: null,
      similarity: 0,
      requiresConfirmation: true,
      reason: {
        en: `'${cmd}' is an external OS/dev command not supported in Softlab Terminal.`,
        vi: `'${cmd}' là lệnh hệ điều hành/dev bên ngoài, không được hỗ trợ trong Softlab Terminal.`,
      },
    }
  }

  // Common merged-token syntax mistake: "joinroom01", "enterroom01"
  const mergedRoom = lower.match(/^(joinroom|enterroom|enter|cd)(01|02|1|2|lab|workspace|vision|personal)$/)
  if (mergedRoom) {
    const fixed = `${mergedRoom[1]} ${mergedRoom[2] === '02' || mergedRoom[2] === 'personal' ? '01' : mergedRoom[2]}`
    return {
      kind: 'syntax',
      originalInput: rawInput,
      suggestedCommand: fixed,
      similarity: commandSimilarity(lower, fixed),
      requiresConfirmation: true,
      reason: {
        en: `Missing space between command and room argument. Try '${fixed}'.`,
        vi: `Thiếu dấu cách giữa lệnh và tên phòng. Thử '${fixed}'.`,
      },
    }
  }

  // Split-verb syntax mistake: "join room 01" / "enter room 01"
  if ((cmd === 'join' || cmd === 'enter') && arg1 === 'room') {
    const target = parts[2] || '01'
    const fixed = `${cmd}room ${target}`
    return {
      kind: 'syntax',
      originalInput: rawInput,
      suggestedCommand: fixed,
      similarity: 0.88,
      requiresConfirmation: true,
      reason: {
        en: `'${cmd}room' is written as one word without a space.`,
        vi: `'${cmd}room' được viết liền không có dấu cách.`,
      },
    }
  }

  // Argument validation for valid top-level commands
  if (cmd === 'lang' || cmd === 'language') {
    if (!arg1) {
      return {
        kind: 'valid',
        originalInput: rawInput,
        suggestedCommand: null,
        similarity: 1,
        requiresConfirmation: true,
        reason: { en: 'Valid language listing command.', vi: 'Lệnh xem ngôn ngữ hợp lệ.' },
      }
    }
    if (arg1 === 'en' || arg1 === 'vi') {
      return {
        kind: 'valid',
        originalInput: rawInput,
        suggestedCommand: null,
        similarity: 1,
        requiresConfirmation: true,
        reason: { en: 'Valid language switch.', vi: 'Lệnh đổi ngôn ngữ hợp lệ.' },
      }
    }
    const fixed = arg1.startsWith('v') ? 'lang vi' : 'lang en'
    return {
      kind: 'syntax',
      originalInput: rawInput,
      suggestedCommand: fixed,
      similarity: commandSimilarity(lower, fixed),
      requiresConfirmation: true,
      reason: {
        en: `Invalid language code '${arg1}'. Softlab supports only 'en' or 'vi'.`,
        vi: `Mã ngôn ngữ '${arg1}' không hợp lệ. Softlab chỉ hỗ trợ 'en' hoặc 'vi'.`,
      },
    }
  }

  if (cmd === 'joinroom' || cmd === 'enterroom' || cmd === 'enter' || cmd === 'cd') {
    if (!rest && cmd === 'cd') {
      return {
        kind: 'missing_arg',
        originalInput: rawInput,
        suggestedCommand: 'cd lab',
        similarity: 0.65,
        requiresConfirmation: true,
        reason: {
          en: "Specify a node after 'cd', e.g. 'cd lab' or 'cd 01'.",
          vi: "Cần chỉ định node sau 'cd', ví dụ 'cd lab' hoặc 'cd 01'.",
        },
      }
    }
    if (rest && rest !== '~' && rest !== '/' && rest !== '..') {
      const room = resolveRoomTarget(rest, ROOM_REGISTRY)
      if (!room) {
        const roomCandidates = ['01', 'lab', 'workspace']
        const close = findClosestInList(rest, roomCandidates)
        const sug = close && close.dist <= 3 ? `${cmd} ${close.match}` : 'rooms'
        return {
          kind: 'typo',
          originalInput: rawInput,
          suggestedCommand: sug,
          similarity: close ? close.sim : 0.4,
          requiresConfirmation: true,
          reason: {
            en: `Unknown room target '${rest}'. Run '${sug}' instead.`,
            vi: `Không tìm thấy phòng '${rest}'. Hãy thử '${sug}'.`,
          },
        }
      }
      if (!isRoomAvailable(room)) {
        const openCode = ROOM_REGISTRY.find(isRoomAvailable)?.code ?? '01'
        return {
          kind: 'offline_target',
          originalInput: rawInput,
          suggestedCommand: `joinroom ${openCode}`,
          similarity: 0.8,
          requiresConfirmation: true,
          reason: {
            en: `${room.shortPath} is currently offline (under development). Online room: 'joinroom ${openCode}'.`,
            vi: `${room.shortPath} hiện đang ngoại tuyến (đang phát triển). Phòng trực tuyến: 'joinroom ${openCode}'.`,
          },
        }
      }
    }
    return {
      kind: 'valid',
      originalInput: rawInput,
      suggestedCommand: null,
      similarity: 1,
      requiresConfirmation: true,
      reason: { en: 'Valid room navigation command.', vi: 'Lệnh điều hướng phòng hợp lệ.' },
    }
  }

  if (cmd === 'pip') {
    if (!arg1) {
      return {
        kind: 'valid',
        originalInput: rawInput,
        suggestedCommand: null,
        similarity: 1,
        requiresConfirmation: true,
        reason: { en: 'Valid PIP overview command.', vi: 'Lệnh xem tổng quan PIP hợp lệ.' },
      }
    }
    const route = resolvePipPath(parts.slice(1))
    if (route && parts.slice(1, 1 + route.length).join(' ') !== route.command.action) {
      return { ...analyzeAndCorrectCommand(['pip', route.command.action, ...parts.slice(1 + route.length)].join(' ')), originalInput: rawInput }
    }
    if (!route && parts[2] && arg1 !== 'ask' && groups.some(g => g.name === arg1)) {
      const closest = findClosestInList(rest, [...paths.keys()].filter(path => path.startsWith(arg1 + ' ')))
      const hint = closest && closest.dist <= 2 ? 'pip ' + closest.match : 'pip help ' + arg1
      return {
        kind: 'syntax', originalInput: rawInput, suggestedCommand: hint, similarity: closest?.sim ?? 0,
        requiresConfirmation: true, reason: { en: 'Try ' + hint, vi: 'Thử ' + hint },
      }
    }
    if (arg1 === 'feedback' && !parts[2]) {
      return {
        kind: 'missing_arg',
        originalInput: rawInput,
        suggestedCommand: 'pip feedback good',
        similarity: 0.78,
        requiresConfirmation: true,
        reason: {
          en: "Missing feedback polarity. Use 'pip feedback good' or 'pip feedback bad'.",
          vi: "Thiếu tham số phản hồi. Dùng 'pip feedback good' hoặc 'pip feedback bad'.",
        },
      }
    }
    if (arg1 === 'auto' && parts[2] !== 'on' && parts[2] !== 'off') {
      return {
        kind: 'missing_arg',
        originalInput: rawInput,
        suggestedCommand: 'pip auto on',
        similarity: 0.78,
        requiresConfirmation: true,
        reason: {
          en: "Specify 'on' or 'off': 'pip auto on' or 'pip auto off'.",
          vi: "Cần chỉ định 'on' hoặc 'off': 'pip auto on' hoặc 'pip auto off'.",
        },
      }
    }
    const validSubHeads = new Set(PIP_SUBCOMMANDS.map(s => s.split(' ')[0]))
    if (validSubHeads.has(arg1)) {
      return {
        kind: 'valid',
        originalInput: rawInput,
        suggestedCommand: null,
        similarity: 1,
        requiresConfirmation: true,
        reason: { en: 'Valid PIP command.', vi: 'Lệnh PIP hợp lệ.' },
      }
    }
    const closeSub = findClosestInList(arg1, Array.from(validSubHeads))
    if (closeSub && (closeSub.dist <= 2 || closeSub.sim >= 0.6)) {
      const sug = `pip ${closeSub.match}${parts.length > 2 ? ` ${parts.slice(2).join(' ')}` : ''}`
      return {
        kind: 'typo',
        originalInput: rawInput,
        suggestedCommand: sug,
        similarity: closeSub.sim,
        requiresConfirmation: true,
        reason: {
          en: `Unknown PIP subcommand '${arg1}'. Did you mean '${sug}'?`,
          vi: `Lệnh con PIP '${arg1}' không tồn tại. Ý bạn là '${sug}'?`,
        },
      }
    }
    return {
      kind: 'unsupported',
      originalInput: rawInput,
      suggestedCommand: 'pip help',
      similarity: 0.3,
      requiresConfirmation: true,
      reason: {
        en: `Unknown PIP subcommand '${arg1}'. Run 'pip help' to see valid options.`,
        vi: `Không nhận diện được lệnh 'pip ${arg1}'. Chạy 'pip help' để xem danh sách.`,
      },
    }
  }

  // Exact match on public top-level commands
  if (PUBLIC_COMMANDS.includes(cmd as (typeof PUBLIC_COMMANDS)[number])) {
    if (rest && (cmd === 'ls' || cmd === 'rooms' || (cmd === 'help' && !commandCategories.some(category => category.toLowerCase() === rest)) || cmd === 'clear')) {
      return {
        kind: 'syntax',
        originalInput: rawInput,
        suggestedCommand: cmd,
        similarity: 0.8,
        requiresConfirmation: true,
        reason: {
          en: `'${cmd}' does not require flags or arguments in Softlab. Try '${cmd}'.`,
          vi: `'${cmd}' trong Softlab không cần cờ/tham số. Hãy chạy '${cmd}'.`,
        },
      }
    }
    return {
      kind: 'valid',
      originalInput: rawInput,
      suggestedCommand: null,
      similarity: 1,
      requiresConfirmation: true,
      reason: { en: 'Valid Softlab command.', vi: 'Lệnh Softlab hợp lệ.' },
    }
  }

  // Typo detection via Damerau-Levenshtein on top-level commands
  const closest = findClosestInList(cmd, PUBLIC_COMMANDS)
  if (closest && (closest.dist <= 2 || closest.sim >= 0.68)) {
    const sug = rest ? `${closest.match} ${rest}` : closest.match
    return {
      kind: 'typo',
      originalInput: rawInput,
      suggestedCommand: sug,
      similarity: closest.sim,
      requiresConfirmation: true,
      reason: {
        en: `Likely typo for '${closest.match}' (similarity ${Math.round(closest.sim * 100)}%). Confirm to run '${sug}'.`,
        vi: `Có vẻ gõ nhầm lệnh '${closest.match}' (độ tương đồng ${Math.round(closest.sim * 100)}%). Xác nhận để chạy '${sug}'.`,
      },
    }
  }

  // Fallback to trained intent classifier for natural-language input entered at prompt
  const intentPred = classifyTutorIntent(trimmed)
  if (!intentPred.rejected && intentPred.intent !== 'unknown_unsupported') {
    const intentToCmd: Partial<Record<typeof intentPred.intent, string>> = {
      room_navigation: 'joinroom 01',
      beginner_tutorial: 'pip tutor',
      contextual_recommendation: 'pip suggest',
      advanced_usage: 'pip debug',
      feature_discovery: 'about',
      command_explanation: 'help',
      command_syntax: 'help',
    }
    const sug = intentToCmd[intentPred.intent] ?? 'pip ask ' + trimmed
    return {
      kind: 'unsupported',
      originalInput: rawInput,
      suggestedCommand: sug,
      similarity: intentPred.confidence,
      requiresConfirmation: true,
      reason: {
        en: `Not a raw command, detected intent '${intentPred.intent}'. Try '${sug}'.`,
        vi: `Không phải lệnh gốc, nhận diện ý định '${intentPred.intent}'. Thử '${sug}'.`,
      },
    }
  }

  return {
    kind: 'unsupported',
    originalInput: rawInput,
    suggestedCommand: null,
    similarity: closest ? closest.sim : 0,
    requiresConfirmation: true,
    reason: {
      en: `'${trimmed}' is not a supported Softlab Terminal command. Run 'help' or 'pip tutor'.`,
      vi: `'${trimmed}' không phải lệnh được hỗ trợ trong Softlab Terminal. Hãy chạy 'help' hoặc 'pip tutor'.`,
    },
  }
}
