import type { PipExpressionId } from '../animation/expressions'
import type { PipInternalState } from './internalState'
import type { PipLongTermMemoryState } from './memory'

export const PIP_MOOD_IDS = ['happy', 'bored', 'tired', 'curious'] as const
export type PipMoodId = (typeof PIP_MOOD_IDS)[number]

/** The six expressive 3D room emotions: happy (vui), sad (buồn), sulky (dỗi), excited (hào hứng), shy (ngượng), sleepy (buồn ngủ). */
export const PIP_3D_EMOTION_IDS = ['happy', 'sad', 'sulky', 'excited', 'shy', 'sleepy'] as const
export type Pip3DEmotionId = (typeof PIP_3D_EMOTION_IDS)[number]

export interface Pip3DEmotionState {
  emotion: Pip3DEmotionId
  reason: { vi: string; en: string }
  sinceMs: number
}

export type PipMoodScores = Record<PipMoodId, number>

export interface PipMoodState {
  mood: PipMoodId
  intensity: number
  scores: PipMoodScores
  reason: { vi: string; en: string }
  sinceMs: number
  /** Expressive 6-emotion state for 3D PIP (eyes, posture, speed, sound, and cause). */
  emotion3d?: Pip3DEmotionState
}

export type PipActivityKind =
  | 'tick'
  | 'click'
  | 'head_pat'
  | 'hover'
  | 'poke_spam'
  | 'command_ok'
  | 'command_err'
  | 'lesson_pass'
  | 'feedback_pos'
  | 'feedback_neg'
  | 'suggestion_accept'
  | 'suggestion_dismiss'
  | 'room_enter'
  | 'room_exit'
  | 'workspace_open'
  | 'workspace_close'
  | 'camera_start'
  | 'camera_stop'
  | 'gesture_ok'
  | 'lighting_night'
  | 'lighting_day'
  | 'mischief'
  | 'mischief_knock'
  | 'mischief_zap'
  | 'mischief_righted'
  | 'found_hiding'
  | 'prop_play'
  | 'music_play'
  | 'ignored'
  | 'pip_command'
  | 'hide_seek'
  | 'rest'
  | 'wake'

export interface PipActivitySignal {
  kind: PipActivityKind
  detail?: string
  durationMs?: number
  idleSec?: number
  nowMs?: number
}

export interface EmotionEvalContext {
  idleSec?: number
  isSleeping?: boolean
  nowMs?: number
  force?: boolean
}

const MIN_HOLD_MS = 6_000
const SWITCH_MARGIN = 0.08
const STRONG_SWITCH_MARGIN = 0.22
const WINDOW_MS = 180_000
const MAX_RECENT_EVENTS = 24

function clamp01(v: number): number {
  return Number(Math.max(0, Math.min(1, v)).toFixed(4))
}

export function moodToDefaultExpression(mood: PipMoodId, intensity = 0.5): PipExpressionId {
  switch (mood) {
    case 'happy':
      return intensity >= 0.78 ? 'excited' : 'happy'
    case 'bored':
      return 'bored'
    case 'tired':
      return 'sleepy'
    case 'curious':
    default:
      return 'curious'
  }
}

interface RecentActivityEntry {
  kind: PipActivityKind
  detail?: string
  atMs: number
}

/**
 * Derives PIP's 4-emotion state (happy, bored, tired, curious) from internal
 * disposition variables plus recent user activity momentum, with hysteresis so
 * mood transitions feel natural instead of flickering.
 */
export class PipEmotionEngine {
  private current: PipMoodState
  private recent: RecentActivityEntry[] = []
  private seenDetails = new Set<string>()
  private successStreak = 0
  private activeBurstCount = 0
  private nightLighting = false
  private cameraActive = false
  private sleeping = false
  private historyBias: PipMoodScores = { happy: 0, bored: 0, tired: 0, curious: 0 }
  private lastStrongReason: { mood: PipMoodId; vi: string; en: string; atMs: number } | null = null
  private current3d: Pip3DEmotionState
  private last3dTrigger: { emotion: Pip3DEmotionId; vi: string; en: string; atMs: number } | null = null

