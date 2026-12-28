import type { Lang } from '../../i18n'
import type { Pip3DEmotionId, PipMoodId } from './emotionEngine'
import type { Feelings } from '../feelings/feelingsModel'
import {
  apologyStageFor,
  faceForTone,
  isMixing,
  isPositiveTone,
  toneFor,
  type PipVoiceTone,
} from '../feelings/voice'
import type { Room01MemoryState } from './memory'
import { TOOL_REGISTRY } from '../../../../shared/tools.mjs'
import { INTERACTIVE_LIST } from '../../rooms/node_01/vision/interactions'
import {
  BATTERY_DIALOGUE,
  MOOD_DIALOGUE_BANK,
  POKE_STAGE_DIALOGUE,
  SITUATION_DIALOGUE_BANK,
  TEASE_DIALOGUE_BANK,
  type BatteryEventKind,
  type DialogueLine,
  type DialogueStyle,
  type PipSituationId,
  type PipTeaseEventId,
  type PokeStage,
} from './dialogueBank'
import { VOICE_LINE_BANK, type VoiceLine, type VoiceOccasion } from './voiceBank'

export type { BatteryEventKind, DialogueLine, DialogueStyle, PipSituationId, PipTeaseEventId, PokeStage } from './dialogueBank'
export { BATTERY_DIALOGUE, MOOD_DIALOGUE_BANK, POKE_STAGE_DIALOGUE, SITUATION_DIALOGUE_BANK, TEASE_DIALOGUE_BANK } from './dialogueBank'
export { VOICE_LINE_BANK, type ToneVoicePools, type VoiceCategory, type VoiceLine, type VoiceOccasion } from './voiceBank'

// Tool names come straight from the shared registry so PIP says exactly what the room's labels say;
// the lab stations aren't tools there, so they go by their object's name.
const WORKSPACE_NAMES: Record<string, { en: string; vi: string }> = Object.fromEntries([
  ...INTERACTIVE_LIST.map(meta => [meta.workspace, meta.name] as const),
  ...TOOL_REGISTRY.map(tool => [tool.id, tool.title] as const),
])

export function isLateNightHour(nowMs = Date.now()): boolean {
  const hour = new Date(nowMs).getHours()
  return hour >= 23 || hour < 5
}

/** Computes a comfortable reading duration (ms) proportional to the line length. */
export function computeBubbleDurationMs(text: string): number {
  const len = Math.max(1, text.trim().length)
  return Math.max(2600, Math.min(6800, 1500 + len * 54))
}

export interface SpeakContext {
  nowMs?: number
  recentErrors?: number
  isLateNight?: boolean
  allowChain?: boolean
  chainRoll?: number
  feelings?: Feelings
}

export interface SpokenSequence {
  lineId: string
  mood: PipMoodId | Pip3DEmotionId
  tone?: PipVoiceTone
  style: DialogueStyle
  lines: string[]
}

export function getWorkspaceDisplayName(workspaceId: string, lang: Lang): string {
  return WORKSPACE_NAMES[workspaceId]?.[lang] ?? workspaceId
}

/** Maps a workspace id to its tailored situational dialogue bank. */
export function workspaceToSituation(workspaceId: string): PipSituationId {
  switch (workspaceId) {
    case 'vision_workspace': return 'workspace_vision_workspace'
    case 'cv_library': return 'workspace_cv_library'
    case 'vehicle_vision': return 'workspace_vehicle_vision'
    case 'lighting_panel': return 'workspace_lighting_panel'
    case 'music_player': return 'workspace_music_player'
    case 'clock_panel': return 'workspace_clock_panel'
    case 'porsche_gallery': return 'workspace_porsche_gallery'
    case 'dev_terminal': return 'workspace_dev_terminal'
    case 'hidden_archive': return 'workspace_hidden_archive'
    default: return 'workspace_other'
  }
}

/**
 * Generates a grounded contextual observation line strictly from actual Room 01 memory.
 * Returns null when no real Room 01 observations exist (never fabricates memories).
 */
