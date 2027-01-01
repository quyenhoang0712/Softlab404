import { dayOf, type Notes } from '../host/notes'
import { BOOK_IDS } from '../library/bookCatalog'
import type { ReadingProgressSnapshot } from '../library/readingProgress'
import type { BookId, LessonRef } from '../library/types'
import type { QuizBank, QuizBankItem, QuizWords } from './types'

export const QUIZ_STORAGE_KEY = 'softlab.pip.quiz.v1'
export const QUIZ_INTERVALS = [1, 3, 7, 16, 35] as const
export const MAX_SESSION_CARDS = 5
export const MAX_NOTE_CARDS = 2
export const MIN_NOTE_WORDS = 6

const MAX_STORED_BYTES = 32_768
const MAX_STORED_RECORDS = 400
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const CARD_ID_RE = /^[a-z0-9_-]{1,20}:[a-z0-9:-]{1,40}$/i

export interface StorageLike {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

export interface QuizCardRecord {
  /** Next interval index when answered right; reset to 0 after a miss. */
  readonly step: number
  /** Local calendar day ('YYYY-MM-DD') when this card comes due again. */
  readonly dueDay: string
  /** Local calendar day when this card was last answered. */
  readonly lastDay: string
}

export interface QuizStoreState {
  readonly version: 1
  readonly cards: Readonly<Record<string, QuizCardRecord>>
}

export interface QuizMcqCard {
  readonly kind: 'mcq'
  readonly id: string
  readonly book: BookId
  readonly lesson: number
  readonly question: QuizWords
  readonly choices: readonly [QuizWords, QuizWords, QuizWords]
  readonly answer: 0 | 1 | 2
  readonly why: QuizWords
}

export interface QuizNoteCard {
  readonly kind: 'note'
  readonly id: string
  readonly day: string
  readonly lead: string
  readonly full: string
}

export type QuizCard = QuizMcqCard | QuizNoteCard

export type QuizSessionStatus = 'empty' | 'none_due' | 'ready'

export interface QuizSessionPlan {
  readonly status: QuizSessionStatus
  readonly cards: readonly QuizCard[]
  readonly dueCount: number
  readonly nextDueDay: string | null
  readonly totalEligible: number
}

export interface BuildQuizSessionInput {
  readonly progress: ReadingProgressSnapshot
  readonly bank: QuizBank
  readonly notes: Notes
  readonly state: QuizStoreState
  readonly today: string
  readonly random?: () => number
  readonly allowUpcoming?: boolean
  /** Ask about these lessons only, read or not, and no notes. */
  readonly only?: readonly LessonRef[]
  readonly limit?: number
}

export { dayOf }

export function isCalendarDay(value: unknown): value is string {
  if (typeof value !== 'string' || !DAY_RE.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  return dayOf(new Date(year, month - 1, day)) === value
}

/** Adds whole local calendar days without DST drift. */
export function addCalendarDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number)
  return dayOf(new Date(year, month - 1, date + days))
}