  constructor(nowMs = Date.now()) {
    this.current3d = {
      emotion: 'happy',
      reason: {
        vi: 'Tâm trạng vui vẻ, sẵn sàng chơi cùng bạn.',
        en: 'Feeling cheerful and ready to hang out.',
      },
      sinceMs: nowMs,
    }
    this.current = {
      mood: 'curious',
      intensity: 0.62,
      scores: { happy: 0.52, bored: 0.14, tired: 0.16, curious: 0.62 },
      reason: {
        vi: 'Đang quan sát xung quanh với tâm trạng tò mò.',
        en: 'Curiously observing the workspace.',
      },
      sinceMs: nowMs,
      emotion3d: { ...this.current3d, reason: { ...this.current3d.reason } },
    }
  }

  getState(): PipMoodState {
    return {
      ...this.current,
      scores: { ...this.current.scores },
      reason: { ...this.current.reason },
      emotion3d: { ...this.current3d, reason: { ...this.current3d.reason } },
    }
  }

  /**
   * Incorporates persisted long-term interaction history into PIP's emotional baseline
   * without overwriting or deleting any stored memory.
   */
  applyHistoryContext(memory: PipLongTermMemoryState, nowMs = Date.now()): PipMoodState {
    const p = memory.interactionPatterns
    const fb = memory.voluntaryFeedback
    const posFb = fb.filter(f => f.helpful).length
    const negFb = fb.length - posFb
    const positiveBond = Math.min(0.14, (p.headPats * 0.015) + (posFb * 0.02) + (memory.teachingHistory.length * 0.01))
    const pokeDrag = Math.min(0.12, p.pokeSpams * 0.02 + negFb * 0.025)
    const awayMs = memory.lastInteractionMs > 0 ? Math.max(0, nowMs - memory.lastInteractionMs) : 0
    const longAbsence = awayMs >= 180_000

    this.historyBias = {
      happy: Number(positiveBond.toFixed(4)),
      bored: Number((pokeDrag + (longAbsence ? 0.14 : 0)).toFixed(4)),
      tired: Number(Math.min(0.08, p.restRequests * 0.015).toFixed(4)),
      curious: Number(Math.min(0.10, (memory.room01.totalObservations > 0 ? 0.04 : 0) + (longAbsence ? 0.05 : 0)).toFixed(4)),
    }

    if (longAbsence) {
      this.setReason('bored', 'Bạn đi lâu mới quay lại, tui chờ hơi chán rồi đó.', 'You were away a while—got a bit bored waiting.', nowMs)
    } else if (positiveBond >= 0.08) {
      this.setReason('happy', 'Nhớ mấy lần bạn xoa đầu với khen tui nên mood đang tốt.', 'Remembering all those nice pats and feedback—feeling happy.', nowMs)
    }

    return this.evaluate(memory.internalState, { nowMs, force: longAbsence })
  }

  reset(nowMs = Date.now()): void {
    this.recent = []
    this.seenDetails.clear()
    this.successStreak = 0
    this.activeBurstCount = 0
    this.nightLighting = false
    this.cameraActive = false
    this.sleeping = false
    this.historyBias = { happy: 0, bored: 0, tired: 0, curious: 0 }
    this.lastStrongReason = null
    this.last3dTrigger = null
    this.current3d = {
      emotion: 'happy',
      reason: {
        vi: 'Vừa khởi động lại, tâm trạng tươi mới.',
        en: 'Freshly reset and feeling upbeat.',
      },
      sinceMs: nowMs,
    }
    this.current = {
      mood: 'curious',
      intensity: 0.62,
      scores: { happy: 0.52, bored: 0.14, tired: 0.16, curious: 0.62 },
      reason: {
        vi: 'Vừa khởi động lại, sẵn sàng khám phá.',
        en: 'Freshly reset and curious to explore.',
      },
      sinceMs: nowMs,
      emotion3d: { ...this.current3d, reason: { ...this.current3d.reason } },
    }
  }

