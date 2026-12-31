import type { Lang } from '../host'
import type { PipContextValue } from '../PipContext'

import { buildPipHelpLines, groups, paths, resolvePipPath, PIP_SUBCOMMANDS } from './registry'
import { damerauLevenshteinDistance } from './commandDistance'
import { companionHandlers } from './handlers/companion'
import { diaryHandlers } from './handlers/diary'
import { insightHandlers } from './handlers/insight'
import { readHandlers } from './handlers/read'
import { tutorHandlers } from './handlers/tutor'
import { say, type LineOut, type PipCommandHandler } from './handlers/types'
import { isMischiefItem, requestAntic, requestKnock, type PipAntic } from '../room/labMischief'
import { rousePip } from '../presence'
export { buildPipHelpLines, autocompletePipCommand, PIP_SUBCOMMANDS } from './registry'

/** Every action a 'pip …' path resolves to (registry.ts), each answered by one handler. */
const HANDLERS: Readonly<Record<string, PipCommandHandler>> = { ...companionHandlers, ...readHandlers, ...tutorHandlers, ...insightHandlers, ...diaryHandlers }

function unknown(input: string, candidates: string[], lang: Lang): LineOut[] {
  const closest = candidates.filter(path => Math.abs(path.length - input.length) <= 2 || path.startsWith(input)).map(path => ({ path, distance: damerauLevenshteinDistance(input, path) }))
    .filter(c => c.distance <= 2 || c.path.startsWith(input))
    .sort((a,b) => a.distance - b.distance).slice(0, 2)
  const hint = closest.map(c => 'pip ' + c.path).join(' / ')
  return [{ text: (lang === 'vi' ? 'Lệnh chưa đúng' : 'Unknown command') + (hint ? ' → ' + hint : ': pip ' + input), tone: 'error' }]
}

/** 'pip knock': what PIP says to it. */
function knockLines(answer: ReturnType<typeof requestKnock>, lang: Lang): LineOut[] {
  if (answer === 'queued') return [say(lang, 'PIP rón rén lại gần… 👀', 'PIP tiptoes over… 👀', 'sand')]
  if (answer === 'still') return [say(lang, 'Đang bật giảm chuyển động: PIP ngồi yên, không làm đổ gì cả.', 'Reduced motion is on: PIP sits tight and knocks nothing over.', 'muted')]
  return [say(lang, "PIP chỉ nghịch được trong lab: gõ 'join lab' trước đã.", "PIP can only make mischief in the lab: 'join lab' first.", 'muted')]
}

/** 'pip nap' and 'pip zap': what PIP says to them. */
function anticLines(kind: PipAntic, answer: ReturnType<typeof requestAntic>, lang: Lang): LineOut[] {
  if (answer === 'queued') {
    return kind === 'nap'
      ? [say(lang, 'PIP ngáp một cái rõ dài rồi lững thững ra phía cái ghế… 😪', 'PIP gives a big yawn and wanders off toward the chair… 😪', 'sand')]
      : [say(lang, 'PIP nhìn chằm chằm cái máy hiện sóng trên kệ… có gì đó nhấp nháy 👀⚡', 'PIP stares up at the oscilloscope on the shelf… something is blinking 👀⚡', 'sand')]
  }
  if (answer === 'still') return [say(lang, 'Đang bật giảm chuyển động: PIP ngồi yên trong dock.', 'Reduced motion is on: PIP stays put in its dock.', 'muted')]
  return [say(lang, "PIP chỉ quậy được trong lab: gõ 'join lab' trước đã.", "PIP can only get up to that in the lab: 'join lab' first.", 'muted')]
}

