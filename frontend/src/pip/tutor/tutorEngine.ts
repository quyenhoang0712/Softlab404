import { groups, buildPipHelpLines } from '../commands/registry'
import type { Lang } from '../host'
import type { PipExpressionId } from '../animation/expressions'
import { PipDialogue, type SpokenSequence, type VoiceOccasion } from '../autonomy/dialogue'
import type { Pip3DEmotionId, PipActivityKind } from '../autonomy/emotionEngine'
import type { Feelings } from '../feelings/feelingsModel'
import { DIRECT_ANSWER_TONE_TAIL, isPositiveTone, toneFor } from '../feelings/voice'
import { AdaptiveTeachingEngine, type TeachingActionId } from './adaptiveTutor'
import { foldVietnamese } from '../library/textFold'
import { formatBookAnswer } from '../library/bookReplies'
import { isPythonQuestion, isSurelyOffTopic, shouldAnswerFromBooks } from '../library/bookRouting'
import { findLoadedLesson, searchLoadedBooks } from '../library/libraryLoader'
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
import type { HowToHit } from '../room/howTo'
import { HOW_TO } from '../room/howToData'
import { findHowTo } from '../room/howToRouting'
import { answerFromNotes } from '../notes/noteAnswer'
import { parseNoteQuestion } from '../notes/noteQuestion'
import { getCommandKnowledge, type SkillGroupId } from './knowledgeBase'
import { ALL_SKILL_GROUPS, classifySkillFromCommand, PipKnowledgeTracer, type BktSnapshot } from './knowledgeTracing'
import { commandMeaning, guessMeanings, lessonMeaning, readMeaning, thingMeaning } from './meanings'
import { completeCommand, requestedCommand } from './pipRequests'
import { pickReply, replyToQuestion, replyToSlip } from './replies'
import { TaughtQuestions, type Taught } from './taughtQuestions'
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
  /** What the question was taken to be about (meanings.ts); null when PIP had no idea, undefined when there is nothing to put right. */
  meaning?: string | null
  /** The passage of a book it was read from. */
  passage?: string
}

/** A question, and what PIP took it for (meanings.ts); null when it had no idea. */
export interface Asked {
  question: string
  meaning: string | null
  passage?: string
}

export interface SerializedTutorState {
  bkt: ReturnType<PipKnowledgeTracer['exportState']>
  teaching: ReturnType<AdaptiveTeachingEngine['exportState']>
  tutorEnabled: boolean
  recentOutcomes: boolean[]
  /** Missing in what was saved before PIP could be taught. */
  taught?: readonly Taught[]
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
  'say:games': 'bounce',
  'say:cv': 'curious',
  'say:contact': 'happy',
  'say:room_sleep': 'yawn',
  'say:room_wake': 'greeting',
}

