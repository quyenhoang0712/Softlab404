import type { Lang } from '../../host'
import { isPipAnimationId } from '../../animation/animations'
import { requestHandsGame } from '../../hands/bridge'
import { BUDDY_MOVE_IDS, isBuddyMoveId, requestMove, type BuddyMoveId } from '../../room/labMischief'
import { isStudyMinutes, requestStudy, stopStudy, STUDY_MINUTES } from '../../room/studySession'
import { rousePip } from '../../presence'
import { PIP_ANIMATION_IDS, type PipAnimationId } from '../../types'
import { say, type LineOut, type PipCommandHandler } from './types'

// 'pip interact …' and 'pip settings …': PIP's movement, animations and visibility.

export interface PipMoveCatalogEntry {
  readonly id: BuddyMoveId
  readonly en: string
  readonly vi: string
  readonly aliases?: readonly string[]
}

/** Shared 2D + 3D movements shown first in 'pip play list'; Vietnamese names double as CLI aliases. */
export const PIP_MOVE_CATALOG: readonly PipMoveCatalogEntry[] = [
  { id: 'twirl', en: 'spin in place', vi: 'xoay vòng' },
  { id: 'wiggle', en: 'wiggle side to side', vi: 'lắc lư' },
  { id: 'clap', en: 'clap with bounces', vi: 'vỗ tay' },
  { id: 'hum', en: 'hum a tune', vi: 'ngân nga' },
  { id: 'backflip', en: 'full backward flip', vi: 'lộn ngược' },
  { id: 'jumping_jacks', en: 'three jumping jacks', vi: 'nhảy dang tay' },
  { id: 'robot_dance', en: 'stiff robot dance', vi: 'nhảy robot', aliases: ['nhảy rô-bốt'] },
  { id: 'victory', en: 'cheer in victory', vi: 'ăn mừng' },
  { id: 'peekaboo', en: 'hide and peek', vi: 'ú òa' },
  { id: 'toe_circle', en: 'draw toe circles', vi: 'xoay mũi chân' },
  { id: 'stomp', en: 'stomp one foot', vi: 'giậm chân', aliases: ['dậm chân'] },
  { id: 'hmph', en: 'turn away hmph', vi: 'hứ quay đi' },
  { id: 'kick_pebble', en: 'kick a pebble', vi: 'đá viên sỏi' },
  { id: 'slump', en: 'slump down low', vi: 'ngồi xụi lơ' },
  { id: 'big_stretch', en: 'stretch and yawn', vi: 'vươn vai' },
  { id: 'look_out', en: 'scan the horizon', vi: 'ngó quanh' },
  { id: 'scratch_head', en: 'scratch its head', vi: 'gãi đầu' },
  { id: 'sneeze', en: 'sneeze and shake', vi: 'hắt xì' },
]

const OTHER_ANIMATION_IDS: readonly PipAnimationId[] = PIP_ANIMATION_IDS.filter(id => !isBuddyMoveId(id))

/** Normalizes separators and Vietnamese diacritics (including đ) so spaces, hyphens and plain ASCII resolve cleanly. */
function normalizePlayQuery(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-_\s]+/g, ' ')
    .trim()
}

const PLAY_ALIAS_MAP = new Map<string, PipAnimationId>()
for (const id of PIP_ANIMATION_IDS) {
  PLAY_ALIAS_MAP.set(normalizePlayQuery(id), id)
}
for (const entry of PIP_MOVE_CATALOG) {
  PLAY_ALIAS_MAP.set(normalizePlayQuery(entry.vi), entry.id)
  if (entry.aliases) {
    for (const alias of entry.aliases) {
      PLAY_ALIAS_MAP.set(normalizePlayQuery(alias), entry.id)
    }
  }
}

function resolvePlayAnimation(raw: string): PipAnimationId | null {
  const trimmed = raw.trim().toLowerCase()
  if (isPipAnimationId(trimmed)) return trimmed
  const normalized = normalizePlayQuery(raw)
  return normalized ? (PLAY_ALIAS_MAP.get(normalized) ?? null) : null
}

function wrapCommaList(items: readonly string[], maxCols: number): LineOut[] {
  const lines: LineOut[] = []
  let current = '  '
  for (const item of items) {
    const piece = current === '  ' ? item : `, ${item}`
    if (current !== '  ' && current.length + piece.length > maxCols) {
      lines.push({ text: `${current},` })
      current = `  ${item}`
    } else {
      current += piece
    }
  }
  if (current !== '  ') lines.push({ text: current })
  return lines
}

