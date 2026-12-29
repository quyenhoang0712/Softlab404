import type { Lang } from '../../i18n'
import type { Pip3DEmotionId } from '../autonomy/emotionEngine'
import {
  applyBondEvent,
  beginOrResumeVisit,
  createInitialBondState,
  effectiveStage,
  markStageCelebrated,
  migrateFromLegacyMemory,
  recordRecentGreeting,
  updateEndingFeeling,
  validateBondState,
  type BondEventKind,
  type BondEventResult,
  type BondStageIndex,
  type LegacyBondInput,
  type PipBondState,
  type VisitTransition,
} from './bondModel.ts'
import {
  pickReturnGreeting,
  STAGE_CELEBRATION_LINES,
  type ReturnGreetingChoice,
} from './greetings.ts'

export const BOND_STORAGE_KEY = 'softlab.pip.bond.v1'
/** Hard upper bound on serialized bond JSON so storage can never grow unbounded. */
export const MAX_BOND_STORAGE_BYTES = 8192

export interface BondPersistenceAdapter {
  read(): string | null
  write(raw: string): void
  remove(): void
}

function createBrowserLocalStorageAdapter(key = BOND_STORAGE_KEY): BondPersistenceAdapter {
  return {
    read() {
      try {
        return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null
      } catch {
        return null
      }
    },
    write(raw: string) {
      try {
        if (typeof window !== 'undefined' && raw.length <= MAX_BOND_STORAGE_BYTES) {
          window.localStorage.setItem(key, raw)
        }
      } catch {
        // Quota exceeded or private mode: keep living cleanly in memory.
      }
    },
    remove() {
      try {
        if (typeof window !== 'undefined') window.localStorage.removeItem(key)
      } catch {
        // Ignore storage errors.
      }
    },
  }
}

export interface StageCelebration {
  stage: Exclude<BondStageIndex, 1>
  text: string
}

interface PendingReturn {
  awayMs: number
  awayDays: number
  atMs: number
  tzOffsetMin?: number
}

/** What the store tells of as it happens, for PIP's diary. */
export type BondStoreEvent =
  | { type: 'visit'; atMs: number; awayDays: number; stageReached: BondStageIndex | null }
  | { type: 'event'; kind: BondEventKind; atMs: number; stageReached: BondStageIndex | null }
  | { type: 'reset' }

export interface PipBondStore {
  getState(): Readonly<PipBondState>
  subscribe(listener: () => void): () => void
  /** Every visit, every event, and the visitor's reset, after the store took it. */
  watchEvents(watch: (event: BondStoreEvent) => void): () => void
  /** True when valid bond data existed on disk before this session (used to skip legacy migration). */
  hadPersistedData(): boolean
  startOrResumeVisit(nowMs?: number, tzOffsetMin?: number): VisitTransition
  recordEvent(kind: BondEventKind, nowMs?: number, tzOffsetMin?: number): BondEventResult
  syncEndingFeeling(feeling: Pip3DEmotionId, nowMs?: number): void
  migrateLegacyIfNew(legacy: LegacyBondInput | null | undefined, nowMs?: number, tzOffsetMin?: number): boolean
  hasPendingReturnGreeting(): boolean
  consumePendingReturnGreeting(lang: Lang, nowMs?: number): ReturnGreetingChoice | null
  peekPendingCelebration(): Exclude<BondStageIndex, 1> | null
  consumePendingCelebration(lang: Lang): StageCelebration | null
  reset(nowMs?: number): void
}

