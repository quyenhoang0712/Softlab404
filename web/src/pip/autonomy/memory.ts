import type { SpatialAnchorId } from '../spatial/terminalEnvironment'
import type { TeachingActionId } from '../tutor/adaptiveTutor'
import { DEFAULT_INTERNAL_STATE, type PipInternalState } from './internalState'

export const PIP_MEMORY_SCHEMA_VERSION = 3
const MAX_TEACHING_HISTORY = 30
const MAX_VOLUNTARY_FEEDBACK = 50
const MAX_DECISION_LOG = 24
const MAX_ROOM01_RECENT = 20
const MAX_ROOM01_TRANSITIONS = 32

export interface Room01GestureOutcome {
  started: number
  completed: number
  totalDurationMs: number
}

export interface Room01ObservationEntry {
  timestamp: number
  kind: 'workspace_open' | 'workspace_close' | 'gesture_start' | 'gesture_end' | 'preference'
  detail: string
}

export interface Room01MemoryState {
  totalObservations: number
  workspaceVisits: Record<string, number>
  workspaceDurationMs: Record<string, number>
  transitionCounts: Record<string, number>
  lastWorkspace: string | null
  gestureOutcomes: Record<string, Room01GestureOutcome>
  preferences: Record<string, string | boolean>
  recentObservations: Room01ObservationEntry[]
}

export function createInitialRoom01Memory(): Room01MemoryState {
  return {
    totalObservations: 0,
    workspaceVisits: {},
    workspaceDurationMs: {},
    transitionCounts: {},
    lastWorkspace: null,
    gestureOutcomes: {},
    preferences: {},
    recentObservations: [],
  }
}

export interface VoluntaryFeedbackRecord {
  timestamp: number
  helpful: boolean
  contextTag: string
}

export interface TeachingHistoryRecord {
  timestamp: number
  topic: string
  style: TeachingActionId
  outcome: 'completed' | 'helpful' | 'neutral'
}

export interface InteractionPatternStats {
  clicks: number
  headPats: number
  hovers: number
  pokeSpams: number
  hideAndSeekFinds: number
  restRequests: number
}

export interface PipLongTermMemoryState {
  memorySchemaVersion: number
  internalState: PipInternalState
  anchorVisits: Partial<Record<SpatialAnchorId, number>>
  interactionPatterns: InteractionPatternStats
  teachingHistory: TeachingHistoryRecord[]
  voluntaryFeedback: VoluntaryFeedbackRecord[]
  preferredGuidanceStyle: TeachingActionId
  lastInteractionMs: number
  /** When internalState.energy was last saved: time away counts from here. */
  energyAtMs: number
  room01: Room01MemoryState
}

export function createInitialLongTermMemory(nowMs = Date.now()): PipLongTermMemoryState {
  return {
    memorySchemaVersion: PIP_MEMORY_SCHEMA_VERSION,
    internalState: { ...DEFAULT_INTERNAL_STATE },
    anchorVisits: { top_right: 1 },
    interactionPatterns: {
      clicks: 0,
      headPats: 0,
      hovers: 0,
      pokeSpams: 0,
      hideAndSeekFinds: 0,
      restRequests: 0,
    },
    teachingHistory: [],
    voluntaryFeedback: [],
    preferredGuidanceStyle: 'short_hint',
    lastInteractionMs: nowMs,
    energyAtMs: nowMs,
    room01: createInitialRoom01Memory(),
  }
}

/**
 * Phase 8: Bounded Long-Term Memory with non-destructive schema migration.
 * Never stores passwords, tokens, raw command arguments, or PII.
 */
export class PipLongTermMemory {
  private state: PipLongTermMemoryState

  constructor(nowMs = Date.now()) {
    this.state = createInitialLongTermMemory(nowMs)
  }

  recordAnchorVisit(anchor: SpatialAnchorId): void {
    this.state.anchorVisits[anchor] = (this.state.anchorVisits[anchor] ?? 0) + 1
  }

  recordPattern(kind: keyof InteractionPatternStats, nowMs = Date.now()): void {
    this.state.interactionPatterns[kind] += 1
    this.state.lastInteractionMs = nowMs
  }