function buildPlayListLines(lang: Lang): LineOut[] {
  const idCol = Math.max(...PIP_MOVE_CATALOG.map(m => m.id.length)) + 2
  const leftCellWidth = 37
  const moveRows: LineOut[] = []
  for (let i = 0; i < PIP_MOVE_CATALOG.length; i += 2) {
    const left = PIP_MOVE_CATALOG[i]
    const right = PIP_MOVE_CATALOG[i + 1]
    const leftCell = `${left.id.padEnd(idCol)}${left[lang]}`
    const rightCell = right ? `${right.id.padEnd(idCol)}${right[lang]}` : ''
    moveRows.push({ text: right ? `  ${leftCell.padEnd(leftCellWidth)}${rightCell}` : `  ${leftCell}` })
  }
  return [
    say(
      lang,
      `động tác của PIP (${BUDDY_MOVE_IDS.length}) — 2D + 01 / lab:`,
      `PIP movements (${BUDDY_MOVE_IDS.length}) — 2D + 01 / lab:`,
      'sand',
    ),
    ...moveRows,
    say(
      lang,
      `hoạt ảnh khác (${OTHER_ANIMATION_IDS.length}):`,
      `Other animations (${OTHER_ANIMATION_IDS.length}):`,
      'sand',
    ),
    ...wrapCommaList(OTHER_ANIMATION_IDS, 78),
  ]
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

const play: PipCommandHandler = ({ args, lang, pip }) => {
  const rawQuery = args.slice(1).join(' ').trim()
  if (rawQuery.toLowerCase() === 'list') {
    return buildPlayListLines(lang)
  }
  let target: PipAnimationId
  if (!rawQuery) {
    const idx = (PIP_ANIMATION_IDS.indexOf(pip.currentAnimation) + 1) % PIP_ANIMATION_IDS.length
    target = PIP_ANIMATION_IDS[idx]
  } else {
    const resolved = resolvePlayAnimation(rawQuery)
    if (!resolved) {
      return [say(lang, `không tìm thấy hoạt ảnh '${rawQuery}'. chạy 'pip play list' để xem các hoạt ảnh.`, `unknown animation '${rawQuery}'. run 'pip play list' to see the animations.`, 'error')]
    }
    target = resolved
  }
  pip.showPip()
  pip.playAnimation(target)
  if (!isBuddyMoveId(target)) {
    return [say(lang, `[ OK ] đang phát hoạt ảnh PIP: ${target}`, `[ OK ] playing PIP animation: ${target}`, 'sage')]
  }
  const roomAnswer = pip.reducedMotion ? 'still' : requestMove(target)
  if (roomAnswer === 'queued') {
    return [
      say(
        lang,
        `[ OK ] đang phát động tác PIP: ${target} (trên Terminal và trong 01 / lab).`,
        `[ OK ] playing PIP movement: ${target} (on Terminal and in 01 / lab).`,
        'sage',
      ),
    ]
  }
  if (roomAnswer === 'still') {
    return [
      say(
        lang,
        `[ OK ] động tác PIP: ${target} — đang bật giảm chuyển động nên PIP 2D và 3D đứng yên.`,
        `[ OK ] PIP movement: ${target} — reduced motion is on, so 2D and 3D PIP stay still.`,
        'muted',
      ),
    ]
  }
  return [
    say(
      lang,
      `[ OK ] đang phát động tác PIP: ${target} trên Terminal. gõ 'join lab', PIP 3D cũng sẽ diễn cho bạn xem.`,
      `[ OK ] playing PIP movement: ${target} on Terminal. 'join lab' and 3D PIP does it for you too.`,
      'sage',
    ),
  ]
}

const focus: PipCommandHandler = ({ arg1, lang, pip }) => {
  if (arg1 === 'stop') {
    return [stopStudy()
      ? say(lang, '[ OK ] nghỉ học nha. bữa khác mình học tiếp.', "[ OK ] that's it for now. we'll pick it up another time.", 'sage')
      : say(lang, "tụi mình có đang học đâu. 'pip focus 25' là bắt đầu.", "we're not studying yet. 'pip focus 25' gets us going.", 'muted')]
  }
  const minutes = arg1 === undefined ? 25 : Number(arg1)
  if (!isStudyMinutes(minutes)) {
    return [say(lang, `chọn ${STUDY_MINUTES.join(', ')} phút nha, ví dụ 'pip focus 25'.`, `pick ${STUDY_MINUTES.join(', ')} minutes, e.g. 'pip focus 25'.`, 'error')]
  }
  const answer = requestStudy(minutes)
  if (answer === 'running') return [say(lang, "đang học dở mà! 'pip focus stop' nếu muốn nghỉ.", "we're already at it! 'pip focus stop' if you want out.", 'amber')]
  if (answer === 'started') return [say(lang, `[ OK ] ${minutes} phút bắt đầu. tui ngồi yên học chung, hứa không quậy.`, `[ OK ] ${minutes} minutes, starting now. I'll sit still and study too, promise.`, 'sage')]
  pip.proposeSuggestion('join lab', 0.95, 'prior')
  return [say(lang, `[ OK ] ${minutes} phút nha. gõ 'join lab', vô tới nơi là đồng hồ chạy liền.`, `[ OK ] ${minutes} minutes it is. type 'join lab' and the clock starts as you walk in.`, 'sage')]
}

const game: PipCommandHandler = ({ lang, pip }) => {
  const answer = requestHandsGame()
  if (answer === 'opened') {
    rousePip()
    return [say(lang, '[ OK ] Mở oẳn tù tì cùng PIP rồi nè! Giơ tay lên hoặc bấm 1 2 3 chơi nha.', '[ OK ] Rock-paper-scissors with PIP is open! Show your hand or press 1 2 3.', 'sage')]
  }
  if (answer === 'unavailable') {
    return [say(lang, 'Không gian camera đang tạm tắt nên chưa mở bàn chơi được.', 'The camera workspace is currently unavailable.', 'muted')]
  }
  pip.proposeSuggestion('join lab', 0.95, 'prior')
  return [say(lang, "Oẳn tù tì hả, chơi luôn! Gõ 'join lab', vô tới nơi là tui bày bàn sẵn.", "Rock-paper-scissors? You're on! Type 'join lab' and I'll have the table ready.", 'sand')]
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
  home,
  explore,
  follow,
  play,
  focus,
  game,
  mute: dialogue(true),
  unmute: dialogue(false),
  sleep,
  wake,
  hide,
  show,
  auto,
}
