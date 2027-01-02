import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { ArrowRight, Check, CircuitBoard, Pencil, RotateCcw, SprayCan, Wrench } from 'lucide-react'
import { PopupPip } from '../../../pip/ui/CornerPip'
import { CIRCUIT_IDS } from '../../../shared/circuit/circuits'
import { allChosen, ROBOT_NAME_MAX, type Robot } from '../../../shared/robot/robotData'
import { findRobotPart, ROBOT_PARTS, ROBOT_SLOT_NAMES, ROBOT_SLOTS, type RobotSlot } from '../../../shared/robot/robotParts'
import { chooseRobotPart, getRobotData, nameRobot, takeRobotApart, watchRobotData } from '../../../shared/robot/robotStore'
import { getBenchSave, watchBenchSave } from '../circuit/benchStore'
import type { InteractiveId } from '../interactions'
import { PopupClose } from '../popup/PopupClose'
import { useVision } from '../VisionContext'
import {
  ASSEMBLY_ORDER, brainWaitsFor, getWorkshop, hurryAssembly, nextRobotStop, ROBOT_DRAWERS, robotSlotOf,
  startAssembly, startBrain, watchWorkshop, type WorkshopJob, type WorkshopPart,
} from './workshop'
import './robot.css'

/**
 * The visitor's own robot: one panel for its four drawers, for the arm at work, and for the robot once it stands. What
 * it says follows the robot's record, so it is the same wherever one comes from. `onGo` takes the camera along, `onPaint` opens the spray booth.
 */
