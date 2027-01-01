import type { Lang } from '../host'

/*
 * What PIP says about the phone in the visitor's hand during a stretch of work. It has promised to be quiet then; this is the
 * one thing it was asked to speak up about. No React and no camera here: the room says what happened.
 */

export type PhoneMoment = 'picked' | 'still' | 'down'
type Words = Readonly<Record<Lang, string>>

export const PHONE_LINES: Readonly<Record<PhoneMoment, readonly Words[]>> = {
  picked: [
    { vi: 'Ê ê, tui thấy điện thoại rồi nha! Bỏ xuống học tiếp đi.', en: 'Hey, I can see that phone! Put it down, back to work.' },
    { vi: 'Ủa, đang học mà? Điện thoại úp xuống giùm tui.', en: 'Um, were we not studying? Phone face down, please.' },
    { vi: 'Nó chạy đi đâu mà sợ. Hết giờ rồi coi!', en: 'That phone is not going anywhere. Look when time is up!' },
    { vi: 'Bắt quả tang! Cất điện thoại đi rồi tui giả bộ chưa thấy.', en: 'Caught you! Put it away and I saw nothing.' },
  ],
  still: [
    { vi: 'Vẫn cầm hả? Nhắc lần này nữa thôi đó.', en: 'Still holding it? I am only saying it this once more.' },
    { vi: 'Một phút rồi nha. Sách nó đang nhìn bạn kìa.', en: 'That is a whole minute. Your book is staring at you.' },
    { vi: 'Lướt thêm là tui dỗi thiệt á. Bỏ xuống đi mà!', en: 'Keep scrolling and I will really sulk. Put it down!' },
  ],
  down: [
    { vi: 'Ngoan! Học tiếp nào, tui im đây.', en: 'Good! On we go, I am quiet again.' },
    { vi: 'Bỏ xuống rồi kìa. Tui tự hào ghê.', en: 'Phone down. I am so proud.' },
    { vi: 'Vậy chớ! Ráng nốt rồi hẵng coi.', en: 'That is it! Finish first, then look.' },
  ],
}

const last = new Map<PhoneMoment, Words>()

/** A line for it, not the one said last time. */
export function phoneLine(moment: PhoneMoment, lang: Lang, random: () => number = Math.random): string {
  const fresh = PHONE_LINES[moment].filter(words => words !== last.get(moment))
  const words = fresh[Math.floor(random() * fresh.length)]
  last.set(moment, words)
  return words[lang]
}

const watchers = new Set<(moment: PhoneMoment) => void>()

export function reportPhone(moment: PhoneMoment): void {
  for (const watch of [...watchers]) watch(moment)
}

export function watchPhone(watch: (moment: PhoneMoment) => void): () => void {
  watchers.add(watch)
  return () => { watchers.delete(watch) }
}
