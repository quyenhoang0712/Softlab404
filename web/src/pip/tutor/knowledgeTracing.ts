import type { SkillGroupId } from './knowledgeBase'

export type EstimatedProficiency = 'Beginner' | 'Intermediate' | 'Advanced'

export interface SkillMasteryState {
  skill: SkillGroupId
  /** Posterior mastery probability P(L_t) in [0, 1] via Bayesian Knowledge Tracing */
  pMastery: number
  successCount: number
  errorCount: number
  hintCount: number
  independentSuccessCount: number
  lastUpdatedMs: number
  history: number[]
}

export interface BktSnapshot {
  skills: Record<SkillGroupId, SkillMasteryState>
  overallMastery: number
  estimatedLevel: EstimatedProficiency
  note: string
}

export const ALL_SKILL_GROUPS: readonly SkillGroupId[] = [
  'basics',
  'navigation',
  'rooms',
  'system',
  'pip_ml',
  'error_recovery',
] as const

// Standard BKT parameters tuned so a single lucky guess NEVER jumps straight to mastery
const BKT_PARAMS = {
  pInit: 0.18,    // P(L0): prior mastery probability
  pTransit: 0.16, // P(T): probability of learning from an attempt
  pSlip: 0.10,    // P(S): probability of making a mistake despite knowing
  pGuess: 0.25,   // P(G): probability of succeeding by chance / with hint
} as const

function createInitialSkill(skill: SkillGroupId, nowMs: number): SkillMasteryState {
  return {
    skill,
    pMastery: BKT_PARAMS.pInit,
    successCount: 0,
    errorCount: 0,
    hintCount: 0,
    independentSuccessCount: 0,
    lastUpdatedMs: nowMs,
    history: [BKT_PARAMS.pInit],
  }
}

const ROOM_COMMANDS = ['join', 'joinroom', 'enterroom', 'enter', 'room']
const SYSTEM_COMMANDS = ['neofetch', 'history', 'lang', 'language', 'whoami', 'date', 'status', 'sound', 'version', 'config', 'api']

/** The skill a command practises. Only a word the Terminal does not know counts as error recovery. */
export function classifySkillFromCommand(cmd: string): SkillGroupId {
  const first = cmd.trim().toLowerCase().split(/\s+/)[0] ?? ''
  if (first === 'pip') return 'pip_ml'
  if (ROOM_COMMANDS.includes(first)) return 'rooms'
  if (first === 'ls' || first === 'rooms' || first === 'cd' || first === 'back' || first === 'exit') return 'navigation'
  if (SYSTEM_COMMANDS.includes(first)) return 'system'
  if (first === 'help' || first === 'about' || first === 'clear' || first === 'cls') return 'basics'
  return 'error_recovery'
}

/**
 * Phase 5: Bayesian Knowledge Tracing (BKT) for Softlab Terminal skills.
 *
 * - Estimates latent mastery P(L_t) per skill group.
 * - Explicitly labeled as model-estimated mastery (not formal certification).
 * - A single successful command execution increases P(L) modestly (~0.18 -> ~0.48),
 *   requiring repeated independent executions before reaching Advanced (>= 0.80).
 */
export class PipKnowledgeTracer {
  private skills: Record<SkillGroupId, SkillMasteryState>

  constructor(nowMs = Date.now()) {
    this.skills = {} as Record<SkillGroupId, SkillMasteryState>
    for (const skill of ALL_SKILL_GROUPS) {
      this.skills[skill] = createInitialSkill(skill, nowMs)
    }
  }

  /**
   * Updates BKT posterior P(L_t | obs) and transitions P(L_{t+1}).
   * Assisted successes (usedHint=true) have higher guess probability so
   * independent execution carries more evidence of true mastery.
   */
  observe(
    skill: SkillGroupId,
    correct: boolean,
    usedHint = false,
    nowMs = Date.now(),
  ): SkillMasteryState {
    const s = this.skills[skill]
    const pL = s.pMastery
    const pS = BKT_PARAMS.pSlip
    const pG = usedHint ? 0.55 : BKT_PARAMS.pGuess
    const pT = usedHint ? BKT_PARAMS.pTransit * 0.65 : BKT_PARAMS.pTransit

    let pPosterior: number
    if (correct) {
      const num = pL * (1 - pS)
      const den = num + (1 - pL) * pG
      pPosterior = den > 0 ? num / den : pL
      s.successCount += 1
      if (!usedHint) s.independentSuccessCount += 1
    } else {
      const num = pL * pS
      const den = num + (1 - pL) * (1 - pG)
      pPosterior = den > 0 ? num / den : pL
      s.errorCount += 1
    }

    if (usedHint) s.hintCount += 1

    // Learning transition step
    const pNext = Math.max(0.05, Math.min(0.98, pPosterior + (1 - pPosterior) * pT))
    s.pMastery = Number(pNext.toFixed(4))
    s.lastUpdatedMs = nowMs
    s.history.push(s.pMastery)
    if (s.history.length > 25) s.history.shift()
    return { ...s }
  }

  getSkillMastery(skill: SkillGroupId): number {
    return this.skills[skill].pMastery
  }

  isSkillMastered(skill: SkillGroupId): boolean {
    const s = this.skills[skill]
    return s.pMastery >= 0.8 && s.independentSuccessCount >= 3
  }

  getEstimatedLevel(): EstimatedProficiency {
    const avg = this.getOverallMastery()
    const totalIndependent = ALL_SKILL_GROUPS.reduce(
      (sum, k) => sum + this.skills[k].independentSuccessCount,
      0,
    )
    if (avg >= 0.78 && totalIndependent >= 10) return 'Advanced'
    if (avg >= 0.48 && totalIndependent >= 4) return 'Intermediate'
    return 'Beginner'
  }

  getOverallMastery(): number {
    const sum = ALL_SKILL_GROUPS.reduce((acc, k) => acc + this.skills[k].pMastery, 0)
    return Number((sum / ALL_SKILL_GROUPS.length).toFixed(4))
  }

  getSnapshot(): BktSnapshot {
    const copy = {} as Record<SkillGroupId, SkillMasteryState>
    for (const k of ALL_SKILL_GROUPS) {
      copy[k] = { ...this.skills[k], history: [...this.skills[k].history] }
    }
    return {
      skills: copy,
      overallMastery: this.getOverallMastery(),
      estimatedLevel: this.getEstimatedLevel(),
      note: 'Model-estimated mastery via Bayesian Knowledge Tracing (not formal certification).',
    }
  }

  reset(nowMs = Date.now()): void {
    for (const skill of ALL_SKILL_GROUPS) {
      this.skills[skill] = createInitialSkill(skill, nowMs)
    }
  }

  exportState(): Record<SkillGroupId, SkillMasteryState> {
    return structuredClone(this.skills)
  }

  importState(raw: unknown): boolean {
    if (!raw || typeof raw !== 'object') return false
    const data = raw as Partial<Record<SkillGroupId, SkillMasteryState>>
    for (const skill of ALL_SKILL_GROUPS) {
      const entry = data[skill]
      if (!entry || typeof entry.pMastery !== 'number') return false
    }
    this.skills = structuredClone(data as Record<SkillGroupId, SkillMasteryState>)
    return true
  }
}