export function buildRoom01ContextualLine(room01: Room01MemoryState, lang: Lang): string | null {
  if (room01.totalObservations <= 0) return null
  const vi = lang === 'vi'

  const topWs = Object.entries(room01.workspaceVisits)
    .filter(([k]) => k !== 'dev_terminal')
    .sort((a, b) => b[1] - a[1])[0]
  if (topWs && topWs[1] >= 2) {
    const label = WORKSPACE_NAMES[topWs[0]]?.[lang] ?? topWs[0]
    return vi
      ? `Bạn ghé ${label} ${topWs[1]} lần rồi đó, mê chỗ đó nhất hả?`
      : `You’ve visited ${label} ${topWs[1]} times already—new favorite?`
  }

  const gestures = Object.entries(room01.gestureOutcomes).filter(([, g]) => g.completed > 0)
  if (gestures.length > 0) {
    const [gid, g] = gestures[0]
    return vi
      ? `Cử chỉ ${gid} vừa rồi mượt ghê (${g.completed} lần), tui chấm điểm cộng!`
      : `Clean ${gid} gesture tracking (${g.completed} completed)—extra credit!`
  }

  const topSeq = Object.entries(room01.transitionCounts).sort((a, b) => b[1] - a[1])[0]
  if (topSeq) {
    const [from, to] = topSeq[0].split('->')
    const fromLabel = WORKSPACE_NAMES[from]?.[lang] ?? from
    const toLabel = WORKSPACE_NAMES[to]?.[lang] ?? to
    return vi
      ? `Tui để ý bạn hay đi từ ${fromLabel} sang ${toLabel} lắm nha.`
      : `Noticed you love hopping from ${fromLabel} over to ${toLabel}.`
  }

  if (room01.preferences.lighting_preset === 'night') {
    return vi ? 'Ánh đèn đêm trong phòng dịu ghê, hợp ngồi chill đó.' : 'Night lighting suits this room nicely.'
  }
  if (room01.lastWorkspace && room01.lastWorkspace !== 'dev_terminal') {
    const label = WORKSPACE_NAMES[room01.lastWorkspace]?.[lang] ?? room01.lastWorkspace
    return vi ? `Vừa ngó ${label} xong hả? Có gì hay kể tui nghe với!` : `Just checked ${label}? Spill what you found!`
  }
  return null
}

// Legacy 2-line alternating topic pools (kept in cheeky "tui"/"bạn" voice for 2D Terminal quips & compatibility)
const lines = {
  typo: [['Khoan, để tui chỉ chỗ trượt phím này nè.', 'Wait, let me point out that tiny slip.'], ['Suýt chuẩn rồi đó, sửa nhẹ xíu thôi!', 'Almost had it—just a tiny tweak!']],
  repeat: [['Hừm… nhìn kỹ chỗ này với tui nhé.', 'Hmph… take a closer look here with me.'], ['Không sao, thử lại cùng tui một nhịp nữa nào.', 'No sweat—one more try, together.']],
  clear: [['Ơ kìa! Dọn sạch nhà của tui luôn hả!', 'Hey! You just swept my whole house!'], ['Tui vừa sắp gọn xong mà bạn xóa cái rụp!', 'I literally just tidied up in here!']],
  poke: [['Này! Tui đâu phải nút bấm stress đâu nha!', 'Hey! I’m not a stress button!'], ['Bắt được tui rồi đó, cho tui thở xíu coi!', 'You got me—give my pixels a breather!']],
  proud: [['Chuẩn không cần chỉnh! Khá lắm bạn ơi.', 'Spot on! Look at you go.'], ['Mượt ghê, tui chấm điểm cộng cho cú này!', 'Super clean—extra credit from me!']],
  lesson: [['Hừm… học trò của tui có khác, nét căng!', 'Hmph… that’s my student, crisp work!'], ['Bài này bạn xử đẹp quá trời luôn!', 'You totally nailed that lesson!']],
  help: [['Được rồi, tập trung với tui một xíu nha.', 'All right, lock in with me for a sec.'], ['Tui ở đây rồi, mình gỡ từng bước nhẹ nhàng thôi.', 'I’m right here—one easy step at a time.']],
  back: [['Cuối cùng cũng nhớ ra tui rồi hả? Chào nha!', 'Finally remembered me? Hey there!'], ['Tui có đợi đâu… mà về rồi là vui đó.', 'Wasn’t waiting or anything… glad you’re back.']],
  rest: [['Tui chợp mắt nạp pin chút nha.', 'Gonna recharge my pixels for a bit.'], ['Khẽ thôi nha… tui nghỉ xíu rồi ra liền.', 'Keep it down… quick power nap.']],
  idle: [['Tui lượn một vòng quanh đây cho đỡ cuồng chân nha.', 'Taking a little lap so my feet don’t rust.'], ['Để tui đi ngó nghiêng xem có gì mới không.', 'Time for a quick snoop around.']],
} as const

