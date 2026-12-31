import { groups, buildPipHelpLines, resolvePipPath } from '../commands/registry'
import type { Lang } from '../host'
import type { PipExpressionId } from '../animation/expressions'
import { PipDialogue, type SpokenSequence, type VoiceOccasion } from '../autonomy/dialogue'
import type { Pip3DEmotionId } from '../autonomy/emotionEngine'
import type { FeelingEvent, Feelings } from '../feelings/feelingsModel'
import { DIRECT_ANSWER_TONE_TAIL, isPositiveTone, toneFor } from '../feelings/voice'
import { AdaptiveTeachingEngine, type TeachingActionId } from './adaptiveTutor'
import { formatBookAnswer } from '../library/bookReplies'
import { isPythonQuestion, shouldAnswerFromBooks } from '../library/bookRouting'
import { searchLoadedBooks } from '../library/libraryLoader'
import {
  analyzeAndCorrectCommand,
  extractMentionedCommand,
  isOutsideCommand,
  resolveIntentCommand,
  type CommandCorrectionResult,
  type IntentCommandLookup,
} from './errorCorrector'
import {
  classifyTutorIntent,
  getIntentModelLoadState,
  getIntentModelMetadata,
  type IntentPrediction,
} from './intentClassifier'
import { HOW_TO } from '../room/howToData'
import { findHowTo } from '../room/howToRouting'
import { getCommandKnowledge, type SkillGroupId } from './knowledgeBase'
import { ALL_SKILL_GROUPS, classifySkillFromCommand, PipKnowledgeTracer, type BktSnapshot } from './knowledgeTracing'
import { findLesson, INTERACTIVE_LESSONS, type InteractiveLesson } from './lessons'
import { pickReply, replyToQuestion, replyToSlip } from './replies'
import { TUTOR_STATE_TO_ANIMATION, type PipTutorAnimationState } from './tutorAnimations'
import type { PipAnimationId } from '../types'

export interface TutorResponse {
  /** PIP's own words among `lines`, for its speech bubble. */
  spoken?: string
  /** Face carried by a feeling-voiced small-talk sequence (e.g. happy on a forgiven apology). */
  spokenFace?: Pip3DEmotionId
  lines: { text: string; tone?: 'default' | 'muted' | 'sage' | 'sand' | 'amber' | 'error' }[]
  suggestedCommand: string | null
  /** Present when small-talk understanding recognised a `say:*` topic. */
  smallTalkTopic?: string
  tutorState: PipTutorAnimationState
  animation: PipAnimationId
  intentPrediction?: IntentPrediction
  teachingAction?: TeachingActionId
}

export interface SerializedTutorState {
  bkt: ReturnType<PipKnowledgeTracer['exportState']>
  teaching: ReturnType<AdaptiveTeachingEngine['exportState']>
  completedLessonIds: string[]
  activeLessonId: string | null
  tutorEnabled: boolean
  recentOutcomes: boolean[]
}

const SKILL_LABELS: Record<SkillGroupId, { en: string; vi: string }> = {
  basics: { en: 'Basics (help/about/clear)', vi: 'Cơ bản (help/about/clear)' },
  navigation: { en: 'Navigation (ls/rooms/cd/back)', vi: 'Điều hướng (ls/rooms/cd/back)' },
  rooms: { en: 'Room Access (joinroom/enterroom)', vi: 'Vào phòng 3D (joinroom/enterroom)' },
  system: { en: 'System Info (neofetch/history/lang)', vi: 'Hệ thống (neofetch/history/lang)' },
  pip_ml: { en: 'PIP & ML (pip commands)', vi: 'Trợ lý PIP & ML' },
  error_recovery: { en: 'Error Recovery', vi: 'Xử lý & sửa lỗi' },
}

/** How PIP takes small talk. */
export const SMALL_TALK_ANIMATION: Readonly<Record<string, PipAnimationId>> = {
  'say:greeting': 'greeting',
  'say:how_are_you': 'happy',
  'say:thanks': 'happy',
  'say:praise': 'dance',
  'say:insult': 'angry',
  'say:love': 'celebration',
  'say:goodbye': 'greeting',
  'say:sorry': 'head_tilt',
  'say:laugh': 'bounce',
  'say:cv': 'curious',
  'say:contact': 'happy',
  'say:room_sleep': 'yawn',
  'say:room_wake': 'greeting',
}

const SMALL_TALK_TO_ACTIVITY: Readonly<Record<string, FeelingEvent>> = {
  'say:greeting': 'say_greeting',
  'say:how_are_you': 'say_how_are_you',
  'say:thanks': 'say_thanks',
  'say:praise': 'say_praise',
  'say:insult': 'say_insult',
  'say:love': 'say_love',
  'say:goodbye': 'say_goodbye',
  'say:sorry': 'say_sorry',
  'say:laugh': 'say_laugh',
}

export function smallTalkToActivityKind(command: string | null | undefined): FeelingEvent | null {
  return command && Object.hasOwn(SMALL_TALK_TO_ACTIVITY, command) ? SMALL_TALK_TO_ACTIVITY[command] : null
}

