import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Blocks, ChevronDown, ChevronUp, Ungroup, X } from 'lucide-react'
import { BREAK_MINUTES, FOCUS_LINES, formatRemaining, isCounting, timeLeft, WORK_MINUTES } from '../focusSession'
import { COMES_APART, FACES_YOU, INTERACTIVE_REGISTRY, type InteractiveId } from '../interactions'
import type { PartName } from '../../../../scene/explode'
import { pauseTimer, resetTimer, setWorkMinutes, startTimer } from '../roomState'
import { useVision } from '../VisionContext'
import { TurntablePanel } from './TurntablePanel'

/**
 * What the screen shows while an object is held out of the room: a small panel (for the clock or turntable), or just
 * the object's name. `onCover` hears how much of the stage's bottom the panel takes, so the object floats above it.
 */
export function ObjectView({ object, bottom, pipTalks, apart, part, onApart, onClose, onCover }: {
  object: InteractiveId
  bottom: number
  pipTalks: boolean
  /** Whether it is taken apart, and the piece pointed at then. */
  apart: boolean
  part: PartName | null
  /** Takes it apart or puts it back together; absent where there is no 3D. */
  onApart?: (apart: boolean) => void
  onClose: () => void
  onCover: (pixels: number) => void
}) {
  const { lang } = useVision()
  const clock = object === 'clock'
  const turntable = object === 'turntable'
  const hasPanel = clock || turntable
  const name = clock ? { en: 'Clock', vi: 'Đồng hồ' } : INTERACTIVE_REGISTRY[object].name
  const [small, setSmall] = useState(false)
  const viewRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    const view = viewRef.current
    if (!hasPanel || !view) return
    const measure = () => onCover(view.offsetHeight + bottom + 12)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(view)
    return () => {
      observer.disconnect()
      onCover(0)
    }
  }, [hasPanel, bottom, onCover])

  // As a dialog does: the keyboard goes to it, and back where it was.
  useEffect(() => {
    const before = document.activeElement
    closeRef.current?.focus({ preventScroll: true })
    return () => {
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [object])

  const vi = lang === 'vi'
  const hint = (
    <span className={`object-view-hint${apart && part ? ' is-part' : ''}`} role="status">
      {apart ? part?.[lang] ?? (vi ? 'Chỉ vào từng mảnh' : 'Point at a piece') : onApart && !FACES_YOU.has(object) && (vi ? 'Kéo để xoay' : 'Drag to turn')}
    </span>
  )
  const takeApart = onApart && COMES_APART.has(object) && (
    <button type="button" className="object-view-action" onClick={() => onApart(!apart)}>
      {apart ? <Blocks size={15} strokeWidth={1.75} aria-hidden="true" /> : <Ungroup size={15} strokeWidth={1.75} aria-hidden="true" />}
      {apart ? (vi ? 'Ráp lại' : 'Put together') : (vi ? 'Tách rời' : 'Take apart')}
    </button>
  )
  const close = (
    <button ref={closeRef} type="button" className="popup-close" onClick={onClose} aria-label={lang === 'vi' ? 'Đóng' : 'Close'}>
      <X size={14} aria-hidden="true" />
    </button>
  )
  const resize = turntable && (
    <button
      type="button"
      className="popup-close"
      aria-expanded={!small}
      onClick={() => setSmall(!small)}
      aria-label={small ? (vi ? 'Mở rộng bảng' : 'Expand panel') : (vi ? 'Thu gọn bảng' : 'Minimize panel')}
      title={small ? (vi ? 'Mở rộng bảng' : 'Expand panel') : (vi ? 'Thu gọn bảng' : 'Minimize panel')}
    >
      {small ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
    </button>
  )
  return (
    <section ref={viewRef} className={`object-view ${hasPanel ? 'is-panel' : 'is-label'}${turntable ? ' is-turntable' : ''}${small ? ' is-small' : ''}`} style={{ bottom: bottom + 12 }} aria-labelledby="object-view-title">
      {hasPanel ? (
        <>
          <header className="popup-strip"><div className="popup-tab"><h2 id="object-view-title">{name[lang]}</h2><span className="popup-tab-buttons">{resize}{close}</span></div>{hint}</header>
          {clock ? (
            <Timer pipTalks={pipTalks} extra={takeApart} />
          ) : (
            <div className="object-view-page">
              <TurntablePanel compact small={small} useNeedleLeadIn />
            </div>
          )}
        </>
      ) : (
        <><div className="object-view-name"><h2 id="object-view-title">{name[lang]}</h2>{hint}</div>{takeApart}{close}</>
      )}
    </section>
  )
}

function Timer({ pipTalks, extra }: { pipTalks: boolean; extra: ReactNode }) {
  const { lang, timer, focusMoment } = useVision()
  const vi = lang === 'vi'
  const [, setTick] = useState('')
  const running = timer.endsAt !== null
  // Four looks a second, drawn only when the text changes.
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setTick(formatRemaining(timeLeft(timer))), 250)
    return () => window.clearInterval(id)
  }, [running, timer])
  const counting = isCounting(timer)
  const resting = timer.phase === 'break'
  const said = pipTalks && ((focusMoment === 'done' && resting) || (focusMoment === 'breakOver' && !counting)) ? focusMoment : null
  const status = said
    ? `PIP: ${FOCUS_LINES[said][lang]}`
    : counting && !running
      ? (vi ? 'Đang tạm dừng.' : 'Paused.')
      : resting
        ? (vi ? `Đang nghỉ ${BREAK_MINUTES} phút.` : `On a ${BREAK_MINUTES}-minute break.`)
        : (vi ? `Làm ${timer.minutes} phút, nghỉ ${BREAK_MINUTES} phút.` : `${timer.minutes} minutes of work, ${BREAK_MINUTES} off.`)
  return (
    <div className="object-view-page">
      <div className="popup-row is-spread">
        <span className="popup-time" role="timer">{formatRemaining(timeLeft(timer))}</span>
        <div className="popup-row" role="group" aria-label={vi ? 'Số phút làm việc' : 'Minutes of work'}>
          {WORK_MINUTES.map(minutes => (
            <button
              key={minutes}
              type="button"
              className="popup-btn"
              aria-pressed={timer.minutes === minutes}
              disabled={counting}
              onClick={() => setWorkMinutes(minutes)}
            >
              {vi ? `${minutes} phút` : `${minutes} min`}
            </button>
          ))}
        </div>
      </div>
      <p className="popup-muted object-view-status" role="status">{status}</p>
      <div className="popup-row">
        <button type="button" className="popup-btn is-primary" onClick={() => (running ? pauseTimer() : startTimer())}>
          {running ? (vi ? 'Tạm dừng' : 'Pause') : (vi ? 'Bắt đầu' : 'Start')}
        </button>
        <button type="button" className="popup-btn" disabled={!counting} onClick={resetTimer}>{vi ? 'Đặt lại' : 'Reset'}</button>
        {extra}
      </div>
    </div>
  )
}
