import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import type * as T from 'three'
import { disposeModel } from './geometry'
import { HoverHighlightController } from './HoverHighlight'
import { mountGlbProps, type GlbProgress } from './hybridProps'
import type { makeMonitor, makeRoom } from './room'
import { aimDeskLamp, coarsePointer } from './roomView'
import type { SpatialReconstructionController } from './SpatialReconstruction'
import type { RoomLights } from './useRoomLighting'
import { monitorPropSlot } from './workstation'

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
  /** Compiles a model's shaders in the background (useRoomWarmup). */
  warm: (root: T.Object3D) => Promise<unknown>
  gl: T.WebGLRenderer
  invalidate: () => void
}) {
  const { room, propSlots, monitorStand, deskLampHead, labMat } = parts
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
  useEffect(() => mountGlbProps(glbSlots, {
    skipHeavy: coarsePointer(),
    onProgress: progress => modelsProgressRef.current?.(progress),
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