const CHEERFUL_ANIMATIONS = new Set<PipAnimationId>(['happy', 'bounce', 'dance', 'celebration', 'jump'])

/** Keeps PIP's reply animation consistent with its current feeling (e.g. an insult never ends in a cheerful bounce). */
export function alignReplyAnimation(animation: PipAnimationId, feeling?: Pip3DEmotionId): PipAnimationId {
  if (!feeling) return animation
  if (feeling === 'sulky') {
    if (CHEERFUL_ANIMATIONS.has(animation) || animation === 'surprised' || animation === 'greeting') {
      return 'angry'
    }
    return animation
  }
  if (feeling === 'sad') {
    if (CHEERFUL_ANIMATIONS.has(animation) || animation === 'surprised') {
      return 'head_tilt'
    }
    return animation
  }
  if (feeling === 'sleepy') {
    if (CHEERFUL_ANIMATIONS.has(animation)) {
      return 'yawn'
    }
    return animation
  }
  if (feeling === 'shy') {
    if (animation === 'dance' || animation === 'celebration') {
      return 'peek'
    }
    return animation
  }
  return animation
}

export function replyExpressionForFeeling(feeling?: Pip3DEmotionId): PipExpressionId | null {
  switch (feeling) {
    case 'sulky':
      return 'annoyed'
    case 'sad':
      return 'bored'
    case 'sleepy':
      return 'sleepy'
    case 'shy':
      return 'embarrassed'
    case 'excited':
      return 'excited'
    case 'happy':
      return 'happy'
    default:
      return null
  }
}

const TONE_TAIL_GAP_MS = 90_000

/** The occasion a bit of small talk is, or null when the topic's own replies suit an upbeat PIP better. */
function smallTalkOccasion(topic: string, feelings: Feelings): VoiceOccasion | null {
  const upbeat = isPositiveTone(toneFor(feelings).tone)
  switch (topic) {
    case 'say:sorry':
      return 'apology'
    case 'say:praise':
      return 'praise'
    case 'say:greeting':
      return upbeat ? null : 'hello'
    case 'say:love':
      return upbeat ? null : 'praise'
    case 'say:how_are_you':
    case 'say:thanks':
    case 'say:laugh':
      return upbeat ? null : 'spontaneous'
    default:
      return null
  }
}

/** As much as reads at a glance in a bubble; PIP in the thing's own popup has the rest. */
const HOW_TO_STEPS = 3

/** How something in 01 / lab is used, when that is the question; null when it is not. */
function answerHowTo(query: string, lang: Lang): TutorResponse | null {
  const hit = findHowTo(query)
  const know = hit && HOW_TO[hit.object]
  if (!hit || !know) return null
  const at = lang === 'vi' ? 0 : 1
  const step = hit.step === null ? null : know.steps[hit.step]
  return {
    lines: step
      ? [{ text: step[at], tone: 'sand' }]
      : [{ text: know.what[at], tone: 'sand' }, ...know.steps.slice(0, HOW_TO_STEPS).map(say => ({ text: `• ${say[at]}` }))],
    spoken: (step ?? know.what)[at],
    // For whoever asks from the Terminal: that is where it is. PIP's app, in the room, leaves it out.
    suggestedCommand: 'join lab',
    tutorState: 'explaining',
    animation: TUTOR_STATE_TO_ANIMATION.explaining,
  }
}

/**
 * Phase 8: PIP Intelligent Terminal Tutor Engine.
 * Integrates:
 *   - Trained Browser TF-IDF Logistic Regression Intent Classifier
 *   - Damerau-Levenshtein Command Error Corrector (never auto-executes)
 *   - Bayesian Knowledge Tracing (BKT)
 *   - Adaptive LinUCB Teaching Engine
 *   - 9 Interactive Terminal Lessons
 */
export class PipTutorEngine {
  readonly bkt = new PipKnowledgeTracer()
  readonly teaching = new AdaptiveTeachingEngine()
  private readonly voiceDialogue = new PipDialogue()
  private lastTailAt = -Infinity
  private completedLessons = new Set<string>()
  private activeLessonId: string | null = null
  private tutorEnabled = true
  private recentOutcomes: boolean[] = []

  /** Picks a feeling-matched small-talk sequence, or null when the topic's own reply fits better. */
  voiceSmallTalk(
    topic: string,
    feelings: Feelings,
    lang: Lang,
    dialogue?: PipDialogue,
  ): (SpokenSequence & { mood: Pip3DEmotionId }) | null {
    const occasion = smallTalkOccasion(topic, feelings)
    if (!occasion) return null
    return (dialogue ?? this.voiceDialogue).speakVoice(occasion, feelings, lang)
  }