  /**
   * Records a user or room activity, updates short-term novelty/repetition/streak
   * signals, and re-evaluates PIP's 4-emotion state.
   */
  recordActivity(signal: PipActivitySignal, internal: PipInternalState): PipMoodState {
    const now = signal.nowMs ?? Date.now()
    this.pruneWindow(now)

    let force = false
    if (signal.kind !== 'tick') {
      this.recent.push({ kind: signal.kind, detail: signal.detail, atMs: now })
      if (this.recent.length > MAX_RECENT_EVENTS) this.recent.shift()
      this.activeBurstCount = Math.min(20, this.activeBurstCount + 1)
    }

    switch (signal.kind) {
      case 'head_pat':
        force = true
        this.sleeping = false
        this.setReason('happy', 'Vừa được bạn xoa đầu nên thấy rất vui.', 'Feeling happy after a head pat.', now)
        this.set3dTrigger('happy', 'Được bạn vuốt ve nên tui vui lắm!', 'Happy because you patted me!', now)
        break
      case 'click':
        this.sleeping = false
        this.setReason('happy', 'Được bạn bấm tương tác nên thấy vui vẻ.', 'Cheered up by your click.', now)
        this.set3dTrigger('happy', 'Được bạn ghé tương tác nên tui vui liền.', 'Cheered up by your tap.', now)
        break
      case 'poke_spam':
        force = true
        this.sleeping = false
        this.setReason('bored', 'Bị chọc liên tục quá nên hơi quạu và dỗi rồi đó.', 'Poked way too much—getting grumpy and sulky.', now)
        this.set3dTrigger('sulky', 'Bị bấm chọc liên tục nên tui dỗi rồi đó!', 'Sulking because you kept poking me nonstop!', now)
        break
      case 'lesson_pass':
        force = true
        this.sleeping = false
        this.successStreak += 1
        this.setReason('happy', 'Bạn vừa hoàn thành bài học xuất sắc!', 'Happy seeing you finish a lesson!', now)
        this.set3dTrigger('excited', 'Bạn vượt qua bài học mượt quá, tui hào hứng ghê!', 'Excited seeing you crush that lesson!', now)
        break
      case 'feedback_pos':
        force = true
        this.sleeping = false
        this.setReason('happy', 'Nhận được phản hồi tốt từ bạn nên khoái lắm!', 'Cheered up by your positive feedback!', now)
        this.set3dTrigger('shy', 'Được bạn khen bất ngờ làm tui ngượng đỏ mặt luôn!', 'Blushing a little—thank you for the compliment!', now)
        break
      case 'feedback_neg':
        force = true
        this.sleeping = false
        this.successStreak = 0
        this.setReason('bored', 'Nhận góp ý chưa ổn nên tui hơi chùn xuống một chút.', 'Got negative feedback—feeling a bit down and sulky.', now)
        this.set3dTrigger('sulky', 'Bị chê nên tui hơi dỗi xíu…', 'Feeling a bit sulky after negative feedback…', now)
        break
      case 'pip_command':
        this.sleeping = false
        this.setReason('curious', 'Nghe bạn gọi lệnh PIP nên vểnh ăng-ten nghe liền.', 'Perk up—heard a PIP command in the Terminal.', now)
        break
      case 'hide_seek':
        force = true
        this.sleeping = false
        this.setReason('happy', 'Chơi trốn tìm là đúng tủ của tui luôn!', 'Hide-and-seek is totally my favorite game!', now)
        this.set3dTrigger('excited', 'Chơi trốn tìm là tui hào hứng hết nấc luôn!', 'Super excited for hide-and-seek!', now)
        break
      case 'found_hiding':
        force = true
        this.sleeping = false
        this.setReason('happy', 'Bị bạn phát hiện chỗ trốn nên hơi ngượng mà vui.', 'Caught in my hiding spot—bashful but happy.', now)
        this.set3dTrigger('shy', 'Á bị bạn bắt gặp lúc đang trốn, ngượng quá đi!', 'Caught while hiding—feeling shy and bashful!', now)
        break
      case 'music_play':
      case 'prop_play':
        force = true
        this.sleeping = false
        if (signal.detail === 'lamp') {
          this.setReason('tired', 'Đèn ấm quá làm tui buồn ngủ ríu mắt.', 'Cozy lamp glow is making me sleepy.', now)
          this.set3dTrigger('sleepy', 'Ngồi cạnh đèn ấm nên tui buồn ngủ quá…', 'Getting sleepy under the warm lamp…', now)
        } else {
          this.setReason('happy', 'Đang quậy đồ trong phòng cực hào hứng!', 'Excited playing around with the room gear!', now)
          this.set3dTrigger('excited', 'Có nhạc với đồ hay trong phòng, tui hào hứng quá trời!', 'Pumped up playing with the lab gear!', now)
        }
        break
      case 'ignored':
        force = true
        this.sleeping = false
        this.setReason('bored', 'Bị bạn lờ đi lâu quá nên tui thấy buồn.', 'Feeling sad after being ignored for a while.', now)
        this.set3dTrigger('sad', 'Bị bạn lờ đi lâu quá nên tui buồn thiu luôn…', 'Feeling sad because you ignored me for so long…', now)
        break
      case 'suggestion_accept':
        this.sleeping = false
        this.successStreak += 1
        this.setReason('happy', 'Vui vì gợi ý của tui có ích.', 'Happy that my suggestion helped.', now)
        break
      case 'command_ok':
        this.sleeping = false
        this.successStreak += 1
        if (this.successStreak >= 3) {
          this.setReason('happy', `Bạn vừa chạy đúng ${this.successStreak} lệnh liên tiếp.`, `Happy about your ${this.successStreak}-command streak.`, now)
        }
        break
      case 'command_err':
        this.sleeping = false
        this.successStreak = 0
        this.setReason('curious', 'Đang xem kỹ lỗi lệnh để giúp bạn.', 'Curious about the command error to help out.', now)
        break
      case 'camera_start':
        force = true
        this.sleeping = false
        this.cameraActive = true
        this.setReason('curious', 'Camera vừa bật, tui đang tò mò quan sát.', 'Camera started—curiously watching what happens.', now)
        this.set3dTrigger('excited', 'Camera bật lên rồi, tui hào hứng coi cử chỉ của bạn!', 'Camera is live—excited to watch your gestures!', now)
        break
      case 'camera_stop':
        this.cameraActive = false
        break
      case 'gesture_ok':
        this.sleeping = false
        this.setReason('happy', 'Cử chỉ vừa rồi mượt thật đấy!', 'Delighted by that clean gesture!', now)
        this.set3dTrigger('excited', 'Cử chỉ vừa rồi đỉnh quá, tui hào hứng hẳn lên!', 'Awesome gesture—getting super excited!', now)
        break
      case 'room_enter':
        force = true
        this.sleeping = false
        this.setReason('curious', 'Vừa vào phòng, nhiều thứ hay ho để ngắm.', 'Entered the room—curious to look around.', now)
        break
      case 'workspace_open': {
        this.sleeping = false
        const key = signal.detail ? `ws:${signal.detail}` : ''
        const isNovel = key !== '' && !this.seenDetails.has(key)
        if (key) this.seenDetails.add(key)
        if (isNovel) {
          force = true
          this.setReason('curious', `Tò mò với không gian mới (${signal.detail}).`, `Curious about the new workspace (${signal.detail}).`, now)
        }
        break
      }
      case 'workspace_close':
        if ((signal.durationMs ?? 0) >= 60_000) {
          this.setReason('tired', 'Làm việc một mạch khá lâu rồi, hơi thấm mệt.', 'Getting a bit tired after a long stretch.', now)
        }
        break
      case 'lighting_night':
        this.nightLighting = true
        break
      case 'lighting_day':
        this.nightLighting = false
        break
      case 'suggestion_dismiss':
        this.setReason('bored', 'Gợi ý bị bỏ qua nên hơi chán một chút.', 'Feeling a little bored after a dismissed hint.', now)
        this.set3dTrigger('sad', 'Gợi ý của tui bị bạn lờ đi rồi, hơi buồn xíu…', 'Feeling a bit sad my hint got ignored…', now)
        break
      case 'mischief_knock':
        force = true
        this.sleeping = false
        this.setReason('curious', 'Vừa gạt đồ xong, đang rón rén ngó xem bạn phản ứng sao.', 'Just knocked something over—peeking to see your reaction.', now)
        this.set3dTrigger('shy', 'Lỡ tay làm đổ đồ rồi, tui ngại quá đi mất!', 'Oops, knocked it over—feeling super sheepish!', now)
        break
      case 'mischief_zap':
        force = true
        this.sleeping = false
        this.setReason('tired', 'Vừa bị que đo máy hiện sóng giật tê người, hơi choáng.', 'Got zapped by the scope probe—feeling worn out.', now)
        this.set3dTrigger('sleepy', 'Bị giật điện hao hết sức, tui buồn ngủ muốn xỉu…', 'Zapped dry—feeling dizzy and sleepy…', now)
        break
      case 'mischief_righted':
        force = true
        this.sleeping = false
        this.setReason('happy', 'Bạn dựng đồ lại rồi, tui nhẹ nhõm và vui hẳn!', 'You stood it back up—relieved and happy!', now)
        this.set3dTrigger('happy', 'Bạn tha thứ dựng đồ lại rồi, tui vui quá trời!', 'You fixed it—relieved and happy!', now)
        break
      case 'mischief':
        this.setReason('tired', 'Vừa nghịch một vòng nên hơi tốn sức.', 'A bit worn out after lab antics.', now)
        break
      case 'rest':
        force = true
        this.sleeping = true
        this.setReason('tired', 'Đang nghỉ ngơi để nạp lại năng lượng.', 'Resting to recharge energy.', now)
        this.set3dTrigger('sleepy', 'Tới giờ nghỉ ngơi rồi, tui buồn ngủ díp mắt…', 'Time to rest—feeling super sleepy…', now)
        break
      case 'wake':
        force = true
        this.sleeping = false
        this.activeBurstCount = 0
        this.setReason('curious', 'Vừa tỉnh dậy, ngó xem bạn đang làm gì.', 'Just woke up and curious what you are up to.', now)
        break
      case 'tick':
        if ((signal.idleSec ?? 0) > 20) {
          this.activeBurstCount = Math.max(0, this.activeBurstCount - 1)
        }
        break
      default:
        break
    }

    return this.evaluate(internal, {
      idleSec: signal.idleSec ?? 0,
      isSleeping: this.sleeping || signal.kind === 'rest',
      nowMs: now,
      force,
    })
  }

