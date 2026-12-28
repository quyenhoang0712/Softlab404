import { audioContext } from './chime'
import { musicEngine } from './workspaces/musicEngine'

/** An open E minor 7, low string to high, in Hz. */
const CHORD = [82.41, 123.47, 146.83, 196, 246.94, 329.63]
/** Seconds between one string and the next, and how long each rings. */
const STAGGER_S = 0.032
const RING_S = 2.2

/** One plucked string (Karplus–Strong): a burst of noise going round a loop one period long, softened a little each time. */
export function pluck(pitch: number, rate: number, seconds = RING_S): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(rate * seconds))
  const period = Math.max(2, Math.round(rate / pitch))
  for (let i = 0; i < out.length; i++) {
    out[i] = i < period ? Math.random() * 2 - 1 : 0.4985 * (out[i - period] + out[Math.max(0, i - period - 1)])
  }
  // It ends in silence, not in a click.
  const tail = Math.min(out.length, Math.floor(rate * 0.4))
  for (let i = 0; i < tail; i++) out[out.length - 1 - i] *= i / tail
  return out
}

let strings: AudioBuffer[] | null = null
let last: GainNode | null = null

/** A short chord on the guitar, at the room's volume. Call from a click. */
export function strumGuitar(): void {
  const { volume, muted } = musicEngine.getSnapshot()
  const ctx = audioContext()
  if (!ctx || muted || volume <= 0) return
  strings ??= CHORD.map(pitch => {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * RING_S), ctx.sampleRate)
    buffer.copyToChannel(pluck(pitch, ctx.sampleRate), 0)
    return buffer
  })
  const now = ctx.currentTime
  // Strummed again while it rings: the hand damps the strings first.
  last?.gain.setTargetAtTime(0, now, 0.02)
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 3200
  const out = ctx.createGain()
  out.gain.value = volume * 0.3
  tone.connect(out)
  out.connect(ctx.destination)
  last = out
  strings.forEach((buffer, i) => {
    const string = ctx.createBufferSource()
    string.buffer = buffer
    string.connect(tone)
    string.start(now + 0.02 + i * STAGGER_S)
  })
}
