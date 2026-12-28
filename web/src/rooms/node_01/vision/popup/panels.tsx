import { useEffect, useState, useSyncExternalStore, type ComponentType } from 'react'
import { Pause, Play, Plus, SkipBack, SkipForward } from 'lucide-react'
import { track } from '../../../../analytics/events'
import { TOPICS } from '../../../../config/libraryTopics'
import { usePublicControls } from '../../../../config/publicControls'
import { getPipBattery, watchPipBattery } from '../../../../pip/moodBridge'
import { getPipPresence, pipMayTalk, updatePipPresence, watchPipPresence } from '../../../../pip/presence'
import { FOCUS_LINES } from '../focusSession'
import { INTERACTIVE_REGISTRY, OBJECT_PANELS, type InteractiveId, type PanelId } from '../interactions'
import { PipBattery } from '../PipBattery'
import { useVision } from '../VisionContext'
import { musicEngine } from '../workspaces/musicEngine'
import { ModelCredits } from './ModelCredits'
import { addTask, loadTasks, saveTasks, TASK_MAX_LENGTH, toggleTask, type Task } from './tasks'
import { loadVolume, saveVolume } from './volume'

const savedVolume = loadVolume()
if (savedVolume !== null) musicEngine.setVolume(savedVolume)

const PANELS: Record<PanelId, ComponentType<{ object: InteractiveId }>> = { tasks: Tasks, music: Music, lights: Lights, pip: Pip, library: Library }

/** What is in an object's popup; nothing yet for some. */
export function Panel({ object }: { object: InteractiveId }) {
  const id = OBJECT_PANELS[object]
  const Content = id && PANELS[id]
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
  return (
    <>
      <ul className="popup-tasks">
        {tasks.map(task => (
          <li key={task.id}>
            <label>
              <input type="checkbox" checked={task.done} onChange={() => change(toggleTask(tasks, task.id))} />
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
          change(addTask(tasks, text, `${Date.now()}-${tasks.length}`))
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

function Music() {
  const vi = useVision().lang === 'vi'
  // The engine changes its state in place: subscribe to what is shown, which does change.
  const playing = useSyncExternalStore(musicEngine.subscribe, () => musicEngine.getSnapshot().playing)
  const volume = useSyncExternalStore(musicEngine.subscribe, () => (musicEngine.getSnapshot().muted ? 0 : musicEngine.getSnapshot().volume))
  const song = useSyncExternalStore(musicEngine.subscribe, () => musicEngine.getSnapshot().tracks[musicEngine.getSnapshot().index])
  return (
    <>
      <p className="popup-strong">{song.title}</p>
      <p className="popup-muted">{song.artist}</p>
      <div className="popup-row is-end">
        <button type="button" className="popup-btn is-icon" onClick={() => musicEngine.stepTrack(-1)} aria-label={vi ? 'Bài trước' : 'Previous track'}>
          <SkipBack size={14} aria-hidden="true" />
        </button>
        <button type="button" className="popup-btn is-icon is-primary" onClick={() => musicEngine.togglePlay()} aria-label={playing ? (vi ? 'Tạm dừng' : 'Pause') : (vi ? 'Phát' : 'Play')}>
          {playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
        </button>
        <button type="button" className="popup-btn is-icon" onClick={() => musicEngine.stepTrack(1)} aria-label={vi ? 'Bài tiếp theo' : 'Next track'}>
          <SkipForward size={14} aria-hidden="true" />
        </button>
        <input type="range" min={0} max={1} step={0.02} value={volume} onChange={e => {
            musicEngine.setVolume(Number(e.target.value))
            saveVolume(Number(e.target.value))
          }}
          aria-label={vi ? 'Âm lượng' : 'Volume'} />
      </div>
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
            <label className="popup-lamp-switch">
              <span>{name}</span>
              <input
                type="checkbox"
                role="switch"
                checked={on}
                // Switched on at 0 % it would stay dark.
                onChange={() => setLighting({ [lamp.on]: !on, ...(!on && percent === 0 && { [lamp.level]: 1 }) })}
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

function Pip() {
  const { lang, focusMoment } = useVision()
  const vi = lang === 'vi'
  const presence = useSyncExternalStore(watchPipPresence, getPipPresence)
  const [battery, setBattery] = useState(getPipBattery)
  useEffect(() => watchPipBattery(setBattery), [])
  const line = !presence.visible
    ? (vi ? 'PIP đang trốn. Bấm dock sạc trong phòng để gọi ra.' : 'PIP is hiding. Click its dock in the room to call it out.')
    : presence.asleep
      ? (vi ? 'PIP đang ngủ. Bấm dock sạc trong phòng để gọi dậy.' : 'PIP is asleep. Click its dock in the room to wake it.')
      : presence.muted
        ? (vi ? 'PIP đang tắt tiếng.' : 'PIP is muted.')
        : focusMoment
          ? FOCUS_LINES[focusMoment][lang]
          : (vi ? 'Tui ở đây nè. Muốn tập trung thì bấm vô đồng hồ nha.' : 'Right here. Need to focus? Click the clock.')
  return (
    <>
      <p className={pipMayTalk(presence) ? 'popup-strong' : 'popup-muted'} role="status">{line}</p>
      <div className="popup-row is-end">
        <PipBattery battery={battery} lang={lang} />
        <button type="button" className="popup-btn" onClick={() => updatePipPresence({ muted: !presence.muted })}>
          {presence.muted ? (vi ? 'Cho PIP nói' : 'Unmute PIP') : (vi ? 'Tắt tiếng PIP' : 'Mute PIP')}
        </button>
      </div>
    </>
  )
}

function Library() {
  const { lang } = useVision()
  const { controls } = usePublicControls()
  const topics = TOPICS.filter(topic => controls[`chapter-${topic.id}`]?.published !== false)
  return (
    <div className="popup-library">
      {topics.map(topic => (
        <details key={topic.id} onToggle={e => { if (e.currentTarget.open) track('library_chapter_opened', topic.id) }}>
          <summary>{(controls[`chapter-${topic.id}`]?.title ?? topic.title)[lang]}</summary>
          <p>{topic.summary[lang]}</p>
        </details>
      ))}
      <details>
        <summary>{lang === 'vi' ? 'Ghi công mô hình 3D' : '3D model credits'}</summary>
        <ModelCredits lang={lang} />
      </details>
    </div>
  )
}
