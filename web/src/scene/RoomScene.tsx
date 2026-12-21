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
import { roomLight } from './lighting'
import { MonitorOS } from '../rooms/node_01/vision/MonitorOS'
import type { VisionContextValue } from '../rooms/node_01/vision/VisionContext'
import { INTERACTIVE_REGISTRY, type InteractiveId } from '../rooms/node_01/vision/interactions'
import { SpatialReconstructionController } from './SpatialReconstruction'
import { HoverHighlightController } from './HoverHighlight'
import type { ReconstructionStage } from '../transition/types'
import { usePip } from '../pip'
import { musicEngine } from '../rooms/node_01/vision/workspaces/musicEngine'

interface PipScreenMeta {
  obs: number
  rewards: number
  anim: string
}

export type View = 'room' | 'focusing' | 'focused' | 'returning'
export type RoomCommand = 'closer' | 'farther' | 'reset'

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
  onFocusMonitor: () => void
  onArrive: (view: 'focused' | 'room') => void
  onZoom: (percent: number) => void
  onReady: () => void
  /** How far a floating header and footer reach over the canvas: the room frames itself between them. */
  frameInsets?: FrameInsets
  /** The bought .glb models: reported as they settle, so the loading screen can wait for them. */
  onModelsProgress?: (progress: GlbProgress) => void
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

function findInteractiveId(object: T.Object3D | null): InteractiveId | null {
  let cursor: T.Object3D | null = object
  while (cursor) {
    const id = cursor.userData?.interactiveId as InteractiveId | undefined
    if (id && id in INTERACTIVE_REGISTRY) return id
    // PIP walks, so it carries no tag of its own (hover outlines are baked in place): it stands for
    // its terminal, so hovering it outlines the MacBook and a click opens the PIP Terminal.
    if (cursor.userData?.pipBuddy) return 'macbook'
    cursor = cursor.parent
  }
  return null
}

interface Pose { eye: T.Vector3; target: T.Vector3; zoom: number }
interface Move { from: Pose; to: Pose; start: number; duration: number; arrival?: 'room' | 'focused' }

