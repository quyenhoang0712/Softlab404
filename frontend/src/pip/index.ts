export { PipProvider, usePip, usePipRoomShell } from './PipContext'
export { PipCompanion } from './PipCompanion'
export { PipLoader } from './svg/PipIcons'
export type {
  PipMoodId,
  Pip3DEmotionId,
} from './autonomy/emotionEngine'
export {
  toneFor,
  faceForTone,
  faceWhileSaying,
  isPositiveTone,
} from './feelings/voice'
export type { Feelings } from './feelings/feelingsModel'
export {
  PipDialogue,
  dialogueHistoryStore,
  computeBubbleDurationMs,
  getWorkspaceDisplayName,
  isLateNightHour,
} from './autonomy/dialogue'
export type {
  PokeStage,
  SpokenSequence,
} from './autonomy/dialogue'
export {
  getPipMood,
  refreshPipMood,
  watchPipMood,
  batteryBars,
  getPipBattery,
  getPipRoomVisits,
  watchPipBattery,
  type PipBatterySnapshot,
} from './moodBridge'
export { getPipPresence, pipActsAlone, pipMayTalk, rousePip, watchPipPresence } from './presence'
export { PipIdleBudget } from './autonomy/idleBudget'
export {
  effectiveStage,
  feelingsOverrideBond,
  pipBondStore,
  type BondStageIndex,
} from './bond'
export {
  availableTourStops,
  favoriteWorkspace,
  loadIntroduced,
  pickDeskBrag,
  pickNearbyIntro,
  saveIntroduced,
  type RoomTourStop,
} from './room/roomGuide'
export { createNudger, loadUsed, saveUsed, type NextThing } from './room/nudges'
export { CRAFTING_IN_ROOM, createCraftingTalk, pickUnfinishedNearby } from './room/craftingLines'
export {
  isRoomAsleep,
  reportMacStudio,
  watchMacStudio,
  type MacPort,
  type MacStudioEvent,
} from './host/macStudio'
export { createMacStudioLines, macStudioLine } from './room/macStudioLines'
export * from './types'
