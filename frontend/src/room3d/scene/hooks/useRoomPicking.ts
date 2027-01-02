import { useEffect, useMemo, useRef, type MutableRefObject, type RefObject } from 'react'
import type { OrbitControls } from '@react-three/drei/core/OrbitControls.js'
import type { ComponentRef } from 'react'
import * as T from 'three'
import { chooseRobotPart } from '../../../shared/robot/robotStore'
import type { InteractiveId } from '../../lab/interactions'
import type { PokeStage } from '../../../pip'
import { reportMischief } from '../../../pip/room/labMischief'
import { getPipBattery } from '../../../pip/moodBridge'
import { isPipInCorner, watchPipCorner } from '../../../pip/room/corner'
import { getPipPresence, pipRoutine, rousePip, watchPipPresence } from '../../../pip/presence'
import { isRoomAsleep, watchMacStudio } from '../../../pip/host/macStudio'
import { isStudying, watchStudying } from '../../../pip/room/studySession'
import type { ReconstructionStage } from '../../../shared/transition'
import { createBuddyDriver, type BuddyMode } from '../../../pip/body/buddyDriver'
import { findInteractiveTarget, targetAlong, type InteractiveTarget } from '../hitbox'
import type { HoverHighlightController } from '../HoverHighlight'
import type { makeRoom } from '../room'
import type { RoomMotion } from '../roomMotion'
import {
  coarsePointer, NO_TARGET, PIP_PRESS_MS,
  type MonitorPointerEvent, type RoomPointerEvent, type SceneReact, type SceneReaction, type View,
} from '../roomView'

type Room = ReturnType<typeof makeRoom>

/**
 * The pointer in the room: what it hovers (outlined, labelled, the cursor a hand), what a click
 * opens or sets moving, and PIP on the desk, which stops, faces the camera and hops when it is the target.
 */
