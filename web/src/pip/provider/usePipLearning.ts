import { useCallback, useEffect, useRef, useState } from 'react'
import type { AutonomousDecisionRecord, AutonomousGoalId } from '../autonomy/decisionEngine'
import type { PipDialogue } from '../autonomy/dialogue'
import type { PipMoodState } from '../autonomy/emotionEngine'
import type { PipInternalState } from '../autonomy/internalState'
import type { PipLongTermMemoryState } from '../autonomy/memory'
import { publishPipMood } from '../moodBridge'
import { scheduleIntentModelPreload } from '../tutor/intentClassifier'
import type { SerializedTutorState } from '../tutor/tutorEngine'
import type { PipModelSnapshot } from '../types'
import type { PipEngines } from './engines'

/** What PIP has learned, mirrored into React state: the bandit's snapshot, its mood, memory and decisions, saved on change. */
export function usePipLearning(engines: PipEngines, dialogue?: PipDialogue) {
  const [internalState, setInternalState] = useState<PipInternalState>(() => engines.internal.getState())
  const [mood, setMood] = useState<PipMoodState>(() => engines.emotion.getState())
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
    const nextMood = engines.emotion.getState()
    setSnapshot(model.getSnapshot(Date.now(), storage.backend))
    setInternalState(engines.internal.getState())
    setMood(nextMood)
    publishPipMood(nextMood)
    setLongTermMemory(engines.memory.getState())
    setLastDecision(engines.decision.getLastDecision())
    setDecisionHistory(engines.decision.getDecisionHistory())
    setCurrentGoal(engines.decision.getCurrentGoal())
  }, [engines, setInternalState])

  const persistModel = useCallback(() => {
    const model = engines.model
    const tutor = engines.tutor
    const memory = engines.memory
    memory.syncInternalState(engines.internal.getState())
    const storage = engines.storage
    void storage.save({
      ...model.exportState(),
      tutorState: tutor.exportState(),
      longTermMemory: memory.getState(),
    })
    syncSnapshot()
  }, [syncSnapshot, engines, dialogue])

  // Fetch the lazily split intent model once the browser is idle after page load
  useEffect(() => {
    scheduleIntentModelPreload()
  }, [])

  // Hydrate persisted ML + Tutor BKT + Long-Term Memory (non-destructive migration)
  useEffect(() => {
    let cancelled = false
    const storage = engines.storage
    const model = engines.model
    const tutor = engines.tutor
    const memory = engines.memory
    void storage.load<Record<string, unknown>>().then(saved => {
      if (cancelled) return
      if (saved) {
        model.importState(saved)
        if ('tutorState' in saved && saved.tutorState) {
          tutor.importState(saved.tutorState as SerializedTutorState)
        }
        if ('longTermMemory' in saved && saved.longTermMemory) {
          memory.importState(saved.longTermMemory)
          const restored = memory.getState()
          engines.internal.importState(restored.internalState)
          engines.emotion.applyHistoryContext(restored, Date.now())
          dialogue?.hydrateFromMemory(restored, Date.now())
        }
      }
      syncSnapshot()
    })
    return () => {
      cancelled = true
    }
  }, [syncSnapshot, engines, dialogue])

  return {
    snapshot, internalState, mood, longTermMemory, setLongTermMemory, lastDecision, decisionHistory, currentGoal,
    statusNote, flashNote, syncSnapshot, persistModel,
  }
}
