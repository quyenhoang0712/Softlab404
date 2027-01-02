import type { Lang } from '../../host'
import { isPipAnimationId } from '../../animation/animations'
import { LEVEL_NAMES, LEVELS, setLevel, type Level, type LeveledGame } from '../../game/level'
import { requestHandsGame } from '../../hands/bridge'
import { getBookMeta, hasLesson, isBookId } from '../../library/bookCatalog'
import { getLastBookmark, lessonToRead } from '../../library/readingProgress'
import type { LessonRef } from '../../library/types'
import { LESSON_QUESTIONS, type QuizScope, requestQuiz } from '../../quiz/bridge'
import { requestSeekGame } from '../../room/seek'
import { BUDDY_MOVE_IDS, isBuddyMoveId, requestMove } from '../../room/labMischief'
import { isStudyMinutes, requestStudy, stopStudy, STUDY_MINUTES } from '../../room/studySession'
import { rousePip } from '../../presence'
import { PIP_ANIMATION_IDS, type PipAnimationId } from '../../types'
import { PIP_MOVE_CATALOG } from '../moveCatalog'
import { say, type LineOut, type PipCommandHandler } from './types'

// PIP's moves and games in the lab, and its settings: 'pip play', 'pip game', 'pip mute'…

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
      `động tác của PIP (${BUDDY_MOVE_IDS.length}):`,
      `PIP movements (${BUDDY_MOVE_IDS.length}):`,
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
  if (pip.reducedMotion || requestMove(target) === 'still') {
    return [say(lang, `[ OK ] ${target}: đang bật giảm chuyển động nên PIP đứng yên.`, `[ OK ] ${target}: reduced motion is on, so PIP stays still.`, 'muted')]
  }
  return [say(lang, `[ OK ] đang phát động tác PIP: ${target}`, `[ OK ] playing PIP movement: ${target}`, 'sage')]
}

/** For whoever has not opened a book yet. */
const FIRST_LESSON: LessonRef = { book: 'python', lesson: 1 }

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
  if (answer === 'changed') return [say(lang, `[ OK ] đổi thành ${minutes} phút, tính lại từ đầu nha.`, `[ OK ] ${minutes} minutes it is, counting from now.`, 'sage')]
  if (answer === 'running') return [say(lang, "đang học dở mà! 'pip focus stop' nếu muốn nghỉ.", "we're already at it! 'pip focus stop' if you want out.", 'amber')]
  if (answer === 'started') {
    const { book, lesson } = lessonToRead() ?? FIRST_LESSON
    const { name, unit } = getBookMeta(book)
    pip.proposeSuggestion(`pip read ${book} ${lesson}`, 0.9, 'prior')
    return [
      say(lang, `[ OK ] ${minutes} phút bắt đầu. Tui ngồi yên học chung, hứa không quậy.`, `[ OK ] ${minutes} minutes, starting now. I'll sit still and study too, promise.`, 'sage'),
      getLastBookmark()
        ? say(lang, `Mình học tiếp ${name} ${unit.vi.toLowerCase()} ${lesson} ha? Hết giờ tui hỏi lại 3 câu.`, `Shall we go on with ${name}, ${unit.en.toLowerCase()} ${lesson}? I'll ask you 3 questions at the end.`)
        : say(lang, `Chưa biết học gì thì thử ${name} ${unit.vi.toLowerCase()} ${lesson} nha? Hết giờ tui hỏi lại 3 câu.`, `Not sure what to study? Try ${name}, ${unit.en.toLowerCase()} ${lesson}. I'll ask you 3 questions at the end.`),
    ]
  }
  return [say(lang, 'cái đồng hồ chưa sẵn sàng, chờ phòng hiện ra xong nha.', "the clock isn't ready yet, wait for the room to finish loading.", 'muted')]
}

/** 'pip seek hard': the games take a level, and keep it. What to say when it is not one. */
function badLevel(game: LeveledGame, arg: string | undefined, lang: Lang): LineOut[] | null {
  if (arg === undefined) return null
  if (!LEVELS.includes(arg as Level)) {
    const names = LEVELS.map(level => lang === 'vi' ? `${level} (${LEVEL_NAMES[level].vi.toLowerCase()})` : level).join(', ')
    return [say(lang, `Chọn mức: ${names}.`, `Pick a level: ${names}.`, 'error')]
  }
  setLevel(game, arg as Level)
  return null
}

const game: PipCommandHandler = ({ arg1, lang }) => {
  const bad = badLevel('rps', arg1, lang)
  if (bad) return bad
  if (requestHandsGame('rps')) {
    rousePip()
    return [say(lang, '[ OK ] Mở oẳn tù tì cùng PIP rồi nè! Giơ tay lên hoặc bấm 1 2 3 chơi nha.', '[ OK ] Rock-paper-scissors with PIP is open! Show your hand or press 1 2 3.', 'sage')]
  }
  return [say(lang, 'Không gian camera đang tạm tắt nên chưa mở bàn chơi được.', 'The camera workspace is currently unavailable.', 'muted')]
}

const says: PipCommandHandler = ({ arg1, lang }) => {
  const bad = badLevel('says', arg1, lang)
  if (bad) return bad
  if (!requestHandsGame('says')) return [say(lang, 'Không gian camera đang tạm tắt nên chưa mở bàn chơi được.', 'The camera workspace is currently unavailable.', 'muted')]
  rousePip()
  return [say(lang, '[ OK ] Chơi “PIP bảo” nha! Chỉ làm theo khi tui nói “PIP bảo” thôi đó.', '[ OK ] Let’s play “PIP says”! Only do it when I say “PIP says”.', 'sage')]
}

const seek: PipCommandHandler = ({ arg1, lang }) => {
  const bad = badLevel('seek', arg1, lang)
  if (bad) return bad
  if (requestSeekGame()) {
    rousePip()
    return [say(lang, '[ OK ] Nhắm mắt lại nha! Tui đi trốn đây!', '[ OK ] Close your eyes! Going to hide now!', 'sage')]
  }
  return [say(lang, 'Phòng 3D chưa sẵn sàng hoặc đang ngủ nên chưa chơi trốn tìm được.', 'The 3D room is unavailable or asleep, so hide and seek cannot start.', 'muted')]
}

/** 'pip quiz' asks what is due, 'pip quiz python 5' about that lesson. */
export function quizScope(book: string | undefined, lesson: string | undefined): QuizScope | null {
  const day = Number(lesson)
  return book && isBookId(book) && hasLesson(book, day) ? { lessons: [{ book, lesson: day }], count: LESSON_QUESTIONS } : null
}

const quiz: PipCommandHandler = ({ args, lang }) => {
  if (args[1] && !quizScope(args[1].toLowerCase(), args[2])) return [say(lang, "Gõ 'pip quiz' để ôn bài tới hẹn, hay 'pip quiz python 5' để ôn một bài.", "Type 'pip quiz' for what is due, or 'pip quiz python 5' for one lesson.", 'error')]
  if (requestQuiz(quizScope(args[1]?.toLowerCase(), args[2]))) {
    rousePip()
    return [say(lang, '[ OK ] Bắt đầu ôn bài cùng PIP nè!', '[ OK ] Starting review with PIP!', 'sage')]
  }
  return [say(lang, 'Mở app PIP trên MacBook trong 01 / lab để ôn bài nha.', 'Open PIP’s app on the MacBook in 01 / lab to review.', 'muted')]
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
  play,
  focus,
  game,
  says,
  seek,
  quiz,
  mute: dialogue(true),
  unmute: dialogue(false),
  sleep,
  wake,
  hide,
  show,
  auto,
}
