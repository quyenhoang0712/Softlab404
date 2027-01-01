import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { reportPopup } from '../../../pip/host/popups'
import type { Lang } from '../../../shared/i18n'
import { useVision } from '../VisionContext'
import type { Ctx, PageInk, Side } from './book'
import { cut, lineAt, linesOf } from './lines'
import { BookFrame, type FootLink, type Layer } from './NotebookView'
import { BOX, checkbox, cross, font, heading, INK, LINE, lineTop, strike, TEXT, textX, write } from './paper'
import { dayName, dayOf, loadNotes, NOTE_MAX, saveNotes, studyPages, TASK_WIDTH, TASK_X, type Notes, type StudyPage } from './study'
import { addTask, loadTasks, saveTasks, TASK_MAX_LENGTH, toggleTask, type Task } from './tasks'

/** This much written about today is worth a word from PIP. */
const A_FEW_WORDS = 40

const spreadOf = (page: number) => Math.floor(page / 2)
const sideOf = (page: number): Side => page % 2 ? 'right' : 'left'
const one = (text: string) => text.replace(/\s*\n\s*/g, ' ')

const WORDS = {
  about: {
    vi: ['Sổ học', 'Trang bên phải là việc cần làm. Viết vào dòng trống, xong thì tick.', 'Lật sang là trang hôm nay: mình vừa học được gì, ghi vài dòng cho nhớ.', 'Mỗi ngày một trang. Lật lại lúc nào cũng được.', 'Chỉ trình duyệt này giữ sổ, không ai khác đọc được.'],
    en: ['Study notes', 'On the right is what to do. Write on the empty line, and tick it once done.', 'Turn the page for today: a few lines about what you have just learned.', 'Every day has a page of its own. Leaf back whenever you like.', 'Only this browser keeps the notebook. Nobody else can read it.'],
  },
  tasks: { vi: 'Việc cần làm', en: 'To do' },
  none: { vi: 'Chưa có việc nào.', en: 'Nothing to do yet.' },
  allDone: { vi: 'Xong hết rồi!', en: 'All done!' },
  clear: { vi: 'Dọn việc đã xong', en: 'Clear finished' },
  write: { vi: 'Viết việc mới ở đây…', en: 'Write the next one here…' },
  newTask: { vi: 'Việc mới', en: 'New task' },
  learned: { vi: 'Hôm nay học được gì', en: 'What I learned today' },
  learnedThen: { vi: 'Hôm đó học được gì', en: 'What I learned that day' },
  today: { vi: 'Hôm nay mình học được…', en: 'Today I learned…' },
  toToday: { vi: 'Trang hôm nay', en: 'Today’s page' },
  toTasks: { vi: 'Việc cần làm', en: 'To do' },
  lost: { vi: 'Trình duyệt này không lưu được. Đóng sổ là mất.', en: 'This browser cannot save. It is gone once you leave.' },
} as const

const left = (tasks: readonly Task[], lang: Lang) => {
  const open = tasks.filter(({ done }) => !done).length
  if (!tasks.length) return WORDS.none[lang]
  if (!open) return WORDS.allDone[lang]
  return lang === 'vi' ? `Còn ${open} việc` : `${open} left`
}

/** On the line under the heading, at the right: throws out what is done. */
const CLEAR = { width: 150, height: 28, y: 57 }

