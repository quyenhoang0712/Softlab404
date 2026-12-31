import { CV_FILE, OWNER_LINKS } from '../../shared/config/owner'
import { reportMacStudio } from '../../pip/host/macStudio'
import { getRoomState, sleepRoom, toggleScreen, wakeRoom } from './roomState'

// The Mac Studio while it is held out of the room: what is plugged in, which side is seen, and what came of it. Its 3D
// (scene/props/macStudioRig) and its panel (popup/MacStudioPanel) both read and drive this, so either can do everything.
// PIP is told of each thing as it happens (pip/host/macStudio).

export type MacPort = 'hdmi' | 'ethernet' | 'usb'
export type MacSide = 'front' | 'back'
/** What goes into it. */
export type MacPlug = MacPort | 'cord' | 'card'
/** What can be pressed on it. */
export type MacPiece = MacPlug | 'power'

export const MAC_PORTS: readonly MacPort[] = ['hdmi', 'ethernet', 'usb']

/** What each piece is, and where it leads. */
export const MAC_PIECES: Record<MacPiece, { side: MacSide; en: string; vi: string; to: string | null }> = {
  hdmi: { side: 'back', en: 'HDMI cable', vi: 'Dây HDMI', to: 'GitHub' },
  ethernet: { side: 'back', en: 'Network cable', vi: 'Dây mạng', to: 'LinkedIn' },
  usb: { side: 'back', en: 'USB plug', vi: 'Đầu USB', to: 'Email' },
  cord: { side: 'back', en: 'Power cord', vi: 'Dây nguồn', to: null },
  card: { side: 'front', en: 'SD card', vi: 'Thẻ SD', to: 'CV' },
  power: { side: 'back', en: 'Power button', vi: 'Nút nguồn', to: null },
}

/** What the visitor's last move came to. */
export type MacNote = { kind: 'opened' | 'empty'; port: MacPort } | { kind: 'reading' | 'cv' | 'noCv' | 'screenOn' | 'screenOff' | 'awake' | 'power' | 'cut' | 'noPower' }

export interface MacState {
  side: MacSide
  /** A side asked for by a button: the 3D turns to it. `ask` tells one request from the next. */
  turnTo: { side: MacSide; ask: number } | null
  plugged: Readonly<Partial<Record<MacPlug, boolean>>>
  /** The power button is held down. */
  pressing: boolean
  /** The piece under the pointer. */
  pointed: MacPiece | null
  note: MacNote | null
}

/** Ms from a push to what it does: the plug is home by then. Well within the second Safari lets a click open a page. */
export const PLUG_MS = 320
/** Ms the power button is held for the room to go to sleep. */
export const HOLD_MS = 2000

/** Gmail's window for a new email. A mailto: would open whatever the visitor's browser has for it, for some in place of this very page. */
const NEW_EMAIL = 'https://mail.google.com/mail/?view=cm&fs=1&to='

/** The address a port opens; null while it is not filled in, or is not one that can be opened. */
export function macLink(port: MacPort, links: typeof OWNER_LINKS = OWNER_LINKS): string | null {
  if (port === 'usb') {
    const email = links.email.trim()
    return /^[^\s@?&]+@[^\s@?&]+$/.test(email) ? NEW_EMAIL + encodeURIComponent(email) : null
  }
  const link = (port === 'hdmi' ? links.github : links.linkedin).trim()
  return /^https:\/\/\S+$/.test(link) ? link : null
}

const AT_REST: MacState = { side: 'front', turnTo: null, plugged: {}, pressing: false, pointed: null, note: null }

let current = AT_REST
let asks = 0
const pending = new Map<MacPlug, ReturnType<typeof setTimeout>>()
let holdTimer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function set(patch: Partial<MacState>): void {
  current = { ...current, ...patch }
  for (const listener of [...listeners]) listener()
}

export function getMacStudio(): MacState {
  return current
}