  /** A few words on how PIP feels after an answer, now and then: after every answer they would grate. */
  private withToneTail(text: string, feelings: Feelings | undefined, lang: Lang): string {
    const tail = feelings && DIRECT_ANSWER_TONE_TAIL[toneFor(feelings).tone]?.[lang]
    const now = Date.now()
    if (!tail || text.length + tail.length > 125 || now - this.lastTailAt < TONE_TAIL_GAP_MS) return text
    this.lastTailAt = now
    return text + tail
  }

  isTutorEnabled(): boolean {
    return this.tutorEnabled
  }

  setTutorEnabled(enabled: boolean): void {
    this.tutorEnabled = enabled
  }

  getActiveLesson(): InteractiveLesson | null {
    return this.activeLessonId ? findLesson(this.activeLessonId) : null
  }

  getCompletedLessonIds(): string[] {
    return Array.from(this.completedLessons)
  }

  private recentErrorRate(): number {
    if (this.recentOutcomes.length === 0) return 0
    const errs = this.recentOutcomes.filter(ok => !ok).length
    return errs / this.recentOutcomes.length
  }

  private independentRatio(): number {
    const snap = this.bkt.getSnapshot()
    let succ = 0
    let indep = 0
    for (const k of ALL_SKILL_GROUPS) {
      succ += snap.skills[k].successCount
      indep += snap.skills[k].independentSuccessCount
    }
    return succ > 0 ? indep / succ : 0.5
  }

  /**
   * Basic-mode answer while the intent model is unavailable: keyword matching and the rule-based
   * command corrector only. It never claims a question is out of scope, since nothing was classified.
   */
  private answerWithoutModel(
    query: string,
    lang: Lang,
    loadFailed: boolean,
    pred: IntentPrediction,
    mentioned: string | null,
  ): TutorResponse {
    const vi = lang === 'vi'
    const lines: TutorResponse['lines'] = [
      loadFailed
        ? {
            text: vi
              ? 'Không tải được mô hình của PIP, chắc mạng chập chờn. Tui trả lời kiểu cơ bản trước, lát hỏi lại tui thử tải tiếp nha.'
              : "Couldn't load PIP's model, the connection may be shaky. Basic answers for now; ask again and I'll retry.",
            tone: 'amber',
          }
        : {
            text: vi
              ? 'PIP đang tải mô hình… tui trả lời kiểu cơ bản trước nha.'
              : 'PIP is loading its model… answering in basic mode for now.',
            tone: 'muted',
          },
    ]

    // The corrector reads the first word as a command, so only trust it for short, command-like input.
    const correction = query.trim().split(/\s+/).length <= 3 ? analyzeAndCorrectCommand(query) : null
    const corrected =
      correction && correction.kind !== 'valid' && correction.kind !== 'unsupported' ? correction.suggestedCommand : null
    const target = mentioned ?? corrected

    if (!target) {
      lines.push({
        text: vi
          ? "  Câu này tui chưa hiểu kịp. Hỏi lại chút nữa, hoặc thử 'help', 'join lab' nha."
          : "  I can't make that one out in basic mode. Ask again in a moment, or try 'help' or 'join lab'.",
        tone: 'muted',
      })
      return {
        lines,
        suggestedCommand: null,
        tutorState: 'understanding',
        animation: TUTOR_STATE_TO_ANIMATION.understanding,
        intentPrediction: pred,
      }
    }

    if (!mentioned && correction) lines.push({ text: `  ${correction.reason[lang]}`, tone: 'amber' })
    const kb = getCommandKnowledge(target.split(' ')[0])
    if (kb) {
      lines.push({ text: `  ${vi ? 'mục đích' : 'purpose'}      ${kb.purpose[lang]}` })
      lines.push({ text: `  ${vi ? 'cú pháp' : 'syntax'}       ${kb.syntax}`, tone: 'sage' })
    }
    lines.push({
      text: vi
        ? `  gợi ý lệnh   ${target}  (nhập trực tiếp hoặc xác nhận trên thẻ PIP)`
        : `  suggested    ${target}  (type directly or confirm on PIP card)`,
      tone: 'sage',
    })
    return {
      lines,
      suggestedCommand: target,
      tutorState: 'explaining',
      animation: TUTOR_STATE_TO_ANIMATION.explaining,
      intentPrediction: pred,
    }
  }

