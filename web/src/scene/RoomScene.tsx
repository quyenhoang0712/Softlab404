import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei/core/OrbitControls.js'
import { Environment } from '@react-three/drei/core/Environment.js'
import { Lightformer } from '@react-three/drei/core/Lightformer.js'
import type { ComponentRef } from 'react'
import * as T from 'three'
import {
  makeMonitor, makeRoom, monitorWorldPosition as monitorPosition, monitorWorldYaw as monitorYaw, monitorScale,
  lampLightWorldPosition, barWorldPosition, roomFloorCenter,
} from './room'
import { disposeModel } from './geometry'
import { mountGlbProps, type GlbProgress } from './hybridProps'
import { monitorPropSlot } from './workstation'
import { isEvening, roomLight } from './lighting'
import { MonitorOS } from '../rooms/node_01/vision/MonitorOS'
import type { VisionContextValue } from '../rooms/node_01/vision/VisionContext'
import type { InteractiveId } from '../rooms/node_01/vision/interactions'
import { findInteractiveTarget, type InteractiveTarget } from './hitbox'
import { SpatialReconstructionController } from './SpatialReconstruction'
import { HoverHighlightController } from './HoverHighlight'
import type { ReconstructionStage } from '../transition/types'
import { usePip } from '../pip'
import { musicEngine } from '../rooms/node_01/vision/workspaces/musicEngine'
import { createRoomMotion } from './roomMotion'
import { createBuddyDriver } from './deskBuddy'

interface PipScreenMeta {
  obs: number
  rewards: number
  anim: string
}

export type View = 'room' | 'focusing' | 'focused' | 'returning'
export type RoomCommand = 'closer' | 'farther' | 'reset'

/** What a click did in the room, for the toast that says so. */
export type SceneReaction =
  /** PIP, from its dock: off for a stroll, on its way home, or at rest (reduced motion, paused). */
  | { kind: 'pip'; status: 'leaving' | 'returning' | 'resting' }
  | { kind: 'blind'; closure: number }
  | { kind: 'chair'; pose: number }
  | { kind: 'drawer'; open: boolean }
  | { kind: 'plant' }
  | { kind: 'car' }
  | { kind: 'arm' }
  | { kind: 'solder'; on: boolean }
  | { kind: 'pcb'; on: boolean }
  /** The door swings open: leave after `delayMs`. */
  | { kind: 'door'; delayMs: number }

/** Sets off what `id` does in the room itself; null when it does nothing there. */
export type SceneReact = (id: InteractiveId) => SceneReaction | null

export interface ReconstructionProgressState {
  stage: ReconstructionStage
  progress: number
}

interface SceneProps {
  visible?: boolean
  paused?: boolean
  revealStage?: ReconstructionStage
  reconstructionRef?: RefObject<ReconstructionProgressState>
  view: View
  vision: VisionContextValue
  commandRef: RefObject<((command: RoomCommand) => void) | null>
  activeHotspotId?: InteractiveId | null
  onMonitorHover?: (hovered: boolean) => void
  onHoverInteractive?: (id: InteractiveId | null) => void
  onSelectInteractive?: (id: InteractiveId) => void
  /**
   * While the pointer is on PIP: where PIP's head is on the canvas (CSS pixels), every frame it
   * moves, so the hover label rides with PIP; null once the pointer leaves it.
   */
  onHoverAnchor?: (point: { x: number; y: number } | null) => void
  onFocusMonitor: () => void
  onArrive: (view: 'focused' | 'room') => void
  onZoom: (percent: number) => void
  onReady: () => void
  /** How far a floating header and footer reach over the canvas: the room frames itself between them. */
  frameInsets?: FrameInsets
  /** The bought .glb models: reported as they settle, so the loading screen can wait for them. */
  onModelsProgress?: (progress: GlbProgress) => void
  /** Filled with the room's own reactions to a click (the blind rolls, PIP heads home…). */
  reactRef?: RefObject<SceneReact | null>
}

/** CSS pixels covered by the HUD at the canvas's top and bottom edges. */
export interface FrameInsets { top: number; bottom: number }
const NO_INSETS: FrameInsets = { top: 0, bottom: 0 }

// Orbit around the middle of the enlarged floor, not the old origin.
const roomCenter = new T.Vector3(roomFloorCenter[0], 1.2, roomFloorCenter[2])
const homePosition = roomCenter.clone().add(new T.Vector3(8.8, 7.6, 10.8))
const entrancePosition = roomCenter.clone().add(new T.Vector3(10.1, 8.6, 12.2))
const displayCenter = new T.Vector3(...monitorPosition).add(new T.Vector3(Math.sin(monitorYaw) * .046 * monitorScale, 0, Math.cos(monitorYaw) * .046 * monitorScale))
const closePosition = displayCenter.clone().add(new T.Vector3(Math.sin(monitorYaw) * 1.12, .014, Math.cos(monitorYaw) * 1.12))
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const coarsePointer = () => window.matchMedia('(hover: none), (pointer: coarse)').matches

