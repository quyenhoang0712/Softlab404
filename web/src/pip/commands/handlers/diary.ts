import { diaryDate, diaryEntry, pipDiary } from '../../diary'
import { say, type LineOut, type PipCommandHandler } from './types'

/** 'pip diary' reads the newest entry, 'pip diary 2' the one before it, 'pip diary list' names them all. */
const diary: PipCommandHandler = ({ arg1, lang }) => {
  const days = [...pipDiary.days()].reverse()
  if (!days.length) {
    return [say(lang, 'Sổ còn trắng. chơi với tui một bữa là có trang đầu liền.', 'The book is still blank. Spend a day with me and there will be a first page.', 'muted')]
  }
  if (arg1 === 'list') {
    return [
      say(lang, `Nhật ký của PIP, ${days.length} trang:`, `PIP’s diary, ${days.length} ${days.length === 1 ? 'page' : 'pages'}:`, 'sand'),
      ...days.map((entry, i): LineOut => ({ text: `  ${String(i + 1).padStart(2)}  ${diaryDate(entry.day, lang)}`, tone: 'default' })),
      say(lang, "  'pip diary 2' là đọc trang số 2.", "  'pip diary 2' reads page 2.", 'muted'),
    ]
  }
  const page = arg1 === undefined ? 1 : Number(arg1)
  const entry = Number.isInteger(page) ? days[page - 1] : undefined
  if (!entry) return [say(lang, `Không có trang đó. Sổ có ${days.length} trang, 'pip diary list' để coi.`, `No such page. There are ${days.length}; 'pip diary list' shows them.`, 'error')]
  return [
    say(lang, `Nhật ký của PIP · ${diaryDate(entry.day, lang)} · ngày thứ ${entry.nth}`, `PIP’s diary · ${diaryDate(entry.day, lang)} · day ${entry.nth}`, 'sand'),
    ...diaryEntry(entry, lang).map((text): LineOut => ({ text: `  ${text}`, tone: 'default' })),
    ...(page === 1 && days.length > 1 ? [say(lang, "  'pip diary 2' là trang trước đó.", "  'pip diary 2' is the page before.", 'muted')] : []),
  ]
}

export const diaryHandlers: Record<string, PipCommandHandler> = { diary }
