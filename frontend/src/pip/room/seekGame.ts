import type { InteractiveId, Lang } from '../host'
import type { Level } from '../game/level'

/**
 * Pure hide-and-seek ("Trốn tìm") rules, bilingual dialogue pools, timers and localStorage score.
 * Zero React, Three.js or DOM dependencies so every rule is deterministic and testable in Node.
 */

export const SEEK_STORAGE_KEY = 'softlab.pip.seek.v1'
export const SEEK_COUNTDOWN_MS = 4_000

export interface SeekRules {
  /** How long there is to find PIP. */
  durationMs: number
  maxWrong: number
  /** Without a guess for this long, PIP pops its head up. */
  giveawayMs: number
  /** From this giveaway on it also says what it hides by. */
  tellAfter: number
  /** Once in a round, at this wrong guess or instead of the first giveaway, PIP sneaks off to another place, and says so. */
  sneaksAt: number | null
}

export const SEEK_RULES: Readonly<Record<Level, SeekRules>> = {
  easy: { durationMs: 120_000, maxWrong: 8, giveawayMs: 6_000, tellAfter: 2, sneaksAt: null },
  normal: { durationMs: 90_000, maxWrong: 6, giveawayMs: 8_000, tellAfter: 3, sneaksAt: null },
  hard: { durationMs: 60_000, maxWrong: 5, giveawayMs: 12_000, tellAfter: Infinity, sneaksAt: 2 },
}

/** Distance thresholds (metres between 3D anchors) across the ~4.8 m room. */
export const SEEK_TEMP_BANDS = {
  hot: 1.05,
  warm: 1.95,
  cold: 2.95,
} as const

/** Tolerance (metres) below which two consecutive guesses count as the same distance. */
const TREND_EPS = 0.05

/** The objects PIP hides by, spread over the room; where it stands for each is the room's own business (`placeOf`). */
export const SEEK_SPOT_IDS: readonly InteractiveId[] = [
  'electric-guitar',
  'whiteboard',
  'bench-lamp',
  'soldering-station',
  'robot-arm',
  'snake-plant',
  'office-chair',
  'bench-notebook',
  'lab-door',
]

export type V3 = readonly [number, number, number]
export type SeekLinePair = readonly [vi: string, en: string]
export type SeekPhase = 'idle' | 'countdown' | 'seeking' | 'found' | 'lost'
export type SeekCountdownStep = 'intro' | 3 | 2 | 1 | null
export type SeekTemp = 'freezing' | 'cold' | 'warm' | 'hot'
export type SeekTrend = 'warmer' | 'colder' | 'same' | null
export type SeekLossReason = 'guesses' | 'timeout'

export type SeekLineKind =
  | 'intro'
  | 'ready'
  | 'freezing'
  | 'cold'
  | 'warm'
  | 'hot'
  | 'giggle'
  | 'sneaked'
  | 'found_fast'
  | 'found'
  | 'lost_guesses'
  | 'lost_timeout'
  | 'stopped'

export interface SeekStats {
  bestGuesses: number | null
  wins: number
  losses: number
}

export interface SeekStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface SeekSnapshot {
  phase: SeekPhase
  level: Level
  spot: InteractiveId | null
  countdown: SeekCountdownStep
  wrongGuesses: number
  guessesLeft: number
  totalGuesses: number
  timeLeftMs: number
  lastTemp: SeekTemp | null
  lastTrend: SeekTrend
  lossReason: SeekLossReason | null
  fast: boolean
  isNewBest: boolean
  stats: SeekStats
  line: SeekLinePair | null
  lineSeq: number
  giveawaySeq: number
}

export type SeekTickEvent =
  | { kind: 'countdown'; step: 3 | 2 | 1 }
  | { kind: 'seeking'; line: SeekLinePair }
  | { kind: 'giveaway'; spot: InteractiveId; line: SeekLinePair }
  | { kind: 'sneaked'; line: SeekLinePair }
  | { kind: 'lost'; reason: 'timeout'; spot: InteractiveId; line: SeekLinePair }

