import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Blocks, ChevronDown, ChevronUp, Headphones, Ungroup } from 'lucide-react'
import { BREAK_MINUTES, FOCUS_LINES, formatRemaining, isCounting, timeLeft, WORK_MINUTES } from '../focusSession'
import { COMES_APART, INTERACTIVE_REGISTRY, STAYS_PUT, type InteractiveId } from '../interactions'
import type { PartName } from '../../scene/props/explode'
import { getPhoneGuard, PHONE_GUARD_WORDS, switchPhoneGuard, watchPhoneGuard } from '../phoneGuard'
import { pauseTimer, resetTimer, setWorkMinutes, startTimer } from '../roomState'
import { useVision } from '../VisionContext'
import { musicEngine } from '../music/musicEngine'
import { reportPopup } from '../../../pip/host/popups'
import { PopupPip } from '../../../pip/ui/CornerPip'
import { useRoomy } from './roomy'
import { SpeakerVolume } from './SpeakerVolume'
import { SpotifyArtist } from './SpotifyArtist'
import { TurntablePanel } from './TurntablePanel'
import { MacStudioPanel, useMacPointed } from './MacStudioPanel'
import { PopupClose } from './PopupClose'

/** Left free under the Spotify card, for PIP in the corner. */
const PIP_ROOM = 48

const trackCount = () => musicEngine.getSnapshot().tracks.length

/**
 * What the screen shows while an object is held out of the room: a small panel (for the clock, the turntable, the speakers or the Mac Studio), or just
 * the object's name. `onCover` hears how much of the stage's bottom the panel takes, so the object floats above it.
 */