export function watchMacStudioState(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** It comes out as it stands in the room, with nothing plugged in but the power cord, if that was left in; and it goes back so. */
export function resetMacStudio(): void {
  for (const timer of pending.values()) clearTimeout(timer)
  pending.clear()
  clearTimeout(holdTimer)
  set({ ...AT_REST, plugged: current.plugged.cord ? { cord: true } : {} })
}

/** Which side the visitor sees now, by hand or by the button. */
export function seeMacSide(side: MacSide): void {
  if (side === current.side) return
  set({ side, note: null })
  reportMacStudio({ kind: 'turned', side })
}

export function turnMacTo(side: MacSide): void {
  set({ turnTo: { side, ask: ++asks } })
}

export function pointAtMac(piece: MacPiece | null): void {
  if (piece !== current.pointed) set({ pointed: piece })
}

/** Always in a tab of its own: the room stays as it is. */
function open(href: string): void {
  const link = document.createElement('a')
  link.href = href
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.click()
}

/** Whether the CV is on the site. Where a file is missing the site answers with its own page instead (vercel.json). */
async function hasCv(): Promise<boolean> {
  try {
    const answer = await fetch(`/${CV_FILE}`, { method: 'HEAD' })
    return answer.ok && !answer.headers.get('content-type')?.includes('text/html')
  } catch {
    return false
  }
}

async function readCard(): Promise<void> {
  set({ note: { kind: 'reading' } })
  const found = await hasCv()
  // Pulled out, or put away, while it was being read.
  if (!current.plugged.card || current.note?.kind !== 'reading') return
  set({ note: { kind: found ? 'cv' : 'noCv' } })
  reportMacStudio({ kind: 'cv', ready: found })
  if (!found) return
  const link = document.createElement('a')
  link.href = `/${CV_FILE}`
  link.download = CV_FILE
  link.click()
}

function plugIn(port: MacPort): void {
  const href = macLink(port)
  set({ note: { kind: href ? 'opened' : 'empty', port } })
  reportMacStudio({ kind: 'plugged', port, ready: href !== null })
  if (href) open(href)
}

/** The power cord is in, or out: out, the screen goes dark with it. A room asleep sleeps on. */
function powered(on: boolean): void {
  if (!on) {
    clearTimeout(holdTimer)
    if (getRoomState().screenOn) toggleScreen()
  }
  // Pressed before the plug was quite home: that has its own word.
  if (!current.note) set({ note: { kind: on ? 'power' : 'cut' } })
  reportMacStudio({ kind: 'power', on })
}

/** Pushes a plug or the card in, or pulls it out again. What it opens, it opens once it is in. */
export function pushMacPiece(piece: MacPlug): void {
  const plugged = !current.plugged[piece]
  clearTimeout(pending.get(piece))
  pending.delete(piece)
  set({ plugged: { ...current.plugged, [piece]: plugged }, note: null })
  if (piece === 'cord' && !plugged) powered(false)
  if (plugged) pending.set(piece, setTimeout(() => {
    pending.delete(piece)
    if (piece === 'card') void readCard()
    else if (piece === 'cord') powered(true)
    else plugIn(piece)
  }, PLUG_MS))
}

/** The power button goes down. Held for HOLD_MS it puts the room to sleep, there and then. */
export function pressMacPower(): void {
  if (current.pressing) return
  set({ pressing: true, note: null })
  clearTimeout(holdTimer)
  if (current.plugged.cord && !getRoomState().sleep) holdTimer = setTimeout(() => {
    set({ pressing: false })
    sleepRoom()
  }, HOLD_MS)
}

/** It comes up again: a short press turns the computer-vision screen on or off, or wakes the room; without the power cord, nothing. `slipped`: the hand was taken from it, which does nothing. */
export function releaseMacPower(slipped = false): void {
  // The room went to sleep under the finger: this is only the finger leaving.
  if (!current.pressing) return
  clearTimeout(holdTimer)
  set({ pressing: false })
  if (slipped) return
  if (!current.plugged.cord) {
    set({ note: { kind: 'noPower' } })
    reportMacStudio({ kind: 'noPower' })
    return
  }
  if (getRoomState().sleep) {
    wakeRoom()
    set({ note: { kind: 'awake' } })
  } else {
    toggleScreen()
    const on = getRoomState().screenOn
    set({ note: { kind: on ? 'screenOn' : 'screenOff' } })
    reportMacStudio({ kind: 'screen', on })
  }
}
