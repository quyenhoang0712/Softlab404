import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

/**
 * React.lazy() remembers a failed import for good, so a "Retry" button would fail again.
 * This hands out one lazy component per attempt number: a new attempt imports afresh,
 * while the same attempt keeps the same component (no remount between renders).
 */
export function retryableLazy<P>(
  load: () => Promise<{ default: ComponentType<P> }>,
): (attempt: number) => LazyExoticComponent<ComponentType<P>> {
  let current: { attempt: number; component: LazyExoticComponent<ComponentType<P>> } | null = null
  return attempt => {
    if (!current || current.attempt !== attempt) current = { attempt, component: lazy(load) }
    return current.component
  }
}