export function useRoomPicking({
  visible,
  paused,
  revealStage,
  view,
  activeHotspotId,
  parts,
  motion,
  reducedMotion,
  hoverHighlightRef,
  buddyLiveRef,
  controls,
  camera,
  size,
  gl,
  events,
  invalidate,
  drawSoon,
  domHoverSetterRef,
  pointerMissedRef,
  reactRef,
  onMonitorHover,
  onHoverInteractive,
  onSelectInteractive,
  onPetPip,
  onHoverAnchor,
  trackPipBubble = false,
  onPipScreenPos,
  inDrawer = false,
  robotWork = false,
}: {
  visible: boolean
  paused: boolean
  revealStage: ReconstructionStage
  view: View
  activeHotspotId: InteractiveId | null
  parts: Room
  motion: RoomMotion
  reducedMotion: boolean
  hoverHighlightRef: MutableRefObject<HoverHighlightController | null>
  buddyLiveRef: MutableRefObject<boolean>
  controls: RefObject<ComponentRef<typeof OrbitControls> | null>
  camera: T.OrthographicCamera
  size: { width: number; height: number }
  gl: T.WebGLRenderer
  events: { update?: () => void }
  invalidate: () => void
  /** A frame for what moves by itself (useSteadyFrames). */
  drawSoon: () => void
  domHoverSetterRef: RefObject<((hovered: boolean) => void) | null>
  pointerMissedRef: RefObject<((event: MouseEvent) => void) | null>
  reactRef?: RefObject<SceneReact | null>
  onMonitorHover?: (hovered: boolean) => void
  onHoverInteractive?: (id: InteractiveId | null) => void
  onSelectInteractive?: (id: InteractiveId) => void
  onPetPip?: (stage: PokeStage, chargingInDock?: boolean) => void
  onHoverAnchor?: (point: { x: number; y: number } | null) => void
  trackPipBubble?: boolean
  onPipScreenPos?: (point: { x: number; y: number } | null) => void
  /** The camera looks into a drawer of robot parts: they take the pointer. */
  inDrawer?: boolean
  /** The visitor is at their robot: PIP keeps to its dock, clear of the arm. */
  robotWork?: boolean
}) {
  const { room, buddy, dock } = parts
  const hover = useRef(false)
  const hoveredIdRef = useRef<InteractiveId | null>(null)
  // The pointer is on PIP itself (outlined on its own; clicking pets PIP instead of opening Terminal).
  const hoveredPipRef = useRef(false)
  // When the pointer last went down on PIP (so a step out from under the pointer still counts as a click).
  const pipPressRef = useRef(0)
  const pipPokeRef = useRef<{ count: number; lastAt: number }>({ count: 0, lastAt: 0 })
  // The pointer is over the canvas and not dragging the view: PIP may walk in or out from under it.
  const pointerInsideRef = useRef(false)
  const draggingRef = useRef(false)
  const lastRehoverRef = useRef(0)
  const lastAnchorRef = useRef<{ x: number; y: number } | null>(null)
  const lastBubblePosRef = useRef<{ x: number; y: number } | null>(null)
  const anchorPoint = useMemo(() => new T.Vector3(), [])
  const toCamera = useMemo(() => new T.Vector3(), [])
  // PIP walks on its own clock: frozen with the room (a workspace open, say), it carries on from
  // where it stood; only the reconstruction and reduced motion send it home.
  const pipDriver = useMemo(() => createBuddyDriver(buddy, dock), [buddy, dock])
  /** PIP's time now, for a reaction. */
  const pipNow = () => pipDriver.now(performance.now() / 1000)

  // Hidden, asleep or told to stay put (the visitor's settings, from either Terminal): PIP does so here too.
  useEffect(() => {
    const sync = () => {
      const routine = pipRoutine(getPipPresence())
      // While the visitor works by the timer, PIP keeps to its dock and does not distract.
      buddy.setRoutine(routine === 'free' && (isStudying() || robotWork) ? 'stay' : routine)
      // The room put to sleep: it yawns, goes to its dock and sleeps too, whatever it was told before.
      buddy.setRoomAsleep(isRoomAsleep(), pipDriver.now(performance.now() / 1000))
      // In the corner of a popup, it is not here as well.
      buddy.object.visible = routine !== 'away' && !isPipInCorner()
      invalidate()
    }
    sync()
    const unwatch = [watchPipPresence(sync), watchStudying(sync), watchPipCorner(sync), watchMacStudio(event => { if (event.kind === 'room') sync() })]
    return () => unwatch.forEach(stop => stop())
  }, [buddy, pipDriver, invalidate, robotWork])

  // Sync subtle 3D highlight when activeHotspotId changes (hover or keyboard focus)
  useEffect(() => {
    const canHighlight = visible && view === 'room' && !paused && revealStage === 'active'
    // On PIP the outline is PIP's own and walks with it; the MacBook stays plain.
    const onPip = canHighlight && hoveredPipRef.current
    hoverHighlightRef.current?.setTracked(onPip ? buddy.object : null)
    hoverHighlightRef.current?.setHovered(canHighlight && !onPip ? activeHotspotId : null)
    invalidate()
  }, [activeHotspotId, visible, view, paused, revealStage, invalidate, buddy, hoverHighlightRef])

  // Whether the pointer is over the canvas, so PIP walking under a still pointer can be noticed.
  useEffect(() => {
    const el = gl.domElement
    const enter = (e: PointerEvent) => { pointerInsideRef.current = e.pointerType !== 'touch' }
    const leave = () => { pointerInsideRef.current = false }
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointermove', enter)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointermove', enter)
      el.removeEventListener('pointerleave', leave)
    }
  }, [gl])

  useEffect(() => () => {
    if (reactRef) reactRef.current = null
  }, [reactRef])

  /** The heading from PIP's room toward the camera, for PIP to face it. */
  function cameraYaw() {
    const orbit = controls.current
    if (!orbit) return undefined
    toCamera.subVectors(camera.position, orbit.target)
    return Math.atan2(toCamera.x, toCamera.z)
  }

  function leavePip() {
    if (!hoveredPipRef.current) return
    hoveredPipRef.current = false
    hoverHighlightRef.current?.setTracked(null)
    lastAnchorRef.current = null
    onHoverAnchor?.(null)
  }

  function setHover(value: boolean) {
    hover.current = value
    onMonitorHover?.(value)
    if (value) {
      leavePip()
      hoveredIdRef.current = 'main_computer'
      onHoverInteractive?.('main_computer')
    } else if (hoveredIdRef.current === 'main_computer') {
      hoveredIdRef.current = null
      onHoverInteractive?.(null)
    }
    hoverHighlightRef.current?.setHovered(view === 'room' && !paused && revealStage === 'active' ? hoveredIdRef.current : null)
    gl.domElement.style.cursor = (value || hoveredIdRef.current !== null) && view === 'room' ? 'pointer' : 'grab'
    invalidate()
  }

  domHoverSetterRef.current = setHover

  function updateHoveredObject({ id, pip }: InteractiveTarget) {
    if (hoveredIdRef.current === id && hoveredPipRef.current === pip) return
    const was = hoveredIdRef.current, wasPip = hoveredPipRef.current
    if (!pip) leavePip()
    hoveredIdRef.current = id
    hoveredPipRef.current = pip
    const nowSec = performance.now() / 1000
    // The door stands ajar under the pointer, and shuts again when it leaves.
    if ((was === 'lab-door') !== (id === 'lab-door')) motion.hoverDoor(id === 'lab-door', nowSec, reducedMotion)
    // PIP stops (a jump lands first), turns to the camera and waves, whatever it was doing; the
    // MacBook still makes it wave from wherever it is.
    if (buddyLiveRef.current && pip && !wasPip) buddy.react('hover', pipNow(), cameraYaw())
    else if (buddyLiveRef.current && id === 'macbook' && !pip && was !== 'macbook') buddy.react('hover', pipNow())
    onHoverInteractive?.(pip ? null : id)
    const canHighlight = view === 'room' && !paused && revealStage === 'active'
    hoverHighlightRef.current?.setTracked(canHighlight && pip ? buddy.object : null)
    hoverHighlightRef.current?.setHovered(canHighlight && !pip ? id : null)
    gl.domElement.style.cursor = (id !== null || hover.current) && view === 'room' ? 'pointer' : 'grab'
    invalidate()
  }

  /** A click on PIP: if hiding, pops out ("found me!"); otherwise escalating reaction (1..4), never opening Terminal. */
  function selectPip() {
    pipPressRef.current = 0
    updateHoveredObject(NO_TARGET)
    // Found, in hide-and-seek.
    if (buddy.isSeekHidden()) {
      onPetPip?.(1, false)
      return
    }
    // Touched, it wakes.
    rousePip()
    const live = buddyLiveRef.current
    const hidSpot = buddy.hidingSpot()
    if (live && hidSpot && (buddy.mood() === 'hiding' || buddy.mood() === 'fleeing')) {
      buddy.unhide(pipNow())
      reportMischief({ kind: 'found', spot: hidSpot })
      invalidate()
      return
    }
    // Only a PIP standing in its dock now with battery below full is plugged in and charging;
    // a chair nap or a PIP that just stepped off the dock is not.
    const chargingInDock = buddy.docked() && getPipBattery().energy < 1
    if (chargingInDock) {
      if (live) buddy.react('grumble', pipNow(), cameraYaw())
      invalidate()
      onPetPip?.(1, true)
      return
    }
    const now = performance.now()
    const poke = pipPokeRef.current
    const count = now - poke.lastAt > 12_000 ? 1 : poke.count + 1
    pipPokeRef.current = { count, lastAt: now }
    const stage: PokeStage = count <= 2 ? 1 : count <= 4 ? 2 : count <= 6 ? 3 : 4
    if (live) {
      const reaction = stage === 1 ? 'click' : stage === 2 ? 'tickle' : stage === 3 ? 'annoyed' : 'pout'
      buddy.react(reaction, pipNow(), cameraYaw())
    }
    invalidate()
    onPetPip?.(stage, false)
  }

  const canInteract = () => view === 'room' && !paused && revealStage === 'active'

  // What a click does in the room itself (the hotspots and the keyboard come this way too).
  if (reactRef) reactRef.current = id => {
    const nowSec = performance.now() / 1000
    const still = reducedMotion
    let reaction: SceneReaction | null = null
    switch (id) {
      case 'pip-dock':
        // Hidden or asleep, its dock is where to call it from.
        rousePip()
        // Charging: PIP hops out for a stroll. Out: it walks home and docks (the dock flashes).
        reaction = { kind: 'pip', status: buddyLiveRef.current && revealStage === 'active' ? buddy.toggleDock(pipNow()) : 'resting' }
        break
      case 'window-blind': reaction = { kind: 'blind', closure: motion.cycleBlind(nowSec, still) }; break
      case 'office-chair': reaction = { kind: 'chair', pose: motion.cycleChair(nowSec, still) }; break
      case 'desk-drawer': reaction = { kind: 'drawer', open: motion.toggleDrawer(nowSec, still) }; break
      case 'snake-plant': motion.water(nowSec, still); reaction = { kind: 'plant' }; break
      case 'porsche-911': motion.flashCar(nowSec, still); reaction = { kind: 'car' }; break
      case 'robot-arm': motion.armSequence(nowSec, still); reaction = { kind: 'arm' }; break
      case 'soldering-station': reaction = { kind: 'solder', on: motion.toggleSolder(nowSec, still) }; break
      case 'pcb-bench': reaction = { kind: 'pcb', on: motion.togglePcb() }; break
      case 'lab-door': reaction = { kind: 'door', delayMs: motion.openDoor(nowSec, still) }; break
    }
    if (reaction) invalidate()
    return reaction
  }

  // A click that hit nothing, just after a press on PIP: PIP walked out from under the pointer.
  pointerMissedRef.current = event => {
    if (event.type !== 'click' || !canInteract() || performance.now() - pipPressRef.current > PIP_PRESS_MS) return
    selectPip()
  }

  /**
   * PIP on the desk, each frame: the ambient tick keeps it breathing; a step, turn, blink, wave or hop
   * asks for the frames it needs. Its dock's LED breathes green while PIP charges (on the ambient tick:
   * no extra frames) and eases to an amber standby while it is out. While the room is not live (a
   * workspace or the monitor open, the room hidden or paused, the tab away) PIP stands frozen where
   * it is, and its clock with it; the reconstruction and reduced motion stand it at home.
   */
  function stepPip(now: number): BuddyMode {
    const live = buddyLiveRef.current && revealStage === 'active' && !document.hidden
    // While the pointer is on PIP, it stays put and looks at the camera.
    if (live && hoveredPipRef.current) buddy.attend(pipNow(), cameraYaw())
    const { mode, moving } = pipDriver.frame(now / 1000, {
      running: buddyLiveRef.current && !document.hidden,
      revealed: revealStage === 'active',
      reducedMotion,
    })
    if (mode === 'run') {
      if (moving) drawSoon()
      // R3F ray-casts only when the pointer moves: when PIP walks under a still pointer, or out
      // from under it, cast again from where the pointer is (about ten times a second).
      if (moving && pointerInsideRef.current && !draggingRef.current && view === 'room' && !paused && now - lastRehoverRef.current > 100) {
        lastRehoverRef.current = now
        events.update?.()
      }
    }
    return mode
  }

  /** The hover label and 3D mood speech bubble ride on PIP's head while active. */
  function trackPipLabel() {
    const needHover = hoveredPipRef.current && Boolean(onHoverAnchor)
    const needBubble = trackPipBubble && Boolean(onPipScreenPos)
    if (!needHover && !needBubble) {
      if (lastBubblePosRef.current && onPipScreenPos) {
        lastBubblePosRef.current = null
        onPipScreenPos(null)
      }
      return
    }
    camera.updateMatrixWorld()
    buddy.object.updateMatrixWorld()
    anchorPoint.set(0, 86, 0)
    buddy.object.localToWorld(anchorPoint).project(camera)
    const x = Math.round((anchorPoint.x + 1) * size.width / 2), y = Math.round((1 - anchorPoint.y) * size.height / 2)
    if (needHover && onHoverAnchor) {
      const last = lastAnchorRef.current
      if (!last || last.x !== x || last.y !== y) {
        lastAnchorRef.current = { x, y }
        onHoverAnchor({ x, y })
      }
    }
    if (needBubble && onPipScreenPos) {
      const last = lastBubblePosRef.current
      if (!last || last.x !== x || last.y !== y) {
        lastBubblePosRef.current = { x, y }
        onPipScreenPos({ x, y })
      }
    }
  }

  useEffect(() => {
    if (!inDrawer) return
    const el = gl.domElement
    return () => { el.style.cursor = 'grab' }
  }, [inDrawer, gl])

  const roomHandlers = {
    onPointerMove: (event: RoomPointerEvent) => {
      if (inDrawer) {
        gl.domElement.style.cursor = parts.workshop.partHit(event.intersections) ? 'pointer' : 'default'
        return
      }
      if (event.pointerType === 'touch' || (view !== 'room' && view !== 'focused') || paused || revealStage !== 'active') return
      const target = targetAlong(event.intersections, room)
      if (target.id) event.stopPropagation()
      updateHoveredObject(target)
    },
    onPointerOut: () => {
      updateHoveredObject(NO_TARGET)
    },
    onPointerDown: (event: RoomPointerEvent) => {
      if (!canInteract()) return
      const target = targetAlong(event.intersections, room)
      pipPressRef.current = target.pip ? performance.now() : 0
      // Pressed on PIP: it stops right there, so the click lands on it.
      if (target.pip && buddyLiveRef.current) {
        if (!hoveredPipRef.current) buddy.react('hover', pipNow(), cameraYaw())
        buddy.attend(pipNow(), cameraYaw())
      }
    },
    onClick: (event: RoomPointerEvent) => {
      const maxDelta = event.pointerType === 'touch' || coarsePointer() ? 8 : 4
      if (inDrawer && !paused && event.delta <= maxDelta) {
        const part = parts.workshop.partHit(event.intersections)
        if (!part) return
        event.stopPropagation()
        chooseRobotPart(part.slot, part.id)
        return
      }
      if (event.delta > maxDelta || !canInteract()) return
      const target = targetAlong(event.intersections, room)
      // Pressed on PIP: the click is PIP's, even if PIP took a step from under the pointer.
      if (target.pip || performance.now() - pipPressRef.current < PIP_PRESS_MS) {
        event.stopPropagation()
        selectPip()
        return
      }
      if (!target.id) return
      event.stopPropagation()
      updateHoveredObject(NO_TARGET)
      if (target.id === 'macbook' && buddyLiveRef.current) buddy.react('click', pipNow())
      onSelectInteractive?.(target.id)
    },
  }

  const monitorHandlers = {
    onPointerMove: (event: MonitorPointerEvent) => {
      if (event.pointerType === 'touch' || (view !== 'room' && view !== 'focused') || paused || revealStage !== 'active') return
      event.stopPropagation()
      const { id } = findInteractiveTarget(event.object)
      if (id === 'lighting_bar') {
        if (hover.current) setHover(false)
        updateHoveredObject({ id: 'lighting_bar', pip: false })
      } else {
        updateHoveredObject(NO_TARGET)
        if (!hover.current) setHover(true)
      }
    },
    onPointerOut: () => {
      setHover(false)
      if (hoveredIdRef.current === 'lighting_bar') updateHoveredObject(NO_TARGET)
    },
    onClick: (event: MonitorPointerEvent) => {
      const maxDelta = event.pointerType === 'touch' || coarsePointer() ? 8 : 4
      if (event.delta > maxDelta || (view !== 'room' && view !== 'focused') || paused || revealStage !== 'active') return
      event.stopPropagation()
      const { id } = findInteractiveTarget(event.object)
      if (id === 'lighting_bar') {
        updateHoveredObject(NO_TARGET)
        onSelectInteractive?.('lighting_bar')
        return
      }
      setHover(false)
      updateHoveredObject(NO_TARGET)
      onSelectInteractive?.('main_computer')
    },
  }

  const orbitHandlers = {
    onStart: () => {
      draggingRef.current = true
      updateHoveredObject(NO_TARGET)
      setHover(false)
    },
    onEnd: () => {
      draggingRef.current = false
    },
  }

  return {
    /** The object under the pointer (the robot arm holds still while it is). */
    hoveredId: () => hoveredIdRef.current,
    monitorHovered: () => hover.current,
    /** PIP's clock: it stands still while PIP is frozen. */
    pipNow,
    stepPip,
    trackPipLabel,
    roomHandlers,
    monitorHandlers,
    orbitHandlers,
  }
}
