import { useI18n } from '../i18n'
import { softlabCore, type CoreEvent, type CoreEventMap } from '../core'
import { buildRoom01ContextualLine, PipDialogue } from './autonomy/dialogue'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { localDaypart, type Daypart } from '../scene/lighting'
import { PipAnimationStateMachine } from './animation/stateMachine'
import type { PipExpressionId } from './animation/expressions'
import {
  PipAutonomousDecisionEngine,
  type AutonomousDecisionRecord,
  type AutonomousGoalId,
} from './autonomy/decisionEngine'
import { PipInternalStateController, type PipInternalState } from './autonomy/internalState'
import { PipLongTermMemory, type PipLongTermMemoryState } from './autonomy/memory'
import type { PipSpeechBubble } from './FloatingDialogue'
import {
  classifyVisitor,
  getReturningGreeting,
  loadVisitorProfile,
  PIP_INTRO_STEPS,
  saveVisitorProfile,
  type VisitorTier,
} from './intro/pipIntro'
import { PipBanditModel } from './ml/banditModel'
import { computeBoundedReward } from './ml/reward'
import { createPipStorage, type PipModelStorage } from './ml/storage'
import { PipLivingBehaviorPlanner } from './spatial/livingBehavior'
import { PipSpatialMovementEngine } from './spatial/movementEngine'
import type { SpatialAnchorId, TerminalSpatialMap } from './spatial/terminalEnvironment'
import { PipTutorEngine, type SerializedTutorState } from './tutor/tutorEngine'
import { loadIntentModel, scheduleIntentModelPreload } from './tutor/intentClassifier'
import type { Lang } from '../i18n'
import type {
  PipAnimationId,
  PipCommandPrediction,
  PipModelSnapshot,
  PipPredictionResult,
  PipRewardEntry,
  PipThemeMode,
} from './types'

export const PIP_LIGHTING_EVENT = 'softlab:lighting-daypart'

function daypartToTheme(daypart: Daypart): PipThemeMode {
  return daypart === 'night' || daypart === 'sunset' ? 'night' : 'day'
}

/** What PIP should say after a failed command: a command to try, or a problem that has no command to fix it. */
export type TerminalRecovery = string | { kind: 'api_unreachable' }

export interface PipContextValue {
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
  lastDecision: AutonomousDecisionRecord | null
  decisionHistory: AutonomousDecisionRecord[]
  longTermMemory: PipLongTermMemoryState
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
  requestRest: () => void
  playHideAndSeek: () => void
  callPipToPoint: (localX: number, localY: number) => void
  runAutonomousCycle: () => AutonomousDecisionRecord | null
  navigateToAnchor: (anchor: SpatialAnchorId, urgent?: boolean, onArrive?: () => void) => void
  moveToAndSpeak: (anchor: SpatialAnchorId, text: string, opts?: { command?: string | null; urgent?: boolean; autoDismissMs?: number }) => void
  dismissSpeech: () => void
  goHome: () => void
  exploreTerminal: () => SpatialAnchorId
  toggleFollowMode: (enable?: boolean) => boolean
  setSpatialDebugOverlay: (open: boolean) => void
  registerSpatialMap: (map: TerminalSpatialMap | null) => void
  /** Call on every prompt edit; pass the current text so PIP can prepare for 'pip …' questions. */
  notifyTyping: (text?: string) => void
  notifyClearCommand: () => void
  notifyBootComplete: (lang: Lang) => void
  startIntro: (lang: Lang, forceReplay?: boolean) => void
  skipIntro: () => void
  setOnboardingDisabled: (disabled: boolean) => void
  visitorTier: VisitorTier
  proposeSuggestion: (command: string, probability?: number, reason?: PipCommandPrediction['reason']) => void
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
  recordTerminalCommand: (rawCmd: string) => void
  resetModel: () => Promise<void>
  registerCommandRunner: (runner: ((cmd: string) => void) | null) => void
}

const PipContext = createContext<PipContextValue | null>(null)

