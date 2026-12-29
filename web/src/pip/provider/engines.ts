import { PipAnimationStateMachine } from '../animation/stateMachine'
import { PipAutonomousDecisionEngine } from '../autonomy/decisionEngine'
import { PipEmotionEngine } from '../autonomy/emotionEngine'
import { PipInternalStateController } from '../autonomy/internalState'
import { PipLongTermMemory } from '../autonomy/memory'
import { pipBondStore, type PipBondStore } from '../bond/bondStore'
import { PipBanditModel } from '../ml/banditModel'
import { createPipStorage, type PipModelStorage } from '../ml/storage'
import { getPipPresence } from '../presence'
import { PipLivingBehaviorPlanner } from '../spatial/livingBehavior'
import { PipSpatialMovementEngine } from '../spatial/movementEngine'
import { PipTutorEngine } from '../tutor/tutorEngine'

/** PIP's engines: created once per provider and never replaced, so hooks may hold them without listing them twice. */
export interface PipEngines {
  readonly storage: PipModelStorage
  readonly model: PipBanditModel
  readonly tutor: PipTutorEngine
  readonly machine: PipAnimationStateMachine
  readonly movement: PipSpatialMovementEngine
  readonly planner: PipLivingBehaviorPlanner
  readonly internal: PipInternalStateController
  readonly emotion: PipEmotionEngine
  readonly memory: PipLongTermMemory
  readonly bond: PipBondStore
  readonly decision: PipAutonomousDecisionEngine
  /** prefers-reduced-motion when PIP started. */
  readonly initialReducedMotion: boolean
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function createPipEngines(): PipEngines {
  const storage = createPipStorage()
  const model = new PipBanditModel(Date.now())
  const tutor = new PipTutorEngine()
  const initialReducedMotion = prefersReducedMotion()
  const machine = new PipAnimationStateMachine('sitting', initialReducedMotion)
  const movement = new PipSpatialMovementEngine()
  const planner = new PipLivingBehaviorPlanner()
  const internal = new PipInternalStateController()
  const bond = pipBondStore
  const emotion = new PipEmotionEngine(Date.now(), {
    initialSleeping: getPipPresence().asleep,
    initialFamiliarity: bond.hadPersistedData() ? bond.getState().friendship : undefined,
  })
  const memory = new PipLongTermMemory(Date.now())
  const decision = new PipAutonomousDecisionEngine()
  return { storage, model, tutor, machine, movement, planner, internal, emotion, memory, bond, decision, initialReducedMotion }
}
