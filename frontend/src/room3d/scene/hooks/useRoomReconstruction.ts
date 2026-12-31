import { useEffect, type MutableRefObject, type RefObject } from 'react'
import type * as T from 'three'
import type { ReconstructionStage } from '../../../shared/transition'
import type { roomLight } from '../lighting'
import type { makeMonitor, makeRoom } from '../room'
import { coarsePointer, type ReconstructionProgressState } from '../roomView'
import { SpatialReconstructionController } from '../SpatialReconstruction'
import type { RoomLights } from './useRoomLighting'

type Room = ReturnType<typeof makeRoom>
type Monitor = ReturnType<typeof makeMonitor>
type Mood = (typeof roomLight)[keyof typeof roomLight]

/**
 * The Spatial Reconstruction as the room loads: a controller sweeps wireframe, materials and light
 * over the scene (per frame, `stepReconstruction`), and gives every material and light back when the
 * room turns active.
 */
export function useRoomReconstruction({
  revealStage,
  reconstructionRef,
  reconControllerRef,
  scene,
  parts,
  monitor,
  lights,
  mood,
  brightness,
  deskLampOn,
  benchLampOn,
  lightBarOn,
  applyLights,
  screenRef,
  gl,
  invalidate,
}: {
  revealStage: ReconstructionStage
  reconstructionRef?: RefObject<ReconstructionProgressState>
  reconControllerRef: MutableRefObject<SpatialReconstructionController | null>
  scene: T.Scene
  parts: Room
  monitor: Monitor
  lights: RoomLights
  mood: Mood
  brightness: number
  deskLampOn: boolean
  benchLampOn: boolean
  lightBarOn: boolean
  applyLights: (scale: number, materials: boolean) => void
  screenRef: RefObject<HTMLDivElement | null>
  gl: T.WebGLRenderer
  invalidate: () => void
}) {
  const { room, shelfWash, cabinetLighting, lampBulb, laptopDisplay } = parts
  const { monitor: monitorObject, display, lightBarStrip } = monitor
  const { hemiLightRef, keyLightRef, fillLightRef } = lights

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
      reconControllerRef.current = new SpatialReconstructionController(scene, room, monitorObject, coarsePointer())
    }
    invalidate()
  }, [
    revealStage,
    scene,
    room,
    monitorObject,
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
    applyLights,
    reconControllerRef,
    hemiLightRef,
    keyLightRef,
    fillLightRef,
    invalidate,
  ])

  useEffect(() => {
    return () => {
      if (reconControllerRef.current) {
        reconControllerRef.current.dispose()
        reconControllerRef.current = null
      }
    }
  }, [reconControllerRef])

  /** Drive Spatial Reconstruction shader/material/lighting sweep without React re-renders. */
  function stepReconstruction() {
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
  }

  return { stepReconstruction }
}