export const RECENT_HISTORY_LIMIT = 14
const ALL_STYLES: readonly DialogueStyle[] = ['brag', 'tease', 'sulky', 'blunt', 'nosy', 'care']

const SITUATION_MOOD: Record<PipSituationId, PipMoodId | Pip3DEmotionId> = {
  room_enter: 'happy',
  return_away: 'happy',
  workspace_vision_workspace: 'curious',
  workspace_cv_library: 'curious',
  workspace_vehicle_vision: 'curious',
  workspace_lighting_panel: 'curious',
  workspace_music_player: 'happy',
  workspace_clock_panel: 'curious',
  workspace_porsche_gallery: 'curious',
  workspace_dev_terminal: 'happy',
  workspace_hidden_archive: 'excited',
  workspace_other: 'curious',
  camera_start: 'excited',
  lighting_change: 'curious',
  music_play: 'excited',
  late_night: 'sleepy',
  long_idle: 'bored',
  cmd_error: 'curious',
  cmd_error_care: 'curious',
  cmd_streak: 'excited',
}

/** What one PipDialogue has said lately, kept across page loads so a new visit doesn't open on the same line. */
export interface DialogueHistory {
  recent: string[]
  cursor: number
}

export function dialogueHistoryStore(key: string) {
  return {
    load(): DialogueHistory | null {
      try {
        const raw = typeof window !== 'undefined' ? window.localStorage.getItem(key) : null
        const parsed = raw ? (JSON.parse(raw) as Partial<DialogueHistory>) : null
        if (!parsed || !Array.isArray(parsed.recent) || typeof parsed.cursor !== 'number') return null
        return { recent: parsed.recent.filter(id => typeof id === 'string'), cursor: parsed.cursor }
      } catch {
        return null
      }
    },
    save(history: DialogueHistory): void {
      try {
        if (typeof window !== 'undefined') window.localStorage.setItem(key, JSON.stringify(history))
      } catch {
        // Private mode: PIP just forgets what it said.
      }
    },
  }
}

export class PipDialogue {
  private counts = new Map<keyof typeof lines, number>()
  private recentIds: string[] = []
  private styleWeights: Record<DialogueStyle, number> = {
    brag: 1,
    tease: 1,
    sulky: 1,
    blunt: 1,
    nosy: 1,
    care: 1,
  }
  private lastStyle: DialogueStyle | null = null
  private lastMemory: { vi: string; en: string; atMs: number } | null = null
  private cursor = 0
  private readonly history: ReturnType<typeof dialogueHistoryStore> | null

  constructor(history: ReturnType<typeof dialogueHistoryStore> | null = null) {
    this.history = history
    const saved = history?.load()
    if (saved) {
      this.recentIds = saved.recent.slice(-RECENT_HISTORY_LIMIT)
      this.cursor = Math.abs(Math.trunc(saved.cursor)) % 10000
    }
  }

  next(topic: keyof typeof lines, lang: Lang) {
    const count = this.counts.get(topic) ?? 0
    this.counts.set(topic, count + 1)
    const pool = lines[topic]
    return pool[count % pool.length][lang === 'vi' ? 0 : 1]
  }

  /** Backward-compatible single-line mood picker using the full 32-line bank with anti-repetition. */
  nextForMood(mood: PipMoodId, lang: Lang, ctx?: SpeakContext): string {
    return this.speakMood(mood, lang, { ...ctx, allowChain: false }).lines[0]
  }

