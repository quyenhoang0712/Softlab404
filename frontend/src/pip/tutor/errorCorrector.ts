import { damerauLevenshteinDistance } from '../commands/commandDistance'
export { damerauLevenshteinDistance } from '../commands/commandDistance'
import { commandCategories, TOP_LEVEL_COMMANDS, ROOM_REGISTRY, isRoomAvailable, resolveRoomTarget } from '../host'
import { PIP_SUBCOMMANDS, resolvePipPath, groups, paths } from '../commands/registry'
import { isPythonQuestion, shouldAnswerFromBooks } from '../library/bookRouting'
import { isBookLibraryReady, searchLoadedBooks } from '../library/libraryLoader'
import { foldVietnamese } from '../library/textFold'
import type { LibrarySearchResult } from '../library/types'
import { classifyTutorIntent, isIntentModelReady, type IntentPrediction, type TutorIntentId } from './intentClassifier'
import { TERMINAL_KNOWLEDGE_BASE } from './knowledgeBase'
import { pickReply, replyToQuestion, replyToSlip } from './replies'

type CommandErrorKind =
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
  smallTalkTopic?: string
  /** Set when the classifier understood the line as a question to PIP rather than a command error. */
  answeredQuestion?: boolean
  /** Classifier output when the line was understood as a question, so the tutor can format the same answer as 'pip ask'. */
  intentPrediction?: IntentPrediction
  /** Book search match when the line is answered from the books on the shelf. */
  bookResult?: LibrarySearchResult
  /** Set when classification was skipped only because the intent model is not loaded yet. */
  needsIntentModel?: boolean
  /** Set when book lookup was skipped only because the books chunk is not loaded yet. */
  needsBookLibrary?: boolean
}

const PUBLIC_COMMANDS = TOP_LEVEL_COMMANDS.filter(c => c !== 'secret')

