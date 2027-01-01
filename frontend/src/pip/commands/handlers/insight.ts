import { FEELINGS_MODEL_INFO, PIP_3D_EMOTION_IDS, type Pip3DEmotionId, type PipMoodId } from '../../autonomy/emotionEngine'
import { createInitialRoom01Memory } from '../../autonomy/memory'
import { formatBondLines, getPipBond } from '../../bond'
import { say, type LineOut, type PipCommandHandler } from './types'

const MOOD_LABELS: Record<PipMoodId, { vi: string; en: string }> = {
  happy: { vi: 'vui', en: 'happy' },
  bored: { vi: 'chán', en: 'bored' },
  tired: { vi: 'mệt', en: 'tired' },
  curious: { vi: 'tò mò', en: 'curious' },
}

const FEELING_LABELS: Record<Pip3DEmotionId, { vi: string; en: string }> = {
  happy: { vi: 'vui', en: 'happy' },
  sad: { vi: 'buồn', en: 'sad' },
  sulky: { vi: 'dỗi', en: 'sulky' },
  excited: { vi: 'phấn khích', en: 'excited' },
  shy: { vi: 'ngại', en: 'shy' },
  sleepy: { vi: 'buồn ngủ', en: 'sleepy' },
}
const BAR_CELLS = 16

/** 'pip feel': the six feelings the network gives right now, strongest first, and what caused them. */
const feel: PipCommandHandler = ({ lang, pip }) => {
  const feelings = pip.mood?.feelings
  if (!feelings) return [say(lang, 'PIP chưa kịp cảm thấy gì.', 'PIP has not felt anything yet.', 'muted')]
  const rows = PIP_3D_EMOTION_IDS.map(id => ({ id, p: feelings.p[id] })).sort((a, b) => b.p - a.p)
  const bars: LineOut[] = rows.map(({ id, p }, i) => {
    const filled = Math.round(p * BAR_CELLS)
    return {
      text: `  ${FEELING_LABELS[id][lang].padEnd(11, ' ')}${'█'.repeat(filled)}${'░'.repeat(BAR_CELLS - filled)} ${String(Math.round(p * 100)).padStart(3, ' ')}%`,
      tone: i === 0 ? 'sage' : p >= 0.2 ? 'sand' : 'muted',
    }
  })
  const pleasant = feelings.valence > 0.15 ? { vi: 'dễ chịu', en: 'pleasant' } : feelings.valence < -0.15 ? { vi: 'khó chịu', en: 'unpleasant' } : { vi: 'lưng chừng', en: 'mixed' }
  const awake = feelings.arousal > 0.55 ? { vi: 'đang hăng', en: 'lively' } : feelings.arousal < 0.25 ? { vi: 'lừ đừ', en: 'drowsy' } : { vi: 'thong thả', en: 'calm' }
  return [
    say(lang, 'PIP đang cảm thấy:', 'PIP feels:', 'sand'),
    ...bars,
    { text: `  ${pleasant[lang]} · ${awake[lang]}`, tone: 'muted' },
    { text: `  “${pip.mood.reason[lang]}”` },
  ]
}

/** 'pip us' (also 'pip bond', 'pip ban be', 'pip bạn bè'): friendship summary, <= 10 lines at 80 cols. */
const us: PipCommandHandler = ({ lang, pip }) => formatBondLines(pip.bond ?? getPipBond(), lang)

// What PIP has learned, its model, and how it is doing.

const status: PipCommandHandler = ({ lang, pip, snap }) => {
  const r01 = pip.longTermMemory?.room01 ?? createInitialRoom01Memory()
  const m = pip.mood
  const moodLines: LineOut[] = m
    ? [
        {
          text: `  mood         ${MOOD_LABELS[m.mood][lang]} (${Math.round(m.intensity * 100)}%) · happy=${m.scores.happy.toFixed(2)} bored=${m.scores.bored.toFixed(2)} tired=${m.scores.tired.toFixed(2)} curious=${m.scores.curious.toFixed(2)}`,
          tone: m.mood === 'happy' ? 'sage' : m.mood === 'tired' ? 'muted' : 'sand',
        },
        { text: `  mood note    ${m.reason[lang]}`, tone: 'muted' },
      ]
    : []
  return [
    say(lang, 'trạng thái PIP:', 'PIP status:', 'sand'),
    { text: `  visible      ${pip.visible ? 'yes' : 'no'}${pip.asleep ? ' · asleep' : ''}${pip.muted ? ' · muted' : ''}`, tone: pip.visible ? 'sage' : 'amber' },
    { text: `  animation    ${pip.currentAnimation}${pip.currentExpression ? ` · expression: ${pip.currentExpression}` : ''}` },
    ...moodLines,
    { text: `  auto mode    ${pip.autoMode ? 'on' : 'off'}` },
    { text: `  motion       ${pip.reducedMotion ? 'reduced-motion' : 'active (spring 60fps)'}` },
    { text: `  theme        ${pip.theme}` },
    { text: `  samples      ${snap.sampleCount} actual rewards (storage: ${snap.storageBackend})` },
    { text: `  room01 obs   ${r01.totalObservations} observations · last workspace: ${r01.lastWorkspace ?? 'none'}` },
  ]
}