  /** Remembers a recent user/room event so chained banter can naturally refer back to it. */
  rememberEvent(label: { vi: string; en: string }, nowMs = Date.now()): void {
    this.lastMemory = { ...label, atMs: nowMs }
  }

  /**
   * Seeds dialogue preferences & short-term memory from persisted long-term memory
   * without erasing or mutating any saved data.
   */
  hydrateFromMemory(memory: {
    interactionPatterns?: { headPats?: number; pokeSpams?: number }
    voluntaryFeedback?: readonly { helpful: boolean }[]
    room01?: { lastWorkspace?: string | null }
  }, nowMs = Date.now()): void {
    const pats = memory.interactionPatterns?.headPats ?? 0
    const spams = memory.interactionPatterns?.pokeSpams ?? 0
    const fb = memory.voluntaryFeedback ?? []
    const pos = fb.filter(f => f.helpful).length
    const neg = fb.length - pos

    if (pats >= 3 || pos >= 2) {
      this.styleWeights.brag = Math.min(2.2, Number((this.styleWeights.brag + 0.18).toFixed(3)))
      this.styleWeights.tease = Math.min(2.2, Number((this.styleWeights.tease + 0.15).toFixed(3)))
    }
    if (neg >= 2 || spams >= 3) {
      this.styleWeights.care = Math.min(2.2, Number((this.styleWeights.care + 0.25).toFixed(3)))
      this.styleWeights.tease = Math.max(0.5, Number((this.styleWeights.tease - 0.15).toFixed(3)))
    }
    const lastWs = memory.room01?.lastWorkspace
    if (lastWs && lastWs !== 'dev_terminal') {
      this.lastMemory = {
        vi: `xem ${getWorkspaceDisplayName(lastWs, 'vi')}`,
        en: `checking ${getWorkspaceDisplayName(lastWs, 'en')}`,
        atMs: nowMs,
      }
    }
  }

  /** Adjusts preferred dialogue style based on positive/negative user feedback or pats. */
  recordPreferenceFeedback(positive: boolean): void {
    if (!this.lastStyle) return
    const cur = this.styleWeights[this.lastStyle]
    this.styleWeights[this.lastStyle] = Number(
      Math.max(0.35, Math.min(2.6, cur + (positive ? 0.25 : -0.22))).toFixed(3),
    )
  }

  getStyleWeights(): Record<DialogueStyle, number> {
    return { ...this.styleWeights }
  }

  getRecentIds(): readonly string[] {
    return [...this.recentIds]
  }

  /** Picks a line strictly from the feelings network's voice tone, matching face label and softening stage. */
  speakVoice(
    occasion: VoiceOccasion,
    feelings: Feelings | undefined,
    lang: Lang,
    ctx: SpeakContext = {},
  ): SpokenSequence {
    const now = ctx.nowMs ?? Date.now()
    const { tone } = feelings ? toneFor(feelings) : { tone: 'warm' as PipVoiceTone }
    let pool: readonly VoiceLine[] = VOICE_LINE_BANK[tone][occasion === 'hello' ? 'greeting' : occasion]
    if (occasion === 'hello') pool = pool.filter(item => !item.back)
    // A torn PIP names both sides, and must not call sadness a sulk.
    if (feelings && tone === 'mixed') pool = pool.filter(item => (item.about ?? []).every(em => isMixing(em, feelings)))

    let stage: ReturnType<typeof apologyStageFor> | null = null
    if (occasion === 'apology' && feelings) {
      stage = apologyStageFor(feelings)
      const staged = pool.filter(item => item.stage === stage)
      if (staged.length > 0) pool = staged
    }

    const chosen = this.pickFromPool(pool, false)
    // A forgiven apology lands warmly on the face instead of keeping the old pout.
    const face: Pip3DEmotionId = stage === 'fine' ? 'happy' : faceForTone(tone, feelings)
    return this.buildSequence(chosen, face, lang, now, ctx, tone)
  }

