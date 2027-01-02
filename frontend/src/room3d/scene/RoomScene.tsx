import { useEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei/core/OrbitControls.js'
import { Environment } from '@react-three/drei/core/Environment.js'
import { Lightformer } from '@react-three/drei/core/Lightformer.js'
import type { ComponentRef } from 'react'
import '@fontsource/itim/400.css'
import '@fontsource-variable/playpen-sans'
import * as T from 'three'
import { lampLightWorldPosition, barWorldPosition } from './room'
import { buddyStopNear, nearestBuddyStop } from './buddyMap'
import { skipLampsOutOfReach } from './cheaperLights'
import { useSteadyFrames } from './hooks/useSteadyFrames'
import { takeRoom } from './roomPrebuild'
import type { GlbProgress } from './props/hybridProps'
import { MonitorOS } from '../lab/MonitorOS'
import type { VisionContextValue } from '../lab/VisionContext'
import { INTERACTIVE_REGISTRY, ZOOM_TO, type InteractiveId } from '../lab/interactions'
import { dropAssembly, endAssembly, getWorkshop, isRobotThing, reportAssembly, robotSlotOf, watchWorkshop } from '../lab/robot/workshop'
import { getBenchSave, watchBenchSave } from '../lab/circuit/benchStore'
import { getRobotData, watchRobotData } from '../../shared/robot/robotStore'
import { SEEK_HIDEOUTS } from '../lab/seekHideouts'
import type { SpatialReconstructionController } from './SpatialReconstruction'
import type { HoverHighlightController } from './HoverHighlight'
import type { ReconstructionStage } from '../../shared/transition'
import { effectiveStage, usePip, type BondStageIndex, type Feelings, type Pip3DEmotionId, type PipMoodId, type PokeStage } from '../../pip'
import { musicEngine } from '../lab/music/musicEngine'
import { createBeatClock } from './beatClock'
import { createRoomMotion } from './roomMotion'
import {
  coarsePointer, homePosition, LAMP_CONE, LAMP_REACH, maxPixelRatio, NO_INSETS, roomCenter, SUN_SHADOW, SUN_TARGET,
  type FrameInsets, type PipScreenMeta, type ReconstructionProgressState, type RoomCommand, type SceneReact, type View,
} from './roomView'
import { useRoomAmbient } from './hooks/useRoomAmbient'
import type { PartName } from './props/explode'
import { handIn } from '../lab/notebook/paper'
import { useHeldObject, type ShelfState } from './hooks/useHeldObject'
import { useRoomCamera } from './hooks/useRoomCamera'
import { useRoomLighting } from './hooks/useRoomLighting'
import { useRoomPicking } from './hooks/useRoomPicking'
import { useRoomReconstruction } from './hooks/useRoomReconstruction'
import { useRoomResources } from './hooks/useRoomResources'
import { useRobotPaint } from './hooks/useRobotPaint'
import { useRoomWarmup } from './hooks/useRoomWarmup'
import { useLabMischief, type FallenItem } from './hooks/useLabMischief'

export type { FrameInsets, ReconstructionProgressState, RoomCommand, SceneReact, SceneReaction, View } from './roomView'
skipLampsOutOfReach()

export { prepareRoom, primeRoom } from './roomPrebuild'

interface SceneProps {
  visible?: boolean
  paused?: boolean
  revealStage?: ReconstructionStage
  reconstructionRef?: RefObject<ReconstructionProgressState>
  view: View
  /** What `view` focuses on: the main display, which the camera goes up to, or an object, which comes out of the room. And the pixels a panel covers at the stage's bottom then. */
  lookAt: InteractiveId
  covered: number
  /** The held object is taken apart; the piece the pointer is on then. */
  apart: boolean
  onPart: (name: PartName | null) => void
  /** The small bookcase, when it is what is held. */
  shelf: ShelfState
  vision: VisionContextValue
  commandRef: RefObject<((command: RoomCommand) => void) | null>
  activeHotspotId?: InteractiveId | null
  onMonitorHover?: (hovered: boolean) => void
  onHoverInteractive?: (id: InteractiveId | null) => void
  onSelectInteractive?: (id: InteractiveId) => void
  onPetPip?: (stage: PokeStage, chargingInDock?: boolean) => void
  speakingMood?: PipMoodId | Pip3DEmotionId | null
  trackPipBubble?: boolean
  onPipScreenPos?: (point: { x: number; y: number } | null) => void
  /** The stop PIP has strolled up to, about twice a second; null between stops, busy, or before it first leaves home. */
  onPipNear?: (stop: string | null) => void
  /** What PIP knocked over and nobody has mended yet, whenever that or its place on the canvas changes. */
  onFallen?: (items: FallenItem[]) => void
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
  /** Hide-and-seek: the object PIP hides by, half in sight; where it comes out at the end; and a count of the times it gave itself away. */
  seekHiding?: InteractiveId | null
  seekReveal?: { spot: InteractiveId; seq: number } | null
  seekPeek?: number
}

/** Whether what the view is about is held out of the room; the camera goes up to the display and the guitar instead. */
function isHeld(view: View, lookAt: InteractiveId) {
  return view !== 'room' && lookAt !== 'main_computer' && !ZOOM_TO.has(lookAt)
}

/**
 * The room inside the canvas. Each concern is a hook (lighting, models and disposal, pointer and PIP,
 * ambient life, reconstruction, camera); the frame loop below runs their per-frame steps in order.
 */
/** How far into its song the music is, 0 to 1. */
function played() {
  const { tracks, index, elapsed } = musicEngine.getSnapshot()
  const dur = tracks[index]?.durationSec ?? 0
  return dur > 0 ? Math.min(1, elapsed / dur) : 0
}

function SceneContent({
  visible = true,
  paused = false,
  revealStage = 'active',
  reconstructionRef,
  view,
  lookAt,
  covered,
  apart,
  onPart,
  shelf,
  vision,
  commandRef,
  activeHotspotId = null,
  screenRef,
  behindRef,
  domHoverSetterRef,
  pipMetaRef,
  pointerMissedRef,
  onMonitorHover,
  onHoverInteractive,
  onSelectInteractive,
  onPetPip,
  speakingMood = null,
  trackPipBubble,
  onPipScreenPos,
  onPipNear,
  onFallen,
  pipFeelings,
  pipMood,
  pipFallbackEmotion,
  pipBondStage,
  pipBatteryEnergy,
  pipCharging,
  reducedMotion,
  onTickEnergy,
  onHoverAnchor,
  onFocusMonitor: _onFocusMonitor,
  onArrive,
  onZoom,
  onReady,
  frameInsets = NO_INSETS,
  onModelsProgress,
  reactRef,
  seekHiding = null,
  seekReveal = null,
  seekPeek = 0,
}: SceneProps & {
  screenRef: RefObject<HTMLDivElement | null>
  behindRef: RefObject<HTMLCanvasElement | null>
  domHoverSetterRef: RefObject<((hovered: boolean) => void) | null>
  pipMetaRef: RefObject<PipScreenMeta>
  pointerMissedRef: RefObject<((event: MouseEvent) => void) | null>
  pipFeelings: Feelings | null
  pipMood: PipMoodId
  pipFallbackEmotion: PipMoodId | Pip3DEmotionId
  pipBondStage: BondStageIndex
  pipBatteryEnergy: number
  pipCharging: boolean
  reducedMotion: boolean
  onTickEnergy: (dtSec: number, params: { isSleeping: boolean; isMoving: boolean; isCharging?: boolean; activityRate?: number }) => void
}) {
  const { camera: rawCamera, scene, size, invalidate, gl, events } = useThree()
  const camera = rawCamera as T.OrthographicCamera
  const drawSoon = useSteadyFrames(invalidate)
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  // PIP moves only while the ambient loop runs (not hidden, paused or reduced motion) and the room is live.
  const buddyLiveRef = useRef(false)
  const holding = isHeld(view, lookAt)
  /** The sun's baked shadows: whether they are out of date, and when they were last baked. */
  const bakeRef = useRef({ due: false, at: 0 })
  const drawHeldRef = useRef<((now: number) => boolean) | null>(null)
  const reconControllerRef = useRef<SpatialReconstructionController | null>(null)
  const hoverHighlightRef = useRef<HoverHighlightController | null>(null)

  // Built while the Terminal was idle (roomPrebuild), or now.
  const built = useMemo(takeRoom, [])
  const parts = built.parts
  const { room, rig } = parts
  // The blind, the chair, the drawer, the door, the lamps' fades and the rest of what moves.
  const motion = useMemo(() => createRoomMotion(rig, performance.now() / 1000), [rig])
  const beatClock = useMemo(createBeatClock, [])
  // The visitor's robot: the drawer that is looked into, and the arm at work.
  const assembly = useSyncExternalStore(watchWorkshop, getWorkshop)
  const { passed: wiredCircuits } = useSyncExternalStore(watchBenchSave, getBenchSave)
  const lookedAt = view === 'focusing' || view === 'focused' ? lookAt : null
  const openDrawer = robotSlotOf(lookedAt)
  const benchOpen = lookedAt === 'pcb-bench'
  const musicPlaying = useSyncExternalStore(musicEngine.subscribe, () => musicEngine.getSnapshot().playing)
  const currentTrack = useSyncExternalStore(musicEngine.subscribe, () => {
    const snap = musicEngine.getSnapshot()
    return snap.tracks[snap.index] ?? null
  })
  const monitorParts = built.monitor
  // The sun looks at the middle of the room; the target is not in the scene, so its matrix is set here.
  const sunTarget = useMemo(() => {
    const target = new T.Object3D()
    target.position.copy(SUN_TARGET)
    target.updateMatrixWorld()
    return target
  }, [])
  const { monitor, display, lightBarStrip } = monitorParts
  const projected = useMemo(() => new T.Vector3(), [])

  const screenCorners = useMemo(() => {
    monitor.updateMatrixWorld(true)
    return [
      new T.Vector3(-.805, .43, .046),
      new T.Vector3(.805, .43, .046),
      new T.Vector3(-.805, -.43, .046),
    ].map(v => monitor.localToWorld(v))
  }, [monitor])
  const screenPoints = useMemo(() => screenCorners.map(() => new T.Vector2()), [screenCorners])
  const lastMetricEmitRef = useRef(0)
  const frameAvgRef = useRef(16.6)
  const lastFrameAtRef = useRef(0)
  const readyNotifiedRef = useRef(false)

  const {
    lights, mood, brightness, deskLampOn, benchLampOn, lightBarOn, warmColor, sunlight, environmentLevel, applyLights,
  } = useRoomLighting({ vision, motion, parts, lightBarStrip, scene, gl, invalidate })
  const { hemiLightRef, keyLightRef, fillLightRef, lampLightRef, barLightRef } = lights
  // Shaders compile in the background before the first frame and as each model lands; it also draws each frame.
  const warmup = useRoomWarmup({ gl, scene, camera, revealStage, reconControllerRef, invalidate, drawHeld: drawHeldRef })
  useRoomResources({ scene, parts, monitor: monitorParts, lights, hoverHighlightRef, reconControllerRef, onModelsProgress, revealed: revealStage === 'active', warm: warmup.warm, gl, invalidate })
  const picking = useRoomPicking({
    // With an object held or up close nothing else takes the pointer; up close to the monitor, the monitor does.
    visible, paused, revealStage, view: view !== 'room' && lookAt !== 'main_computer' ? 'returning' : view, activeHotspotId, parts, motion, reducedMotion, hoverHighlightRef, buddyLiveRef,
    controls, camera, size, gl, events, invalidate, drawSoon, domHoverSetterRef, pointerMissedRef, reactRef,
    onMonitorHover, onHoverInteractive, onSelectInteractive, onPetPip, onHoverAnchor, trackPipBubble, onPipScreenPos,
    inDrawer: openDrawer !== null && !assembly.assembling, robotWork: assembly.assembling || isRobotThing(lookedAt),
  })
  const { workshop } = parts
  useEffect(() => {
    const show = () => {
      workshop.show(getRobotData())
      // Another robot, another outline.
      hoverHighlightRef.current?.reset()
      invalidate()
    }
    show()
    const unwatch = watchRobotData(show)
    return () => {
      unwatch()
      dropAssembly()
    }
  }, [workshop, invalidate])
  useRobotPaint(workshop, invalidate)
  useEffect(() => {
    workshop.setWired(wiredCircuits)
    invalidate()
  }, [workshop, wiredCircuits, invalidate])
  useEffect(() => {
    motion.setPcb(benchOpen || wiredCircuits.includes('power'))
    invalidate()
  }, [motion, benchOpen, wiredCircuits, invalidate])
  useEffect(() => {
    workshop.open(openDrawer)
    invalidate()
  }, [workshop, openDrawer, invalidate])
  useEffect(() => {
    if (!assembly.job) return
    if (!workshop.working()) {
      const started = assembly.job === 'brain' ? workshop.fitBrain() : workshop.assemble()
      if (!started) dropAssembly()
    }
    if (assembly.hurry) workshop.hurry()
    invalidate()
  }, [workshop, assembly.job, assembly.hurry, invalidate])
  useEffect(() => {
    if (view !== 'focused' || lookAt !== 'my-robot') return
    workshop.hello()
    invalidate()
  }, [workshop, view, lookAt, invalidate])
  useEffect(() => parts.robotLabels(vision.lang, invalidate), [parts, vision.lang, invalidate])
  useEffect(() => {
    parts.buddy.setFeelings(pipFeelings)
    invalidate()
  }, [parts.buddy, pipFeelings, invalidate])
  const hasFeelings = pipFeelings !== null
  useEffect(() => {
    const speaking = speakingMood !== null && speakingMood !== undefined
    parts.buddy.setSpeaking(speaking)
    parts.buddy.setEmotion(speaking ? speakingMood : (hasFeelings ? null : pipFallbackEmotion))
    invalidate()
  }, [parts.buddy, speakingMood, hasFeelings, pipFallbackEmotion, invalidate])
  useEffect(() => {
    parts.buddy.setWanderMood(pipMood)
  }, [parts.buddy, pipMood])
  useEffect(() => {
    parts.buddy.setBondStage(pipBondStage)
  }, [parts.buddy, pipBondStage])
  useEffect(() => {
    parts.buddy.setBattery(pipBatteryEnergy, pipCharging)
    invalidate()
  }, [parts.buddy, pipBatteryEnergy, pipCharging, invalidate])
  useEffect(() => {
    parts.turntable.setLabel(
      currentTrack
        ? { title: currentTrack.title, artist: currentTrack.artist }
        : {},
    )
    invalidate()
  }, [parts.turntable, currentTrack, invalidate])
  useEffect(() => parts.glassBoard.setLang(vision.lang, invalidate), [parts.glassBoard, vision.lang, invalidate])
  useEffect(() => {
    const books = [parts.studyBook, parts.guestBook]
    void handIn(books.map(({ title }) => title).join()).then(came => {
      if (!came) return
      books.forEach(book => book.relabel())
      invalidate()
    })
  }, [parts.studyBook, parts.guestBook, invalidate])
  useEffect(() => {
    parts.buddy.setMusicPlaying(musicPlaying)
    invalidate()
  }, [parts.buddy, musicPlaying, invalidate])
  useEffect(() => {
    if (trackPipBubble) invalidate()
  }, [trackPipBubble, invalidate])

  // Hide-and-seek: PIP goes behind something and keeps still there, and is back where it was if the game is called off.
  useEffect(() => {
    if (seekHiding) {
      parts.buddy.setSeekHidden(true, SEEK_HIDEOUTS[seekHiding])
      invalidate()
      return
    }
    if (parts.buddy.isSeekHidden()) {
      parts.buddy.setSeekHidden(false)
      invalidate()
    }
  }, [parts.buddy, seekHiding, invalidate])

  // Hide-and-seek reveal: pop PIP out at the nearest map stop beside the hiding spot with a jump.
  const pipNowRef = useRef(picking.pipNow)
  pipNowRef.current = picking.pipNow
  const lastRevealSeqRef = useRef(0)
  useEffect(() => {
    if (!seekReveal || seekReveal.seq === lastRevealSeqRef.current) return
    lastRevealSeqRef.current = seekReveal.seq
    const stop = nearestBuddyStop(INTERACTIVE_REGISTRY[seekReveal.spot].anchor)
    parts.buddy.popOutAt(stop, pipNowRef.current())
    invalidate()
  }, [parts.buddy, seekReveal, invalidate])

  // Hide-and-seek giveaway: PIP pops its head up where it hides.
  useEffect(() => {
    if (!seekPeek) return
    parts.buddy.peekOut(pipNowRef.current())
    invalidate()
  }, [parts.buddy, seekPeek, invalidate])

  // Tells PIP's shared battery what 3D PIP is up to. A workspace open over the room freezes PIP where it is:
  // it goes on charging in the dock or asleep, and is still anywhere else.
  useEffect(() => {
    if (!visible || revealStage !== 'active') return
    const { buddy } = parts
    const id = window.setInterval(() => {
      if (document.hidden) return
      const mood = buddy.mood()
      const prop = buddy.propActivity()
      const isSleeping = buddy.asleep()
      const isCharging = isSleeping || buddy.docked()
      const act = buddy.activity()
      const busy = (mood !== null && mood !== 'hiding') || (prop !== null && prop !== 'plant' && prop !== 'lamp') || buddy.standingAt() === null || (act !== null && act !== 'dock')
      const activityRate = mood === 'fleeing' || mood === 'oops' || mood === 'zapped'
        ? 1.6
        : prop === 'turntable' || prop === 'speakers' || prop === 'porsche'
          ? 1.35
          : buddy.standingAt() === null
            ? 1.15
            : 1
      onTickEnergy(3, { isSleeping, isCharging, isMoving: buddyLiveRef.current && !isCharging && busy, activityRate })
    }, 3000)
    return () => window.clearInterval(id)
  }, [visible, revealStage, parts, onTickEnergy])

  // Where PIP's stroll has brought it. Its place in the dock on arrival is no stroll.
  const pipLeftHomeRef = useRef(false)
  useEffect(() => {
    if (!onPipNear || !visible || paused || revealStage !== 'active') return
    const id = window.setInterval(() => {
      if (document.hidden) return
      const { buddy } = parts
      const stop = buddyStopNear(buddy.object.position)
      if (stop !== 'home') pipLeftHomeRef.current = true
      onPipNear(pipLeftHomeRef.current && buddy.mood() === null && !buddy.isSeekHidden() ? stop : null)
    }, 500)
    return () => {
      window.clearInterval(id)
      onPipNear(null)
    }
  }, [visible, paused, revealStage, parts, onPipNear])
  useEffect(() => {
    invalidate()
  }, [reducedMotion, invalidate])
  useRoomAmbient({ visible, paused, reducedMotion, vision, parts, pipMetaRef, buddyLiveRef, invalidate, drawSoon })
  // PIP's mischief & prop interactions: knocks, antics, hiding, and per-object reactions.
  const mischief = useLabMischief({
    parts,
    pipNow: picking.pipNow,
    taken: holding && lookAt === 'coffee' ? 'mug' : null,
    musicPlaying,
    onPorscheDrive: () => motion.flashCar(performance.now() / 1000, reducedMotion),
    invalidate,
  })
  const lastFallenRef = useRef('')
  const { stepReconstruction } = useRoomReconstruction({
    revealStage, reconstructionRef, reconControllerRef, scene, parts, monitor: monitorParts, lights, mood, brightness,
    deskLampOn, benchLampOn, lightBarOn, applyLights, screenRef, gl, invalidate,
  })
  const { zoom, stepCamera, reportZoom } = useRoomCamera({
    camera, controls, size, frameInsets, view, lookAt, holding, paused, revealStage, reducedMotion, commandRef, invalidate, onArrive, onZoom,
  })
  useEffect(() => parts.glassBoard.setHeld(holding && lookAt === 'whiteboard', invalidate), [parts.glassBoard, holding, lookAt, invalidate])
  const { drawHeld } = useHeldObject({
    holding, view, id: lookAt, apart, covered, reducedMotion, room, scene, gl, camera, size, insets: frameInsets, behindRef, screenRef, keyLightRef, invalidate, onArrive, onPart, shelf,
  })
  drawHeldRef.current = drawHeld

  useFrame((_, delta) => {
    if (!warmup.ready()) return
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

    const pipMode = picking.stepPip(now)
    // Knocked over, or standing back up (on PIP's clock: frozen with PIP).
    const knocking = mischief.step(pipMode)
    // The room's own motion: what a click set off asks for every frame while it runs; the
    // background (the arm's sway, the trace, the record, smoke, LEDs) rides on the ambient tick and
    // eases to a stop when that stops. The lamps fade and the blind shades the daylight here too.
    if (revealStage === 'active') {
      const beat = musicPlaying ? musicEngine.beat() : 0
      if (musicPlaying && !reducedMotion) parts.buddy.setBeat(beat === null ? null : beatClock.hear(beat, now / 1000))
      const moving = motion.update(now / 1000, {
        live: buddyLiveRef.current && !document.hidden,
        still: reducedMotion,
        music: musicPlaying,
        beat,
        atSpeakers: holding && view !== 'returning' && lookAt === 'speakers',
        played: played(),
        armHeld: picking.hoveredId() === 'robot-arm',
      })
      // After the room's own motion: at work, the arm is the workshop's.
      const made = workshop.step(now / 1000, reducedMotion)
      if (made.part) reportAssembly(made.part)
      if (made.finished) {
        endAssembly()
        workshop.show(getRobotData())
      }
      const busy = moving || made.busy
      applyLights(1, true)
      // Held up close, the record turns on every frame: on the ambient tick it would jump 13° at a time. So do the speakers, to keep the beat.
      if (holding && (lookAt === 'turntable' || lookAt === 'speakers') && musicPlaying && !reducedMotion) invalidate()
      if (busy || knocking) invalidate()
      // The sun's shadows are baked, not live: bake them again while the chair, the drawer, the
      // door or a knocked mug moves, and only then: it draws the room a second time.
      // Every third frame or so is enough for a soft shadow to follow, and the last pose is always baked.
      const bake = bakeRef.current
      bake.due ||= motion.shadowsMoved() || knocking || made.casting
      if (bake.due && keyLightRef.current && (now - bake.at > 45 || !(busy || knocking))) {
        keyLightRef.current.shadow.needsUpdate = true
        bakeRef.current = { due: false, at: now }
      }
    } else if (knocking) {
      invalidate()
      if (keyLightRef.current) keyLightRef.current.shadow.needsUpdate = true
    }

    picking.trackPipLabel()

    const cameraReady = stepCamera(now)
    if (onFallen) {
      camera.updateMatrixWorld()
      const items = mischief.fallen(camera, size.width, size.height)
      const key = JSON.stringify(items)
      if (key !== lastFallenRef.current) {
        lastFallenRef.current = key
        onFallen(items)
      }
    }
    if (!cameraReady) return

    stepReconstruction()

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

    const glow = (vision.screenOn && !vision.asleep ? mood.monitor * 1.6 + (picking.monitorHovered() && view === 'room' ? .14 : 0) : 0) * (revealStage === 'active' ? 1 : 0.4)
    if (Math.abs(display.emissiveIntensity - glow) > .004) {
      display.emissiveIntensity = T.MathUtils.damp(display.emissiveIntensity, glow, 10, Math.min(delta, .05))
      invalidate()
    }

    reportZoom()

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

  return <>
    <hemisphereLight ref={hemiLightRef} color={mood.sky} groundColor={mood.ground} intensity={mood.ambient * brightness} />
    <directionalLight ref={keyLightRef} target={sunTarget}
      position={[SUN_TARGET.x + mood.direction[0], SUN_TARGET.y + mood.direction[1], SUN_TARGET.z + mood.direction[2]]}
      color={sunlight} intensity={mood.sunPower * brightness} castShadow
      shadow-mapSize-width={coarsePointer() ? SUN_SHADOW.coarseMapSize : SUN_SHADOW.mapSize}
      shadow-mapSize-height={coarsePointer() ? SUN_SHADOW.coarseMapSize : SUN_SHADOW.mapSize}
      shadow-camera-left={-SUN_SHADOW.reach} shadow-camera-right={SUN_SHADOW.reach}
      shadow-camera-top={SUN_SHADOW.reach} shadow-camera-bottom={-SUN_SHADOW.reach}
      shadow-camera-near={.3} shadow-camera-far={20} shadow-bias={-.00035} shadow-normalBias={.017}
      shadow-intensity={mood.shadowStrength} shadow-radius={mood.shadowRadius * SUN_SHADOW.softness} shadow-blurSamples={16}
      shadow-autoUpdate={false} />
    <directionalLight ref={fillLightRef} position={[4, 4, -4]} color={mood.fill} intensity={mood.fillPower * brightness} />
    {/* Their strength fades with the switches, frame by frame (applyLights). */}
    <spotLight ref={lampLightRef} position={lampLightWorldPosition} color={warmColor} intensity={0} distance={LAMP_REACH.lamp}
      angle={LAMP_CONE.angle} penumbra={LAMP_CONE.penumbra} decay={2} />
    <pointLight ref={barLightRef} position={barWorldPosition} color={warmColor} intensity={0} distance={LAMP_REACH.bar} />
    {/* Warm studio reflections for wood, metal, paint and glass, rendered once into a small cube map. */}
    <Environment resolution={256} frames={1} environmentIntensity={environmentLevel}>
      <Lightformer form="rect" color="#ffe4c4" intensity={2.2} position={[0, 7, 0]} scale={[12, 9, 1]} />
      <Lightformer form="rect" color="#ffd2a0" intensity={1.6} position={[-8, 2.6, 0]} scale={[7, 2.6, 1]} />
      <Lightformer form="rect" color="#f4e6d2" intensity={0.8} position={[8, 2.4, 3]} scale={[9, 3, 1]} />
      <Lightformer form="ring" color="#ffc98c" intensity={1.3} position={[3, 3.4, 8]} scale={2.4} />
    </Environment>

    <primitive object={room} {...picking.roomHandlers} />

    <primitive object={monitor} {...picking.monitorHandlers} />

    <OrbitControls
      ref={controls}
      makeDefault
      target={roomCenter}
      enabled={view === 'room' && !paused && revealStage === 'active'}
      {...picking.orbitHandlers}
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
  const behindRef = useRef<HTMLCanvasElement>(null)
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
  // Behind an object's popup the room still draws on demand, so what the click did (a lamp, the blind, the chair) shows.
  const active = !props.paused || props.vision.openedObject !== null
  const coarse = typeof window !== 'undefined' && coarsePointer()

  return (<>
    {isHeld(props.view, props.lookAt) && <canvas ref={behindRef} className="room-behind" aria-hidden="true" />}
    <Canvas
      orthographic
      frameloop={active ? 'demand' : 'never'}
      dpr={[1, maxPixelRatio(coarse)]}
      camera={{ position: homePosition.toArray(), zoom: 70, near: .1, far: 70 }}
      shadows={{ type: T.VSMShadowMap }}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: true }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0)
        gl.toneMapping = T.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.04
        // Asking the driver about each new shader stops everything until it has answered: only of use while writing them.
        gl.debug.checkShaderErrors = import.meta.env.DEV
      }}
      aria-label="softlab interactive 3D workspace"
      onPointerMissed={event => pointerMissedRef.current?.(event)}
    >
      <SceneContent {...props} pipFeelings={pip.mood.feelings ?? null} pipMood={pip.mood.mood} pipFallbackEmotion={pip.mood.emotion3d?.emotion ?? pip.mood.mood} pipBondStage={effectiveStage(pip.bond)} pipBatteryEnergy={pip.internalState.energy} pipCharging={pip.charging} reducedMotion={pip.reducedMotion} onTickEnergy={pip.tickEnergy} screenRef={screenRef} behindRef={behindRef} domHoverSetterRef={domHoverSetterRef} pipMetaRef={pipMetaRef} pointerMissedRef={pointerMissedRef} />
    </Canvas>
    <div className="monitor-surface" ref={screenRef} inert={props.paused || props.visible === false || (props.view !== 'room' && props.lookAt !== 'main_computer') || props.revealStage !== 'active'}>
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
