import type { Pip3DEmotionId, PipMoodId } from '../autonomy/emotionEngine'
import { FEELING_EMOTIONS, type Feelings } from './feelingsModel'

export const PIP_VOICE_TONES = [
  'warm',
  'playful',
  'hyped',
  'bashful',
  'hurt',
  'huffy',
  'drowsy',
  'mixed',
] as const

export type PipVoiceTone = (typeof PIP_VOICE_TONES)[number]

export interface VoiceTone {
  tone: PipVoiceTone
  strength: number
}

export type ApologyStage = 'still_huffy' | 'half_forgiven' | 'fine'

/** Top two feelings within this margin pointing opposite ways on valence produce 'mixed'. */
export const MIXED_MARGIN = 0.12

/** Same arousal boundary used by 'pip feel' to separate calm warmth from lively playfulness. */
const PLAYFUL_AROUSAL = 0.55

/** Valence direction of each feeling; sleepy is neutral so it never pairs into 'mixed'. */
const VALENCE_SIGN: Readonly<Record<Pip3DEmotionId, -1 | 0 | 1>> = {
  happy: 1,
  excited: 1,
  shy: 1,
  sad: -1,
  sulky: -1,
  sleepy: 0,
}

function clamp01(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  if (value >= 1) return 1
  return value
}

/** Picks the top two feelings from `p`, breaking ties in favor of the labels already on `feelings`. */
function topTwoOf(feelings: Feelings): [Pip3DEmotionId, Pip3DEmotionId] {
  let top: Pip3DEmotionId = feelings.top
  let topP = feelings.p[top] ?? 0
  for (const em of FEELING_EMOTIONS) {
    const prob = feelings.p[em] ?? 0
    if (prob > topP) {
      top = em
      topP = prob
    }
  }

  let second: Pip3DEmotionId = feelings.second !== top ? feelings.second : top === 'happy' ? 'sad' : 'happy'
  let secondP = feelings.p[second] ?? -1
  for (const em of FEELING_EMOTIONS) {
    if (em === top) continue
    const prob = feelings.p[em] ?? 0
    if (prob > secondP) {
      second = em
      secondP = prob
    }
  }
  return [top, second]
}

/**
 * Maps the recurrent emotion network's output to a single spoken voice tone and 0..1 strength.
 * Pure: no side effects, no counters, no global state.
 */
export function toneFor(feelings: Feelings): VoiceTone {
  const [top, second] = topTwoOf(feelings)
  const pTop = clamp01(feelings.p[top] ?? 0)
  const pSecond = clamp01(feelings.p[second] ?? 0)

  if (pTop - pSecond <= MIXED_MARGIN + 1e-9 && VALENCE_SIGN[top] * VALENCE_SIGN[second] < 0) {
    return { tone: 'mixed', strength: clamp01(pTop + pSecond) }
  }

  switch (top) {
    case 'excited':
      return { tone: 'hyped', strength: pTop }
    case 'shy':
      return { tone: 'bashful', strength: pTop }
    case 'sad':
      return { tone: 'hurt', strength: pTop }
    case 'sulky':
      return { tone: 'huffy', strength: pTop }
    case 'sleepy':
      return { tone: 'drowsy', strength: pTop }
    case 'happy':
    default:
      return { tone: feelings.arousal >= PLAYFUL_AROUSAL ? 'playful' : 'warm', strength: pTop }
  }
}

/** Whether a feeling is one of the two that lead right now. */
export function isMixing(feeling: Pip3DEmotionId, feelings: Feelings): boolean {
  return topTwoOf(feelings).includes(feeling)
}

/** Whether a tone is unambiguously upbeat (safe for playful extras like brags or suggestions). */
export function isPositiveTone(tone: PipVoiceTone): boolean {
  return tone === 'warm' || tone === 'playful' || tone === 'hyped'
}

/**
 * 3D face label matching a spoken tone so the face never contradicts the line being read.
 * For 'mixed', follows whichever feeling leads the blend (falling back to 'shy').
 */
export function faceForTone(tone: PipVoiceTone, feelings?: Feelings): Pip3DEmotionId {
  switch (tone) {
    case 'warm':
    case 'playful':
      return 'happy'
    case 'hyped':
      return 'excited'
    case 'bashful':
      return 'shy'
    case 'hurt':
      return 'sad'
    case 'huffy':
      return 'sulky'
    case 'drowsy':
      return 'sleepy'
    case 'mixed':
      return feelings ? topTwoOf(feelings)[0] : 'shy'
  }
}

/**
 * The face for a line that was not picked by feeling, such as naming an object. Its usual face is
 * a cheerful one: a sulking PIP may still show you around, but it does so with a sulky face.
 */
export function faceWhileSaying(usual: PipMoodId | Pip3DEmotionId, feelings?: Feelings): PipMoodId | Pip3DEmotionId {
  if (!feelings || (usual !== 'happy' && usual !== 'curious')) return usual
  const { tone } = toneFor(feelings)
  return isPositiveTone(tone) ? usual : faceForTone(tone, feelings)
}

/**
 * How far an apology has softened a huffy or torn PIP, derived strictly from the network's
 * current probabilities and valence rather than a turn counter.
 */
export function apologyStageFor(feelings: Feelings): ApologyStage {
  const { tone } = toneFor(feelings)
  const sulky = clamp01(feelings.p.sulky ?? 0)
  const happy = clamp01(feelings.p.happy ?? 0)

  if (tone === 'huffy') {
    if (sulky >= 0.45 || feelings.valence < -0.1) return 'still_huffy'
    if (feelings.valence < 0.05) return 'half_forgiven'
    return 'fine'
  }

  if (tone === 'mixed') {
    // Once warmth overtakes the grudge and valence turns clearly positive, PIP lets it go.
    if (happy > sulky && feelings.valence >= 0.05) return 'fine'
    return 'half_forgiven'
  }

  return 'fine'
}

/** Short optional tails that color a direct answer without replacing any command or hint. */
export const DIRECT_ANSWER_TONE_TAIL: Partial<Record<PipVoiceTone, { vi: string; en: string }>> = {
  bashful: { vi: ' …đừng nhìn tui kỹ quá nha.', en: ' …don’t stare too close.' },
  hurt: { vi: ' Hơi buồn xíu mà vẫn chỉ bạn nè.', en: ' Bit down, still got you though.' },
  huffy: { vi: ' Nói vậy chứ tui vẫn hơi dỗi đó.', en: ' Still a bit huffy, though.' },
  drowsy: { vi: ' …ngáp nhẹ cái.', en: ' …tiny yawn.' },
  mixed: { vi: ' Lòng đang rối xíu mà vẫn phụ bạn liền.', en: ' Mixed feelings today, still helping.' },
}
