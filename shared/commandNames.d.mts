export declare const commandCategories: readonly ['SYSTEM', 'WORKSPACE', 'PIP', 'NETWORK', 'CONFIG']
export interface CommandRegistryEntry {
  category: (typeof commandCategories)[number]
  path: string
  aliases: string[]
  vi: string
  en: string
  usage: string
  acceptsArguments: boolean
}
export declare const commandRegistry: CommandRegistryEntry[]
export declare const TOP_LEVEL_COMMANDS: string[]
