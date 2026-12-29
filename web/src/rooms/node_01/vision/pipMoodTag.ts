import type { Pip3DEmotionId, PipMoodId } from '../../../pip'

/** The mood label on PIP's speech box. */
export const PIP_MOOD_TAG: Record<PipMoodId | Pip3DEmotionId, { vi: string; en: string }> = {
  happy: { vi: 'Vui', en: 'Happy' },
  sad: { vi: 'Buồn', en: 'Sad' },
  sulky: { vi: 'Dỗi', en: 'Sulky' },
  excited: { vi: 'Hào hứng', en: 'Excited' },
  shy: { vi: 'Ngượng', en: 'Shy' },
  sleepy: { vi: 'Buồn ngủ', en: 'Sleepy' },
  // PIP's older moods keep their own names, the same in both languages.
  bored: { vi: 'Chán', en: 'Bored' },
  tired: { vi: 'Mệt', en: 'Tired' },
  curious: { vi: 'Tò mò', en: 'Curious' },
}