/** Whole calendar days from `fromDay` to `toDay` (positive when `toDay` is later). */
export function calendarDayDiff(fromDay: string, toDay: string): number {
  const [y1, m1, d1] = fromDay.split('-').map(Number)
  const [y2, m2, d2] = toDay.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

/** Stable question ID scoped to book and lesson so inserting lessons or appending questions preserves IDs. */
export function lessonQuestionId(book: BookId, lesson: number, slot: number): string {
  return `${book}:${lesson}:${slot}`
}

function fnv1a32(input: string, seed: number): string {
  let hash = seed >>> 0
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}

function normalizeNoteLine(line: string): string {
  return line.trim().replace(/\s+/g, ' ')
}

/** Deterministic compact ID from the note's day and text; deleted or edited lines get no match. */
export function noteCardId(day: string, line: string): string {
  const key = `${day}\n${normalizeNoteLine(line)}`
  return `note:${day}:${fnv1a32(key, 0x811c9dc5)}${fnv1a32(key, 0x9e3779b9)}`
}

/** Extracts flash cards from lines of at least 6 words in the visitor's local study notebook. */
export function extractNoteCards(notes: Notes): QuizNoteCard[] {
  const seen = new Set<string>()
  const cards: QuizNoteCard[] = []
  const days = Object.keys(notes).filter(isCalendarDay).sort()
  for (const day of days) {
    const raw = notes[day]
    if (typeof raw !== 'string') continue
    for (const rawLine of raw.split(/\r?\n/)) {
      const full = rawLine.trim()
      if (!full) continue
      const words = full.split(/\s+/).filter(Boolean)
      if (words.length < MIN_NOTE_WORDS) continue
      const id = noteCardId(day, full)
      if (seen.has(id)) continue
      seen.add(id)
      const leadWords = words.length >= 10 ? 4 : 3
      cards.push({
        kind: 'note',
        id,
        day,
        lead: `${words.slice(0, leadWords).join(' ')}…`,
        full,
      })
    }
  }
  return cards
}

export function emptyQuizState(): QuizStoreState {
  return { version: 1, cards: {} }
}

function boundRecords(records: Record<string, QuizCardRecord>): Record<string, QuizCardRecord> {
  const entries = Object.entries(records)
  if (entries.length <= MAX_STORED_RECORDS) return records
  entries.sort((a, b) => b[1].lastDay.localeCompare(a[1].lastDay) || a[0].localeCompare(b[0]))
  return Object.fromEntries(entries.slice(0, MAX_STORED_RECORDS))
}

/** Parses untrusted JSON defensively, dropping corrupt records and enforcing record bounds. */
export function parseQuizState(raw: unknown): QuizStoreState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyQuizState()
  const obj = raw as Record<string, unknown>
  const source = obj.cards && typeof obj.cards === 'object' && !Array.isArray(obj.cards)
    ? (obj.cards as Record<string, unknown>)
    : null
  if (!source) return emptyQuizState()
  const cards: Record<string, QuizCardRecord> = {}
  const maxStep = QUIZ_INTERVALS.length - 1
  for (const [id, entry] of Object.entries(source)) {
    if (!CARD_ID_RE.test(id) || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const rec = entry as Record<string, unknown>
    if (!isCalendarDay(rec.dueDay)) continue
    const rawStep = typeof rec.step === 'number' && Number.isInteger(rec.step) ? rec.step : 0
    const step = Math.max(0, Math.min(maxStep, rawStep))
    const lastDay = isCalendarDay(rec.lastDay) ? rec.lastDay : rec.dueDay
    cards[id] = { step, dueDay: rec.dueDay, lastDay }
  }
  return { version: 1, cards: boundRecords(cards) }
}

let customStorage: StorageLike | null | undefined = undefined

function resolveStorage(override?: StorageLike | null): StorageLike | null {
  if (override !== undefined) return override
  if (customStorage !== undefined) return customStorage
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage
  } catch {
    return null
  }
  return null
}

/** Overrides backing storage for isolated tests; pass undefined to restore window.localStorage. */
export function configureQuizStorage(storage?: StorageLike | null): void {
  customStorage = storage
}

export function loadQuizState(storage?: StorageLike | null): QuizStoreState {
  const store = resolveStorage(storage)
  if (!store) return emptyQuizState()
  try {
    const raw = store.getItem(QUIZ_STORAGE_KEY)
    if (!raw || raw.length > MAX_STORED_BYTES) return emptyQuizState()
    return parseQuizState(JSON.parse(raw))
  } catch {
    return emptyQuizState()
  }
}

export function saveQuizState(state: QuizStoreState, storage?: StorageLike | null): boolean {
  const store = resolveStorage(storage)
  if (!store) return false
  try {
    let entries = Object.entries(boundRecords({ ...state.cards }))
    entries.sort((a, b) => b[1].lastDay.localeCompare(a[1].lastDay) || a[0].localeCompare(b[0]))
    let encoded = JSON.stringify({ version: 1, cards: Object.fromEntries(entries) })
    // Trim oldest entries if a payload somehow still exceeds the byte cap.
    while (encoded.length > MAX_STORED_BYTES && entries.length > 0) {
      entries = entries.slice(0, Math.floor(entries.length * 0.8))
      encoded = JSON.stringify({ version: 1, cards: Object.fromEntries(entries) })
    }
    if (encoded.length > MAX_STORED_BYTES) return false
    store.setItem(QUIZ_STORAGE_KEY, encoded)
    return true
  } catch {
    return false
  }
}

/** Drops saved scheduling records for note cards whose source line was edited or deleted. */
export function pruneDeletedNoteRecords(state: QuizStoreState, notes: Notes): QuizStoreState {
  const liveNoteIds = new Set(extractNoteCards(notes).map(card => card.id))
  let changed = false
  const next: Record<string, QuizCardRecord> = {}
  for (const [id, rec] of Object.entries(state.cards)) {
    if (id.startsWith('note:') && !liveNoteIds.has(id)) {
      changed = true
      continue
    }
    next[id] = rec
  }
  return changed ? { version: 1, cards: next } : state
}