  evaluate(internal: PipInternalState, ctx: EmotionEvalContext = {}): PipMoodState {
    const now = ctx.nowMs ?? Date.now()
    const idleSec = Math.max(0, ctx.idleSec ?? 0)
    const isSleeping = Boolean(ctx.isSleeping)
    this.pruneWindow(now)

    const { novelty, repetition } = this.computeWindowDynamics(now)
    const energy = internal.energy
    const boredom = internal.boredom

    // 1. Tired: driven primarily by low energy, sleeping/napping, zap shock, long active burst, and night lighting
    const zapBoost = this.hasRecentKind(now, ['mischief_zap'], 35_000) ? 0.36 : 0
    const tiredScore = clamp01(
      (1 - energy) * 0.92 +
        (isSleeping ? 0.65 : 0) +
        zapBoost +
        this.historyBias.tired +
        Math.min(0.14, this.activeBurstCount * 0.008) +
        (this.nightLighting && energy < 0.65 ? 0.08 : 0),
    )

    // 2. Bored: driven by boredom state, prolonged idle while still awake/energetic, poke spam, negative feedback, and repetition
    const idleBoredomBonus = !isSleeping && energy > 0.32 && idleSec >= 35
      ? Math.min(0.32, ((idleSec - 30) / 120) * 0.32)
      : 0
    const sulkyBoost = this.hasRecentKind(now, ['poke_spam', 'feedback_neg'], 30_000) ? 0.42 : 0
    const boredScore = clamp01(
      boredom * 0.82 +
        idleBoredomBonus +
        sulkyBoost +
        this.historyBias.bored +
        repetition * 0.22 -
        novelty * 0.24 -
        (isSleeping ? 0.45 : 0),
    )

    // 3. Curious: driven by curiosity + novelty/camera/attention/commands, damped when sleeping, exhausted, or very bored
    const curiousBoost = this.hasRecentKind(now, ['camera_start', 'pip_command', 'mischief_knock', 'wake'], 25_000) ? 0.14 : 0
    const curiousScore = clamp01(
      internal.curiosity * 0.54 +
        novelty * 0.26 +
        curiousBoost +
        this.historyBias.curious +
        (this.cameraActive ? 0.14 : 0) +
        internal.attention * 0.14 -
        (isSleeping ? 0.45 : 0) -
        (internal.anger > 0.3 ? 0.25 : 0) -
        (energy < 0.3 ? (0.3 - energy) * 0.8 : 0) -
        boredom * 0.22,
    )

    // 4. Happy: driven by playfulness, confidence, familiarity, positive streaks/pats/righted items, damped by anger/sleeping/fatigue/boredom
    const streakBonus = Math.min(0.18, this.successStreak * 0.05)
    const happyBoost = this.hasRecentKind(now, ['head_pat', 'lesson_pass', 'feedback_pos', 'gesture_ok', 'suggestion_accept', 'mischief_righted', 'hide_seek'], 45_000)
      ? 0.24
      : 0
    const happyScore = clamp01(
      internal.playfulness * 0.38 +
        internal.confidence * 0.24 +
        internal.familiarity * 0.14 +
        streakBonus +
        happyBoost +
        this.historyBias.happy -
        (isSleeping ? 0.45 : 0) -
        internal.anger * 0.55 -
        boredom * 0.28 -
        (1 - energy) * 0.32,
    )

    const scores: PipMoodScores = {
      happy: happyScore,
      bored: boredScore,
      tired: tiredScore,
      curious: curiousScore,
    }

    const ranked = (PIP_MOOD_IDS as readonly PipMoodId[])
      .map(id => ({ id, score: scores[id] }))
      .sort((a, b) => b.score - a.score)

    const top = ranked[0]
    const currentMood = this.current.mood
    const currentScore = scores[currentMood]
    const heldMs = now - this.current.sinceMs

    let nextMood = currentMood
    let sinceMs = this.current.sinceMs

    if (top.id !== currentMood) {
      const margin = top.score - currentScore
      const canSwitch =
        Boolean(ctx.force) ||
        margin >= STRONG_SWITCH_MARGIN ||
        (heldMs >= MIN_HOLD_MS && margin >= SWITCH_MARGIN)
      if (canSwitch) {
        nextMood = top.id
        sinceMs = now
      }
    }

    const reason = this.pickReason(nextMood, internal, idleSec, repetition, now)
    this.current3d = this.derive3dEmotion(nextMood, internal, idleSec, isSleeping, now)
    this.current = {
      mood: nextMood,
      intensity: scores[nextMood],
      scores,
      reason,
      sinceMs,
      emotion3d: { ...this.current3d, reason: { ...this.current3d.reason } },
    }
    return this.getState()
  }