export function PipProvider({ children }: { children: ReactNode }) {
  const { lang: interfaceLang } = useI18n()
  const [dialogue] = useState(() => new PipDialogue())
  const nextQuip = useRef(new Map<string, number>())
  const nextPoke = useRef(0)

  const storageRef = useRef<PipModelStorage | null>(null)
  if (!storageRef.current) {
    storageRef.current = createPipStorage()
  }

  const modelRef = useRef<PipBanditModel | null>(null)
  if (!modelRef.current) {
    modelRef.current = new PipBanditModel(Date.now())
  }

  const tutorRef = useRef<PipTutorEngine | null>(null)
  if (!tutorRef.current) {
    tutorRef.current = new PipTutorEngine()
  }

  const initialReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const machineRef = useRef<PipAnimationStateMachine | null>(null)
  if (!machineRef.current) {
    machineRef.current = new PipAnimationStateMachine('sitting', initialReduced)
  }

  const movementRef = useRef<PipSpatialMovementEngine | null>(null)
  if (!movementRef.current) {
    movementRef.current = new PipSpatialMovementEngine()
  }

  const plannerRef = useRef<PipLivingBehaviorPlanner | null>(null)
  if (!plannerRef.current) {
    plannerRef.current = new PipLivingBehaviorPlanner()
  }

  const internalRef = useRef<PipInternalStateController | null>(null)
  if (!internalRef.current) {
    internalRef.current = new PipInternalStateController()
  }

  const memoryRef = useRef<PipLongTermMemory | null>(null)
  if (!memoryRef.current) {
    memoryRef.current = new PipLongTermMemory(Date.now())
  }

  const decisionRef = useRef<PipAutonomousDecisionEngine | null>(null)
  if (!decisionRef.current) {
    decisionRef.current = new PipAutonomousDecisionEngine()
  }

  const recentClickTimestampsRef = useRef<number[]>([])
  const recentErrorCountRef = useRef<number>(0)
  const recentSuccessCountRef = useRef<number>(0)
  const lastScrollMsRef = useRef<number>(0)
  const pointerNearRef = useRef<boolean>(false)

  const spatialMapRef = useRef<TerminalSpatialMap | null>(null)
  const lastKeystrokeMsRef = useRef<number>(0)
  const lastActivityMsRef = useRef<number>(Date.now())
  const speechIdRef = useRef<number>(0)
  const introTimerRef = useRef<number | null>(null)
  const introActiveRef = useRef<boolean>(false)
  const bootNotifiedRef = useRef<boolean>(false)
  const [visitorTier, setVisitorTier] = useState<VisitorTier>('first_visit')

  const [muted, setMuted] = useState(false)
  const errorHintAt = useRef(0)
  const [visible, setVisible] = useState(true)
  const [autoMode, setAutoModeState] = useState(true)
  const [paused, setPausedState] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(initialReduced)
  const [dashboardOpen, setDashboardOpen] = useState(false)
  const [spatialDebugOverlay, setSpatialDebugOverlay] = useState(false)
  const [followMode, setFollowMode] = useState(false)
  const [theme, setTheme] = useState<PipThemeMode>(() => daypartToTheme(localDaypart(new Date())))
  const [currentAnimation, setCurrentAnimation] = useState<PipAnimationId>('sitting')
  const [currentExpression, setCurrentExpression] = useState<PipExpressionId>('neutral')
  const [currentGoal, setCurrentGoal] = useState<AutonomousGoalId>('observe_user')
  const [internalState, setInternalState] = useState<PipInternalState>(() => internalRef.current!.getState())
  const [lastDecision, setLastDecision] = useState<AutonomousDecisionRecord | null>(null)
  const [decisionHistory, setDecisionHistory] = useState<AutonomousDecisionRecord[]>([])
  const [longTermMemory, setLongTermMemory] = useState<PipLongTermMemoryState>(() => memoryRef.current!.getState())
  const [activeSuggestion, setActiveSuggestion] = useState<PipCommandPrediction | null>(null)
  const [speechBubble, setSpeechBubble] = useState<PipSpeechBubble | null>(null)
  const [statusNote, setStatusNote] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<PipModelSnapshot>(() =>
    modelRef.current!.getSnapshot(Date.now(), storageRef.current!.backend),
  )

  const noteTimerRef = useRef<number | null>(null)
  const commandRunnerRef = useRef<((cmd: string) => void) | null>(null)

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
    const model = modelRef.current!
    const storage = storageRef.current!
    setSnapshot(model.getSnapshot(Date.now(), storage.backend))
    setInternalState(internalRef.current!.getState())
    setLongTermMemory(memoryRef.current!.getState())
    setLastDecision(decisionRef.current!.getLastDecision())
    setDecisionHistory(decisionRef.current!.getDecisionHistory())
    setCurrentGoal(decisionRef.current!.getCurrentGoal())
  }, [])

  const persistModel = useCallback(() => {
    const model = modelRef.current!
    const tutor = tutorRef.current!
    const memory = memoryRef.current!
    memory.syncInternalState(internalRef.current!.getState())
    const storage = storageRef.current!
    void storage.save({
      ...model.exportState(),
      tutorState: tutor.exportState(),
      longTermMemory: memory.getState(),
    })
    syncSnapshot()
  }, [syncSnapshot])

  // Fetch the lazily split intent model once the browser is idle after page load
  useEffect(() => {
    scheduleIntentModelPreload()
  }, [])

  // Hydrate persisted ML + Tutor BKT + Long-Term Memory (non-destructive migration)
  useEffect(() => {
    let cancelled = false
    const storage = storageRef.current!
    const model = modelRef.current!
    const tutor = tutorRef.current!
    const memory = memoryRef.current!
    void storage.load<Record<string, unknown>>().then(saved => {
      if (cancelled) return
      if (saved) {
        model.importState(saved)
        if ('tutorState' in saved && saved.tutorState) {
          tutor.importState(saved.tutorState as SerializedTutorState)
        }
        if ('longTermMemory' in saved && saved.longTermMemory) {
          memory.importState(saved.longTermMemory)
          internalRef.current!.importState(memory.getState().internalState)
        }
      }
      syncSnapshot()
    })
    return () => {
      cancelled = true
    }
  }, [syncSnapshot])

  // Listen for OS prefers-reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => {
      setReducedMotion(mq.matches)
      machineRef.current?.setReducedMotion(mq.matches)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Single deduplicated Core Engine event subscription for PIP Room 01 observational learning.
  // Observations update room01 memory only (never fabricate LinUCB rewards; excludes demo/frames/landmarks).
  const [roomObserveEnabled, setRoomObserveEnabledState] = useState(true)
  const roomObserveRef = useRef(true)
  const setRoomObserveEnabled = useCallback((enabled: boolean) => {
    roomObserveRef.current = enabled
    setRoomObserveEnabledState(enabled)
  }, [])
  const coreLastEventRef = useRef<CoreEvent | null>(null)
  const seenCoreIdsRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    let persistTimer: number | null = null
    const schedulePersist = () => {
      if (persistTimer) window.clearTimeout(persistTimer)
      persistTimer = window.setTimeout(() => {
        persistTimer = null
        persistModel()
      }, 400)
    }
    const unsub = softlabCore.readOnlyEvents.onAny(event => {
      coreLastEventRef.current = event
      if (!roomObserveRef.current) return
      if (seenCoreIdsRef.current.has(event.id)) return
      seenCoreIdsRef.current.add(event.id)
      if (seenCoreIdsRef.current.size > 200) {
        const first = seenCoreIdsRef.current.values().next().value
        if (first) seenCoreIdsRef.current.delete(first)
      }
      const mem = memoryRef.current
      if (!mem) return
      let recorded = false
      switch (event.type) {
        case 'room.workspace.opened': {
          const p = event.payload as CoreEventMap['room.workspace.opened']
          mem.recordRoom01WorkspaceOpen(p.workspace, event.timestamp)
          recorded = true
          break
        }
        case 'room.workspace.closed': {
          const p = event.payload as CoreEventMap['room.workspace.closed']
          mem.recordRoom01WorkspaceClose(p.workspace, p.durationMs, event.timestamp)
          recorded = true
          break
        }
        case 'room.preference.changed': {
          const p = event.payload as CoreEventMap['room.preference.changed']
          mem.recordRoom01Preference(p.key, p.value, event.timestamp)
          recorded = true
          break
        }
        case 'gesture.pinch.started':
        case 'gesture.dualPinch.started':
        case 'gesture.electricLink.started': {
          const p = event.payload as { gestureId: string }
          mem.recordRoom01GestureOutcome(p.gestureId, 'started', 0, undefined, event.timestamp)
          recorded = true
          break
        }
        case 'gesture.pinch.ended':
        case 'gesture.dualPinch.ended':
        case 'gesture.electricLink.ended': {
          const p = event.payload as { gestureId: string; durationMs: number; reason: string }
          mem.recordRoom01GestureOutcome(p.gestureId, 'ended', p.durationMs, p.reason, event.timestamp)
          recorded = true
          break
        }
      }
      if (recorded) {
        setLongTermMemory(mem.getState())
        schedulePersist()
      }
    })
    return () => {
      unsub()
      if (persistTimer) window.clearTimeout(persistTimer)
    }
  }, [persistModel])

  // Sync with Room 01 day/night lighting preset events
  useEffect(() => {
    const onLighting = (event: Event) => {
      const detail = (event as CustomEvent<Daypart>).detail
      if (detail) {
        setTheme(daypartToTheme(detail))
      }
    }
    window.addEventListener(PIP_LIGHTING_EVENT, onLighting)
    return () => window.removeEventListener(PIP_LIGHTING_EVENT, onLighting)
  }, [])

  // Gently fade out unengaged suggestions after 18s WITHOUT treating ignore as negative feedback
  useEffect(() => {
    if (!activeSuggestion) return
    const timer = window.setTimeout(() => {
      setActiveSuggestion(null)
    }, 18_000)
    return () => window.clearTimeout(timer)
  }, [activeSuggestion])

  const registerSpatialMap = useCallback((map: TerminalSpatialMap | null) => {
    spatialMapRef.current = map
    if (map) {
      movementRef.current!.syncMap(map)
    }
  }, [])

  const playAnimation = useCallback((id: PipAnimationId) => {
    machineRef.current!.play(id, true)
    setCurrentAnimation(id)
  }, [])

  const setExpression = useCallback((expr: PipExpressionId) => {
    machineRef.current!.setExpression(expr)
    setCurrentExpression(expr)
  }, [])

  useEffect(() => {
    if (!['angry', 'rage', 'annoyed', 'surprised', 'embarrassed', 'smug'].includes(currentExpression)) return
    const timer = window.setTimeout(() => setExpression('neutral'), 3200)
    return () => window.clearTimeout(timer)
  }, [currentExpression, setExpression])

  const quip = useCallback((topic: Parameters<PipDialogue['next']>[0]) => {
    const now = Date.now()
    if (now < (nextQuip.current.get(topic) ?? 0) || !visible || paused || introActiveRef.current) return
    const gap = internalRef.current!.getState().socialPreference < 0.5 ? 22000 : 9000
    nextQuip.current.set(topic, now + gap)
    const line = { id: ++speechIdRef.current, text: dialogue.next(topic, interfaceLang), autoDismissMs: 3400 }
    setSpeechBubble(prev => prev?.command || prev?.choices ? prev : line)
  }, [dialogue, interfaceLang, visible, paused])

  const dismissSpeech = useCallback(() => {
    setSpeechBubble(null)
    setActiveSuggestion(null)
  }, [])

  const navigateToAnchor = useCallback(
    (anchor: SpatialAnchorId, urgent = false, onArrive?: () => void) => {
      const map = spatialMapRef.current
      if (!map) {
        onArrive?.()
        return
      }
      let arrived = false
      const res = movementRef.current!.navigateTo(anchor, map, {
        urgent,
        reducedMotion,
        onArrive: () => {
          arrived = true
          memoryRef.current!.recordAnchorVisit(anchor)
          onArrive?.()
        },
      })
      if (!arrived || !onArrive) playAnimation(res.animationHint)
    },
    [reducedMotion, playAnimation],
  )

  const moveToAndSpeak = useCallback(
    (
      anchor: SpatialAnchorId,
      text: string,
      opts?: { command?: string | null; urgent?: boolean; autoDismissMs?: number },
    ) => {
      setVisible(true)
      const show = () => {
        speechIdRef.current += 1
        setSpeechBubble({
          id: speechIdRef.current,
          text,
          command: opts?.command ?? null,
          autoDismissMs: opts?.autoDismissMs ?? (opts?.command ? 14_000 : 6_500),
          onVoluntaryFeedback: opts?.command
            ? helpful => {
                const entry = modelRef.current!.recordFeedback(
                  helpful ? 1.0 : -1.0,
                  helpful ? 'explicit_positive' : 'explicit_negative',
                )
                tutorRef.current!.teaching.recordOutcome(helpful ? 1.0 : -1.0)
                memoryRef.current!.recordVoluntaryFeedback(helpful, opts.command ?? anchor)
                internalRef.current!.onInteraction(helpful ? 'feedback_pos' : 'feedback_neg')
                decisionRef.current!.attachActualReward(entry.reward)
                setExpression(helpful ? 'proud' : 'confused')
                setSpeechBubble(null)
                persistModel()
              }
            : undefined,
        })
      }
      navigateToAnchor(anchor, opts?.urgent ?? true, show)
    },
    [navigateToAnchor, setExpression, persistModel],
  )

  const goHome = useCallback(() => {
    setVisible(true)
    setFollowMode(false)
    navigateToAnchor('top_right', false, () => playAnimation('sitting'))
  }, [navigateToAnchor, playAnimation])

  const exploreTerminal = useCallback((): SpatialAnchorId => {
    setVisible(true)
    const map = spatialMapRef.current
    const decision = plannerRef.current!.planFromBanditArm({
      arm: 'scan_focus',
      isCompact: map?.isCompact ?? false,
      isUserTyping: false,
      idleSec: 0,
      currentAnchor: movementRef.current!.getCurrentAnchor(),
    })
    navigateToAnchor(decision.anchor, false, () => playAnimation(decision.animation))
    return decision.anchor
  }, [navigateToAnchor, playAnimation])

  useEffect(() => {
    if (!speechBubble?.autoDismissMs) return
    const timer = window.setTimeout(() => {
      setSpeechBubble(null)
      if (speechBubble.command && visible && autoMode && !paused && !followMode &&
          Date.now() - lastKeystrokeMsRef.current > 5000) {
        exploreTerminal()
      }
    }, speechBubble.autoDismissMs)
    return () => window.clearTimeout(timer)
  }, [speechBubble, visible, autoMode, paused, followMode, exploreTerminal])

  const toggleFollowMode = useCallback(
    (enable?: boolean): boolean => {
      const next = typeof enable === 'boolean' ? enable : !followMode
      setFollowMode(next)
      if (next) {
        setVisible(true)
        navigateToAnchor('input_edge', false, () => playAnimation('cursor_tracking'))
      }
      return next
    },
    [followMode, navigateToAnchor, playAnimation],
  )

  const clearIntroTimer = useCallback(() => {
    if (introTimerRef.current !== null) {
      window.clearTimeout(introTimerRef.current)
      introTimerRef.current = null
    }
  }, [])

  const skipIntro = useCallback(() => {
    clearIntroTimer()
    introActiveRef.current = false
    const profile = loadVisitorProfile()
    saveVisitorProfile({ ...profile, introSeen: true, lastVisitMs: Date.now() })
    setSpeechBubble(null)
    navigateToAnchor('top_right', false, () => playAnimation('sitting'))
  }, [clearIntroTimer, navigateToAnchor, playAnimation])

  const setOnboardingDisabled = useCallback(
    (disabled: boolean) => {
      const profile = loadVisitorProfile()
      saveVisitorProfile({ ...profile, onboardingDisabled: disabled, introSeen: disabled ? true : profile.introSeen })
      if (disabled) {
        clearIntroTimer()
        introActiveRef.current = false
        setSpeechBubble(null)
      }
    },
    [clearIntroTimer],
  )

  const startIntro = useCallback(
    (lang: Lang, forceReplay = false) => {
      clearIntroTimer()
      const profile = loadVisitorProfile()
      if (!forceReplay && profile.onboardingDisabled) return

      setVisible(true)
      introActiveRef.current = true

      // Start behind the Terminal edge so PIP visibly climbs up to greet the user
      const map = spatialMapRef.current
      if (map && !reducedMotion) {
        movementRef.current!.navigateTo('behind_edge', map, { reducedMotion: true })
      }

      const runStep = (idx: number) => {
        if (!introActiveRef.current) return
        const step = PIP_INTRO_STEPS[idx]
        if (!step) {
          introActiveRef.current = false
          return
        }

        const isLast = idx === PIP_INTRO_STEPS.length - 1
        const showStepBubble = () => {
          if (!introActiveRef.current) return
          playAnimation(step.animation)
          speechIdRef.current += 1
          const nextStep = () => {
            clearIntroTimer()
            runStep(idx + 1)
          }

          if (step.hasChoices) {
            const markSeen = () => {
              introActiveRef.current = false
              const p = loadVisitorProfile()
              saveVisitorProfile({ ...p, introSeen: true, lastVisitMs: Date.now() })
            }
            setSpeechBubble({
              id: speechIdRef.current,
              text: step.text[lang],
              onSkip: skipIntro,
              choices: [
                {
                  label: lang === 'vi' ? 'Khám phá cùng PIP' : 'Explore with PIP',
                  primary: true,
                  onSelect: () => {
                    markSeen()
                    setSpeechBubble(null)
                    // The front Terminal is greeting + help only; lessons wait for the lab's own Terminal.
                    commandRunnerRef.current?.('help')
                    navigateToAnchor('help_btn', true, () => playAnimation('curious'))
                  },
                },
                {
                  label: lang === 'vi' ? 'Vào thẳng Lab' : 'Straight to the lab',
                  onSelect: () => {
                    markSeen()
                    setSpeechBubble(null)
                    navigateToAnchor('join_btn', false, () => playAnimation('greeting'))
                    commandRunnerRef.current?.('join lab')
                  },
                },
                {
                  label: lang === 'vi' ? 'Tìm hiểu về PIP' : 'Learn about PIP',
                  onSelect: () => {
                    markSeen()
                    setSpeechBubble(null)
                    navigateToAnchor('top_center', false, () => {
                      playAnimation('learning')
                      commandRunnerRef.current?.('pip help')
                    })
                  },
                },
              ],
            })
            return
          }

          setSpeechBubble({
            id: speechIdRef.current,
            text: step.text[lang],
            stepLabel: `${idx + 1}/${PIP_INTRO_STEPS.length}`,
            onNext: isLast ? undefined : nextStep,
            onSkip: skipIntro,
          })

          if (!isLast && step.holdMs > 0) {
            introTimerRef.current = window.setTimeout(() => {
              runStep(idx + 1)
            }, step.holdMs)
          }
        }

        navigateToAnchor(step.anchor, idx === 0, showStepBubble)
      }

      runStep(0)
    },
    [clearIntroTimer, reducedMotion, playAnimation, navigateToAnchor, skipIntro],
  )

  const notifyBootComplete = useCallback(
    (lang: Lang) => {
      if (bootNotifiedRef.current) return
      bootNotifiedRef.current = true

      const profile = loadVisitorProfile()
      const updated = { ...profile, visits: profile.visits + 1, lastVisitMs: Date.now() }
      const tier = classifyVisitor(updated, tutorRef.current!.getBktSnapshot())
      setVisitorTier(tier)
      saveVisitorProfile(updated)

      if (updated.onboardingDisabled) return

      if (tier === 'first_visit') {
        // Gentle pause after Terminal boot settles, then PIP climbs up to introduce itself
        introTimerRef.current = window.setTimeout(() => {
          startIntro(lang, false)
        }, 380)
      } else if (tier === 'returning') {
        moveToAndSpeak('top_right', getReturningGreeting(lang, 'returning'), {
          urgent: false,
          autoDismissMs: 4800,
        })
        playAnimation('greeting')
      } else {
        // Experienced user: subtle quiet wave on roof, never re-teach mastered basics
        playAnimation('greeting')
      }
    },
    [startIntro, moveToAndSpeak, playAnimation],
  )

  const notifyTyping = useCallback((text?: string) => {
    // Someone typing a PIP command is about to ask something: fetch the intent model now
    // instead of waiting for the idle preload, so 'pip ask' rarely hits basic mode.
    if (text && /^\s*pip\b/i.test(text)) loadIntentModel().catch(() => {})
    const now = Date.now()
    const wasLongIdle = now - lastActivityMsRef.current > 28_000
    lastKeystrokeMsRef.current = now
    lastActivityMsRef.current = now
    // If user starts typing during intro, gracefully yield without blocking them
    if (introActiveRef.current) {
      clearIntroTimer()
      introActiveRef.current = false
      const profile = loadVisitorProfile()
      saveVisitorProfile({ ...profile, introSeen: true, lastVisitMs: now })
      setSpeechBubble(null)
    }
    if (wasLongIdle && visible) {
      setExpression(machineRef.current!.getCurrentAnimation() === 'sleep' ? 'annoyed' : 'embarrassed')
      quip('back')
      playAnimation('surprised')
    }
  }, [clearIntroTimer, playAnimation, visible, setExpression, quip])

  const notifyClearCommand = useCallback(() => {
    if (!visible) return
    playAnimation('surprised')
    setExpression('surprised')
    quip('clear')
    navigateToAnchor('top_center', true, () => playAnimation('bounce'))
  }, [visible, playAnimation, navigateToAnchor, setExpression, quip])

  const proposeSuggestion = useCallback(
    (command: string, probability = 0.85, reason: PipCommandPrediction['reason'] = 'markov') => {
      setActiveSuggestion({ command, probability, reason })
      const targetAnchor: SpatialAnchorId =
        command.startsWith('join') || command.startsWith('enter')
          ? 'join_btn'
          : command === 'help'
            ? 'help_btn'
            : 'input_edge'
      moveToAndSpeak(targetAnchor, interfaceLang === 'vi' ? `Thử lệnh '${command}' nhé?` : `Try '${command}'?`, {
        command,
        urgent: true,
        autoDismissMs: 14_000,
      })
    },
    [moveToAndSpeak, interfaceLang],
  )

  const observeTerminalResult = useCallback(
    (rawCmd: string, wasError: boolean, lang: Lang, recovery?: TerminalRecovery) => {
      lastActivityMsRef.current = Date.now()
      const tutor = tutorRef.current!
      const obs = tutor.observeTerminalExecution(rawCmd, wasError, lang)
      recentErrorCountRef.current = wasError ? recentErrorCountRef.current + 1 : 0
      recentSuccessCountRef.current = wasError ? 0 : recentSuccessCountRef.current + 1
      internalRef.current!.onInteraction(wasError ? 'command_err' : 'command_ok')
      if (wasError && (muted || !tutor.isTutorEnabled() || Date.now() < errorHintAt.current)) {
        persistModel()
        return []
      }
      if (wasError) errorHintAt.current = Date.now() + 12000
      if (!visible || paused) { persistModel(); return obs.feedbackLines }
      if (obs.lessonCompleted) {
        setExpression('smug')
        internalRef.current!.onInteraction('lesson_pass')
        moveToAndSpeak(
          'top_center',
          dialogue.next('lesson', lang) + ' ' + obs.lessonCompleted.feedbackOnPass[lang],
          { urgent: true, autoDismissMs: 7000 },
        )
        playAnimation('celebration')
      } else if (wasError && recovery && typeof recovery !== 'string') {
        // A dropped API connection is not the visitor's mistake: say so plainly, no command to type.
        setExpression('confused')
        moveToAndSpeak(
          'error_spot',
          lang === 'vi'
            ? 'Có vẻ kết nối API đang gián đoạn, thử lại sau chút nhé.'
            : 'Looks like the API connection dropped. Give it a moment and try again.',
          { autoDismissMs: 5000 },
        )
      } else if (wasError && recovery) {
        moveToAndSpeak('error_spot', (lang === 'vi' ? 'Hừm… thử ' : 'Hmph… try ') + `'${recovery}'`, { autoDismissMs: 4000 })
      } else if (wasError && obs.correction && obs.correction.kind !== 'valid') {
        const repeated = recentErrorCountRef.current > 1
        setExpression(repeated ? 'annoyed' : 'confused')
        moveToAndSpeak(
          'error_spot',
          dialogue.next(repeated ? 'repeat' : 'typo', lang) + ' ' + obs.correction.reason[lang],
          {
            command: obs.correction.suggestedCommand,
            urgent: true,
            autoDismissMs: 14_000,
          },
        )
        playAnimation('head_tilt')
      } else if (/^(help|pip (ask|help|explain|practice|lesson))\b/i.test(rawCmd)) {
        setExpression('focused')
        quip('help')
      } else if (!wasError && !/^pip\b/i.test(rawCmd)) {
        setExpression('proud')
        if (recentSuccessCountRef.current === 1) quip('proud')
      } else if (obs.animation && visible) {
        playAnimation(obs.animation)
      }
      persistModel()
      return obs.feedbackLines
    },
    [visible, paused, muted, playAnimation, moveToAndSpeak, persistModel, setExpression, quip, dialogue],
  )

  const showPip = useCallback(() => {
    setVisible(true)
    playAnimation('peek')
  }, [playAnimation])

  const hidePip = useCallback(() => {
    const model = modelRef.current!
    const ctx = model.computeContextVector(Date.now())
    model.recordFeedback(computeBoundedReward('hidden_penalty', ctx), 'hidden_penalty')
    persistModel()
    setActiveSuggestion(null)
    setVisible(false)
  }, [persistModel])

  const sleepPip = useCallback(() => {
    setVisible(true)
    setActiveSuggestion(null)
    playAnimation('sleep')
  }, [playAnimation])

  const wakePip = useCallback(() => {
    setVisible(true)
    playAnimation('wake_up')
  }, [playAnimation])

  const setAutoMode = useCallback((enabled: boolean) => {
    setAutoModeState(enabled)
    if (!enabled) setActiveSuggestion(null)
  }, [])

  const setPaused = useCallback((nextPaused: boolean) => {
    setPausedState(nextPaused)
    machineRef.current!.setPaused(nextPaused)
  }, [])

  const runPredict = useCallback(() => {
    const model = modelRef.current!
    model.recordInteraction(Date.now())
    const pred = model.predict(Date.now())
    playAnimation('prediction')
    if (pred.suggestedCommand) {
      model.recordSuggestionShown()
      setActiveSuggestion(pred.suggestedCommand)
    }
    persistModel()
    return pred
  }, [playAnimation, persistModel])

  const runLearn = useCallback(() => {
    const model = modelRef.current!
    const res = model.consolidate(Date.now())
    playAnimation('training')
    flashNote(`LinUCB consolidated (${res.sampleCount} samples)`)
    persistModel()
    return res
  }, [playAnimation, flashNote, persistModel])

  const giveFeedback = useCallback(
    (positive: boolean) => {
      const model = modelRef.current!
      const tutor = tutorRef.current!
      const entry = model.recordFeedback(
        positive ? 1.0 : -1.0,
        positive ? 'explicit_positive' : 'explicit_negative',
      )
      tutor.teaching.recordOutcome(positive ? 1.0 : -1.0)
      memoryRef.current!.recordVoluntaryFeedback(positive, 'cli_feedback')
      internalRef.current!.onInteraction(positive ? 'feedback_pos' : 'feedback_neg')
      decisionRef.current!.attachActualReward(entry.reward)
      playAnimation(positive ? 'learning' : 'error_recovery')
      flashNote(positive ? `Reward +1.0 -> ${entry.arm}` : `Reward -1.0 -> ${entry.arm}`)
      persistModel()
      return entry
    },
    [playAnimation, flashNote, persistModel],
  )

  const handlePetClick = useCallback(() => {
    const now = Date.now()
    if (now < nextPoke.current || paused) return
    lastActivityMsRef.current = now
    const model = modelRef.current!
    model.recordInteraction(now)
    memoryRef.current!.recordPattern('clicks', now)

    // Hide-and-seek discovery!
    if (movementRef.current!.getCurrentAnchor() === 'behind_edge') {
      memoryRef.current!.recordPattern('hideAndSeekFinds', now)
      internalRef.current!.onInteraction('lesson_pass')
      const entry = model.recordFeedback(0.75, 'interaction_click')
      decisionRef.current!.attachActualReward(entry.reward)
      setExpression('excited')
      moveToAndSpeak('top_right', interfaceLang === 'vi' ? 'Tìm thấy tôi rồi!' : 'You found me!', { urgent: true, autoDismissMs: 3600 })
      playAnimation('celebration')
      persistModel()
      return
    }

    // Track rapid repeated poking (4+ clicks within 3.5s -> annoyed reaction)
    recentClickTimestampsRef.current = recentClickTimestampsRef.current.filter(t => now - t <= 3500)
    recentClickTimestampsRef.current.push(now)
    if (recentClickTimestampsRef.current.length >= Math.round(3 + internalRef.current!.getState().patience * 2)) {
      recentClickTimestampsRef.current = []
      nextPoke.current = now + 10000
      memoryRef.current!.recordPattern('pokeSpams', now)
      const mood = internalRef.current!.onInteraction('poke_spam')
      setExpression(mood.anger > 0.9 ? 'rage' : 'angry')
      quip('poke')
      playAnimation('angry')
      navigateToAnchor(movementRef.current!.getCurrentAnchor() === 'top_left' ? 'top_right' : 'top_left', true)
      persistModel()
      return
    }

    internalRef.current!.onInteraction('click')
    const entry = model.recordFeedback(0.35, 'interaction_click')
    decisionRef.current!.attachActualReward(entry.reward)
    const reactions: PipAnimationId[] = ['happy', 'bounce', 'curious', 'dance']
    const nextAnim = reactions[model.getSnapshot().sampleCount % reactions.length]
    setExpression(nextAnim === 'curious' ? 'curious' : 'happy')
    playAnimation(nextAnim)
    persistModel()
  }, [interfaceLang, paused, playAnimation, setExpression, moveToAndSpeak, navigateToAnchor, persistModel, quip])

  const handleHoverPip = useCallback(() => {
    pointerNearRef.current = true
    memoryRef.current!.recordPattern('hovers', Date.now())
    internalRef.current!.onInteraction('hover')
    const cur = machineRef.current!.getCurrentAnimation()
    if (cur === 'idle' || cur === 'sitting' || cur === 'breathing') {
      setExpression('curious')
    }
  }, [setExpression])

  const handleHeadPat = useCallback(
    (lang: Lang = 'en') => {
      const now = Date.now()
      lastActivityMsRef.current = now
      memoryRef.current!.recordPattern('headPats', now)
      internalRef.current!.onInteraction('head_pat')
      const entry = modelRef.current!.recordFeedback(0.55, 'interaction_click')
      decisionRef.current!.attachActualReward(entry.reward)
      setExpression('proud')
      playAnimation('happy')
      speechIdRef.current += 1
      setSpeechBubble({
        id: speechIdRef.current,
        text: lang === 'vi' ? 'Dễ chịu quá!' : 'That feels nice!',
        autoDismissMs: 2600,
      })
      persistModel()
    },
    [setExpression, playAnimation, persistModel],
  )

  const requestRest = useCallback(() => {
    memoryRef.current!.recordPattern('restRequests', Date.now())
    quip('rest')
    setExpression('sleepy')
    navigateToAnchor('bottom_right', false, () => { setExpression('sleeping'); playAnimation('sleep') })
    persistModel()
  }, [setExpression, navigateToAnchor, playAnimation, persistModel, quip])

  const playHideAndSeek = useCallback(() => {
    setVisible(true)
    setExpression('playful')
    navigateToAnchor('behind_edge', true, () => playAnimation('hiding'))
  }, [setExpression, navigateToAnchor, playAnimation])

  const callPipToPoint = useCallback(
    (localX: number, localY: number) => {
      const map = spatialMapRef.current
      if (!map) return
      let closest: SpatialAnchorId = 'top_center'
      let bestDist = Infinity
      for (const anchor of Object.values(map.anchors)) {
        if (!anchor.safeRest) continue
        const d = Math.hypot(anchor.x - localX, anchor.y - localY)
        if (d < bestDist) {
          bestDist = d
          closest = anchor.id
        }
      }
      setVisible(true)
      setExpression('curious')
      navigateToAnchor(closest, true, () => playAnimation('greeting'))
    },
    [setExpression, navigateToAnchor, playAnimation],
  )

  const runAutonomousCycle = useCallback((): AutonomousDecisionRecord | null => {
    const now = Date.now()
    const model = modelRef.current!
    const map = spatialMapRef.current
    const idleSec = (now - lastActivityMsRef.current) / 1000
    const isTyping = now - lastKeystrokeMsRef.current < 4_500
    const isReading = now - lastScrollMsRef.current < 5_000

    const internal = internalRef.current!.tick(12, {
      isSleeping: machineRef.current!.getCurrentAnimation() === 'sleep',
      isMoving: movementRef.current!.isMoving(),
      idleSec,
    })

    const snap = model.getSnapshot(now, storageRef.current!.backend)
    const bkt = tutorRef.current!.getBktSnapshot()
    const decision = decisionRef.current!.decide(
      {
        nowMs: now,
        pointerNearPip: pointerNearRef.current,
        isUserTyping: isTyping,
        isUserReading: isReading,
        idleSec,
        recentErrorCount: recentErrorCountRef.current,
        recentSuccessCount: recentSuccessCountRef.current,
        roomOnline: false,
        onboardingComplete: visitorTier !== 'first_visit',
        isCompactViewport: map?.isCompact ?? false,
        currentAnchor: movementRef.current!.getCurrentAnchor(),
        bktOverallMastery: bkt.overallMastery,
        activeLesson: Boolean(tutorRef.current!.getActiveLesson()),
      },
      internal,
      snap.armScores,
    )

    softlabCore.events.emit(
      'pip.action.selected',
      'pip',
      {
        goal: decision.plan.goal,
        action: decision.plan.targetAnchor,
        animation: decision.plan.animation,
      },
      { dedupeKey: `pip.action:${decision.plan.goal}:${decision.plan.targetAnchor}`, dedupeWindowMs: 500 },
    )

    if (decision.plan.goal === 'explore_terminal' && idleSec > 30 && internal.socialPreference >= 0.55 && !tutorRef.current!.getActiveLesson()) {
      const r01Line = buildRoom01ContextualLine(memoryRef.current!.getState().room01, interfaceLang)
      if (r01Line && !muted) {
        moveToAndSpeak(decision.plan.targetAnchor, r01Line, { autoDismissMs: 5200 })
      } else {
        quip('idle')
      }
    }
    setExpression(decision.plan.expression)
    if (map && decision.plan.targetAnchor !== movementRef.current!.getCurrentAnchor() && !isTyping) {
      navigateToAnchor(decision.plan.targetAnchor, false, () => playAnimation(decision.plan.animation))
    } else {
      playAnimation(decision.plan.animation)
    }

    pointerNearRef.current = false
    syncSnapshot()
    return decision
  }, [visitorTier, interfaceLang, muted, setExpression, navigateToAnchor, moveToAndSpeak, playAnimation, syncSnapshot, quip])

  const acceptSuggestion = useCallback((confirmedCommand?: string) => {
    const command = confirmedCommand ?? activeSuggestion?.command
    if (!command) return
    const model = modelRef.current!
    model.recordSuggestionOutcome(true, Date.now())
    setActiveSuggestion(null)
    playAnimation('celebration')
    persistModel()
    if (commandRunnerRef.current) {
      commandRunnerRef.current(command)
    }
  }, [activeSuggestion, playAnimation, persistModel])

  const dismissSuggestion = useCallback(() => {
    if (!activeSuggestion) return
    const model = modelRef.current!
    model.recordSuggestionOutcome(false, Date.now())
    setActiveSuggestion(null)
    playAnimation('head_tilt')
    persistModel()
  }, [activeSuggestion, playAnimation, persistModel])

  const recordTerminalCommand = useCallback(
    (rawCmd: string) => {
      const model = modelRef.current!
      const verb = model.recordCommand(rawCmd, Date.now())
      if (verb !== 'pip' && visible && autoMode && !paused) {
        if (verb === 'joinroom' || verb === 'enterroom' || verb === 'enter') {
          playAnimation('scanning')
        } else if (verb === 'help' || verb === 'rooms' || verb === 'ls') {
          playAnimation('curious')
        } else if (verb === 'other') {
          playAnimation('confused')
        }
      }
      persistModel()
    },
    [visible, autoMode, paused, playAnimation, persistModel],
  )

  const resetModel = useCallback(async () => {
    const model = modelRef.current!
    const tutor = tutorRef.current!
    const storage = storageRef.current!
    model.reset(Date.now())
    tutor.reset()
    await storage.clear()
    await storage.save({ ...model.exportState(), tutorState: tutor.exportState() })
    setActiveSuggestion(null)
    playAnimation('pixel_disintegration')
    flashNote('Model & BKT tutor state reset')
    syncSnapshot()
  }, [playAnimation, flashNote, syncSnapshot])

  const registerCommandRunner = useCallback((runner: ((cmd: string) => void) | null) => {
    commandRunnerRef.current = runner
  }, [])

  // Track user reading/scrolling in terminal-body for environmental awareness
  useEffect(() => {
    const onScroll = () => {
      lastScrollMsRef.current = Date.now()
    }
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    return () => window.removeEventListener('scroll', onScroll, true)
  }, [])

  // Autonomous Cognitive Loop (Perception -> Memory -> Goal Selection -> Planning -> Action -> Feedback -> Learning)
  useEffect(() => {
    if (!autoMode || !visible || paused) return
    let timerId = 0

    const scheduleNext = () => {
      const delayMs = 11_000 + Math.floor(Math.random() * 8_000)
      timerId = window.setTimeout(() => {
        const cur = machineRef.current!.getCurrentAnimation()
        if (
          document.visibilityState === 'hidden' ||
          introActiveRef.current ||
          movementRef.current!.isMoving() ||
          cur === 'training' ||
          cur === 'learning' ||
          cur === 'model_update'
        ) {
          scheduleNext()
          return
        }
        runAutonomousCycle()
        scheduleNext()
      }, delayMs)
    }

    scheduleNext()
    return () => window.clearTimeout(timerId)
  }, [autoMode, visible, paused, runAutonomousCycle])

  // Sync currentAnimation state when state machine transitions internally
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = machineRef.current?.getCurrentAnimation()
      if (next) {
        setCurrentAnimation(prev => (prev === next ? prev : next))
      }
    }, 250)
    return () => window.clearInterval(id)
  }, [])

  const value = useMemo<PipContextValue>(
    () => ({
      visible,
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
      lastDecision,
      decisionHistory,
      longTermMemory,
      snapshot,
      activeSuggestion,
      setMuted,
      speechBubble: muted ? null : speechBubble,
      statusNote,
      machine: machineRef.current!,
      movement: movementRef.current!,
      tutor: tutorRef.current!,
      playAnimation,
      setExpression,
      handleHoverPip,
      handleHeadPat,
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
      startIntro,
      skipIntro,
      setOnboardingDisabled,
      visitorTier,
      proposeSuggestion,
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
      lastDecision,
      decisionHistory,
      longTermMemory,
      snapshot,
      activeSuggestion,
      muted, speechBubble,
      statusNote,
      playAnimation,
      setExpression,
      handleHoverPip,
      handleHeadPat,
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
      startIntro,
      skipIntro,
      setOnboardingDisabled,
      visitorTier,
      proposeSuggestion,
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
    ],
  )

  return <PipContext.Provider value={value}>{children}</PipContext.Provider>
}

export function usePip(): PipContextValue {
  const ctx = useContext(PipContext)
  if (!ctx) throw new Error('usePip must be used inside PipProvider')
  return ctx
}