/** What is on a page, to paint. */
function inkOf(page: StudyPage, side: Side, { tasks, draft, today, lang, kept }: { tasks: readonly Task[]; draft: string; today: string; lang: Lang; kept: boolean }): PageInk {
  const x = textX(side)
  switch (page.kind) {
    case 'about': return {
      key: 'about',
      paint: ctx => {
        const [title, ...paragraphs] = WORDS.about[lang]
        heading(ctx, side, title)
        let row = 0
        for (const paragraph of paragraphs) {
          for (const line of cut(paragraph, linesOf(paragraph, TEXT.width))) write(ctx, line, x, lineTop(row++), { color: INK.soft })
          row++
        }
      },
    }
    case 'tasks': {
      const note = left(tasks, lang), clears = tasks.some(({ done }) => done)
      return {
        key: JSON.stringify(['tasks', page.rows, note, clears]),
        paint: ctx => {
          heading(ctx, side, WORDS.tasks[lang], note)
          if (clears) {
            write(ctx, WORDS.clear[lang], x + TEXT.width, 58, { size: 15, color: INK.soft, align: 'right' })
            ctx.fillStyle = 'rgba(108, 114, 134, 0.55)'
            ctx.font = font(15)
            const wide = ctx.measureText(WORDS.clear[lang]).width
            ctx.fillRect(x + TEXT.width - wide, 82, wide, 1)
          }
          for (const { task, row, lines } of page.rows) {
            if (task) checkbox(ctx, x, lineTop(row), task.done)
            else if (!draft) write(ctx, WORDS.write[lang], x + TASK_X, lineTop(row), { color: INK.pencil })
            lines.forEach((line, i) => writeTask(ctx, line, x + TASK_X, lineTop(row + i), task?.done ?? false))
            if (task) cross(ctx, x + TEXT.width - 9, lineTop(row) + 14)
          }
        },
      }
    }
    case 'day': {
      const { day, part, lines } = page
      const now = day === today
      const date = dayName(day, lang) + (part ? ` (${lang === 'vi' ? 'trang' : 'page'} ${part + 1})` : '')
      const empty = now && part === 0 && lines.length === 1 && !lines[0]
      return {
        key: JSON.stringify([day, part, lines, now, kept]),
        paint: ctx => {
          heading(ctx, side, WORDS[now ? 'learned' : 'learnedThen'][lang], now && !kept ? WORDS.lost[lang] : date)
          if (empty) write(ctx, WORDS.today[lang], x, lineTop(0), { color: INK.pencil })
          lines.forEach((line, i) => write(ctx, line, x, lineTop(i)))
        },
      }
    }
    case 'blank': return { key: 'blank', paint: () => {} }
  }
}

function writeTask(ctx: Ctx, line: string, x: number, top: number, done: boolean) {
  write(ctx, line, x, top, { color: done ? INK.soft : INK.pen })
  if (done && line) strike(ctx, x, top, ctx.measureText(line.trimEnd()).width)
}

