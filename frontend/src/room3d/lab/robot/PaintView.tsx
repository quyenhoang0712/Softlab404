import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { Check, Expand, PaintBucket, RotateCcw, RotateCw, Shrink, SprayCan, Undo2, Wind } from 'lucide-react'
import { PAINT_FINISHES, type PaintFinish, type Robot } from '../../../shared/robot/robotData'
import { getRobotPaint, saveRobotPaint } from '../../../shared/robot/paintStore'
import { BARE_METAL, ROBOT_SLOTS, type RobotSlot } from '../../../shared/robot/robotParts'
import { getRobotData, updateRobot, watchRobotData } from '../../../shared/robot/robotStore'
import { PopupClose } from '../popup/PopupClose'
import type { Booth, BoothState, BoothTool } from '../../scene/paint/booth'
import { pieceName } from '../../scene/props/robotPieces'
import { usePrefersReducedMotion } from '../usePrefersReducedMotion'
import { useVision } from '../VisionContext'
import { createHiss } from './hiss'
import './paint.css'

const TINS = [
  { colour: '#e2542c', en: 'Orange', vi: 'Cam' },
  { colour: '#c6282f', en: 'Red', vi: 'Đỏ' },
  { colour: '#f0b429', en: 'Yellow', vi: 'Vàng' },
  { colour: '#4f9a4a', en: 'Green', vi: 'Xanh lá' },
  { colour: '#1f8f98', en: 'Teal', vi: 'Xanh ngọc' },
  { colour: '#2f62c4', en: 'Blue', vi: 'Xanh dương' },
  { colour: '#7a4fb5', en: 'Purple', vi: 'Tím' },
  { colour: '#ee8fae', en: 'Pink', vi: 'Hồng' },
  { colour: '#f4efe4', en: 'White', vi: 'Trắng' },
  { colour: '#2a2d31', en: 'Black', vi: 'Đen' },
] as const
const FINISHES: Readonly<Record<PaintFinish, { en: string; vi: string }>> = {
  satin: { en: 'Satin', vi: 'Mờ' },
  gloss: { en: 'Gloss', vi: 'Bóng' },
  metallic: { en: 'Metallic', vi: 'Nhũ' },
}
const NOZZLES = [
  { size: 0.06, en: 'Fine', vi: 'Nhỏ' },
  { size: 0.15, en: 'Medium', vi: 'Vừa' },
  { size: 0.3, en: 'Wide', vi: 'To' },
] as const
const TURN = Math.PI / 4
const STEP = 14
/** From here a piece may be finished by itself. */
const NEARLY = 0.12

const START: BoothState = { phase: 'open', apart: false, canUndo: false, blank: true, painted: 0, pieces: 0, piece: null, tapes: 0 }

/**
 * The spray booth over the room: the robot in the middle, tins and tools on the right. What was sprayed is kept whenever
 * the visitor leaves; the robot counts as painted once it is dry and its tape is off, or when they keep it silver.
 */
export function PaintView({ bottom, onClose }: { /** Pixels the HUD takes at the bottom. */ bottom: number; onClose: () => void }) {
  const { robot } = useSyncExternalStore(watchRobotData, getRobotData)
  return robot && <AtWork key={robot.builtAt} robot={robot} bottom={bottom} onClose={onClose} />
}

