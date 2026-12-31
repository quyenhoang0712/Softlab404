import { useEffect, useRef } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { LESSONS, type Lesson, type LessonGroup } from '../../../typing'
import { useVision } from '../VisionContext'

const GROUPS: readonly { id: LessonGroup; en: string; vi: string }[] = [
  { id: 'home', en: 'Home row', vi: 'Hàng cơ sở' },
  { id: 'top', en: 'Top row', vi: 'Hàng trên' },
  { id: 'bottom', en: 'Bottom row', vi: 'Hàng dưới' },
  { id: 'words', en: 'Words', vi: 'Từ' },
  { id: 'sentences', en: 'Sentences', vi: 'Câu' },
  { id: 'essays', en: 'Short essays', vi: 'Bài văn ngắn' },
]

/** Moves the keyboard through the open list: what an arrow key does there. */
export function stepThroughLessons(list: Element, key: string): boolean {
  const options = [...list.querySelectorAll<HTMLElement>('[role="option"]')]
  const at = options.indexOf(document.activeElement as HTMLElement)
  const to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: options.length - 1 }[key]
  if (to === undefined) return false
  options[(to + options.length) % options.length]?.focus()
  return true
}

/** The list of lessons, in the room's own look: a browser's <select> opens the system's menu over it. */
export function LessonPicker({ lesson, open, onOpen, onPick }: {
  lesson: Lesson
  open: boolean
  onOpen: (open: boolean) => void
  onPick: (id: string) => void
}) {
  const { lang } = useVision()
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const root = rootRef.current
    root?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true })
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root?.contains(event.target)) onOpen(false)
    }
    window.addEventListener('pointerdown', outside, true)
    return () => window.removeEventListener('pointerdown', outside, true)
  }, [open, onOpen])

  return (
    <div ref={rootRef} className="typing-lessons">
      <button type="button" className="popup-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={`${lang === 'vi' ? 'Bài' : 'Lesson'}: ${lesson.title[lang]}`} onClick={() => onOpen(!open)}>
        <span>{lesson.title[lang]}</span>
        <ChevronDown size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {open && (
        <div className="typing-lesson-list" role="listbox" aria-label={lang === 'vi' ? 'Bài' : 'Lesson'}>
          {GROUPS.map(group => (
            <div key={group.id} role="group" aria-label={group[lang]}>
              <h3 aria-hidden="true">{group[lang]}</h3>
              {LESSONS.filter(({ group: id }) => id === group.id).map(({ id, title }) => (
                <button key={id} type="button" role="option" aria-selected={id === lesson.id} data-lesson={id} onClick={() => onPick(id)}>
                  <Check size={13} strokeWidth={2} aria-hidden="true" />
                  {title[lang]}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
