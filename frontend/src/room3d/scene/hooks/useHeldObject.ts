import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as T from 'three'
import { INTERACTIVE_REGISTRY, STAYS_PUT, type InteractiveId } from '../../lab/interactions'
import type { Lang } from '../../../shared/i18n'
import { createAiLibrary, type AiLibrary } from '../props/aiLibrary'
import { boardArea, createTypingBoard, type TypingBoard } from '../props/typingBoard'
import { getBoard, watchBoard } from '../../lab/typing/board'
import { deskPadTop, deskToWorld, deskYaw, keyboardPosition } from '../workstationLayout'
import { createMacStudioRig, type MacStudioRig } from '../props/macStudioRig'
import { reportMacStudio } from '../../../pip/host/macStudio'
import { getMacStudio, pointAtMac, pressMacPower, pushMacPiece, releaseMacPower, resetMacStudio, seeMacSide, watchMacStudioState, type MacPlug } from '../../lab/macStudio'
import { getRoomState, watchRoomState } from '../../lab/roomState'
import { apartTurn, dragged, firstTurn, freeArea, HELD_LAYER, heldTransform, sideTurn, takeOut, type Area, type HeldObject, type Turn } from '../props/heldObject'
import { BOOK_BACK_S, BOOK_OUT_S, bookTransform, mayLeave, notebookOf, type Notebook } from '../props/notebook'
import { isNotebook, watchBook } from '../../lab/notebook/book'
import { explode, type Exploded, type PartName } from '../props/explode'
import type { FrameInsets, View } from '../roomView'

/** Seconds to come out and to go back. */
const OUT_S = 0.75
const BACK_S = 0.55
/** Seconds to come apart, and to go back together. */
const APART_S = 1
const TOGETHER_S = 0.6
/** Seconds the bookcase takes to go aside for the open book, and back. */
const ASIDE_S = 0.6
/** Seconds the Mac Studio takes to turn round when a button asks it to. */
const ROUND_S = 0.7
/** Pixels a hand moves to push a plug all the way in, at least: seen end on, the way itself is hardly any. */
const PUSH_PX = 70
/** A press that moves less than this many pixels is a tap on a piece, not a turn. */
const TAP_PX = 6
/** How far the room fades behind what is held. */
const BLUR_PX = 9
const FADED = 0.5
/** Ms between two pictures of the room behind: it is blurred, so it need not keep up with the hand. */
const ROOM_EVERY_MS = 110

/** The small bookcase, while it is what is held. */
export interface ShelfState {
  lang: Lang
  /** The book the keyboard is on. */
  near: string | null
  /** The book taken from the shelf, and whether it is open: then it is no longer on the shelf. */
  out: string | null
  open: boolean
  /** Where the bookcase stands meanwhile, beside the book, in the window's pixels. */
  aside: Area | null
  /** A press on a book, and the book under the pointer. */
  onBook: (id: string) => void
  onNear: (id: string | null) => void
}

const smooth = (x: number) => x * x * (3 - 2 * x)

/**
 * An object taken out of the room. While `holding`, each frame draws in two passes: the room, copied to the 2D canvas
 * behind and blurred there by CSS, then the object alone on the now clear WebGL canvas. The main display's own DOM
 * surface lies between the two and blurs with the room.
 */
