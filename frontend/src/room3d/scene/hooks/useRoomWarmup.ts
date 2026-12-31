import { useCallback, useEffect, useRef, type MutableRefObject, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as T from 'three'
import type { ReconstructionStage } from '../../../shared/transition'
import { perfMeasure, perfNow } from '../../../shared/utils/perfMarks'
import type { SpatialReconstructionController } from '../SpatialReconstruction'

/** The longest the room waits on its first compile before it draws all the same. */
const FIRST_COMPILE_WAIT_MS = 3000
/** Main-thread time per task while programs and textures are settled: well under a long task. */
const SLICE_MS = 8

/** three's program, with the readiness check its typings leave out. */
type Program = T.WebGLProgram & { isReady(): boolean }

const nextTask = () => new Promise(resolve => window.setTimeout(resolve, 0))

/**
 * What would otherwise land on the first frame that draws these materials, done ahead a few
 * milliseconds at a time: each program, once linked, has its uniforms looked up (one synchronous
 * round trip to the GPU process per uniform, and the room's many lights make those lists long), and
 * each texture is uploaded.
 */
async function settle(gl: T.WebGLRenderer, materials: Iterable<T.Material>) {
  const programs = new Set<Program>()
  const textures = new Set<T.Texture>()
  for (const material of materials) {
    const program = (gl.properties.get(material) as { currentProgram?: Program } | undefined)?.currentProgram
    if (program) programs.add(program)
    for (const value of Object.values(material)) {
      if ((value as T.Texture | null)?.isTexture) textures.add(value as T.Texture)
    }
  }
  const pending = [...programs]
  // A lost context never reports a program ready: stop waiting, and let the frame look them up.
  const giveUpAt = performance.now() + 5000
  while (pending.length && performance.now() < giveUpAt) {
    const until = performance.now() + SLICE_MS
    for (let i = 0; i < pending.length && performance.now() < until; ) {
      if (pending[i].isReady()) pending.splice(i, 1)[0].getUniforms()
      else i++
    }
    if (pending.length) await new Promise(resolve => window.setTimeout(resolve, 10))
  }
  const uploads = [...textures]
  while (uploads.length) {
    const until = performance.now() + SLICE_MS
    while (uploads.length && performance.now() < until) gl.initTexture(uploads.pop()!)
    if (uploads.length) await nextTask()
  }
}

/**
 * Shaders compile in the background (KHR_parallel_shader_compile) while the terminal still covers
 * the room, not in the frame that first draws them: the room's own materials and the
 * reconstruction's clay before the first frame, then each model as it lands. Their uniforms are
 * looked up and their textures uploaded ahead too (settle), so the reveal swaps clay for the real
 * materials without stalling the main thread.
 *
 * It also draws the frame (a useFrame of priority 1 takes over from the default render): nothing
 * until the first set is ready, so RoomScene's frame callback starts with `if (!ready()) return`.
 */
export function useRoomWarmup({
  gl,
  scene,
  camera,
  revealStage,
  reconControllerRef,
  invalidate,
  drawHeld,
}: {
  gl: T.WebGLRenderer
  scene: T.Scene
  camera: T.Camera
  revealStage: ReconstructionStage
  reconControllerRef: MutableRefObject<SpatialReconstructionController | null>
  invalidate: () => void
  /** Draws the frame itself while an object is held out of the room (useHeldObject); false otherwise. */
  drawHeld: RefObject<((now: number) => boolean) | null>
}) {
  const stateRef = useRef<'cold' | 'compiling' | 'ready'>('cold')
  const timerRef = useRef(0)
  const firstDrawRef = useRef(true)

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  /** Gets ready, in the background, what `root` will be drawn with: its own materials and, while the room reconstructs, the clay. */
  const warm = useCallback(
    (root: T.Object3D): Promise<unknown> => {
      const materials = new Set<T.Material>()
      // compile() starts the programs (they link in the background) and names the materials it saw.
      const compile = () => {
        for (const material of gl.compile(root, camera, scene)) materials.add(material)
      }
      const controller = reconControllerRef.current
      const started = controller ? controller.precompile(compile) : Promise.resolve().then(compile)
      return started.then(() => settle(gl, materials)).catch(() => {})
    },
    [gl, camera, scene, reconControllerRef],
  )

  /** Called first in each frame: false (draw nothing) until the room's first programs are ready. */
  const ready = useCallback(() => {
    if (stateRef.current === 'ready') return true
    if (stateRef.current === 'compiling') return false
    // The reconstruction's controller comes with an effect: wait a frame for it, so the clay is in the set.
    if (revealStage !== 'active' && !reconControllerRef.current) {
      invalidate()
      return false
    }
    stateRef.current = 'compiling'
    const start = perfNow()
    const done = () => {
      if (stateRef.current === 'ready') return
      window.clearTimeout(timerRef.current)
      stateRef.current = 'ready'
      perfMeasure('shader-warmup', start)
      invalidate()
    }
    // Never hold the room on a driver that does not report back.
    timerRef.current = window.setTimeout(done, FIRST_COMPILE_WAIT_MS)
    void warm(scene).then(done)
    return false
  }, [revealStage, reconControllerRef, warm, scene, invalidate])

  useFrame(({ gl: renderer, scene: frameScene, camera: frameCamera }) => {
    if (stateRef.current !== 'ready') return
    if (drawHeld.current?.(performance.now())) return
    const start = firstDrawRef.current ? perfNow() : 0
    renderer.render(frameScene, frameCamera)
    if (firstDrawRef.current) {
      firstDrawRef.current = false
      perfMeasure('first-render', start)
    }
  }, 1)

  return { ready, warm }
}