  /** Formats lines, spoken bubble text and suggestion for a classified command/slip question (shared by ask & bare prompt). */
  private formatCommandLookupAnswer(
    pred: IntentPrediction,
    lookup: IntentCommandLookup,
    lang: Lang,
    teachingAction: TeachingActionId,
    feelings?: Feelings,
  ): Pick<TutorResponse, 'lines' | 'spoken' | 'suggestedCommand' | 'tutorState' | 'animation'> {
    if (lookup.pipGroup) {
      return {
        lines: buildPipHelpLines(lang, lookup.pipGroup),
        suggestedCommand: null,
        tutorState: 'explaining',
        animation: TUTOR_STATE_TO_ANIMATION.explaining,
      }
    }
    if (lookup.misspelled) {
      const reply = replyToSlip(lookup.misspelled)
      return {
        lines: [{ text: reply[lang], tone: 'sand' }],
        spoken: reply[lang],
        suggestedCommand: lookup.misspelled,
        tutorState: 'correcting',
        animation: TUTOR_STATE_TO_ANIMATION.correcting,
      }
    }

    // A question about a command gets a word from PIP and then the facts; any other gets PIP's answer, which names
    // the command, and an example where the teaching style asks for one.
    const { mentioned, targetCmd } = lookup
    const kb = targetCmd ? getCommandKnowledge(targetCmd.split(' ')[0]) : null
    const aboutCommand = pred.intent === 'command_explanation' || pred.intent === 'command_syntax'
    const reply = (aboutCommand && mentioned ? pickReply(pred.intent) : replyToQuestion(pred.intent, targetCmd)) ?? pickReply('help')!
    const leadText = aboutCommand ? reply[lang] : this.withToneTail(reply[lang], feelings, lang)
    const lines: TutorResponse['lines'] = [{ text: leadText, tone: 'sand' }]
    const showExample = teachingAction === 'show_example' || teachingAction === 'step_by_step'
    if (kb && aboutCommand && mentioned) {
      lines.push({ text: `  ${kb.command}: ${kb.purpose[lang]}` })
      if (pred.intent === 'command_syntax' || teachingAction === 'syntax_explain' || teachingAction === 'step_by_step') {
        lines.push({ text: `  ${lang === 'vi' ? 'cú pháp' : 'syntax'}   ${kb.syntax}`, tone: 'sage' })
      }
    }
    // PIP's own commands share one entry, whose examples say nothing about the one suggested.
    if (kb && kb.command !== 'pip' && (showExample || aboutCommand)) {
      lines.push({ text: `  ${lang === 'vi' ? 'ví dụ' : 'example'}   ${kb.examples.join('  |  ')}`, tone: 'muted' })
    }

    const tutorState: PipTutorAnimationState =
      pred.intent === 'command_explanation' || pred.intent === 'command_syntax'
        ? 'explaining'
        : pred.intent === 'beginner_tutorial'
          ? 'demonstrating'
          : 'understanding'

    return {
      lines,
      spoken: aboutCommand ? undefined : leadText,
      suggestedCommand: targetCmd,
      tutorState,
      animation: TUTOR_STATE_TO_ANIMATION[tutorState],
    }
  }

  /**
   * Answers natural-language Vietnamese/English questions via real browser ML inference.
   * When `feelings` is supplied, small talk follows PIP's voice tone and direct answers keep
   * all commands/information intact with at most a short tone tail.
   */
  ask(
    query: string,
    lang: Lang,
    interactionRate = 0.2,
    idleRatio = 0.1,
    feelings?: Feelings,
    onSmallTalk?: (topic: string) => Feelings | undefined,
  ): TutorResponse {
    // Read the load state before classifying: classifying starts (or retries) the lazy load.
    const loadState = getIntentModelLoadState()
    const pred = classifyTutorIntent(query)
    const bookResult = searchLoadedBooks(query)
    const mentioned = extractMentionedCommand(query)
    const group = groups.find(g => mentioned === 'pip ' + g.name)
    if (group) {
      return {
        lines: buildPipHelpLines(lang, group.name),
        suggestedCommand: null,
        tutorState: 'explaining',
        animation: TUTOR_STATE_TO_ANIMATION.explaining,
        intentPrediction: pred,
      }
    }
    // What it knows of the room it knows by heart: no model is asked.
    const howTo = answerHowTo(query, lang)
    if (howTo) return { ...howTo, intentPrediction: pred }
    if (!pred.modelReady) {
      if (bookResult?.hit && !mentioned && (!isOutsideCommand(query) || isPythonQuestion(query))) {
        const bookAnswer = formatBookAnswer(bookResult, lang, feelings)
        if (bookAnswer) return { ...bookAnswer, intentPrediction: pred }
      }
      return this.answerWithoutModel(query, lang, loadState === 'failed', pred, mentioned)
    }
    const correction = analyzeAndCorrectCommand(query)

    // One word that is nearly a command is a slip, whatever the model makes of it.
    const oneWordSlip = correction.kind === 'typo' && !/\s/.test(query.trim()) ? correction.suggestedCommand : null
    const lookup = resolveIntentCommand(query, pred, oneWordSlip)
    const { misspelled, targetCmd } = lookup

    const skill = targetCmd ? classifySkillFromCommand(targetCmd) : 'basics'
    const decision = this.teaching.selectAction({
      skillMastery: this.bkt.getSkillMastery(skill),
      overallMastery: this.bkt.getOverallMastery(),
      recentErrorRate: this.recentErrorRate(),
      interactionRate,
      idleRatio,
      isTutorialActive: this.activeLessonId ? 1 : 0,
      explicitHelpAsked: 1,
      independentRatio: this.independentRatio(),
    })

    if (shouldAnswerFromBooks(query, pred, lookup, bookResult, isOutsideCommand(query))) {
      const bookAnswer = formatBookAnswer(bookResult!, lang, feelings)
      if (bookAnswer) {
        return {
          ...bookAnswer,
          intentPrediction: pred,
          teachingAction: decision.action,
        }
      }
    }

    if (pred.intent === 'unknown_unsupported' && !misspelled) {
      const reply = pickReply(isOutsideCommand(query) ? 'miss:other_shell' : pred.rejected ? 'miss:unsure' : 'miss:off_topic')!
      return {
        lines: [{ text: reply[lang], tone: 'sand' }],
        spoken: reply[lang],
        suggestedCommand: null,
        tutorState: 'correcting',
        animation: TUTOR_STATE_TO_ANIMATION.correcting,
        intentPrediction: pred,
        teachingAction: decision.action,
      }
    }

    if (pred.intent === 'small_talk' && !misspelled) {
      const topic = pred.command ?? 'say:greeting'
      // Feel the small talk first so PIP speaks once from the post-event state rather than twice or from stale feelings.
      const nextFeelings = onSmallTalk ? onSmallTalk(topic) : feelings
      const seq = nextFeelings ? this.voiceSmallTalk(topic, nextFeelings, lang) : null
      const reply = seq?.lines[0] ?? pickReply(topic, 'say:greeting')![lang]
      return {
        lines: [{ text: reply, tone: 'sand' }],
        spoken: reply,
        ...(seq ? { spokenFace: seq.mood } : {}),
        suggestedCommand: null,
        smallTalkTopic: topic,
        tutorState: topic === 'say:insult' ? 'correcting' : 'encouraging',
        animation: SMALL_TALK_ANIMATION[topic] ?? TUTOR_STATE_TO_ANIMATION.encouraging,
        intentPrediction: pred,
        teachingAction: decision.action,
      }
    }

    return {
      ...this.formatCommandLookupAnswer(pred, lookup, lang, decision.action, feelings),
      intentPrediction: pred,
      teachingAction: decision.action,
    }
  }