const NO_TARGET: InteractiveTarget = { id: null, pip: false }

function within(object: T.Object3D, root: T.Object3D) {
  for (let o: T.Object3D | null = object; o; o = o.parent) if (o === root) return true
  return false
}

/**
 * What the pointer is on, along the whole ray: the nearest hit in `root` that stands for something
 * (a tagged object, or PIP), looking past the untagged pieces in front of it. A hit outside `root`
 * (the monitor) ends the search: that object takes the event itself.
 */
function targetAlong(intersections: readonly { object: T.Object3D }[], root: T.Object3D): InteractiveTarget {
  for (const { object } of intersections) {
    if (!within(object, root)) break
    const target = findInteractiveTarget(object)
    if (target.id) return target
  }
  return NO_TARGET
}

/** Ms after pressing on PIP that a click still counts as on PIP, even if it walked out from under the pointer. */
const PIP_PRESS_MS = 700
/** Ms of PIP's hop before its terminal opens over the room. */
const PIP_OPEN_DELAY = 380

type RoomPointerEvent = {
  pointerType?: string
  delta: number
  object: T.Object3D
  intersections: { object: T.Object3D }[]
  stopPropagation: () => void
}

interface Pose { eye: T.Vector3; target: T.Vector3; zoom: number }
interface Move { from: Pose; to: Pose; start: number; duration: number; arrival?: 'room' | 'focused' }

const NEUTRAL_WARM = new T.Color('#fff4e2')
const AMBER_WARM = new T.Color('#ffb879')
const LAMP_BULB_GLOW = new T.Color('#ffd28a')
/** A lit bulb's glow, and the bench lamp's spot (candela). */
const BULB_GLOW = 2.4
const BENCH_SPOT = 1.7
/** How far (metres) the desk lamp, the light bar and the bench lamp reach by day; further at night. */
const LAMP_REACH = { lamp: 1.7, bar: 1.9, bench: 1.5 } as const

