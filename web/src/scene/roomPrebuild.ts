import { perfMeasure, perfNow } from '../utils/perfMarks'
import { makeMonitor, makeRoom } from './room'
import { coarsePointer } from './roomView'
import { primeReconstructionEdges } from './SpatialReconstruction'

export interface BuiltRoom {
  parts: ReturnType<typeof makeRoom>
  monitor: ReturnType<typeof makeMonitor>
}

let prepared: BuiltRoom | null = null

function build(): BuiltRoom {
  const start = perfNow()
  const built = { parts: makeRoom({ accentLights: !coarsePointer() }), monitor: makeMonitor() }
  perfMeasure('room-build', start)
  return built
}

/**
 * Builds the room's pieces ahead, while the Terminal is idle: geometry and canvas textures, on the
 * CPU only (nothing reaches the GPU before the room mounts). Building them is the largest part of
 * mounting the room, so 'join lab' no longer pays for it as the transition starts. The desk clock
 * and the window are redrawn when the room mounts, so a room built minutes earlier shows the time.
 */
export function prepareRoom(): void {
  if (!prepared) prepared = build()
}

/** The prepared room's reconstruction edges, worked out ahead too (in an idle moment of its own). */
export function primeRoom(): void {
  if (!prepared) return
  const start = perfNow()
  primeReconstructionEdges(prepared.parts.room, coarsePointer())
  primeReconstructionEdges(prepared.monitor.monitor, coarsePointer())
  perfMeasure('room-prime', start)
}

/** For the room that mounts: the prepared pieces, once (the room disposes what it takes), or new ones. */
export function takeRoom(): BuiltRoom {
  const built = prepared ?? build()
  prepared = null
  return built
}