export type SeekGuessResult =
  | { kind: 'ignored' }
  | { kind: 'found'; spot: InteractiveId; guesses: number; fast: boolean; isNewBest: boolean; line: SeekLinePair }
  | { kind: 'wrong'; temp: SeekTemp; trend: SeekTrend; guessesLeft: number; sneaked: boolean; line: SeekLinePair }
  | { kind: 'lost'; reason: 'guesses'; spot: InteractiveId; line: SeekLinePair }

export const SEEK_LINES: Readonly<Record<SeekLineKind, readonly SeekLinePair[]>> = {
  intro: [
    ['Nhắm mắt lại nha! Tui đi trốn đây, cấm nhìn trộm đó!', 'Close your eyes! Off to hide, and no peeking!'],
    ['Nhắm mắt lại đi bạn! Tui trốn kỹ lắm, đếm rồi mở nha.', 'Shut your eyes! I know a sneaky spot, wait for my count.'],
    ['Nhắm mắt lại nha, để tui lẻn đi trốn một góc kín mít!', 'Eyes shut! Let me slip into a super sneaky hiding spot!'],
    ['Đừng hé mắt nha bạn! Tui kiếm chỗ núp liền đây.', 'No peeking! Give me a second to duck behind something.'],
  ],
  ready: [
    ['Xong rồi! Tui ló ra chút xíu đó, thấy thì bấm vô tui nha.', 'Ready! A bit of me is showing. See it? Click me!'],
    ['Núp xong rồi nè! Nhìn kỹ coi, cái đầu tui hơi to nên lòi ra đó.', 'All tucked in! Look closely, my head is a bit too big to hide.'],
    ['Mở mắt đi bạn! Xoay phòng mà ngó, thấy tui thì bấm liền!', 'Open your eyes! Turn the room, and click me when you see me!'],
    ['Trốn xong rồi nha! Tui đứng sau món đồ nào đó, thò ra một góc.', 'Hidden! I am behind something, with one corner sticking out.'],
  ],
  freezing: [
    ['Đóng băng luôn rồi bạn ơi, xa tui tít mù khơi!', 'Freezing cold! You are miles away from me!'],
    ['Lạnh tê tái luôn! Tui không ở gần góc đó đâu.', 'Ice cold! Nowhere near that side of the room.'],
    ['Đóng băng rồi! Bạn đi tuốt đầu bên kia mất tiêu.', 'Freezing! You wandered to the far side of the room.'],
    ['Lạnh cóng luôn á bạn, góc đó trống trơn à!', 'Brr, freezing! Not a single antenna near there!'],
  ],
  cold: [
    ['Hơi lạnh nha bạn, tui ở cách đó còn khá xa.', 'Pretty cold! Still quite a ways from my spot.'],
    ['Lạnh rồi! Không phải chỗ này đâu, tìm hướng khác đi.', 'Cold! Not over there, try another direction.'],
    ['Mát lạnh luôn á, bạn chưa tới gần tui đâu nha.', 'Chilly! You have not wandered close to me yet.'],
    ['Còn lạnh lắm bạn ơi, tui núp chỗ khác cơ!', 'Still cold! I picked a way sneakier corner!'],
  ],
  warm: [
    ['Ấm ấm rồi đó nha! Bạn đang tới gần vùng của tui.', 'Getting warm! You are in my part of the room.'],
    ['Hơi ấm rồi nè, tui nghe tiếng bước chân bạn á!', 'Warm! I can almost hear you snooping nearby!'],
    ['Ấm rồi bạn ơi! Quanh khu này thôi, nhìn kỹ chút.', 'Warm! Somewhere around here, keep looking!'],
    ['Ấm lên rồi đó, tim tui đập lạch cạch luôn nè!', 'Nice and warm! My little circuits are buzzing!'],
  ],
  hot: [
    ['Nóng phỏng tay luôn! Tui ở ngay sát bên đó rồi!', 'Red hot! I am practically right next to that!'],
    ['Nóng hừng hực rồi bạn ơi, sắp đụng trúng tui luôn!', 'Super hot! One more step and you will bump me!'],
    ['Sát rạt rồi đó! Nóng quá, tui nín thở luôn nè!', 'Burning hot! Holding my breath right beside it!'],
    ['Nóng quá trời ơi! Ngay cạnh chỗ bạn mới bấm đó!', 'So hot! You are right next to my hiding spot!'],
  ],
  giggle: [
    ['Hì hì… chỗ này êm quá trời, bạn đi ngang hoài không thấy!', 'Hehe… super cozy in here, you keep walking right past!'],
    ['Khúc khích… tui vừa nhảy lên đó, bạn thấy không?', 'Teehee… I just hopped up, did you see?'],
    ['Hí hí, bạn đứng nhìn gì lâu vậy? Tui hơi nhúc nhích đó!', 'Hehe, staring so hard! I might have wiggled a tiny bit!'],
    ['Suỵt… tui ló đầu lên rồi đó, nhìn lẹ đi!', 'Shh… my head just popped up, look quick!'],
  ],
  sneaked: [
    ['Hehe, tui vừa lén qua chỗ khác rồi! Tìm lại từ đầu nha.', 'Hehe, I just sneaked off somewhere else! Start looking again.'],
    ['Bạn vừa chớp mắt là tui đổi chỗ liền. Giờ tui ở đâu ta?', 'You blinked, so I switched places. Where am I now?'],
    ['Suỵt… tui nhón chân qua góc khác rồi, chỗ cũ trống trơn á!', 'Shh… I tiptoed to another corner. The old one is empty!'],
    ['Mức Khó mà! Tui được đổi chỗ một lần, và tui vừa đổi xong.', 'It is the hard level! I get to move once, and I just did.'],
  ],
  found_fast: [
    ['Á, mới đó đã tìm ra tui rồi! Ngượng quá, mắt bạn tinh ghê!', 'Whoa, found me so fast! Blushing here, sharp eyes!'],
    ['Ủa sao bạn đoán nhanh dữ vậy! Tui ngại mà cũng nể bạn á!', 'How did you spot me that quick? Shy now, and impressed!'],
    ['Bị bắt tại trận lẹ quá trời! Bạn hiểu phòng này ghê ha!', 'Caught right away! Okay, I am blushing, you know this room!'],
    ['Ơ kìa, tui núp kỹ vậy mà bạn thấy liền! Giỏi quá nha!', 'Hey, I hid so well and you still got me! Respect!'],
  ],
  found: [
    ['Á, bắt được tui rồi! Chơi với bạn vui quá chừng luôn!', 'Aha, you caught me! That round was so much fun!'],
    ['Ú òa! Tui ra đây nè, công nhận bạn chịu khó tìm ghê!', 'Peekaboo! Out I come, you really stuck with it!'],
    ['Tìm ra tui rồi ha! Chỗ đó cũng khó đoán chứ bộ!', 'You found me! Admit it, that spot kept you guessing!'],
    ['Chịu thua bạn luôn! Lần sau tui kiếm chỗ kín hơn nữa nha.', 'Okay, you win! Next time I am finding an even sneakier spot.'],
  ],
  lost_guesses: [
    ['Ú òa! Hết {n} lượt rồi nha, tui thắng! Chỗ này đỉnh quá mà!', 'Ta-da! All {n} tries up, I win! Admit it, that spot was genius!'],
    ['Hì hì, hết lượt đoán rồi! Tui vô địch trốn tìm phòng lab!', 'Hehe, out of guesses! Undefeated hide-and-seek champ right here!'],
    ['Tui tự bước ra nè! Bạn đoán hụt hết trơn, phục tui chưa?', 'Coming out on my own! {n} misses, bow to the hiding master!'],
    ['Tui thắng rồi nha bạn! Núp ngay đây mà bạn không ngờ tới!', 'I win! Hiding right under your nose the whole time!'],
  ],
  lost_timeout: [
    ['Hết {n} giây rồi! Tui thắng nha, núp kỹ tới mức quên tui luôn!', 'Time is up, {n} seconds! I win, hid so well you lost track!'],
    ['Ú òa, hết giờ rồi bạn ơi! Tui ra nhận cúp vô địch trốn tìm!', 'Peekaboo, time is up! Stepping out to claim my hiding trophy!'],
    ['Hết giờ rồi nha! Tui ngồi nãy giờ ê chân luôn mà bạn chịu thua!', 'Clock ran out! My feet fell asleep waiting, so I win this one!'],
    ['Tui thắng rồi nè! {n} giây trôi vèo mà bạn chưa bắt được tui!', 'Victory is mine! {n} seconds gone and still unfound!'],
  ],
  stopped: [
    ['Nghỉ chơi hả? Rồi, tui chui ra đi dạo tiếp đây nha!', 'Stopping early? Fair enough, back to my stroll!'],
    ['Thôi tạm nghỉ ha! Lúc nào thích trốn tìm lại gọi tui nha.', 'Taking a break! Call me anytime for another round.'],
    ['Tui ra ngoài lại rồi nè! Bữa khác mình chơi tiếp nha bạn.', 'Back out in the open! We can play again whenever you like.'],
    ['Okê bạn! Tui thôi trốn, quay lại canh phòng lab tiếp đây.', 'Alright! Coming out of hiding and back on lab patrol.'],
  ],
}

