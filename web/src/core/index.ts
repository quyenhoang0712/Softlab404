import { CoreEventBus } from './eventBus.ts'
import { CoreEventLogger } from './eventLogger.ts'
import { CoreLifecycleManager } from './lifecycle.ts'
import type { CoreEvent, ReadOnlyCoreEvents } from './types.ts'

export * from './types.ts'
export { CoreEventBus } from './eventBus.ts'
export { CoreEventLogger } from './eventLogger.ts'
export { CoreLifecycleManager } from './lifecycle.ts'

/**
 * The app-wide event bus and its room-scoped cleanup. Terminal, rooms, vision and PIP talk through
 * typed events here; command names live in shared/commandNames.mjs, not in this module.
 */
export interface CoreEngine {
  readonly logger: CoreEventLogger
  readonly events: CoreEventBus
  readonly readOnlyEvents: ReadOnlyCoreEvents
  readonly lifecycle: CoreLifecycleManager
  reset(): void
}

export function createCoreEngine(options?: {
  maxLogEntries?: number
  onError?: (err: unknown, event: CoreEvent) => void
}): CoreEngine {
  const logger = new CoreEventLogger(options?.maxLogEntries ?? 100)
  const events = new CoreEventBus(logger, options?.onError)
  const readOnlyEvents = events.createReadOnlyView()
  const lifecycle = new CoreLifecycleManager()

  return {
    logger,
    events,
    readOnlyEvents,
    lifecycle,
    reset() {
      lifecycle.disposeAll()
      events.clear()
      logger.clear()
    },
  }
}

export const softlabCore: CoreEngine = createCoreEngine()