function SceneContent({
  visible = true,
  paused = false,
  revealStage = 'active',
  reconstructionRef,
  view,
  vision,
  commandRef,
  activeHotspotId = null,
  screenRef,
  domHoverSetterRef,
  pipMetaRef,
  pointerMissedRef,
  onMonitorHover,
  onHoverInteractive,
  onSelectInteractive,
  onHoverAnchor,
  onFocusMonitor: _onFocusMonitor,
  onArrive,
  onZoom,
  onReady,
  frameInsets = NO_INSETS,
  onModelsProgress,
  reactRef,
}: SceneProps & {
  screenRef: RefObject<HTMLDivElement | null>
  domHoverSetterRef: RefObject<((hovered: boolean) => void) | null>
  pipMetaRef: RefObject<PipScreenMeta>
  pointerMissedRef: RefObject<((event: MouseEvent) => void) | null>
}) {
  const { camera: rawCamera, scene, size, invalidate, gl, events } = useThree()
  const camera = rawCamera as T.OrthographicCamera
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const move = useRef<Move | null>(null)
  const saved = useRef<Pose | null>(null)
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
  // PIP moves only while the ambient loop runs (not hidden, paused or reduced motion) and the room is live.
  const buddyLiveRef = useRef(false)
  const lastPercent = useRef(100)

  const hemiLightRef = useRef<T.HemisphereLight>(null)
  const keyLightRef = useRef<T.DirectionalLight>(null)
  const fillLightRef = useRef<T.DirectionalLight>(null)
  const lampLightRef = useRef<T.PointLight>(null)
  const barLightRef = useRef<T.PointLight>(null)

  const {
    room,
    updateWindow,
    clockFace,
    lampBulb,
    laptopDisplay,
    laptopScreenCtrl,
    steamGroup,
    statusLedMat,
    canopies,
    cabinetLighting,
    shelfWash,
    accentLights,
    propSlots,
    monitorStand,
    deskLampHead,
    benchLamp,
    labMat,
    buddy,
    dock,
    rig,
  } = useMemo(() => makeRoom({ accentLights: !coarsePointer() }), [])
  // PIP walks on its own clock: frozen with the room (a workspace open, say), it carries on from
  // where it stood; only the reconstruction and reduced motion send it home.
  const pipDriver = useMemo(() => createBuddyDriver(buddy, dock), [buddy, dock])
  /** PIP's time now, for a reaction. */
  const pipNow = () => pipDriver.now(performance.now() / 1000)
  // The blind, the chair, the drawer, the door, the lamps' fades and the rest of what moves.
  const motion = useMemo(() => createRoomMotion(rig, performance.now() / 1000), [rig])
  const motionQuery = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)'), [])
  const musicPlaying = useSyncExternalStore(musicEngine.subscribe, () => musicEngine.getSnapshot().playing)
  const { monitor, display, lightBarStrip, housing } = useMemo(makeMonitor, [])
  const projected = useMemo(() => new T.Vector3(), [])
  const reconControllerRef = useRef<SpatialReconstructionController | null>(null)
  const hoverHighlightRef = useRef<HoverHighlightController | null>(null)

  const screenCorners = useMemo(() => {
    monitor.updateMatrixWorld(true)
    return [
      new T.Vector3(-.805, .43, .046),
      new T.Vector3(.805, .43, .046),
      new T.Vector3(-.805, -.43, .046),
    ].map(v => monitor.localToWorld(v))
  }, [monitor])
  const screenPoints = useMemo(() => screenCorners.map(() => new T.Vector2()), [screenCorners])
  const { lightBarOn, deskLampOn, benchLampOn, warmth, brightness } = vision.lighting
  const mood = roomLight[vision.daypart]
  // The lamps pool warmer and stronger on the desk and the bench as the light outside goes.
  const evening = isEvening(vision.daypart)
  const lampBoost = evening ? 1.5 : 1
  // ...and reach further: the lamps' and the shelves' lights carry 40 % further in the evening.
  const lampReach = evening ? 1.4 : 1
  // Each lamp fades in and out (RoomMotion); the first setting is taken at once.
  const lampsSetRef = useRef(false)
  useLayoutEffect(() => {
    motion.setLamps({ lamp: deskLampOn ? 1 : 0, bar: lightBarOn ? 1 : 0, bench: benchLampOn ? 1 : 0 }, !lampsSetRef.current)
    lampsSetRef.current = true
    invalidate()
  }, [motion, deskLampOn, lightBarOn, benchLampOn, invalidate])
  const warmColor = useMemo(() => NEUTRAL_WARM.clone().lerp(AMBER_WARM, warmth), [warmth])
  const sunlight = useMemo(
    () => new T.Color(mood.sun).multiply(new T.Color('white').lerp(AMBER_WARM, warmth * .26)),
    [mood, warmth],
  )
  const lastMetricEmitRef = useRef(0)
  const frameAvgRef = useRef(16.6)
  const lastFrameAtRef = useRef(0)
  const entranceStartedRef = useRef(false)
  const entranceDoneRef = useRef(revealStage === 'active')
  const readyNotifiedRef = useRef(false)

  const isPortrait = size.width < size.height && size.width < 680
  // The divisors are the room's projected width and height in metres from the home view: the
  // 4.8 × 4.8 m floor with its slab, walls (2.75 m) and caps. The room fills about 85 % of the frame.
  // The canvas fills the window under a floating header and footer: frame the room (and the
  // focused monitor) in the band between them, so 100 % looks the same as before the HUD floated.
  const frameHeight = Math.max(160, size.height - frameInsets.top - frameInsets.bottom)
  const zoom = Math.min(size.width * (isPortrait ? .92 : .85) / 7.0, frameHeight * .85 / 6.18)
  const closeZoom = Math.min(size.width * (isPortrait ? .92 : .84) / (1.71 * monitorScale),
    frameHeight * .81 / (.98 * monitorScale))

  // ...and centre it in that band: a view offset moves the projection itself, so raycasts, the
  // projected hotspots and the monitor's DOM screen all stay registered with the picture.
  useLayoutEffect(() => {
    const shift = (frameInsets.bottom - frameInsets.top) / 2
    if (Math.abs(shift) < 0.5) camera.clearViewOffset()
    else camera.setViewOffset(size.width, size.height, 0, shift, size.width, size.height)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, size.width, size.height, frameInsets.top, frameInsets.bottom, invalidate])

  // Bought .glb models replace their procedural stand-ins as they arrive; phones keep the light ones only.
  const glbSlots = useMemo(
    () => [monitorPropSlot(monitor, housing, monitorStand), ...propSlots],
    [monitor, housing, monitorStand, propSlots],
  )
  // Through a ref, so a new callback never restarts (and re-downloads) the models.
  const modelsProgressRef = useRef(onModelsProgress)
  modelsProgressRef.current = onModelsProgress
  useEffect(() => mountGlbProps(glbSlots, {
    skipHeavy: coarsePointer(),
    onProgress: progress => modelsProgressRef.current?.(progress),
    onChange: () => {
      // The sun's shadow map is baked once per period: bake it again with the new model in it.
      if (keyLightRef.current) keyLightRef.current.shadow.needsUpdate = true
      // A soft warm light, no shadow, in the shade of whichever desk lamp is showing.
      lampLightRef.current?.position.copy(deskLampHead)
      hoverHighlightRef.current?.reset()
      reconControllerRef.current?.rescan()
      invalidate()
    },
  }), [glbSlots, deskLampHead, invalidate])

  useEffect(() => {
    const controller = new HoverHighlightController(scene, room, monitor)
    hoverHighlightRef.current = controller
    // The bench mat's grid stays crisp at the isometric slant: up to 8× anisotropic filtering.
    labMat.setAnisotropy(gl)
    invalidate()
    return () => {
      controller.dispose()
      labMat.dispose()
      hoverHighlightRef.current = null
      keyLightRef.current?.shadow?.map?.dispose()
      keyLightRef.current?.shadow?.mapPass?.dispose()
      disposeModel(room)
      disposeModel(monitor)
      gl.renderLists.dispose()
      gl.dispose()
      gl.forceContextLoss()
      gl.domElement.style.cursor = ''
    }
  }, [scene, room, monitor, gl, labMat, invalidate])

  // Sync subtle 3D highlight when activeHotspotId changes (hover or keyboard focus)
  useEffect(() => {
    const canHighlight = visible && view === 'room' && !paused && revealStage === 'active'
    // On PIP the outline is PIP's own and walks with it; the MacBook it stands for stays plain.
    const onPip = canHighlight && hoveredPipRef.current && activeHotspotId !== null && activeHotspotId === hoveredIdRef.current
    hoverHighlightRef.current?.setTracked(onPip ? buddy.object : null)
    hoverHighlightRef.current?.setHovered(canHighlight && !onPip ? activeHotspotId : null)
    invalidate()
  }, [activeHotspotId, visible, view, paused, revealStage, invalidate, buddy])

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

  // Live retro flip clock update (paused while room is hidden/paused or tab inactive)
  useEffect(() => {
    if (!visible || paused) return
    let lastStamp = ''
    const tick = () => {
      if (document.hidden) return
      const now = new Date()
      const stamp = `${vision.clock24h ? '24' : '12'}:${now.getHours()}:${now.getMinutes()}`
      if (stamp !== lastStamp) {
        lastStamp = stamp
        clockFace.update(vision.clock24h)
        invalidate()
      }
    }
    tick()
    const timer = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [clockFace, vision.clock24h, visible, paused, invalidate])

  // The shadow camera is static between periods. Re-bake only when the sun moves.
  useLayoutEffect(() => {
    if (keyLightRef.current) keyLightRef.current.shadow.needsUpdate = true
    updateWindow(vision.daypart)
    gl.toneMappingExposure = mood.exposure
    laptopDisplay.emissiveIntensity = mood.laptop
    invalidate()
  }, [vision.daypart, mood, gl, laptopDisplay, updateWindow, invalidate])

  // Display compartments and the bench glow warmer as the day goes on.
  const accentLevel = brightness * (0.35 + mood.shelf)
  // The desk lamp pools on the desk top; at full strength it burned a hot spot onto the wall beside it.
  const lampLevel = mood.lamp * brightness * 0.8 * lampBoost
  // Reflections follow the daylight: full by day, a third of it at night.
  // In the evening the lit lamps keep the walls and the floor's sheen up: never under 0.3.
  const environmentLevel = brightness * Math.max(0.12 + 0.22 * Math.min(1, mood.sunPower / 2.4), evening ? 0.3 : 0)

  /**
   * The lamps as they fade (RoomMotion's levels), and the daylight as the blind lets it in. With
   * `materials`, the glowing bulbs and strip too (not during the reconstruction, which drives them).
   */
  const applyLights = (scale: number, materials: boolean) => {
    const lamps = motion.lightLevels(), blindNow = lamps.blind
    if (lampLightRef.current) {
      lampLightRef.current.intensity = lampLevel * lamps.lamp * scale
      lampLightRef.current.distance = LAMP_REACH.lamp * lampReach
    }
    if (barLightRef.current) {
      barLightRef.current.intensity = mood.bar * brightness * (evening ? 1.25 : 1) * lamps.bar * scale
      barLightRef.current.distance = LAMP_REACH.bar * lampReach
    }
    for (const a of accentLights) {
      // The bench's pools follow its lamp; the shelves' lights glow brighter in the evening.
      a.light.intensity = a.base * accentLevel * (a.bench ? lamps.bench * lampBoost * 1.3 : evening ? 1.3 : 1) * scale
      a.light.distance = (a.light.userData.reach ??= a.light.distance) * lampReach
    }
    // The bench lamp's spot: about 5 lux on the board from 0.4 m, over twice the daylight there.
    benchLamp.light.intensity = BENCH_SPOT * brightness * lampBoost * lamps.bench * scale
    benchLamp.light.distance = LAMP_REACH.bench * lampReach
    if (!materials) return
    lampBulb.emissiveIntensity = .025 + (BULB_GLOW * brightness - .025) * lamps.lamp
    lightBarStrip.emissiveIntensity = .025 + (mood.bar * brightness - .025) * lamps.bar
    if (benchLamp.bulb) benchLamp.bulb.emissiveIntensity = .025 + (BULB_GLOW * brightness - .025) * lamps.bench
    // The blind shades the room: the sun and, a little, the sky.
    if (keyLightRef.current) keyLightRef.current.intensity = mood.sunPower * brightness * (1 - .5 * blindNow)
    if (hemiLightRef.current) hemiLightRef.current.intensity = mood.ambient * brightness * (1 - .12 * blindNow)
  }

  useLayoutEffect(() => {
    shelfWash.emissiveIntensity = mood.shelf * brightness
    cabinetLighting.emissiveIntensity = mood.ceiling * brightness
    // The bulb inside the desk lamp's shade: a small warm glow, the same in every mood.
    lampBulb.emissive.set(LAMP_BULB_GLOW)
    lightBarStrip.emissive.copy(warmColor)
    invalidate()
  }, [mood, brightness, warmColor, lampBulb, lightBarStrip, shelfWash, cabinetLighting, invalidate])

  // Unified low-frequency ambient micro-animation loop (~15 Hz, zero per-frame allocations).
  // Pauses completely when room is hidden, paused, decorativePaused, reduced-motion, or tab hidden.
  useEffect(() => {
    if (!visible || paused || vision.decorativePaused || reducedMotion()) {
      steamGroup.visible = !vision.decorativePaused
      canopies.forEach(c => { c.rotation.set(0, 0, 0) })
      statusLedMat.emissiveIntensity = 0.75
      updateWindow(vision.daypart, 0)
      laptopScreenCtrl.update(0, pipMetaRef.current)
      buddyLiveRef.current = false
      invalidate()
      return
    }
    steamGroup.visible = true
    buddyLiveRef.current = true
    let tickCount = 0
    const startMs = performance.now()
    const timer = window.setInterval(() => {
      if (document.hidden) return
      tickCount += 1
      const tSec = (performance.now() - startMs) / 1000

      // 1) Rising coffee steam wisps (independent phases)
      steamGroup.children.forEach((child, idx) => {
        const mesh = child as T.Mesh
        const p = tSec * 1.15 + idx * 1.55
        mesh.position.y = 0.172 + idx * 0.024 + Math.sin(p) * 0.013
        mesh.position.x = (idx - 1) * 0.021 + Math.cos(p * 0.72 + idx) * 0.009
        const mat = mesh.material as T.MeshBasicMaterial
        mat.opacity = 0.12 + (Math.sin(p + 0.6) + 1) * 0.055
      })

      // 2) Gentle non-synchronized plant canopy sway
      if (canopies[0]) {
        canopies[0].rotation.z = Math.sin(tSec * 0.65) * 0.014
        canopies[0].rotation.x = Math.cos(tSec * 0.48) * 0.009
      }
      if (canopies[1]) {
        canopies[1].rotation.z = Math.sin(tSec * 0.88 + 1.8) * 0.012
        canopies[1].rotation.x = Math.cos(tSec * 0.61 + 0.9) * 0.008
      }

      // 3) The record, the speaker cones, the robot arm's sway, the scope's trace, smoke and LEDs
      //    run on RoomMotion's clock, in the frame this tick asks for.

      // 4) Subtle compute node LED breathing
      statusLedMat.emissiveIntensity = 0.55 + (Math.sin(tSec * 1.45) + 1) * 0.35

      // 5) Every ~530ms: dynamic window clouds/stars/rain and PIP MacBook status
      if (tickCount % 8 === 0) {
        const step = tickCount / 8
        updateWindow(vision.daypart, tSec)
        laptopScreenCtrl.update(step, pipMetaRef.current)
      }

      invalidate()
    }, 66)
    return () => {
      window.clearInterval(timer)
      buddyLiveRef.current = false
    }
  }, [
    visible,
    paused,
    vision.decorativePaused,
    vision.daypart,
    steamGroup,
    canopies,
    statusLedMat,
    updateWindow,
    laptopScreenCtrl,
    pipMetaRef,
    invalidate,
  ])

  // Spatial Reconstruction lifecycle: non-destructive overlay & material restoration.
  useEffect(() => {
    if (revealStage === 'active') {
      if (reconControllerRef.current) {
        reconControllerRef.current.dispose()
        reconControllerRef.current = null
      }
      // Restore exact lighting preset values after reconstruction completes.
      if (hemiLightRef.current) hemiLightRef.current.intensity = mood.ambient * brightness
      if (keyLightRef.current) {
        keyLightRef.current.intensity = mood.sunPower * brightness
        keyLightRef.current.shadow.intensity = mood.shadowStrength
      }
      if (fillLightRef.current) fillLightRef.current.intensity = mood.fillPower * brightness
      applyLights(1, true)
      // Emissive materials were given back by the controller's dispose(); the monitor glow is driven per frame.
      display.emissiveIntensity = mood.monitor
      gl.toneMappingExposure = mood.exposure
      if (screenRef.current) screenRef.current.style.opacity = '1'
      invalidate()
      return
    }

    if (!reconControllerRef.current) {
      reconControllerRef.current = new SpatialReconstructionController(scene, room, monitor, coarsePointer())
    }
    invalidate()
  }, [
    revealStage,
    scene,
    room,
    monitor,
    mood,
    brightness,
    deskLampOn,
    benchLampOn,
    lightBarOn,
    shelfWash,
    cabinetLighting,
    lampBulb,
    lightBarStrip,
    laptopDisplay,
    display,
    gl,
    screenRef,
    invalidate,
  ])

  useEffect(() => {
    return () => {
      if (reconControllerRef.current) {
        reconControllerRef.current.dispose()
        reconControllerRef.current = null
      }
    }
  }, [])

  useLayoutEffect(() => {
    if (view === 'room' && controls.current && entranceDoneRef.current) {
      const ratio = lastPercent.current / 100
      camera.zoom = zoom * ratio
      camera.updateProjectionMatrix()
    }
    invalidate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, size.width, size.height, view, camera, invalidate])

  // Subtle architectural camera glide during Spatial Reconstruction -> exact homePosition.
  useEffect(() => {
    const orbit = controls.current
    if (!orbit) return
    if ((revealStage === 'hidden' || revealStage === 'wireframe') && !entranceStartedRef.current && !reducedMotion()) {
      camera.position.copy(entrancePosition)
      orbit.target.copy(roomCenter)
      camera.zoom = zoom * 0.92
      camera.lookAt(roomCenter)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      orbit.enabled = false
      invalidate()
      return
    }
    if ((revealStage === 'materials' || revealStage === 'lighting') && !entranceStartedRef.current) {
      entranceStartedRef.current = true
      if (reducedMotion()) {
        entranceDoneRef.current = true
        camera.position.copy(homePosition)
        orbit.target.copy(roomCenter)
        camera.zoom = zoom
        camera.lookAt(roomCenter)
        camera.updateProjectionMatrix()
        invalidate()
        return
      }
      orbit.enabled = false
      move.current = {
        from: {
          eye: camera.position.clone(),
          target: orbit.target.clone(),
          zoom: camera.zoom,
        },
        to: { eye: homePosition, target: roomCenter, zoom },
        start: performance.now(),
        duration: 1320,
      }
      invalidate()
      return
    }
    if (revealStage === 'active') {
      entranceDoneRef.current = true
      if (!move.current && view === 'room' && !paused) {
        orbit.enabled = true
      }
      invalidate()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealStage, zoom, view, paused, camera, invalidate])

  useEffect(() => {
    const orbit = controls.current
    if (!orbit) return
    const pose = (): Pose => ({ eye: camera.position.clone(), target: orbit.target.clone(), zoom: camera.zoom })
    const start = (to: Pose, duration: number, arrival?: 'room' | 'focused') => {
      orbit.enabled = false
      move.current = { from: pose(), to, start: performance.now(), duration: reducedMotion() ? 1 : duration, arrival }
      invalidate()
    }

    if (view === 'focusing') {
      if (!saved.current) saved.current = { ...pose(), zoom: camera.zoom / zoom }
      start({ eye: closePosition, target: displayCenter, zoom: closeZoom }, 920, 'focused')
    } else if (view === 'returning') {
      const target = saved.current ?? { eye: homePosition, target: roomCenter, zoom: 1 }
      start({ ...target, zoom: target.zoom * zoom }, 780, 'room')
    } else if (view === 'focused') {
      camera.zoom = closeZoom
      camera.updateProjectionMatrix()
      invalidate()
    } else {
      orbit.enabled = revealStage === 'active'
      saved.current = null
    }

    commandRef.current = command => {
      if (view !== 'room') return
      const p = pose()
      if (command === 'reset') start({ eye: homePosition, target: roomCenter, zoom }, 540)
      else {
        const current = move.current?.to.zoom ?? p.zoom
        start({ ...p, zoom: T.MathUtils.clamp(current * (command === 'closer' ? 1.2 : 1 / 1.2), zoom * .70, zoom * 1.85) }, 220)
      }
    }

    return () => {
      commandRef.current = null
      move.current = null
    }
  }, [view, zoom, closeZoom, commandRef, invalidate, camera])

  useFrame((_, delta) => {
    if (!readyNotifiedRef.current) {
      readyNotifiedRef.current = true
      onReady()
    }
    const now = performance.now()
    if (lastFrameAtRef.current > 0) {
      const elapsed = now - lastFrameAtRef.current
      if (elapsed > 0 && elapsed < 250) {
        frameAvgRef.current = frameAvgRef.current * 0.8 + elapsed * 0.2
      }
    }
    lastFrameAtRef.current = now

    // PIP on the desk: the ambient tick keeps it breathing; a step, turn, blink, wave or hop asks
    // for the frames it needs. Its dock's LED breathes green while PIP charges (on the ambient tick:
    // no extra frames) and eases to an amber standby while it is out. While the room is not live (a
    // workspace or the monitor open, the room hidden or paused, the tab away) PIP stands frozen
    // where it is, and its clock with it; the reconstruction and reduced motion stand it at home.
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

    // The room's own motion: what a click set off asks for every frame while it runs; the
    // background (the arm's sway, the trace, the record, smoke, LEDs) rides on the ambient tick and
    // eases to a stop when that stops. The lamps fade and the blind shades the daylight here too.
    if (revealStage === 'active') {
      const busy = motion.update(now / 1000, {
        live: buddyLiveRef.current && !document.hidden,
        still: motionQuery.matches,
        music: musicPlaying,
        armHeld: hoveredIdRef.current === 'robot-arm',
      })
      applyLights(1, true)
      if (busy) {
        invalidate()
        // The sun's shadows are baked, not live: bake them again while the chair, the drawer or the door moves.
        if (keyLightRef.current) keyLightRef.current.shadow.needsUpdate = true
      }
    }

    // The hover label rides on PIP's head while the pointer is on it.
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

    const orbit = controls.current
    if (!orbit) return
    const animation = move.current
    if (animation) {
      const progress = Math.min(1, (now - animation.start) / animation.duration)
      const t = progress * progress * (3 - 2 * progress)
      camera.position.lerpVectors(animation.from.eye, animation.to.eye, t)
      orbit.target.lerpVectors(animation.from.target, animation.to.target, t)
      camera.zoom = T.MathUtils.lerp(animation.from.zoom, animation.to.zoom, t)
      camera.lookAt(orbit.target)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      if (progress < 1) invalidate()
      else {
        move.current = null
        entranceDoneRef.current = true
        if (animation.arrival) onArrive(animation.arrival)
        else if (revealStage === 'active') orbit.enabled = true
      }
    }

    // Drive Spatial Reconstruction shader/material/lighting sweep without React re-renders.
    if (revealStage !== 'active' && reconControllerRef.current) {
      const recon = reconstructionRef?.current ?? { stage: revealStage, progress: 0 }
      const cal = reconControllerRef.current.update(recon.stage, recon.progress)
      if (hemiLightRef.current) hemiLightRef.current.intensity = mood.ambient * brightness * cal.lightScale
      if (keyLightRef.current) {
        keyLightRef.current.intensity = mood.sunPower * brightness * cal.lightScale
        keyLightRef.current.shadow.intensity = mood.shadowStrength * cal.shadowScale
      }
      if (fillLightRef.current) fillLightRef.current.intensity = mood.fillPower * brightness * cal.lightScale
      applyLights(cal.emissiveScale, false)
      if (screenRef.current) {
        screenRef.current.style.opacity = String(cal.screenOpacity)
      }
      invalidate()
    }

    // Orthographic projection is affine. Map the live 644 × 344 DOM surface
    // onto three bezel corners, keeping the OS in the app's own React root.
    if (screenRef.current) {
      camera.updateMatrixWorld()
      for (let i = 0; i < screenCorners.length; i++) {
        projected.copy(screenCorners[i]).project(camera)
        screenPoints[i].set((projected.x + 1) * size.width / 2, (1 - projected.y) * size.height / 2)
      }
      const [origin, right, bottom] = screenPoints
      const a = (right.x - origin.x) / 644, b = (right.y - origin.y) / 644
      const c = (bottom.x - origin.x) / 344, d = (bottom.y - origin.y) / 344
      screenRef.current.style.transform = `matrix(${a},${b},${c},${d},${origin.x},${origin.y})`
    }

    const glow = (mood.monitor + (hover.current && view === 'room' ? .14 : 0)) * (revealStage === 'active' ? 1 : 0.4)
    if (Math.abs(display.emissiveIntensity - glow) > .004) {
      display.emissiveIntensity = T.MathUtils.damp(display.emissiveIntensity, glow, 10, Math.min(delta, .05))
      invalidate()
    }

    if (view === 'room') {
      const percent = Math.round((camera.zoom / zoom) * 100)
      if (lastPercent.current !== percent) {
        lastPercent.current = percent
        onZoom(percent)
      }
    }

    if (now - lastMetricEmitRef.current > 650 && (vision.expanded || vision.activeWorkspace === 'dev_terminal')) {
      lastMetricEmitRef.current = now
      const frameMs = Math.max(1, Math.round(frameAvgRef.current * 10) / 10)
      vision.setSceneMetrics({
        renderFps: Math.min(120, Math.max(1, Math.round(1000 / frameMs))),
        frameTimeMs: frameMs,
        drawCalls: gl.info.render.calls,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
      })
    }
  })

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

  return <>
    <hemisphereLight ref={hemiLightRef} color={mood.sky} groundColor={mood.ground} intensity={mood.ambient * brightness} />
    <directionalLight ref={keyLightRef} position={mood.direction} color={sunlight} intensity={mood.sunPower * brightness} castShadow
      shadow-mapSize-width={coarsePointer() ? 512 : 1024} shadow-camera-left={-6.9} shadow-camera-right={6.9}
      shadow-mapSize-height={coarsePointer() ? 512 : 1024} shadow-camera-top={6.9} shadow-camera-bottom={-6.9}
      shadow-camera-near={.3} shadow-camera-far={20} shadow-bias={-.00035} shadow-normalBias={.017}
      shadow-intensity={mood.shadowStrength} shadow-radius={mood.shadowRadius} shadow-blurSamples={12}
      shadow-autoUpdate={false} />
    <directionalLight ref={fillLightRef} position={[4, 4, -4]} color={mood.fill} intensity={mood.fillPower * brightness} />
    {/* Their strength fades with the switches, frame by frame (applyLights). */}
    <pointLight ref={lampLightRef} position={lampLightWorldPosition} color={warmColor} intensity={0} distance={LAMP_REACH.lamp} />
    <pointLight ref={barLightRef} position={barWorldPosition} color={warmColor} intensity={0} distance={LAMP_REACH.bar} />
    {/* Warm studio reflections for wood, metal, paint and glass, rendered once into a small cube map. */}
    <Environment resolution={256} frames={1} environmentIntensity={environmentLevel}>
      <Lightformer form="rect" color="#ffe4c4" intensity={2.2} position={[0, 7, 0]} scale={[12, 9, 1]} />
      <Lightformer form="rect" color="#ffd2a0" intensity={1.6} position={[-8, 2.6, 0]} scale={[7, 2.6, 1]} />
      <Lightformer form="rect" color="#f4e6d2" intensity={0.8} position={[8, 2.4, 3]} scale={[9, 3, 1]} />
      <Lightformer form="ring" color="#ffc98c" intensity={1.3} position={[3, 3.4, 8]} scale={2.4} />
    </Environment>

    <primitive
      object={room}
      onPointerMove={(event: RoomPointerEvent) => {
        if (event.pointerType === 'touch' || (view !== 'room' && view !== 'focused') || paused || revealStage !== 'active') return
        const target = targetAlong(event.intersections, room)
        if (target.id) event.stopPropagation()
        updateHoveredObject(target)
      }}
      onPointerOut={() => {
        updateHoveredObject(NO_TARGET)
      }}
      onPointerDown={(event: RoomPointerEvent) => {
        if (!canInteract()) return
        const target = targetAlong(event.intersections, room)
        pipPressRef.current = target.pip ? performance.now() : 0
        // Pressed on PIP: it stops right there, so the click lands on it.
        if (target.pip && buddyLiveRef.current) {
          if (!hoveredPipRef.current) buddy.react('hover', pipNow(), cameraYaw())
          buddy.attend(pipNow(), cameraYaw())
        }
      }}
      onClick={(event: RoomPointerEvent) => {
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
      }}
    />

    <primitive
      object={monitor}
      onPointerMove={(event: { pointerType?: string; object: T.Object3D; point: T.Vector3; stopPropagation: () => void }) => {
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
      }}
      onPointerOut={() => {
        setHover(false)
        if (hoveredIdRef.current === 'lighting_bar') updateHoveredObject(NO_TARGET)
      }}
      onClick={(event: { pointerType?: string; delta: number; object: T.Object3D; point: T.Vector3; stopPropagation: () => void }) => {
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
      }}
    />

    <OrbitControls
      ref={controls}
      makeDefault
      target={roomCenter}
      enabled={view === 'room' && !paused && revealStage === 'active'}
      onStart={() => {
        draggingRef.current = true
        updateHoveredObject(NO_TARGET)
        setHover(false)
      }}
      onEnd={() => {
        draggingRef.current = false
      }}
      enablePan={false}
      enableDamping
      dampingFactor={.11}
      rotateSpeed={.66}
      zoomSpeed={.75}
      touches={{ ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_ROTATE }}
      minAzimuthAngle={.08}
      maxAzimuthAngle={1.43}
      minPolarAngle={.88}
      maxPolarAngle={1.36}
      minZoom={zoom * .70}
      maxZoom={zoom * 1.85}
    />
  </>
}

export default function RoomScene(props: SceneProps) {
  const screenRef = useRef<HTMLDivElement>(null)
  const domHoverSetterRef = useRef<((hovered: boolean) => void) | null>(null)
  const pointerMissedRef = useRef<((event: MouseEvent) => void) | null>(null)
  const pip = usePip()
  const pipMetaRef = useRef<PipScreenMeta>({
    obs: pip.longTermMemory.room01.totalObservations,
    rewards: pip.snapshot.sampleCount,
    anim: pip.currentAnimation,
  })
  pipMetaRef.current = {
    obs: pip.longTermMemory.room01.totalObservations,
    rewards: pip.snapshot.sampleCount,
    anim: pip.currentAnimation,
  }
  const active = !props.paused || props.vision.activeWorkspace === 'lighting_panel'
  const coarse = typeof window !== 'undefined' && coarsePointer()

  return (<>
    <Canvas
      orthographic
      frameloop={active ? 'demand' : 'never'}
      dpr={[1, coarse ? 1.25 : 1.7]}
      camera={{ position: homePosition.toArray(), zoom: 70, near: .1, far: 70 }}
      shadows={{ type: T.VSMShadowMap }}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: true }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0)
        gl.toneMapping = T.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.04
      }}
      aria-label="softlab interactive 3D workspace"
      onPointerMissed={event => pointerMissedRef.current?.(event)}
    >
      <SceneContent {...props} screenRef={screenRef} domHoverSetterRef={domHoverSetterRef} pipMetaRef={pipMetaRef} pointerMissedRef={pointerMissedRef} />
    </Canvas>
    <div className="monitor-surface" ref={screenRef} inert={props.paused || props.visible === false || props.revealStage !== 'active'}>
      <MonitorOS
        vision={props.vision}
        onHoverChange={hovered => {
          domHoverSetterRef.current?.(hovered)
        }}
        onActivate={() => {
          props.onSelectInteractive?.('main_computer')
        }}
      />
    </div>
  </>)
}