  explain(cmdQuery: string, lang: Lang): TutorResponse {
    const query = cmdQuery.trim().toLowerCase().replace(/\s+/g, ' ')
    const clean = getCommandKnowledge(query)?.command ?? query.split(' ')[0]
    if (!clean) {
      return {
        lines: [
          {
            text:
              lang === 'vi'
                ? "cú pháp: 'pip explain <lệnh>' (ví dụ: pip explain joinroom, pip explain neofetch)"
                : "usage: 'pip explain <command>' (e.g. pip explain joinroom, pip explain neofetch)",
            tone: 'muted',
          },
        ],
        suggestedCommand: 'pip explain joinroom',
        tutorState: 'waiting',
        animation: TUTOR_STATE_TO_ANIMATION.waiting,
      }
    }

    const kb = getCommandKnowledge(clean)
    if (!kb) {
      const corr = analyzeAndCorrectCommand(clean)
      return {
        lines: [
          { text: corr.reason[lang], tone: 'amber' },
          ...(corr.suggestedCommand
            ? [
                {
                  text:
                    lang === 'vi'
                      ? `  thử: pip explain ${corr.suggestedCommand.split(' ')[0]}`
                      : `  try: pip explain ${corr.suggestedCommand.split(' ')[0]}`,
                  tone: 'muted' as const,
                },
              ]
            : []),
        ],
        suggestedCommand: corr.suggestedCommand,
        tutorState: 'correcting',
        animation: TUTOR_STATE_TO_ANIMATION.correcting,
      }
    }

    const lines: TutorResponse['lines'] = [
      { text: `${kb.command} — ${kb.purpose[lang]}`, tone: 'sand' },
      { text: `  ${lang === 'vi' ? 'cú pháp' : 'syntax'}       ${kb.syntax}`, tone: 'sage' },
      { text: `  ${lang === 'vi' ? 'ví dụ' : 'examples'}     ${kb.examples.join('  |  ')}` },
      { text: `  ${lang === 'vi' ? 'nhóm kỹ năng' : 'skill group'}  ${kb.skillGroup} (${kb.difficulty})` },
      { text: `  ${lang === 'vi' ? 'điều kiện' : 'precondition'} ${kb.preconditions[lang]}`, tone: 'muted' },
    ]
    if (kb.aliases.length > 0) {
      lines.push({ text: `  aliases      ${kb.aliases.join(', ')}`, tone: 'muted' })
    }
    for (const err of kb.commonErrors) {
      lines.push({
        text: `  ${lang === 'vi' ? 'lỗi hay gặp' : 'common error'} ${err.pattern} -> ${err.fix[lang]}`,
        tone: 'amber',
      })
    }

    return {
      lines,
      suggestedCommand: kb.examples[0] ?? kb.command,
      tutorState: 'explaining',
      animation: TUTOR_STATE_TO_ANIMATION.explaining,
    }
  }

