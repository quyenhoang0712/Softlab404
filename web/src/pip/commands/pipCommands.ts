import type { Lang } from '../../i18n'
import type { TerminalLine } from '../../terminal/commands'
import { isPipAnimationId } from '../animation/animations'
import { createInitialRoom01Memory } from '../autonomy/memory'
import type { PipContextValue } from '../PipContext'
import { PIP_ANIMATION_IDS, type PipAnimationId } from '../types'

import { buildPipHelpLines, groups, paths, resolvePipPath, PIP_SUBCOMMANDS } from './registry'
import { damerauLevenshteinDistance } from './commandDistance'
export { buildPipHelpLines, autocompletePipCommand, PIP_SUBCOMMANDS } from './registry'

type LineOut = Omit<TerminalLine, 'id'>

function unknown(input: string, candidates: string[], lang: Lang): LineOut[] {
  const closest = candidates.filter(path => Math.abs(path.length - input.length) <= 2 || path.startsWith(input)).map(path => ({ path, distance: damerauLevenshteinDistance(input, path) }))
    .filter(c => c.distance <= 2 || c.path.startsWith(input))
    .sort((a,b) => a.distance - b.distance).slice(0, 2)
  const hint = closest.map(c => 'pip ' + c.path).join(' / ')
  return [{ text: (lang === 'vi' ? 'Lệnh chưa đúng' : 'Unknown command') + (hint ? ' → ' + hint : ': pip ' + input), tone: 'error' }]
}

