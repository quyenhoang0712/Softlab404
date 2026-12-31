export {
  BOND_EVENT_KINDS,
  BOND_MOMENT_KINDS,
  BOND_STAGES,
  DAILY_RAW_CAP,
  LONG_SESSION_MS,
  MAX_BOND_MOMENTS,
  NEW_VISIT_GAP_MS,
  applyBondEvent,
  beginOrResumeVisit,
  calendarDaysBetween,
  createInitialBondState,
  effectiveStage,
  migrateFromLegacyMemory,
  stageInfoFor,
  updateEndingFeeling,
  validateBondState,
  type BondStageIndex,
} from './bondModel.ts'
export {
  MOMENT_LABELS,
  RETURN_GREETING_BANK,
  STAGE_CELEBRATION_LINES,
  classifyAbsence,
  formatBondLines,
  pickReturnGreeting,
} from './greetings.ts'
export {
  bondBehaviorFor,
  bondMoveMultiplier,
  feelingsOverrideBond,
  type BondBehaviorTuning,
} from './bondBehavior.ts'
export {
  MAX_BOND_STORAGE_BYTES,
  createPipBondStore,
  getPipBond,
  pipBondStore,
} from './bondStore.ts'
