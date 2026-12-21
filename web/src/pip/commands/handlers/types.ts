import type { Lang } from '../../../i18n'
import type { TerminalLine } from '../../../terminal/commands'
import type { PipContextValue } from '../../PipContext'

export type LineOut = Omit<TerminalLine, 'id'>

/** What a 'pip …' subcommand gets once its path is resolved: `args[0]` is the action, `arg1` the next word, lowercased. */
export interface PipCommandContext {
  readonly args: readonly string[]
  readonly arg1: string | undefined
  readonly lang: Lang
  readonly pip: PipContextValue
  readonly snap: PipContextValue['snapshot']
}

export type PipCommandHandler = (ctx: PipCommandContext) => LineOut[]

/** One line in the visitor's language; no `tone` key when none is given, as the lines had before. */
export function say(lang: Lang, vi: string, en: string, tone?: LineOut['tone']): LineOut {
  const text = lang === 'vi' ? vi : en
  return tone ? { text, tone } : { text }
}
