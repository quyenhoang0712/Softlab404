import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useI18n } from '../i18n'
import type { Lang } from '../i18n'
import type { PipAnimationStateMachine } from './animation/stateMachine'
import type { PipExpressionId } from './animation/expressions'
import { dialogueHistoryStore, PipDialogue } from './autonomy/dialogue'
import type { AutonomousDecisionRecord, AutonomousGoalId } from './autonomy/decisionEngine'
import type { PipMoodState } from './autonomy/emotionEngine'
import type { PipInternalState } from './autonomy/internalState'
import type { PipLongTermMemoryState } from './autonomy/memory'
import { feelingsOverrideBond } from './bond/bondBehavior'
import type { PipBondState } from './bond/bondModel'
import type { PipSpeechBubble } from './FloatingDialogue'
import { getPipPresence, pipMayTalk } from './presence'
import type { CommandOutcome } from './intro/pipIntro'
import { createPipEngines } from './provider/engines'
import { usePipRefs, type PipCommandRunner } from './provider/refs'
import { usePipAutonomy } from './provider/usePipAutonomy'
import { usePipCare } from './provider/usePipCare'
import { usePipIntro } from './provider/usePipIntro'
import { usePipLearning } from './provider/usePipLearning'
import { usePipMotion } from './provider/usePipMotion'
import { usePipPresence } from './provider/usePipPresence'
import { usePipRoomObserver } from './provider/usePipRoomObserver'
import { usePipSpeech } from './provider/usePipSpeech'
import { usePipTerminalBridge, type TerminalRecovery } from './provider/usePipTerminalBridge'
import type { PipSpatialMovementEngine } from './spatial/movementEngine'
import type { SpatialAnchorId, TerminalSpatialMap } from './spatial/terminalEnvironment'
import type { PipTutorEngine } from './tutor/tutorEngine'
import type {
  PipAnimationId,
  PipCommandPrediction,
  PipModelSnapshot,
  PipPredictionResult,
  PipRewardEntry,
  PipThemeMode,
} from './types'

export { PIP_LIGHTING_EVENT } from './provider/usePipPresence'
export type { TerminalRecovery } from './provider/usePipTerminalBridge'

