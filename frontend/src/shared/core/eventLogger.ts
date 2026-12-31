import type { CoreEvent, CoreEventType } from './types'

const FORBIDDEN_KEYS = new Set(['image', 'bitmap', 'frame', 'landmarks', 'points', 'pixels', 'alpha'])

function sanitizePayload<T>(payload: T): T {
  if (!payload || typeof payload !== 'object') return payload
  const clean: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key.toLowerCase())) continue
    if (value instanceof Uint8Array || value instanceof Uint8ClampedArray || value instanceof Float32Array) continue
    clean[key] = value
  }
  return clean as T
}

export class CoreEventLogger {
  private entries: CoreEvent[] = []
  private readonly maxEntries: number

  constructor(maxEntries = 100) {
    this.maxEntries = Math.max(10, maxEntries)
  }

  record<K extends CoreEventType>(event: CoreEvent<K>): CoreEvent<K> {
    const sanitized: CoreEvent<K> = {
      ...event,
      payload: Object.freeze(sanitizePayload(event.payload)),
    }
    this.entries.push(sanitized)
    if (this.entries.length > this.maxEntries) {
      this.entries.splice(0, this.entries.length - this.maxEntries)
    }
    return sanitized
  }

  list(limit?: number): readonly CoreEvent[] {
    if (limit === undefined || limit >= this.entries.length) return this.entries.slice()
    return this.entries.slice(-Math.max(0, limit))
  }

  size(): number {
    return this.entries.length
  }

  clear(): void {
    this.entries = []
  }
}
