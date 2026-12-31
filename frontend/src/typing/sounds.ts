import { SWITCH_FILES, type SoundSlot } from './switches'

const SOUND_BASE = `${import.meta.env.BASE_URL}sounds/switches`
const MASTER_GAIN = 0.5

const R0_CODES = new Set([
  'Backquote',
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'Digit5',
  'Digit6',
  'Digit7',
  'Digit8',
  'Digit9',
  'Digit0',
  'Minus',
  'Equal',
])

const R1_CODES = new Set([
  'Tab',
  'KeyQ',
  'KeyW',
  'KeyE',
  'KeyR',
  'KeyT',
  'KeyY',
  'KeyU',
  'KeyI',
  'KeyO',
  'KeyP',
  'BracketLeft',
  'BracketRight',
  'Backslash',
])

const R2_CODES = new Set([
  'CapsLock',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyF',
  'KeyG',
  'KeyH',
  'KeyJ',
  'KeyK',
  'KeyL',
  'Semicolon',
  'Quote',
])

const R3_CODES = new Set([
  'ShiftLeft',
  'IntlBackslash',
  'KeyZ',
  'KeyX',
  'KeyC',
  'KeyV',
  'KeyB',
  'KeyN',
  'KeyM',
  'Comma',
  'Period',
  'Slash',
  'ShiftRight',
])

type SwitchBank = {
  id: string
  hasSpecials: boolean
  buffers: Map<SoundSlot, AudioBuffer>
}

interface AudioHost {
  AudioContext?: typeof AudioContext
  webkitAudioContext?: typeof AudioContext
}

let audioCtx: AudioContext | null = null
let masterGain: GainNode | null = null
let activeBank: SwitchBank | null = null
let requestSeq = 0

const decodedCache = new Map<string, SwitchBank>()
const inFlight = new Map<string, Promise<SwitchBank>>()

/** Maps a KeyboardEvent.code and phase to the exact audio slot available for the active switch. */
export function resolveSlot(
  code: string,
  phase: 'press' | 'release',
  hasSpecials: boolean,
): SoundSlot {
  if (code === 'Backspace') {
    if (hasSpecials) return phase === 'press' ? 'press/BACKSPACE' : 'release/BACKSPACE'
    return phase === 'press' ? 'press/GENERIC_R2' : 'release/GENERIC'
  }
  if (code === 'Enter' || code === 'NumpadEnter') {
    if (hasSpecials) return phase === 'press' ? 'press/ENTER' : 'release/ENTER'
    return phase === 'press' ? 'press/GENERIC_R2' : 'release/GENERIC'
  }
  if (code === 'Space') {
    if (hasSpecials) return phase === 'press' ? 'press/SPACE' : 'release/SPACE'
    return phase === 'press' ? 'press/GENERIC_R4' : 'release/GENERIC'
  }
  if (phase === 'release') return 'release/GENERIC'
  if (R0_CODES.has(code)) return 'press/GENERIC_R0'
  if (R1_CODES.has(code)) return 'press/GENERIC_R1'
  if (R2_CODES.has(code)) return 'press/GENERIC_R2'
  if (R3_CODES.has(code)) return 'press/GENERIC_R3'
  return 'press/GENERIC_R4'
}

function ensureAudio(): { ctx: AudioContext; gain: GainNode } {
  if (audioCtx && masterGain) return { ctx: audioCtx, gain: masterGain }
  const host = globalThis as unknown as AudioHost
  const Ctor = host.AudioContext ?? host.webkitAudioContext
  if (!Ctor) {
    throw new Error('Web Audio is not available')
  }
  const ctx = new Ctor()
  const gain = ctx.createGain()
  gain.gain.value = MASTER_GAIN
  gain.connect(ctx.destination)
  audioCtx = ctx
  masterGain = gain
  return { ctx, gain }
}

async function fetchSlot(ctx: AudioContext, id: string, slot: SoundSlot): Promise<[SoundSlot, AudioBuffer]> {
  const url = `${SOUND_BASE}/${id}/${slot}.mp3`
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status}`)
  }
  const contentType = res.headers?.get?.('content-type') ?? ''
  if (contentType.includes('text/html')) {
    throw new Error(`Unexpected HTML response for ${url}`)
  }
  const raw = await res.arrayBuffer()
  const buf = await ctx.decodeAudioData(raw)
  return [slot, buf]
}

async function loadSwitch(id: string, slots: readonly SoundSlot[]): Promise<SwitchBank> {
  const cached = decodedCache.get(id)
  if (cached) return cached

  const pending = inFlight.get(id)
  if (pending) return pending

  const { ctx } = ensureAudio()
  const job = Promise.all(slots.map((slot) => fetchSlot(ctx, id, slot)))
    .then((entries) => {
      const bank: SwitchBank = {
        id,
        hasSpecials: slots.includes('press/SPACE'),
        buffers: new Map(entries),
      }
      decodedCache.set(id, bank)
      return bank
    })
    .finally(() => {
      // Clear in-flight entry on completion or error so failed fetches can be retried.
      inFlight.delete(id)
    })

  inFlight.set(id, job)
  return job
}

export async function setSwitch(id: string): Promise<void> {
  const slots = SWITCH_FILES[id]
  if (!slots) {
    throw new Error(`Unknown switch: ${id}`)
  }
  const seq = ++requestSeq
  const bank = await loadSwitch(id, slots)
  // Only the latest setSwitch call becomes active even if an earlier fetch finishes later.
  if (seq === requestSeq) {
    activeBank = bank
  }
}

export function playKey(code: string, phase: 'press' | 'release'): void {
  try {
    if (!audioCtx || !masterGain || !activeBank) return
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {})
    }
    const slot = resolveSlot(code, phase, activeBank.hasSpecials)
    const buffer = activeBank.buffers.get(slot)
    if (!buffer) return
    const src = audioCtx.createBufferSource()
    src.buffer = buffer
    src.connect(masterGain)
    src.start(0)
  } catch {
    // Contract: playKey never throws.
  }
}

/** Internal test helper to clear cached AudioContext and switch banks between tests. */
export function resetSoundsForTest(): void {
  audioCtx = null
  masterGain = null
  activeBank = null
  requestSeq = 0
  decodedCache.clear()
  inFlight.clear()
}
