import type { Pip3DEmotionId } from '../autonomy/emotionEngine'

/**
 * Pure long-term visitor memory and friendship model for PIP.
 * Zero DOM, zero Three.js, zero typed text stored — only bounded counts, dates, and event kinds.
 */

export const BOND_SCHEMA_VERSION = 1
/** A new visit starts after 30 minutes away; page reloads stay in the same visit. */
export const NEW_VISIT_GAP_MS = 30 * 60_000
/** Maximum memorable moments kept per device. */
export const MAX_BOND_MOMENTS = 12
/** Recent return greeting IDs kept so PIP does not repeat opening lines. */
export const MAX_RECENT_GREETINGS = 16
/** Active time in one visit before recording a long-play-session moment. */
export const LONG_SESSION_MS = 15 * 60_000
/** Calendar days away before recording a return-after-a-long-time moment. */
export const LONG_RETURN_DAYS = 7
/** Cap on raw positive friendship credits earned inside one local calendar day. */
export const DAILY_RAW_CAP = 0.080
/** Per-kind geometric decay inside one day so repeating one action never matches varied kindness. */
export const SAME_KIND_DAILY_DECAY = 0.35

export type BondStageIndex = 1 | 2 | 3 | 4 | 5

export interface BondStageInfo {
  readonly stage: BondStageIndex
  readonly id: 'stranger' | 'familiar' | 'buddy' | 'close' | 'best'
  readonly min: number
  readonly en: string
  readonly vi: string
}

export const BOND_STAGES: readonly BondStageInfo[] = [
  { stage: 1, id: 'stranger', min: 0.0, en: 'Stranger', vi: 'Mới gặp' },
  { stage: 2, id: 'familiar', min: 0.08, en: 'Familiar Face', vi: 'Quen mặt' },
  { stage: 3, id: 'buddy', min: 0.26, en: 'Desk Buddy', vi: 'Bạn chơi' },
  { stage: 4, id: 'close', min: 0.58, en: 'Close Friend', vi: 'Bạn thân' },
  { stage: 5, id: 'best', min: 0.88, en: 'Best Friend', vi: 'Tri kỷ' },
] as const

export const BOND_MOMENT_KINDS = [
  'first_pat',
  'first_found_hiding',
  'first_forgiven_sulk',
  'long_session',
  'first_lesson_pass',
  'day_7',
  'day_30',
  'day_100',
  'long_return',
  'streak_7',
  'first_music',
  'first_righted',
  'first_love',
  'first_camera',
  'first_prop_play',
] as const

export type BondMomentKind = (typeof BOND_MOMENT_KINDS)[number]

const MOMENT_KIND_SET: ReadonlySet<string> = new Set(BOND_MOMENT_KINDS)

/** Priority when the 12-moment cap is full: milestones and rarer memories survive over common firsts. */
const MOMENT_PRIORITY: Record<BondMomentKind, number> = {
  day_100: 100,
  day_30: 95,
  day_7: 90,
  streak_7: 85,
  long_return: 80,
  first_forgiven_sulk: 75,
  first_lesson_pass: 72,
  first_found_hiding: 70,
  first_pat: 68,
  long_session: 65,
  first_love: 60,
  first_righted: 55,
  first_music: 50,
  first_camera: 45,
  first_prop_play: 40,
}

export interface BondMoment {
  kind: BondMomentKind
  /** Local calendar date YYYY-MM-DD only (never free text). */
  date: string
}

export interface LastVisitEnd {
  feeling: Pip3DEmotionId
  unforgivenHurt: boolean
}

export const BOND_EVENT_KINDS = [
  'visit_day',
  'head_pat',
  'click',
  'say_greeting',
  'say_how_are_you',
  'say_thanks',
  'say_praise',
  'say_love',
  'say_laugh',
  'say_sorry',
  'say_insult',
  'poke_spam',
  'lesson_pass',
  'feedback_pos',
  'feedback_neg',
  'suggestion_accept',
  'found_hiding',
  'mischief_righted',
  'music_play',
  'gesture_ok',
  'prop_play',
  'workspace_open',
  'command_ok',
  'room_enter',
  'hands_game',
  'study_done',
  'book_lesson',
] as const

export type BondEventKind = (typeof BOND_EVENT_KINDS)[number]

const BOND_EVENT_SET: ReadonlySet<string> = new Set(BOND_EVENT_KINDS)

