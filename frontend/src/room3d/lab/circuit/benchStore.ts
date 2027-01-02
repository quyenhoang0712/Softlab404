import { emptyBench, readBench, type Bench } from '../../../shared/circuit/bench'
import { CIRCUIT_IDS, type CircuitId } from '../../../shared/circuit/circuits'

/*
 * Saved circuit bench in localStorage['softlab.circuit'], following shared/robot/robotStore.ts:
 * never throws, syncs across tabs via the storage event, and refuses to overwrite a newer schema version.
 */

export const BENCH_DATA_VERSION = 1
export const BENCH_STORAGE_KEY = 'softlab.circuit'

export type BenchMode = 'guide' | 'free'

export interface BenchSave {
  version: typeof BENCH_DATA_VERSION
  bench: Bench
  passed: readonly CircuitId[]
  at: number
  mode: BenchMode
  introSeen: boolean
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const CIRCUIT_ID_SET: ReadonlySet<string> = new Set(CIRCUIT_IDS)

export function emptyBenchSave(): BenchSave {
  return {
    version: BENCH_DATA_VERSION,
    bench: emptyBench(),
    passed: [],
    at: 0,
    mode: 'guide',
    introSeen: false,
  }
}

/** Reads any saved JSON into a valid BenchSave; broken data or unknown versions open an empty bench. */
export function readBenchSave(saved: unknown): BenchSave {
  if (!isObject(saved) || saved.version !== BENCH_DATA_VERSION) return emptyBenchSave()
  const bench = readBench(saved.bench)
  const seen = new Set<CircuitId>()
  if (Array.isArray(saved.passed)) {
    for (const raw of saved.passed) {
      if (typeof raw === 'string' && CIRCUIT_ID_SET.has(raw)) seen.add(raw as CircuitId)
    }
  }
  const passed = CIRCUIT_IDS.filter(id => seen.has(id))
  const at = typeof saved.at === 'number' && Number.isFinite(saved.at) && saved.at >= 0 ? saved.at : 0
  const mode: BenchMode = saved.mode === 'free' ? 'free' : 'guide'
  // Older saves with wiring or passed circuits predate the intro, so returning visitors skip straight to their bench.
  const hasProgress = passed.length > 0 || bench.wires.length > 0 || bench.parts.length > 0
  const introSeen = typeof saved.introSeen === 'boolean' ? saved.introSeen : hasProgress
  return { version: BENCH_DATA_VERSION, bench, passed, at, mode, introSeen }
}

let cached: BenchSave | null = null
const listeners = new Set<() => void>()

function load(): BenchSave {
  if (typeof window === 'undefined') return emptyBenchSave()
  try {
    return readBenchSave(JSON.parse(window.localStorage.getItem(BENCH_STORAGE_KEY) ?? 'null'))
  } catch {
    return emptyBenchSave()
  }
}

/** A save written by a newer version of SoftLab must not be clobbered by an older tab. */
function savedByLater(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(BENCH_STORAGE_KEY) ?? 'null')
    return isObject(saved) && Number(saved.version) > BENCH_DATA_VERSION
  } catch {
    return false
  }
}

function tell() {
  for (const listener of [...listeners]) listener()
}

export function getBenchSave(): BenchSave {
  return (cached ??= load())
}

export function saveBenchSave(next: {
  bench: Bench
  passed: readonly CircuitId[]
  at?: number
  mode?: BenchMode
  introSeen?: boolean
}): BenchSave {
  // The very same objects come back to the view, which tells its own saves from another tab's by that.
  const record: BenchSave = {
    version: BENCH_DATA_VERSION,
    bench: next.bench,
    passed: next.passed,
    at: next.at ?? Date.now(),
    mode: next.mode ?? cached?.mode ?? 'guide',
    introSeen: next.introSeen ?? cached?.introSeen ?? false,
  }
  cached = record
  if (typeof window !== 'undefined') {
    try {
      if (!savedByLater()) window.localStorage.setItem(BENCH_STORAGE_KEY, JSON.stringify(record))
    } catch {
      // Private mode or full storage: progress stays in memory until the tab closes.
    }
  }
  tell()
  return record
}

function fromElsewhere(event: StorageEvent) {
  if (event.key !== BENCH_STORAGE_KEY && event.key !== null) return
  cached = load()
  tell()
}

export function watchBenchSave(listener: () => void): () => void {
  if (typeof window !== 'undefined' && !listeners.size) {
    window.addEventListener('storage', fromElsewhere)
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (typeof window !== 'undefined' && !listeners.size) {
      window.removeEventListener('storage', fromElsewhere)
    }
  }
}
