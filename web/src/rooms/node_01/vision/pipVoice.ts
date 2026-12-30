import type { Pip3DEmotionId } from '../../../pip/autonomy/emotionEngine'
import { getPipPresence, pipMayTalk } from '../../../pip/presence'
import { audioContext } from './chime'

export interface EmotionSoundSpec {
  wave: OscillatorType
  /** Sequence of frequency notes (Hz) played in order. */
  notes: readonly number[]
  /** Duration of each note (seconds). */
  stepSec: number
  /** Peak gain (kept soft and pleasant). */
  gain: number
}

/**
 * Distinct synthesized Web Audio cues for PIP's six 3D emotions:
 * - happy: bright ascending major chirp
 * - sad: gentle descending minor sigh
 * - sulky: clipped low grumpy double-buzz
 * - excited: rapid sparkly arpeggio
 * - shy: quiet fluttered double-pip
 * - sleepy: slow low falling yawn
 */
export const PIP_EMOTION_SOUNDS: Record<Pip3DEmotionId, EmotionSoundSpec> = {
  happy: { wave: 'sine', notes: [523.25, 659.25, 783.99], stepSec: 0.085, gain: 0.08 },
  sad: { wave: 'sine', notes: [392.0, 329.63, 277.18], stepSec: 0.16, gain: 0.065 },
  sulky: { wave: 'triangle', notes: [220.0, 185.0], stepSec: 0.11, gain: 0.085 },
  excited: { wave: 'triangle', notes: [587.33, 739.99, 880.0, 1174.66], stepSec: 0.06, gain: 0.08 },
  shy: { wave: 'sine', notes: [440.0, 493.88, 466.16], stepSec: 0.095, gain: 0.045 },
  sleepy: { wave: 'sine', notes: [311.13, 246.94, 207.65], stepSec: 0.21, gain: 0.05 },
}

let lastPlayedAt = 0

/**
 * Plays PIP's synthesized emotion chirp when unmuted, visible, and awake.
 * Strictly obeys `pip mute`, `pip hide`, and `pip sleep`.
 */
export function playPipEmotionSound(emotion: Pip3DEmotionId, nowMs = Date.now()): boolean {
  if (!pipMayTalk(getPipPresence())) return false
  if (nowMs - lastPlayedAt < 500) return false
  const ctx = audioContext()
  if (!ctx) return false
  lastPlayedAt = nowMs
  playNotes(ctx, PIP_EMOTION_SOUNDS[emotion])
  return true
}

/** PIP counting: a short note on each beat, the last one higher and longer. */
export function playPipBeat(beat: 0 | 1 | 2): void {
  if (!pipMayTalk(getPipPresence())) return
  const ctx = audioContext()
  if (ctx) playNotes(ctx, { wave: 'triangle', notes: [beat === 2 ? 783.99 : 523.25], stepSec: beat === 2 ? 0.26 : 0.12, gain: 0.08 })
}

function playNotes(ctx: AudioContext, spec: EmotionSoundSpec) {
  const start = ctx.currentTime
  spec.notes.forEach((freq, i) => {
    const at = start + i * spec.stepSec
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = spec.wave
    osc.frequency.setValueAtTime(freq, at)
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.linearRampToValueAtTime(spec.gain, at + 0.014)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + spec.stepSec * 1.15)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(at)
    osc.stop(at + spec.stepSec * 1.2)
  })
}
