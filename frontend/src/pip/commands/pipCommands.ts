import type { Lang } from '../host'
import type { PipContextValue } from '../PipContext'

import { buildPipHelpLines, groups, isLabCommand, paths, resolvePipPath, PIP_SUBCOMMANDS } from './registry'
import { damerauLevenshteinDistance } from './commandDistance'
import { companionHandlers } from './handlers/companion'
import { diaryHandlers } from './handlers/diary'
import { insightHandlers } from './handlers/insight'
import { readHandlers } from './handlers/read'
import { tutorHandlers } from './handlers/tutor'
import { say, type LineOut, type PipCommandHandler } from './handlers/types'

/** Every action a 'pip …' path resolves to (registry.ts), each answered by one handler. */
const HANDLERS: Readonly<Record<string, PipCommandHandler>> = { ...companionHandlers, ...readHandlers, ...tutorHandlers, ...insightHandlers, ...diaryHandlers }

function unknown(input: string, candidates: string[], lang: Lang): LineOut[] {
  const closest = candidates.filter(path => Math.abs(path.length - input.length) <= 2 || path.startsWith(input)).map(path => ({ path, distance: damerauLevenshteinDistance(input, path) }))
    .filter(c => c.distance <= 2 || c.path.startsWith(input))
    .sort((a,b) => a.distance - b.distance).slice(0, 2)
  const hint = closest.map(c => 'pip ' + c.path).join(' / ')
  return [{ text: (lang === 'vi' ? 'Lệnh chưa đúng' : 'Unknown command') + (hint ? ' → ' + hint : ': pip ' + input), tone: 'error' }]
}

/**
 * Runs 'pip <args>': help and group guides here, every other action through HANDLERS. `where` is who asks: the Terminal,
 * whose PIP is a guide, or PIP's app in the lab.
 */
export function executePipCommand(
  args: readonly string[],
  lang: Lang,
  pip: PipContextValue,
  where: 'terminal' | 'lab' = 'terminal',
): LineOut[] {
  const words = args.map(word => word.toLowerCase())
  const [head, child] = words
  const group = groups.find(g => g.name === head)
  if (!head) return buildPipHelpLines(lang)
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
  if (head !== 'ask') {
    const route = resolvePipPath(words)
    if (!route) {
      const candidates = group ? [...paths.keys()].filter(path => path.startsWith(head + ' ')) : PIP_SUBCOMMANDS
      return unknown(words.join(' '), candidates, lang)
    }
    const cmd = route.command
    if (where === 'terminal' && isLabCommand(cmd)) {
      pip.proposeSuggestion('join lab', 0.95, 'prior')
      return [say(lang, "Cái này ở trong lab nha: gõ 'join lab', rồi mở app PIP trên MacBook.", "That one is in the lab: type 'join lab', then open PIP's app on the MacBook.", 'sand')]
    }
    const rest = args.slice(route.length)
    if (rest.length && !cmd.options.length && cmd.action !== 'explain') {
      return unknown(words.join(' '), [...paths.keys()].filter(path => path.startsWith(head + ' ')), lang)
    }
    args = [...cmd.action.split(' '), ...rest]
  }
  const sub = args[0].toLowerCase()
  const arg1 = args[1]?.toLowerCase()

  const handler = Object.hasOwn(HANDLERS, sub) ? HANDLERS[sub] : undefined
  if (!handler) {
    return [say(lang, `lệnh pip không hợp lệ: '${sub}'. nhập 'pip help' để xem hướng dẫn.`, `unknown pip subcommand: '${sub}'. type 'pip help' for commands.`, 'error')]
  }
  return handler({ args, arg1, lang, pip, snap: pip.snapshot })
}
