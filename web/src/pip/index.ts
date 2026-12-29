export { PipProvider, usePip, usePipRoomShell, PIP_LIGHTING_EVENT, type PipRoomShellContextValue } from './PipContext'
export { PipCompanion } from './PipCompanion'
export { PipLogo, PipLoader } from './svg/PipIcons'
export { PipCharacterSvg } from './svg/PipCharacterSvg'
export { PipDashboard } from './dashboard/PipDashboard'
export { PipAnimationStateMachine } from './animation/stateMachine'
export { PIP_ANIMATIONS, PIP_ANIMATION_COUNT, isPipAnimationId } from './animation/animations'
export { PipBanditModel, PIP_MODEL_VERSION, PIP_ARCHITECTURE } from './ml/banditModel'
export { createPipStorage, createMemoryStorage } from './ml/storage'
export { sanitizeCommandVerb, categorizeCommand, extractContextVector } from './ml/features'
export { executePipCommand, autocompletePipCommand, buildPipHelpLines, PIP_SUBCOMMANDS } from './commands/pipCommands'
export { PipTutorEngine } from './tutor/tutorEngine'
export { classifyTutorIntent, getIntentModelMetadata } from './tutor/intentClassifier'
export { analyzeAndCorrectCommand, levenshteinDistance, damerauLevenshteinDistance } from './tutor/errorCorrector'
export { PipKnowledgeTracer, ALL_SKILL_GROUPS } from './tutor/knowledgeTracing'
export { AdaptiveTeachingEngine, TEACHING_ACTIONS } from './tutor/adaptiveTutor'
export { INTERACTIVE_LESSONS, findLesson } from './tutor/lessons'
export { TERMINAL_KNOWLEDGE_BASE, getCommandKnowledge } from './tutor/knowledgeBase'
export { PipSpatialMovementEngine } from './spatial/movementEngine'
export { PipLivingBehaviorPlanner } from './spatial/livingBehavior'
export { findSpatialPath, measureTerminalEnvironment, SPATIAL_GRAPH } from './spatial/terminalEnvironment'
export { PipAutonomousDecisionEngine, AUTONOMOUS_GOALS, GOAL_DEFINITIONS } from './autonomy/decisionEngine'
export { PipEmotionEngine, PIP_MOOD_IDS, PIP_3D_EMOTION_IDS, FEELINGS_RESTORE_MAX_AGE_MS, moodToDefaultExpression } from './autonomy/emotionEngine'
export type {
  PipMoodId,
  Pip3DEmotionId,
  Pip3DEmotionState,
  PipMoodScores,
  PipMoodState,
  PipActivityKind,
  PipActivitySignal,
  PipEmotionEngineOptions,
  PersistedFeelingsSnapshot,
} from './autonomy/emotionEngine'
export { reasonFor, type FeelingReason } from './feelings/reasons'
export {
  PIP_VOICE_TONES,
  MIXED_MARGIN,
  DIRECT_ANSWER_TONE_TAIL,
  toneFor,
  faceForTone,
  faceWhileSaying,
  apologyStageFor,
  isMixing,
  isPositiveTone,
  type ApologyStage,
  type PipVoiceTone,
  type VoiceTone,
} from './feelings/voice'
export type { Feelings } from './feelings/feelingsModel'
export {
  PipDialogue,
  RECENT_HISTORY_LIMIT,
  dialogueHistoryStore,
  computeBubbleDurationMs,
  getWorkspaceDisplayName,
  isLateNightHour,
  workspaceToSituation,
  BATTERY_DIALOGUE,
  SITUATION_DIALOGUE_BANK,
  POKE_STAGE_DIALOGUE,
  TEASE_DIALOGUE_BANK,
  VOICE_LINE_BANK,
} from './autonomy/dialogue'
export type {
  BatteryEventKind,
  DialogueLine,
  DialogueStyle,
  PipSituationId,
  PipTeaseEventId,
  PokeStage,
  SpeakContext,
  SpokenSequence,
  ToneVoicePools,
  VoiceCategory,
  VoiceLine,
  VoiceOccasion,
} from './autonomy/dialogue'
export {
  FEELINGS_PUBLISH_THRESHOLD,
  feelingsChangedVisibly,
  isMoodVisiblyUnchanged,
  getPipMood,
  publishPipMood,
  refreshPipMood,
  registerPipMoodRefresh,
  watchPipMood,
  batteryBars,
  getPipBattery,
  getPipRoomVisits,
  publishPipRoomVisits,
  publishPipBattery,
  watchPipBattery,
  type PipBatterySnapshot,
} from './moodBridge'
export { getPipPresence, pipActsAlone, pipMayTalk, rousePip, watchPipPresence, type PipPresence } from './presence'
export { PipIdleBudget } from './autonomy/idleBudget'
export { PipInternalStateController, DEFAULT_INTERNAL_STATE, recoverOfflineEnergy } from './autonomy/internalState'
export { PipLongTermMemory, PIP_MEMORY_SCHEMA_VERSION } from './autonomy/memory'
export {
  BOND_EVENT_KINDS,
  BOND_MOMENT_KINDS,
  BOND_STAGES,
  MOMENT_LABELS,
  RETURN_GREETING_BANK,
  STAGE_CELEBRATION_LINES,
  bondBehaviorFor,
  bondMoveMultiplier,
  createPipBondStore,
  effectiveStage,
  feelingsOverrideBond,
  formatBondLines,
  getPipBond,
  pipBondStore,
  stageForValue,
  stageInfoFor,
  watchPipBond,
  type BondEventKind,
  type BondMoment,
  type BondMomentKind,
  type BondStageIndex,
  type BondStageInfo,
  type PipBondState,
  type PipBondStore,
  type ReturnGreetingChoice,
} from './bond'
export { PIP_EXPRESSIONS, PIP_EXPRESSION_IDS, applyExpressionOverlay } from './animation/expressions'
export {
  ROOM_TOUR,
  availableTourStops,
  favoriteWorkspace,
  GUITAR_BRAGS,
  isPipNear,
  loadIntroduced,
  pickDeskBrag,
  pickNearbyIntro,
  pickUnvisitedObject,
  saveIntroduced,
  type RoomTourStop,
} from './roomGuide'
export * from './types'