/** Nobody finds it: PIP tells. `{x}` is the object it hides by. */
export const SEEK_TELL_LINES: readonly SeekLinePair[] = [
  ['Thôi mách nha: tui ở gần {x} đó!', 'Fine, a hint: I am near this one: {x}!'],
  ['Tui đợi lâu quá nè! Ngó chỗ {x} thử coi.', 'I have waited ages! Look around here: {x}.'],
  ['Gợi ý cho bạn luôn: {x}. Hết chỗ trốn rồi!', 'Here is a clue: {x}. So much for hiding!'],
  ['Suỵt, nói nhỏ nghe: kế bên {x} á!', 'Psst, just between us: beside this, {x}!'],
]

export const SEEK_TREND_LINES: Readonly<Record<'warmer' | 'colder', readonly SeekLinePair[]>> = {
  warmer: [
    ['Nóng hơn rồi đó!', 'Warmer than before!'],
    ['Nóng hơn rồi nha!', 'Getting warmer!'],
    ['Nóng hơn rồi nè!', 'You got warmer!'],
    ['Nóng hơn rồi bạn ơi!', 'Warmer now!'],
  ],
  colder: [
    ['Lạnh hơn rồi đó!', 'Colder than before!'],
    ['Lạnh hơn rồi nha!', 'Getting colder!'],
    ['Lạnh hơn rồi nè!', 'You got colder!'],
    ['Lạnh hơn rồi bạn ơi!', 'Colder now!'],
  ],
}