  private set3dTrigger(emotion: Pip3DEmotionId, vi: string, en: string, atMs: number): void {
    this.last3dTrigger = { emotion, vi, en, atMs }
  }

  private derive3dEmotion(
    baseMood: PipMoodId,
    internal: PipInternalState,
    idleSec: number,
    isSleeping: boolean,
    nowMs: number,
  ): Pip3DEmotionState {
    // Explicit recent trigger takes precedence so every cause maps clearly to its 3D emotion.
    if (this.last3dTrigger && nowMs - this.last3dTrigger.atMs < 25_000) {
      const changed = this.last3dTrigger.emotion !== this.current3d.emotion
      return {
        emotion: this.last3dTrigger.emotion,
        reason: { vi: this.last3dTrigger.vi, en: this.last3dTrigger.en },
        sinceMs: changed ? nowMs : this.current3d.sinceMs,
      }
    }
    let next: Pip3DEmotionId
    let reason: { vi: string; en: string }
    if (isSleeping || internal.energy < 0.35 || baseMood === 'tired') {
      next = 'sleepy'
      reason = { vi: 'Pin hơi yếu nên tui thấy buồn ngủ ríu mắt…', en: 'Running low on energy—feeling sleepy…' }
    } else if (internal.anger > 0.35 || this.hasRecentKind(nowMs, ['poke_spam', 'feedback_neg'], 30_000)) {
      next = 'sulky'
      reason = { vi: 'Bị chọc hoài nên tui vẫn còn hơi dỗi đó.', en: 'Still feeling sulky from all those pokes.' }
    } else if (idleSec >= 35 || baseMood === 'bored') {
      next = 'sad'
      reason = { vi: 'Bị bạn lờ đi lâu quá nên tui thấy buồn xíu…', en: 'Feeling a bit sad after being ignored…' }
    } else if (this.hasRecentKind(nowMs, ['found_hiding', 'mischief_knock'], 30_000)) {
      next = 'shy'
      reason = { vi: 'Hơi ngại ngùng khi bị bạn chú ý quá gần.', en: 'Feeling a bit shy under the spotlight.' }
    } else if (
      this.cameraActive ||
      this.successStreak >= 3 ||
      this.hasRecentKind(nowMs, ['music_play', 'prop_play', 'lesson_pass', 'gesture_ok', 'hide_seek'], 40_000) ||
      (baseMood === 'curious' && internal.playfulness > 0.78)
    ) {
      next = 'excited'
      reason = { vi: 'Nhiều thứ thú vị quanh đây làm tui hào hứng quá!', en: 'Lots of cool things happening—feeling excited!' }
    } else {
      next = 'happy'
      reason = { vi: 'Ở cạnh bạn trong phòng lab làm tui thấy vui.', en: 'Feeling happy hanging out with you in the lab.' }
    }
    return {
      emotion: next,
      reason,
      sinceMs: next === this.current3d.emotion ? this.current3d.sinceMs : nowMs,
    }
  }

