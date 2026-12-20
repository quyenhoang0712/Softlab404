import { commandCategories, commandRegistry, TOP_LEVEL_COMMANDS } from '../config/commandNames'
import { ACTIVE_ROOMS } from '../rooms/registry'
import { pipCompletions } from '../pip/commands/registry'
import { damerauLevenshteinDistance } from '../pip/commands/commandDistance'

/**
 * Aliases that still run but are never suggested, so each action has one name in autocomplete:
 * 'joinroom' is the taught way to enter a room ('room join' and 'enter' duplicate it).
 */
const HIDDEN_SUGGESTIONS = new Set(['room join', 'enter'])

// Only rooms a visitor can actually enter, and only their canonical code + slug (legacy aliases still resolve).
const roomTargets = ACTIVE_ROOMS.flatMap(room => [room.code, room.slug])
const candidates = [...new Set([
  ...TOP_LEVEL_COMMANDS,
  ...commandRegistry.map(command => command.path),
  ...commandCategories.map(category => 'help ' + category.toLowerCase()),
  'sound on', 'sound off', 'lang vi', 'lang en',
  ...['joinroom', 'room info']
    .flatMap(prefix => roomTargets.map(target => prefix + ' ' + target)),
  ...pipCompletions.map(command => 'pip ' + command),
])].filter(candidate => !HIDDEN_SUGGESTIONS.has(candidate))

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