export function ObjectView({ object, top, bottom, pipTalks, apart, part, onApart, onClose, onCover }: {
  object: InteractiveId
  /** Pixels the HUD takes at the top and the bottom. */
  top: number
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
  const speakers = object === 'speakers'
  const mac = object === 'compute_node'
  const macPointed = useMacPointed(lang === 'vi')
  const hasPanel = clock || turntable || speakers || mac
  const name = clock ? { en: 'Clock', vi: 'Đồng hồ' } : INTERACTIVE_REGISTRY[object].name
  const roomy = useRoomy()
  const count = useSyncExternalStore(musicEngine.subscribe, trackCount)
  // The turntable's playlist, and where there is no room for a card its Spotify too, open one at a time.
  const [open, setOpen] = useState<'playlist' | 'spotify' | null>(null)
  const [spotifyAsked, setSpotifyAsked] = useState(false)
  const card = turntable && roomy
  // With its card beside it the panel goes right down to the edge, to leave the turntable the most room.
  const lift = card ? 12 : bottom + 12
  const viewRef = useRef<HTMLElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    const view = viewRef.current
    if (!hasPanel || !view) return
    const measure = () => onCover(view.offsetHeight + lift)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(view)
    return () => {
      observer.disconnect()
      onCover(0)
    }
  }, [hasPanel, lift, onCover])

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
    <span className={`object-view-hint${(apart && part) || (mac && macPointed) ? ' is-part' : ''}`} role="status">
      {mac && macPointed ? macPointed : apart ? part?.[lang] ?? (vi ? 'Chỉ vào từng mảnh' : 'Point at a piece') : onApart && !STAYS_PUT.has(object) && (vi ? 'Kéo để xoay' : 'Drag to turn')}
    </span>
  )
  const takeApart = onApart && COMES_APART.has(object) && (
    <button type="button" className="object-view-action" onClick={() => { onApart(!apart); reportPopup({ kind: apart ? 'together' : 'apart' }) }}>
      {apart ? <Blocks size={15} strokeWidth={1.75} aria-hidden="true" /> : <Ungroup size={15} strokeWidth={1.75} aria-hidden="true" />}
      {apart ? (vi ? 'Ráp lại' : 'Put together') : (vi ? 'Tách rời' : 'Take apart')}
    </button>
  )
  const playlistOpen = open === 'playlist'
  const spotifyOpen = open === 'spotify' && !card
  const drawers = (
    <div className="turntable-drawers">
      {!card && (
        <button
          type="button"
          className="popup-btn"
          aria-expanded={spotifyOpen}
          aria-label="Spotify"
          title="Spotify"
          onClick={() => {
            setSpotifyAsked(true)
            setOpen(spotifyOpen ? null : 'spotify')
          }}
        >
          <Headphones size={14} aria-hidden="true" />
        </button>
      )}
      <button type="button" className="popup-btn" aria-expanded={playlistOpen} onClick={() => setOpen(playlistOpen ? null : 'playlist')}>
        Playlist ({count})
        {playlistOpen ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronUp size={14} aria-hidden="true" />}
      </button>
    </div>
  )
  return (
    <>
      {card && (
        <aside className="spotify-card" style={{ top: top + 12, bottom: bottom + 12 + PIP_ROOM }} aria-label="Spotify">
          <SpotifyArtist />
        </aside>
      )}
      <PopupPip object={object} lang={lang} above={!hasPanel || mac} />
      <PopupClose ref={closeRef} onClose={onClose} />
      <section ref={viewRef} className={`object-view ${hasPanel ? 'is-panel' : 'is-label'}${turntable ? ' is-turntable' : ''}${turntable && !open ? ' is-small' : ''}${speakers ? ' is-speakers' : ''}${mac ? ' is-mac' : ''}`} style={{ bottom: lift }} aria-labelledby="object-view-title">
        {hasPanel ? (
          <>
            <header className="popup-head"><h2 id="object-view-title">{name[lang]}</h2>{turntable ? drawers : hint}</header>
            {clock ? (
              <Timer pipTalks={pipTalks} extra={takeApart} />
            ) : speakers ? (
              <div className="object-view-page"><SpeakerVolume /></div>
            ) : mac ? (
              <MacStudioPanel turns={Boolean(onApart)} />
            ) : (
              <div className="object-view-page">
                <div>
                  <TurntablePanel small={!playlistOpen} useNeedleLeadIn />
                  {!card && spotifyAsked && (
                    <div className={`turntable-fold${spotifyOpen ? '' : ' is-folded'}`} inert={!spotifyOpen}>
                      <div className="turntable-fold-clip">
                        <div className="turntable-fold-page"><SpotifyArtist asked /></div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <><div className="object-view-name"><h2 id="object-view-title">{name[lang]}</h2>{hint}</div>{takeApart}</>
        )}
      </section>
    </>
  )
}

/** PIP may watch for a phone during the work, through the camera: off until switched on. */
function PhoneGuardSwitch() {
  const { lang } = useVision()
  const guard = useSyncExternalStore(watchPhoneGuard, getPhoneGuard)
  return (
    <div className="phone-guard">
      <label className="popup-switch">
        <span>{lang === 'vi' ? 'PIP nhắc bỏ điện thoại xuống' : 'PIP tells you to put the phone down'}</span>
        <input type="checkbox" role="switch" checked={guard.on} onChange={event => switchPhoneGuard(event.target.checked)} />
      </label>
      <p className="popup-muted" role="status">{PHONE_GUARD_WORDS[guard.status][lang]}</p>
    </div>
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
  const toggle = () => {
    if (running) pauseTimer()
    else startTimer()
    reportPopup(running ? { kind: 'timerPaused' } : { kind: 'timerStarted', minutes: timer.minutes })
  }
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
        <button type="button" className="popup-btn is-primary" onClick={toggle}>
          {running ? (vi ? 'Tạm dừng' : 'Pause') : (vi ? 'Bắt đầu' : 'Start')}
        </button>
        <button type="button" className="popup-btn" disabled={!counting} onClick={() => { resetTimer(); reportPopup({ kind: 'timerReset' }) }}>{vi ? 'Đặt lại' : 'Reset'}</button>
        {extra}
      </div>
      <PhoneGuardSwitch />
    </div>
  )
}
