import { useState, type ComponentType } from 'react'
import { Plus } from 'lucide-react'
import { reportPopup } from '../../../pip/host/popups'
import { INTERACTIVE_REGISTRY, OBJECT_PANELS, type InteractiveId, type PanelId } from '../interactions'
import { useVision } from '../VisionContext'
import { addTask, loadTasks, saveTasks, TASK_MAX_LENGTH, toggleTask, type Task } from './tasks'

const PANELS: Record<Exclude<PanelId, 'pip'>, ComponentType<{ object: InteractiveId }>> = { tasks: Tasks, lights: Lights }

/** What is in an object's popup. PIP's app is a popup of its own: see ObjectPopup. */
export function Panel({ object }: { object: InteractiveId }) {
  const id = OBJECT_PANELS[object]
  const Content = id && id !== 'pip' && PANELS[id]
  return Content && <Content object={object} />
}

function Tasks() {
  const vi = useVision().lang === 'vi'
  const [tasks, setTasks] = useState<readonly Task[]>(loadTasks)
  const [text, setText] = useState('')
  const change = (next: readonly Task[]) => {
    setTasks(next)
    saveTasks(next)
  }
  const toggle = (task: Task) => {
    const next = toggleTask(tasks, task.id)
    change(next)
    if (!task.done) reportPopup({ kind: 'taskDone', left: next.filter(({ done }) => !done).length })
  }
  return (
    <>
      <ul className="popup-tasks">
        {tasks.map(task => (
          <li key={task.id}>
            <label>
              <input type="checkbox" checked={task.done} onChange={() => toggle(task)} />
              <span>{task.text}</span>
            </label>
          </li>
        ))}
      </ul>
      {tasks.length === 0 && <p className="popup-muted">{vi ? 'Chưa có việc nào.' : 'Nothing to do yet.'}</p>}
      {tasks.some(task => task.done) && (
        <button type="button" className="popup-link" onClick={() => change(tasks.filter(task => !task.done))}>
          {vi ? 'Dọn việc đã xong' : 'Clear finished'}
        </button>
      )}
      <form
        className="popup-row"
        onSubmit={e => {
          e.preventDefault()
          const next = addTask(tasks, text, `${Date.now()}-${tasks.length}`)
          if (next !== tasks) reportPopup({ kind: 'taskAdded' })
          change(next)
          setText('')
        }}
      >
        <input
          type="text"
          value={text}
          maxLength={TASK_MAX_LENGTH}
          onChange={e => setText(e.target.value)}
          placeholder={vi ? 'Thêm việc…' : 'Add a task…'}
          aria-label={vi ? 'Việc mới' : 'New task'}
        />
        <button type="submit" className="popup-btn is-icon" aria-label={vi ? 'Thêm' : 'Add'}><Plus size={15} aria-hidden="true" /></button>
      </form>
    </>
  )
}

const LAMPS = [
  { object: 'lighting_lamp', on: 'deskLampOn', level: 'deskLampLevel' },
  { object: 'lighting_bar', on: 'lightBarOn', level: 'lightBarLevel' },
  { object: 'bench-lamp', on: 'benchLampOn', level: 'benchLampLevel' },
] as const

/** A row for each lamp; the one that was clicked stands out. */
function Lights({ object }: { object: InteractiveId }) {
  const { lang, lighting, setLighting } = useVision()
  return (
    <ul className="popup-lamps">
      {LAMPS.map(lamp => {
        const name = INTERACTIVE_REGISTRY[lamp.object].name[lang]
        const on = lighting[lamp.on]
        const percent = Math.round(lighting[lamp.level] * 100)
        return (
          <li key={lamp.object} aria-current={lamp.object === object || undefined}>
            <label className="popup-switch">
              <span>{name}</span>
              <input
                type="checkbox"
                role="switch"
                checked={on}
                // Switched on at 0 % it would stay dark.
                onChange={() => {
                  setLighting({ [lamp.on]: !on, ...(!on && percent === 0 && { [lamp.level]: 1 }) })
                  reportPopup({ kind: on ? 'lightOff' : 'lightOn' })
                }}
              />
            </label>
            <div className="popup-row">
              <input
                type="range"
                min={0}
                max={100}
                value={percent}
                // A lamp that is off comes on as its brightness is set.
                onChange={e => setLighting({ [lamp.level]: Number(e.target.value) / 100, ...(!on && { [lamp.on]: true }) })}
                aria-label={lang === 'vi' ? `Độ sáng ${name}` : `${name} brightness`}
              />
              <output className="popup-lamp-level">{percent}%</output>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
