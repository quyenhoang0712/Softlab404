import type { Lang } from '../host'
import { dayName, loadNotes, loadTasks, type Notes, type Task } from '../host/notes'
import { pickReply } from '../tutor/replies'
import { TUTOR_STATE_TO_ANIMATION, type PipTutorAnimationState } from '../tutor/tutorAnimations'
import type { TutorResponse } from '../tutor/tutorEngine'
import { parseNoteQuestion, type NoteQuestion, type TimeScope } from './noteQuestion'
import { searchNotes } from './noteSearch'

const MAX_QUOTED_LINES = 6
const MAX_QUOTE_CHARS = 92
const EN_SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const

const noteLinesOf = (text: string | undefined): string[] =>
  text ? text.split(/\r?\n/).map(line => line.trim()).filter(Boolean) : []
const sortedNoteDays = (notes: Notes): string[] =>
  Object.keys(notes).filter(day => noteLinesOf(notes[day]).length > 0).sort()
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const inTimeScope = (day: string, s: TimeScope) => (s.kind === 'day' ? day === s.day : day >= s.from && day <= s.to)
const formatDatedLines = (items: readonly { day: string; line: string }[], lang: Lang) =>
  items.map(item => ({ text: `  ${shortDay(item.day, lang)}  ${shortenQuote(item.line, 80)}` }))

/** Shortens a verbatim note line at a word boundary with "…", never rephrasing it. */
export function shortenQuote(text: string, maxChars = MAX_QUOTE_CHARS): string {
  const clean = text.trim()
  if (clean.length <= maxChars) return clean
  const slice = clean.slice(0, maxChars - 1)
  const space = slice.lastIndexOf(' ')
  return `${(space >= Math.floor(maxChars * 0.4) ? slice.slice(0, space) : slice).trimEnd()}…`
}

function shortDay(day: string, lang: Lang): string {
  const [year, month, date] = day.split('-').map(Number)
  return lang === 'en' ? `${date} ${EN_SHORT_MONTHS[month - 1] ?? month} ${year}` : `${date}/${month}/${year}`
}

function scopeLabel(scope: TimeScope, lang: Lang): string {
  const vi = lang === 'vi'
  if (scope.kind === 'day') return vi ? `Ngày ${shortDay(scope.day, 'vi')}` : `on ${shortDay(scope.day, 'en')}`
  if (scope.period === 'month') {
    const [year, month] = scope.from.split('-').map(Number)
    return vi ? `Tháng ${month}/${year}` : `in ${EN_SHORT_MONTHS[month - 1] ?? month} ${year}`
  }
  const labels = {
    this_week: ['Tuần này', 'this week'], last_week: ['Tuần trước', 'last week'],
    this_month: ['Tháng này', 'this month'], last_month: ['Tháng trước', 'last month'],
  } as const
  return labels[scope.period][vi ? 0 : 1]
}

function moreFooter(more: number, unit: 'line' | 'task', lang: Lang): string {
  if (lang === 'vi') return `  Còn ${more} ${unit === 'task' ? 'việc' : 'dòng'} nữa trong sổ trên kệ ở 01 / lab.`
  return `  ${more} more ${unit}${more === 1 ? '' : 's'} in the notebook on the lab shelf.`
}

/** One builder for every notebook reply: opening, body lines, optional footer, spoken bubble, and command. */
function buildReply(
  openingKey: string, body: TutorResponse['lines'], spoken: string, lang: Lang, more = 0,
  opts?: { unit?: 'line' | 'task'; command?: string | null; state?: PipTutorAnimationState },
): TutorResponse {
  const lines: TutorResponse['lines'] = [{ text: pickReply(openingKey)![lang], tone: 'sand' }, ...body]
  if (more > 0) lines.push({ text: moreFooter(more, opts?.unit ?? 'line', lang), tone: 'muted' })
  const state = opts?.state ?? 'explaining'
  return {
    lines, spoken,
    suggestedCommand: opts?.command !== undefined ? opts.command : more > 0 ? 'join lab' : null,
    tutorState: state, animation: TUTOR_STATE_TO_ANIMATION[state],
  }
}