const POSITIVE_BASE_GAIN: Partial<Record<BondEventKind, number>> = {
  visit_day: 0.015,
  head_pat: 0.014,
  say_love: 0.014,
  lesson_pass: 0.014,
  study_done: 0.014,
  book_lesson: 0.012,
  hands_game: 0.012,
  found_hiding: 0.014,
  say_praise: 0.012,
  mischief_righted: 0.012,
  say_greeting: 0.010,
  say_how_are_you: 0.010,
  say_thanks: 0.010,
  say_laugh: 0.010,
  music_play: 0.010,
  gesture_ok: 0.010,
  prop_play: 0.010,
  feedback_pos: 0.009,
  suggestion_accept: 0.009,
  room_enter: 0.007,
  workspace_open: 0.007,
  click: 0.005,
  command_ok: 0.005,
}

const HURT_DIP: Partial<Record<BondEventKind, number>> = {
  poke_spam: 0.018,
  say_insult: 0.024,
  feedback_neg: 0.004,
}

const VALID_FEELINGS: ReadonlySet<string> = new Set<Pip3DEmotionId>([
  'happy',
  'sad',
  'sulky',
  'excited',
  'shy',
  'sleepy',
])

export interface DailyBondBudget {
  dayKey: string
  credits: number
  byKind: Partial<Record<BondEventKind, number>>
}

export interface PipBondState {
  version: number
  firstVisitMs: number | null
  lastVisitMs: number | null
  lastSeenMs: number | null
  visitStartMs: number | null
  visitCount: number
  daysVisited: number
  lastDayKey: string | null
  streak: number
  longestStreak: number
  /** Continuous friendship value in [0, 1]. */
  friendship: number
  /** Monotonic stage floor: a stage once reached is not lost by absence. */
  highestStage: BondStageIndex
  /** Highest stage whose one-time celebration has already been shown. */
  celebratedStage: BondStageIndex
  lastVisitEnd: LastVisitEnd | null
  currentEndingFeeling: Pip3DEmotionId
  visitHadHurt: boolean
  /** Amount dipped by hurts since the last forgiveness, bounded so apologies heal rather than farm. */
  visitHurtDip: number
  visitInteractions: number
  dailyBudget: DailyBondBudget | null
  moments: BondMoment[]
  recentGreetingIds: string[]
}

export interface VisitTransition {
  state: PipBondState
  isNewVisit: boolean
  isFirstEver: boolean
  awayMs: number
  awayDays: number
  stageReached: BondStageIndex | null
  addedMoments: BondMomentKind[]
}

export interface BondEventResult {
  state: PipBondState
  friendshipDelta: number
  stageReached: BondStageIndex | null
  addedMoments: BondMomentKind[]
}

export interface LegacyBondInput {
  interactionPatterns?: {
    clicks?: number
    headPats?: number
    hovers?: number
    pokeSpams?: number
    hideAndSeekFinds?: number
    restRequests?: number
  }
  teachingHistory?: readonly { timestamp?: number; outcome?: string }[]
  voluntaryFeedback?: readonly { timestamp?: number; helpful?: boolean }[]
  room01?: {
    totalObservations?: number
    workspaceVisits?: Record<string, number>
    gestureOutcomes?: Record<string, { completed?: number }>
    recentObservations?: readonly { timestamp?: number }[]
  }
  internalState?: { familiarity?: number }
  lastInteractionMs?: number
  completedLessonsCount?: number
  sampleCount?: number
}

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

function clamp01(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0
  if (v >= 1) return 1
  return Number(v.toFixed(5))
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n)
}

/**
 * Formats a timestamp into a local calendar date key `YYYY-MM-DD`.
 * Pass `tzOffsetMin` (minutes ahead of UTC, e.g. 0 for UTC or 420 for UTC+7) for deterministic tests.
 */
