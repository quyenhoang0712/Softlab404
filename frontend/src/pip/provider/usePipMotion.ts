import { useCallback, useEffect, useState } from 'react'
import type { PipExpressionId } from '../animation/expressions'
import { getPipPresence, rousePip, watchPipPresence } from '../presence'
import type { SpatialAnchorId, TerminalSpatialMap } from '../spatial/terminalEnvironment'
import type { PipAnimationId } from '../types'
import type { PipEngines } from './engines'
import type { PipRefs } from './refs'

/** PIP's body: the animation and face it shows, and its walks between the Terminal's anchors. */
export function usePipMotion(engines: PipEngines, refs: PipRefs, asleep = false) {
  const [reducedMotion, setReducedMotion] = useState(engines.initialReducedMotion)
  const [followMode, setFollowMode] = useState(false)
  const [currentAnimation, setCurrentAnimation] = useState<PipAnimationId>('sitting')
  const [currentExpression, setCurrentExpression] = useState<PipExpressionId>('neutral')

  // Listen for OS prefers-reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => {
      setReducedMotion(mq.matches)
      engines.machine.setReducedMotion(mq.matches)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [engines])

  const registerSpatialMap = useCallback((map: TerminalSpatialMap | null) => {
    refs.spatialMap.current = map
    if (map) {
      engines.movement.syncMap(map)
    }
  }, [engines, refs])

  // Put to sleep, PIP stays asleep through everything but being called (rousePip).
  const playAnimation = useCallback((id: PipAnimationId) => {
    if (getPipPresence().asleep && id !== 'sleep') return
    engines.machine.play(id, true)
    setCurrentAnimation(id)
  }, [engines])

  // Asleep when the page was left: still asleep.
  useEffect(() => {
    if (getPipPresence().asleep) playAnimation('sleep')
  }, [playAnimation])

  // Waking from visitor-set sleep (even from Room 01's dock or tour) leaves the 2D sleep animation too.
  useEffect(() => {
    let prevAsleep = getPipPresence().asleep
    return watchPipPresence(() => {
      const nextAsleep = getPipPresence().asleep
      if (nextAsleep === prevAsleep) return
      prevAsleep = nextAsleep
      if (!nextAsleep && engines.machine.getCurrentAnimation() === 'sleep') {
        playAnimation('wake_up')
      }
    })
  }, [engines, playAnimation])

  const setExpression = useCallback((expr: PipExpressionId) => {
    engines.machine.setExpression(expr)
    setCurrentExpression(expr)
  }, [engines])

  useEffect(() => {
    // Closed eyes never outlive sleep; transient awake faces clear after 3.2 s so feelings show through.
    if (asleep || currentAnimation === 'sleep') return
    if (currentExpression === 'sleeping') {
      setExpression('neutral')
      return
    }
    if (!['angry', 'rage', 'annoyed', 'surprised', 'embarrassed', 'smug', 'focused', 'confused'].includes(currentExpression)) return
    const timer = window.setTimeout(() => {
      if (!getPipPresence().asleep && engines.machine.getCurrentAnimation() !== 'sleep') {
        setExpression('neutral')
      }
    }, 3200)
    return () => window.clearTimeout(timer)
  }, [asleep, currentAnimation, currentExpression, engines, setExpression])

  const navigateToAnchor = useCallback(
    (anchor: SpatialAnchorId, urgent = false, onArrive?: () => void, withinSec?: number) => {
      if (getPipPresence().asleep) return
      const map = refs.spatialMap.current
      if (!map) {
        onArrive?.()
        return
      }
      let arrived = false
      const res = engines.movement.navigateTo(anchor, map, {
        urgent,
        reducedMotion,
        withinSec,
        onArrive: () => {
          arrived = true
          engines.memory.recordAnchorVisit(anchor)
          onArrive?.()
        },
      })
      if (!arrived || !onArrive) playAnimation(res.animationHint)
    },
    [reducedMotion, playAnimation, engines, refs],
  )

  const goHome = useCallback(() => {
    rousePip()
    setFollowMode(false)
    navigateToAnchor('top_right', false, () => playAnimation('sitting'))
  }, [navigateToAnchor, playAnimation])

  const exploreTerminal = useCallback((): SpatialAnchorId => {
    rousePip()
    const map = refs.spatialMap.current
    const decision = engines.planner.planFromBanditArm({
      arm: 'scan_focus',
      isCompact: map?.isCompact ?? false,
      isUserTyping: false,
      idleSec: 0,
      currentAnchor: engines.movement.getCurrentAnchor(),
    })
    navigateToAnchor(decision.anchor, false, () => playAnimation(decision.animation))
    return decision.anchor
  }, [navigateToAnchor, playAnimation, engines, refs])

  const toggleFollowMode = useCallback(
    (enable?: boolean): boolean => {
      const next = typeof enable === 'boolean' ? enable : !followMode
      setFollowMode(next)
      if (next) {
        rousePip()
        navigateToAnchor('input_edge', false, () => playAnimation('cursor_tracking'))
      }
      return next
    },
    [followMode, navigateToAnchor, playAnimation],
  )

  // Sync currentAnimation state when state machine transitions internally
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = engines.machine.getCurrentAnimation()
      if (next) {
        setCurrentAnimation(prev => (prev === next ? prev : next))
      }
    }, 250)
    return () => window.clearInterval(id)
  }, [engines])

  return {
    reducedMotion, followMode, setFollowMode, currentAnimation, currentExpression, registerSpatialMap, playAnimation, setExpression,
    navigateToAnchor, goHome, exploreTerminal, toggleFollowMode,
  }
}