export function useHeldObject({ holding, view, id, apart, covered, reducedMotion, room, scene, gl, camera, size, insets, behindRef, screenRef, keyLightRef, invalidate, onArrive, onPart, shelf }: {
  holding: boolean
  view: View
  id: InteractiveId
  /** Take it apart, or put it back together. */
  apart: boolean
  covered: number
  reducedMotion: boolean
  room: T.Object3D
  scene: T.Scene
  gl: T.WebGLRenderer
  camera: T.OrthographicCamera
  size: { width: number; height: number }
  insets: FrameInsets
  behindRef: RefObject<HTMLCanvasElement | null>
  screenRef: RefObject<HTMLDivElement | null>
  keyLightRef: RefObject<T.DirectionalLight | null>
  invalidate: () => void
  onArrive: (view: 'focused' | 'room') => void
  /** The piece under the pointer, or tapped, while it is apart. */
  onPart: (name: PartName | null) => void
  shelf: ShelfState
}) {
  const heldRef = useRef<HeldObject | null>(null)
  const reducedMotionRef = useRef(reducedMotion)
  reducedMotionRef.current = reducedMotion
  const turnRef = useRef<Turn>({ yaw: 0, tip: 0 })
  /** Radians per second it still turns by after the hand lets go. */
  const spinRef = useRef(0)
  const outRef = useRef(0)
  const piecesRef = useRef<Exploded | null>(null)
  const apartRef = useRef(0)
  /** It turns by itself as it comes apart, until the hand takes over. */
  const steerRef = useRef<{ from: Turn; to: Turn } | null>(null)
  const partRef = useRef<PartName | null>(null)
  /** Where the pointer asks which piece it is on, answered once in the next frame. */
  const askRef = useRef<{ x: number; y: number } | null>(null)
  const lastRef = useRef(0)
  const libraryRef = useRef<AiLibrary | null>(null)
  /** How far aside the bookcase is, 0 to 1, and where to. */
  const asideRef = useRef(0)
  const asideAreaRef = useRef<Area | null>(null)
  /** The book under the pointer. */
  const pointedRef = useRef<string | null>(null)
  /** Where a book was pressed, or the pointer is, answered once in the next frame. */
  const shelfAskRef = useRef<{ x: number; y: number; press: boolean; mouse: boolean } | null>(null)
  const shelfRef = useRef(shelf)
  shelfRef.current = shelf
  const macRef = useRef<MacStudioRig | null>(null)
  /** The Mac Studio on its way round to a side asked for: `at` 0 to 1. And the last request seen. */
  const roundRef = useRef<{ from: Turn; to: Turn; at: number } | null>(null)
  const askedRef = useRef(0)
  /** The plug in the visitor's hand, and how far in it is. */
  const pullRef = useRef<{ piece: MacPlug; in: number } | null>(null)
  const boardRef = useRef<TypingBoard | null>(null)
  /** A notebook, and where it lies in the room. */
  const bookRef = useRef<{ book: Notebook; home: T.Matrix4 } | null>(null)
  const roomDrawnRef = useRef(-Infinity)
  const lightsRef = useRef<T.Light[]>([])
  const ray = useMemo(() => new T.Raycaster(), [])
  const eye = useMemo(() => new T.OrthographicCamera(), [])

  useEffect(() => {
    if (!holding) return
    // The room's bookshelf stays where it is: a small bookcase comes out of it.
    const library = id === 'bookshelf' ? createAiLibrary(shelfRef.current.lang) : null
    if (library) {
      library.group.position.set(...INTERACTIVE_REGISTRY.bookshelf.anchor)
      library.group.rotation.y = Math.PI / 2
      library.group.scale.setScalar(0.6)
      room.add(library.group)
      libraryRef.current = library
      asideRef.current = 0
      asideAreaRef.current = null
      shelfAskRef.current = null
      pointedRef.current = null
    }
    // The keyboard on the desk makes way for one with a cap to every key.
    const board = id === 'keyboard' ? createTypingBoard() : null
    const onDesk: T.Object3D[] = []
    if (board) {
      board.group.position.set(...deskToWorld([keyboardPosition[0], deskPadTop, keyboardPosition[2]]))
      board.group.rotation.y = deskYaw
      room.traverse(o => { if (o.userData.interactiveId === id && o.visible) onDesk.push(o) })
      onDesk.forEach(o => { o.visible = false })
      room.add(board.group)
      boardRef.current = board
    }
    const held = takeOut(room, id, (library ?? board)?.group)
    if (!held) return
    heldRef.current = held
    if (id === 'compute_node') {
      resetMacStudio()
      askedRef.current = 0
      macRef.current = createMacStudioRig(held.roots, HELD_LAYER)
    }
    const book = notebookOf(held.roots)
    if (book) book.group.updateWorldMatrix(true, false)
    bookRef.current = book && { book, home: book.group.matrixWorld.clone() }
    const shutBook = book?.hold(HELD_LAYER)
    turnRef.current = firstTurn(id)
    spinRef.current = 0
    outRef.current = 0
    lastRef.current = 0
    roomDrawnRef.current = -Infinity
    // The same lights in both passes: the materials keep their programs.
    const lights: T.Light[] = []
    scene.traverse(o => { if ((o as T.Light).isLight) lights.push(o as T.Light) })
    lights.forEach(light => light.layers.enable(HELD_LAYER))
    lightsRef.current = lights
    const canvas = gl.domElement
    const screen = screenRef.current
    const keyLight = keyLightRef.current
    if (keyLight) keyLight.shadow.needsUpdate = true
    invalidate()
    return () => {
      heldRef.current = null
      piecesRef.current?.dispose()
      piecesRef.current = null
      apartRef.current = 0
      partRef.current = null
      steerRef.current = null
      askRef.current = null
      held.release()
      if (macRef.current) {
        resetMacStudio()
        reportMacStudio({ kind: 'back' })
      }
      macRef.current?.dispose()
      macRef.current = roundRef.current = pullRef.current = null
      library?.dispose()
      libraryRef.current = null
      board?.dispose()
      boardRef.current = null
      shutBook?.()
      bookRef.current = null
      onDesk.forEach(o => { o.visible = true })
      if (pointedRef.current) shelfRef.current.onNear(null)
      canvas.classList.remove('is-on-book')
      lights.forEach(light => light.layers.disable(HELD_LAYER))
      canvas.style.position = canvas.style.zIndex = ''
      if (screen) screen.style.filter = ''
      if (keyLight) keyLight.shadow.needsUpdate = true
      invalidate()
    }
  }, [holding, id, room, scene, gl, screenRef, keyLightRef, invalidate])

  useEffect(() => {
    if (!holding || id !== 'keyboard') return
    return watchBoard(invalidate)
  }, [holding, id, invalidate])

  useEffect(() => {
    if (!holding || !isNotebook(id)) return
    return watchBook(invalidate)
  }, [holding, id, invalidate])

  useEffect(() => {
    if (!holding || id !== 'compute_node') return
    const unwatch = [watchMacStudioState(invalidate), watchRoomState(invalidate)]
    return () => unwatch.forEach(stop => stop())
  }, [holding, id, invalidate])

  // The hand: a drag anywhere on the canvas, or the arrow keys.
  useEffect(() => {
    if (!holding) return
    const canvas = gl.domElement
    if (STAYS_PUT.has(id)) {
      canvas.classList.add('is-fixed')
      if (id !== 'bookshelf') return () => canvas.classList.remove('is-fixed')
      // Nothing turns it; its books are pressed.
      let from: { pointer: number; x: number; y: number } | null = null
      const ask = (event: PointerEvent, press: boolean) => {
        shelfAskRef.current = { x: event.clientX, y: event.clientY, press, mouse: event.pointerType === 'mouse' }
        invalidate()
      }
      const down = (event: PointerEvent) => {
        if (event.button === 0) from = { pointer: event.pointerId, x: event.clientX, y: event.clientY }
      }
      const move = (event: PointerEvent) => { if (event.pointerType === 'mouse' && !shelfAskRef.current?.press) ask(event, false) }
      const up = (event: PointerEvent) => {
        if (from?.pointer === event.pointerId && Math.hypot(event.clientX - from.x, event.clientY - from.y) < 2 * TAP_PX) ask(event, true)
        from = null
      }
      const leave = () => {
        shelfAskRef.current = null
        if (pointedRef.current) shelfRef.current.onNear(pointedRef.current = null)
        invalidate()
      }
      canvas.addEventListener('pointerdown', down)
      canvas.addEventListener('pointermove', move)
      canvas.addEventListener('pointerup', up)
      canvas.addEventListener('pointerleave', leave)
      return () => {
        canvas.classList.remove('is-fixed')
        canvas.removeEventListener('pointerdown', down)
        canvas.removeEventListener('pointermove', move)
        canvas.removeEventListener('pointerup', up)
        canvas.removeEventListener('pointerleave', leave)
      }
    }
    let hand: { pointer: number; x: number; y: number; time: number } | null = null
    let moved = 0
    const ask = (event: PointerEvent) => {
      if (!piecesRef.current) return
      askRef.current = { x: event.clientX, y: event.clientY }
      invalidate()
    }
    const turn = (dx: number, dy: number) => {
      steerRef.current = roundRef.current = null
      turnRef.current = dragged(turnRef.current, dx, dy, id)
      invalidate()
    }
    /** What of the Mac Studio is under the pointer, by the last picture drawn. */
    const macAt = (event: PointerEvent) => {
      const { left, top, width, height } = canvas.getBoundingClientRect()
      ray.layers.set(HELD_LAYER)
      ray.setFromCamera(new T.Vector2(((event.clientX - left) / width) * 2 - 1, 1 - ((event.clientY - top) / height) * 2), eye)
      return macRef.current?.pick(ray) ?? null
    }
    const pointMac = (event: PointerEvent) => {
      if (!macRef.current) return
      const piece = macAt(event)
      canvas.classList.toggle('is-on-piece', Boolean(piece))
      pointAtMac(piece)
    }
    /** A plug taken in the hand follows it along its slot. */
    /** The hand is on its power button. */
    let onPower = false
    let push: { from: number; x: number; y: number; way: T.Vector2 } | null = null
    const take = (event: PointerEvent, piece: MacPlug) => {
      const { from, to, in: at } = macRef.current!.slot(piece)
      const { width, height } = canvas.getBoundingClientRect()
      const a = from.project(eye), b = to.project(eye)
      const way = new T.Vector2((b.x - a.x) * width / 2, (a.y - b.y) * height / 2)
      if (way.length() < 1) way.set(0, -1)
      way.setLength(Math.max(PUSH_PX, way.length()))
      push = { from: at, x: event.clientX, y: event.clientY, way }
      pullRef.current = { piece, in: at }
    }
    const down = (event: PointerEvent) => {
      if (hand || event.button !== 0) return
      hand = { pointer: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp }
      spinRef.current = 0
      moved = 0
      canvas.setPointerCapture(event.pointerId)
      const piece = macRef.current && macAt(event)
      onPower = piece === 'power'
      if (onPower) pressMacPower()
      else if (piece && piece !== 'power') take(event, piece)
    }
    const move = (event: PointerEvent) => {
      if (!hand && event.pointerType === 'mouse') {
        ask(event)
        pointMac(event)
      }
      if (hand?.pointer !== event.pointerId) return
      const dx = event.clientX - hand.x
      moved += Math.hypot(dx, event.clientY - hand.y)
      if (onPower) return
      if (push && pullRef.current) {
        const along = new T.Vector2(event.clientX - push.x, event.clientY - push.y).dot(push.way) / push.way.lengthSq()
        pullRef.current.in = T.MathUtils.clamp(push.from + along, 0, 1)
        hand = { pointer: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp }
        invalidate()
        return
      }
      const before = turnRef.current.yaw
      turn(dx, event.clientY - hand.y)
      const seconds = Math.max(0.008, (event.timeStamp - hand.time) / 1000)
      spinRef.current = T.MathUtils.clamp((turnRef.current.yaw - before) / seconds, -8, 8)
      hand = { pointer: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp }
    }
    const up = (event: PointerEvent) => {
      if (hand?.pointer !== event.pointerId) return
      // Held still before letting go: it stays as it is.
      if (event.timeStamp - hand.time > 80 || reducedMotionRef.current) spinRef.current = 0
      hand = null
      if (onPower) {
        onPower = false
        releaseMacPower(event.type !== 'pointerup')
        return
      }
      if (push && pullRef.current) {
        const { piece, in: at } = pullRef.current
        const wasIn = Boolean(getMacStudio().plugged[piece])
        push = pullRef.current = null
        // A tap pushes it in or pulls it out; a drag leaves it at the end it is nearer to.
        if (event.type === 'pointerup' && (moved < TAP_PX || at > 0.5 !== wasIn)) pushMacPiece(piece)
        invalidate()
        return
      }
      if (moved < TAP_PX && event.type === 'pointerup') {
        spinRef.current = 0
        ask(event)
      }
      invalidate()
    }
    const key = (event: KeyboardEvent) => {
      const step = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[event.key]
      if (!step || (event.target instanceof Element && event.target.closest('input, select, textarea'))) return
      event.preventDefault()
      spinRef.current = 0
      turn(step[0], step[1])
    }
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', up)
    window.addEventListener('keydown', key)
    return () => {
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
      window.removeEventListener('keydown', key)
      canvas.classList.remove('is-on-piece')
    }
  }, [holding, id, gl, eye, ray, invalidate])

  // Not in the room (its model failed): there is nothing to wait for.
  useEffect(() => {
    if (!holding || heldRef.current) return
    if (view === 'focusing') onArrive('focused')
    else if (view === 'returning') onArrive('room')
  }, [holding, view, onArrive])
  useEffect(() => { invalidate() }, [view, apart, covered, size, insets, shelf.near, shelf.out, shelf.open, shelf.aside, invalidate])
  useEffect(() => {
    libraryRef.current?.relabel(shelf.lang)
    invalidate()
  }, [shelf.lang, invalidate])

  /** One frame while something is held; false when nothing is, and the room draws as usual. */
  function drawHeld(now: number): boolean {
    const held = heldRef.current
    const behind = behindRef.current
    if (!holding || !held || !behind) return false
    const still = reducedMotionRef.current
    const dt = lastRef.current ? Math.min(0.25, (now - lastRef.current) / 1000) : 0
    lastRef.current = now

    const goingBack = view === 'returning'
    const before = outRef.current
    const notebook = bookRef.current
    const [outS, backS] = notebook ? [BOOK_OUT_S, BOOK_BACK_S] : [OUT_S, BACK_S]
    // A notebook is shut before it goes.
    const waits = goingBack && notebook && !mayLeave(notebook.book)
    const out = still ? (goingBack ? 0 : 1) : waits ? before : T.MathUtils.clamp(before + (goingBack ? -dt / backS : dt / outS), 0, 1)
    outRef.current = out
    // It goes back together on its way home.
    const takeApart = apart && !goingBack
    if (takeApart && !piecesRef.current) {
      piecesRef.current = explode(held.id, held.roots, HELD_LAYER)
      apartRef.current = 0
      const to = apartTurn(held.id)
      const from = { ...turnRef.current, yaw: Math.atan2(Math.sin(turnRef.current.yaw), Math.cos(turnRef.current.yaw)) }
      steerRef.current = piecesRef.current && to ? { from, to } : null
      if (steerRef.current) spinRef.current = 0
    }
    const pieces = piecesRef.current
    if (pieces) {
      apartRef.current = still ? Number(takeApart) : T.MathUtils.clamp(apartRef.current + (takeApart ? dt / APART_S : -dt / TOGETHER_S), 0, 1)
      pieces.set(apartRef.current)
      if (!takeApart) {
        askRef.current = null
        if (partRef.current) onPart(partRef.current = null)
        pieces.highlight(null)
      }
      if (apartRef.current !== Number(takeApart)) invalidate()
      else if (!takeApart) {
        pieces.dispose()
        piecesRef.current = null
      }
    }
    if (goingBack && out === 0 && !piecesRef.current) {
      // It is back where it stood: this frame draws the room whole again, over the blurred one.
      heldRef.current = null
      // With motion turned off its cover has not had the time to shut.
      bookRef.current?.book.step(Infinity, true, 0)
      held.release()
      if (keyLightRef.current) keyLightRef.current.shadow.needsUpdate = true
      onArrive('room')
      return false
    }
    if (view === 'focusing' && out === 1) {
      onArrive('focused')
      if (macRef.current) reportMacStudio({ kind: 'out' })
    }

    // Let go in the middle of a turn, it spins on and slows down.
    if (Math.abs(spinRef.current) > 0.05 && !gl.domElement.matches(':active')) {
      turnRef.current = { ...turnRef.current, yaw: turnRef.current.yaw + spinRef.current * dt }
      spinRef.current *= Math.exp(-4 * dt)
      invalidate()
    }
    if (out !== (goingBack ? 0 : 1)) invalidate()

    const eased = out * out * (3 - 2 * out)
    camera.updateMatrixWorld()
    const apartEased = apartRef.current * apartRef.current * (3 - 2 * apartRef.current)
    if (steerRef.current) {
      const { from, to } = steerRef.current
      turnRef.current = { yaw: T.MathUtils.lerp(from.yaw, to.yaw, apartEased), tip: T.MathUtils.lerp(from.tip, to.tip, apartEased) }
      if (apartRef.current === 1) steerRef.current = null
    }
    const mac = macRef.current
    if (mac) {
      const { turnTo } = getMacStudio()
      if (turnTo && turnTo.ask !== askedRef.current) {
        askedRef.current = turnTo.ask
        spinRef.current = 0
        roundRef.current = { from: turnRef.current, to: sideTurn(held.id, turnTo.side === 'back', turnRef.current), at: 0 }
      }
      const round = roundRef.current
      if (round) {
        round.at = still ? 1 : Math.min(1, round.at + dt / ROUND_S)
        const s = smooth(round.at)
        turnRef.current = { yaw: T.MathUtils.lerp(round.from.yaw, round.to.yaw, s), tip: T.MathUtils.lerp(round.from.tip, round.to.tip, s) }
        if (round.at === 1) roundRef.current = null
        invalidate()
      }
    }
    const canvas = gl.domElement
    let area = freeArea(size, insets, covered)
    const library = libraryRef.current
    if (library) {
      // As wide as three books, it leaves the button that closes it a place at the side.
      area = { ...area, left: area.left + area.width * 0.07, width: area.width * 0.86 }
      const { near, out: taken, open, aside } = shelfRef.current
      if (aside) {
        const { left, top } = canvas.getBoundingClientRect()
        asideAreaRef.current = { ...aside, left: aside.left - left, top: aside.top - top }
      }
      const away = Number(Boolean(aside) && !goingBack)
      asideRef.current = still ? away : T.MathUtils.clamp(asideRef.current + (away ? dt : -dt) / ASIDE_S, 0, 1)
      if (asideRef.current !== away) invalidate()
      const to = asideAreaRef.current
      if (to && asideRef.current) {
        const s = smooth(asideRef.current)
        const between = (key: keyof Area) => T.MathUtils.lerp(area[key], to[key], s)
        area = { left: between('left'), top: between('top'), width: between('width'), height: between('height') }
      }
      // Out of the room's shelf it grows, and into it it shrinks away.
      library.grow(smooth(Math.min(1, out / 0.35)))
      if (library.step(still ? 1 : dt, { near: goingBack ? null : pointedRef.current ?? near, out: taken, gone: open })) invalidate()
    }
    const board = boardRef.current
    if (board) {
      const state = getBoard()
      if (state.spot) {
        const { left, top } = canvas.getBoundingClientRect()
        area = { ...state.spot, left: state.spot.left - left, top: state.spot.top - top }
      }
      area = boardArea(area, turnRef.current.tip)
      if (board.step(still ? 1 : dt, state)) invalidate()
    }
    if (notebook) {
      const { book, home } = notebook
      if (book.step(still ? Infinity : dt, goingBack, out)) invalidate()
      held.place(bookTransform(home, camera, size, area, out, book.openness()), eased)
      book.report(camera, canvas.getBoundingClientRect(), !goingBack && out === 1)
    } else held.place(heldTransform(held.box, camera, size, area, turnRef.current, eased, 1 + ((piecesRef.current?.reach ?? 1) - 1) * apartEased, held.faceOn, held.tips), eased)
    if (mac) {
      // How much its front is turned to the eye: 1 straight on, -1 its back.
      const facing = Math.cos(turnRef.current.yaw - firstTurn(held.id).yaw)
      // Edge on it is neither: it stays what it was.
      if (Math.abs(facing) > 0.2) seeMacSide(facing > 0 ? 'front' : 'back')
      if (mac.step(still ? 1 : dt, getMacStudio(), facing * eased, pullRef.current, !getMacStudio().plugged.cord ? 'off' : getRoomState().sleep ? 'asleep' : getRoomState().screenOn ? 'on' : 'ready')) invalidate()
    }

    if (still || now - roomDrawnRef.current >= ROOM_EVERY_MS) {
      roomDrawnRef.current = now
      gl.render(scene, camera)
      // Once it is well blurred, a third of the pixels each way show the same, and blur nine times as fast.
      const share = eased > 0.6 ? 1 / 3 : 1
      const width = Math.round(canvas.width * share), height = Math.round(canvas.height * share)
      if (behind.width !== width || behind.height !== height) {
        behind.width = width
        behind.height = height
      }
      const picture = behind.getContext('2d')!
      picture.clearRect(0, 0, behind.width, behind.height)
      picture.drawImage(canvas, 0, 0, width, height)
    }
    const fade = (blur: number) => `blur(${(blur * eased).toFixed(2)}px) opacity(${(1 - (1 - FADED) * eased).toFixed(3)})`
    behind.style.filter = fade(BLUR_PX)
    const screen = screenRef.current
    if (screen) {
      // Its blur shrinks with it: the surface is scaled down onto the display.
      const { a, b } = new DOMMatrix(screen.style.transform)
      screen.style.filter = fade(BLUR_PX / Math.max(0.05, Math.hypot(a, b)))
    }
    // Over the main display's surface (z-index 8).
    canvas.style.position = 'relative'
    canvas.style.zIndex = '9'

    // It floats close to the eye, and may reach behind it: this pass has its own depth range.
    eye.copy(camera, false)
    eye.near = -60
    eye.updateProjectionMatrix()
    eye.layers.set(HELD_LAYER)
    if (askRef.current && piecesRef.current) {
      const { left, top, width, height } = canvas.getBoundingClientRect()
      const { x, y } = askRef.current
      askRef.current = null
      ray.layers.set(HELD_LAYER)
      ray.setFromCamera(new T.Vector2(((x - left) / width) * 2 - 1, 1 - ((y - top) / height) * 2), eye)
      const part = piecesRef.current.pick(ray)
      piecesRef.current.highlight(part)
      if (part !== partRef.current) onPart(partRef.current = part)
    }
    if (shelfAskRef.current && library) {
      const { left, top, width, height } = canvas.getBoundingClientRect()
      const { x, y, press, mouse } = shelfAskRef.current
      shelfAskRef.current = null
      ray.layers.set(HELD_LAYER)
      const at = (dx: number, dy: number) => {
        ray.setFromCamera(new T.Vector2(((x + dx - left) / width) * 2 - 1, 1 - ((y + dy - top) / height) * 2), eye)
        return library.pick(ray)
      }
      // A mouse presses the book it has just been told it is on, though that has since come out from under it a little.
      const book = goingBack || shelfRef.current.out ? null : (press && mouse && pointedRef.current) || at(0, 0)
        // A finger is broad, and on a phone the books are not.
        || (press && !mouse && (at(-10, 0) ?? at(10, 0) ?? at(0, -10) ?? at(0, 10))) || null
      canvas.classList.toggle('is-on-book', Boolean(book))
      if (press) {
        if (book) shelfRef.current.onBook(book)
      } else if (book !== pointedRef.current) {
        shelfRef.current.onNear(pointedRef.current = book)
        invalidate()
      }
    }
    // Lit well enough to look at whatever the hour, and by the room's own light as it goes home.
    const lit = lightsRef.current.map(light => light.intensity)
    const environment = scene.environmentIntensity
    for (const light of lightsRef.current) {
      const least = (light as T.HemisphereLight).isHemisphereLight ? 1.1 : (light as T.DirectionalLight).isDirectionalLight ? 1.3 : 0
      light.intensity = T.MathUtils.lerp(light.intensity, Math.max(light.intensity, least), eased)
    }
    scene.environmentIntensity = T.MathUtils.lerp(environment, Math.max(environment, 0.7), eased)
    const { autoUpdate } = gl.shadowMap
    gl.shadowMap.autoUpdate = false
    gl.render(scene, eye)
    gl.shadowMap.autoUpdate = autoUpdate
    // The bookcase, or a notebook's pages, are drawn for the first time as it sets out: what getting it ready took is not part of its way.
    if ((library || notebook) && !before) lastRef.current = performance.now()
    scene.environmentIntensity = environment
    lightsRef.current.forEach((light, i) => { light.intensity = lit[i] })
    return true
  }

  return { drawHeld }
}
