/**
 * What PIP asks the visitor to by itself: a look into its MacBook, and a game of rock-paper-scissors. When it may,
 * and in which words. It asks a few times at most, and waits longer after a 'later'.
 */

import type { Lang } from '../i18n'
import type { Feelings } from './feelings/feelingsModel'
import { moodBucketFor, type MoodBucket } from './hands/rpsDialogue'

/** From coming into the room to the first time PIP asks (ms): time to look around first, and one thing at a time. */
const MACBOOK_AFTER = 30_000
const GAME_AFTER = 90_000
/** Until it asks again: after no answer, after 'later', and once the visitor has been there. */
const AGAIN_AFTER = 4 * 60_000
const LATER_AFTER = 15 * 60_000
const DONE_AFTER = 8 * 60_000
/** Times it asks without the visitor taking it up. */
const ASKS_MAX = 3

type Words = Record<Lang, string>

const FIRST: Record<MoodBucket, readonly Words[]> = {
  upbeat: [
    { vi: 'Ê bạn, làm ván oẳn tù tì hông? Tui cá là bạn không thắng nổi tui 3 ván đâu!', en: 'Hey, rock-paper-scissors? Bet you can’t take three rounds off me!' },
    { vi: 'Tay tui ngứa ngáy quá nè… búa, bao hay kéo? Vô chơi với tui một trận đi!', en: 'My hands are itching… rock, paper or scissors? Come play me a match!' },
    { vi: 'Đố bạn biết tui sắp ra gì đó! Oẳn tù tì một trận cho vui nha?', en: 'Bet you can’t guess my next throw! Quick rock-paper-scissors match?' },
    { vi: 'Nghỉ tay xíu đi bạn! Oẳn tù tì chạm 3, ai thua phải khen người kia nha.', en: 'Take a break! First to three, and the loser owes a compliment.' },
  ],
  sulky: [
    { vi: 'Hứ, bơ tui hoài… Oẳn tù tì một trận đi rồi tui hết dỗi.', en: 'Hmph, ignoring me… One match of rock-paper-scissors and I’ll stop pouting.' },
    { vi: 'Tui đang quạu nha. Dám oẳn tù tì với tui lúc này hông?', en: 'I’m grumpy right now. Dare to play me at rock-paper-scissors?' },
  ],
  soft: [
    { vi: 'Bạn ơi… rảnh hông, chơi oẳn tù tì với tui một ván nha?', en: 'Hey… got a minute? Play a little rock-paper-scissors with me?' },
    { vi: 'Tui hơi buồn tay á. Oẳn tù tì nhẹ nhàng một trận hen?', en: 'I’m a bit restless. An easy match of rock-paper-scissors?' },
  ],
}

const AGAIN: readonly Words[] = [
  { vi: 'Nãy rủ mà bạn chưa trả lời nha. Hay là… sợ thua tui rồi?', en: 'You never answered me earlier. Or are you… scared to lose?' },
  { vi: 'Oẳn tù tì đi mà! Tui chấp bạn biết trước là tui chọn trước luôn đó.', en: 'Come on, rock-paper-scissors! I even lock my sign in before you throw.' },
  { vi: 'Một trận thôi, có mấy phút hà! Tui đếm, bạn chỉ cần giơ tay.', en: 'Just one match, it only takes minutes! I count, you just throw.' },
]

const AFTER_PIP_WON: readonly Words[] = [
  { vi: 'Trận trước tui thắng đó nha. Bạn tính để yên vậy luôn hả? Vô gỡ đi!', en: 'I won last time, you know. Letting that stand? Come even it up!' },
  { vi: 'Cúp oẳn tù tì vẫn ở chỗ tui nè. Có giỏi thì lấy lại đi!', en: 'The trophy’s still on my side. Come and take it back!' },
]

const AFTER_PLAYER_WON: readonly Words[] = [
  { vi: 'Tui tập nãy giờ rồi! Cho tui phục thù trận oẳn tù tì hồi nãy đi!', en: 'I’ve been practising! Give me a rematch for that last one!' },
  { vi: 'Trận trước tui nhường thôi nha… Dám đấu lại hông?', en: 'I let you have that last match… Dare to go again?' },
]