/**
 * Updates one card's spacing record.
 * Right -> intervals of 1, 3, 7, 16, 35 days as it is answered right again.
 * Wrong -> tomorrow, back to the first step.
 */
export function recordQuizAnswer(
  state: QuizStoreState,
  cardId: string,
  right: boolean,
  today: string,
): QuizStoreState {
  if (!isCalendarDay(today)) return state
  const prevStep = state.cards[cardId]?.step ?? 0
  const maxStep = QUIZ_INTERVALS.length - 1
  const days = right ? QUIZ_INTERVALS[Math.min(prevStep, maxStep)] : 1
  const nextStep = right ? Math.min(prevStep + 1, maxStep) : 0
  const dueDay = addCalendarDays(today, days)
  return {
    version: 1,
    cards: boundRecords({
      ...state.cards,
      [cardId]: { step: nextStep, dueDay, lastDay: today },
    }),
  }
}

function unitRandom(random: () => number): number {
  const value = random()
  if (!Number.isFinite(value)) return 0
  if (value <= 0) return 0
  if (value >= 1) return 0.999999999
  return value
}

function shuffleInPlace<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(unitRandom(random) * (i + 1))
    const tmp = items[i]
    items[i] = items[j]
    items[j] = tmp
  }
  return items
}

export function shuffleChoices(
  choices: readonly [QuizWords, QuizWords, QuizWords],
  answer: 0 | 1 | 2,
  random: () => number = Math.random,
): { choices: readonly [QuizWords, QuizWords, QuizWords]; answer: 0 | 1 | 2 } {
  const order = shuffleInPlace([0, 1, 2], random)
  return {
    choices: [choices[order[0]], choices[order[1]], choices[order[2]]],
    answer: order.indexOf(answer) as 0 | 1 | 2,
  }
}

interface RawMcqCandidate {
  readonly kind: 'mcq'
  readonly id: string
  readonly book: BookId
  readonly lesson: number
  readonly groupKey: string
  readonly item: QuizBankItem
}

interface RawNoteCandidate {
  readonly kind: 'note'
  readonly id: string
  readonly groupKey: string
  readonly card: QuizNoteCard
}

type RawCandidate = RawMcqCandidate | RawNoteCandidate

function readLessonSets(progress: ReadingProgressSnapshot): Record<BookId, Set<number>> {
  const sets: Record<BookId, Set<number>> = {
    ai20k: new Set(),
    python: new Set(),
    cv: new Set(),
  }
  for (const book of BOOK_IDS) {
    const state = progress.books[book]
    for (const day of state.opened) sets[book].add(day)
    for (const day of state.completed) sets[book].add(day)
    if (state.lastLesson !== null) sets[book].add(state.lastLesson)
  }
  return sets
}

function collectEligible(progress: ReadingProgressSnapshot, bank: QuizBank, notes: Notes, only?: readonly LessonRef[]): {
  mcqs: RawMcqCandidate[]
  notes: RawNoteCandidate[]
} {
  const read = readLessonSets(progress)
  const mcqs: RawMcqCandidate[] = []
  for (const book of BOOK_IDS) {
    const slotByLesson = new Map<number, number>()
    for (const item of bank[book]) {
      const slot = slotByLesson.get(item.lesson) ?? 0
      slotByLesson.set(item.lesson, slot + 1)
      if (only ? !only.some(one => one.book === book && one.lesson === item.lesson) : !read[book].has(item.lesson)) continue
      mcqs.push({
        kind: 'mcq',
        id: lessonQuestionId(book, item.lesson, slot),
        book,
        lesson: item.lesson,
        groupKey: `${book}:${item.lesson}`,
        item,
      })
    }
  }
  const noteCards = (only ? [] : extractNoteCards(notes)).map((card): RawNoteCandidate => ({
    kind: 'note',
    id: card.id,
    groupKey: `note:${card.day}`,
    card,
  }))
  return { mcqs, notes: noteCards }
}