export function createPipBondStore(adapter: BondPersistenceAdapter = createBrowserLocalStorageAdapter()): PipBondStore {
  let loadedFromDisk = false
  let state: PipBondState = (() => {
    try {
      const raw = adapter.read()
      if (raw && raw.length <= MAX_BOND_STORAGE_BYTES) {
        const parsed = validateBondState(JSON.parse(raw))
        if (parsed) {
          loadedFromDisk = true
          return parsed
        }
      }
    } catch {
      // Corrupt JSON or blocked storage: start clean.
    }
    return createInitialBondState()
  })()

  let pendingReturn: PendingReturn | null = null
  const listeners = new Set<() => void>()
  const eventWatchers = new Set<(event: BondStoreEvent) => void>()
  const tell = (event: BondStoreEvent) => {
    for (const watch of [...eventWatchers]) watch(event)
  }

  const notify = () => {
    for (const fn of [...listeners]) fn()
  }

  const persist = () => {
    try {
      const serialized = JSON.stringify(state)
      if (serialized.length <= MAX_BOND_STORAGE_BYTES) {
        adapter.write(serialized)
      }
    } catch {
      // Ignore write failure; in-memory state stays valid.
    }
  }

  const setState = (next: PipBondState, save = true) => {
    state = next
    if (save) persist()
    notify()
  }

  return {
    getState() {
      return state
    },

    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    watchEvents(watch) {
      eventWatchers.add(watch)
      return () => {
        eventWatchers.delete(watch)
      }
    },

    hadPersistedData() {
      return loadedFromDisk
    },

    startOrResumeVisit(nowMs = Date.now(), tzOffsetMin?: number) {
      const res = beginOrResumeVisit(state, nowMs, tzOffsetMin)
      if (res.isNewVisit && !res.isFirstEver) {
        pendingReturn = { awayMs: res.awayMs, awayDays: res.awayDays, atMs: nowMs, tzOffsetMin }
      }
      setState(res.state)
      tell({ type: 'visit', atMs: nowMs, awayDays: res.awayDays, stageReached: res.stageReached })
      return res
    },

    recordEvent(kind, nowMs = Date.now(), tzOffsetMin?: number) {
      const res = applyBondEvent(state, kind, nowMs, tzOffsetMin)
      setState(res.state)
      tell({ type: 'event', kind, atMs: nowMs, stageReached: res.stageReached })
      return res
    },

    syncEndingFeeling(feeling, nowMs) {
      const next = updateEndingFeeling(state, feeling, nowMs)
      if (next === state) return
      setState(next)
    },

    migrateLegacyIfNew(legacy, nowMs = Date.now(), tzOffsetMin?: number) {
      // Never overwrite an existing saved bond or a user who already has real bond history.
      if (loadedFromDisk || state.daysVisited > 1 || state.friendship >= 0.08) return false
      const migrated = migrateFromLegacyMemory(legacy, nowMs, tzOffsetMin)
      if (!migrated) return false
      // Immediately start/resume today's visit on top of migrated history so days/visits include today.
      const res = beginOrResumeVisit(migrated, nowMs, tzOffsetMin)
      loadedFromDisk = true
      if (res.isNewVisit && !res.isFirstEver) {
        pendingReturn = { awayMs: res.awayMs, awayDays: res.awayDays, atMs: nowMs, tzOffsetMin }
      }
      setState(res.state)
      tell({ type: 'visit', atMs: nowMs, awayDays: res.awayDays, stageReached: null })
      return true
    },

    hasPendingReturnGreeting() {
      return pendingReturn !== null
    },

    consumePendingReturnGreeting(lang, nowMs) {
      if (!pendingReturn) return null
      const p = pendingReturn
      pendingReturn = null
      const choice = pickReturnGreeting(state, p.awayMs, p.awayDays, nowMs ?? p.atMs, lang, p.tzOffsetMin)
      setState(recordRecentGreeting(state, choice.lineId))
      return choice
    },

    peekPendingCelebration() {
      const stage = effectiveStage(state)
      if (stage > state.celebratedStage && stage >= 2) {
        return stage as Exclude<BondStageIndex, 1>
      }
      return null
    },

    consumePendingCelebration(lang) {
      const stage = effectiveStage(state)
      if (stage <= state.celebratedStage || stage < 2) return null
      const target = stage as Exclude<BondStageIndex, 1>
      setState(markStageCelebrated(state, target))
      return {
        stage: target,
        text: STAGE_CELEBRATION_LINES[target][lang],
      }
    },

    reset() {
      loadedFromDisk = false
      pendingReturn = null
      adapter.remove()
      setState(createInitialBondState(), false)
      tell({ type: 'reset' })
    },
  }
}

/** Shared device-local bond store used by both 2D Terminal and 3D Room 01. */
export const pipBondStore: PipBondStore = createPipBondStore()

export function getPipBond(): Readonly<PipBondState> {
  return pipBondStore.getState()
}

export function watchPipBond(listener: () => void): () => void {
  return pipBondStore.subscribe(listener)
}
