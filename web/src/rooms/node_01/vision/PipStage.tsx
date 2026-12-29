import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { PipAnimationId } from '../../../pip/types'
import type { PipStage as Stage, PipStageState } from '../../../scene/pipStage'

export interface PipStageProps extends PipStageState {
  /** Something to do now; a new `seq` does it again. */
  act: { id: PipAnimationId; seq: number } | null
  /** Instead, where there is no 3D. */
  fallback?: ReactNode
}

/** The 3D PIP on its own small stage. It fills its parent; decorative: what PIP says is in its box. */
export function PipStage({ act, fallback = null, routine, feelings, face, reducedMotion, sign }: PipStageProps) {
  const holderRef = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<Stage | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let made: Stage | null = null
    let gone = false
    // A canvas of its own each time: a disposed one cannot be drawn on again.
    const canvas = document.createElement('canvas')
    holderRef.current?.append(canvas)
    import('../../../scene/pipStage').then(({ createPipStage }) => {
      if (gone) return
      made = createPipStage(canvas)
      setStage(made)
    }).catch(() => { if (!gone) setFailed(true) })
    return () => {
      gone = true
      made?.dispose()
      canvas.remove()
      setStage(null)
    }
  }, [])

  useEffect(() => stage?.set({ reducedMotion }), [stage, reducedMotion])
  useEffect(() => stage?.set({ routine }), [stage, routine])
  useEffect(() => stage?.set({ feelings }), [stage, feelings])
  useEffect(() => stage?.set({ face }), [stage, face])
  useEffect(() => stage?.set({ sign }), [stage, sign])
  useEffect(() => { if (act) stage?.act(act.id) }, [stage, act])

  return <div ref={holderRef} className="pip-stage" aria-hidden="true">{failed && fallback}</div>
}