function levenshteinDistance(a: string, b: string): number {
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

function commandSimilarity(a: string, b: string): number {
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

/**
 * Whether a first word is a slip of the finger for a command, and not the start of a sentence. Any short word is
 * two letters from 'pip' or 'cls', so less than half of the command may differ (half, for a word on its own);
 * in a sentence, one letter at most.
 */
function isSlipFor(closest: { match: string; dist: number; sim: number }, wordsAfter: number): boolean {
  if (wordsAfter === 0 && closest.match.length >= 4) return closest.dist <= 2
  if (closest.dist * 2 >= closest.match.length) return false
  return wordsAfter >= 2 ? closest.dist <= 1 : closest.dist <= 2 || closest.sim >= 0.68
}

const TAKES_A_ROOM = new Set(['join', 'joinroom', 'enterroom', 'enter', 'cd'])

/** The command misspelled somewhere in a sentence ("i typed hepl by mistake" → help), or null. */
function findMisspelledCommand(sentence: string): string | null {
  const words = sentence.toLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []
  let best: { match: string; dist: number; sim: number; at: number } | null = null
  words.forEach((word, at) => {
    if (word.length < 4) return
    const closest = findClosestInList(word, PUBLIC_COMMANDS.filter(command => command.length >= 4))
    if (!closest || closest.dist === 0 || closest.dist > 2 || closest.dist * 2 >= closest.match.length) return
    if (!best || closest.dist < best.dist || (closest.dist === best.dist && closest.sim > best.sim)) best = { ...closest, at }
  })
  if (!best) return null
  const { match, at } = best as { match: string; at: number }
  const next = words[at + 1] ?? ''
  if (match.startsWith('join')) return 'join lab'
  if (TAKES_A_ROOM.has(match) && resolveRoomTarget(next)) return `${match} ${next}`
  if (match === 'lang' && (next === 'vi' || next === 'en')) return `lang ${next}`
  return match
}

export function extractMentionedCommand(query: string): string | null {
  const lower = query.toLowerCase()
  const ordered = [...TERMINAL_KNOWLEDGE_BASE].sort((a, b) => b.command.length - a.command.length)
  for (const entry of ordered) {
    // 'enter' (a hidden alias) and 'room' (a command namespace) are also everyday words
    // ("how do I enter room 01"): let the room keywords below answer with 'joinroom' instead.
    if (entry.command === 'enter' || entry.command === 'room') continue
    const re = new RegExp(`\\b${entry.command}\\b`, 'i')
    if (re.test(lower)) return entry.command
  }
  if (/tiếng việt|tieng viet|vietnamese/.test(lower)) return 'lang vi'
  if (/tiếng anh|tieng anh|english/.test(lower)) return 'lang en'
  if (/phòng 0?1|phong 0?1|room 0?1|\blab\b|workspace|vision|hand tracking|camera/.test(lower)) return 'join lab'
  if (/phòng|phong|room/.test(lower)) return 'rooms'
  if (/lịch sử|lich su|history/.test(lower)) return 'history'
  if (/xóa màn|xoa man|clear/.test(lower)) return 'clear'
  if (/debug|dashboard|linucb/.test(lower)) return 'pip debug'
  if (/bài học|bai hoc|lesson|tutorial|người mới|nguoi moi/.test(lower)) return 'help'
  return null
}

function defaultCommandForIntent(intent: TutorIntentId): string | null {
  switch (intent) {
    case 'room_navigation':
      return 'join lab'
    case 'beginner_tutorial':
      return 'help'
    case 'contextual_recommendation':
      return 'pip suggest'
    case 'advanced_usage':
      return 'pip debug'
    case 'feature_discovery':
      return 'about'
    case 'error_recognition':
      return 'rooms'
    case 'command_identification':
    case 'natural_language_request':
    case 'command_explanation':
    case 'command_syntax':
      return 'help'
    case 'typo_correction':
      return 'help'
    case 'unknown_unsupported':
      return null
    case 'small_talk':
      return null
  }
}

export interface IntentCommandLookup {
  mentioned: string | null
  pipGroup: string | null
  misspelled: string | null
  targetCmd: string | null
}

/** Commands the model learned that PIP no longer has, and what answers the same question now. */
const REPLACED: Readonly<Record<string, string>> = {
  'pip tutor': 'help',
  'pip lesson': 'help',
  'pip practice': 'pip suggest',
  'pip progress': 'pip suggest',
}

/** The model's answer, as a command PIP has today. */
export function currentCommand(learned: string | null): string | null {
  return learned && (REPLACED[learned] ?? learned)
}

/** Shared command lookup for both 'pip ask' and bare-prompt questions once the intent model is ready. */
export function resolveIntentCommand(
  query: string,
  pred: IntentPrediction,
  oneWordSlipFallback: string | null = null,
): IntentCommandLookup {
  const mentioned = extractMentionedCommand(query)
  const pipGroup = groups.find(g => mentioned === 'pip ' + g.name)?.name ?? null
  const aboutCommand = pred.intent === 'command_explanation' || pred.intent === 'command_syntax'
  const misspelled =
    pred.intent === 'typo_correction' ||
    oneWordSlipFallback !== null ||
    (aboutCommand && !mentioned && !pred.command)
      ? findMisspelledCommand(query) ?? oneWordSlipFallback
      : null
  // A question about a command names it. Any other is answered by the command the model learned for it: its words
  // are everyday ones, where 'help' or 'pip' is seldom the command.
  const targetCmd =
    pipGroup || (pred.intent === 'unknown_unsupported' && !misspelled)
      ? null
      : misspelled ?? currentCommand(pred.command) ?? mentioned ?? defaultCommandForIntent(pred.intent)
  return { mentioned, pipGroup, misspelled, targetCmd }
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
/** Whether the first word belongs to a real machine's shell ('sudo', 'git'…). */
export function isOutsideCommand(input: string): boolean {
  return KNOWN_UNSUPPORTED_PREFIXES.has(input.trim().toLowerCase().split(/\s+/)[0])
}

export function analyzeAndCorrectCommand(rawInput: string): CommandCorrectionResult {
  const trimmed = rawInput.trim()
  const lower = trimmed.toLowerCase()
  const words = lower.split(/\s+/).filter(Boolean)
  // 'join lab' (taught) and 'join room' (earlier name) mean 'joinroom [target]': check them with the same rules.
  const parts = words[0] === 'join' && (words[1] === 'lab' || words[1] === 'room') ? ['joinroom', ...words.slice(2)] : words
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

  // Known unsupported OS/external commands (keep 'python <question>' falling through to the books).
  if (KNOWN_UNSUPPORTED_PREFIXES.has(cmd) && !isPythonQuestion(trimmed)) {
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
    // Only one room is open, so the fix is always the taught 'join lab'.
    const fixed = 'join lab'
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

  // "enter room 01" reads naturally but is not a command: point to 'join lab'.
  if (cmd === 'enter' && arg1 === 'room') {
    return {
      kind: 'syntax',
      originalInput: rawInput,
      suggestedCommand: 'join lab',
      similarity: 0.88,
      requiresConfirmation: true,
      reason: {
        en: "To enter the lab, type 'join lab'.",
        vi: "Để vào phòng lab, gõ 'join lab'.",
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
        const sug = close && close.dist <= 3 ? `${cmd} ${close.match}` : 'join lab'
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
        return {
          kind: 'offline_target',
          originalInput: rawInput,
          suggestedCommand: 'join lab',
          similarity: 0.8,
          requiresConfirmation: true,
          reason: {
            en: `${room.shortPath} is currently offline (under development). Type 'join lab' to enter the lab.`,
            vi: `${room.shortPath} hiện đang ngoại tuyến (đang phát triển). Gõ 'join lab' để vào phòng lab.`,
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
  if (closest && isSlipFor(closest, parts.length - 1)) {
    // A slip at the start of a sentence: the rest of the sentence is no argument.
    const sug = rest && parts.length <= 2 ? `${closest.match} ${rest}` : closest.match
    return {
      kind: 'typo',
      originalInput: rawInput,
      suggestedCommand: sug,
      similarity: closest.sim,
      requiresConfirmation: true,
      reason: replyToSlip(sug),
    }
  }

  // Fallback to trained intent classifier & shelf books for natural-language input entered at prompt,
  // if loaded: a mistyped command is no reason to download either chunk.
  const modelReady = isIntentModelReady()
  const libraryReady = isBookLibraryReady()
  const intentPred = modelReady ? classifyTutorIntent(trimmed) : null
  const bookResult = libraryReady ? searchLoadedBooks(trimmed) : null
  const outside = isOutsideCommand(trimmed)

  if (intentPred) {
    const lookup = resolveIntentCommand(trimmed, intentPred)
    if (shouldAnswerFromBooks(trimmed, intentPred, lookup, bookResult, outside)) {
      const hit = bookResult!.hit!
      return {
        kind: 'unsupported',
        originalInput: rawInput,
        suggestedCommand: `pip read ${hit.passage.bookId} ${hit.passage.day}`,
        similarity: hit.confidence,
        requiresConfirmation: true,
        reason: { en: hit.excerpt, vi: hit.excerpt },
        answeredQuestion: true,
        intentPrediction: intentPred,
        bookResult: bookResult!,
      }
    }
    if (!intentPred.rejected && intentPred.intent !== 'unknown_unsupported') {
      if (intentPred.intent === 'small_talk') {
        return {
          kind: 'unsupported',
          originalInput: rawInput,
          suggestedCommand: null,
          similarity: intentPred.confidence,
          requiresConfirmation: true,
          reason: replyToQuestion(intentPred.intent, currentCommand(intentPred.command) ?? 'help') ?? pickReply('miss:unsure')!,
          smallTalkTopic: intentPred.command ?? 'say:greeting',
        }
      }
      const { mentioned, misspelled, targetCmd } = lookup
      const aboutCommand = intentPred.intent === 'command_explanation' || intentPred.intent === 'command_syntax'
      const reason = misspelled
        ? replyToSlip(misspelled)
        : (aboutCommand && mentioned ? pickReply(intentPred.intent) : replyToQuestion(intentPred.intent, targetCmd ?? 'help')) ??
          pickReply('miss:unsure')!
      // If books aren't loaded yet and the intent model had no explicit Terminal command or typo to stand on,
      // flag needsBookLibrary so the prompt waits once for the books chunk (e.g. "set là gì", "with open nghĩa là gì").
      const maybeBookCompound = /\b(?:api key|khoa api|rest api|fastapi|camera.*(?:lidar|xe|cabin|mo phong|fisheye|buon ngu)|http status|status code)\b/.test(
        foldVietnamese(trimmed),
      )
      const mightBeBook =
        !libraryReady &&
        !lookup.pipGroup &&
        !misspelled &&
        (!mentioned || maybeBookCompound)
      return {
        kind: 'unsupported',
        originalInput: rawInput,
        suggestedCommand: targetCmd,
        similarity: intentPred.confidence,
        requiresConfirmation: true,
        reason,
        answeredQuestion: true,
        intentPrediction: intentPred,
        ...(mightBeBook ? { needsBookLibrary: true } : {}),
      }
    }
  } else if (!modelReady && bookResult?.hit && (!outside || isPythonQuestion(trimmed))) {
    const hit = bookResult.hit
    return {
      kind: 'unsupported',
      originalInput: rawInput,
      suggestedCommand: `pip read ${hit.passage.bookId} ${hit.passage.day}`,
      similarity: hit.confidence,
      requiresConfirmation: true,
      reason: { en: hit.excerpt, vi: hit.excerpt },
      answeredQuestion: true,
      bookResult,
    }
  }

  const shown = trimmed.length > 32 ? trimmed.slice(0, 32) + '…' : trimmed
  return {
    kind: 'unsupported',
    originalInput: rawInput,
    suggestedCommand: null,
    similarity: closest ? closest.sim : 0,
    requiresConfirmation: true,
    reason: {
      en: `I don't know '${shown}'. Type 'help' to see what works here.`,
      vi: `Tui chưa rành '${shown}'. Gõ 'help' coi ở đây có gì nha.`,
    },
    ...(!modelReady ? { needsIntentModel: true } : {}),
    // A single unknown word is an error right away: it is not worth a download, nor a wait.
    ...(!libraryReady && /\s/.test(trimmed) ? { needsBookLibrary: true } : {}),
  }
}

/** True only when the line falls past commands and typos to the classifier while the model is still unloaded. */
export function needsIntentModel(rawInput: string): boolean {
  return !isIntentModelReady() && Boolean(analyzeAndCorrectCommand(rawInput).needsIntentModel)
}

/** True when the line may be answered by the books while the books chunk is still unloaded. */
export function needsBookLibrary(rawInput: string): boolean {
  return !isBookLibraryReady() && Boolean(analyzeAndCorrectCommand(rawInput).needsBookLibrary)
}
