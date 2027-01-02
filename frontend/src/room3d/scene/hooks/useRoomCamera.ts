import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import type { OrbitControls } from '@react-three/drei/core/OrbitControls.js'
import type { ComponentRef } from 'react'
import * as T from 'three'
import type { ReconstructionStage } from '../../../shared/transition'
import type { InteractiveId } from '../../lab/interactions'
import { monitorScale } from '../room'
import {
  closePosition, closeUps, displayCenter, entrancePosition, homePosition, roomCenter,
  type FrameInsets, type Move, type Pose, type RoomCommand, type View,
} from '../roomView'

/**
 * The orthographic camera: how much it zooms to frame the room between the HUD's bars, the glide in
 * during the reconstruction, the moves to and from the monitor, and the zoom buttons.
 */
export function useRoomCamera({
  camera,
  controls,
  size,
  frameInsets,
  view,
  lookAt,
  holding,
  paused,
  revealStage,
  reducedMotion,
  commandRef,
  invalidate,
  onArrive,
  onZoom,
}: {
  camera: T.OrthographicCamera
  controls: RefObject<ComponentRef<typeof OrbitControls> | null>
  size: { width: number; height: number }
  frameInsets: FrameInsets
  view: View
  /** What the camera goes up to: the monitor, or one of `closeUps`. */
  lookAt: InteractiveId
  /** An object is held out of the room: the camera stays where it is. */
  holding: boolean
  paused: boolean
  revealStage: ReconstructionStage
  reducedMotion: boolean
  commandRef: RefObject<((command: RoomCommand) => void) | null>
  invalidate: () => void
  onArrive: (view: 'focused' | 'room') => void
  onZoom: (percent: number) => void
}) {
  const move = useRef<Move | null>(null)
  const saved = useRef<Pose | null>(null)
  const lastPercent = useRef(100)
  const entranceStartedRef = useRef(false)
  const entranceDoneRef = useRef(revealStage === 'active')

  const isPortrait = size.width < size.height && size.width < 680
  // The divisors are the room's projected width and height in metres from the home view: the
  // 4.8 × 4.8 m floor with its slab, walls (2.75 m) and caps. The room fills about 85 % of the frame.
  // The canvas fills the window under a floating header and footer: frame the room (and the
  // focused monitor) in the band between them, so 100 % looks the same as before the HUD floated.
  const frameHeight = Math.max(160, size.height - frameInsets.top - frameInsets.bottom)
  const zoom = Math.min(size.width * (isPortrait ? .92 : .85) / 7.0, frameHeight * .85 / 6.18)
  const closeUp = closeUps[lookAt]
  const closeZoom = Math.min(size.width * (isPortrait ? .92 : .84) / (closeUp?.width ?? 1.71 * monitorScale),
    frameHeight * .81 / (closeUp?.height ?? .98 * monitorScale))

  // ...and centre it in that band: a view offset moves the projection itself, so raycasts, the
  // projected hotspots and the monitor's DOM screen all stay registered with the picture.
  useLayoutEffect(() => {
    const shift = (frameInsets.bottom - frameInsets.top) / 2
    if (Math.abs(shift) < 0.5) camera.clearViewOffset()
    else camera.setViewOffset(size.width, size.height, 0, shift, size.width, size.height)
    camera.updateProjectionMatrix()
    invalidate()
  }, [camera, size.width, size.height, frameInsets.top, frameInsets.bottom, invalidate])

  useLayoutEffect(() => {
    if (view === 'room' && controls.current && entranceDoneRef.current) {
      const ratio = lastPercent.current / 100
      camera.zoom = zoom * ratio
      camera.updateProjectionMatrix()
    }
    invalidate()
  }, [zoom, size.width, size.height, view, camera, controls, invalidate])

  const reducedMotionRef = useRef(reducedMotion)
  reducedMotionRef.current = reducedMotion

  // Subtle architectural camera glide during Spatial Reconstruction -> exact homePosition.
  useEffect(() => {
    const orbit = controls.current
    if (!orbit) return
    if ((revealStage === 'hidden' || revealStage === 'wireframe') && !entranceStartedRef.current && !reducedMotionRef.current) {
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
    // A slow machine may skip straight to 'active': the glide still has to bring the camera home.
    const due = revealStage === 'materials' || revealStage === 'lighting' || (revealStage === 'active' && !entranceDoneRef.current)
    if (due && !entranceStartedRef.current) {
      entranceStartedRef.current = true
      if (reducedMotionRef.current) {
        entranceDoneRef.current = true
        orbit.enabled = revealStage === 'active' && view === 'room' && !paused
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
  }, [revealStage, zoom, view, paused, camera, controls, invalidate])

  useEffect(() => {
    const orbit = controls.current
    if (!orbit) return
    const pose = (): Pose => ({ eye: camera.position.clone(), target: orbit.target.clone(), zoom: camera.zoom })
    const start = (to: Pose, duration: number, arrival?: 'room' | 'focused') => {
      orbit.enabled = false
      move.current = { from: pose(), to, start: performance.now(), duration: reducedMotionRef.current ? 1 : duration, arrival }
      invalidate()
    }

    if (holding) {
      orbit.enabled = false
      // Taken out from up close to the monitor: the camera is back in the room at once, behind the blur.
      if (saved.current) {
        camera.position.copy(saved.current.eye)
        orbit.target.copy(saved.current.target)
        camera.lookAt(orbit.target)
        camera.zoom = saved.current.zoom * zoom
        camera.updateProjectionMatrix()
        saved.current = null
        invalidate()
      }
    } else if (view === 'focusing') {
      if (!saved.current) saved.current = { ...pose(), zoom: camera.zoom / zoom }
      start({ eye: closeUp?.eye ?? closePosition, target: closeUp?.target ?? displayCenter, zoom: closeZoom }, 920, 'focused')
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
      if (typeof command === 'object') {
        // A pinch: right away, unless the camera is on its way somewhere.
        if (move.current || !orbit.enabled) return
        camera.zoom = T.MathUtils.clamp(camera.zoom * command.zoomBy, zoom * .70, zoom * 1.85)
        camera.updateProjectionMatrix()
        invalidate()
      } else if (command === 'reset') start({ eye: homePosition, target: roomCenter, zoom }, 540)
      else {
        const current = move.current?.to.zoom ?? p.zoom
        start({ ...p, zoom: T.MathUtils.clamp(current * (command === 'closer' ? 1.2 : 1 / 1.2), zoom * .70, zoom * 1.85) }, 220)
      }
    }

    return () => {
      commandRef.current = null
      // The frame changed size in the middle of the entrance: it starts again from here.
      if (move.current && !entranceDoneRef.current) entranceStartedRef.current = false
      move.current = null
    }
    // Runs when the view changes. revealStage only seeds orbit.enabled here (the entrance glide enables it when
    // the reconstruction ends); re-running on it would cancel a camera move in flight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, lookAt, holding, zoom, closeZoom, commandRef, invalidate, camera])

  /** One frame of a camera move, if one runs. False while the controls are not mounted: the frame stops there. */
  function stepCamera(now: number): boolean {
    const orbit = controls.current
    if (!orbit) return false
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
    return true
  }

  /** Reports the zoom as a percentage of the framed room when it changes (the room view only). */
  function reportZoom() {
    if (view === 'room') {
      const percent = Math.round((camera.zoom / zoom) * 100)
      if (lastPercent.current !== percent) {
        lastPercent.current = percent
        onZoom(percent)
      }
    }
  }

  return { zoom, stepCamera, reportZoom }
}