  private setReason(mood: PipMoodId, vi: string, en: string, atMs: number): void {
    this.lastStrongReason = { mood, vi, en, atMs }
  }

  private pruneWindow(nowMs: number): void {
    const cutoff = nowMs - WINDOW_MS
    while (this.recent.length > 0 && this.recent[0].atMs < cutoff) {
      this.recent.shift()
    }
  }

  private hasRecentKind(nowMs: number, kinds: readonly PipActivityKind[], maxAgeMs: number): boolean {
    const cutoff = nowMs - maxAgeMs
    return this.recent.some(e => e.atMs >= cutoff && kinds.includes(e.kind))
  }

  private computeWindowDynamics(nowMs: number): { novelty: number; repetition: number } {
    const recentCutoff = nowMs - 60_000
    const slice = this.recent.filter(e => e.atMs >= recentCutoff)
    if (slice.length === 0) return { novelty: 0, repetition: 0 }

    let novelHits = 0
    const counts = new Map<string, number>()
    for (const entry of slice) {
      if (entry.kind === 'camera_start' || entry.kind === 'room_enter' || entry.kind === 'workspace_open' || entry.kind === 'gesture_ok' || entry.kind === 'hover') {
        novelHits += 1
      }
      const key = `${entry.kind}:${entry.detail ?? ''}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }

    const maxRepeat = Math.max(0, ...counts.values())
    const repetition = maxRepeat >= 3 ? Math.min(1, (maxRepeat - 2) * 0.35) : 0
    const novelty = Math.min(1, novelHits * 0.28)
    return { novelty, repetition }
  }

  private pickReason(
    mood: PipMoodId,
    internal: PipInternalState,
    idleSec: number,
    repetition: number,
    nowMs: number,
  ): { vi: string; en: string } {
    if (this.lastStrongReason && this.lastStrongReason.mood === mood && nowMs - this.lastStrongReason.atMs < 40_000) {
      return { vi: this.lastStrongReason.vi, en: this.lastStrongReason.en }
    }
    switch (mood) {
      case 'tired':
        return internal.energy < 0.4
          ? {
              vi: 'Năng lượng còn thấp, cần nghỉ một chút.',
              en: 'Energy is low, could use a rest.',
            }
          : {
              vi: 'Hoạt động liên tục nãy giờ nên hơi buồn ngủ.',
              en: 'Feeling a bit drowsy after continuous activity.',
            }
      case 'bored':
        if (repetition >= 0.35) {
          return {
            vi: 'Lặp lại cùng một thao tác nhiều lần nên hơi chán.',
            en: 'A bit bored from repeating the same action.',
          }
        }
        return {
          vi: idleSec >= 35
            ? `Phòng yên ắng suốt ${Math.round(idleSec)} giây rồi, hơi chán.`
            : 'Chưa có gì mới để nghịch nên thấy hơi chán.',
          en: idleSec >= 35
            ? `It has been quiet for ${Math.round(idleSec)}s—getting bored.`
            : 'Nothing new happening, feeling a bit bored.',
        }
      case 'happy':
        return {
          vi: 'Tâm trạng đang vui vẻ và tràn đầy hứng khởi.',
          en: 'Feeling upbeat and happy right now.',
        }
      case 'curious':
      default:
        return this.cameraActive
          ? {
              vi: 'Đang tò mò theo dõi camera và cử chỉ của bạn.',
              en: 'Curiously watching the camera and your gestures.',
            }
          : {
              vi: 'Đang tò mò quan sát xem bạn sắp làm gì tiếp theo.',
              en: 'Curious to see what you will try next.',
            }
    }
  }
}
