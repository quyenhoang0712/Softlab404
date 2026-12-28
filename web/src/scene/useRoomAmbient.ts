import { useEffect, type MutableRefObject, type RefObject } from 'react'
import type * as T from 'three'
import type { VisionContextValue } from '../rooms/node_01/vision/VisionContext'
import { formatRemaining, isCounting, timeLeft } from '../rooms/node_01/vision/focusSession'
import type { makeRoom } from './room'
import type { PipScreenMeta } from './roomView'

type Room = ReturnType<typeof makeRoom>

/**
 * The room's quiet life: the flip clock, and a ~15 Hz tick for the coffee steam, the plants' sway,
 * LEDs, the window and the MacBook's PIP screen. It stops when the room is hidden, paused or still,
 * and `buddyLiveRef` tells PIP whether it may move.
 */
export function useRoomAmbient({
  visible,
  paused,
  reducedMotion,
  vision,
  parts,
  pipMetaRef,
  buddyLiveRef,
  invalidate,
  drawSoon,
}: {
  visible: boolean
  paused: boolean
  reducedMotion: boolean
  vision: VisionContextValue
  parts: Room
  pipMetaRef: RefObject<PipScreenMeta>
  buddyLiveRef: MutableRefObject<boolean>
  invalidate: () => void
  /** A frame for what moves by itself (useSteadyFrames). */
  drawSoon: () => void
}) {
  const { clockFace, steamGroup, canopies, statusLedMat, updateWindow, laptopScreenCtrl } = parts

  // The flip clock: the time, or the timer's count while there is one. It goes on behind an object's popup.
  const { timer } = vision
  const clockStops = !visible || (paused && vision.openedObject === null)
  useEffect(() => {
    if (clockStops) return
    let shownText = ''
    const tick = () => {
      if (document.hidden) return
      const text = isCounting(timer)
        ? formatRemaining(timeLeft(timer))
        : new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
      if (text === shownText) return
      shownText = text
      clockFace.show(text)
      invalidate()
    }
    tick()
    const id = window.setInterval(tick, 250)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [clockFace, timer, clockStops, invalidate])

  // Unified low-frequency ambient micro-animation loop (~15 Hz, zero per-frame allocations).
  // Pauses completely when room is hidden, paused, reduced-motion, or tab hidden.
  useEffect(() => {
    if (!visible || paused || reducedMotion) {
      canopies.forEach(c => { c.rotation.set(0, 0, 0) })
      statusLedMat.emissiveIntensity = 0.75
      updateWindow(vision.daypart, 0)
      laptopScreenCtrl.update(0, pipMetaRef.current)
      buddyLiveRef.current = false
      invalidate()
      return
    }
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

      drawSoon()
    }, 66)
    return () => {
      window.clearInterval(timer)
      buddyLiveRef.current = false
    }
  }, [
    visible,
    paused,
    reducedMotion,
    vision.daypart,
    steamGroup,
    canopies,
    statusLedMat,
    updateWindow,
    laptopScreenCtrl,
    pipMetaRef,
    buddyLiveRef,
    invalidate,
    drawSoon,
  ])
}