  recordTeaching(record: TeachingHistoryRecord): void {
    this.state.teachingHistory.push(record)
    if (this.state.teachingHistory.length > MAX_TEACHING_HISTORY) {
      this.state.teachingHistory.shift()
    }
    if (record.outcome === 'completed' || record.outcome === 'helpful') {
      this.state.preferredGuidanceStyle = record.style
    }
  }

  recordVoluntaryFeedback(helpful: boolean, contextTag: string, nowMs = Date.now()): void {
    this.state.voluntaryFeedback.push({ timestamp: nowMs, helpful, contextTag })
    if (this.state.voluntaryFeedback.length > MAX_VOLUNTARY_FEEDBACK) {
      this.state.voluntaryFeedback.shift()
    }
    this.state.lastInteractionMs = nowMs
  }

  syncInternalState(internal: PipInternalState, nowMs = Date.now()): void {
    this.state.internalState = { ...internal }
    this.state.energyAtMs = nowMs
  }

  private pushRoom01Recent(entry: Room01ObservationEntry): void {
    this.state.room01.recentObservations.push(entry)
    if (this.state.room01.recentObservations.length > MAX_ROOM01_RECENT) {
      this.state.room01.recentObservations.shift()
    }
  }

  recordRoom01WorkspaceOpen(workspace: string, nowMs = Date.now()): void {
    const r = this.state.room01
    r.totalObservations += 1
    r.workspaceVisits[workspace] = (r.workspaceVisits[workspace] ?? 0) + 1
    if (r.lastWorkspace && r.lastWorkspace !== workspace) {
      const key = `${r.lastWorkspace}->${workspace}`
      r.transitionCounts[key] = (r.transitionCounts[key] ?? 0) + 1
      const keys = Object.keys(r.transitionCounts)
      if (keys.length > MAX_ROOM01_TRANSITIONS) {
        const weakest = keys.sort((a, b) => r.transitionCounts[a] - r.transitionCounts[b])[0]
        if (weakest) delete r.transitionCounts[weakest]
      }
    }
    r.lastWorkspace = workspace
    this.pushRoom01Recent({ timestamp: nowMs, kind: 'workspace_open', detail: workspace })
    this.state.lastInteractionMs = nowMs
  }

  recordRoom01WorkspaceClose(workspace: string, durationMs: number, nowMs = Date.now()): void {
    const r = this.state.room01
    const safeDur = Math.max(0, Math.min(3_600_000, Math.round(durationMs)))
    r.totalObservations += 1
    r.workspaceDurationMs[workspace] = (r.workspaceDurationMs[workspace] ?? 0) + safeDur
    this.pushRoom01Recent({
      timestamp: nowMs,
      kind: 'workspace_close',
      detail: `${workspace} (${(safeDur / 1000).toFixed(1)}s)`,
    })
  }

  recordRoom01GestureOutcome(
    gestureId: string,
    phase: 'started' | 'ended',
    durationMs = 0,
    reason?: string,
    nowMs = Date.now(),
  ): void {
    const r = this.state.room01
    r.totalObservations += 1
    const cur = r.gestureOutcomes[gestureId] ?? { started: 0, completed: 0, totalDurationMs: 0 }
    if (phase === 'started') {
      cur.started += 1
      this.pushRoom01Recent({ timestamp: nowMs, kind: 'gesture_start', detail: gestureId })
    } else {
      if (reason === 'released' || durationMs >= 150) cur.completed += 1
      cur.totalDurationMs += Math.max(0, Math.min(600_000, Math.round(durationMs)))
      this.pushRoom01Recent({
        timestamp: nowMs,
        kind: 'gesture_end',
        detail: `${gestureId} (${reason ?? 'ended'}, ${(durationMs / 1000).toFixed(1)}s)`,
      })
    }
    r.gestureOutcomes[gestureId] = cur
    this.state.lastInteractionMs = nowMs
  }

  recordRoom01Preference(key: string, value: string | boolean, nowMs = Date.now()): void {
    const r = this.state.room01
    r.totalObservations += 1
    r.preferences[key] = value
    this.pushRoom01Recent({ timestamp: nowMs, kind: 'preference', detail: `${key}=${String(value)}` })
    this.state.lastInteractionMs = nowMs
  }

