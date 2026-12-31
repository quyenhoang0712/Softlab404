import type { SwitchInfo } from './contract'

export type SoundSlot =
  | 'press/BACKSPACE'
  | 'press/ENTER'
  | 'press/SPACE'
  | 'press/GENERIC_R0'
  | 'press/GENERIC_R1'
  | 'press/GENERIC_R2'
  | 'press/GENERIC_R3'
  | 'press/GENERIC_R4'
  | 'release/BACKSPACE'
  | 'release/ENTER'
  | 'release/SPACE'
  | 'release/GENERIC'

/** Standard switch set: every special key plus all five rows. */
export const FULL_SLOTS: readonly SoundSlot[] = [
  'press/BACKSPACE',
  'press/ENTER',
  'press/SPACE',
  'press/GENERIC_R0',
  'press/GENERIC_R1',
  'press/GENERIC_R2',
  'press/GENERIC_R3',
  'press/GENERIC_R4',
  'release/BACKSPACE',
  'release/ENTER',
  'release/SPACE',
  'release/GENERIC',
]

/** Cherry MX Blue ships only generic recordings, so Backspace/Enter/Space reuse row sounds. */
export const GENERIC_ONLY_SLOTS: readonly SoundSlot[] = [
  'press/GENERIC_R0',
  'press/GENERIC_R1',
  'press/GENERIC_R2',
  'press/GENERIC_R3',
  'press/GENERIC_R4',
  'release/GENERIC',
]

export const SWITCHES: readonly SwitchInfo[] = [
  { id: 'alpaca', name: 'Alpaca', feel: 'linear', stem: '#f2a7b8', top: '#2b2d30', bottom: '#1b1c1e' },
  { id: 'blackink', name: 'Gateron Black Ink', feel: 'linear', stem: '#1e1f22', top: '#2d2f34', bottom: '#24262a' },
  { id: 'bluealps', name: 'Alps SKCM Blue', feel: 'clicky', stem: '#3b82c4', top: '#26282b', bottom: '#1c1d20' },
  { id: 'boxnavy', name: 'Kailh Box Navy', feel: 'clicky', stem: '#1e3a6e', top: '#d9dde2', bottom: '#e8e6df' },
  { id: 'buckling', name: 'Buckling Spring', feel: 'clicky', stem: '#d8d2c5', top: '#b8b1a3', bottom: '#333538' },
  { id: 'cream', name: 'NovelKeys Cream', feel: 'linear', stem: '#ebe2cd', top: '#e2d7be', bottom: '#d9ccb0' },
  { id: 'holypanda', name: 'Holy Panda', feel: 'tactile', stem: '#e07a5f', top: '#d8cfc2', bottom: '#cfc4b4' },
  { id: 'mxblack', name: 'Cherry MX Black', feel: 'linear', stem: '#1c1d1f', top: '#2a2c30', bottom: '#222428' },
  { id: 'mxblue', name: 'Cherry MX Blue', feel: 'clicky', stem: '#2b90d9', top: '#2a2c30', bottom: '#222428' },
  { id: 'mxbrown', name: 'Cherry MX Brown', feel: 'tactile', stem: '#6f4e37', top: '#2a2c30', bottom: '#222428' },
  { id: 'redink', name: 'Gateron Red Ink', feel: 'linear', stem: '#c9363c', top: '#8f292e', bottom: '#731f24' },
  { id: 'topre', name: 'Topre', feel: 'tactile', stem: '#3c3f45', top: '#c8c6c0', bottom: '#595d66' },
  { id: 'turquoise', name: 'Turquoise Tealios', feel: 'linear', stem: '#28b8b5', top: '#cfdce0', bottom: '#bfd0d6' },
]

/** Explicit file manifest per switch so we never probe missing URLs (SPA fallback returns 200 HTML). */
export const SWITCH_FILES: Readonly<Record<string, readonly SoundSlot[]>> = Object.fromEntries(
  SWITCHES.map((sw) => [sw.id, sw.id === 'mxblue' ? GENERIC_ONLY_SLOTS : FULL_SLOTS]),
)