export function RobotView({ object, bottom, onGo, onPaint, onClose }: {
  object: InteractiveId
  /** Pixels the HUD takes at the bottom. */
  bottom: number
  onGo: (id: InteractiveId) => void
  onPaint: () => void
  onClose: () => void
}) {
  const { lang } = useVision()
  const { chosen, robot } = useSyncExternalStore(watchRobotData, getRobotData)
  const { assembling, job, part } = useSyncExternalStore(watchWorkshop, getWorkshop)
  const closeRef = useRef<HTMLButtonElement>(null)
  const vi = lang === 'vi'
  const slot = robotSlotOf(object)

  // As a dialog does: the keyboard goes to it, and back where it was.
  useEffect(() => {
    const before = document.activeElement
    closeRef.current?.focus({ preventScroll: true })
    return () => {
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [])

  const build = () => {
    if (startAssembly()) onGo('my-robot')
  }
  const title = assembling
    ? (job === 'brain' ? (vi ? 'Đang gắn não' : 'Fitting the brain') : (vi ? 'Đang lắp robot' : 'Building your robot'))
    : robot && !slot
      ? robot.name || (vi ? 'Robot của bạn' : 'Your robot')
      : slot ? (vi ? `Chế robot · ${ROBOT_SLOT_NAMES[slot].vi}` : `Build a robot · ${ROBOT_SLOT_NAMES[slot].en}`) : (vi ? 'Chế robot' : 'Build a robot')

  return (
    <>
      <PopupPip object={object} lang={lang} />
      <PopupClose ref={closeRef} onClose={onClose} />
      <section className="object-view is-panel is-robot" style={{ bottom: bottom + 12 }} aria-labelledby="robot-view-title">
        <header className="popup-head">
          <h2 id="robot-view-title">{title}</h2>
          <span className="object-view-hint">
            {slot && !assembling && !robot ? (vi ? 'Bấm món bạn thích' : 'Click the one you like') : robot && !slot && robot.name ? (vi ? 'Robot của bạn' : 'Your robot') : null}
          </span>
        </header>
        <div className="object-view-page">
          {assembling && job ? (
            <Building job={job} part={part} vi={vi} />
          ) : robot ? (
            slot ? (
              <InUse vi={vi} robot={robot} onSee={() => onGo('my-robot')} />
            ) : (
              <Standing
                key={robot.builtAt}
                robot={robot}
                vi={vi}
                onPaint={onPaint}
                onWire={() => onGo('pcb-bench')}
                onFitBrain={() => { startBrain() }}
                onRebuild={() => { takeRobotApart(); onGo(ROBOT_DRAWERS.head) }}
              />
            )
          ) : (
            <>
              {slot && (
                <div className="robot-choices" role="group" aria-label={ROBOT_SLOT_NAMES[slot][lang]}>
                  {ROBOT_PARTS[slot].map(choice => (
                    <button key={choice.id} type="button" className="popup-btn robot-choice" aria-pressed={chosen[slot] === choice.id} onClick={() => chooseRobotPart(slot, choice.id)}>
                      {choice.name[lang]}
                    </button>
                  ))}
                </div>
              )}
              <div className="popup-row robot-steps">
                <div className="popup-row" role="group" aria-label={vi ? 'Bốn ngăn kéo' : 'The four drawers'}>
                  {ROBOT_SLOTS.map(each => <Step key={each} slot={each} choice={chosen[each]} here={each === slot} vi={vi} onGo={onGo} />)}
                </div>
                <Onward ready={allChosen(chosen) !== null} filled={slot !== null && chosen[slot] !== undefined} vi={vi} onBuild={build} onNext={() => onGo(nextRobotStop())} />
              </div>
            </>
          )}
        </div>
      </section>
    </>
  )
}

/** One of the four drawers: where one is, and whether something was taken from it. */
function Step({ slot, choice, here, vi, onGo }: { slot: RobotSlot; choice: string | undefined; here: boolean; vi: boolean; onGo: (id: InteractiveId) => void }) {
  const taken = findRobotPart(slot, choice)
  const name = ROBOT_SLOT_NAMES[slot][vi ? 'vi' : 'en']
  return (
    <button type="button" className={`robot-step${here ? ' is-here' : ''}`} aria-current={here ? 'step' : undefined} onClick={() => onGo(ROBOT_DRAWERS[slot])}
      aria-label={taken ? `${name}: ${taken.name[vi ? 'vi' : 'en']}` : `${name}: ${vi ? 'chưa chọn' : 'not chosen yet'}`}>
      <i className={`robot-dot${taken ? '' : ' is-empty'}`} aria-hidden="true">{taken && <Check size={9} strokeWidth={3.5} />}</i>
      {name}
    </button>
  )
}

function Onward({ ready, filled, vi, onBuild, onNext }: { ready: boolean; filled: boolean; vi: boolean; onBuild: () => void; onNext: () => void }) {
  if (ready) {
    return (
      <button type="button" className="object-view-action" onClick={onBuild}>
        <Wrench size={15} strokeWidth={1.75} aria-hidden="true" />
        {vi ? 'Lắp robot' : 'Build it'}
      </button>
    )
  }
  return (
    <button type="button" className="object-view-action" disabled={!filled} onClick={onNext}>
      {vi ? 'Ngăn tiếp' : 'Next drawer'}
      <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
    </button>
  )
}

function Building({ job, part, vi }: { job: WorkshopJob; part: WorkshopPart; vi: boolean }) {
  const name = part === 'brain'
    ? (vi ? 'bo mạch não' : 'PCB brain')
    : ROBOT_SLOT_NAMES[part][vi ? 'vi' : 'en'].toLocaleLowerCase()
  const count = job === 'assembly' && part !== 'brain' ? ` (${ASSEMBLY_ORDER.indexOf(part) + 1}/${ASSEMBLY_ORDER.length})` : ''
  return (
    <div className="popup-row is-spread">
      <p className="robot-status" role="status">
        {vi ? `Tay robot đang gắn: ${name}${count}` : `The arm is fitting: ${name}${count}`}
      </p>
      <button type="button" className="popup-btn" onClick={hurryAssembly}>{vi ? 'Xong luôn' : 'Skip'}</button>
    </div>
  )
}

/** Its parts are out of this drawer: they are on the robot. */
function InUse({ robot, vi, onSee }: { robot: Robot; vi: boolean; onSee: () => void }) {
  const name = robot.name || (vi ? 'Robot của bạn' : 'Your robot')
  return (
    <div className="popup-row is-spread">
      <p className="robot-status">{vi ? `${name} đang đứng trên bàn lab. Muốn chọn món khác thì bấm Chế lại.` : `${name} stands on the lab bench. Rebuild it to choose other parts.`}</p>
      <button type="button" className="object-view-action" onClick={onSee}>{vi ? 'Xem robot' : 'See it'}</button>
    </div>
  )
}

/** The robot, whole: it is given a name, painted, links to its brain bench or fits its brain, and may be built anew. */
function Standing({ robot, vi, onPaint, onWire, onFitBrain, onRebuild }: {
  robot: Robot
  vi: boolean
  onPaint: () => void
  onWire: () => void
  onFitBrain: () => void
  onRebuild: () => void
}) {
  const { passed } = useSyncExternalStore(watchBenchSave, getBenchSave)
  const [naming, setNaming] = useState(!robot.name)
  const [draft, setDraft] = useState(robot.name)
  const [asking, setAsking] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (naming) inputRef.current?.focus({ preventScroll: true })
  }, [naming])
  const lang = vi ? 'vi' : 'en'
  const wired = passed.length
  const total = CIRCUIT_IDS.length
  const allWired = wired >= total
  const waits = brainWaitsFor(robot, passed)

  if (asking) {
    return (
      <>
        <p className="robot-status" role="alert">
          {vi ? `Tháo ${robot.name || 'robot này'} ra chế lại từ đầu? Tên và mọi thứ của nó sẽ mất.` : `Take ${robot.name || 'this robot'} apart and start over? Its name and all it has will be gone.`}
        </p>
        <div className="popup-row">
          <button type="button" className="popup-btn is-primary" onClick={onRebuild}>{vi ? 'Tháo ra, chế lại' : 'Take it apart'}</button>
          <button type="button" className="popup-btn" autoFocus onClick={() => setAsking(false)}>{vi ? 'Thôi, giữ nó' : 'Keep it'}</button>
        </div>
      </>
    )
  }
  if (naming) {
    const save = (event: FormEvent) => {
      event.preventDefault()
      if (nameRobot(draft)) setNaming(false)
    }
    return (
      <form className="popup-row robot-naming" onSubmit={save}>
        <label htmlFor="robot-name">{vi ? 'Nó tên gì?' : 'What is its name?'}</label>
        <input ref={inputRef} id="robot-name" type="text" value={draft} maxLength={ROBOT_NAME_MAX} autoComplete="off" spellCheck={false} placeholder={vi ? 'Ví dụ: Bu Lông' : 'Say, Bolt'} onChange={event => setDraft(event.target.value)} />
        <button type="submit" className="popup-btn is-primary" disabled={!draft.trim()}>{vi ? 'Đặt tên' : 'Name it'}</button>
      </form>
    )
  }
  return (
    <>
      <ul className="robot-parts">
        {ROBOT_SLOTS.map(slot => (
          <li key={slot}>
            <span>{ROBOT_SLOT_NAMES[slot][lang]}</span>
            {findRobotPart(slot, robot.parts[slot].id)?.name[lang]}
          </li>
        ))}
      </ul>
      <div className="popup-row is-spread robot-brain">
        {robot.brain ? (
          <>
            <p className="robot-status">
              {vi ? `Mạch não: ${wired}/${total}` : `Brain wired: ${wired} of ${total}`}
            </p>
            <button type="button" className="object-view-action" onClick={onWire}>
              <CircuitBoard size={15} strokeWidth={1.75} aria-hidden="true" />
              {allWired
                ? (vi ? 'Bàn lắp mạch' : 'The circuit bench')
                : (vi ? 'Nối mạch não' : 'Wire its brain')}
            </button>
          </>
        ) : (
          <>
            <p className="robot-status">
              {waits === 'paint'
                ? (vi ? 'Lắp xong rồi, còn màu kim loại trần. Sơn nó trước, gắn não sau.' : 'Built, but still bare metal. Paint it first, the brain goes in after.')
                : (vi ? `Chưa có não. Mạch của nó: ${wired}/${total}.` : `No brain yet. Its circuits: ${wired} of ${total}.`)}
            </p>
            {waits === 'paint' ? (
              <button type="button" className="object-view-action" onClick={onPaint}>
                <SprayCan size={15} strokeWidth={1.75} aria-hidden="true" />
                {vi ? 'Vào buồng sơn' : 'To the spray booth'}
              </button>
            ) : waits === null ? (
              <button type="button" className="object-view-action" onClick={onFitBrain}>
                <CircuitBoard size={15} strokeWidth={1.75} aria-hidden="true" />
                {vi ? 'Gắn não cho nó' : 'Fit the brain'}
              </button>
            ) : (
              <button type="button" className="object-view-action" onClick={onWire}>
                <CircuitBoard size={15} strokeWidth={1.75} aria-hidden="true" />
                {vi ? 'Làm não cho nó' : 'Make its brain'}
              </button>
            )}
          </>
        )}
      </div>
      <div className="popup-row">
        {(robot.painted || robot.brain) && <button type="button" className="popup-btn robot-tool" onClick={onPaint}><SprayCan size={13} aria-hidden="true" />{robot.painted ? (vi ? 'Sơn lại' : 'Repaint') : (vi ? 'Sơn nó' : 'Paint it')}</button>}
        <button type="button" className="popup-btn robot-tool" onClick={() => { setDraft(robot.name); setNaming(true) }}><Pencil size={13} aria-hidden="true" />{vi ? 'Đổi tên' : 'Rename'}</button>
        <button type="button" className="popup-btn robot-tool" onClick={() => setAsking(true)}><RotateCcw size={13} aria-hidden="true" />{vi ? 'Chế lại' : 'Rebuild'}</button>
      </div>
    </>
  )
}