export interface PipContextValue {
  /** Put to sleep by the visitor, until woken. */
  asleep: boolean
  muted: boolean
  setMuted: (enabled: boolean) => void
  visible: boolean
  autoMode: boolean
  paused: boolean
  reducedMotion: boolean
  dashboardOpen: boolean
  spatialDebugOverlay: boolean
  followMode: boolean
  theme: PipThemeMode
  currentAnimation: PipAnimationId
  currentExpression: PipExpressionId
  currentGoal: AutonomousGoalId
  internalState: PipInternalState
  mood: PipMoodState
  charging: boolean
  tickEnergy: (dtSec: number, params: { isSleeping: boolean; isMoving: boolean; isCharging?: boolean; idleSec?: number; activityRate?: number }) => void
  lastDecision: AutonomousDecisionRecord | null
  decisionHistory: AutonomousDecisionRecord[]
  longTermMemory: PipLongTermMemoryState
  bond: Readonly<PipBondState>
  snapshot: PipModelSnapshot
  activeSuggestion: PipCommandPrediction | null
  speechBubble: PipSpeechBubble | null
  statusNote: string | null
  machine: PipAnimationStateMachine
  movement: PipSpatialMovementEngine
  tutor: PipTutorEngine
  playAnimation: (id: PipAnimationId) => void
  setExpression: (expr: PipExpressionId) => void
  handleHoverPip: () => void
  handleHeadPat: (lang?: Lang) => void
  handlePokeAnnoy: (stage: 3 | 4) => void
  requestRest: () => void
  playHideAndSeek: () => void
  callPipToPoint: (localX: number, localY: number) => void
  runAutonomousCycle: () => AutonomousDecisionRecord | null
  navigateToAnchor: (anchor: SpatialAnchorId, urgent?: boolean, onArrive?: () => void) => void
  moveToAndSpeak: (anchor: SpatialAnchorId, text: string, opts?: { command?: string | null; urgent?: boolean; autoDismissMs?: number; animation?: PipAnimationId }) => void
  dismissSpeech: () => void
  goHome: () => void
  exploreTerminal: () => SpatialAnchorId
  toggleFollowMode: (enable?: boolean) => boolean
  setSpatialDebugOverlay: (open: boolean) => void
  registerSpatialMap: (map: TerminalSpatialMap | null) => void
  /** Call on every prompt edit; pass the current text so PIP can prepare for 'pip …' questions. */
  notifyTyping: (text?: string) => void
  notifyClearCommand: () => void
  notifyBootComplete: () => void
  /** `words`: what PIP says with it, instead of "Try '…'?". */
  proposeSuggestion: (command: string, probability?: number, reason?: PipCommandPrediction['reason'], words?: string) => void
  recordSmallTalk: (topic: string, rawInput?: string) => PipMoodState | null
  observeTerminalResult: (
    rawCmd: string,
    wasError: boolean,
    lang: Lang,
    recovery?: TerminalRecovery,
  ) => { text: string; tone?: 'default' | 'muted' | 'sage' | 'sand' | 'amber' | 'error' }[]
  showPip: () => void
  hidePip: () => void
  sleepPip: () => void
  wakePip: () => void
  setAutoMode: (enabled: boolean) => void
  roomObserveEnabled: boolean
  setRoomObserveEnabled: (enabled: boolean) => void
  setPaused: (paused: boolean) => void
  setDashboardOpen: (open: boolean) => void
  setTheme: (theme: PipThemeMode) => void
  runPredict: () => PipPredictionResult
  runLearn: () => { parameterNorm: number; sampleCount: number }
  giveFeedback: (positive: boolean) => PipRewardEntry
  handlePetClick: () => void
  acceptSuggestion: (confirmedCommand?: string) => void
  dismissSuggestion: () => void
  recordTerminalCommand: (rawCmd: string, outcome: CommandOutcome) => void
  resetModel: () => Promise<void>
  registerCommandRunner: (runner: PipCommandRunner | null) => void
}

export interface PipRoomShellContextValue {
  reducedMotion: boolean
  handleHeadPat: (lang?: Lang) => void
  handlePokeAnnoy: (stage: 3 | 4) => void
}

const PipContext = createContext<PipContextValue | null>(null)
// Narrow context so Room 01's shell never re-renders on every PIP snapshot.
const PipRoomShellContext = createContext<PipRoomShellContextValue | null>(null)

/**
 * PIP's state and actions for the Terminal and the room. The work lives in ./provider: each hook owns one
 * concern (learning, presence, motion, speech, intro, Terminal bridge, care, autonomy); this assembles them.
 */