  suggestNext(lang: Lang, markovCmd: string | null): TutorResponse {
    // Recommend the next uncompleted lesson or lowest-mastery skill command
    const snap = this.bkt.getSnapshot()
    let weakest: SkillGroupId = 'basics'
    let minP = Infinity
    for (const skill of ALL_SKILL_GROUPS) {
      if (snap.skills[skill].pMastery < minP) {
        minP = snap.skills[skill].pMastery
        weakest = skill
      }
    }

    const nextLesson = INTERACTIVE_LESSONS.find(l => !this.completedLessons.has(l.id))
    const skillCmdMap: Record<SkillGroupId, string> = {
      basics: 'help',
      navigation: 'rooms',
      rooms: 'enterroom',
      system: 'neofetch',
      pip_ml: 'pip status',
      error_recovery: 'pip explain joinroom',
    }
    const suggested = nextLesson ? nextLesson.example : markovCmd ?? skillCmdMap[weakest]
    const decision = this.teaching.selectAction({
      skillMastery: minP,
      overallMastery: snap.overallMastery,
      recentErrorRate: this.recentErrorRate(),
      interactionRate: 0.25,
      idleRatio: 0.2,
      isTutorialActive: this.activeLessonId ? 1 : 0,
      explicitHelpAsked: 1,
      independentRatio: this.independentRatio(),
    })

    return {
      lines: [
        {
          text: lang === 'vi' ? `Là tui thì tui gõ '${suggested}'. Thử coi!` : `If I were you I'd type '${suggested}'. Give it a go!`,
          tone: 'sand',
        },
        {
          text:
            lang === 'vi'
              ? `  kỹ năng yếu  ${SKILL_LABELS[weakest].vi} (P(mastery)=${Math.round(minP * 100)}%)`
              : `  focus skill  ${SKILL_LABELS[weakest].en} (P(mastery)=${Math.round(minP * 100)}%)`,
          tone: 'muted',
        },
      ],
      suggestedCommand: suggested,
      tutorState: 'demonstrating',
      animation: TUTOR_STATE_TO_ANIMATION.demonstrating,
      teachingAction: decision.action,
    }
  }

  openLesson(ref: string | undefined, lang: Lang): TutorResponse {
    if (!ref) {
      const lines: TutorResponse['lines'] = [
        {
          text:
            lang === 'vi'
              ? `Danh sách 9 bài học Terminal tương tác (${this.completedLessons.size}/9 hoàn thành):`
              : `Interactive Terminal Lessons (${this.completedLessons.size}/9 completed):`,
          tone: 'sand',
        },
        ...INTERACTIVE_LESSONS.map(l => {
          const done = this.completedLessons.has(l.id)
          const active = this.activeLessonId === l.id
          const mark = done ? '[✓]' : active ? '[>]' : '[ ]'
          return {
            text: `  ${mark} ${l.number}. ${l.title[lang]} (${l.id}) — ${l.example}`,
            tone: done ? ('sage' as const) : active ? ('amber' as const) : ('default' as const),
          }
        }),
        {
          text:
            lang === 'vi'
              ? "  nhập 'pip lesson <1-9>' để bắt đầu thực hành trực tiếp trên Terminal."
              : "  type 'pip lesson <1-9>' to start practicing directly in the Terminal.",
          tone: 'muted',
        },
      ]
      return {
        lines,
        suggestedCommand: `pip lesson ${Math.min(9, this.completedLessons.size + 1)}`,
        tutorState: 'demonstrating',
        animation: TUTOR_STATE_TO_ANIMATION.demonstrating,
      }
    }

    const lesson = findLesson(ref)
    if (!lesson) {
      return {
        lines: [
          {
            text:
              lang === 'vi'
                ? `không tìm thấy bài học '${ref}'. chọn từ 1 đến 9 hoặc chạy 'pip lesson'.`
                : `lesson '${ref}' not found. pick 1-9 or run 'pip lesson'.`,
            tone: 'error',
          },
        ],
        suggestedCommand: 'pip lesson',
        tutorState: 'correcting',
        animation: TUTOR_STATE_TO_ANIMATION.correcting,
      }
    }

    this.activeLessonId = lesson.id
    return {
      lines: [
        { text: `=== Lesson ${lesson.number}/9: ${lesson.title[lang]} ===`, tone: 'sand' },
        { text: `  ${lang === 'vi' ? 'mục tiêu' : 'objective'}    ${lesson.objective[lang]}` },
        { text: `  ${lang === 'vi' ? 'giải thích' : 'concept'}      ${lesson.explanation[lang]}` },
        { text: `  ${lang === 'vi' ? 'ví dụ' : 'example'}      ${lesson.example}`, tone: 'muted' },
        { text: `  ${lang === 'vi' ? 'nhiệm vụ' : 'task'}         ${lesson.task[lang]}`, tone: 'sage' },
      ],
      suggestedCommand: lesson.example,
      tutorState: 'explaining',
      animation: TUTOR_STATE_TO_ANIMATION.explaining,
    }
  }

  startPractice(lang: Lang): TutorResponse {
    const next = INTERACTIVE_LESSONS.find(l => !this.completedLessons.has(l.id)) ?? INTERACTIVE_LESSONS[0]
    return this.openLesson(String(next.number), lang)
  }

