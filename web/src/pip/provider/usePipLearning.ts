import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { AutonomousDecisionRecord, AutonomousGoalId } from '../autonomy/decisionEngine'
import type { PipDialogue } from '../autonomy/dialogue'
import type { PipMoodState } from '../autonomy/emotionEngine'
import { recoverOfflineEnergy, type PipInternalState } from '../autonomy/internalState'
import type { PipLongTermMemoryState } from '../autonomy/memory'
import type { LegacyBondInput } from '../bond/bondModel'
import { pipDiary } from '../diary'
import { isMoodVisiblyUnchanged, publishPipBattery, publishPipMood, publishPipRoomVisits, registerPipMoodRefresh } from '../moodBridge'
import { getPipPresence, watchPipPresence } from '../presence'
import type { SerializedTutorState } from '../tutor/tutorEngine'
import type { PipModelSnapshot } from '../types'
import type { PipEngines } from './engines'

/** What PIP has learned, mirrored into React state: the bandit's snapshot, its mood, memory and decisions, saved on change. */
export function usePipLearning(engines: PipEngines, dialogue?: PipDialogue) {
  const bond = useSyncExternalStore(engines.bond.subscribe, engines.bond.getState, engines.bond.getState)
  const [internalState, setInternalState] = useState<PipInternalState>(() => engines.internal.getState())
  const [mood, setMood] = useState<PipMoodState>(() => engines.emotion.getState())
  const [charging, setCharging] = useState(false)
  const chargingRef = useRef(false)
  const [lastDecision, setLastDecision] = useState<AutonomousDecisionRecord | null>(null)
  const [decisionHistory, setDecisionHistory] = useState<AutonomousDecisionRecord[]>([])
  const [currentGoal, setCurrentGoal] = useState<AutonomousGoalId>('observe_user')
  const [longTermMemory, setLongTermMemory] = useState<PipLongTermMemoryState>(() => engines.memory.getState())
  const [statusNote, setStatusNote] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<PipModelSnapshot>(() =>
    engines.model.getSnapshot(Date.now(), engines.storage.backend),
  )
  const noteTimerRef = useRef<number | null>(null)

  const flashNote = useCallback((text: string, durationMs = 3400) => {
    setStatusNote(text)
    if (noteTimerRef.current !== null) {
      window.clearTimeout(noteTimerRef.current)
    }
    noteTimerRef.current = window.setTimeout(() => {
      setStatusNote(null)
      noteTimerRef.current = null
    }, durationMs)
  }, [])

  const syncSnapshot = useCallback(() => {
    const model = engines.model
    const storage = engines.storage
    const nextInternal = engines.internal.getState()
    const nextMood = engines.emotion.getState()
    const top3d = nextMood.emotion3d?.emotion
    if (top3d && top3d !== engines.bond.getState().currentEndingFeeling) {
      engines.bond.syncEndingFeeling(top3d)
      pipDiary.feeling(top3d)
    }
    const isCharging = chargingRef.current && nextInternal.energy < 1
    setSnapshot(model.getSnapshot(Date.now(), storage.backend))
    setInternalState(nextInternal)
    setMood(prev => (isMoodVisiblyUnchanged(prev, nextMood) ? prev : nextMood))
    setCharging(isCharging)
    publishPipMood(nextMood)
    publishPipBattery(nextInternal.energy, isCharging)
    const nextMemory = engines.memory.getState()
    publishPipRoomVisits(nextMemory.room01.workspaceVisits)
    setLongTermMemory(nextMemory)
    setLastDecision(engines.decision.getLastDecision())
    setDecisionHistory(engines.decision.getDecisionHistory())
    setCurrentGoal(engines.decision.getCurrentGoal())
  }, [engines, setInternalState])

  // The room reports what 3D PIP is up to every few seconds; while it does, the Terminal's clock below stands by.
  const roomTickAtRef = useRef(-Infinity)
  const tickEnergy = useCallback(
    (dtSec: number, params: { isSleeping: boolean; isMoving: boolean; isCharging?: boolean; idleSec?: number; activityRate?: number }) => {
      const nextCharging = Boolean(params.isCharging || params.isSleeping)
      chargingRef.current = nextCharging
      roomTickAtRef.current = performance.now()
      engines.internal.tickEnergy(dtSec, { isCharging: nextCharging, isMoving: params.isMoving, activityRate: params.activityRate })
      const next = engines.internal.tick(dtSec, {
        isSleeping: params.isSleeping,
        isMoving: params.isMoving,
        isCharging: nextCharging,
        idleSec: params.idleSec ?? 0,
      })
      engines.emotion.evaluate(next, {
        isSleeping: params.isSleeping || getPipPresence().asleep,
        idleSec: params.idleSec ?? 0,
        nowMs: Date.now(),
      })
      syncSnapshot()
    },
    [engines, syncSnapshot],
  )

  // The battery's clock outside the room: a second at a time, so short walks count; React hears of it by the percent.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden || performance.now() - roomTickAtRef.current < 5000) return
      const percent = Math.round(engines.internal.getState().energy * 100)
      const wasCharging = chargingRef.current
      chargingRef.current = engines.machine.getCurrentAnimation() === 'sleep'
      const energy = engines.internal.tickEnergy(1, { isCharging: chargingRef.current, isMoving: engines.movement.isMoving() })
      if (Math.round(energy * 100) !== percent || chargingRef.current !== wasCharging) syncSnapshot()
    }, 1000)
    return () => window.clearInterval(id)
  }, [engines, syncSnapshot])

  // Nothing is saved before what was saved is read back: it would be overwritten with a fresh PIP.
  const hydratedRef = useRef(false)
  const savePendingRef = useRef(false)
  const persistModel = useCallback(() => {
    if (!hydratedRef.current) {
      savePendingRef.current = true
      syncSnapshot()
      return
    }
    savePendingRef.current = false
    const model = engines.model
    const tutor = engines.tutor
    const memory = engines.memory
    const now = Date.now()
    memory.syncInternalState(engines.internal.getState(), now)
    const storage = engines.storage
    void storage.save({
      ...model.exportState(),
      tutorState: tutor.exportState(),
      longTermMemory: memory.getState(),
      feelingsSnapshot: engines.emotion.exportFeelingsSnapshot(now),
    })
    syncSnapshot()
  }, [syncSnapshot, engines])

  // Keep the emotion network's familiarity input fed from long-term friendship [0, 1].
  useEffect(() => {
    engines.emotion.setFriendshipFamiliarity(bond.friendship)
  }, [engines, bond.friendship])

  // Leaving (the tab hidden or closed) saves the battery and the time; coming back recovers energy
  // and evaluates feelings at the present time before anything is published or spoken.
  const leftAtRef = useRef(0)
  const refreshForNow = useCallback((now = Date.now()) => {
    if (leftAtRef.current > 0) {
      engines.internal.importState({
        energy: recoverOfflineEnergy(engines.internal.getState().energy, leftAtRef.current, now),
      })
      leftAtRef.current = 0
    }
    engines.bond.startOrResumeVisit(now)
    engines.emotion.setFriendshipFamiliarity(engines.bond.getState().friendship)
    engines.emotion.evaluate(engines.internal.getState(), { nowMs: now })
    syncSnapshot()
  }, [engines, syncSnapshot])

  useEffect(() => registerPipMoodRefresh(refreshForNow), [refreshForNow])

  // Sync visitor-set sleep/wake transitions without disturbing independent 3D chair naps.
  useEffect(() => {
    let prevAsleep = getPipPresence().asleep
    return watchPipPresence(() => {
      const nextAsleep = getPipPresence().asleep
      if (nextAsleep === prevAsleep) return
      prevAsleep = nextAsleep
      engines.emotion.setSleeping(nextAsleep)
      engines.emotion.evaluate(engines.internal.getState(), { nowMs: Date.now(), force: true })
      syncSnapshot()
    })
  }, [engines, syncSnapshot])

  useEffect(() => {
    const save = () => {
      if (hydratedRef.current) persistModel()
    }
    const onVisibility = () => {
      const now = Date.now()
      if (document.hidden) {
        leftAtRef.current = now
        const top3d = engines.emotion.getState().emotion3d?.emotion
        if (top3d) engines.bond.syncEndingFeeling(top3d, now)
        save()
      } else {
        refreshForNow(now)
        save()
      }
    }
    // And once a minute, for a page that ends without a word.
    const id = window.setInterval(() => { if (!document.hidden) save() }, 60_000)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [engines, persistModel, refreshForNow])

  // Hydrate persisted ML + Tutor BKT + Long-Term Memory (non-destructive migration)
  useEffect(() => {
    let cancelled = false
    const storage = engines.storage
    const model = engines.model
    const tutor = engines.tutor
    const memory = engines.memory
    void storage
      .load<Record<string, unknown>>()
      .catch(() => null)
      .then(saved => {
        if (cancelled) return
        hydratedRef.current = true
        const early = engines.emotion.consumeEarlyActivities()
        let restoredFeelings = false
        if (getPipPresence().asleep) engines.emotion.setSleeping(true)
        const now = Date.now()
        if (saved) {
          model.importState(saved)
          if ('tutorState' in saved && saved.tutorState) {
            tutor.importState(saved.tutorState as SerializedTutorState)
          }
          if ('feelingsSnapshot' in saved) {
            restoredFeelings = engines.emotion.restoreFeelingsSnapshot(saved.feelingsSnapshot, now)
          }
          if ('longTermMemory' in saved && saved.longTermMemory) {
            memory.importState(saved.longTermMemory)
            const restored = memory.getState()
            const legacyInput: LegacyBondInput = {
              interactionPatterns: restored.interactionPatterns,
              teachingHistory: restored.teachingHistory,
              voluntaryFeedback: restored.voluntaryFeedback,
              room01: restored.room01,
              internalState: restored.internalState,
              lastInteractionMs: restored.lastInteractionMs,
              completedLessonsCount: tutor.getCompletedLessonIds().length,
              sampleCount: model.getSnapshot(now, storage.backend).sampleCount,
            }
            const migrated = engines.bond.migrateLegacyIfNew(legacyInput, now)
            if (!migrated) engines.bond.startOrResumeVisit(now)
            engines.emotion.setFriendshipFamiliarity(engines.bond.getState().friendship)
            const recoveredEnergy = recoverOfflineEnergy(restored.internalState.energy, restored.energyAtMs, now)
            engines.internal.importState({ ...restored.internalState, energy: recoveredEnergy })
            const cleanedInternal = engines.internal.getState()
            engines.emotion.applyHistoryContext({ ...restored, internalState: cleanedInternal }, now)
            dialogue?.hydrateFromMemory(restored, now)
          } else {
            const sampleCount = model.getSnapshot(now, storage.backend).sampleCount
            const completedLessonsCount = tutor.getCompletedLessonIds().length
            const migrated =
              sampleCount > 0 || completedLessonsCount > 0
                ? engines.bond.migrateLegacyIfNew({ sampleCount, completedLessonsCount }, now)
                : false
            if (!migrated) engines.bond.startOrResumeVisit(now)
            engines.emotion.setFriendshipFamiliarity(engines.bond.getState().friendship)
            if (restoredFeelings || getPipPresence().asleep) {
              engines.emotion.evaluate(engines.internal.getState(), { nowMs: now })
            }
          }
          // Restore saved feelings first, then replay anything felt before storage finished loading.
          if (restoredFeelings && early.length > 0) {
            const cleanedInternal = engines.internal.getState()
            for (const sig of early) {
              engines.emotion.recordActivity(sig, cleanedInternal)
            }
          }
        } else {
          engines.bond.startOrResumeVisit(now)
          engines.emotion.setFriendshipFamiliarity(engines.bond.getState().friendship)
          if (getPipPresence().asleep) {
            engines.emotion.evaluate(engines.internal.getState(), { nowMs: now })
          }
        }
        if (savePendingRef.current) persistModel()
        else syncSnapshot()
      })
    return () => {
      cancelled = true
    }
  }, [syncSnapshot, persistModel, engines, dialogue])

  return {
    bond, snapshot, internalState, mood, charging, tickEnergy, longTermMemory, setLongTermMemory, lastDecision, decisionHistory, currentGoal,
    statusNote, flashNote, syncSnapshot, persistModel,
  }
}
