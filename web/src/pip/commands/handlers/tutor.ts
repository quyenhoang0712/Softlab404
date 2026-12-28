import { alignReplyAnimation, replyExpressionForFeeling } from '../../tutor/tutorEngine'
import { buildPipHelpLines } from '../registry'
import { say, type PipCommandHandler } from './types'

// 'pip ask …' and 'pip tutor …': questions, lessons and progress. Most hand a command on to the suggestion bubble.

const tutor: PipCommandHandler = ({ arg1, lang, pip }) => {
  if (arg1 === 'off') {
    pip.tutor.setTutorEnabled(false)
    return [say(lang, '[ OK ] đã tắt gợi ý sửa lỗi tự động của PIP Tutor.', '[ OK ] PIP Tutor error hints disabled.', 'amber')]
  }
  if (arg1 === 'on') {
    pip.tutor.setTutorEnabled(true)
    return [say(lang, '[ OK ] đã bật PIP Terminal Tutor.', '[ OK ] PIP Terminal Tutor enabled.', 'sage')]
  }
  return buildPipHelpLines(lang, 'tutor')
}

const ask: PipCommandHandler = ({ args, lang, pip, snap }) => {
  const query = args.slice(1).join(' ').trim()
  if (!query) {
    return [say(lang, "cú pháp: 'pip ask <câu hỏi>' (vd: pip ask làm sao vào phòng 01)", "usage: 'pip ask <question>' (e.g. pip ask how do i enter room 01)", 'muted')]
  }
  const res = pip.tutor.ask(
    query,
    lang,
    snap.lastFeatureVector[0] ?? 0.2,
    snap.lastFeatureVector[2] ?? 0.1,
    pip.mood?.feelings,
  )
  const nextMood = res.smallTalkTopic ? pip.recordSmallTalk?.(res.smallTalkTopic, query) ?? pip.mood : pip.mood
  // Step small talk into the feelings network first, then voice the reply from the updated state.
  if (res.smallTalkTopic && nextMood?.feelings) {
    const voiced = pip.tutor.voiceSmallTalk(res.smallTalkTopic, nextMood.feelings, lang)
    if (voiced) {
      res.spoken = voiced
      res.lines = [{ text: voiced, tone: 'sand' }]
    }
  }
  const feeling = nextMood?.emotion3d?.emotion ?? nextMood?.feelings?.top
  const anim = alignReplyAnimation(res.animation, feeling)
  const expr = res.smallTalkTopic ? replyExpressionForFeeling(feeling) : null
  if (expr) pip.setExpression?.(expr)
  pip.playAnimation(anim)
  if (res.suggestedCommand) {
    // Basic mode (model not loaded) has no classifier confidence; use a modest fixed one instead of 0.
    const confidence = res.intentPrediction?.modelReady === false ? 0.6 : res.intentPrediction?.confidence ?? 0.85
    pip.proposeSuggestion(res.suggestedCommand, confidence, 'markov', res.spoken)
  } else if (res.spoken && !pip.muted) {
    pip.moveToAndSpeak('input_edge', res.spoken, { urgent: true, animation: anim })
  }
  return res.lines
}

const explain: PipCommandHandler = ({ args, lang, pip }) => {
  const res = pip.tutor.explain(args.slice(1).join(' '), lang)
  pip.playAnimation(res.animation)
  if (res.suggestedCommand) pip.proposeSuggestion(res.suggestedCommand, 0.9, 'prior')
  return res.lines
}

const suggest: PipCommandHandler = ({ lang, pip, snap }) => {
  const markovCmd = snap.lastPrediction?.suggestedCommand?.command ?? null
  const res = pip.tutor.suggestNext(lang, markovCmd)
  pip.playAnimation(res.animation)
  if (res.suggestedCommand) pip.proposeSuggestion(res.suggestedCommand, 0.85, 'markov')
  return res.lines
}

const lesson: PipCommandHandler = ({ args, lang, pip }) => {
  const res = pip.tutor.openLesson(args[1], lang)
  pip.playAnimation(res.animation)
  if (res.suggestedCommand && args[1]) pip.proposeSuggestion(res.suggestedCommand, 0.95, 'prior')
  return res.lines
}

const practice: PipCommandHandler = ({ lang, pip }) => {
  const res = pip.tutor.startPractice(lang)
  pip.playAnimation(res.animation)
  if (res.suggestedCommand) pip.proposeSuggestion(res.suggestedCommand, 0.95, 'prior')
  return res.lines
}

const progress: PipCommandHandler = ({ lang, pip }) => {
  const res = pip.tutor.formatProgress(lang)
  pip.playAnimation(res.animation)
  return res.lines
}

const skills: PipCommandHandler = ({ lang, pip }) => {
  const res = pip.tutor.formatSkills(lang)
  pip.playAnimation(res.animation)
  return res.lines
}

export const tutorHandlers: Record<string, PipCommandHandler> = { tutor, ask, explain, suggest, lesson, practice, progress, skills }