  formatProgress(lang: Lang): TutorResponse {
    const snap = this.bkt.getSnapshot()
    const teachStats = this.teaching.getStats()
    return {
      lines: [
        {
          text:
            lang === 'vi'
              ? `Tiến độ học Terminal (ước lượng BKT · không phải chứng chỉ):`
              : `Terminal Learning Progress (BKT estimate · not formal certification):`,
          tone: 'sand',
        },
        {
          text: `  ${lang === 'vi' ? 'trình độ ước lượng' : 'estimated level'}  ${snap.estimatedLevel} (mean P(L)=${Math.round(snap.overallMastery * 100)}%)`,
          tone: 'sage',
        },
        {
          text: `  ${lang === 'vi' ? 'bài học hoàn thành' : 'lessons completed'} ${this.completedLessons.size}/${INTERACTIVE_LESSONS.length}${this.activeLessonId ? ` · active: ${this.activeLessonId}` : ''}`,
        },
        {
          text: `  ${lang === 'vi' ? 'mẫu dạy thích ứng' : 'adaptive tutor'}   ${teachStats.sampleCount} updates · last style: ${teachStats.lastAction}`,
          tone: 'muted',
        },
      ],
      suggestedCommand: this.completedLessons.size < INTERACTIVE_LESSONS.length ? 'pip practice' : null,
      tutorState: 'encouraging',
      animation: TUTOR_STATE_TO_ANIMATION.encouraging,
    }
  }

  formatSkills(lang: Lang): TutorResponse {
    const snap = this.bkt.getSnapshot()
    return {
      lines: [
        {
          text:
            lang === 'vi'
              ? 'Mức độ thành thạo ước lượng theo nhóm kỹ năng (Bayesian Knowledge Tracing):'
              : 'Estimated Skill Mastery by Group (Bayesian Knowledge Tracing):',
          tone: 'sand',
        },
        ...ALL_SKILL_GROUPS.map(skill => {
          const s = snap.skills[skill]
          const pct = Math.round(s.pMastery * 100)
          const mastered = this.bkt.isSkillMastered(skill)
          const bar = '█'.repeat(Math.round(pct / 10)).padEnd(10, '░')
          return {
            text: `  ${skill.padEnd(15, ' ')} [${bar}] ${String(pct).padStart(3, ' ')}%  ok=${s.successCount} indep=${s.independentSuccessCount} err=${s.errorCount}${mastered ? ' ★' : ''}`,
            tone: mastered ? ('sage' as const) : ('default' as const),
          }
        }),
        {
          text:
            lang === 'vi'
              ? '  lưu ý: cần nhiều lần thực thi độc lập để đạt thành thạo (★); khi thành thạo PIP sẽ tự giảm gợi ý.'
              : '  note: repeated independent execution is required for mastery (★); PIP fades hints on mastered skills.',
          tone: 'muted',
        },
      ],
      suggestedCommand: null,
      tutorState: 'understanding',
      animation: TUTOR_STATE_TO_ANIMATION.understanding,
    }
  }

