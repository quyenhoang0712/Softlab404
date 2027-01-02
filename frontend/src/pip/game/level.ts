import type { Lang } from '../host'

/*
 * How hard PIP's games are. 'normal' is how they have always been played. Each game keeps its own level in this browser, and
 * how the last games at it went, so that PIP can offer another level; it never changes one by itself.
 */

export const LEVELS = ['easy', 'normal', 'hard'] as const
export type Level = (typeof LEVELS)[number]
export type LeveledGame = 'rps' | 'says' | 'seek'

type Words = Readonly<Record<Lang, string>>

export const LEVEL_NAMES: Readonly<Record<Level, Words>> = {
  easy: { vi: 'Dễ', en: 'Easy' },
  normal: { vi: 'Vừa', en: 'Normal' },
  hard: { vi: 'Khó', en: 'Hard' },
}

/** What a level means in a game. */
export const LEVEL_NOTES: Readonly<Record<LeveledGame, Readonly<Record<Level, Words>>>> = {
  rps: {
    easy: { vi: 'PIP hay lỡ miệng, lộ trước nó ra gì', en: 'PIP often lets slip what it will throw' },
    normal: { vi: 'PIP để ý thói quen ra tay của bạn', en: 'PIP watches for your habits' },
    hard: { vi: 'PIP đoán tay bạn gần như mọi ván', en: 'PIP tries to read you almost every round' },
  },
  says: {
    easy: { vi: 'Chậm rãi, ít bẫy', en: 'Unhurried, with few tricks' },
    normal: { vi: 'Càng chơi càng nhanh', en: 'It gets faster as you go' },
    hard: { vi: 'Nhanh, nhiều bẫy. “Mèo bảo” cũng không tính!', en: 'Fast and tricky. “The cat says” does not count!' },
  },
  seek: {
    easy: { vi: '8 lượt đoán, 2 phút, PIP mách sớm', en: '8 guesses, 2 minutes, early hints' },
    normal: { vi: '6 lượt đoán, 90 giây', en: '6 guesses, 90 seconds' },
    hard: { vi: '5 lượt đoán, 1 phút, PIP lén đổi chỗ một lần', en: '5 guesses, 1 minute, PIP sneaks off once' },
  },
}

const KEY = 'softlab.pip.level.v1'
/** So many games alike in a row, and PIP offers another level. */
const ALIKE = 2

interface Kept { level: Level; /** Games won in a row, or below 0 lost in a row, at this level. */ run: number }
type Store = Record<LeveledGame, Kept>

const isLevel = (value: unknown): value is Level => LEVELS.includes(value as Level)

function load(): Store {
  let raw: Record<string, Partial<Kept> | undefined> = {}
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '{}')
    if (parsed && typeof parsed === 'object') raw = parsed as typeof raw
  } catch {
    // Blocked or broken storage: as on a first visit.
  }
  const one = (game: LeveledGame): Kept => {
    const { level, run } = raw[game] ?? {}
    return { level: isLevel(level) ? level : 'normal', run: Number.isInteger(run) ? Math.max(-ALIKE, Math.min(ALIKE, run!)) : 0 }
  }
  return { rps: one('rps'), says: one('says'), seek: one('seek') }
}

let store: Store | null = null
const watchers = new Set<() => void>()
const now = () => store ??= load()

function keep(game: LeveledGame, kept: Kept) {
  store = { ...now(), [game]: kept }
  try {
    window.localStorage.setItem(KEY, JSON.stringify(store))
  } catch {
    // Private browsing: kept for this visit only.
  }
  for (const watch of [...watchers]) watch()
}

export const getLevel = (game: LeveledGame): Level => now()[game].level

/** For the next game: one that is on goes on as it is. */
export function setLevel(game: LeveledGame, level: Level): void {
  if (level !== getLevel(game)) keep(game, { level, run: 0 })
}

/** One step easier or harder than now. */
export const levelBeside = (game: LeveledGame, by: 1 | -1): Level => LEVELS[Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(getLevel(game)) + by))]

/** A game ended: won by the visitor, lost, or neither to speak of (null). */
export function noteGame(game: LeveledGame, won: boolean | null): void {
  const { level, run } = now()[game]
  const next = won === null ? 0 : won ? Math.min(ALIKE, Math.max(0, run) + 1) : Math.max(-ALIKE, Math.min(0, run) - 1)
  keep(game, { level, run: next })
}

/** The level PIP would try next, if the last games say so. */
export function offeredLevel(game: LeveledGame): Level | null {
  const { level, run } = now()[game]
  if (Math.abs(run) < ALIKE) return null
  const other = levelBeside(game, run > 0 ? 1 : -1)
  return other === level ? null : other
}

export function watchLevels(watch: () => void): () => void {
  watchers.add(watch)
  return () => { watchers.delete(watch) }
}