function emptyShelfReply(kind: 'notes' | 'tasks', lang: Lang): TutorResponse {
  const vi = lang === 'vi'
  const where = vi
    ? `  Sổ nằm trên kệ trong 01 / lab, gõ 'join lab' vô ${kind === 'tasks' ? 'thêm việc' : 'ghi'} nha.`
    : "  The notebook sits on the shelf in 01 / lab; try 'join lab'."
  const spoken = kind === 'tasks'
    ? (vi ? "Bảng việc đang trống trơn. Sổ nằm trên kệ ở 01 / lab, gõ 'join lab' nha." : "Your task list is empty. The notebook sits on the lab shelf — try 'join lab'.")
    : (vi ? "Sổ học đang trống trơn. Nó nằm trên kệ ở 01 / lab, gõ 'join lab' vô ghi nha." : "Your notebook is empty. It sits on the shelf in 01 / lab — try 'join lab'.")
  return buildReply(kind === 'tasks' ? 'notes:tasks:empty' : 'notes:empty', [{ text: where, tone: 'muted' }], spoken, lang, 0, { command: 'join lab', state: 'understanding' })
}

/** Handles "nothing at that time, the nearest is …" for day, week, and month. */
function answerTimeMiss(scope: TimeScope, notes: Notes, allDays: string[], lang: Lang): TutorResponse {
  const vi = lang === 'vi', latest = allDays[allDays.length - 1], label = scopeLabel(scope, lang)
  return buildReply(
    scope.kind === 'day' ? 'notes:day:miss' : 'notes:range:miss',
    [
      { text: vi ? `  ${label} sổ trống. Gần nhất là ${shortDay(latest, 'vi')}:` : `  Nothing written ${label}. Nearest entry is ${shortDay(latest, 'en')}:`, tone: 'muted' },
      { text: `  ${shortenQuote(noteLinesOf(notes[latest])[0])}` },
    ],
    vi ? `${label} sổ trống. Gần nhất bạn có ghi vào ${shortDay(latest, 'vi')}.` : `Nothing written ${label}. Latest note is ${shortDay(latest, 'en')}.`,
    lang, 0, { state: 'understanding' },
  )
}

function quoteSingleDay(openingKey: string, day: string, linesOfDay: string[], spoken: string, lang: Lang): TutorResponse {
  const shown = linesOfDay.slice(0, MAX_QUOTED_LINES)
  return buildReply(
    openingKey,
    [{ text: `  ${dayName(day, lang)}`, tone: 'sage' }, ...shown.map(line => ({ text: `  ${shortenQuote(line)}` }))],
    spoken, lang, linesOfDay.length - shown.length,
  )
}

function answerRange(scope: Extract<TimeScope, { kind: 'range' }>, notes: Notes, allDays: string[], lang: Lang): TutorResponse {
  if (allDays.length === 0) return emptyShelfReply('notes', lang)
  const matchedDays = allDays.filter(d => d >= scope.from && d <= scope.to)
  if (matchedDays.length === 0) return answerTimeMiss(scope, notes, allDays, lang)

  // Spread the 6-line cap round-robin across days (newest first) so every day shows up.
  const perDay = [...matchedDays].reverse().map(day => ({ day, lines: noteLinesOf(notes[day]) }))
  const totalLines = perDay.reduce((sum, entry) => sum + entry.lines.length, 0)
  const picked: { day: string; line: string; lineIdx: number }[] = []
  for (let idx = 0; picked.length < MAX_QUOTED_LINES; idx++) {
    const before = picked.length
    for (const e of perDay) if (idx < e.lines.length && picked.length < MAX_QUOTED_LINES) picked.push({ day: e.day, line: e.lines[idx], lineIdx: idx })
    if (picked.length === before) break
  }
  picked.sort((a, b) => (b.day !== a.day ? b.day.localeCompare(a.day) : a.lineIdx - b.lineIdx))

  const label = scopeLabel(scope, lang)
  const spoken = lang === 'vi'
    ? `${label} bạn ghi ${matchedDays.length} ngày (${totalLines} dòng). Tui trích nguyên văn bên dưới.`
    : `You wrote ${plural(matchedDays.length, 'day', 'days')} (${plural(totalLines, 'line', 'lines')}) ${label}. Quoted below.`
  return buildReply('notes:range', formatDatedLines(picked, lang), spoken, lang, totalLines - picked.length)
}