function AtWork({ robot, bottom, onClose }: { robot: Robot; bottom: number; onClose: () => void }) {
  const { lang } = useVision()
  const vi = lang === 'vi'
  const still = usePrefersReducedMotion()
  const holderRef = useRef<HTMLDivElement>(null), rootRef = useRef<HTMLElement>(null)
  const [booth, setBooth] = useState<Booth | null>(null)
  const [failed, setFailed] = useState(false)
  const [state, setState] = useState(START)
  const [colour, setColour] = useState<string>(TINS[0].colour)
  const [finish, setFinish] = useState<PaintFinish>(robot.finish)
  const [nozzle, setNozzle] = useState<number>(NOZZLES[1].size)
  const [tool, setTool] = useState<BoothTool>('spray')
  const [hiss] = useState(createHiss)
  const first = useRef(robot), finishRef = useRef(finish)
  finishRef.current = finish

  useEffect(() => {
    const before = document.activeElement
    rootRef.current?.focus({ preventScroll: true })
    return () => { if (before instanceof HTMLElement) before.focus({ preventScroll: true }) }
  }, [])

  useEffect(() => {
    let made: Booth | null = null, gone = false
    const { builtAt, parts } = first.current
    // A canvas of its own each time: a disposed one cannot be drawn on again.
    const canvas = document.createElement('canvas')
    holderRef.current?.append(canvas)
    const open = async () => {
      const [{ createBooth }, { fromDataUrl }] = await Promise.all([import('../../scene/paint/booth'), import('../../scene/paint/picture')])
      const saved = getRobotPaint(builtAt)?.parts ?? {}
      const before = await Promise.all(Object.entries(saved).map(async ([slot, url]) => [slot, await fromDataUrl(url).catch(() => null)] as const))
      if (gone) return
      made = createBooth(canvas, {
        ids: Object.fromEntries(ROBOT_SLOTS.map(slot => [slot, parts[slot].id])) as Record<RobotSlot, string>,
        before: Object.fromEntries(before.filter(([, picture]) => picture)) as Partial<Record<RobotSlot, Uint8Array>>,
        onChange: next => { if (!gone) setState(next) },
      })
      setBooth(made)
    }
    open().catch(() => { if (!gone) setFailed(true) })
    return () => {
      gone = true
      if (made) keep(made, builtAt, finishRef.current)
      made?.dispose()
      canvas.remove()
      setBooth(null)
    }
  }, [])

  useEffect(() => booth?.set({ colour, finish, nozzle, tool, still }), [booth, colour, finish, nozzle, tool, still])
  useEffect(() => () => hiss.stop(), [hiss])

  const { phase } = state
  const spraying = phase === 'spray'
  const fire = (on: boolean) => {
    booth?.trigger(on)
    if (on && spraying) hiss.start(tool === 'sand')
    else hiss.stop()
  }
  useEffect(() => { if (!spraying) hiss.stop() }, [spraying, hiss])

  const done = () => {
    updateRobot({ painted: true })
    onClose()
  }
  const keys = (event: KeyboardEvent) => {
    const { key } = event
    if (event.target !== event.currentTarget) return
    const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[key]
    if (arrow) booth?.nudge(arrow[0] * STEP, arrow[1] * STEP)
    else if (key === ' ') {
      if (phase === 'peel') booth?.peel(false)
      else if (!event.repeat) fire(true)
    } else if (key === 'q' || key === 'Q') booth?.turn(-TURN)
    else if (key === 'e' || key === 'E') booth?.turn(TURN)
    else return
    event.preventDefault()
  }

  const { piece } = state
  const name = robot.name || (vi ? 'robot' : 'your robot')
  const title = vi ? `Buồng sơn · ${name}` : `Spray booth · ${name}`
  const custom = !TINS.some(tin => tin.colour === colour)

  return (
    <section ref={rootRef} className="paint" style={{ bottom: bottom + 12 }} tabIndex={-1} role="dialog" aria-label={title}>
      <PopupClose onClose={onClose} />
      <div className="paint-booth">
        <div
          ref={holderRef}
          className={`paint-stage is-${phase}`}
          tabIndex={0}
          role="application"
          aria-label={vi ? 'Robot trong buồng sơn. Mũi tên để ngắm, phím cách để xịt, Q và E để xoay.' : 'The robot in the booth. Arrow keys aim, Space sprays, Q and E turn it.'}
          onKeyDown={keys}
          onKeyUp={event => { if (event.key === ' ') fire(false) }}
          onBlur={() => fire(false)}
          onContextMenu={event => event.preventDefault()}
          onPointerDown={event => {
            event.currentTarget.setPointerCapture(event.pointerId)
            booth?.aim(within(event))
            if (event.button !== 0) return
            if (phase === 'peel') booth?.peel(false)
            else fire(true)
          }}
          onPointerMove={event => {
            if (event.buttons & 6) booth?.turn(event.movementX * 0.011)
            booth?.aim(within(event))
          }}
          onPointerUp={() => fire(false)}
          onPointerCancel={() => fire(false)}
          onPointerLeave={() => { if (!hiss.on) booth?.aim(null) }}
          onWheel={event => booth?.zoom(Math.exp(event.deltaY * 0.0012))}
        >
          {!booth && <p className="paint-wait" role="status">{failed ? (vi ? 'Máy này không mở được buồng sơn 3D.' : 'This device cannot open the 3D booth.') : (vi ? 'Đang dán giấy, che băng dính…' : 'Hanging paper, taping it up…')}</p>}
          {booth && piece && spraying && <p className="paint-piece" aria-live="off">{pieceName(piece.id, lang)}<b>{Math.round(piece.share * 100)}%</b></p>}
        </div>
        {booth && (
          <div className="paint-turn">
            <button type="button" className="popup-btn" aria-label={vi ? 'Xoay sang trái' : 'Turn left'} onClick={() => booth.turn(-TURN)}><RotateCcw size={16} aria-hidden="true" /></button>
            <button type="button" className="popup-btn" aria-label={vi ? 'Xoay sang phải' : 'Turn right'} onClick={() => booth.turn(TURN)}><RotateCw size={16} aria-hidden="true" /></button>
            {(phase === 'open' || spraying) && (
              <button type="button" className="popup-btn" aria-pressed={state.apart} onClick={() => booth.takeApart(!state.apart)}>
                {state.apart ? <Shrink size={15} aria-hidden="true" /> : <Expand size={15} aria-hidden="true" />}
                {state.apart ? (vi ? 'Ráp lại' : 'Put together') : (vi ? 'Tách rời' : 'Take apart')}
              </button>
            )}
          </div>
        )}
      </div>
      <div className="paint-side">
        <h2>{title}</h2>
        {phase === 'open' && (
          <>
            <p>{vi ? 'Mắt và đèn đã dán băng dính, tường đã dán giấy. Kính đóng thì súng mới xịt, nên sơn không bay ra phòng.' : 'Eyes and lamps are taped, the walls are papered. The gun only fires behind closed glass, so no paint gets into the room.'}</p>
            <button type="button" className="object-view-action" disabled={!booth} onClick={() => booth?.closeGlass()}><Wind size={15} aria-hidden="true" />{vi ? 'Đóng kính, bật quạt' : 'Close the glass, fan on'}</button>
            {!robot.painted && <button type="button" className="popup-btn" onClick={done}>{vi ? 'Để màu hiện tại, khỏi sơn' : 'Keep it as it is'}</button>}
          </>
        )}
        {(phase === 'closing' || spraying) && (
          <>
            <fieldset>
              <legend>{vi ? 'Màu' : 'Colour'}</legend>
              <div className="paint-tins">
                {TINS.map(tin => (
                  <button key={tin.colour} type="button" className="paint-tin" style={{ background: tin.colour }} aria-label={tin[lang]} title={tin[lang]} aria-pressed={colour === tin.colour} onClick={() => { setColour(tin.colour); setTool('spray') }} />
                ))}
              </div>
              <label className={`paint-own${custom ? ' is-on' : ''}`}>
                <input type="color" value={colour} onChange={event => { setColour(event.target.value); setTool('spray') }} />
                {vi ? 'Tự pha màu' : 'Mix your own'}
              </label>
            </fieldset>
            <Choice legend={vi ? 'Lớp sơn' : 'Finish'} options={PAINT_FINISHES.map(id => ({ id, label: FINISHES[id][lang] }))} value={finish} onPick={setFinish} />
            <Choice legend={vi ? 'Tia xịt' : 'Spray'} options={NOZZLES.map(({ size, ...label }) => ({ id: size as number, label: label[lang] }))} value={nozzle} onPick={setNozzle} />
            <Choice legend={vi ? 'Dụng cụ' : 'Tool'} options={[{ id: 'spray' as const, label: vi ? 'Súng sơn' : 'Spray gun' }, { id: 'sand' as const, label: vi ? 'Giấy nhám' : 'Sandpaper' }]} value={tool} onPick={setTool} />
            <div className="popup-row">
              <button type="button" className="popup-btn" disabled={!state.canUndo} onClick={() => booth?.undo()}><Undo2 size={14} aria-hidden="true" />{vi ? 'Hoàn tác' : 'Undo'}</button>
              <button type="button" className="popup-btn" disabled={!piece || piece.share < NEARLY || piece.share >= 1} onClick={() => booth?.fill()}><PaintBucket size={14} aria-hidden="true" />{vi ? 'Sơn nốt mảnh này' : 'Finish this piece'}</button>
            </div>
            <div className="paint-onward">
              <p role="status">{vi ? `Đã sơn ${state.painted}/${state.pieces} mảnh` : `${state.painted} of ${state.pieces} pieces painted`}</p>
              <button type="button" className="object-view-action" disabled={!spraying || state.blank} onClick={() => booth?.dry()}><SprayCan size={15} aria-hidden="true" />{vi ? 'Xong, sấy khô' : 'Done, dry it'}</button>
            </div>
          </>
        )}
        {phase === 'drying' && <p role="status">{vi ? 'Đèn sấy đang chạy, sơn khô dần…' : 'The lamp is on, the paint is drying…'}</p>}
        {phase === 'peel' && (
          <>
            <p role="status">{vi ? `Khô rồi. Bấm vào từng miếng băng dính để bóc: còn ${state.tapes}.` : `Dry. Click each strip of tape to pull it off: ${state.tapes} left.`}</p>
            <button type="button" className="popup-btn" disabled={!state.tapes} onClick={() => booth?.peel(true)}>{vi ? 'Bóc hết luôn' : 'Pull all of it off'}</button>
          </>
        )}
        {phase === 'done' && (
          <>
            <p role="status">{vi ? 'Sơn xong, mép sắc gọn. Giờ tới bộ não của nó.' : 'Painted, with clean edges. Its brain comes next.'}</p>
            <button type="button" className="object-view-action" autoFocus onClick={done}><Check size={15} aria-hidden="true" />{vi ? 'Mang ra bàn' : 'Back to the bench'}</button>
          </>
        )}
      </div>
    </section>
  )
}