export function executePipCommand(
  args: readonly string[],
  lang: Lang,
  pip: PipContextValue,
): LineOut[] {
  const words = args.map(word => word.toLowerCase())
  const [head, child] = words
  const group = groups.find(g => g.name === head)
  if (head === 'help') {
    if (!child) return buildPipHelpLines(lang)
    if (words.length === 2 && (child === 'all' || groups.some(g => g.name === child))) return buildPipHelpLines(lang, child)
    return unknown(words.join(' '), ['help all', ...groups.map(g => 'help ' + g.name)], lang)
  }
  if (group && !child) {
    if (head === 'intro') pip.startIntro(lang, true)
    const guide = buildPipHelpLines(lang, head)
    if (head === 'tutor') {
      const progress = Math.round(pip.tutor.getBktSnapshot().overallMastery * 100)
      guide.push({ text: (lang === 'vi' ? 'Mức thành thạo' : 'Estimated mastery') + ' · ' + progress + '%' })
    }
    return guide
  }
  if (head && head !== 'ask') {
    const route = resolvePipPath(words)
    if (!route) {
      const candidates = group ? [...paths.keys()].filter(path => path.startsWith(head + ' ')) : PIP_SUBCOMMANDS
      return unknown(words.join(' '), candidates, lang)
    }
    const cmd = route.command
    const rest = args.slice(route.length)
    if (rest.length && !cmd.options.length && cmd.action !== 'explain') {
      return unknown(words.join(' '), [...paths.keys()].filter(path => path.startsWith(head + ' ')), lang)
    }
    args = [...cmd.action.split(' '), ...rest]
  }
  const sub = args[0]?.toLowerCase()
  const arg1 = args[1]?.toLowerCase()
  const snap = pip.snapshot
  if (!sub) {
    pip.playAnimation('greeting')
    return lang === 'vi'
      ? [
          { text: 'PIP — Machine Learning Companion', tone: 'sand' },
          { text: `  trạng thái   ${pip.visible ? 'hiện' : 'ẩn'} · animation: ${pip.currentAnimation} · auto: ${pip.autoMode ? 'on' : 'off'}`, tone: 'sage' },
          { text: `  mô hình      ${snap.modelVersion} · ${snap.sampleCount} mẫu · mean reward: ${snap.meanReward.toFixed(3)}` },
          { text: "  gợi ý        nhập 'pip help' để chọn nhóm lệnh.", tone: 'muted' },
        ]
      : [
          { text: 'PIP — Machine Learning Companion', tone: 'sand' },
          { text: `  state        ${pip.visible ? 'visible' : 'hidden'} · animation: ${pip.currentAnimation} · auto: ${pip.autoMode ? 'on' : 'off'}`, tone: 'sage' },
          { text: `  model        ${snap.modelVersion} · ${snap.sampleCount} samples · mean reward: ${snap.meanReward.toFixed(3)}` },
          { text: "  hint         type 'pip help' to choose a command group.", tone: 'muted' },
        ]
  }

  switch (sub) {
    case 'intro': {
      if (arg1 === 'off') {
        pip.setOnboardingDisabled(true)
        return [
          {
            text:
              lang === 'vi'
                ? '[ OK ] đã tắt lời giới thiệu tự động cho các lần truy cập sau.'
                : '[ OK ] automatic onboarding intro disabled for future visits.',
            tone: 'amber',
          },
        ]
      }
      if (arg1 === 'on') {
        pip.setOnboardingDisabled(false)
        return [
          {
            text:
              lang === 'vi'
                ? '[ OK ] đã bật lại phần giới thiệu PIP.'
                : '[ OK ] PIP onboarding intro re-enabled.',
            tone: 'sage',
          },
        ]
      }
      pip.startIntro(lang, true)
      return [
        {
          text:
            lang === 'vi'
              ? '[ OK ] đang phát lại phần giới thiệu của PIP...'
              : '[ OK ] replaying PIP introduction...',
          tone: 'sage',
        },
      ]
    }

    case 'home':
      pip.goHome()
      return [
        {
          text:
            lang === 'vi'
              ? '[ OK ] PIP đang quay về nóc Terminal.'
              : '[ OK ] PIP is heading back to the Terminal roof.',
          tone: 'sage',
        },
      ]

    case 'explore': {
      const target = pip.exploreTerminal()
      return [
        {
          text:
            lang === 'vi'
              ? `[ OK ] PIP đang đi khám phá khu vực '${target}'.`
              : `[ OK ] PIP is exploring '${target}'.`,
          tone: 'sage',
        },
      ]
    }

    case 'follow': {
      const enabled = pip.toggleFollowMode()
      return [
        {
          text:
            lang === 'vi'
              ? `[ OK ] chế độ đi theo ô nhập lệnh: ${enabled ? 'bật' : 'tắt'}.`
              : `[ OK ] PIP follow mode: ${enabled ? 'on' : 'off'}.`,
          tone: enabled ? 'sage' : 'amber',
        },
      ]
    }

    case 'tutor': {
      if (arg1 === 'off') {
        pip.tutor.setTutorEnabled(false)
        return [{ text: lang === 'vi' ? '[ OK ] đã tắt gợi ý sửa lỗi tự động của PIP Tutor.' : '[ OK ] PIP Tutor error hints disabled.', tone: 'amber' }]
      }
      if (arg1 === 'on') {
        pip.tutor.setTutorEnabled(true)
        return [{ text: lang === 'vi' ? '[ OK ] đã bật PIP Terminal Tutor.' : '[ OK ] PIP Terminal Tutor enabled.', tone: 'sage' }]
      }
      return buildPipHelpLines(lang, 'tutor')
    }

    case 'ask': {
      const query = args.slice(1).join(' ').trim()
      if (!query) {
        return [
          {
            text:
              lang === 'vi'
                ? "cú pháp: 'pip ask <câu hỏi>' (vd: pip ask làm sao vào phòng 01)"
                : "usage: 'pip ask <question>' (e.g. pip ask how do i enter room 01)",
            tone: 'muted',
          },
        ]
      }
      const res = pip.tutor.ask(query, lang, snap.lastFeatureVector[0] ?? 0.2, snap.lastFeatureVector[2] ?? 0.1)
      pip.playAnimation(res.animation)
      if (res.suggestedCommand) {
        // Basic mode (model not loaded) has no classifier confidence; use a modest fixed one instead of 0.
        const confidence = res.intentPrediction?.modelReady === false ? 0.6 : res.intentPrediction?.confidence ?? 0.85
        pip.proposeSuggestion(res.suggestedCommand, confidence, 'markov')
      }
      return res.lines
    }

    case 'explain': {
      const target = args.slice(1).join(' ')
      const res = pip.tutor.explain(target, lang)
      pip.playAnimation(res.animation)
      if (res.suggestedCommand) {
        pip.proposeSuggestion(res.suggestedCommand, 0.9, 'prior')
      }
      return res.lines
    }

    case 'suggest': {
      const markovCmd = snap.lastPrediction?.suggestedCommand?.command ?? null
      const res = pip.tutor.suggestNext(lang, markovCmd)
      pip.playAnimation(res.animation)
      if (res.suggestedCommand) {
        pip.proposeSuggestion(res.suggestedCommand, 0.85, 'markov')
      }
      return res.lines
    }

    case 'lesson': {
      const res = pip.tutor.openLesson(args[1], lang)
      pip.playAnimation(res.animation)
      if (res.suggestedCommand && args[1]) {
        pip.proposeSuggestion(res.suggestedCommand, 0.95, 'prior')
      }
      return res.lines
    }

    case 'practice': {
      const res = pip.tutor.startPractice(lang)
      pip.playAnimation(res.animation)
      if (res.suggestedCommand) {
        pip.proposeSuggestion(res.suggestedCommand, 0.95, 'prior')
      }
      return res.lines
    }

    case 'progress': {
      const res = pip.tutor.formatProgress(lang)
      pip.playAnimation(res.animation)
      return res.lines
    }

    case 'skills': {
      const res = pip.tutor.formatSkills(lang)
      pip.playAnimation(res.animation)
      return res.lines
    }

    case 'status': {
      const r01 = pip.longTermMemory?.room01 ?? createInitialRoom01Memory()
      return [
        { text: lang === 'vi' ? 'trạng thái PIP:' : 'PIP status:', tone: 'sand' },
        { text: `  visible      ${pip.visible ? 'yes' : 'no'}`, tone: pip.visible ? 'sage' : 'amber' },
        { text: `  animation    ${pip.currentAnimation}` },
        { text: `  auto mode    ${pip.autoMode ? 'on' : 'off'} · room01 observe: ${pip.roomObserveEnabled === false ? 'off' : 'on'}` },
        { text: `  motion       ${pip.paused ? 'paused' : pip.reducedMotion ? 'reduced-motion' : 'active (spring 60fps)'}` },
        { text: `  theme        ${pip.theme}` },
        { text: `  samples      ${snap.sampleCount} actual rewards (storage: ${snap.storageBackend})` },
        { text: `  room01 obs   ${r01.totalObservations} observations · last workspace: ${r01.lastWorkspace ?? 'none'}` },
      ]
    }

    case 'memory': {
      const r01 = pip.longTermMemory?.room01 ?? createInitialRoom01Memory()
      const topWorkspaces = Object.entries(r01.workspaceVisits)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
      const topTransitions = Object.entries(r01.transitionCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
      const gestures = Object.entries(r01.gestureOutcomes)
      const prefs = Object.entries(r01.preferences)
      const lines: LineOut[] = [
        { text: lang === 'vi' ? 'bộ nhớ Room 01 của PIP (lưu cục bộ, tách riêng khỏi reward):' : 'PIP Room 01 memory (local, separated from actual rewards):', tone: 'sand' },
        { text: `  observations ${r01.totalObservations} passive events · actual reward samples: ${snap.sampleCount}`, tone: 'sage' },
      ]
      if (topWorkspaces.length) {
        lines.push({ text: lang === 'vi' ? '  không gian hay dùng:' : '  top workspaces:' })
        for (const [ws, count] of topWorkspaces) {
          const avgSec = ((r01.workspaceDurationMs[ws] ?? 0) / Math.max(1, count) / 1000).toFixed(1)
          lines.push({ text: `    ${ws.padEnd(18, ' ')} visits=${count} · avg=${avgSec}s`, tone: 'muted' })
        }
      } else {
        lines.push({ text: lang === 'vi' ? '  chưa có lượt truy cập không gian nào trong Room 01.' : '  no Room 01 workspace visits observed yet.', tone: 'muted' })
      }
      if (topTransitions.length) {
        lines.push({ text: `  sequences    ${topTransitions.map(([seq, n]) => `${seq} (${n})`).join(', ')}` })
      }
      if (gestures.length) {
        lines.push({
          text: `  gestures     ${gestures.map(([id, g]) => `${id}: ${g.completed}/${g.started}`).join(' · ')}`,
        })
      }
      if (prefs.length) {
        lines.push({
          text: `  preferences  ${prefs.map(([k, v]) => `${k}=${String(v)}`).join(' · ')}`,
          tone: 'muted',
        })
      }
      return lines
    }

    case 'observe': {
      if (arg1 === 'on' || arg1 === 'off') {
        const next = arg1 === 'on'
        pip.setRoomObserveEnabled(next)
        return [{
          text: lang === 'vi'
            ? `[ OK ] quan sát Room 01 qua Core Event Bus: ${next ? 'bật' : 'tắt'}.`
            : `[ OK ] Room 01 Core Event Bus observation: ${next ? 'on' : 'off'}.`,
          tone: next ? 'sage' : 'amber',
        }]
      }
      const r01 = pip.longTermMemory?.room01 ?? createInitialRoom01Memory()
      const recent = r01.recentObservations.slice(-6).reverse()
      const lines: LineOut[] = [
        { text: lang === 'vi' ? 'trạng thái quan sát Room 01:' : 'Room 01 observation stream:', tone: 'sand' },
        { text: `  bus watch    ${pip.roomObserveEnabled ? 'active' : 'paused'} · total=${r01.totalObservations} (excludes demo, frames, landmarks)`, tone: pip.roomObserveEnabled ? 'sage' : 'amber' },
      ]
      if (!recent.length) {
        lines.push({ text: lang === 'vi' ? '  chưa ghi nhận sự kiện Room 01 nào.' : '  no Room 01 observations recorded yet.', tone: 'muted' })
      } else {
        for (const item of recent) {
          const ts = new Date(item.timestamp).toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US', { hour12: false })
          lines.push({ text: `  [${ts}] ${item.kind.padEnd(15, ' ')} ${item.detail}`, tone: 'muted' })
        }
      }
      return lines
    }

    case 'learn': {
      const res = pip.runLearn()
      return [
        {
          text:
            lang === 'vi'
              ? `[ OK ] đã củng cố tham số LinUCB (${res.sampleCount} mẫu thực tế · ||θ||₂ = ${res.parameterNorm.toFixed(3)}).`
              : `[ OK ] LinUCB online consolidation complete (${res.sampleCount} real samples · ||θ||₂ = ${res.parameterNorm.toFixed(3)}).`,
          tone: 'sage',
        },
        {
          text:
            lang === 'vi'
              ? '  lưu ý: không tạo mẫu giả lập; dùng pip feedback +|- hoặc tương tác để cung cấp dữ liệu học thực tế.'
              : '  note: zero synthetic samples fabricated; use pip feedback +|- or interact to supply real reward data.',
          tone: 'muted',
        },
      ]
    }

    case 'predict': {
      const pred = pip.runPredict()
      const topArm = pred.armScores.find(a => a.arm === pred.chosenArm)
      const lines: LineOut[] = [
        { text: lang === 'vi' ? 'kết quả suy luận LinUCB:' : 'LinUCB contextual inference:', tone: 'sand' },
        {
          text: `  chosen arm   ${pred.chosenArm} (ucb=${topArm?.ucbScore.toFixed(3) ?? '0.000'}, E[r]=${topArm?.expectedReward.toFixed(3) ?? '0.000'})`,
          tone: 'sage',
        },
        { text: `  animation    ${pred.recommendedAnimation}` },
      ]
      if (pred.suggestedCommand) {
        lines.push({
          text: `  cmd suggest  ${pred.suggestedCommand.command} (${Math.round(pred.suggestedCommand.probability * 100)}% · ${pred.suggestedCommand.reason})`,
          tone: 'amber',
        })
      }
      lines.push({
        text: `  context(8D)  [${pred.contextVector.map(v => v.toFixed(2)).join(', ')}]`,
        tone: 'muted',
      })
      return lines
    }

    case 'feedback': {
      if (arg1 === 'good' || arg1 === '+' || arg1 === 'pos' || arg1 === 'positive' || arg1 === 'like' || arg1 === '1') {
        const entry = pip.giveFeedback(true)
        return [
          {
            text:
              lang === 'vi'
                ? `[ OK ] đã ghi nhận phản hồi tích cực (+1.0) cho arm '${entry.arm}'.`
                : `[ OK ] recorded positive reward (+1.0) for arm '${entry.arm}'.`,
            tone: 'sage',
          },
        ]
      }
      if (arg1 === 'bad' || arg1 === '-' || arg1 === 'neg' || arg1 === 'negative' || arg1 === 'dislike' || arg1 === '-1') {
        const entry = pip.giveFeedback(false)
        return [
          {
            text:
              lang === 'vi'
                ? `[ OK ] đã ghi nhận phản hồi tiêu cực (-1.0) cho arm '${entry.arm}'.`
                : `[ OK ] recorded negative reward (-1.0) for arm '${entry.arm}'.`,
            tone: 'amber',
          },
        ]
      }
      return [
        {
          text:
            lang === 'vi'
              ? "cú pháp: 'pip feedback good' (hoặc '+') | 'pip feedback bad' (hoặc '-')"
              : "usage: 'pip feedback good' (or '+') | 'pip feedback bad' (or '-')",
          tone: 'muted',
        },
      ]
    }

    case 'model': {
      const intentMeta = pip.tutor.getModelMetadata()
      return [
        { text: lang === 'vi' ? 'thông tin mô hình ML của PIP:' : 'PIP ML model specification:', tone: 'sand' },
        { text: `  bandit       ${snap.architecture} (${snap.modelVersion})` },
        ...(intentMeta
          ? [
              { text: `  intent clf   ${intentMeta.selectedModel} TF-IDF word+char (${intentMeta.modelVersion} · ${intentMeta.labelCount} intents · ${intentMeta.featureCount} feats)` },
              { text: `  intent eval  val_F1=${intentMeta.validationMacroF1} · test_F1=${intentMeta.testMacroF1} · test_acc=${intentMeta.testAccuracy} (synthetic offline split)` },
            ]
          : [{ text: lang === 'vi' ? '  intent clf   đang tải mô hình…' : '  intent clf   model loading…', tone: 'muted' as const }]),
        { text: `  knowledge    Bayesian Knowledge Tracing (6 skill groups) + Adaptive Teaching LinUCB` },
        { text: `  hyperparams  alpha=${snap.alpha} · ridge lambda=${snap.lambda} · ||theta||2=${snap.parameterL2Norm.toFixed(4)}` },
        { text: `  persistence  ${snap.storageBackend} (on-device, zero PII)`, tone: 'sage' },
      ]
    }

    case 'stats': {
      const bkt = pip.tutor.getBktSnapshot()
      const teach = pip.tutor.teaching.getStats()
      const r01 = pip.longTermMemory?.room01 ?? createInitialRoom01Memory()
      return [
        { text: lang === 'vi' ? 'thống kê học thực tế của PIP:' : 'PIP empirical learning stats:', tone: 'sand' },
        { text: `  rewards      ${snap.sampleCount} actual samples (maturity: ${snap.maturityProgress}%) · mean=${snap.meanReward.toFixed(3)} · cum=${snap.cumulativeReward.toFixed(2)}` },
        { text: `  room01 obs   ${r01.totalObservations} passive observations · workspaces=${Object.keys(r01.workspaceVisits).length} · gestures=${Object.keys(r01.gestureOutcomes).length}` },
        { text: `  tutor BKT    level=${bkt.estimatedLevel} · mean P(L)=${Math.round(bkt.overallMastery * 100)}% · lessons=${pip.tutor.getCompletedLessonIds().length}/9 · teach_updates=${teach.sampleCount}` },
        {
          text: `  suggestions  accepted=${snap.suggestionsAccepted} · dismissed=${snap.suggestionsDismissed} · shown=${snap.suggestionsShown}`,
        },
        ...snap.armScores.map(a => ({
          text: `  arm ${a.arm.padEnd(15, ' ')} pulls=${String(a.pulls).padEnd(3, ' ')} mean_r=${a.meanReward.toFixed(3)} ucb=${a.ucbScore.toFixed(3)}`,
          tone: 'muted' as const,
        })),
      ]
    }

    case 'play': {
      if (arg1 === 'list') {
        return [
          {
            text:
              lang === 'vi'
                ? `danh sách ${PIP_ANIMATION_IDS.length} hoạt ảnh của PIP:`
                : `PIP animation catalog (${PIP_ANIMATION_IDS.length}):`,
            tone: 'sand',
          },
          { text: `  ${PIP_ANIMATION_IDS.slice(0, 12).join(', ')}` },
          { text: `  ${PIP_ANIMATION_IDS.slice(12, 24).join(', ')}` },
          { text: `  ${PIP_ANIMATION_IDS.slice(24).join(', ')}` },
        ]
      }
      let target: PipAnimationId
      if (!arg1) {
        const idx = (PIP_ANIMATION_IDS.indexOf(pip.currentAnimation) + 1) % PIP_ANIMATION_IDS.length
        target = PIP_ANIMATION_IDS[idx]
      } else if (isPipAnimationId(arg1)) {
        target = arg1
      } else {
        return [
          {
            text:
              lang === 'vi'
                ? `không tìm thấy hoạt ảnh '${arg1}'. chạy 'pip play list' để xem các hoạt ảnh.`
                : `unknown animation '${arg1}'. run 'pip play list' to see the animations.`,
            tone: 'error',
          },
        ]
      }
      pip.showPip()
      pip.playAnimation(target)
      return [
        {
          text:
            lang === 'vi'
              ? `[ OK ] đang phát hoạt ảnh PIP: ${target}`
              : `[ OK ] playing PIP animation: ${target}`,
          tone: 'sage',
        },
      ]
    }

    case 'mute':
    case 'unmute':
      pip.setMuted(sub === 'mute')
      return [{ text: (lang === 'vi' ? 'Lời thoại PIP' : 'PIP dialogue') + ' · ' + (sub === 'mute' ? 'off' : 'on'), tone: 'sage' }]

    case 'sleep':
      pip.sleepPip()
      return [{ text: lang === 'vi' ? '[ OK ] PIP chuyển sang chế độ ngủ.' : '[ OK ] PIP is now sleeping.', tone: 'muted' }]

    case 'wake':
      pip.wakePip()
      return [{ text: lang === 'vi' ? '[ OK ] PIP đã thức dậy.' : '[ OK ] PIP woke up.', tone: 'sage' }]

    case 'hide':
      pip.hidePip()
      return [
        {
          text:
            lang === 'vi'
              ? "[ OK ] đã ẩn PIP. nhập 'pip show' để hiện lại."
              : "[ OK ] PIP hidden. type 'pip show' to bring PIP back.",
          tone: 'muted',
        },
      ]

    case 'show':
      pip.showPip()
      return [{ text: lang === 'vi' ? '[ OK ] PIP đang hiển thị.' : '[ OK ] PIP is visible.', tone: 'sage' }]

    case 'reset':
      if (!window.confirm(lang === 'vi' ? 'Xóa dữ liệu học ML và tiến độ bài học của PIP trên trình duyệt này?' : 'Erase PIP’s learned data and lesson progress in this browser?')) {
        return [{ text: lang === 'vi' ? 'Đã hủy.' : 'Reset cancelled.' }]
      }
      void pip.resetModel()
      return [
        {
          text:
            lang === 'vi'
              ? '[ OK ] đang đặt lại dữ liệu học.'
              : '[ OK ] Resetting local learning data.',
          tone: 'amber',
        },
      ]

    case 'debug':
      if (arg1 === 'spatial' || arg1 === 'overlay') {
        const next = !pip.spatialDebugOverlay
        pip.setSpatialDebugOverlay(next)
        return [
          {
            text:
              lang === 'vi'
                ? `[ OK ] Spatial Debug Overlay: ${next ? 'bật' : 'tắt'}.`
                : `[ OK ] Spatial Debug Overlay: ${next ? 'on' : 'off'}.`,
            tone: 'sage',
          },
        ]
      }
      pip.setDashboardOpen(true)
      return [
        {
          text:
            lang === 'vi'
              ? "[ OK ] đã mở PIP Intelligence Dashboard (dùng 'pip dev spatial debug' để bật lưới không gian)."
              : "[ OK ] opened PIP Intelligence Dashboard (use 'pip dev spatial debug' to toggle spatial overlay).",
          tone: 'sage',
        },
      ]

    case 'auto':
      if (arg1 === 'on') {
        pip.setAutoMode(true)
        return [{ text: lang === 'vi' ? '[ OK ] đã bật chế độ tự chủ PIP (auto on).' : '[ OK ] PIP autonomous mode enabled.', tone: 'sage' }]
      }
      if (arg1 === 'off') {
        pip.setAutoMode(false)
        return [{ text: lang === 'vi' ? '[ OK ] đã tắt chế độ tự chủ PIP (auto off).' : '[ OK ] PIP autonomous mode disabled.', tone: 'amber' }]
      }
      return [
        {
          text: lang === 'vi' ? "cú pháp: 'pip auto on' hoặc 'pip auto off'" : "usage: 'pip auto on' or 'pip auto off'",
          tone: 'error',
        },
      ]

    default:
      return [
        {
          text:
            lang === 'vi'
              ? `lệnh pip không hợp lệ: '${sub}'. nhập 'pip help' để xem hướng dẫn.`
              : `unknown pip subcommand: '${sub}'. type 'pip help' for commands.`,
          tone: 'error',
        },
      ]
  }
}