  speakSpontaneous(feelings: Feelings | undefined, lang: Lang, ctx: SpeakContext = {}): SpokenSequence {
    return this.speakVoice('spontaneous', feelings, lang, ctx)
  }

  speakPat(feelings: Feelings | undefined, lang: Lang, ctx: SpeakContext = {}): SpokenSequence {
    return this.speakVoice('pat', feelings, lang, { ...ctx, allowChain: false })
  }

  speakApology(feelings: Feelings | undefined, lang: Lang, ctx: SpeakContext = {}): SpokenSequence {
    return this.speakVoice('apology', feelings, lang, { ...ctx, allowChain: false })
  }

  speakPraise(feelings: Feelings | undefined, lang: Lang, ctx: SpeakContext = {}): SpokenSequence {
    return this.speakVoice('praise', feelings, lang, { ...ctx, allowChain: false })
  }

  speakGreeting(feelings: Feelings | undefined, lang: Lang, ctx: SpeakContext = {}): SpokenSequence {
    return this.speakVoice('greeting', feelings, lang, { ...ctx, allowChain: false })
  }

  speakMood(mood: PipMoodId, lang: Lang, ctx: SpeakContext = {}): SpokenSequence {
    if (ctx.feelings) {
      return this.speakSpontaneous(ctx.feelings, lang, ctx)
    }
    const now = ctx.nowMs ?? Date.now()
    const gentle = (ctx.recentErrors ?? 0) >= 2 || (ctx.isLateNight ?? isLateNightHour(now))
    const pool = MOOD_DIALOGUE_BANK[mood]
    const chosen = this.pickFromPool(pool, gentle)
    return this.buildSequence(chosen, mood, lang, now, ctx)
  }

  speakSituation(situation: PipSituationId, lang: Lang, ctx: SpeakContext = {}): SpokenSequence {
    if (ctx.feelings) {
      if (situation === 'return_away') return this.speakGreeting(ctx.feelings, lang, ctx)
      // An upbeat PIP keeps the room's own welcome lines below.
      if (situation === 'room_enter' && !isPositiveTone(toneFor(ctx.feelings).tone)) {
        return this.speakVoice('hello', ctx.feelings, lang, { ...ctx, allowChain: false })
      }
      if (situation === 'long_idle') {
        return this.speakSpontaneous(ctx.feelings, lang, ctx)
      }
    }
    const now = ctx.nowMs ?? Date.now()
    const effectiveSituation: PipSituationId =
      situation === 'cmd_error' && (ctx.recentErrors ?? 0) >= 2 ? 'cmd_error_care' : situation
    const gentle = (ctx.recentErrors ?? 0) >= 2 || (ctx.isLateNight ?? isLateNightHour(now))
    const pool = SITUATION_DIALOGUE_BANK[effectiveSituation]
    const chosen = this.pickFromPool(pool, gentle)
    return this.buildSequence(chosen, SITUATION_MOOD[effectiveSituation], lang, now, ctx)
  }

  speakPoke(stage: PokeStage, lang: Lang, ctx: SpeakContext = {}): SpokenSequence {
    const now = ctx.nowMs ?? Date.now()
    const pool = POKE_STAGE_DIALOGUE[stage]
    const chosen = this.pickFromPool(pool, false)
    const mood: Pip3DEmotionId = stage <= 2 ? 'happy' : 'sulky'
    return this.buildSequence(chosen, mood, lang, now, { ...ctx, allowChain: false })
  }

  speakBattery(kind: BatteryEventKind, lang: Lang, ctx: SpeakContext = {}): SpokenSequence {
    const now = ctx.nowMs ?? Date.now()
    const pool = BATTERY_DIALOGUE[kind]
    const chosen = this.pickFromPool(pool, false)
    const mood: Pip3DEmotionId = kind === 'full' ? 'happy' : kind === 'charging_grumble' ? 'sulky' : 'sleepy'
    return this.buildSequence(chosen, mood, lang, now, { ...ctx, allowChain: false })
  }