export function localDayKey(nowMs: number, tzOffsetMin?: number): string {
  const safeMs = Number.isFinite(nowMs) ? nowMs : 0
  if (tzOffsetMin !== undefined && Number.isFinite(tzOffsetMin)) {
    const shifted = new Date(safeMs + tzOffsetMin * 60_000)
    return `${shifted.getUTCFullYear()}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}`
  }
  const d = new Date(safeMs)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** Local hour in [0, 24) for `nowMs`, with optional deterministic `tzOffsetMin` (minutes ahead of UTC). */
export function localHourOf(nowMs: number, tzOffsetMin?: number): number {
  const safeMs = Number.isFinite(nowMs) ? nowMs : 0
  if (tzOffsetMin !== undefined && Number.isFinite(tzOffsetMin)) {
    const shifted = new Date(safeMs + tzOffsetMin * 60_000)
    return shifted.getUTCHours() + shifted.getUTCMinutes() / 60
  }
  const d = new Date(safeMs)
  return d.getHours() + d.getMinutes() / 60
}

/** Exact whole calendar days between two YYYY-MM-DD keys (immune to DST 23h/25h transitions). */
export function calendarDaysBetween(fromDay: string, toDay: string): number {
  if (!DAY_KEY_RE.test(fromDay) || !DAY_KEY_RE.test(toDay)) return 0
  const [y1, m1, d1] = fromDay.split('-').map(Number)
  const [y2, m2, d2] = toDay.split('-').map(Number)
  const utc1 = Date.UTC(y1, m1 - 1, d1)
  const utc2 = Date.UTC(y2, m2 - 1, d2)
  return Math.round((utc2 - utc1) / 86_400_000)
}

export function stageForValue(friendship: number): BondStageIndex {
  const f = clamp01(friendship)
  let stage: BondStageIndex = 1
  for (const s of BOND_STAGES) {
    if (f >= s.min) stage = s.stage
  }
  return stage
}

export function effectiveStage(state: Pick<PipBondState, 'friendship' | 'highestStage'>): BondStageIndex {
  const fromVal = stageForValue(state.friendship)
  return fromVal > state.highestStage ? fromVal : state.highestStage
}

export function stageInfoFor(stage: BondStageIndex): BondStageInfo {
  return BOND_STAGES[stage - 1] ?? BOND_STAGES[0]
}

export function nextStageInfoFor(stage: BondStageIndex): BondStageInfo | null {
  return stage < 5 ? BOND_STAGES[stage] : null
}

/** Saturation factor: fast warm beginnings, deeper slow growth toward Best Friend over ~2 months. */
function growthSaturation(friendship: number): number {
  const f = clamp01(friendship)
  return 0.06 + 0.94 * Math.pow(1 - f, 2.05)
}

export function createInitialBondState(): PipBondState {
  return {
    version: BOND_SCHEMA_VERSION,
    firstVisitMs: null,
    lastVisitMs: null,
    lastSeenMs: null,
    visitStartMs: null,
    visitCount: 0,
    daysVisited: 0,
    lastDayKey: null,
    streak: 0,
    longestStreak: 0,
    friendship: 0,
    highestStage: 1,
    celebratedStage: 1,
    lastVisitEnd: null,
    currentEndingFeeling: 'happy',
    visitHadHurt: false,
    visitHurtDip: 0,
    visitInteractions: 0,
    dailyBudget: null,
    moments: [],
    recentGreetingIds: [],
  }
}

export function cloneBondState(state: PipBondState): PipBondState {
  return {
    ...state,
    lastVisitEnd: state.lastVisitEnd ? { ...state.lastVisitEnd } : null,
    dailyBudget: state.dailyBudget
      ? {
          dayKey: state.dailyBudget.dayKey,
          credits: state.dailyBudget.credits,
          byKind: { ...state.dailyBudget.byKind },
        }
      : null,
    moments: state.moments.map(m => ({ ...m })),
    recentGreetingIds: [...state.recentGreetingIds],
  }
}

function addMomentInPlace(state: PipBondState, kind: BondMomentKind, date: string, added: BondMomentKind[]): void {
  if (state.moments.some(m => m.kind === kind)) return
  if (state.moments.length < MAX_BOND_MOMENTS) {
    state.moments.push({ kind, date })
    added.push(kind)
    return
  }
  // Keep higher-priority milestone moments if the 12-slot cap is full.
  let lowestIdx = -1
  let lowestPri = MOMENT_PRIORITY[kind]
  for (let i = 0; i < state.moments.length; i++) {
    const pri = MOMENT_PRIORITY[state.moments[i].kind]
    if (pri < lowestPri) {
      lowestPri = pri
      lowestIdx = i
    }
  }
  if (lowestIdx >= 0) {
    state.moments.splice(lowestIdx, 1)
    state.moments.push({ kind, date })
    added.push(kind)
  }
}

function ensureDailyBudget(state: PipBondState, dayKey: string): DailyBondBudget {
  if (state.dailyBudget && state.dailyBudget.dayKey === dayKey) {
    return state.dailyBudget
  }
  const fresh: DailyBondBudget = { dayKey, credits: 0, byKind: {} }
  state.dailyBudget = fresh
  return fresh
}

function applyPositiveCredit(state: PipBondState, kind: BondEventKind, dayKey: string): number {
  const base = POSITIVE_BASE_GAIN[kind]
  if (!base) return 0
  const budget = ensureDailyBudget(state, dayKey)
  const remaining = Math.max(0, DAILY_RAW_CAP - budget.credits)
  if (remaining <= 1e-6) return 0

  const seenToday = budget.byKind[kind] ?? 0
  const decayed = base * Math.pow(SAME_KIND_DAILY_DECAY, seenToday)
  const rawGain = Math.min(remaining, decayed)
  if (rawGain <= 1e-6) return 0

  budget.credits = Number((budget.credits + rawGain).toFixed(5))
  budget.byKind[kind] = seenToday + 1

  const before = state.friendship
  const delta = rawGain * growthSaturation(before)
  state.friendship = clamp01(before + delta)
  return Number((state.friendship - before).toFixed(5))
}

function checkDayMilestones(state: PipBondState, dayKey: string, added: BondMomentKind[]): void {
  if (state.daysVisited >= 7) addMomentInPlace(state, 'day_7', dayKey, added)
  if (state.daysVisited >= 30) addMomentInPlace(state, 'day_30', dayKey, added)
  if (state.daysVisited >= 100) addMomentInPlace(state, 'day_100', dayKey, added)
  if (state.streak >= 7) addMomentInPlace(state, 'streak_7', dayKey, added)
}

function updateHighestStage(state: PipBondState): BondStageIndex | null {
  const computed = stageForValue(state.friendship)
  if (computed > state.highestStage) {
    state.highestStage = computed
    return computed
  }
  return null
}

/**
 * Starts a new visit if at least 30 minutes have passed since `lastSeenMs` (or if this is the first visit),
 * otherwise resumes the active visit without incrementing `visitCount`.
 */
export function beginOrResumeVisit(
  prev: PipBondState,
  nowMs: number,
  tzOffsetMin?: number,
): VisitTransition {
  const next = cloneBondState(prev)
  const dayKey = localDayKey(nowMs, tzOffsetMin)
  const addedMoments: BondMomentKind[] = []

  // First visit ever on this device.
  if (next.lastSeenMs === null || next.firstVisitMs === null) {
    next.firstVisitMs = nowMs
    next.lastVisitMs = nowMs
    next.lastSeenMs = nowMs
    next.visitStartMs = nowMs
    next.visitCount = 1
    next.daysVisited = 1
    next.lastDayKey = dayKey
    next.streak = 1
    next.longestStreak = Math.max(next.longestStreak, 1)
    next.visitHadHurt = false
    next.visitHurtDip = 0
    next.visitInteractions = 0
    applyPositiveCredit(next, 'visit_day', dayKey)
    const stageReached = updateHighestStage(next)
    return {
      state: next,
      isNewVisit: true,
      isFirstEver: true,
      awayMs: 0,
      awayDays: 0,
      stageReached,
      addedMoments,
    }
  }

  const awayMs = Math.max(0, nowMs - next.lastSeenMs)
  const prevDayKey = next.lastDayKey
  const dayGap = prevDayKey ? calendarDaysBetween(prevDayKey, dayKey) : 0
  const awayDays = Math.max(0, dayGap)

  // Update local day count & streak whenever the local calendar date advances (even across midnight).
  let crossedNewDay = false
  if (prevDayKey === null || dayGap > 0) {
    crossedNewDay = true
    next.daysVisited += 1
    next.streak = prevDayKey !== null && dayGap === 1 ? next.streak + 1 : 1
    if (next.streak > next.longestStreak) next.longestStreak = next.streak
    next.lastDayKey = dayKey
  }

  if (awayMs < NEW_VISIT_GAP_MS) {
    // Same visit (reload or short switch away): never bump visitCount, never overwrite lastVisitEnd.
    next.lastSeenMs = Math.max(next.lastSeenMs, nowMs)
    if (next.visitStartMs === null) next.visitStartMs = nowMs
    if (crossedNewDay) {
      applyPositiveCredit(next, 'visit_day', dayKey)
      checkDayMilestones(next, dayKey, addedMoments)
    }
    const stageReached = updateHighestStage(next)
    return {
      state: next,
      isNewVisit: false,
      isFirstEver: false,
      awayMs,
      awayDays,
      stageReached,
      addedMoments,
    }
  }

  // >= 30 minutes away: close the prior visit and open a new one.
  next.lastVisitEnd = {
    feeling: next.currentEndingFeeling,
    unforgivenHurt: next.visitHadHurt,
  }
  next.visitCount += 1
  next.lastVisitMs = nowMs
  next.lastSeenMs = nowMs
  next.visitStartMs = nowMs
  next.visitHadHurt = false
  // Carry unforgiven hurt dip across the boundary only so an apology on return can heal it.
  if (!next.lastVisitEnd.unforgivenHurt) {
    next.visitHurtDip = 0
  }
  next.visitInteractions = 0

  if (crossedNewDay) {
    applyPositiveCredit(next, 'visit_day', dayKey)
  }
  if (awayDays >= LONG_RETURN_DAYS) {
    addMomentInPlace(next, 'long_return', dayKey, addedMoments)
  }
  checkDayMilestones(next, dayKey, addedMoments)
  const stageReached = updateHighestStage(next)

  return {
    state: next,
    isNewVisit: true,
    isFirstEver: false,
    awayMs,
    awayDays,
    stageReached,
    addedMoments,
  }
}

/**
 * Records a visitor/PIP interaction into the friendship model and captures memorable moments.
 * Absence never lowers friendship; insults and poke sprees dip it gently; apologies heal it.
 */
export function applyBondEvent(
  prev: PipBondState,
  kind: BondEventKind,
  nowMs: number,
  tzOffsetMin?: number,
): BondEventResult {
  const next = cloneBondState(prev)
  const dayKey = localDayKey(nowMs, tzOffsetMin)
  const addedMoments: BondMomentKind[] = []

  // Ensure a visit is initialized if an event arrives before beginOrResumeVisit.
  if (next.firstVisitMs === null) {
    next.firstVisitMs = nowMs
    next.lastVisitMs = nowMs
    next.visitStartMs = nowMs
    next.visitCount = 1
    next.daysVisited = 1
    next.lastDayKey = dayKey
    next.streak = 1
    next.longestStreak = Math.max(next.longestStreak, 1)
  } else if (next.lastDayKey && calendarDaysBetween(next.lastDayKey, dayKey) > 0) {
    const gap = calendarDaysBetween(next.lastDayKey, dayKey)
    next.daysVisited += 1
    next.streak = gap === 1 ? next.streak + 1 : 1
    if (next.streak > next.longestStreak) next.longestStreak = next.streak
    next.lastDayKey = dayKey
    checkDayMilestones(next, dayKey, addedMoments)
  }

  next.lastSeenMs = Math.max(next.lastSeenMs ?? 0, nowMs)
  if (next.visitStartMs === null) next.visitStartMs = nowMs
  next.visitInteractions += 1

  let friendshipDelta = 0

  if (kind === 'say_sorry') {
    const hadHurt = next.visitHadHurt || Boolean(next.lastVisitEnd?.unforgivenHurt) || next.visitHurtDip > 0
    if (hadHurt) {
      // Heal the prior hurt dip (bounded so insult -> sorry cannot be farmed for profit).
      const heal = Math.min(next.visitHurtDip > 0 ? next.visitHurtDip : 0.018, 0.024)
      const before = next.friendship
      next.friendship = clamp01(before + heal)
      friendshipDelta = Number((next.friendship - before).toFixed(5))
      next.visitHadHurt = false
      next.visitHurtDip = 0
      if (next.lastVisitEnd?.unforgivenHurt) {
        next.lastVisitEnd = { ...next.lastVisitEnd, unforgivenHurt: false }
      }
      addMomentInPlace(next, 'first_forgiven_sulk', dayKey, addedMoments)
    } else {
      // Unprompted polite sorry gives a tiny diminishing kindness credit.
      const budget = ensureDailyBudget(next, dayKey)
      const seen = budget.byKind.say_sorry ?? 0
      const remaining = Math.max(0, DAILY_RAW_CAP - budget.credits)
      const raw = Math.min(remaining, 0.004 * Math.pow(SAME_KIND_DAILY_DECAY, seen))
      if (raw > 1e-6) {
        budget.credits = Number((budget.credits + raw).toFixed(5))
        budget.byKind.say_sorry = seen + 1
        const before = next.friendship
        next.friendship = clamp01(before + raw * growthSaturation(before))
        friendshipDelta = Number((next.friendship - before).toFixed(5))
      }
    }
  } else if (kind in HURT_DIP) {
    const dip = HURT_DIP[kind]!
    const before = next.friendship
    next.friendship = clamp01(before - dip)
    friendshipDelta = Number((next.friendship - before).toFixed(5))
    if (kind === 'poke_spam' || kind === 'say_insult') {
      next.visitHadHurt = true
      next.visitHurtDip = Number(Math.min(0.06, next.visitHurtDip + (before - next.friendship)).toFixed(5))
    }
  } else {
    friendshipDelta = applyPositiveCredit(next, kind, dayKey)
    // Warm kindness after a cool return from an unforgiven hurt softens it over a couple of kind acts.
    if (
      next.lastVisitEnd?.unforgivenHurt &&
      (kind === 'head_pat' || kind === 'say_praise' || kind === 'say_love' || kind === 'mischief_righted')
    ) {
      next.lastVisitEnd = { ...next.lastVisitEnd, unforgivenHurt: false }
    }
  }

  // Record milestone/first moments (kind and date only).
  switch (kind) {
    case 'head_pat':
      addMomentInPlace(next, 'first_pat', dayKey, addedMoments)
      break
    case 'found_hiding':
      addMomentInPlace(next, 'first_found_hiding', dayKey, addedMoments)
      break
    case 'lesson_pass':
      addMomentInPlace(next, 'first_lesson_pass', dayKey, addedMoments)
      break
    case 'music_play':
      addMomentInPlace(next, 'first_music', dayKey, addedMoments)
      break
    case 'mischief_righted':
      addMomentInPlace(next, 'first_righted', dayKey, addedMoments)
      break
    case 'say_love':
      addMomentInPlace(next, 'first_love', dayKey, addedMoments)
      break
    case 'gesture_ok':
      addMomentInPlace(next, 'first_camera', dayKey, addedMoments)
      break
    case 'prop_play':
      addMomentInPlace(next, 'first_prop_play', dayKey, addedMoments)
      break
    default:
      break
  }

  // Long play session: >= 15 min active within one visit with several real interactions.
  if (
    next.visitStartMs !== null &&
    nowMs - next.visitStartMs >= LONG_SESSION_MS &&
    next.visitInteractions >= 4
  ) {
    addMomentInPlace(next, 'long_session', dayKey, addedMoments)
  }

  const stageReached = updateHighestStage(next)
  return {
    state: next,
    friendshipDelta,
    stageReached,
    addedMoments,
  }
}

/** Updates how the current visit would end if the visitor leaves now. */
export function updateEndingFeeling(
  prev: PipBondState,
  feeling: Pip3DEmotionId,
  nowMs?: number,
): PipBondState {
  if (!VALID_FEELINGS.has(feeling)) return prev
  const nextSeen = nowMs !== undefined && Number.isFinite(nowMs) ? Math.max(prev.lastSeenMs ?? 0, nowMs) : prev.lastSeenMs
  if (prev.currentEndingFeeling === feeling && prev.lastSeenMs === nextSeen) return prev
  const next = cloneBondState(prev)
  next.currentEndingFeeling = feeling
  next.lastSeenMs = nextSeen
  return next
}

/** Records a greeting ID in the bounded recent-greeting history so return greetings do not repeat. */
export function recordRecentGreeting(prev: PipBondState, greetingId: string): PipBondState {
  if (!greetingId || typeof greetingId !== 'string') return prev
  const next = cloneBondState(prev)
  next.recentGreetingIds = [...next.recentGreetingIds.filter(id => id !== greetingId), greetingId].slice(
    -MAX_RECENT_GREETINGS,
  )
  return next
}

/** Marks a stage celebration as shown once ever. */
export function markStageCelebrated(prev: PipBondState, stage: BondStageIndex): PipBondState {
  if (stage <= prev.celebratedStage) return prev
  const next = cloneBondState(prev)
  next.celebratedStage = stage
  return next
}

/**
 * Estimates a fair starting bond for visitors upgrading from older saved data
 * (so loyal returning visitors don't start back at Stranger).
 */
export function migrateFromLegacyMemory(
  legacy: LegacyBondInput | null | undefined,
  nowMs: number,
  tzOffsetMin?: number,
): PipBondState | null {
  if (!legacy || typeof legacy !== 'object') return null

  const nonNeg = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)
  const pats = nonNeg(legacy.interactionPatterns?.headPats)
  const clicks = nonNeg(legacy.interactionPatterns?.clicks)
  const finds = nonNeg(legacy.interactionPatterns?.hideAndSeekFinds)
  const obs = nonNeg(legacy.room01?.totalObservations)
  const teaching = Array.isArray(legacy.teachingHistory) ? legacy.teachingHistory : []
  const feedback = Array.isArray(legacy.voluntaryFeedback) ? legacy.voluntaryFeedback : []
  const helpful = feedback.filter(f => Boolean(f?.helpful)).length
  const completedLessons = Math.max(
    nonNeg(legacy.completedLessonsCount),
    teaching.filter(t => t?.outcome === 'completed').length,
  )
  const sampleCount = nonNeg(legacy.sampleCount)
  const rawFam =
    typeof legacy.internalState?.familiarity === 'number' && Number.isFinite(legacy.internalState.familiarity)
      ? Math.max(0, Math.min(1, legacy.internalState.familiarity))
      : 0

  const totalSignals = pats + clicks + finds + obs + teaching.length + helpful + completedLessons + sampleCount
  if (totalSignals <= 0) return null

  // Collect valid historical timestamps to estimate distinct days and first/last visit.
  const timestamps: number[] = []
  const pushTs = (t: unknown) => {
    if (typeof t === 'number' && Number.isFinite(t) && t > 0 && t <= nowMs) timestamps.push(t)
  }
  pushTs(legacy.lastInteractionMs)
  for (const t of teaching) pushTs(t?.timestamp)
  for (const f of feedback) pushTs(f?.timestamp)
  if (Array.isArray(legacy.room01?.recentObservations)) {
    for (const o of legacy.room01.recentObservations) pushTs(o?.timestamp)
  }

  const distinctDays = new Set(timestamps.map(ts => localDayKey(ts, tzOffsetMin)))
  const earliestMs = timestamps.length > 0 ? Math.min(...timestamps) : nowMs
  const latestMs = timestamps.length > 0 ? Math.max(...timestamps) : nowMs
  const todayKey = localDayKey(nowMs, tzOffsetMin)
  const lastDay = timestamps.length > 0 ? localDayKey(latestMs, tzOffsetMin) : todayKey

  // Weighted diminishing score from what was counted before, capped at 0.72 (up to Stage 4 Close Friend).
  let friendship =
    Math.min(0.22, Math.log1p(pats) * 0.085) +
    Math.min(0.10, Math.log1p(clicks) * 0.032) +
    Math.min(0.10, Math.log1p(finds) * 0.055) +
    Math.min(0.14, Math.log1p(obs) * 0.036) +
    Math.min(0.12, Math.log1p(completedLessons + teaching.length * 0.5) * 0.055) +
    Math.min(0.10, Math.log1p(helpful + sampleCount * 0.25) * 0.04)

  if (rawFam > 0.3 && totalSignals >= 3) {
    friendship += Math.min(0.08, (rawFam - 0.3) * 0.12)
  }
  // Anyone with real prior history starts at least as a Familiar Face, never as a Stranger.
  if (pats >= 2 || clicks >= 4 || obs >= 5 || completedLessons >= 1 || sampleCount >= 3) {
    friendship = Math.max(friendship, BOND_STAGES[1].min + 0.02)
  }
  friendship = clamp01(Math.min(0.72, friendship))

  const stage = stageForValue(friendship)
  const estDays = Math.max(
    distinctDays.size,
    stage >= 4 ? 14 : stage >= 3 ? 5 : 1,
  )
  const estVisits = Math.max(estDays, Math.min(200, Math.round(estDays * 1.4)))

  const state = createInitialBondState()
  state.firstVisitMs = earliestMs
  state.lastVisitMs = latestMs
  state.lastSeenMs = latestMs
  state.visitStartMs = latestMs
  state.visitCount = estVisits
  state.daysVisited = estDays
  state.lastDayKey = lastDay
  state.streak = 1
  state.longestStreak = Math.max(1, Math.min(estDays, distinctDays.size || 1))
  state.friendship = friendship
  state.highestStage = stage
  // Don't replay retroactive stage celebrations on upgrade; future stage-ups celebrate once.
  state.celebratedStage = stage

  const added: BondMomentKind[] = []
  const seedDate = localDayKey(earliestMs, tzOffsetMin)
  if (pats > 0) addMomentInPlace(state, 'first_pat', seedDate, added)
  if (finds > 0) addMomentInPlace(state, 'first_found_hiding', seedDate, added)
  if (completedLessons > 0) addMomentInPlace(state, 'first_lesson_pass', seedDate, added)
  const hasCompletedGesture = Object.values(legacy.room01?.gestureOutcomes ?? {}).some(g => (g?.completed ?? 0) > 0)
  if (hasCompletedGesture) addMomentInPlace(state, 'first_camera', seedDate, added)
  if (estDays >= 7) addMomentInPlace(state, 'day_7', lastDay, added)

  return state
}

