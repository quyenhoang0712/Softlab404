import { isPipAnimationId } from '../../animation/animations'
import { PIP_ANIMATION_IDS, type PipAnimationId } from '../../types'
import { say, type PipCommandHandler } from './types'

// 'pip intro …', 'pip interact …' and 'pip settings …': PIP's movement, animations and visibility.

const intro: PipCommandHandler = ({ arg1, lang, pip }) => {
  if (arg1 === 'off') {
    pip.setOnboardingDisabled(true)
    return [say(lang, '[ OK ] đã tắt lời giới thiệu tự động cho các lần truy cập sau.', '[ OK ] automatic onboarding intro disabled for future visits.', 'amber')]
  }
  if (arg1 === 'on') {
    pip.setOnboardingDisabled(false)
    return [say(lang, '[ OK ] đã bật lại phần giới thiệu PIP.', '[ OK ] PIP onboarding intro re-enabled.', 'sage')]
  }
  pip.startIntro(lang, true)
  return [say(lang, '[ OK ] đang phát lại phần giới thiệu của PIP...', '[ OK ] replaying PIP introduction...', 'sage')]
}

const home: PipCommandHandler = ({ lang, pip }) => {
  pip.goHome()
  return [say(lang, '[ OK ] PIP đang quay về nóc Terminal.', '[ OK ] PIP is heading back to the Terminal roof.', 'sage')]
}

const explore: PipCommandHandler = ({ lang, pip }) => {
  const target = pip.exploreTerminal()
  return [say(lang, `[ OK ] PIP đang đi khám phá khu vực '${target}'.`, `[ OK ] PIP is exploring '${target}'.`, 'sage')]
}

const follow: PipCommandHandler = ({ lang, pip }) => {
  const enabled = pip.toggleFollowMode()
  return [say(lang, `[ OK ] chế độ đi theo ô nhập lệnh: ${enabled ? 'bật' : 'tắt'}.`, `[ OK ] PIP follow mode: ${enabled ? 'on' : 'off'}.`, enabled ? 'sage' : 'amber')]
}

const play: PipCommandHandler = ({ arg1, lang, pip }) => {
  if (arg1 === 'list') {
    return [
      say(lang, `danh sách ${PIP_ANIMATION_IDS.length} hoạt ảnh của PIP:`, `PIP animation catalog (${PIP_ANIMATION_IDS.length}):`, 'sand'),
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
    return [say(lang, `không tìm thấy hoạt ảnh '${arg1}'. chạy 'pip play list' để xem các hoạt ảnh.`, `unknown animation '${arg1}'. run 'pip play list' to see the animations.`, 'error')]
  }
  pip.showPip()
  pip.playAnimation(target)
  return [say(lang, `[ OK ] đang phát hoạt ảnh PIP: ${target}`, `[ OK ] playing PIP animation: ${target}`, 'sage')]
}

const dialogue = (mute: boolean): PipCommandHandler => ({ lang, pip }) => {
  pip.setMuted(mute)
  return [{ text: (lang === 'vi' ? 'Lời thoại PIP' : 'PIP dialogue') + ' · ' + (mute ? 'off' : 'on'), tone: 'sage' }]
}

const sleep: PipCommandHandler = ({ lang, pip }) => {
  pip.sleepPip()
  return [say(lang, '[ OK ] PIP chuyển sang chế độ ngủ.', '[ OK ] PIP is now sleeping.', 'muted')]
}

const wake: PipCommandHandler = ({ lang, pip }) => {
  pip.wakePip()
  return [say(lang, '[ OK ] PIP đã thức dậy.', '[ OK ] PIP woke up.', 'sage')]
}

const hide: PipCommandHandler = ({ lang, pip }) => {
  pip.hidePip()
  return [say(lang, "[ OK ] đã ẩn PIP. nhập 'pip show' để hiện lại.", "[ OK ] PIP hidden. type 'pip show' to bring PIP back.", 'muted')]
}

const show: PipCommandHandler = ({ lang, pip }) => {
  pip.showPip()
  return [say(lang, '[ OK ] PIP đang hiển thị.', '[ OK ] PIP is visible.', 'sage')]
}

const auto: PipCommandHandler = ({ arg1, lang, pip }) => {
  if (arg1 === 'on') {
    pip.setAutoMode(true)
    return [say(lang, '[ OK ] đã bật chế độ tự chủ PIP (auto on).', '[ OK ] PIP autonomous mode enabled.', 'sage')]
  }
  if (arg1 === 'off') {
    pip.setAutoMode(false)
    return [say(lang, '[ OK ] đã tắt chế độ tự chủ PIP (auto off).', '[ OK ] PIP autonomous mode disabled.', 'amber')]
  }
  return [say(lang, "cú pháp: 'pip auto on' hoặc 'pip auto off'", "usage: 'pip auto on' or 'pip auto off'", 'error')]
}

export const companionHandlers: Record<string, PipCommandHandler> = {
  intro,
  home,
  explore,
  follow,
  play,
  mute: dialogue(true),
  unmute: dialogue(false),
  sleep,
  wake,
  hide,
  show,
  auto,
}
