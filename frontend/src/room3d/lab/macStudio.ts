import { CV_FILE, OWNER_LINKS } from '../../shared/config/owner'

// The Mac Studio while it is held out of the room: what is plugged in, which side is seen, and what came of it. Its 3D
// (scene/props/macStudioRig) and its panel (popup/MacStudioPanel) both read and drive this, so either can do everything.

export type MacPort = 'hdmi' | 'ethernet' | 'usb'
export type MacSide = 'front' | 'back'
/** What can be pressed on it. */
export type MacPiece = MacPort | 'card'

export const MAC_PORTS: readonly MacPort[] = ['hdmi', 'ethernet', 'usb']

/** What each piece is, and where it leads. */
export const MAC_PIECES: Record<MacPiece, { side: MacSide; en: string; vi: string; to: string }> = {
  hdmi: { side: 'back', en: 'HDMI cable', vi: 'Dây HDMI', to: 'GitHub' },
  ethernet: { side: 'back', en: 'Network cable', vi: 'Dây mạng', to: 'LinkedIn' },
  usb: { side: 'back', en: 'USB plug', vi: 'Đầu USB', to: 'Email' },
  card: { side: 'front', en: 'SD card', vi: 'Thẻ SD', to: 'CV' },
}

/** What the visitor's last move came to. */
export type MacNote = { kind: 'opened' | 'empty'; port: MacPort } | { kind: 'reading' | 'cv' | 'noCv' }

export interface MacState {
  side: MacSide
  /** A side asked for by a button: the 3D turns to it. `ask` tells one request from the next. */
  turnTo: { side: MacSide; ask: number } | null
  plugged: Readonly<Partial<Record<MacPiece, boolean>>>
  /** The piece under the pointer. */
  pointed: MacPiece | null
  note: MacNote | null
}

/** Ms from a push to what it does: the plug is home by then. Well within the second Safari lets a click open a page. */
export const PLUG_MS = 320

/** The address a port opens; null while it is not filled in, or is not one that can be opened. */
export function macLink(port: MacPort, links: typeof OWNER_LINKS = OWNER_LINKS): string | null {
  if (port === 'usb') {
    const email = links.email.trim()
    return /^[^\s@?&]+@[^\s@?&]+$/.test(email) ? `mailto:${email}` : null
  }
  const link = (port === 'hdmi' ? links.github : links.linkedin).trim()
  return /^https:\/\/\S+$/.test(link) ? link : null
}

const AT_REST: MacState = { side: 'front', turnTo: null, plugged: {}, pointed: null, note: null }

let current = AT_REST
let asks = 0
const pending = new Map<MacPiece, ReturnType<typeof setTimeout>>()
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

/** It comes out as it stands in the room, nothing plugged in; and it goes back so. */
export function resetMacStudio(): void {
  for (const timer of pending.values()) clearTimeout(timer)
  pending.clear()
  set(AT_REST)
}

/** Which side the visitor sees now, by hand or by the button. */
export function seeMacSide(side: MacSide): void {
  if (side !== current.side) set({ side, note: null })
}

export function turnMacTo(side: MacSide): void {
  set({ turnTo: { side, ask: ++asks } })
}

export function pointAtMac(piece: MacPiece | null): void {
  if (piece !== current.pointed) set({ pointed: piece })
}

function open(href: string): void {
  const link = document.createElement('a')
  link.href = href
  // A page opens beside the room; an email opens in the mail app, which needs no tab.
  if (href.startsWith('https:')) {
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
  }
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
  if (!found) return
  const link = document.createElement('a')
  link.href = `/${CV_FILE}`
  link.download = CV_FILE
  link.click()
}

function plugIn(port: MacPort): void {
  const href = macLink(port)
  set({ note: { kind: href ? 'opened' : 'empty', port } })
  if (href) open(href)
}

/** Pushes a plug or the card in, or pulls it out again. What it opens, it opens once it is in. */
export function pushMacPiece(piece: MacPiece): void {
  const plugged = !current.plugged[piece]
  clearTimeout(pending.get(piece))
  pending.delete(piece)
  set({ plugged: { ...current.plugged, [piece]: plugged }, note: null })
  if (plugged) pending.set(piece, setTimeout(() => {
    pending.delete(piece)
    if (piece === 'card') void readCard()
    else plugIn(piece)
  }, PLUG_MS))
}
