import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import type * as T from 'three'
import { disposeModel } from '../geometry'
import { HoverHighlightController } from '../HoverHighlight'
import { mountGlbProps, type GlbProgress } from '../props/hybridProps'
import type { makeMonitor, makeRoom } from '../room'
import { aimDeskLamp, coarsePointer } from '../roomView'
import type { SpatialReconstructionController } from '../SpatialReconstruction'
import type { RoomLights } from './useRoomLighting'
import { monitorPropSlot } from '../props/workstation'

type Room = ReturnType<typeof makeRoom>
type Monitor = ReturnType<typeof makeMonitor>

/**
 * What the room owns on the GPU: the bought .glb models that replace their stand-ins as they arrive,
 * the hover outline, and, when the scene goes, every geometry and material.
 */
export function useRoomResources({
  scene,
  parts,
  monitor,
  lights,
  hoverHighlightRef,
  reconControllerRef,
  onModelsProgress,
  revealed,
  warm,
  gl,
  invalidate,
}: {
  scene: T.Scene
  parts: Room
  monitor: Monitor
  lights: RoomLights
  hoverHighlightRef: MutableRefObject<HoverHighlightController | null>
  reconControllerRef: MutableRefObject<SpatialReconstructionController | null>
  onModelsProgress?: (progress: GlbProgress) => void
  /** The room is open: the late models may load. */
  revealed: boolean
  /** Compiles a model's shaders in the background (useRoomWarmup). */
  warm: (root: T.Object3D) => Promise<unknown>
  gl: T.WebGLRenderer
  invalidate: () => void
}) {
  const { room, propSlots, lateSlots, monitorStand, deskLampHead, labMat } = parts
  const { monitor: monitorObject, housing } = monitor
  const { keyLightRef, lampLightRef } = lights

  // Bought .glb models replace their procedural stand-ins as they arrive; phones keep the light ones only.
  const glbSlots = useMemo(
    () => [monitorPropSlot(monitorObject, housing, monitorStand), ...propSlots],
    [monitorObject, housing, monitorStand, propSlots],
  )
  // Through a ref, so a new callback never restarts (and re-downloads) the models.
  const modelsProgressRef = useRef(onModelsProgress)
  modelsProgressRef.current = onModelsProgress
  const warmRef = useRef(warm)
  warmRef.current = warm
  // The late models are not in the count the loading screen waits for; until each is in, its object is missing.
  const progressRef = useRef<GlbProgress | null>(null)
  const lateMissingRef = useRef(lateSlots.flatMap(slot => slot.interactiveId ?? []))
  const report = () => {
    const progress = progressRef.current
    if (progress) modelsProgressRef.current?.({ ...progress, missing: [...progress.missing, ...lateMissingRef.current] })
  }
  const reportRef = useRef(report)
  reportRef.current = report
  useEffect(() => mountGlbProps(glbSlots, {
    skipHeavy: coarsePointer(),
    onProgress: progress => {
      progressRef.current = progress
      reportRef.current()
    },
    onChange: model => {
      // The sun's shadow map is baked once per period: bake it again with the new model in it.
      if (keyLightRef.current) keyLightRef.current.shadow.needsUpdate = true
      // A soft warm spot, no shadow, in the shade of whichever desk lamp is showing.
      if (lampLightRef.current) aimDeskLamp(lampLightRef.current, deskLampHead)
      hoverHighlightRef.current?.reset()
      reconControllerRef.current?.rescan()
      // After the rescan, so the reconstruction knows its meshes: their programs and the clay's, off the main thread.
      void warmRef.current(model)
      invalidate()
    },
  }), [glbSlots, deskLampHead, keyLightRef, lampLightRef, hoverHighlightRef, reconControllerRef, invalidate])

  // Once open, for good: hiding the room again does not fetch them twice.
  const [opened, setOpened] = useState(revealed)
  if (revealed && !opened) setOpened(true)
  useEffect(() => {
    if (!opened) return
    let gone = false
    const unmount = mountGlbProps(lateSlots, {
      skipHeavy: false,
      onProgress: progress => {
        if (progress.settled < progress.total) return
        lateMissingRef.current = progress.missing
        reportRef.current()
      },
      // The room is in use by now: the model shows once its shaders and textures are ready, so no frame waits for them.
      onChange: model => {
        model.visible = false
        void warmRef.current(model).then(() => {
          if (gone) return
          model.visible = true
          if (keyLightRef.current) keyLightRef.current.shadow.needsUpdate = true
          hoverHighlightRef.current?.reset()
          reconControllerRef.current?.rescan()
          invalidate()
        })
      },
    })
    return () => {
      gone = true
      unmount()
    }
  }, [opened, lateSlots, keyLightRef, hoverHighlightRef, reconControllerRef, invalidate])

  useEffect(() => {
    const controller = new HoverHighlightController(scene, room, monitorObject)
    hoverHighlightRef.current = controller
    // React detaches refs before this cleanup runs: hold the light now, or its shadow map is never freed.
    const keyLight = keyLightRef.current
    // The bench mat's grid stays crisp at the isometric slant: up to 8× anisotropic filtering.
    labMat.setAnisotropy(gl)
    invalidate()
    return () => {
      controller.dispose()
      labMat.dispose()
      hoverHighlightRef.current = null
      keyLight?.shadow?.map?.dispose()
      keyLight?.shadow?.mapPass?.dispose()
      disposeModel(room)
      disposeModel(monitorObject)
      gl.domElement.style.cursor = ''
      // The renderer is not disposed here: <Canvas> made it, and frees it once the whole scene is gone. React runs this
      // cleanup before those of the components inside the scene, and theirs (<Environment>'s cube map) still need it.
    }
  }, [scene, room, monitorObject, gl, labMat, keyLightRef, hoverHighlightRef, invalidate])
}
