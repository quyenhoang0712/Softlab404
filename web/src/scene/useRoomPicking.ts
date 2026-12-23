import { useEffect, useMemo, useRef, type MutableRefObject, type RefObject } from 'react'
import type { OrbitControls } from '@react-three/drei/core/OrbitControls.js'
import type { ComponentRef } from 'react'
import * as T from 'three'
import type { InteractiveId } from '../rooms/node_01/vision/interactions'
import type { ReconstructionStage } from '../transition/types'
import { createBuddyDriver, type BuddyMode } from './deskBuddy'
import { findInteractiveTarget, targetAlong, type InteractiveTarget } from './hitbox'
import type { HoverHighlightController } from './HoverHighlight'
import type { makeRoom } from './room'
import type { RoomMotion } from './roomMotion'
import {
  coarsePointer, NO_TARGET, PIP_OPEN_DELAY, PIP_PRESS_MS, reducedMotion,
  type MonitorPointerEvent, type RoomPointerEvent, type SceneReact, type SceneReaction, type View,
} from './roomView'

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
  motionQuery,
  hoverHighlightRef,
  buddyLiveRef,
  controls,
  camera,
  size,
  gl,
  events,
  invalidate,
  domHoverSetterRef,
  pointerMissedRef,
  reactRef,
  onMonitorHover,
  onHoverInteractive,
  onSelectInteractive,
  onHoverAnchor,
}: {
  visible: boolean
  paused: boolean
  revealStage: ReconstructionStage
  view: View
  activeHotspotId: InteractiveId | null
  parts: Room
  motion: RoomMotion
  motionQuery: MediaQueryList
  hoverHighlightRef: MutableRefObject<HoverHighlightController | null>
  buddyLiveRef: MutableRefObject<boolean>
  controls: RefObject<ComponentRef<typeof OrbitControls> | null>
  camera: T.OrthographicCamera
  size: { width: number; height: number }
  gl: T.WebGLRenderer
  events: { update?: () => void }
  invalidate: () => void
  domHoverSetterRef: RefObject<((hovered: boolean) => void) | null>
  pointerMissedRef: RefObject<((event: MouseEvent) => void) | null>
  reactRef?: RefObject<SceneReact | null>
  onMonitorHover?: (hovered: boolean) => void
  onHoverInteractive?: (id: InteractiveId | null) => void
  onSelectInteractive?: (id: InteractiveId) => void
  onHoverAnchor?: (point: { x: number; y: number } | null) => void
}) {
  const { room, buddy, dock } = parts
  const hover = useRef(false)
  const hoveredIdRef = useRef<InteractiveId | null>(null)
  // The pointer is on PIP itself (it stands for the MacBook's PIP Terminal, but outlines on its own).
  const hoveredPipRef = useRef(false)
  // When the pointer last went down on PIP, and a pending open of its terminal after the hop.
  const pipPressRef = useRef(0)
  const pipOpenTimerRef = useRef<number | null>(null)
  // The pointer is over the canvas and not dragging the view: PIP may walk in or out from under it.
  const pointerInsideRef = useRef(false)
  const draggingRef = useRef(false)
  const lastRehoverRef = useRef(0)
  const lastAnchorRef = useRef<{ x: number; y: number } | null>(null)
  const anchorPoint = useMemo(() => new T.Vector3(), [])
  const toCamera = useMemo(() => new T.Vector3(), [])
  // PIP walks on its own clock: frozen with the room (a workspace open, say), it carries on from
  // where it stood; only the reconstruction and reduced motion send it home.
  const pipDriver = useMemo(() => createBuddyDriver(buddy, dock), [buddy, dock])
  /** PIP's time now, for a reaction. */
  const pipNow = () => pipDriver.now(performance.now() / 1000)

  // Sync subtle 3D highlight when activeHotspotId changes (hover or keyboard focus)
  useEffect(() => {
    const canHighlight = visible && view === 'room' && !paused && revealStage === 'active'
    // On PIP the outline is PIP's own and walks with it; the MacBook it stands for stays plain.
    const onPip = canHighlight && hoveredPipRef.current && activeHotspotId !== null && activeHotspotId === hoveredIdRef.current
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
    if (pipOpenTimerRef.current !== null) window.clearTimeout(pipOpenTimerRef.current)
    pipOpenTimerRef.current = null
  }, [])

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
    if ((was === 'lab-door') !== (id === 'lab-door')) motion.hoverDoor(id === 'lab-door', nowSec, motionQuery.matches)
    // PIP stops (a jump lands first), turns to the camera and waves, whatever it was doing; the
    // MacBook it stands for still makes it wave from wherever it is.
    if (buddyLiveRef.current && pip && !wasPip) buddy.react('hover', pipNow(), cameraYaw())
    else if (buddyLiveRef.current && id === 'macbook' && !pip && was !== 'macbook') buddy.react('hover', pipNow())
    onHoverInteractive?.(id)
    const canHighlight = view === 'room' && !paused && revealStage === 'active'
    hoverHighlightRef.current?.setTracked(canHighlight && pip ? buddy.object : null)
    hoverHighlightRef.current?.setHovered(canHighlight && !pip ? id : null)
    gl.domElement.style.cursor = (id !== null || hover.current) && view === 'room' ? 'pointer' : 'grab'
    invalidate()
  }

  /** A click on PIP: it stops and hops, then its terminal opens (once, however many clicks). */
  function selectPip() {
    pipPressRef.current = 0
    updateHoveredObject(NO_TARGET)
    const live = buddyLiveRef.current
    if (live) buddy.react('click', pipNow(), cameraYaw())
    invalidate()
    if (pipOpenTimerRef.current !== null) return
    pipOpenTimerRef.current = window.setTimeout(() => {
      pipOpenTimerRef.current = null
      onSelectInteractive?.('macbook')
    }, live && !reducedMotion() ? PIP_OPEN_DELAY : 0)
  }

  const canInteract = () => view === 'room' && !paused && revealStage === 'active'

  // What a click does in the room itself (the hotspots and the keyboard come this way too).
  if (reactRef) reactRef.current = id => {
    const nowSec = performance.now() / 1000
    const still = motionQuery.matches
    let reaction: SceneReaction | null = null
    switch (id) {
      case 'pip-dock':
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
      reducedMotion: motionQuery.matches,
    })
    if (mode === 'run') {
      if (moving) invalidate()
      // R3F ray-casts only when the pointer moves: when PIP walks under a still pointer, or out
      // from under it, cast again from where the pointer is (about ten times a second).
      if (moving && pointerInsideRef.current && !draggingRef.current && view === 'room' && !paused && now - lastRehoverRef.current > 100) {
        lastRehoverRef.current = now
        events.update?.()
      }
    }
    return mode
  }

  /** The hover label rides on PIP's head while the pointer is on it. */
  function trackPipLabel() {
    if (hoveredPipRef.current && onHoverAnchor) {
      camera.updateMatrixWorld()
      buddy.object.updateMatrixWorld()
      anchorPoint.set(0, 84, 0)
      buddy.object.localToWorld(anchorPoint).project(camera)
      const x = Math.round((anchorPoint.x + 1) * size.width / 2), y = Math.round((1 - anchorPoint.y) * size.height / 2)
      const last = lastAnchorRef.current
      if (!last || last.x !== x || last.y !== y) {
        lastAnchorRef.current = { x, y }
        onHoverAnchor({ x, y })
      }
    }
  }

  const roomHandlers = {
    onPointerMove: (event: RoomPointerEvent) => {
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