export const SEEK_TEMP_LABELS: Readonly<Record<SeekTemp, Record<Lang, string>>> = {
  freezing: { vi: 'Đóng băng', en: 'Freezing' },
  cold: { vi: 'Lạnh', en: 'Cold' },
  warm: { vi: 'Ấm', en: 'Warm' },
  hot: { vi: 'Nóng', en: 'Hot' },
}

export function lineText(pair: SeekLinePair, lang: Lang): string {
  return lang === 'vi' ? pair[0] : pair[1]
}

export function distance3d(a: V3, b: V3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

export function temperatureFor(distance: number): SeekTemp {
  if (distance <= SEEK_TEMP_BANDS.hot) return 'hot'
  if (distance <= SEEK_TEMP_BANDS.warm) return 'warm'
  if (distance <= SEEK_TEMP_BANDS.cold) return 'cold'
  return 'freezing'
}

export function trendFor(distance: number, prevDistance: number | null): SeekTrend {
  if (prevDistance === null) return null
  if (distance < prevDistance - TREND_EPS) return 'warmer'
  if (distance > prevDistance + TREND_EPS) return 'colder'
  return 'same'
}

/** Which countdown step is active `elapsedMs` after starting, or null once seeking starts. */
export function countdownStep(elapsedMs: number): SeekCountdownStep {
  if (elapsedMs < 1_000) return 'intro'
  if (elapsedMs < 2_000) return 3
  if (elapsedMs < 3_000) return 2
  if (elapsedMs < SEEK_COUNTDOWN_MS) return 1
  return null
}

/** Picks a hiding spot from `pool`, never repeating `lastSpot` when another exists. */
export function pickSeekSpot(
  pool: readonly InteractiveId[],
  lastSpot: InteractiveId | null,
  rand: () => number = Math.random,
): InteractiveId {
  const usable = pool.length > 0 ? pool : SEEK_SPOT_IDS
  const fresh = lastSpot && usable.length > 1 ? usable.filter(id => id !== lastSpot) : usable
  const index = Math.floor(Math.max(0, Math.min(0.999999, rand())) * fresh.length)
  return fresh[index] ?? usable[0]
}

/** Picks from each pool without repeating the same variant twice running. */
export function createSeekLinePicker(rand: () => number = Math.random) {
  const lastIndex = new Map<string, number>()

  function pickFrom(key: string, pool: readonly SeekLinePair[]): SeekLinePair {
    const prev = lastIndex.get(key)
    const span = prev !== undefined && pool.length > 1 ? pool.length - 1 : pool.length
    let idx = Math.floor(Math.max(0, Math.min(0.999999, rand())) * span)
    if (prev !== undefined && pool.length > 1 && idx >= prev) idx += 1
    lastIndex.set(key, idx)
    return pool[idx] ?? pool[0]
  }

  return {
    /** `n` is for the lines that count the tries or the seconds. */
    pick(kind: SeekLineKind, n = 0): SeekLinePair {
      const [vi, en] = pickFrom(kind, SEEK_LINES[kind])
      return [vi.replace('{n}', String(n)), en.replace('{n}', String(n))]
    },
    pickTell([vi, en]: SeekLinePair): SeekLinePair {
      const line = pickFrom('tell', SEEK_TELL_LINES)
      return [line[0].replace('{x}', vi), line[1].replace('{x}', en)]
    },
    pickGuess(temp: SeekTemp, trend: SeekTrend): SeekLinePair {
      const base = pickFrom(temp, SEEK_LINES[temp])
      if (trend !== 'warmer' && trend !== 'colder') return base
      const tail = pickFrom(`trend:${trend}`, SEEK_TREND_LINES[trend])
      return [`${base[0]} ${tail[0]}`, `${base[1]} ${tail[1]}`]
    },
  }
}

const EMPTY_STATS: SeekStats = { bestGuesses: null, wins: 0, losses: 0 }

function defaultStorage(): SeekStorage | null {
  try {
    return typeof globalThis !== 'undefined' && 'localStorage' in globalThis
      ? (globalThis.localStorage as SeekStorage)
      : null
  } catch {
    return null
  }
}

function cleanCount(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 1_000_000 ? value : 0
}

/** Each level has a score of its own; the one from before there were levels is normal's. */
const statsKey = (level: Level) => level === 'normal' ? SEEK_STORAGE_KEY : `${SEEK_STORAGE_KEY}.${level}`

/** Reads saved hide-and-seek best score; falls back cleanly on missing or corrupt storage. */
export function loadSeekStats(storage: SeekStorage | null = defaultStorage(), level: Level = 'normal'): SeekStats {
  if (!storage) return { ...EMPTY_STATS }
  try {
    const raw = storage.getItem(statsKey(level))
    if (!raw) return { ...EMPTY_STATS }
    const parsed = JSON.parse(raw) as Partial<SeekStats> | null
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ...EMPTY_STATS }
    const best =
      typeof parsed.bestGuesses === 'number' &&
      Number.isInteger(parsed.bestGuesses) &&
      parsed.bestGuesses >= 1 &&
      parsed.bestGuesses <= SEEK_RULES[level].maxWrong
        ? parsed.bestGuesses
        : null
    return {
      bestGuesses: best,
      wins: cleanCount(parsed.wins),
      losses: cleanCount(parsed.losses),
    }
  } catch {
    return { ...EMPTY_STATS }
  }
}

