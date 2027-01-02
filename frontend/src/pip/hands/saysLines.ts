import type { Lang } from '../host'
import type { Pip3DEmotionId } from '../autonomy/emotionEngine'
import type { PipAnimationId } from '../types'
import type { SaysResult, SaysSign, SaysTurn } from './saysGame'

// What PIP says while it plays "PIP bảo" (saysGame.ts).

type Words = Record<Lang, string>

export const SAYS_SIGN_NAMES: Record<SaysSign, Words> = {
  fist: { vi: 'Nắm tay', en: 'Fist' },
  open: { vi: 'Xoè tay', en: 'Open hand' },
  two: { vi: 'Hai ngón', en: 'Two fingers' },
  thumb: { vi: 'Ngón cái', en: 'Thumbs up' },
}

const ORDERS: Record<SaysSign, Words> = {
  fist: { vi: 'nắm tay lại', en: 'make a fist' },
  open: { vi: 'xoè tay ra', en: 'open your hand' },
  two: { vi: 'giơ hai ngón', en: 'two fingers up' },
  thumb: { vi: 'giơ ngón cái', en: 'thumbs up' },
}

/** Who else may "say" so, at the hard level: none of them is PIP (LURES in saysGame.ts counts them). */
export const SAYS_LURES: readonly Words[] = [
  { vi: 'Mèo bảo', en: 'The cat says' },
  { vi: 'PIP nghĩ', en: 'PIP thinks' },
  { vi: 'Cái đèn bảo', en: 'The lamp says' },
  { vi: 'PIP mơ thấy', en: 'PIP dreams' },
]

/** The call itself: with "PIP says" it is to be done, without it is a trick. */
export function sayOrder({ sign, says, lure }: SaysTurn, lang: Lang): string {
  const order = ORDERS[sign][lang]
  if (lure !== undefined) return `${SAYS_LURES[lure][lang]}: ${order}!`
  return says ? (lang === 'vi' ? `PIP bảo: ${order}!` : `PIP says: ${order}!`) : `${order[0].toUpperCase()}${order.slice(1)}!`
}

type Moment = SaysResult | 'over' | 'record'

const LINES: Record<Moment, readonly Words[]> = {
  did: [
    { vi: 'Lẹ dữ! Chuẩn luôn.', en: 'That was quick! Spot on.' },
    { vi: 'Ngoan ghê, tui bảo là làm liền.', en: 'So good, I say it and you do it.' },
    { vi: 'Đúng rồi nè! Tiếp nha.', en: 'That is it! Next one.' },
    { vi: 'Tay bạn nhanh hơn ăng-ten tui luôn á.', en: 'Your hand beats my antenna.' },
    { vi: 'Hay! Để tui hô lẹ hơn coi sao.', en: 'Nice! Let me call it faster.' },
  ],
  still: [
    { vi: 'Xí, không lừa được bạn rồi.', en: 'Aw, you did not fall for it.' },
    { vi: 'Khôn ghê! Tui có bảo đâu mà.', en: 'Clever! I never said "PIP says".' },
    { vi: 'Bạn đứng im làm tui quê quá trời.', en: 'You kept still. Now I feel silly.' },
    { vi: 'Tai thính dữ! Tui phải gài kỹ hơn mới được.', en: 'Sharp ears! I need better tricks.' },
  ],
  missed: [
    { vi: 'Chậm mất rồi! Tui bảo thiệt mà.', en: 'Too late! I really did say it.' },
    { vi: 'Ơ, tui bảo đàng hoàng mà bạn hổng làm.', en: 'Hey, I said it properly and you did not do it.' },
    { vi: 'Trật rồi nha. Nghe kỹ câu sau nè!', en: 'Missed it. Listen closely to the next one!' },
    { vi: 'Hụt rồi! Lẹ tay lên chút xíu nữa.', en: 'Just missed! A bit quicker next time.' },
  ],
  fooled: [
    { vi: 'Hehe, tui đâu có nói “PIP bảo”!', en: 'Hehe, I never said "PIP says"!' },
    { vi: 'Dính bẫy rồi nha! Tui hô chơi thôi.', en: 'Gotcha! I was only shouting.' },
    { vi: 'Ai bảo mà bạn làm? Hổng phải tui nha.', en: 'Who told you to? Not me!' },
    { vi: 'Lừa được rồi! Ăng-ten tui rung vì vui nè.', en: 'Fooled you! My antenna is buzzing with joy.' },
  ],
  over: [
    { vi: 'Hết ba lượt rồi! Làm ván nữa gỡ không?', en: 'Three misses, game over! Want to go again?' },
    { vi: 'Tui thắng nha! Mà bạn chơi cũng dữ đó.', en: 'I win! You played well though.' },
    { vi: 'Xong ván này! Tui còn nhiều bẫy lắm á.', en: 'That is the game! I have plenty more tricks.' },
    { vi: 'Nghỉ tay chút rồi phục thù nha.', en: 'Rest that hand, then take your revenge.' },
  ],
  record: [
    { vi: 'Kỷ lục mới luôn! Tui phục bạn sát đất.', en: 'A new best! I bow to you.' },
    { vi: 'Ủa sao giỏi vậy trời? Phá kỷ lục rồi kìa!', en: 'How are you this good? That is a new best!' },
    { vi: 'Chưa ván nào cao cỡ này! Tui sẽ kể hoài luôn.', en: 'Never been this high! I will brag about it forever.' },
    { vi: 'Đỉnh quá! Tui phải nghĩ bẫy mới thôi.', en: 'Amazing! I have to come up with new tricks.' },
  ],
}

const LOOKS: Record<Moment, { face: Pip3DEmotionId; animation: PipAnimationId }> = {
  did: { face: 'happy', animation: 'bounce' },
  still: { face: 'sulky', animation: 'head_tilt' },
  missed: { face: 'shy', animation: 'head_tilt' },
  fooled: { face: 'excited', animation: 'dance' },
  over: { face: 'happy', animation: 'celebration' },
  record: { face: 'excited', animation: 'celebration' },
}

export interface SaysWords { text: string; face: Pip3DEmotionId; animation: PipAnimationId }

/** Picks a line for each moment, never the one it used for it last. */
export function createSaysTalk(random: () => number = Math.random) {
  const last = new Map<Moment, Words>()
  return (moment: Moment, lang: Lang): SaysWords => {
    const fresh = LINES[moment].filter(words => words !== last.get(moment))
    const words = fresh[Math.floor(random() * fresh.length)]
    last.set(moment, words)
    return { text: words[lang], ...LOOKS[moment] }
  }
}

export const SAYS_LINES = LINES
