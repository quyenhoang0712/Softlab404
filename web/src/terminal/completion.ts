import { damerauLevenshteinDistance } from '../pip/commands/commandDistance'

/**
 * The front Terminal's public surface: the only commands shown in 'help' and offered by autocomplete.
 * Everything else in the registry (multi-room navigation, system extras, PIP's deeper groups) still
 * runs when typed, but stays out of sight until it moves into the lab's own Terminal.
 */
export const FRONT_COMMANDS = [
  'join room', 'help', 'about', 'status', 'lang', 'sound', 'clear', 'pip intro', 'pip help',
] as const

const candidates = [
  ...FRONT_COMMANDS,
  'lang vi', 'lang en', 'sound on', 'sound off',
  'secret', // unchanged easter egg: completes on an exact prefix, never offered as a typo fix
]

export function suggestCommands(raw: string): string[] {
  const query = raw.trimStart().toLowerCase().replace(/\s+/g, ' ')
  if (!query || query.length > 96) return []
  const prefixMatches = candidates.filter(candidate => candidate.startsWith(query))
  if (prefixMatches.length) return prefixMatches.slice(0, 5)

  const maxDistance = query.length <= 3 ? 1 : 2
  return candidates.filter(candidate => candidate !== 'secret' && Math.abs(candidate.length - query.length) <= maxDistance)
    .map(candidate => ({ candidate, distance: damerauLevenshteinDistance(query, candidate) }))
    .filter(match => match.distance <= maxDistance)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 5).map(match => match.candidate)
}

export function findClosestCommand(raw: string) {
  return suggestCommands(raw)[0] ?? null
}

export function autocompleteCommand(raw: string) {
  return findClosestCommand(raw) ?? raw
}

export function getInlineSuggestion(raw: string) {
  const completed = autocompleteCommand(raw)
  const prefix = raw.trimStart().toLowerCase()
  return completed.startsWith(prefix) ? completed.slice(prefix.length) : ''
}