  speakTease(kind: PipTeaseEventId, lang: Lang, ctx: SpeakContext = {}): SpokenSequence {
    const now = ctx.nowMs ?? Date.now()
    const gentle = (ctx.recentErrors ?? 0) >= 2 || (ctx.isLateNight ?? isLateNightHour(now))
    const pool = TEASE_DIALOGUE_BANK[kind]
    const chosen = this.pickFromPool(pool, gentle)
    const mood: PipMoodId = kind === 'long_idle' ? 'bored' : kind === 'lights_off' ? 'curious' : 'happy'
    return this.buildSequence(chosen, mood, lang, now, { ...ctx, allowChain: false })
  }

  private pickFromPool<T extends { id: string; style: DialogueStyle }>(pool: readonly T[], gentle: boolean): T {
    let basePool: readonly T[] = pool
    if (gentle) {
      const gentleOnly = pool.filter(item => item.style === 'care' || item.style === 'blunt' || item.style === 'nosy')
      if (gentleOnly.length > 0) basePool = gentleOnly
    }
    let candidates = basePool.filter(item => !this.recentIds.includes(item.id))
    if (candidates.length === 0) {
      // Fall back to the least-recently-used line(s) in the pool so small pools cycle cleanly without early repeats.
      let oldestIdx = Infinity
      for (const item of basePool) {
        const idx = this.recentIds.lastIndexOf(item.id)
        if (idx < oldestIdx) oldestIdx = idx
      }
      candidates = basePool.filter(item => this.recentIds.lastIndexOf(item.id) === oldestIdx)
    }

    // Score each candidate by learned style preference + deterministic rotating tie-breaker
    let totalWeight = 0
    const weighted = candidates.map((item, idx) => {
      const base = this.styleWeights[item.style] ?? 1
      const careBoost = gentle && item.style === 'care' ? 1.8 : 1
      const w = base * careBoost
      totalWeight += w
      return { item, w, idx }
    })

    // Pick smoothly using cursor-derived fraction so selection is varied, deterministic in tests, and style-weighted
    this.cursor = (this.cursor + 1) % 10000
    const target = ((this.cursor * 0.61803398875) % 1) * totalWeight
    let acc = 0
    let picked = weighted[0].item
    for (const entry of weighted) {
      acc += entry.w
      if (target <= acc) {
        picked = entry.item
        break
      }
    }

    this.recentIds.push(picked.id)
    if (this.recentIds.length > RECENT_HISTORY_LIMIT) {
      this.recentIds.shift()
    }
    this.lastStyle = picked.style
    this.history?.save({ recent: this.recentIds, cursor: this.cursor })
    return picked
  }

  private buildSequence(
    chosen: DialogueLine | VoiceLine,
    mood: PipMoodId | Pip3DEmotionId,
    lang: Lang,
    nowMs: number,
    ctx: SpeakContext,
    tone?: PipVoiceTone,
  ): SpokenSequence {
    const out: string[] = [chosen[lang]]
    const allowChain = ctx.allowChain ?? false
    const roll = ctx.chainRoll ?? ((this.cursor * 0.38196601125) % 1)
    const followUp = 'followUp' in chosen ? chosen.followUp : undefined

    if (allowChain) {
      if (followUp && roll < 0.55) {
        out.push(followUp[lang])
        if (followUp.third && roll < 0.25) {
          out.push(followUp.third[lang])
        }
      } else if (
        (!tone || isPositiveTone(tone)) &&
        this.lastMemory &&
        nowMs - this.lastMemory.atMs < 90_000 &&
        roll < 0.30
      ) {
        out.push(
          lang === 'vi'
            ? `Nhắc mới nhớ, vụ ${this.lastMemory.vi} hồi nãy cũng hay phết đó.`
            : `Speaking of which, that ${this.lastMemory.en} earlier was pretty neat.`,
        )
      }
    }

    return {
      lineId: chosen.id,
      mood,
      ...(tone ? { tone } : {}),
      style: chosen.style,
      lines: out,
    }
  }

  resetPreferences(): void {
    for (const s of ALL_STYLES) this.styleWeights[s] = 1
    this.recentIds = []
    this.lastStyle = null
    this.lastMemory = null
  }
}
