/*
 * Whether PIP is standing in the corner of an open popup: there is one PIP, so it is not in the 3D room meanwhile.
 * No React and no three.js here, like presence.ts.
 */
let popups = 0
const listeners = new Set<() => void>()

export function isPipInCorner(): boolean {
  return popups > 0
}

/** PIP comes to the corner; call what is returned when it leaves. */
export function bringPipToCorner(): () => void {
  popups += 1
  for (const listener of [...listeners]) listener()
  let there = true
  return () => {
    if (!there) return
    there = false
    popups -= 1
    for (const listener of [...listeners]) listener()
  }
}

export function watchPipCorner(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
