import type { CoreEventLogger } from './eventLogger'
import type {
  CoreAnyEventHandler,
  CoreEvent,
  CoreEventHandler,
  CoreEventMap,
  CoreEventType,
  CoreSource,
  EmitOptions,
  ReadOnlyCoreEvents,
  Unsubscribe,
} from './types'

const MAX_RECURSION_DEPTH = 6
const DEFAULT_FLOOD_WINDOW_MS = 1000
const MAX_EVENTS_PER_TYPE_PER_WINDOW = 30

export class CoreEventBus {
  private listeners = new Map<CoreEventType, Set<CoreEventHandler<CoreEventType>>>()
  private anyListeners = new Set<CoreAnyEventHandler>()
  private dedupeTimestamps = new Map<string, number>()
  private floodCounters = new Map<CoreEventType, { windowStart: number; count: number }>()
  private seq = 0
  private depth = 0
  private readonly logger: CoreEventLogger
  private readonly onError?: (err: unknown, event: CoreEvent) => void

  constructor(logger: CoreEventLogger, onError?: (err: unknown, event: CoreEvent) => void) {
    this.logger = logger
    this.onError = onError
  }

  on<K extends CoreEventType>(type: K, handler: CoreEventHandler<K>): Unsubscribe {
    let set = this.listeners.get(type)
    if (!set) {
      set = new Set()
      this.listeners.set(type, set)
    }
    const wrapped = handler as CoreEventHandler<CoreEventType>
    set.add(wrapped)
    return () => {
      set?.delete(wrapped)
      if (set && set.size === 0) this.listeners.delete(type)
    }
  }

  onAny(handler: CoreAnyEventHandler): Unsubscribe {
    this.anyListeners.add(handler)
    return () => {
      this.anyListeners.delete(handler)
    }
  }

  emit<K extends CoreEventType>(
    type: K,
    source: CoreSource,
    payload: CoreEventMap[K],
    options: EmitOptions = {},
  ): CoreEvent<K> | null {
    const now = options.timestamp ?? Date.now()

    // Recursion guard: prevent infinite re-entrant event loops
    if (this.depth >= MAX_RECURSION_DEPTH) return null

    // Duplicate event suppression
    if (options.dedupeKey) {
      const windowMs = options.dedupeWindowMs ?? 300
      const last = this.dedupeTimestamps.get(options.dedupeKey)
      if (last !== undefined && now - last < windowMs) return null
      this.dedupeTimestamps.set(options.dedupeKey, now)
      if (this.dedupeTimestamps.size > 200) {
        const oldest = this.dedupeTimestamps.keys().next().value
        if (oldest) this.dedupeTimestamps.delete(oldest)
      }
    }

    // Flood protection per event type
    const bucket = this.floodCounters.get(type)
    if (bucket && now - bucket.windowStart < DEFAULT_FLOOD_WINDOW_MS) {
      if (bucket.count >= MAX_EVENTS_PER_TYPE_PER_WINDOW) return null
      bucket.count += 1
    } else {
      this.floodCounters.set(type, { windowStart: now, count: 1 })
    }

    const rawEvent: CoreEvent<K> = {
      id: `evt-${++this.seq}`,
      type,
      source,
      timestamp: now,
      payload,
    }
    const event = this.logger.record(rawEvent)

    this.depth += 1
    try {
      const typedSet = this.listeners.get(type)
      if (typedSet) {
        for (const handler of Array.from(typedSet)) {
          try {
            handler(event)
          } catch (err) {
            this.onError?.(err, event)
          }
        }
      }
      for (const handler of Array.from(this.anyListeners)) {
        try {
          handler(event)
        } catch (err) {
          this.onError?.(err, event)
        }
      }
    } finally {
      this.depth -= 1
    }

    return event
  }

  createReadOnlyView(): ReadOnlyCoreEvents {
    return {
      on: (type, handler) => this.on(type, handler),
      onAny: handler => this.onAny(handler),
      getRecentEvents: limit => this.logger.list(limit),
    }
  }

  listenerCount(type?: CoreEventType): number {
    if (type) return this.listeners.get(type)?.size ?? 0
    let total = this.anyListeners.size
    for (const set of this.listeners.values()) total += set.size
    return total
  }

  clear(): void {
    this.listeners.clear()
    this.anyListeners.clear()
    this.dedupeTimestamps.clear()
    this.floodCounters.clear()
    this.depth = 0
  }
}