function answerSubject(
  subject: string, asksWhen: boolean, within: TimeScope | undefined, notes: Notes, allDays: string[], lang: Lang,
): TutorResponse {
  const vi = lang === 'vi'
  if (allDays.length === 0) return emptyShelfReply('notes', lang)

  const allMatches = searchNotes(notes, subject)
  const scoped = within ? allMatches.filter(m => inTimeScope(m.day, within)) : allMatches

  if (within && scoped.length === 0 && allMatches.length > 0) {
    const shown = allMatches.slice(0, MAX_QUOTED_LINES), label = scopeLabel(within, lang)
    return buildReply(
      'notes:subject:elsewhere',
      [{ text: vi ? `  ${label} không thấy, nhưng bạn có ghi ở đây:` : `  Not ${label}, but you wrote about it here:`, tone: 'muted' }, ...formatDatedLines(shown, lang)],
      vi ? `${label} không thấy, nhưng bạn có ghi hôm ${shortDay(shown[0].day, 'vi')}.` : `Not ${label}, but you wrote about it on ${shortDay(shown[0].day, 'en')}.`,
      lang, allMatches.length - shown.length,
    )
  }

  if (scoped.length === 0) {
    const latest = allDays[allDays.length - 1], n = allDays.length
    return buildReply(
      'notes:subject:miss',
      [{ text: vi ? `  Sổ đang có ${n} ngày, gần nhất là ${shortDay(latest, 'vi')}.` : `  Your notebook has ${plural(n, 'day', 'days')}; latest is ${shortDay(latest, 'en')}.`, tone: 'muted' }],
      vi ? `Tui lục hết ${n} ngày sổ mà chưa thấy chỗ nào khớp. Gần nhất là ${shortDay(latest, 'vi')}.` : `Checked all ${plural(n, 'day', 'days')} and found no match. Latest note is ${shortDay(latest, 'en')}.`,
      lang, 0, { state: 'understanding' },
    )
  }

  const shown = scoped.slice(0, MAX_QUOTED_LINES), topDay = shortDay(shown[0].day, lang)
  const spoken = asksWhen
    ? (vi ? `Bạn có ghi vào hôm ${topDay} nè. Tui trích nguyên văn bên dưới rồi.` : `You wrote about it on ${topDay}. I quoted the line below.`)
    : (vi ? `Tui thấy ${scoped.length} dòng khớp, mới nhất hôm ${topDay}. Tui trích bên dưới rồi.` : `Found ${plural(scoped.length, 'matching line', 'matching lines')}, top from ${topDay}. Quoted below.`)
  return buildReply(asksWhen ? 'notes:when' : 'notes:subject', formatDatedLines(shown, lang), spoken, lang, scoped.length - shown.length)
}

function answerTasks(filter: 'todo' | 'done' | 'all', tasks: readonly Task[], lang: Lang): TutorResponse {
  const vi = lang === 'vi', valid = tasks.filter(t => t.text.trim().length > 0)
  if (valid.length === 0) return emptyShelfReply('tasks', lang)
  const todo = valid.filter(t => !t.done), done = valid.filter(t => t.done)
  if (filter === 'todo' && todo.length === 0) {
    return buildReply(
      'notes:tasks:all_done',
      [{ text: vi ? `  Bạn đã gạch xong cả ${done.length} việc trong sổ rồi đó.` : `  All ${plural(done.length, 'task', 'tasks')} in your notebook are ticked off.`, tone: 'sage' }],
      vi ? `Xong sạch cả ${done.length} việc rồi, không còn gì treo hết! Giỏi ghê.` : `All ${plural(done.length, 'task is', 'tasks are')} done, nothing left! Nice work.`,
      lang, 0, { state: 'encouraging' },
    )
  }
  if (filter === 'done' && done.length === 0) {
    return buildReply(
      'notes:tasks:none_done',
      [{ text: vi ? `  Còn ${todo.length} việc đang chờ bạn tick xong trong sổ.` : `  ${plural(todo.length, 'task is', 'tasks are')} still waiting to be ticked off.`, tone: 'muted' }],
      vi ? `Chưa có việc nào đánh dấu xong hết, còn ${todo.length} việc đang chờ đó.` : `No tasks marked done yet, ${todo.length} still waiting.`,
      lang, 0, { state: 'understanding' },
    )
  }
  const list = filter === 'todo' ? todo : filter === 'done' ? done : [...todo, ...done]
  const shown = list.slice(0, MAX_QUOTED_LINES)
  const spoken = filter === 'todo'
    ? (vi ? `Bạn còn ${todo.length} việc chưa làm trong sổ. Tui liệt kê bên dưới rồi.` : `You have ${plural(todo.length, 'task', 'tasks')} left to do. Listed below.`)
    : filter === 'done'
      ? (vi ? `Bạn xong được ${done.length} việc rồi đó! Tui liệt kê bên dưới cho coi.` : `You have finished ${plural(done.length, 'task', 'tasks')}! Listed below.`)
      : (vi ? `Sổ có ${valid.length} việc, bạn xong ${done.length} việc rồi. Tui liệt kê bên dưới.` : `Your notebook has ${plural(valid.length, 'task', 'tasks')}, ${done.length} done. Listed below.`)
  return buildReply(`notes:tasks:${filter}`, shown.map(t => ({ text: `  [${t.done ? 'x' : ' '}] ${shortenQuote(t.text, 84)}` })), spoken, lang, list.length - shown.length, { unit: 'task' })
}

