import { deferPaintings } from './props/artwork'
import { perfMeasure, perfNow } from '../../shared/utils/perfMarks'
import { makeMonitor, makeRoom } from './room'
import { coarsePointer } from './roomView'
import { primeReconstructionEdges } from './SpatialReconstruction'

export interface BuiltRoom {
  parts: ReturnType<typeof makeRoom>
  monitor: ReturnType<typeof makeMonitor>
}

/** Main-thread time per task while a room is got ready: under a frame, so the Terminal never stutters. */
const SLICE_MS = 8

let prepared: BuiltRoom | null = null
/** What is left to paint of the prepared room's textures. */
let paintings: (() => void)[] = []

function build(): BuiltRoom {
  const start = perfNow()
  const built = { parts: makeRoom({ accentLights: !coarsePointer() }), monitor: makeMonitor() }
  perfMeasure('room-build', start)
  return built
}

/** Does `steps` a few at a time, a task each, for as long as the prepared room is still `room`. */
async function inSlices(room: BuiltRoom, steps: Iterator<unknown>) {
  let done = false
  while (!done && prepared === room) {
    const until = performance.now() + SLICE_MS
    while (!done && performance.now() < until) done = Boolean(steps.next().done)
    await new Promise(resolve => window.setTimeout(resolve, 0))
  }
}

/**
 * Builds the room's pieces ahead, while the Terminal is idle: geometry, then canvas textures, on the
 * CPU only (nothing reaches the GPU before the room mounts). Building them is the largest part of
 * mounting the room, so 'join lab' no longer pays for it as the transition starts. The desk clock
 * and the window are redrawn when the room mounts, so a room built minutes earlier shows the time.
 */
export async function prepareRoom(): Promise<void> {
  if (prepared) return
  const { built, paintings: left } = deferPaintings(build)
  prepared = built
  paintings = left
  await inSlices(built, (function* () {
    while (paintings.length) yield paintings.shift()!()
  })())
}

/** The prepared room's reconstruction edges, worked out ahead too (in an idle moment of its own). */
export async function primeRoom(): Promise<void> {
  if (!prepared) return
  const { parts, monitor } = prepared
  await inSlices(prepared, (function* () {
    yield* primeReconstructionEdges(parts.room, coarsePointer())
    yield* primeReconstructionEdges(monitor.monitor, coarsePointer())
  })())
}

/** For the room that mounts: the prepared pieces, once (the room disposes what it takes), or new ones. */
export function takeRoom(): BuiltRoom {
  const built = prepared ?? build()
  prepared = null
  // Joined before they were all done.
  paintings.splice(0).forEach(paint => paint())
  return built
}