const memory: PipCommandHandler = ({ lang, pip, snap }) => {
  const r01 = pip.longTermMemory?.room01 ?? createInitialRoom01Memory()
  const topWorkspaces = Object.entries(r01.workspaceVisits).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const topTransitions = Object.entries(r01.transitionCounts).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const gestures = Object.entries(r01.gestureOutcomes)
  const prefs = Object.entries(r01.preferences)
  const lines: LineOut[] = [
    say(lang, 'bộ nhớ Room 01 của PIP (lưu cục bộ, tách riêng khỏi reward):', 'PIP Room 01 memory (local, separated from actual rewards):', 'sand'),
    { text: `  observations ${r01.totalObservations} passive events · actual reward samples: ${snap.sampleCount}`, tone: 'sage' },
  ]
  if (topWorkspaces.length) {
    lines.push(say(lang, '  không gian hay dùng:', '  top workspaces:'))
    for (const [ws, count] of topWorkspaces) {
      const avgSec = ((r01.workspaceDurationMs[ws] ?? 0) / Math.max(1, count) / 1000).toFixed(1)
      lines.push({ text: `    ${ws.padEnd(18, ' ')} visits=${count} · avg=${avgSec}s`, tone: 'muted' })
    }
  } else {
    lines.push(say(lang, '  chưa có lượt truy cập không gian nào trong Room 01.', '  no Room 01 workspace visits observed yet.', 'muted'))
  }
  if (topTransitions.length) {
    lines.push({ text: `  sequences    ${topTransitions.map(([seq, n]) => `${seq} (${n})`).join(', ')}` })
  }
  if (gestures.length) {
    lines.push({ text: `  gestures     ${gestures.map(([id, g]) => `${id}: ${g.completed}/${g.started}`).join(' · ')}` })
  }
  if (prefs.length) {
    lines.push({ text: `  preferences  ${prefs.map(([k, v]) => `${k}=${String(v)}`).join(' · ')}`, tone: 'muted' })
  }
  return lines
}

const model: PipCommandHandler = ({ lang, pip, snap }) => {
  const intentMeta = pip.tutor.getModelMetadata()
  return [
    say(lang, 'thông tin mô hình ML của PIP:', 'PIP ML model specification:', 'sand'),
    { text: `  bandit       ${snap.architecture} (${snap.modelVersion})` },
    ...(intentMeta
      ? [
          { text: `  intent clf   ${intentMeta.selectedModel} TF-IDF word+char (${intentMeta.modelVersion} · ${intentMeta.labelCount} intents · ${intentMeta.featureCount} feats)` },
          { text: `  intent eval  val_F1=${intentMeta.validationMacroF1} · test_F1=${intentMeta.testMacroF1} · test_acc=${intentMeta.testAccuracy} (synthetic offline split)` },
          { text: `  everyday     ${Math.round(intentMeta.everydayAccuracy * 100)}% of hand-written everyday sentences understood (never trained on)` },
        ]
      : [say(lang, '  intent clf   đang tải mô hình…', '  intent clf   model loading…', 'muted')]),
    { text: `  feelings     recurrent network (GRU) · 6 feelings · ${FEELINGS_MODEL_INFO.cells} memory cells, each fading at its own pace · learned from ${FEELINGS_MODEL_INFO.stories} short stories labelled by language models` },
    { text: `  knowledge    Bayesian Knowledge Tracing (6 skill groups) + Adaptive Teaching LinUCB` },
    { text: `  hyperparams  alpha=${snap.alpha} · ridge lambda=${snap.lambda} · ||theta||2=${snap.parameterL2Norm.toFixed(4)}` },
    { text: `  persistence  ${snap.storageBackend} (on-device, zero PII)`, tone: 'sage' },
  ]
}

const stats: PipCommandHandler = ({ lang, pip, snap }) => {
  const bkt = pip.tutor.getBktSnapshot()
  const teach = pip.tutor.teaching.getStats()
  const r01 = pip.longTermMemory?.room01 ?? createInitialRoom01Memory()
  return [
    say(lang, 'thống kê học thực tế của PIP:', 'PIP empirical learning stats:', 'sand'),
    { text: `  rewards      ${snap.sampleCount} actual samples (maturity: ${snap.maturityProgress}%) · mean=${snap.meanReward.toFixed(3)} · cum=${snap.cumulativeReward.toFixed(2)}` },
    { text: `  room01 obs   ${r01.totalObservations} passive observations · workspaces=${Object.keys(r01.workspaceVisits).length} · gestures=${Object.keys(r01.gestureOutcomes).length}` },
    { text: `  tutor BKT    level=${bkt.estimatedLevel} · mean P(L)=${Math.round(bkt.overallMastery * 100)}% · teach_updates=${teach.sampleCount}` },
    { text: `  suggestions  accepted=${snap.suggestionsAccepted} · dismissed=${snap.suggestionsDismissed} · shown=${snap.suggestionsShown}` },
    ...snap.armScores.map(a => ({
      text: `  arm ${a.arm.padEnd(15, ' ')} pulls=${String(a.pulls).padEnd(3, ' ')} mean_r=${a.meanReward.toFixed(3)} ucb=${a.ucbScore.toFixed(3)}`,
      tone: 'muted' as const,
    })),
  ]
}

const reset: PipCommandHandler = ({ lang, pip }) => {
  if (!window.confirm(lang === 'vi' ? 'Xóa dữ liệu học ML, ký ức tình bạn và nhật ký của PIP trên trình duyệt này?' : 'Erase PIP’s learned data, friendship memory and diary in this browser?')) {
    return [say(lang, 'Đã hủy.', 'Reset cancelled.')]
  }
  void pip.resetModel()
  return [say(lang, '[ OK ] đang đặt lại dữ liệu học và tình bạn.', '[ OK ] Resetting local learning data and friendship.', 'amber')]
}

export const insightHandlers: Record<string, PipCommandHandler> = { status, memory, model, stats, reset, feel, us }