/** Round-robins across lesson/day buckets in randomized order so one lesson never dominates a session. */
function mixByGroup<T extends { readonly groupKey: string }>(items: readonly T[], random: () => number): T[] {
  if (items.length <= 1) return [...items]
  const buckets = new Map<string, T[]>()
  for (const item of items) {
    const list = buckets.get(item.groupKey)
    if (list) list.push(item)
    else buckets.set(item.groupKey, [item])
  }
  const groups = shuffleInPlace([...buckets.values()], random)
  for (const group of groups) shuffleInPlace(group, random)
  const out: T[] = []
  let active = true
  while (active) {
    active = false
    for (const group of groups) {
      const next = group.pop()
      if (next) {
        out.push(next)
        active = true
      }
    }
  }
  return out
}

/** Orders scheduled cards by dueDay ascending, mixing lessons within each day. */
function orderScheduled<T extends { readonly id: string; readonly groupKey: string }>(
  items: readonly T[],
  state: QuizStoreState,
  random: () => number,
): T[] {
  const byDay = new Map<string, T[]>()
  for (const item of items) {
    const due = state.cards[item.id]?.dueDay ?? ''
    const list = byDay.get(due)
    if (list) list.push(item)
    else byDay.set(due, [item])
  }
  const out: T[] = []
  for (const day of [...byDay.keys()].sort()) {
    out.push(...mixByGroup(byDay.get(day)!, random))
  }
  return out
}

/** Picks from a single priority tier while respecting session size, note cap, and deduplication. */
function takeFromTier(
  mcqs: readonly RawMcqCandidate[],
  noteItems: readonly RawNoteCandidate[],
  picked: RawCandidate[],
  seenIds: Set<string>,
  notesPicked: { count: number },
  random: () => number,
  limit: number,
  state?: QuizStoreState,
): void {
  const remaining = limit - picked.length
  if (remaining <= 0) return

  const availMcqs = (state ? orderScheduled(mcqs, state, random) : mixByGroup(mcqs, random))
    .filter(c => !seenIds.has(c.id))
  const availNotes = (state ? orderScheduled(noteItems, state, random) : mixByGroup(noteItems, random))
    .filter(c => !seenIds.has(c.id))

  const maxNotesHere = Math.min(MAX_NOTE_CARDS - notesPicked.count, availNotes.length, remaining)
  // Prefer filling both notes (up to cap 2) and MCQs so notes surface alongside lessons.
  const takeNotes = availMcqs.length === 0
    ? maxNotesHere
    : Math.min(maxNotesHere, remaining)
  const takeMcqs = Math.min(availMcqs.length, remaining - takeNotes)
  const chosenNotes = availNotes.slice(0, takeNotes)
  const chosenMcqs = availMcqs.slice(0, takeMcqs)

  // Interleave chosen notes evenly among chosen MCQs in this tier.
  const tierCombined: RawCandidate[] = []
  let mi = 0
  let ni = 0
  while (mi < chosenMcqs.length || ni < chosenNotes.length) {
    if (mi < chosenMcqs.length) tierCombined.push(chosenMcqs[mi++])
    if (ni < chosenNotes.length && (mi >= chosenMcqs.length || mi % 2 === 1)) {
      tierCombined.push(chosenNotes[ni++])
    }
  }
  for (const cand of tierCombined) {
    if (picked.length >= limit || seenIds.has(cand.id)) continue
    if (cand.kind === 'note' && notesPicked.count >= MAX_NOTE_CARDS) continue
    picked.push(cand)
    seenIds.add(cand.id)
    if (cand.kind === 'note') notesPicked.count += 1
  }
}

function finalizeCard(cand: RawCandidate, random: () => number): QuizCard {
  if (cand.kind === 'note') return cand.card
  const shuffled = shuffleChoices(cand.item.choices, cand.item.answer, random)
  return {
    kind: 'mcq',
    id: cand.id,
    book: cand.book,
    lesson: cand.lesson,
    question: cand.item.question,
    choices: shuffled.choices,
    answer: shuffled.answer,
    why: cand.item.why,
  }
}