function Choice<Id extends string | number>({ legend, options, value, onPick }: { legend: string; options: readonly { id: Id; label: string }[]; value: Id; onPick: (id: Id) => void }) {
  return (
    <fieldset>
      <legend>{legend}</legend>
      <div className="paint-choice">
        {options.map(({ id, label }) => <button key={id} type="button" className="popup-btn" aria-pressed={value === id} onClick={() => onPick(id)}>{label}</button>)}
      </div>
    </fieldset>
  )
}

function within({ clientX, clientY, currentTarget }: { clientX: number; clientY: number; currentTarget: HTMLElement }) {
  const { left, top } = currentTarget.getBoundingClientRect()
  return { x: clientX - left, y: clientY - top }
}

/** Puts what was sprayed on the robot in the room, and keeps it for the next visit. */
function keep(booth: Booth, builtAt: number, finish: PaintFinish) {
  const result = booth.result()
  void import('../../scene/paint/picture').then(({ toDataUrl }) => {
    const parts: Partial<Record<RobotSlot, string>> = {}
    for (const slot of ROBOT_SLOTS) {
      const layer = result[slot]
      if (layer) parts[slot] = toDataUrl(layer.picture)
    }
    saveRobotPaint(Object.keys(parts).length ? { builtAt, parts } : null)
  })
  const { robot } = getRobotData()
  if (robot?.builtAt !== builtAt) return
  const parts = Object.fromEntries(ROBOT_SLOTS.map(slot => [slot, { ...robot.parts[slot], colour: result[slot]?.colour ?? BARE_METAL }])) as Robot['parts']
  updateRobot({ finish, parts })
}