const NEUTRAL_WARM = new T.Color('#fff4e2')
const AMBER_WARM = new T.Color('#ffb879')
const LAMP_BULB_GLOW = new T.Color('#ffd28a')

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
  onMonitorHover,
  onHoverInteractive,
  onSelectInteractive,
  onFocusMonitor: _onFocusMonitor,
  onArrive,
  onZoom,
  onReady,
  frameInsets = NO_INSETS,
  onModelsProgress,
}: SceneProps & {
  screenRef: RefObject<HTMLDivElement | null>
  domHoverSetterRef: RefObject<((hovered: boolean) => void) | null>
  pipMetaRef: RefObject<PipScreenMeta>
}) {
  const { camera: rawCamera, scene, size, invalidate, gl } = useThree()
  const camera = rawCamera as T.OrthographicCamera
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const move = useRef<Move | null>(null)
  const saved = useRef<Pose | null>(null)
  const hover = useRef(false)
  const hoveredIdRef = useRef<InteractiveId | null>(null)
  // PIP moves only while the ambient loop runs (not hidden, paused or reduced motion) and the room is live.
  const buddyLiveRef = useRef(false)
  const buddyRestingRef = useRef(true)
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
    turntable,
    accentLights,
    propSlots,
    monitorStand,
    deskLampHead,
    buddy,
    dock,
  } = useMemo(() => makeRoom({ accentLights: !coarsePointer() }), [])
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
  const { lightBarOn, deskLampOn, warmth, brightness } = vision.lighting
  const mood = roomLight[vision.daypart]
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
    invalidate()
    return () => {
      controller.dispose()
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
  }, [scene, room, monitor, gl, invalidate])

  // Sync subtle 3D highlight when activeHotspotId changes (hover or keyboard focus)
  useEffect(() => {
    const canHighlight = visible && view === 'room' && !paused && revealStage === 'active'
    hoverHighlightRef.current?.setHovered(canHighlight ? activeHotspotId : null)
    invalidate()
  }, [activeHotspotId, visible, view, paused, revealStage, invalidate])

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
  const lampLevel = deskLampOn ? mood.lamp * brightness * 0.6 : 0
  // Reflections follow the daylight: full by day, a third of it at night.
  const environmentLevel = brightness * (0.12 + 0.22 * Math.min(1, mood.sunPower / 2.4))
  useLayoutEffect(() => {
    for (const { light, base } of accentLights) light.intensity = base * accentLevel
    invalidate()
  }, [accentLights, accentLevel, invalidate])

  useLayoutEffect(() => {
    shelfWash.emissiveIntensity = mood.shelf * brightness
    cabinetLighting.emissiveIntensity = mood.ceiling * brightness
    // The bulb inside the desk lamp's shade: a small warm glow, the same in every mood.
    lampBulb.emissive.set(LAMP_BULB_GLOW)
    lampBulb.emissiveIntensity = deskLampOn ? 1.5 * brightness : .025
    lightBarStrip.emissive.copy(warmColor)
    lightBarStrip.emissiveIntensity = lightBarOn ? mood.bar * brightness : .025
    invalidate()
  }, [mood, lightBarOn, deskLampOn, brightness, warmColor, lampBulb, lightBarStrip, shelfWash, cabinetLighting, invalidate])

  // Unified low-frequency ambient micro-animation loop (~7 Hz, zero per-frame allocations).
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

      // 3) The record turns while music plays (33⅓ rpm).
      if (musicPlaying) turntable.record.rotation.y = -tSec * 3.49

      // 4) Subtle compute node LED breathing
      statusLedMat.emissiveIntensity = 0.55 + (Math.sin(tSec * 1.45) + 1) * 0.35

      // 5) Every ~560ms: dynamic window clouds/stars/rain and PIP MacBook status
      if (tickCount % 4 === 0) {
        const step = tickCount / 4
        updateWindow(vision.daypart, tSec)
        laptopScreenCtrl.update(step, pipMetaRef.current)
      }

      invalidate()
    }, 140)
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
    musicPlaying,
    turntable,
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
      if (lampLightRef.current) lampLightRef.current.intensity = lampLevel
      if (barLightRef.current) barLightRef.current.intensity = lightBarOn ? mood.bar * brightness : 0
      for (const { light, base } of accentLights) light.intensity = base * accentLevel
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
    // for the frames it needs. Outside the live room it stands at home, facing the user. Its dock's
    // LED breathes green while PIP charges (on the ambient tick: no extra frames) and eases to an
    // amber standby while it is out.
    if (buddyLiveRef.current && revealStage === 'active' && !document.hidden) {
      buddyRestingRef.current = false
      const moving = buddy.update(now / 1000)
      const easing = dock.update(now / 1000, buddy.docked())
      if (moving || easing) invalidate()
    } else if (!buddyRestingRef.current) {
      buddyRestingRef.current = true
      buddy.rest()
      dock.rest(true)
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
      if (lampLightRef.current) lampLightRef.current.intensity = lampLevel * cal.emissiveScale
      if (barLightRef.current) barLightRef.current.intensity = lightBarOn ? mood.bar * brightness * cal.emissiveScale : 0
      for (const { light, base } of accentLights) light.intensity = base * accentLevel * cal.emissiveScale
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

  function setHover(value: boolean) {
    hover.current = value
    onMonitorHover?.(value)
    if (value) {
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

  function updateHoveredObject(id: InteractiveId | null) {
    if (hoveredIdRef.current === id) return
    hoveredIdRef.current = id
    if (id === 'macbook' && buddyLiveRef.current) buddy.react('hover', performance.now() / 1000)
    onHoverInteractive?.(id)
    hoverHighlightRef.current?.setHovered(view === 'room' && !paused && revealStage === 'active' ? id : null)
    gl.domElement.style.cursor = (id !== null || hover.current) && view === 'room' ? 'pointer' : 'grab'
    invalidate()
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
    <pointLight ref={lampLightRef} position={lampLightWorldPosition} color={warmColor} intensity={lampLevel} distance={1.7} />
    <pointLight ref={barLightRef} position={barWorldPosition} color={warmColor} intensity={lightBarOn ? mood.bar * brightness : 0} distance={1.9} />
    {/* Warm studio reflections for wood, metal, paint and glass, rendered once into a small cube map. */}
    <Environment resolution={256} frames={1} environmentIntensity={environmentLevel}>
      <Lightformer form="rect" color="#ffe4c4" intensity={2.2} position={[0, 7, 0]} scale={[12, 9, 1]} />
      <Lightformer form="rect" color="#ffd2a0" intensity={1.6} position={[-8, 2.6, 0]} scale={[7, 2.6, 1]} />
      <Lightformer form="rect" color="#f4e6d2" intensity={0.8} position={[8, 2.4, 3]} scale={[9, 3, 1]} />
      <Lightformer form="ring" color="#ffc98c" intensity={1.3} position={[3, 3.4, 8]} scale={2.4} />
    </Environment>

    <primitive
      object={room}
      onPointerMove={(event: { pointerType?: string; object: T.Object3D; point: T.Vector3; stopPropagation: () => void }) => {
        if (event.pointerType === 'touch' || (view !== 'room' && view !== 'focused') || paused || revealStage !== 'active') return
        const id = findInteractiveId(event.object)
        if (id) event.stopPropagation()
        updateHoveredObject(id)
      }}
      onPointerOut={() => {
        updateHoveredObject(null)
      }}
      onClick={(event: { pointerType?: string; delta: number; object: T.Object3D; point: T.Vector3; stopPropagation: () => void }) => {
        const maxDelta = event.pointerType === 'touch' || coarsePointer() ? 8 : 4
        if (event.delta > maxDelta || view !== 'room' || paused || revealStage !== 'active') return
        const id = findInteractiveId(event.object)
        if (!id) return
        event.stopPropagation()
        updateHoveredObject(null)
        if (id === 'macbook' && buddyLiveRef.current) buddy.react('click', performance.now() / 1000)
        onSelectInteractive?.(id)
      }}
    />

    <primitive
      object={monitor}
      onPointerMove={(event: { pointerType?: string; object: T.Object3D; point: T.Vector3; stopPropagation: () => void }) => {
        if (event.pointerType === 'touch' || (view !== 'room' && view !== 'focused') || paused || revealStage !== 'active') return
        event.stopPropagation()
        const id = findInteractiveId(event.object)
        if (id === 'lighting_bar') {
          if (hover.current) setHover(false)
          updateHoveredObject('lighting_bar')
        } else {
          updateHoveredObject(null)
          if (!hover.current) setHover(true)
        }
      }}
      onPointerOut={() => {
        setHover(false)
        if (hoveredIdRef.current === 'lighting_bar') updateHoveredObject(null)
      }}
      onClick={(event: { pointerType?: string; delta: number; object: T.Object3D; point: T.Vector3; stopPropagation: () => void }) => {
        const maxDelta = event.pointerType === 'touch' || coarsePointer() ? 8 : 4
        if (event.delta > maxDelta || (view !== 'room' && view !== 'focused') || paused || revealStage !== 'active') return
        event.stopPropagation()
        const id = findInteractiveId(event.object)
        if (id === 'lighting_bar') {
          updateHoveredObject(null)
          onSelectInteractive?.('lighting_bar')
          return
        }
        setHover(false)
        updateHoveredObject(null)
        onSelectInteractive?.('main_computer')
      }}
    />

    <OrbitControls
      ref={controls}
      makeDefault
      target={roomCenter}
      enabled={view === 'room' && !paused && revealStage === 'active'}
      onStart={() => {
        updateHoveredObject(null)
        setHover(false)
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
    >
      <SceneContent {...props} screenRef={screenRef} domHoverSetterRef={domHoverSetterRef} pipMetaRef={pipMetaRef} />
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