/** The notebook on the desk: the list of things to do on its first pages, then a page for what each day taught. */
/** `atToday`: taken out to write down what was just learned, it opens there rather than at the tasks. */
export function StudyBook({ in3d, atToday, onClose }: { in3d: boolean; atToday: boolean; onClose: () => void }) {
  const { lang } = useVision()
  const [tasks, setTasks] = useState<readonly Task[]>(loadTasks)
  const [draft, setDraft] = useState('')
  const [notes, setNotes] = useState<Notes>(loadNotes)
  const [kept, setKept] = useState(true)
  const [today] = useState(() => dayOf(new Date()))
  const [spread, setSpread] = useState(() => atToday
    ? spreadOf(studyPages({ tasks, draft, notes, today }, linesOf).findIndex(page => page.kind === 'day' && page.day === today))
    : 0)
  /** The page of a day the caret is on, by day: its field lies there. */
  const [parts, setParts] = useState<Readonly<Record<string, number>>>({})
  /** What takes the keyboard on a page that has both: the empty line of the list, or today. */
  const [writing, setWriting] = useState<'draft' | 'day'>(atToday ? 'day' : 'draft')
  const praisedRef = useRef(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const pages = studyPages({ tasks, draft, notes, today }, linesOf)
  const spreads = pages.length / 2
  const shown = Math.min(spread, spreads - 1)
  const pageOfDay = (all: readonly StudyPage[], day: string, part: number) => all.findIndex(page => page.kind === 'day' && page.day === day && page.part === part)

  const change = (next: readonly Task[]) => {
    setTasks(next)
    saveTasks(next)
  }
  /** To the page the empty line is on, which may have moved over. */
  const followDraft = (nextTasks: readonly Task[], nextDraft: string) => {
    const all = studyPages({ tasks: nextTasks, draft: nextDraft, notes, today }, linesOf)
    setWriting('draft')
    setSpread(spreadOf(all.filter(({ kind }) => kind === 'about' || kind === 'tasks').length - 1))
  }
  const writeDraft = (text: string) => {
    setDraft(text)
    followDraft(tasks, text)
  }
  const add = (text: string): readonly Task[] => {
    const next = addTask(tasks, text, `${Date.now()}-${tasks.length}`)
    if (next === tasks) return tasks
    change(next)
    setDraft('')
    reportPopup({ kind: 'taskAdded' })
    return next
  }
  // What was written last is kept though Enter was never pressed.
  const draftRef = useRef({ tasks, draft })
  draftRef.current = { tasks, draft }
  useEffect(() => () => {
    const now = draftRef.current
    if (now.draft.trim()) saveTasks(addTask(now.tasks, now.draft, `${Date.now()}-${now.tasks.length}`))
  }, [])

  const toggle = (task: Task) => {
    const next = toggleTask(tasks, task.id)
    change(next)
    if (!task.done) reportPopup({ kind: 'taskDone', left: next.filter(({ done }) => !done).length })
  }
  /** The field of the task before or after, its caret at the near end. */
  const step = (from: HTMLTextAreaElement, by: 1 | -1) => {
    const fields = [...rootRef.current!.querySelectorAll<HTMLTextAreaElement>('textarea[data-task]')]
    const to = fields[fields.indexOf(from) + by]
    if (!to) return false
    to.focus({ preventScroll: true })
    const caret = by > 0 ? 0 : to.value.length
    to.setSelectionRange(caret, caret)
    return true
  }
  const taskKey = (event: KeyboardEvent<HTMLTextAreaElement>, task: Task | null) => {
    if (event.nativeEvent.isComposing) return
    const field = event.currentTarget
    const { value, selectionStart, selectionEnd } = field
    const rows = linesOf(value, TASK_WIDTH)
    if (event.key === 'Enter') {
      event.preventDefault()
      if (task) step(field, 1)
      else followDraft(add(value), '')
    } else if (event.key === 'Backspace' && !value) {
      event.preventDefault()
      if (!step(field, -1)) step(field, 1)
      if (task) change(tasks.filter(({ id }) => id !== task.id))
    } else if (selectionStart === selectionEnd && ((event.key === 'ArrowUp' && lineAt(rows, selectionStart) === 0 && step(field, -1))
      || (event.key === 'ArrowDown' && lineAt(rows, selectionStart) === rows.length - 1 && step(field, 1)))) event.preventDefault()
  }

  /** The caret of a day's field is at `caret`: the page it is on is the one to see. */
  const follow = (day: string, text: string, caret: number, all: readonly StudyPage[]) => {
    const part = Math.floor(lineAt(linesOf(text, TEXT.width), caret) / TEXT.rows)
    setParts(now => now[day] === part ? now : { ...now, [day]: part })
    const page = pageOfDay(all, day, part)
    if (page >= 0) setSpread(spreadOf(page))
  }
  const writeDay = (day: string, text: string, caret: number) => {
    const next = { ...notes, [day]: text }
    setNotes(next)
    setKept(saveNotes(next))
    follow(day, text, caret, studyPages({ tasks, draft, notes: next, today }, linesOf))
    if (day === today && !praisedRef.current && text.trim().length >= A_FEW_WORDS) {
      praisedRef.current = true
      reportPopup({ kind: 'noteWritten' })
    }
  }

  const visible = ([2 * shown, 2 * shown + 1] as const).map(i => ({ page: pages[i], side: sideOf(i) }))
  const todayAt = spreadOf(pageOfDay(pages, today, 0))
  const foot = (at: number, side: Side): FootLink | null => {
    const page = pages[2 * at + (side === 'right' ? 1 : 0)]
    if (side === 'right' && page && at < todayAt) return { text: WORDS.toToday[lang], spread: todayAt }
    return side === 'left' && at > 0 ? { text: WORDS.toTasks[lang], spread: 0 } : null
  }

  return (
    <div ref={rootRef} className="notebook-root">
      <BookFrame
        object="notebook"
        in3d={in3d}
        spread={shown}
        spreads={spreads}
        foot={foot}
        ink={(at, side) => {
          const page = pages[2 * at + (side === 'right' ? 1 : 0)]
          return page ? inkOf(page, side, { tasks, draft, today, lang, kept }) : { key: '', paint: () => {} }
        }}
        write={writing}
        onTurn={to => {
          setWriting('day')
          setSpread(to)
        }}
        onClose={onClose}
      >
        {layer => <>
          {visible.map(({ page, side }) => page.kind === 'about' ? (
          <div key="about" className="sr-only">{WORDS.about[lang].map(words => <p key={words}>{words}</p>)}</div>
        ) : page.kind === 'tasks' ? (
          <Tasks key={`tasks-${page.part}`} {...{ layer, side, page, lang, tasks, draft, toggle, taskKey }}
            onClear={() => change(tasks.filter(({ done }) => !done))}
            onRemove={task => change(tasks.filter(({ id }) => id !== task.id))}
            onWrite={(task, text) => task ? change(tasks.map(one => one.id === task.id ? { ...one, text } : one)) : writeDraft(text)}
          />
        ) : null)}
          {[...new Set(visible.flatMap(({ page }) => page.kind === 'day' ? [page.day] : []))].map(day => {
          const here = visible.flatMap(({ page, side }) => page.kind === 'day' && page.day === day ? [{ part: page.part, side }] : [])
          const on = here.find(({ part }) => part === (parts[day] ?? -1)) ?? here[here.length - 1]
          return (
            <Day key={day} layer={layer} day={day} text={notes[day] ?? ''} on={on} other={here.find(one => one !== on)} label={`${WORDS[day === today ? 'learned' : 'learnedThen'][lang]}, ${dayName(day, lang)}`}
              first={day === today} onWrite={(text, caret) => writeDay(day, text, caret)} onCaret={caret => follow(day, notes[day] ?? '', caret, pages)}
            />
          )
        })}
        </>}
      </BookFrame>
    </div>
  )
}

function Tasks({ layer, side, page, lang, tasks, draft, toggle, taskKey, onClear, onRemove, onWrite }: {
  layer: Layer
  side: Side
  page: Extract<StudyPage, { kind: 'tasks' }>
  lang: Lang
  tasks: readonly Task[]
  draft: string
  toggle: (task: Task) => void
  taskKey: (event: KeyboardEvent<HTMLTextAreaElement>, task: Task | null) => void
  onClear: () => void
  onRemove: (task: Task) => void
  onWrite: (task: Task | null, text: string) => void
}) {
  const x = textX(side)
  const vi = lang === 'vi'
  return layer({
    side,
    children: (
      <>
        <h2 className="sr-only">{WORDS.tasks[lang]}: {left(tasks, lang)}</h2>
        {tasks.some(({ done }) => done) && (
          <button type="button" className="notebook-press" style={{ left: x + TEXT.width - CLEAR.width, top: CLEAR.y, width: CLEAR.width, height: CLEAR.height }} onClick={onClear}>{WORDS.clear[lang]}</button>
        )}
        {page.rows.map(({ task, row, lines }) => (
          <div key={task?.id ?? 'draft'}>
            {task && <input type="checkbox" className="notebook-tick" style={{ left: x - 5, top: lineTop(row), width: BOX + 10, height: LINE }} checked={task.done} onChange={() => toggle(task)} aria-label={task.text} />}
            <textarea
              className="notebook-field"
              style={{ left: x + TASK_X, top: lineTop(row), width: TASK_WIDTH, height: lines.length * LINE }}
              value={task ? task.text : draft}
              maxLength={TASK_MAX_LENGTH}
              rows={1}
              spellCheck={false}
              autoComplete="off"
              data-task=""
              data-write={task ? undefined : 'draft'}
              aria-label={task ? (vi ? `Sửa: ${task.text}` : `Edit: ${task.text}`) : WORDS.newTask[lang]}
              onChange={event => onWrite(task, one(event.target.value))}
              onKeyDown={event => taskKey(event, task)}
              onBlur={() => { if (task && !task.text.trim()) onRemove(task) }}
            />
            {task && <button type="button" className="notebook-press" style={{ left: x + TEXT.width - 22, top: lineTop(row) + 1, width: 26, height: LINE - 2 }} onClick={() => onRemove(task)}>{vi ? `Xoá: ${task.text}` : `Delete: ${task.text}`}</button>}
          </div>
        ))}
      </>
    ),
  })
}

/** Across to the nearest gap between two letters of the line. */
function gapAt(line: string, x: number): number {
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) return line.length
  ctx.font = font()
  let best = 0, off = Infinity
  for (let i = 0; i <= line.length; i++) {
    const far = Math.abs(ctx.measureText(line.slice(0, i)).width - x)
    if (far < off) [best, off] = [i, far]
  }
  return best
}

