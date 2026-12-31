import { useEffect, useState } from 'react'
import { PIP_ANIMATIONS } from '../../../pip/animation/animations'
import { createNeutralPose } from '../../../pip/animation/pose'
import type { PipAnimationId, PipPose } from '../../../pip/types'

/** The drawn PIP's pose while it plays `anim` once; a new `seq` plays it again. */
export function useTransientPipPose(
  anim: { id: PipAnimationId; seq: number } | null,
  reducedMotion: boolean,
): { pose: PipPose; timeSec: number } {
  const [state, setState] = useState<{ pose: PipPose; timeSec: number }>(() => ({
    pose: createNeutralPose(),
    timeSec: 0,
  }))

  useEffect(() => {
    if (!anim || reducedMotion) {
      setState({ pose: createNeutralPose(), timeSec: 0 })
      return
    }
    const spec = PIP_ANIMATIONS[anim.id]
    if (!spec) return
    let raf = 0
    const start = performance.now()
    const durMs = Math.max(400, Math.min(2600, spec.durationSec * 1000))

    const step = (now: number) => {
      const elapsedMs = now - start
      if (elapsedMs >= durMs) {
        setState({ pose: createNeutralPose(), timeSec: 0 })
        return
      }
      const t = elapsedMs / 1000
      const p = Math.min(1, elapsedMs / durMs)
      setState({ pose: spec.evaluate({ t, p, gazeX: 0, gazeY: 0 }), timeSec: t })
      raf = window.requestAnimationFrame(step)
    }
    raf = window.requestAnimationFrame(step)
    return () => window.cancelAnimationFrame(raf)
  }, [anim, reducedMotion])

  return state
}