/** Runs 'pip <args>': help and group guides here, every other action through HANDLERS. */
export function executePipCommand(
  args: readonly string[],
  lang: Lang,
  pip: PipContextValue,
): LineOut[] {
  const words = args.map(word => word.toLowerCase())
  const [head, child] = words
  const group = groups.find(g => g.name === head)
  if (head === 'help') {
    if (!child) return buildPipHelpLines(lang)
    if (words.length === 2 && (child === 'all' || groups.some(g => g.name === child))) return buildPipHelpLines(lang, child)
    return unknown(words.join(' '), ['help all', ...groups.map(g => 'help ' + g.name)], lang)
  }
  if (group && !child) {
    const guide = buildPipHelpLines(lang, head)
    if (head === 'tutor') {
      const progress = Math.round(pip.tutor.getBktSnapshot().overallMastery * 100)
      guide.push({ text: (lang === 'vi' ? 'Mức thành thạo' : 'Estimated mastery') + ' · ' + progress + '%' })
    }
    return guide
  }
  // Hidden, for fun and for testing: not in the registry, the help or the autocomplete.
  if (head === 'knock' && (words.length === 1 || (words.length === 2 && isMischiefItem(child)))) {
    const answer = requestKnock(isMischiefItem(child) ? child : undefined)
    if (answer === 'queued') rousePip()
    return knockLines(answer, lang)
  }
  if ((head === 'nap' || head === 'zap') && words.length === 1) {
    const answer = requestAntic(head)
    if (answer === 'queued') rousePip()
    return anticLines(head, answer, lang)
  }
  if (head && head !== 'ask') {
    const route = resolvePipPath(words)
    if (!route) {
      const candidates = group ? [...paths.keys()].filter(path => path.startsWith(head + ' ')) : PIP_SUBCOMMANDS
      return unknown(words.join(' '), candidates, lang)
    }
    const cmd = route.command
    const rest = args.slice(route.length)
    if (rest.length && !cmd.options.length && cmd.action !== 'explain') {
      return unknown(words.join(' '), [...paths.keys()].filter(path => path.startsWith(head + ' ')), lang)
    }
    args = [...cmd.action.split(' '), ...rest]
  }
  const sub = args[0]?.toLowerCase()
  const arg1 = args[1]?.toLowerCase()
  const snap = pip.snapshot
  if (!sub) {
    pip.playAnimation('greeting')
    return lang === 'vi'
      ? [
          { text: 'PIP — Machine Learning Companion', tone: 'sand' },
          { text: `  trạng thái   ${!pip.visible ? 'ẩn' : pip.asleep ? 'ngủ' : 'hiện'}${pip.muted ? ' · tắt lời thoại' : ''} · animation: ${pip.currentAnimation} · auto: ${pip.autoMode ? 'on' : 'off'}`, tone: 'sage' },
          { text: `  mô hình      ${snap.modelVersion} · ${snap.sampleCount} mẫu · mean reward: ${snap.meanReward.toFixed(3)}` },
          { text: "  gợi ý        nhập 'pip help' để chọn nhóm lệnh.", tone: 'muted' },
        ]
      : [
          { text: 'PIP — Machine Learning Companion', tone: 'sand' },
          { text: `  state        ${!pip.visible ? 'hidden' : pip.asleep ? 'asleep' : 'visible'}${pip.muted ? ' · muted' : ''} · animation: ${pip.currentAnimation} · auto: ${pip.autoMode ? 'on' : 'off'}`, tone: 'sage' },
          { text: `  model        ${snap.modelVersion} · ${snap.sampleCount} samples · mean reward: ${snap.meanReward.toFixed(3)}` },
          { text: "  hint         type 'pip help' to choose a command group.", tone: 'muted' },
        ]
  }

  const handler = Object.hasOwn(HANDLERS, sub) ? HANDLERS[sub] : undefined
  if (!handler) {
    return [say(lang, `lệnh pip không hợp lệ: '${sub}'. nhập 'pip help' để xem hướng dẫn.`, `unknown pip subcommand: '${sub}'. type 'pip help' for commands.`, 'error')]
  }
  return handler({ args, arg1, lang, pip, snap })
}
