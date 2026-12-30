import { SHELF_BOOKS } from '../../../config/shelfBooks'
import {
  BOOK_IDS,
  BOOK_LESSON_NUMBERS,
  getBookMeta,
  hasLesson,
  nearestLessons,
  resolveBookId,
} from '../../library/bookCatalog'
import { isBookRoomAttached, requestOpenBook } from '../../library/bookChannel'
import { getBookBookmark, getLastBookmark } from '../../library/readingProgress'
import type { BookId } from '../../library/types'
import { say, type LineOut, type PipCommandHandler } from './types'

function parseLessonArg(raw: string | undefined): number | null {
  if (!raw) return null
  const clean = raw.trim().replace(/^#/, '')
  if (!/^\d{1,4}$/.test(clean)) return null
  const n = Number(clean)
  return Number.isInteger(n) && n >= 1 ? n : null
}

function listBooksLines(lang: 'en' | 'vi'): LineOut[] {
  const vi = lang === 'vi'
  const rows: LineOut[] = [
    say(
      lang,
      `Trên kệ trong lab có ${SHELF_BOOKS.length} cuốn sách nè (bạn chưa đọc bài nào):`,
      `There are ${SHELF_BOOKS.length} books on the lab shelf (no bookmark yet):`,
      'sand',
    ),
  ]
  for (const book of SHELF_BOOKS) {
    const id = book.id as BookId
    const count = BOOK_LESSON_NUMBERS[id].length
    rows.push({
      text: vi
        ? `  ${book.name.padEnd(15)} ${book.title.vi} (${count} ${book.unit.vi.toLowerCase()})  ·  pip read ${id} 1`
        : `  ${book.name.padEnd(15)} ${book.title.en} (${count} ${book.unit.en.toLowerCase()}s)  ·  pip read ${id} 1`,
      tone: 'sage',
    })
  }
  rows.push(
    say(
      lang,
      "  gõ 'pip read <sách> [số bài]' để mở thẳng tới bài muốn đọc (vd: pip read python 4, pip read ai20k 12).",
      "  type 'pip read <book> [lesson]' to open a lesson directly (e.g. pip read python 4, pip read ai20k 12).",
      'muted',
    ),
  )
  return rows
}

function openBookAndReply(bookId: BookId, day: number | null, lang: 'en' | 'vi'): LineOut[] {
  const book = getBookMeta(bookId)
  const inRoom = isBookRoomAttached()
  const answer = requestOpenBook({ bookId, day })
  const label = day !== null ? `${book.name} · ${book.unit[lang]} ${day}` : `${book.name} (${lang === 'vi' ? 'Mục lục' : 'Contents'})`

  if (answer === 'opened' || inRoom) {
    return [
      say(
        lang,
        `Mở liền cho bạn: ${label}.`,
        `Opening right now: ${label}.`,
        'sage',
      ),
    ]
  }
  return [
    say(
      lang,
      `Đưa bạn vô 01 / lab rồi mở ${label} liền nha!`,
      `Heading into 01 / lab and opening ${label}!`,
      'sage',
    ),
  ]
}

const read: PipCommandHandler = ({ args, lang, pip }) => {
  // args[0] is 'read'; remaining tokens may be [], [book], [book, lesson], or [book, 'bài'|'lesson'|'day', lesson].
  const rest = args.slice(1).map(s => s.trim()).filter(Boolean)

  if (rest.length === 0) {
    const last = getLastBookmark()
    if (!last) {
      pip.playAnimation('curious')
      return listBooksLines(lang)
    }
    pip.playAnimation('happy')
    return openBookAndReply(last.bookId, last.day, lang)
  }

  const bookId = resolveBookId(rest[0])
  if (!bookId) {
    pip.playAnimation('head_tilt')
    return [
      say(
        lang,
        `Không thấy cuốn '${rest[0]}' trên kệ. Hiện có: ${BOOK_IDS.join(', ')} (vd: pip read python 4).`,
        `No book named '${rest[0]}' on the shelf. Try one of: ${BOOK_IDS.join(', ')} (e.g. pip read python 4).`,
        'error',
      ),
    ]
  }

  if (rest.length === 1) {
    const bookmark = getBookBookmark(bookId)
    pip.playAnimation('happy')
    return openBookAndReply(bookId, bookmark, lang)
  }

  // Allow optional unit word ("pip read python bài 4", "pip read ai20k day 12").
  let lessonToken = rest[1]
  if (rest.length === 3 && /^(?:bài|bai|ngày|ngay|day|lesson)$/i.test(rest[1])) {
    lessonToken = rest[2]
  } else if (rest.length > 2) {
    pip.playAnimation('head_tilt')
    return [
      say(
        lang,
        `cú pháp: 'pip read [${BOOK_IDS.join('|')}] [số bài]' (vd: pip read python 4)`,
        `usage: 'pip read [${BOOK_IDS.join('|')}] [lesson]' (e.g. pip read python 4)`,
        'error',
      ),
    ]
  }

  const day = parseLessonArg(lessonToken)
  if (day === null) {
    pip.playAnimation('head_tilt')
    return [
      say(
        lang,
        `Số bài '${lessonToken}' chưa đúng. Thử kiểu 'pip read ${bookId} 1' nha.`,
        `Invalid lesson number '${lessonToken}'. Try something like 'pip read ${bookId} 1'.`,
        'error',
      ),
    ]
  }

  if (!hasLesson(bookId, day)) {
    const book = getBookMeta(bookId)
    const near = nearestLessons(bookId, day)
    pip.playAnimation('head_tilt')
    if (near.length === 2) {
      return [
        say(
          lang,
          `${book.name} không có ${book.unit.vi} ${day}. Gần nhất là ${book.unit.vi} ${near[0]} và ${book.unit.vi} ${near[1]} — thử 'pip read ${bookId} ${near[0]}' hoặc 'pip read ${bookId} ${near[1]}'.`,
          `${book.name} has no ${book.unit.en} ${day}. The nearest are ${book.unit.en} ${near[0]} and ${book.unit.en} ${near[1]} — try 'pip read ${bookId} ${near[0]}' or 'pip read ${bookId} ${near[1]}'.`,
          'amber',
        ),
      ]
    }
    const only = near[0] ?? 1
    return [
      say(
        lang,
        `${book.name} không có ${book.unit.vi} ${day}. Gần nhất là ${book.unit.vi} ${only} — thử 'pip read ${bookId} ${only}'.`,
        `${book.name} has no ${book.unit.en} ${day}. The nearest is ${book.unit.en} ${only} — try 'pip read ${bookId} ${only}'.`,
        'amber',
      ),
    ]
  }

  pip.playAnimation('happy')
  return openBookAndReply(bookId, day, lang)
}

export const readHandlers: Record<string, PipCommandHandler> = { read }