/**
 * Strictly validates and bounds untrusted persisted bond JSON.
 * Drops unknown keys, clamps numbers, enforces caps, and never retains arbitrary strings.
 */
export function validateBondState(raw: unknown): PipBondState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const d = raw as Record<string, unknown>

  const out = createInitialBondState()

  const posInt = (v: unknown, max: number): number =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(max, Math.floor(v)) : 0
  const tsOrNull = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : null
  const dayOrNull = (v: unknown): string | null =>
    typeof v === 'string' && DAY_KEY_RE.test(v) ? v : null

  out.firstVisitMs = tsOrNull(d.firstVisitMs)
  out.lastVisitMs = tsOrNull(d.lastVisitMs)
  out.lastSeenMs = tsOrNull(d.lastSeenMs)
  out.visitStartMs = tsOrNull(d.visitStartMs)
  out.visitCount = posInt(d.visitCount, 1_000_000)
  out.daysVisited = posInt(d.daysVisited, 100_000)
  out.lastDayKey = dayOrNull(d.lastDayKey)
  out.streak = posInt(d.streak, 100_000)
  out.longestStreak = Math.max(out.streak, posInt(d.longestStreak, 100_000))

  if (typeof d.friendship === 'number' && Number.isFinite(d.friendship)) {
    out.friendship = clamp01(d.friendship)
  }

  const rawHighest =
    typeof d.highestStage === 'number' && Number.isInteger(d.highestStage) && d.highestStage >= 1 && d.highestStage <= 5
      ? (d.highestStage as BondStageIndex)
      : 1
  out.highestStage = Math.max(rawHighest, stageForValue(out.friendship)) as BondStageIndex

  const rawCelebrated =
    typeof d.celebratedStage === 'number' &&
    Number.isInteger(d.celebratedStage) &&
    d.celebratedStage >= 1 &&
    d.celebratedStage <= 5
      ? (d.celebratedStage as BondStageIndex)
      : 1
  out.celebratedStage = Math.min(out.highestStage, rawCelebrated) as BondStageIndex

  if (d.lastVisitEnd && typeof d.lastVisitEnd === 'object' && !Array.isArray(d.lastVisitEnd)) {
    const end = d.lastVisitEnd as Record<string, unknown>
    if (typeof end.feeling === 'string' && VALID_FEELINGS.has(end.feeling)) {
      out.lastVisitEnd = {
        feeling: end.feeling as Pip3DEmotionId,
        unforgivenHurt: Boolean(end.unforgivenHurt),
      }
    }
  }

  if (typeof d.currentEndingFeeling === 'string' && VALID_FEELINGS.has(d.currentEndingFeeling)) {
    out.currentEndingFeeling = d.currentEndingFeeling as Pip3DEmotionId
  }
  out.visitHadHurt = Boolean(d.visitHadHurt)
  if (typeof d.visitHurtDip === 'number' && Number.isFinite(d.visitHurtDip) && d.visitHurtDip >= 0) {
    out.visitHurtDip = Number(Math.min(0.06, d.visitHurtDip).toFixed(5))
  }
  out.visitInteractions = posInt(d.visitInteractions, 100_000)

  if (d.dailyBudget && typeof d.dailyBudget === 'object' && !Array.isArray(d.dailyBudget)) {
    const b = d.dailyBudget as Record<string, unknown>
    const dk = dayOrNull(b.dayKey)
    if (dk) {
      const credits =
        typeof b.credits === 'number' && Number.isFinite(b.credits) && b.credits >= 0
          ? Number(Math.min(DAILY_RAW_CAP, b.credits).toFixed(5))
          : 0
      const byKind: Partial<Record<BondEventKind, number>> = {}
      if (b.byKind && typeof b.byKind === 'object' && !Array.isArray(b.byKind)) {
        for (const [k, v] of Object.entries(b.byKind as Record<string, unknown>)) {
          if (BOND_EVENT_SET.has(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
            byKind[k as BondEventKind] = Math.min(1000, Math.floor(v))
          }
        }
      }
      out.dailyBudget = { dayKey: dk, credits, byKind }
    }
  }

  if (Array.isArray(d.moments)) {
    const seen = new Set<BondMomentKind>()
    for (const item of d.moments) {
      if (out.moments.length >= MAX_BOND_MOMENTS) break
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue
      const m = item as Record<string, unknown>
      if (typeof m.kind !== 'string' || !MOMENT_KIND_SET.has(m.kind)) continue
      if (typeof m.date !== 'string' || !DAY_KEY_RE.test(m.date)) continue
      const kind = m.kind as BondMomentKind
      if (seen.has(kind)) continue
      seen.add(kind)
      out.moments.push({ kind, date: m.date })
    }
  }

  if (Array.isArray(d.recentGreetingIds)) {
    const cleanIds: string[] = []
    for (const id of d.recentGreetingIds) {
      if (typeof id === 'string' && /^[a-z0-9_]{2,32}$/.test(id)) {
        cleanIds.push(id)
      }
    }
    out.recentGreetingIds = cleanIds.slice(-MAX_RECENT_GREETINGS)
  }

  // Must have at least one recognized meaningful bond field to count as a valid saved bond.
  const hasAnySignal =
    out.firstVisitMs !== null ||
    out.visitCount > 0 ||
    out.daysVisited > 0 ||
    out.friendship > 0 ||
    out.moments.length > 0 ||
    d.version === BOND_SCHEMA_VERSION

  return hasAnySignal ? out : null
}