/** Writes hide-and-seek best score; returns false without throwing if storage is blocked. */
export function saveSeekStats(stats: SeekStats, storage: SeekStorage | null = defaultStorage(), level: Level = 'normal'): boolean {
  if (!storage) return false
  try {
    storage.setItem(statsKey(level), JSON.stringify(stats))
    return true
  } catch {
    return false
  }
}

export interface CreateSeekGameOptions {
  anchorOf: (id: InteractiveId) => V3 | null
  /** Where PIP stands when it hides by an object; the object itself when not given. */
  placeOf?: (id: InteractiveId) => V3 | null
  /** What an object is called, for PIP to tell where it is. */
  nameOf?: (id: InteractiveId) => SeekLinePair | null
  rand?: () => number
  storage?: SeekStorage | null
}

/** Stateful pure controller for hide-and-seek rounds; all clocks are plain ms numbers passed in. */
export function createSeekGame({ anchorOf, placeOf = anchorOf, nameOf, rand = Math.random, storage }: CreateSeekGameOptions) {
  const picker = createSeekLinePicker(rand)
  let level: Level = 'normal'
  let rules = SEEK_RULES.normal
  let stats: SeekStats = loadSeekStats(storage)
  let places: readonly InteractiveId[] = SEEK_SPOT_IDS
  let sneaked = false
  let phase: SeekPhase = 'idle'
  let spot: InteractiveId | null = null
  let lastSpot: InteractiveId | null = null
  let startedAt = 0
  let seekingStartedAt = 0
  let lastActivityAt = 0
  let countdown: SeekCountdownStep = null
  let wrongGuesses = 0
  let prevDistance: number | null = null
  let lastTemp: SeekTemp | null = null
  let lastTrend: SeekTrend = null
  let lossReason: SeekLossReason | null = null
  let fast = false
  let isNewBest = false
  let line: SeekLinePair | null = null
  let lineSeq = 0
  let giveawaySeq = 0

  const setLine = (next: SeekLinePair | null) => {
    line = next
    if (next) lineSeq += 1
  }

  function snapshot(nowMs?: number): SeekSnapshot {
    const timeLeftMs =
      phase === 'seeking'
        ? Math.max(0, rules.durationMs - ((nowMs ?? seekingStartedAt) - seekingStartedAt))
        : phase === 'countdown'
          ? rules.durationMs
          : 0
    return {
      phase,
      level,
      spot,
      countdown,
      wrongGuesses,
      guessesLeft: Math.max(0, rules.maxWrong - wrongGuesses),
      totalGuesses: phase === 'found' ? wrongGuesses + 1 : wrongGuesses,
      timeLeftMs,
      lastTemp,
      lastTrend,
      lossReason,
      fast,
      isNewBest,
      stats: { ...stats },
      line,
      lineSeq,
      giveawaySeq,
    }
  }

  /** PIP goes to another place, and never to the one just looked at: the distances so far say nothing any more. */
  function sneak(lookedAt: InteractiveId | null) {
    sneaked = true
    const others = places.filter(id => id !== spot && id !== lookedAt)
    if (others.length === 0) return false
    spot = lastSpot = pickSeekSpot(others, null, rand)
    prevDistance = null
    return true
  }

  function start(nowMs: number, availableIds?: readonly InteractiveId[], at: Level = 'normal'): SeekSnapshot {
    level = at
    rules = SEEK_RULES[at]
    sneaked = false
    const pool = (availableIds ?? SEEK_SPOT_IDS).filter(id => anchorOf(id) !== null)
    places = pool.length > 0 ? pool : SEEK_SPOT_IDS
    spot = pickSeekSpot(places, lastSpot, rand)
    lastSpot = spot
    phase = 'countdown'
    startedAt = nowMs
    seekingStartedAt = nowMs + SEEK_COUNTDOWN_MS
    lastActivityAt = seekingStartedAt
    countdown = 'intro'
    wrongGuesses = 0
    prevDistance = null
    lastTemp = null
    lastTrend = null
    lossReason = null
    fast = false
    isNewBest = false
    giveawaySeq = 0
    stats = loadSeekStats(storage, level)
    setLine(picker.pick('intro'))
    return snapshot(nowMs)
  }

  function tick(nowMs: number): { snapshot: SeekSnapshot; events: SeekTickEvent[] } {
    const events: SeekTickEvent[] = []
    if (phase === 'countdown') {
      const elapsed = nowMs - startedAt
      const step = countdownStep(elapsed)
      if (step !== null) {
        if (step !== countdown) {
          countdown = step
          if (step !== 'intro') events.push({ kind: 'countdown', step })
        }
        return { snapshot: snapshot(nowMs), events }
      }
      // Countdown finished: lift the blindfold and start the clock.
      phase = 'seeking'
      countdown = null
      seekingStartedAt = nowMs
      lastActivityAt = nowMs
      const readyLine = picker.pick('ready')
      setLine(readyLine)
      events.push({ kind: 'seeking', line: readyLine })
      return { snapshot: snapshot(nowMs), events }
    }

    if (phase === 'seeking' && spot) {
      if (nowMs - seekingStartedAt >= rules.durationMs) {
        phase = 'lost'
        lossReason = 'timeout'
        stats = { ...stats, losses: stats.losses + 1 }
        saveSeekStats(stats, storage, level)
        const lostLine = picker.pick('lost_timeout', rules.durationMs / 1000)
        setLine(lostLine)
        events.push({ kind: 'lost', reason: 'timeout', spot, line: lostLine })
        return { snapshot: snapshot(nowMs), events }
      }
      if (nowMs - lastActivityAt >= rules.giveawayMs) {
        lastActivityAt = nowMs
        if (rules.sneaksAt !== null && !sneaked && sneak(null)) {
          const sneakLine = picker.pick('sneaked')
          lastTemp = lastTrend = null
          setLine(sneakLine)
          events.push({ kind: 'sneaked', line: sneakLine })
          return { snapshot: snapshot(nowMs), events }
        }
        giveawaySeq += 1
        const name = giveawaySeq >= rules.tellAfter ? nameOf?.(spot) : null
        const giggleLine = name ? picker.pickTell(name) : picker.pick('giggle')
        setLine(giggleLine)
        events.push({ kind: 'giveaway', spot, line: giggleLine })
      }
    }

    return { snapshot: snapshot(nowMs), events }
  }

  function guess(id: InteractiveId, nowMs: number): { snapshot: SeekSnapshot; result: SeekGuessResult } {
    if (phase !== 'seeking' || !spot) return { snapshot: snapshot(nowMs), result: { kind: 'ignored' } }

    if (id === spot) {
      const guesses = wrongGuesses + 1
      phase = 'found'
      fast = guesses <= 2
      isNewBest = stats.bestGuesses === null || guesses < stats.bestGuesses
      stats = {
        bestGuesses: isNewBest ? guesses : stats.bestGuesses,
        wins: stats.wins + 1,
        losses: stats.losses,
      }
      saveSeekStats(stats, storage, level)
      const foundLine = picker.pick(fast ? 'found_fast' : 'found')
      setLine(foundLine)
      return {
        snapshot: snapshot(nowMs),
        result: { kind: 'found', spot, guesses, fast, isNewBest, line: foundLine },
      }
    }

    wrongGuesses += 1
    lastActivityAt = nowMs

    if (wrongGuesses >= rules.maxWrong) {
      phase = 'lost'
      lossReason = 'guesses'
      stats = { ...stats, losses: stats.losses + 1 }
      saveSeekStats(stats, storage, level)
      const lostLine = picker.pick('lost_guesses', rules.maxWrong)
      setLine(lostLine)
      return {
        snapshot: snapshot(nowMs),
        result: { kind: 'lost', reason: 'guesses', spot, line: lostLine },
      }
    }

    const gone = rules.sneaksAt !== null && wrongGuesses >= rules.sneaksAt && !sneaked && sneak(id)
    const guessedAnchor = anchorOf(id)
    const targetAnchor = placeOf(spot)
    const dist = guessedAnchor && targetAnchor ? distance3d(guessedAnchor, targetAnchor) : SEEK_TEMP_BANDS.cold + 0.5
    const temp = temperatureFor(dist)
    const trend = trendFor(dist, prevDistance)
    prevDistance = dist
    lastTemp = temp
    lastTrend = trend
    const hintLine = gone ? picker.pick('sneaked') : picker.pickGuess(temp, trend)
    setLine(hintLine)
    return {
      snapshot: snapshot(nowMs),
      result: { kind: 'wrong', temp, trend, guessesLeft: rules.maxWrong - wrongGuesses, sneaked: gone, line: hintLine },
    }
  }

  function stop(withLine = false): { snapshot: SeekSnapshot; wasActive: boolean; line: SeekLinePair | null } {
    const wasActive = phase !== 'idle'
    phase = 'idle'
    spot = null
    countdown = null
    wrongGuesses = 0
    prevDistance = null
    lastTemp = null
    lastTrend = null
    lossReason = null
    fast = false
    isNewBest = false
    const stoppedLine = wasActive && withLine ? picker.pick('stopped') : null
    setLine(stoppedLine)
    return { snapshot: snapshot(), wasActive, line: stoppedLine }
  }

  return {
    start,
    tick,
    guess,
    stop,
    getSnapshot: snapshot,
  }
}
