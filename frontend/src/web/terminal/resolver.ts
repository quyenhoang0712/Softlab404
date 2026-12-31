import { commandRegistry } from '../../shared/config/commandNames'

const routes = new Map(commandRegistry.flatMap(command =>
  [command.path, ...command.aliases].map(path => [path, command] as const),
))
const maxDepth = Math.max(...Array.from(routes.keys(), path => path.split(' ').length))

export function resolveCommand(tokens: readonly string[]) {
  for (let size = Math.min(maxDepth, tokens.length); size > 0; size--) {
    const entry = routes.get(tokens.slice(0, size).join(' ').toLowerCase())
    if (entry) return { entry, args: tokens.slice(size) }
  }
  return null
}
