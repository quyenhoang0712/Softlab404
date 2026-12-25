/*
 * What the visitor has set PIP to: muted, hidden, asleep, not acting on its own. One store for PIP in the
 * Terminal and PIP in 01 / lab, kept across reloads. No React and no three.js here, like moodBridge.ts.
 */

export interface PipPresence {
  muted: boolean
  visible: boolean
  /** Put to sleep by the visitor (a nap PIP takes by itself is not this): it sleeps until woken. */
  asleep: boolean
  /** Off: PIP stays put and speaks only when spoken to. */
  autoMode: boolean
}

export const DEFAULT_PIP_PRESENCE: Readonly<PipPresence> = { muted: false, visible: true, asleep: false, autoMode: true }

const PRESENCE_KEY = 'softlab.pip.presence.v1'
const FIELDS = Object.keys(DEFAULT_PIP_PRESENCE) as (keyof PipPresence)[]

function load(): PipPresence {
  const presence = { ...DEFAULT_PIP_PRESENCE }
  try {
    const saved = JSON.parse(window.localStorage.getItem(PRESENCE_KEY) ?? '{}') as Partial<PipPresence> | null
    for (const field of FIELDS) {
      const value = saved?.[field]
      if (typeof value === 'boolean') presence[field] = value
    }
  } catch {
    // Private mode, or not saved by us: PIP as it is on a first visit.
  }
  return presence
}

let current: Readonly<PipPresence> = load()
const listeners = new Set<() => void>()

/** The same object until something changes, so React can subscribe to it. */
export function getPipPresence(): Readonly<PipPresence> {
  return current
}

export function updatePipPresence(patch: Partial<PipPresence>): void {
  const next = { ...current, ...patch }
  if (FIELDS.every(field => next[field] === current[field])) return
  current = next
  try {
    window.localStorage.setItem(PRESENCE_KEY, JSON.stringify(current))
  } catch {
    // Private mode: it holds until the page is reloaded.
  }
  for (const listener of [...listeners]) listener()
}

export function watchPipPresence(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Calls PIP out: shown and awake. Whether it is muted stays as it was. */
export function rousePip(): void {
  updatePipPresence({ visible: true, asleep: false })
}

/** Whether PIP may say anything at all. */
export function pipMayTalk({ muted, visible, asleep }: PipPresence): boolean {
  return visible && !asleep && !muted
}

/** Whether PIP may do things nobody asked for: stroll, get up to mischief, strike up a chat. */
export function pipActsAlone({ visible, asleep, autoMode }: PipPresence): boolean {
  return visible && !asleep && autoMode
}

/** How 3D PIP spends its time: strolling, staying in its dock until called, asleep in it, or not there. */
export type PipRoutine = 'free' | 'stay' | 'sleep' | 'away'

export function pipRoutine({ visible, asleep, autoMode }: PipPresence): PipRoutine {
  return !visible ? 'away' : asleep ? 'sleep' : autoMode ? 'free' : 'stay'
}