  /**
   * Called whenever a user executes a command in the Terminal.
   * Updates BKT skill tracing, checks active interactive lesson completion,
   * and diagnoses command errors (suggesting fixes without auto-executing).
   */
  observeTerminalExecution(
    rawInput: string,
    wasError: boolean,
    lang: Lang,
    feelings?: Feelings,
  ): {
    lessonCompleted: InteractiveLesson | null
    correction: CommandCorrectionResult | null
    feedbackLines: TutorResponse['lines']
    spoken?: string
    animation: PipAnimationId | null
  } {
    const trimmed = rawInput.trim()
    if (!trimmed) {
      return { lessonCompleted: null, correction: null, feedbackLines: [], animation: null }
    }

    const correction = wasError && this.tutorEnabled ? analyzeAndCorrectCommand(trimmed) : null
    // Someone talking to PIP at the prompt is not making a command error, so do not penalize learner mastery.
    const talkedToPip = Boolean(correction?.answeredQuestion || correction?.smallTalkTopic)

    if (!talkedToPip) {
      const skill = classifySkillFromCommand(trimmed)
      this.recentOutcomes.push(!wasError)
      if (this.recentOutcomes.length > 20) this.recentOutcomes.shift()

      // Update BKT mastery
      this.bkt.observe(skill, !wasError, false, Date.now())
    }

    // Check active interactive lesson completion
    const active = this.getActiveLesson()
    const tokens = trimmed.toLowerCase().split(/\s+/)
    const route = tokens[0] === 'pip' && resolvePipPath(tokens.slice(1))
    const lessonInput = route ? ['pip', route.command.action, ...tokens.slice(1 + route.length)].join(' ') : trimmed
    if (!wasError && active && active.verify(lessonInput)) {
      this.completedLessons.add(active.id)
      this.activeLessonId = null
      this.bkt.observe(active.skillGroup, true, false, Date.now())
      this.teaching.recordOutcome(0.9)
      return {
        lessonCompleted: active,
        correction: null,
        feedbackLines: [
          { text: `[ OK ] ${active.feedbackOnPass[lang]}`, tone: 'sage' },
          {
            text:
              lang === 'vi'
                ? `  tiến độ: ${this.completedLessons.size}/${INTERACTIVE_LESSONS.length} bài học · chạy 'pip practice' để tiếp tục.`
                : `  progress: ${this.completedLessons.size}/${INTERACTIVE_LESSONS.length} lessons · run 'pip practice' for the next one.`,
            tone: 'muted',
          },
        ],
        animation: TUTOR_STATE_TO_ANIMATION.celebrating,
      }
    }

    // If command failed, analyze error and provide non-auto-executing recovery hint
    if (correction && correction.kind !== 'valid') {
      if (correction.bookResult?.hit) {
        const answer = formatBookAnswer(correction.bookResult, lang, feelings)
        if (answer) {
          const [first, ...rest] = answer.lines
          const feedbackLines: TutorResponse['lines'] = first
            ? [{ text: `PIP: ${first.text}`, tone: 'amber' }, ...rest]
            : []
          return {
            lessonCompleted: null,
            correction: { ...correction, suggestedCommand: answer.suggestedCommand },
            feedbackLines,
            spoken: answer.spoken,
            animation: answer.animation,
          }
        }
      }
      if (correction.answeredQuestion && correction.intentPrediction) {
        const pred = correction.intentPrediction
        const lookup = resolveIntentCommand(trimmed, pred)
        const needsCommandLookup =
          Boolean(lookup.pipGroup) ||
          Boolean(lookup.misspelled) ||
          pred.intent === 'command_explanation' ||
          pred.intent === 'command_syntax' ||
          pred.intent === 'typo_correction'
        if (needsCommandLookup) {
          const skill = lookup.targetCmd ? classifySkillFromCommand(lookup.targetCmd) : 'basics'
          const decision = this.teaching.selectAction({
            skillMastery: this.bkt.getSkillMastery(skill),
            overallMastery: this.bkt.getOverallMastery(),
            recentErrorRate: this.recentErrorRate(),
            interactionRate: 0.2,
            idleRatio: 0.1,
            isTutorialActive: this.activeLessonId ? 1 : 0,
            explicitHelpAsked: 1,
            independentRatio: this.independentRatio(),
          })
          const answer = this.formatCommandLookupAnswer(pred, lookup, lang, decision.action)
          const [first, ...rest] = answer.lines
          const feedbackLines: TutorResponse['lines'] = first
            ? [{ text: `PIP: ${first.text}`, tone: 'amber' }, ...rest]
            : []
          return {
            lessonCompleted: null,
            correction: { ...correction, suggestedCommand: answer.suggestedCommand },
            feedbackLines,
            spoken: answer.spoken,
            animation: answer.animation,
          }
        }
      }
      const feedbackLines: TutorResponse['lines'] = [
        { text: `PIP: ${correction.reason[lang]}`, tone: 'amber' },
      ]
      return {
        lessonCompleted: null,
        correction,
        feedbackLines,
        spoken: correction.answeredQuestion ? correction.reason[lang] : undefined,
        animation: correction.answeredQuestion
          ? TUTOR_STATE_TO_ANIMATION.understanding
          : TUTOR_STATE_TO_ANIMATION.correcting,
      }
    }

    return { lessonCompleted: null, correction: null, feedbackLines: [], animation: null }
  }

  getModelMetadata() {
    return getIntentModelMetadata()
  }

  getBktSnapshot(): BktSnapshot {
    return this.bkt.getSnapshot()
  }

  reset(): void {
    this.bkt.reset()
    this.teaching.reset()
    this.completedLessons.clear()
    this.activeLessonId = null
    this.recentOutcomes = []
  }

  exportState(): SerializedTutorState {
    return {
      bkt: this.bkt.exportState(),
      teaching: this.teaching.exportState(),
      completedLessonIds: Array.from(this.completedLessons),
      activeLessonId: this.activeLessonId,
      tutorEnabled: this.tutorEnabled,
      recentOutcomes: [...this.recentOutcomes],
    }
  }

  importState(raw: unknown): boolean {
    if (!raw || typeof raw !== 'object') return false
    const data = raw as Partial<SerializedTutorState>
    if (data.bkt) this.bkt.importState(data.bkt)
    if (data.teaching) this.teaching.importState(data.teaching)
    if (Array.isArray(data.completedLessonIds)) {
      this.completedLessons = new Set(data.completedLessonIds)
    }
    this.activeLessonId = typeof data.activeLessonId === 'string' ? data.activeLessonId : null
    if (typeof data.tutorEnabled === 'boolean') this.tutorEnabled = data.tutorEnabled
    if (Array.isArray(data.recentOutcomes)) this.recentOutcomes = data.recentOutcomes.slice(-20)
    return true
  }
}