const SMALL_TALK_TO_ACTIVITY: Readonly<Record<string, PipActivityKind>> = {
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

export function smallTalkToActivityKind(command: string | null | undefined): PipActivityKind | null {
  return command && Object.hasOwn(SMALL_TALK_TO_ACTIVITY, command) ? SMALL_TALK_TO_ACTIVITY[command] : null
}

/** Small talk that tells something; the rest is only talk. */
const TELLING = new Set(['say:games', 'say:cv', 'say:contact', 'say:room_sleep', 'say:room_wake'])

/** Whether what was taken for small talk may have been a real question: 'làm sao cho web hết ồn' is, 'PIP ơi' is not. */
const mayBeMisheard = (topic: string, query: string) => TELLING.has(topic)
  || (topic !== 'say:how_are_you' && query.trim().split(/\s+/).length >= 4 && /\b(?:gi|sao|dau|nao|may|how|what|where|which|who|why)\b/.test(foldVietnamese(query)))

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

/** How something in 01 / lab is used: all of it, or one step. */
function answerHowTo(hit: HowToHit, lang: Lang): TutorResponse | null {
  const know = HOW_TO[hit.object]
  if (!know) return null
  const at = lang === 'vi' ? 0 : 1
  const step = hit.step === null ? null : know.steps[hit.step]
  return {
    meaning: thingMeaning(hit.object, hit.step),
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
 */
export class PipTutorEngine {
  readonly bkt = new PipKnowledgeTracer()
  readonly teaching = new AdaptiveTeachingEngine()
  readonly taught = new TaughtQuestions()
  /** The last question and what PIP took it for, for whoever asked to say whether that is it; null when there is nothing to say. */
  asked: Asked | null = null
  private readonly voiceDialogue = new PipDialogue()
  private lastTailAt = -Infinity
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
    query: string,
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
      suggestedCommand: targetCmd && completeCommand(targetCmd, query),
      tutorState,
      animation: TUTOR_STATE_TO_ANIMATION[tutorState],
    }
  }

  /**
   * Answers a question: as PIP was taught to, when it was taught this one or one like it, or else as it works it out itself.
   * Arguments as in `workOut`.
   */
  ask(query: string, lang: Lang, interactionRate?: number, idleRatio?: number, feelings?: Feelings, onSmallTalk?: (topic: string) => Feelings | undefined, now = new Date()): TutorResponse {
    const known = this.taught.recall(query)
    this.asked = { question: query, meaning: known?.taught.meaning ?? null }
    if (known?.taught.meaning) {
      // A question that is only like the one taught, and names something in the room or their notes itself, is about that.
      const howTo = known.same ? null : findHowTo(query)
      const ownNotes = !known.same && parseNoteQuestion(query, now) !== null
      if (!ownNotes && (!howTo || thingMeaning(howTo.object, howTo.step) === known.taught.not)) {
        const answer = this.answerMeaning(known.taught.meaning, query, lang, feelings)
        if (answer) this.asked.passage = answer.passage
        if (answer) return { ...answer, lines: [{ text: pickReply('taught:recall')![lang], tone: 'muted' }, ...answer.lines] }
      }
    }
    const answer = this.workOut(query, lang, now, interactionRate, idleRatio, feelings, onSmallTalk)
    // Told before that this is not it, and not what it is: PIP does not say the same again.
    const wrongAgain = known?.same && !known.taught.meaning && answer.meaning && answer.meaning === known.taught.not
    const given = wrongAgain ? { ...this.miss('miss:unsure', lang), intentPrediction: answer.intentPrediction } : answer
    this.asked = given.meaning === undefined ? null : { question: query, meaning: given.meaning, ...(given.passage && { passage: given.passage }) }
    if (given.meaning === null) this.taught.noteMissed(query)
    return given
  }

  /** What PIP is plainly asked to do; null for a question, and for what the visitor taught it to take otherwise. */
  requestIn(message: string): string | null {
    return this.taught.recall(message) ? null : requestedCommand(message, classifyTutorIntent(message))
  }

  /** The answer about one thing, lesson or command; null when it is not there (the books are still loading, say). */
  answerMeaning(meaning: string, query: string, lang: Lang, feelings?: Feelings): TutorResponse | null {
    const about = readMeaning(meaning)
    if (about?.kind === 'thing') return answerHowTo(about, lang)
    if (about?.kind === 'lesson') {
      const found = findLoadedLesson(about.book, about.day, query)
      const answer = found && formatBookAnswer(found, lang, feelings)
      return answer && { ...answer, meaning }
    }
    if (about?.kind !== 'command') return null
    const text = pickReply(about.command)![lang]
    return {
      lines: [{ text, tone: 'sand' }], spoken: text, suggestedCommand: about.command, meaning,
      tutorState: 'explaining', animation: TUTOR_STATE_TO_ANIMATION.explaining,
    }
  }

  /**
   * More about what was just answered: another part of the lesson, or the rest of the steps. `told` holds the passages already
   * read out, and takes the one chosen. Null when there is no more.
   */
  tellMore(meaning: string, question: string, told: Set<string>, lang: Lang): TutorResponse | null {
    const about = readMeaning(meaning)
    if (about?.kind === 'lesson') {
      const found = findLoadedLesson(about.book, about.day, question, told)
      const answer = found?.hit && formatBookAnswer(found, lang)
      if (!answer) return null
      told.add(found.hit!.passage.id)
      return { ...answer, meaning, lines: [{ text: pickReply('book:more')![lang], tone: 'sand' }, ...answer.lines.slice(1)] }
    }
    if (about?.kind !== 'thing' || about.step !== null || told.has(meaning)) return null
    const rest = HOW_TO[about.object]?.steps.slice(HOW_TO_STEPS) ?? []
    if (rest.length === 0) return null
    told.add(meaning)
    return {
      meaning, lines: rest.map(step => ({ text: `• ${step[lang === 'vi' ? 0 : 1]}` })), suggestedCommand: null,
      tutorState: 'explaining', animation: TUTOR_STATE_TO_ANIMATION.explaining,
    }
  }

  /** What else `question` may be about, for PIP to ask; `not`: what it was wrongly taken for. */
  guess(question: string, not: string | null): string[] {
    return guessMeanings(question, not, this.taught.list())
  }

  private miss(why: 'miss:other_shell' | 'miss:unsure' | 'miss:off_topic', lang: Lang): TutorResponse {
    const text = pickReply(why)![lang]
    return {
      lines: [{ text, tone: 'sand' }], spoken: text, suggestedCommand: null, meaning: null,
      tutorState: 'correcting', animation: TUTOR_STATE_TO_ANIMATION.correcting,
    }
  }

  /**
   * Answers natural-language Vietnamese/English questions via real browser ML inference.
   * When `feelings` is supplied, small talk follows PIP's voice tone and direct answers keep
   * all commands/information intact with at most a short tone tail.
   */
  private workOut(
    query: string,
    lang: Lang,
    now: Date,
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
    // Something PIP can do, by what the model learned: 'mở sách python' is not a question for the how-to or the books.
    const wish = requestedCommand(query, pred)
    if (wish) {
      const reply = this.withToneTail(pickReply(pred.command!)![lang], feelings, lang)
      return {
        lines: [{ text: reply, tone: 'sand' }],
        spoken: reply,
        suggestedCommand: wish,
        meaning: commandMeaning(pred.command),
        tutorState: 'understanding',
        animation: TUTOR_STATE_TO_ANIMATION.understanding,
        intentPrediction: pred,
      }
    }
    // Their own notebook first: the how-to of the notebook would take these for its own.
    const fromNotes = answerFromNotes(query, lang, now)
    if (fromNotes) return { ...fromNotes, intentPrediction: pred }
    // What it knows of the room it knows by heart: no model is asked.
    const about = findHowTo(query)
    const howTo = about && answerHowTo(about, lang)
    if (howTo) return { ...howTo, intentPrediction: pred }
    if (!pred.modelReady) {
      if (bookResult?.hit && !mentioned && (!isOutsideCommand(query) || isPythonQuestion(query))) {
        const bookAnswer = formatBookAnswer(bookResult, lang, feelings)
        if (bookAnswer) return { ...bookAnswer, meaning: lessonMeaning(bookResult.hit.passage.bookId, bookResult.hit.passage.day), intentPrediction: pred }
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
      explicitHelpAsked: 1,
      independentRatio: this.independentRatio(),
    })

    if (shouldAnswerFromBooks(query, pred, lookup, bookResult, isOutsideCommand(query))) {
      const bookAnswer = formatBookAnswer(bookResult!, lang, feelings)
      if (bookAnswer) {
        return {
          ...bookAnswer,
          meaning: lessonMeaning(bookResult!.hit!.passage.bookId, bookResult!.hit!.passage.day),
          intentPrediction: pred,
          teachingAction: decision.action,
        }
      }
    }

    if (pred.intent === 'unknown_unsupported' && !misspelled) {
      const why = isOutsideCommand(query) ? 'miss:other_shell' : pred.rejected ? 'miss:unsure' : 'miss:off_topic'
      return {
        ...this.miss(why, lang),
        // The weather and the like: PIP does not know, and has nothing of its own to offer instead.
        ...(why === 'miss:off_topic' && isSurelyOffTopic(pred) && { meaning: undefined }),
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
        meaning: mayBeMisheard(topic, query) ? topic : undefined,
        tutorState: topic === 'say:insult' ? 'correcting' : 'encouraging',
        animation: SMALL_TALK_ANIMATION[topic] ?? TUTOR_STATE_TO_ANIMATION.encouraging,
        intentPrediction: pred,
        teachingAction: decision.action,
      }
    }

    return {
      ...this.formatCommandLookupAnswer(pred, lookup, query, lang, decision.action, feelings),
      meaning: misspelled || lookup.pipGroup ? undefined : commandMeaning(targetCmd),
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
    // What usually comes next, or else a command of the skill known least
    const snap = this.bkt.getSnapshot()
    let weakest: SkillGroupId = 'basics'
    let minP = Infinity
    for (const skill of ALL_SKILL_GROUPS) {
      if (snap.skills[skill].pMastery < minP) {
        minP = snap.skills[skill].pMastery
        weakest = skill
      }
    }

    const skillCmdMap: Record<SkillGroupId, string> = {
      basics: 'help',
      navigation: 'rooms',
      rooms: 'enterroom',
      system: 'neofetch',
      pip_ml: 'pip help',
      error_recovery: 'pip explain joinroom',
    }
    const suggested = markovCmd ?? skillCmdMap[weakest]
    const decision = this.teaching.selectAction({
      skillMastery: minP,
      overallMastery: snap.overallMastery,
      recentErrorRate: this.recentErrorRate(),
      interactionRate: 0.25,
      idleRatio: 0.2,
      explicitHelpAsked: 1,
      independentRatio: this.independentRatio(),
    })

    return {
      lines: [
        {
          text: lang === 'vi' ? `Là tui thì tui gõ '${suggested}'. Thử coi!` : `If I were you I'd type '${suggested}'. Give it a go!`,
          tone: 'sand',
        },
      ],
      suggestedCommand: suggested,
      tutorState: 'demonstrating',
      animation: TUTOR_STATE_TO_ANIMATION.demonstrating,
      teachingAction: decision.action,
    }
  }

  /**
   * Called whenever a user executes a command in the Terminal.
   * Updates BKT skill tracing and diagnoses command errors (suggesting fixes without auto-executing).
   */
  observeTerminalExecution(
    rawInput: string,
    wasError: boolean,
    lang: Lang,
    feelings?: Feelings,
  ): {
    correction: CommandCorrectionResult | null
    feedbackLines: TutorResponse['lines']
    spoken?: string
    animation: PipAnimationId | null
  } {
    const trimmed = rawInput.trim()
    if (!trimmed) {
      return { correction: null, feedbackLines: [], animation: null }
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
            explicitHelpAsked: 1,
            independentRatio: this.independentRatio(),
          })
          const answer = this.formatCommandLookupAnswer(pred, lookup, trimmed, lang, decision.action)
          const [first, ...rest] = answer.lines
          const feedbackLines: TutorResponse['lines'] = first
            ? [{ text: `PIP: ${first.text}`, tone: 'amber' }, ...rest]
            : []
          return {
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
        correction,
        feedbackLines,
        spoken: correction.answeredQuestion ? correction.reason[lang] : undefined,
        animation: correction.answeredQuestion
          ? TUTOR_STATE_TO_ANIMATION.understanding
          : TUTOR_STATE_TO_ANIMATION.correcting,
      }
    }

    return { correction: null, feedbackLines: [], animation: null }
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
    this.taught.reset()
    this.recentOutcomes = []
  }

  exportState(): SerializedTutorState {
    return {
      bkt: this.bkt.exportState(),
      teaching: this.teaching.exportState(),
      tutorEnabled: this.tutorEnabled,
      recentOutcomes: [...this.recentOutcomes],
      taught: this.taught.exportState(),
    }
  }

  importState(raw: unknown): boolean {
    if (!raw || typeof raw !== 'object') return false
    const data = raw as Partial<SerializedTutorState>
    if (data.bkt) this.bkt.importState(data.bkt)
    if (data.teaching) this.teaching.importState(data.teaching)
    if (typeof data.tutorEnabled === 'boolean') this.tutorEnabled = data.tutorEnabled
    if (Array.isArray(data.recentOutcomes)) this.recentOutcomes = data.recentOutcomes.slice(-20)
    this.taught.importState(data.taught, meaning => readMeaning(meaning) !== null)
    return true
  }
}
