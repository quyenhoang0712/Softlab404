import type { Page } from './i18n'
export const adminCommands = [
  'help',
  'overview',
  'visitors',
  'live',
  'sources',
  'devices',
  'rooms',
  'tools',
  'logs',
  'availability',
  'assistant',
  'library',
  'features',
  'guestbook',
  'security',
  'settings',
  'refresh',
  'clear',
  'logout',
  'exit',
] as const
type Command = (typeof adminCommands)[number]
const destinations: Partial<Record<Command, Page>> = {
  overview: 'overview',
  visitors: 'visitors',
  live: 'live',
  sources: 'sources',
  devices: 'devices',
  rooms: 'rooms',
  tools: 'tools',
  logs: 'errors',
  availability: 'availability',
  assistant: 'assistant',
  library: 'library',
  features: 'features',
  guestbook: 'guestbook',
  security: 'security',
  settings: 'settings',
}
export function parseAdminCommand(input: string) {
  const word = input.trim().toLowerCase()
  const command = adminCommands.find((item) => item === word)
  return command ? { command, page: destinations[command] } : null
}