/** Pure formatter from a parsed note question + snapshot of browser notes/tasks to a TutorResponse. */
export function answerNoteQuestion(question: NoteQuestion, notes: Notes, tasks: readonly Task[], lang: Lang): TutorResponse {
  const allDays = sortedNoteDays(notes), vi = lang === 'vi'
  switch (question.kind) {
    case 'day': {
      if (allDays.length === 0) return emptyShelfReply('notes', lang)
      const lines = noteLinesOf(notes[question.day])
      if (lines.length === 0) return answerTimeMiss({ kind: 'day', day: question.day }, notes, allDays, lang)
      const spoken = vi ? `Hôm ${shortDay(question.day, 'vi')} bạn ghi ${lines.length} dòng. Tui trích nguyên văn bên dưới rồi.` : `You wrote ${plural(lines.length, 'line', 'lines')} on ${shortDay(question.day, 'en')}. Quoted below.`
      return quoteSingleDay('notes:day', question.day, lines, spoken, lang)
    }
    case 'range': return answerRange(question, notes, allDays, lang)
    case 'latest': {
      if (allDays.length === 0) return emptyShelfReply('notes', lang)
      const prior = question.before ? allDays.filter(d => d < question.before!) : allDays
      const latest = (prior.length > 0 ? prior : allDays).at(-1)!
      const lines = noteLinesOf(notes[latest])
      const spoken = vi ? `Gần nhất là ${shortDay(latest, 'vi')}, có ${lines.length} dòng. Tui trích nguyên văn bên dưới.` : `Your latest note is ${shortDay(latest, 'en')}, ${plural(lines.length, 'line', 'lines')}. Quoted below.`
      return quoteSingleDay('notes:latest', latest, lines, spoken, lang)
    }
    case 'subject': return answerSubject(question.subject, question.asksWhen, question.within, notes, allDays, lang)
    case 'tasks': return answerTasks(question.filter, tasks, lang)
    case 'summary': {
      if (allDays.length === 0) return emptyShelfReply('notes', lang)
      const n = allDays.length, first = allDays[0], last = allDays[n - 1]
      const body: TutorResponse['lines'] = [{
        text: n === 1
          ? (vi ? `  Bạn ghi được 1 ngày: ${shortDay(last, 'vi')}.` : `  You have written 1 day: ${shortDay(last, 'en')}.`)
          : (vi ? `  Bạn ghi được ${n} ngày, từ ${shortDay(first, 'vi')} đến ${shortDay(last, 'vi')}.` : `  You have written ${n} days, from ${shortDay(first, 'en')} to ${shortDay(last, 'en')}.`),
      }]
      const validTasks = tasks.filter(t => t.text.trim().length > 0)
      if (validTasks.length > 0) {
        const done = validTasks.filter(t => t.done).length
        body.push({ text: vi ? `  Bảng việc: đã xong ${done}/${validTasks.length}.` : `  Task list: ${done}/${validTasks.length} done.`, tone: 'muted' })
      }
      const spoken = vi ? `Bạn ghi được ${n} ngày rồi, gần nhất là ${shortDay(last, 'vi')}.` : `You have written ${plural(n, 'day', 'days')} so far, latest on ${shortDay(last, 'en')}.`
      return buildReply('notes:summary', body, spoken, lang)
    }
  }
}

/**
 * Answers a question from the visitor's local study notebook if it is one; returns null otherwise.
 * Reads localStorage only after recognising a personal-notes question; never writes or logs anything.
 */
export function answerFromNotes(query: string, lang: Lang, now: Date = new Date()): TutorResponse | null {
  const question = parseNoteQuestion(query, now)
  if (!question) return null
  const notes = question.kind === 'tasks' ? {} : loadNotes()
  const tasks = question.kind === 'tasks' || question.kind === 'summary' ? loadTasks() : []
  return answerNoteQuestion(question, notes, tasks, lang)
}
