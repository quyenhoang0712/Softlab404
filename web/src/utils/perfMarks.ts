/**
 * User Timing entries for the room's first load ('join lab'): they show under Timings in the
 * DevTools Performance panel, and the perf script reads them with getEntriesByType. Never throws.
 */
const PREFIX = 'softlab:'

export function perfMark(name: string): void {
  try {
    performance.mark(PREFIX + name)
  } catch {
    // No User Timing (an old browser, a test runner): nothing to record.
  }
}

/** Measures from `start` (a performance.now() reading) to now. */
export function perfMeasure(name: string, start: number): void {
  try {
    performance.measure(PREFIX + name, { start, end: performance.now() })
  } catch {
    // As above.
  }
}

export function perfNow(): number {
  return typeof performance === 'undefined' ? 0 : performance.now()
}