export function PipProvider({ children }: { children: ReactNode }) {
  const { lang: interfaceLang } = useI18n()
  const [dialogue] = useState(() => new PipDialogue(dialogueHistoryStore('softlab.pip.said.v1')))
  const [engines] = useState(createPipEngines)
  const refs = usePipRefs()

  const {
    bond, snapshot, internalState, mood, charging, tickEnergy, longTermMemory, setLongTermMemory, lastDecision, decisionHistory, currentGoal,
    statusNote, flashNote, syncSnapshot, persistModel,
  } = usePipLearning(engines, dialogue)
  const { roomObserveEnabled, setRoomObserveEnabled } = usePipRoomObserver(engines, refs, persistModel, syncSnapshot, setLongTermMemory)
  const {
    muted, setMuted, visible, asleep, autoMode, paused, setPausedState,
    dashboardOpen, setDashboardOpen, spatialDebugOverlay, setSpatialDebugOverlay, theme, setTheme,
  } = usePipPresence()
  const {
    reducedMotion, followMode, currentAnimation, currentExpression, registerSpatialMap, playAnimation, setExpression,
    navigateToAnchor, goHome, exploreTerminal, toggleFollowMode,
  } = usePipMotion(engines, refs, asleep)
  const { activeSuggestion, setActiveSuggestion, speechBubble, setSpeechBubble, quip, speakVoice, dismissSpeech, moveToAndSpeak } = usePipSpeech(
    engines,
    refs,
    { interfaceLang, dialogue, visible, paused, autoMode, followMode, playAnimation, setExpression, navigateToAnchor, exploreTerminal, persistModel },
  )
  const { introBubble, notifyBootComplete, noteTyping, noteCommand } = usePipIntro(
    engines,
    refs,
    { interfaceLang, reducedMotion, setSpeechBubble, playAnimation, navigateToAnchor },
  )
  const {
    notifyTyping, notifyClearCommand, proposeSuggestion, recordSmallTalk, observeTerminalResult, acceptSuggestion, dismissSuggestion,
    recordTerminalCommand, registerCommandRunner,
  } = usePipTerminalBridge(engines, refs, {
    interfaceLang, dialogue, visible, asleep, paused, muted, autoMode, activeSuggestion, setActiveSuggestion,
    noteTyping, noteCommand, playAnimation, setExpression, quip, speakVoice, navigateToAnchor, moveToAndSpeak, persistModel,
  })
  const {
    showPip, hidePip, sleepPip, wakePip, setAutoMode, setPaused, runPredict, runLearn, giveFeedback, handlePetClick,
    handleHoverPip, handleHeadPat, handlePokeAnnoy, requestRest, playHideAndSeek, callPipToPoint, resetModel,
  } = usePipCare(engines, refs, {
    interfaceLang, dialogue, paused, setPausedState, setActiveSuggestion, setSpeechBubble, playAnimation,
    setExpression, quip, navigateToAnchor, moveToAndSpeak, flashNote, persistModel, syncSnapshot,
  })
  const { runAutonomousCycle } = usePipAutonomy(engines, refs, {
    interfaceLang, muted, visible, asleep, paused, autoMode, setExpression, playAnimation, speakVoice, navigateToAnchor, moveToAndSpeak, syncSnapshot,
  })

  // Quiet-moment 2D return greeting (once per visit) and one-time stage celebration.
  // Never speaks over the intro, another bubble, active typing, Room 01, or a sleeping/muted/hidden PIP.
  const hasPendingReturn = engines.bond.hasPendingReturnGreeting()
  const pendingCelebrationStage = engines.bond.peekPendingCelebration()
  useEffect(() => {
    if (!visible || asleep || muted || paused || introBubble !== null || speechBubble !== null) return
    if (!hasPendingReturn && pendingCelebrationStage === null) return

    // Again and again until it is quiet: the key that skipped the intro would else cost the visitor the greeting.
    const timer = window.setInterval(() => {
      const now = Date.now()
      if (refs.introActive.current || refs.roomOnline.current || !pipMayTalk(getPipPresence())) return
      if (now - refs.lastKeystrokeMs.current < 4_000) return

      if (engines.bond.hasPendingReturnGreeting()) {
        const greeting = engines.bond.consumePendingReturnGreeting(interfaceLang, now)
        if (!greeting) return
        setExpression(greeting.stance === 'cool' ? 'annoyed' : greeting.stance === 'eager' ? 'excited' : 'happy')
        playAnimation(greeting.stance === 'cool' ? 'head_tilt' : 'greeting')
        refs.speechId.current += 1
        const bubble: PipSpeechBubble = { id: refs.speechId.current, text: greeting.text, autoDismissMs: 5200 }
        setSpeechBubble(prev => (prev ? prev : bubble))
        return
      }

      if (engines.bond.peekPendingCelebration() !== null && !feelingsOverrideBond(engines.emotion.getState().feelings)) {
        const cel = engines.bond.consumePendingCelebration(interfaceLang)
        if (!cel) return
        setExpression('excited')
        playAnimation('celebration')
        refs.speechId.current += 1
        const bubble: PipSpeechBubble = { id: refs.speechId.current, text: cel.text, autoDismissMs: 5600 }
        setSpeechBubble(prev => (prev ? prev : bubble))
      }
    }, hasPendingReturn ? 1200 : 1800)
    return () => window.clearInterval(timer)
  }, [
    visible, asleep, muted, paused, introBubble, speechBubble, hasPendingReturn, pendingCelebrationStage,
    interfaceLang, engines, refs, setExpression, playAnimation, setSpeechBubble,
  ])

  const value = useMemo<PipContextValue>(
    () => ({
      visible,
      asleep,
      muted,
      autoMode,
      paused,
      reducedMotion,
      dashboardOpen,
      spatialDebugOverlay,
      followMode,
      theme,
      currentAnimation,
      currentExpression,
      currentGoal,
      internalState,
      mood,
      charging,
      tickEnergy,
      lastDecision,
      decisionHistory,
      longTermMemory,
      bond,
      snapshot,
      activeSuggestion,
      setMuted,
      speechBubble: muted ? null : introBubble ?? speechBubble,
      statusNote,
      machine: engines.machine,
      movement: engines.movement,
      tutor: engines.tutor,
      playAnimation,
      setExpression,
      handleHoverPip,
      handleHeadPat,
      handlePokeAnnoy,
      requestRest,
      playHideAndSeek,
      callPipToPoint,
      runAutonomousCycle,
      navigateToAnchor,
      moveToAndSpeak,
      dismissSpeech,
      goHome,
      exploreTerminal,
      toggleFollowMode,
      setSpatialDebugOverlay,
      registerSpatialMap,
      notifyTyping,
      notifyClearCommand,
      notifyBootComplete,
      proposeSuggestion,
      recordSmallTalk,
      observeTerminalResult,
      showPip,
      hidePip,
      sleepPip,
      wakePip,
      setAutoMode,
      roomObserveEnabled,
      setRoomObserveEnabled,
      setPaused,
      setDashboardOpen,
      setTheme,
      runPredict,
      runLearn,
      giveFeedback,
      handlePetClick,
      acceptSuggestion,
      dismissSuggestion,
      recordTerminalCommand,
      resetModel,
      registerCommandRunner,
    }),
    [
      visible,
      asleep,
      autoMode,
      paused,
      reducedMotion,
      dashboardOpen,
      spatialDebugOverlay,
      followMode,
      theme,
      currentAnimation,
      currentExpression,
      currentGoal,
      internalState,
      mood,
      charging,
      tickEnergy,
      lastDecision,
      decisionHistory,
      longTermMemory,
      bond,
      snapshot,
      activeSuggestion,
      muted, introBubble, speechBubble,
      statusNote,
      playAnimation,
      setExpression,
      handleHoverPip,
      handleHeadPat,
      handlePokeAnnoy,
      requestRest,
      playHideAndSeek,
      callPipToPoint,
      runAutonomousCycle,
      navigateToAnchor,
      moveToAndSpeak,
      dismissSpeech,
      goHome,
      exploreTerminal,
      toggleFollowMode,
      setSpatialDebugOverlay,
      registerSpatialMap,
      notifyTyping,
      notifyClearCommand,
      notifyBootComplete,
      proposeSuggestion,
      recordSmallTalk,
      observeTerminalResult,
      showPip,
      hidePip,
      sleepPip,
      wakePip,
      setAutoMode,
      roomObserveEnabled,
      setRoomObserveEnabled,
      setPaused,
      setDashboardOpen,
      runPredict,
      runLearn,
      giveFeedback,
      handlePetClick,
      acceptSuggestion,
      dismissSuggestion,
      recordTerminalCommand,
      resetModel,
      registerCommandRunner,
      engines,
      setMuted,
      setTheme,
    ],
  )

  const roomShellValue = useMemo<PipRoomShellContextValue>(
    () => ({ reducedMotion, handleHeadPat, handlePokeAnnoy }),
    [reducedMotion, handleHeadPat, handlePokeAnnoy],
  )

  return (
    <PipRoomShellContext.Provider value={roomShellValue}>
      <PipContext.Provider value={value}>{children}</PipContext.Provider>
    </PipRoomShellContext.Provider>
  )
}

export function usePip(): PipContextValue {
  const ctx = useContext(PipContext)
  if (!ctx) throw new Error('usePip must be used inside PipProvider')
  return ctx
}

export function usePipRoomShell(): PipRoomShellContextValue {
  const ctx = useContext(PipRoomShellContext)
  if (!ctx) throw new Error('usePipRoomShell must be used inside PipProvider')
  return ctx
}