  getTopAnchors(limit = 3): { anchor: SpatialAnchorId; visits: number }[] {
    return (Object.entries(this.state.anchorVisits) as [SpatialAnchorId, number][])
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([anchor, visits]) => ({ anchor, visits }))
  }

  getState(): PipLongTermMemoryState {
    return structuredClone(this.state)
  }

  reset(nowMs = Date.now()): void {
    this.state = createInitialLongTermMemory(nowMs)
  }

  /**
   * Non-destructive migration from V1/V3 persisted payloads into V4 Schema v2.
   */
  importState(raw: unknown): boolean {
    if (!raw || typeof raw !== 'object') return false
    const d = raw as Partial<PipLongTermMemoryState>
    const migrated = createInitialLongTermMemory(Date.now())
    const finiteNonNeg = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback
    const finiteCountMap = (obj: unknown): Record<string, number> => {
      if (!obj || typeof obj !== 'object') return {}
      const out: Record<string, number> = {}
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = v
      }
      return out
    }

    // Validate saved numbers once on load: damaged fields fall back to defaults while healthy ones stay.
    if (d.internalState && typeof d.internalState === 'object') {
      const src = d.internalState as Partial<Record<keyof PipInternalState, unknown>>
      for (const key of Object.keys(DEFAULT_INTERNAL_STATE) as (keyof PipInternalState)[]) {
        const val = src[key]
        if (typeof val === 'number' && Number.isFinite(val)) {
          migrated.internalState[key] = Math.max(0, Math.min(1, val))
        }
      }
    }
    if (d.anchorVisits && typeof d.anchorVisits === 'object') {
      const visits: Partial<Record<SpatialAnchorId, number>> = {}
      for (const [k, v] of Object.entries(d.anchorVisits as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0) visits[k as SpatialAnchorId] = v
      }
      if (Object.keys(visits).length > 0) migrated.anchorVisits = visits
    }
    if (d.interactionPatterns && typeof d.interactionPatterns === 'object') {
      const src = d.interactionPatterns as Partial<Record<keyof InteractionPatternStats, unknown>>
      for (const key of Object.keys(migrated.interactionPatterns) as (keyof InteractionPatternStats)[]) {
        migrated.interactionPatterns[key] = finiteNonNeg(src[key], migrated.interactionPatterns[key])
      }
    }
    if (Array.isArray(d.teachingHistory)) {
      migrated.teachingHistory = d.teachingHistory.slice(-MAX_TEACHING_HISTORY)
    }
    if (Array.isArray(d.voluntaryFeedback)) {
      migrated.voluntaryFeedback = d.voluntaryFeedback.slice(-MAX_VOLUNTARY_FEEDBACK)
    }
    if (typeof d.preferredGuidanceStyle === 'string') {
      migrated.preferredGuidanceStyle = d.preferredGuidanceStyle as TeachingActionId
    }
    migrated.lastInteractionMs = finiteNonNeg(d.lastInteractionMs, migrated.lastInteractionMs)
    // Saved before energy had its own time (or damaged): the last interaction is the nearest thing.
    migrated.energyAtMs = finiteNonNeg(d.energyAtMs, migrated.lastInteractionMs)
    if (d.room01 && typeof d.room01 === 'object') {
      const r = d.room01
      migrated.room01 = {
        totalObservations: finiteNonNeg(r.totalObservations, 0),
        workspaceVisits: finiteCountMap(r.workspaceVisits),
        workspaceDurationMs: finiteCountMap(r.workspaceDurationMs),
        transitionCounts: finiteCountMap(r.transitionCounts),
        lastWorkspace: typeof r.lastWorkspace === 'string' ? r.lastWorkspace : null,
        gestureOutcomes: r.gestureOutcomes && typeof r.gestureOutcomes === 'object' ? structuredClone(r.gestureOutcomes) : {},
        preferences: r.preferences && typeof r.preferences === 'object' ? { ...r.preferences } : {},
        recentObservations: Array.isArray(r.recentObservations) ? r.recentObservations.slice(-MAX_ROOM01_RECENT) : [],
      }
    }

    this.state = migrated
    return true
  }
}

export { MAX_DECISION_LOG }