const MACBOOK: Record<MoodBucket, readonly Words[]> = {
  upbeat: [
    { vi: 'Ê nè, muốn biết thêm về tui hông? Bấm vô cái MacBook coi thử đi!', en: 'Psst, want to know more about me? Click the MacBook and see!' },
    { vi: 'Bí mật của tui nằm hết trong MacBook đó. Dám mở ra coi hông?', en: 'All my secrets are in that MacBook. Dare to open it?' },
    { vi: 'Ê, trong MacBook có tui bản bự lắm luôn á! Vô nói chuyện với tui đi!', en: 'Hey, there’s a really big me in the MacBook! Come and talk!' },
  ],
  sulky: [
    { vi: 'Hứ, vô phòng nãy giờ mà hổng thèm tìm hiểu tui gì hết. MacBook kìa, bấm vô đi!', en: 'Hmph, all this time here and not one question about me. The MacBook’s right there!' },
    { vi: 'Muốn biết sao tui dỗi hông? Mở MacBook ra mà hỏi!', en: 'Want to know why I’m sulking? Open the MacBook and ask!' },
  ],
  soft: [
    { vi: 'Bạn ơi… muốn biết thêm về tui hông? Tui để hết trong MacBook đó.', en: 'Hey… want to know more about me? It’s all in the MacBook.' },
    { vi: 'Tui có viết nhật ký trong MacBook á… bạn ngó thử hông?', en: 'I keep a diary in the MacBook… want a peek?' },
  ],
}

const MACBOOK_AGAIN: readonly Words[] = [
  { vi: 'Ủa, chưa bấm vô MacBook hả? Tui chờ bạn trong đó nãy giờ luôn á!', en: 'Still haven’t clicked the MacBook? I’ve been waiting for you in there!' },
  { vi: 'Nói nhỏ nghe nè: MacBook có 18 động tác của tui, bấm cái nào tui diễn cái đó!', en: 'Between us: the MacBook has 18 moves of mine. Press one and I do it!' },
]

/** When PIP may ask for one thing, and what it says. */
export class Inviter {
  private nextAt = Infinity
  private asks = 0
  private said: Words | null = null
  private readonly firstAfter: number
  private readonly pool: (asks: number, feelings?: Feelings) => readonly Words[]
  private readonly random: () => number

  constructor(firstAfter: number, pool: (asks: number, feelings?: Feelings) => readonly Words[], random: () => number = Math.random) {
    this.firstAfter = firstAfter
    this.pool = pool
    this.random = random
  }

  /** The visitor is in the room; only the first call counts. */
  arrive(now: number): void {
    if (this.nextAt === Infinity) this.nextAt = now + this.firstAfter
  }

  due(now: number): boolean {
    return this.asks < ASKS_MAX && now >= this.nextAt
  }

  /** What PIP would say now, not what it said last. It has not asked until `asked` is called. */
  line(lang: Lang, feelings?: Feelings): string {
    const fresh = this.pool(this.asks, feelings).filter(words => words !== this.said)
    this.said = fresh[Math.floor(this.random() * fresh.length)]
    return this.said[lang]
  }

  asked(now: number): void {
    this.asks += 1
    this.nextAt = now + AGAIN_AFTER
  }

  later(now: number): void {
    this.nextAt = now + LATER_AFTER
  }

  /** The visitor went there, by whichever way. */
  opened(now: number): void {
    this.asks = 0
    this.nextAt = now + DONE_AFTER
  }

  /** Nothing more to ask for on this visit. */
  done(): void {
    this.asks = ASKS_MAX
  }
}

/** After a match it asks for the next one, by who won. */
export class GameInviter extends Inviter {
  private lastWinner: 'pip' | 'player' | null = null

  constructor(random?: () => number) {
    super(GAME_AFTER, (asks, feelings) => asks > 0
      ? AGAIN
      : this.lastWinner === 'pip'
        ? AFTER_PIP_WON
        : this.lastWinner === 'player'
          ? AFTER_PLAYER_WON
          : FIRST[moodBucketFor(feelings)], random)
  }

  finished(now: number, winner: 'pip' | 'player'): void {
    this.opened(now)
    this.lastWinner = winner
  }
}

/** One each for the visit: leaving the room and coming back does not start them over. */
export const gameInviter = new GameInviter()
export const macbookInviter = new Inviter(MACBOOK_AFTER, (asks, feelings) => (asks > 0 ? MACBOOK_AGAIN : MACBOOK[moodBucketFor(feelings)]))