/**
 * All a day has to say is one field, as long as it takes; the page is a window on it. So the caret, what is marked and
 * what is undone go over the end of a page as if there were none. A press on the day's other page brings it over there.
 */
function Day({ layer, day, text, on, other, label, first, onWrite, onCaret }: {
  layer: Layer
  day: string
  text: string
  on: { part: number; side: Side }
  other?: { part: number; side: Side }
  label: string
  /** Writing starts here. */
  first: boolean
  onWrite: (text: string, caret: number) => void
  onCaret: (caret: number) => void
}) {
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const starts = linesOf(text, TEXT.width)
  const tall = TEXT.rows * LINE
  const ends = Math.floor((starts.length - 1) / TEXT.rows)
  const box = (side: Side) => ({ left: textX(side), top: TEXT.top, width: TEXT.width, height: tall })
  const over = (event: PointerEvent<HTMLDivElement>) => {
    if (!other || event.button !== 0) return
    event.preventDefault()
    const { offsetX, offsetY } = event.nativeEvent
    const lines = cut(text, starts)
    const row = Math.min(lines.length - 1, other.part * TEXT.rows + Math.floor(offsetY / LINE))
    const caret = starts[row] + gapAt(lines[row], offsetX)
    fieldRef.current?.focus({ preventScroll: true })
    fieldRef.current?.setSelectionRange(caret, caret)
    onCaret(caret)
  }
  return (
    <div data-day={day}>
      {layer({
        side: on.side,
        children: (
          <div className="notebook-window" style={box(on.side)}>
            <textarea
              ref={fieldRef}
              className="notebook-field"
              style={{ left: 0, top: -on.part * tall, width: TEXT.width, height: Math.max(starts.length, (on.part + 1) * TEXT.rows) * LINE }}
              value={text}
              maxLength={NOTE_MAX}
              spellCheck={false}
              autoComplete="off"
              data-write={first && (on.part === ends || other?.part === ends) ? 'day' : undefined}
              aria-label={label}
              onChange={event => onWrite(event.target.value, event.target.selectionEnd)}
              onSelect={event => { if (!(event.nativeEvent as InputEvent).isComposing) onCaret(event.currentTarget.selectionEnd) }}
            />
          </div>
        ),
      })}
      {other && layer({ side: other.side, children: <div className="notebook-over" style={box(other.side)} onPointerDown={over} /> })}
    </div>
  )
}