/** Builds a review session: read lessons + live notes only, due first, mixed, max 5 (max 2 notes). */
export function buildQuizSession({
  progress,
  bank,
  notes,
  state,
  today,
  random = Math.random,
  allowUpcoming = false,
  only,
  limit = MAX_SESSION_CARDS,
}: BuildQuizSessionInput): QuizSessionPlan {
  const { mcqs, notes: noteItems } = collectEligible(progress, bank, notes, only)
  const totalEligible = mcqs.length + noteItems.length
  if (totalEligible === 0) {
    return { status: 'empty', cards: [], dueCount: 0, nextDueDay: null, totalEligible: 0 }
  }

  const dueScheduledMcqs: RawMcqCandidate[] = []
  const unseenMcqs: RawMcqCandidate[] = []
  const futureMcqs: RawMcqCandidate[] = []
  for (const cand of mcqs) {
    const rec = state.cards[cand.id]
    if (!rec) unseenMcqs.push(cand)
    else if (rec.dueDay <= today) dueScheduledMcqs.push(cand)
    else futureMcqs.push(cand)
  }

  const dueScheduledNotes: RawNoteCandidate[] = []
  const unseenNotes: RawNoteCandidate[] = []
  const futureNotes: RawNoteCandidate[] = []
  for (const cand of noteItems) {
    const rec = state.cards[cand.id]
    if (!rec) unseenNotes.push(cand)
    else if (rec.dueDay <= today) dueScheduledNotes.push(cand)
    else futureNotes.push(cand)
  }

  const dueCount = dueScheduledMcqs.length + unseenMcqs.length + dueScheduledNotes.length + unseenNotes.length

  let nextDueDay: string | null = dueCount > 0 ? today : null
  if (nextDueDay === null) {
    for (const cand of [...futureMcqs, ...futureNotes]) {
      const due = state.cards[cand.id]?.dueDay
      if (due && (nextDueDay === null || due < nextDueDay)) nextDueDay = due
    }
  }

  if (dueCount === 0 && !allowUpcoming) {
    return { status: 'none_due', cards: [], dueCount: 0, nextDueDay, totalEligible }
  }

  const picked: RawCandidate[] = []
  const seenIds = new Set<string>()
  const notesPicked = { count: 0 }

  // 1. Scheduled due cards (missed or returning on schedule) always come first.
  takeFromTier(dueScheduledMcqs, dueScheduledNotes, picked, seenIds, notesPicked, random, limit, state)
  // 2. Unseen cards from opened/finished lessons and newly written notes.
  takeFromTier(unseenMcqs, unseenNotes, picked, seenIds, notesPicked, random, limit)
  // 3. Future cards only when the visitor opts to review 5 anyway.
  if (allowUpcoming) {
    takeFromTier(futureMcqs, futureNotes, picked, seenIds, notesPicked, random, limit, state)
  }

  return {
    status: 'ready',
    cards: picked.map(cand => finalizeCard(cand, random)),
    dueCount,
    nextDueDay,
    totalEligible,
  }
}

/** Reports how many eligible cards remain due today and when the next scheduled review falls. */
export function nextDueSummary(
  progress: ReadingProgressSnapshot,
  bank: QuizBank,
  notes: Notes,
  state: QuizStoreState,
  today: string,
): { remainingDue: number; nextDueDay: string | null; totalEligible: number } {
  const plan = buildQuizSession({ progress, bank, notes, state, today, allowUpcoming: false })
  return {
    remainingDue: plan.dueCount,
    nextDueDay: plan.nextDueDay,
    totalEligible: plan.totalEligible,
  }
}

/** Cards asked before that have come due, from the schedule alone: the question bank need not be loaded to count them. */
export const countDue = (state: QuizStoreState, today: string) => Object.values(state.cards).filter(card => card.dueDay <= today).length

/** How the lessons stand: firm when every question of it asked so far was last answered right twice running, shaky when one was last missed. */
export function lessonStandings(state: QuizStoreState, since: string): { firm: LessonRef[]; shaky: LessonRef[] } {
  const lessons = new Map<string, { ref: LessonRef; steps: number[]; lastDay: string }>()
  for (const [id, { step, lastDay }] of Object.entries(state.cards)) {
    const [book, lesson] = id.split(':')
    if (!(BOOK_IDS as readonly string[]).includes(book)) continue
    const key = `${book}:${lesson}`
    const entry = lessons.get(key) ?? { ref: { book: book as BookId, lesson: Number(lesson) }, steps: [], lastDay }
    entry.steps.push(step)
    if (lastDay > entry.lastDay) entry.lastDay = lastDay
    lessons.set(key, entry)
  }
  const lately = [...lessons.values()].filter(entry => entry.lastDay >= since)
  const shaky = lately.filter(({ steps }) => steps.includes(0)).sort((a, b) => b.steps.filter(s => s === 0).length - a.steps.filter(s => s === 0).length)
  return { firm: lately.filter(({ steps }) => steps.every(step => step >= 2)).map(entry => entry.ref), shaky: shaky.map(entry => entry.ref) }
}
