/**
 * Privacy-safe feature extraction for PIP's on-device ML engine.
 * Strictly whitelists public Softlab command verbs; never stores raw arguments,
 * passwords, tokens, URLs, or personal text.
 */

export const SAFE_COMMAND_VERBS = [
  'help',
  'ls',
  'rooms',
  'enterroom',
  'joinroom',
  'enter',
  'cd',
  'clear',
  'about',
  'whoami',
  'date',
  'lang',
  'language',
  'history',
  'neofetch',
  'back',
  'exit',
  'pip',
] as const

export type SafeCommandVerb = (typeof SAFE_COMMAND_VERBS)[number] | 'other'

export type CommandCategory = 'exploration' | 'navigation' | 'pip' | 'system'

const SAFE_SET = new Set<string>(SAFE_COMMAND_VERBS)

/**
 * Extracts only the first token and matches it against the public whitelist.
 * Any unrecognized or sensitive input is mapped to 'other' and discarded.
 */
export function sanitizeCommandVerb(rawInput: string): SafeCommandVerb {
  const [first = '', second = ''] = rawInput.trim().toLowerCase().split(/\s+/)
  if (!first || first.startsWith('/')) return 'other'
  // 'join lab' (and the earlier 'join room') mean 'joinroom'; reuse that verb so the model's features don't change.
  if (first === 'join' && (second === 'lab' || second === 'room')) return 'joinroom'
  return SAFE_SET.has(first) ? (first as SafeCommandVerb) : 'other'
}

export function categorizeCommand(verb: SafeCommandVerb): CommandCategory {
  if (verb === 'pip') return 'pip'
  if (verb === 'joinroom' || verb === 'enterroom' || verb === 'enter' || verb === 'cd') {
    return 'navigation'
  }
  if (verb === 'help' || verb === 'ls' || verb === 'rooms' || verb === 'about' || verb === 'neofetch' || verb === 'history') {
    return 'exploration'
  }
  return 'system'
}

export interface FeatureTelemetryInput {
  nowMs: number
  sessionStartMs: number
  lastInteractionMs: number
  recentInteractionTimestamps: readonly number[]
  categoryCounts: Record<CommandCategory, number>
  suggestionsShown: number
  suggestionsAccepted: number
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

/**
 * Builds the 8-dimensional normalized context vector x in [0, 1]^8:
 * 0: interactionRate  (recent interactions in last 60s / 12)
 * 1: sessionDuration  (terminal session duration in minutes / 15)
 * 2: idleRatio        (seconds since last interaction / 120)
 * 3: cmdExploration   (proportion of exploration commands)
 * 4: cmdNavigation    (proportion of room navigation commands)
 * 5: cmdPip           (proportion of pip commands)
 * 6: acceptanceRate   (Laplace-smoothed suggestion acceptance rate)
 * 7: timeOfDay        (smooth daylight signal: 0 = midnight, 1 = noon)
 */
export function extractContextVector(input: FeatureTelemetryInput): number[] {
  const windowMs = 60_000
  const recentCount = input.recentInteractionTimestamps.filter(ts => input.nowMs - ts <= windowMs).length
  const interactionRate = clamp01(recentCount / 12)

  const sessionMin = Math.max(0, (input.nowMs - input.sessionStartMs) / 60_000)
  const sessionDuration = clamp01(sessionMin / 15)

  const idleSec = Math.max(0, (input.nowMs - input.lastInteractionMs) / 1000)
  const idleRatio = clamp01(idleSec / 120)

  const totalCmds =
    input.categoryCounts.exploration +
    input.categoryCounts.navigation +
    input.categoryCounts.pip +
    input.categoryCounts.system

  const cmdExploration = totalCmds > 0 ? clamp01(input.categoryCounts.exploration / totalCmds) : 0.25
  const cmdNavigation = totalCmds > 0 ? clamp01(input.categoryCounts.navigation / totalCmds) : 0.25
  const cmdPip = totalCmds > 0 ? clamp01(input.categoryCounts.pip / totalCmds) : 0.25

  // Laplace-smoothed acceptance rate (starts at neutral 0.5 before any suggestions)
  const acceptanceRate = clamp01((input.suggestionsAccepted + 1) / (input.suggestionsShown + 2))

  const date = new Date(input.nowMs)
  const hour = date.getHours() + date.getMinutes() / 60
  // Smooth curve: 0 at 00:00, 1 at 12:00, 0 at 24:00
  const timeOfDay = clamp01((1 - Math.cos((hour / 24) * Math.PI * 2)) / 2)

  return [
    Number(interactionRate.toFixed(4)),
    Number(sessionDuration.toFixed(4)),
    Number(idleRatio.toFixed(4)),
    Number(cmdExploration.toFixed(4)),
    Number(cmdNavigation.toFixed(4)),
    Number(cmdPip.toFixed(4)),
    Number(acceptanceRate.toFixed(4)),
    Number(timeOfDay.toFixed(4)),
  ]
}
