import { useCallback, useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as T from 'three'

/** Ms between two frames of what moves by itself: 30 a second. */
const PACED_MS = 33
/** Finer than this the picture costs too much for a slow GPU: the pixel ratios it steps down through. */
const RATIOS = [1.5, 1.25]
/** So many frames of the camera moving are timed before a step, and this is slow (ms, under about 45 a second). */
const SAMPLE = 40
const SLOW_MS = 22

/**
 * Keeps the room smooth. `drawSoon` asks for a frame for what moves by itself (PIP, steam, LEDs) without going over 30 a
 * second, however many ask; what the visitor does still draws at once, through `invalidate`. And where the camera cannot
 * move smoothly at the screen's full resolution, the room is drawn a step coarser, for good.
 */
export function useSteadyFrames(invalidate: () => void) {
  const setDpr = useThree(state => state.setDpr)
  const lastRef = useRef(0)
  const timerRef = useRef(0)
  const gapsRef = useRef<number[]>([])
  const poseRef = useRef({ matrix: new T.Matrix4(), zoom: 0, moved: false })

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  const drawSoon = useCallback(() => {
    if (timerRef.current) return
    // Early by half a frame: the browser draws at its next beat after this.
    const wait = Math.max(0, lastRef.current + PACED_MS - 9 - performance.now())
    timerRef.current = window.setTimeout(() => {
      timerRef.current = 0
      invalidate()
    }, wait)
  }, [invalidate])

  useFrame(({ gl, camera }) => {
    const now = performance.now()
    const gap = now - lastRef.current
    lastRef.current = now
    // Only between two frames that both moved the camera: any other pause is not the GPU's.
    const pose = poseRef.current
    const { zoom } = camera as T.OrthographicCamera
    const moved = pose.zoom !== zoom || !pose.matrix.equals(camera.matrixWorld)
    const both = moved && pose.moved
    pose.matrix.copy(camera.matrixWorld)
    pose.zoom = zoom
    pose.moved = moved
    if (!both || gap > 200) return
    const gaps = gapsRef.current
    gaps.push(gap)
    if (gaps.length < SAMPLE) return
    const middle = gaps.sort((a, b) => a - b)[SAMPLE / 2]
    gaps.length = 0
    const coarser = RATIOS.find(ratio => ratio < gl.getPixelRatio() - 0.01)
    if (middle > SLOW_MS && coarser) setDpr(coarser)
  })

  return drawSoon
}
