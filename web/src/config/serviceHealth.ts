/**
 * Graceful Degradation & Service Health State Machine.
 *
 * - Distinguishes Lite Mode, Full Local Mode, and Production Mode.
 * - Tracks exact real status of Frontend, PIP (on-device ML/IndexedDB),
 *   Backend API, Database/Supabase, and Room Availability.
 * - Never fakes backend online status.
 * - Uses bounded exponential backoff (5s -> 10s -> 20s -> 40s -> 60s)
 *   to prevent retry storms & wasted CPU when the API is offline.
 */

export type RuntimeMode = 'lite' | 'full_local' | 'production'
type ServiceStatus = 'online' | 'checking' | 'degraded' | 'offline' | 'timeout' | 'disabled'

export interface ServiceHealthReport {
  mode: RuntimeMode
  frontend: 'online'
  pipMl: 'online'
  api: ServiceStatus
  database: 'online' | 'offline' | 'unconfigured' | 'disabled' | 'unknown'
  supabase: 'online' | 'offline' | 'unconfigured' | 'disabled' | 'unknown'
  analytics: 'online' | 'offline' | 'disabled'
  adminAvailable: boolean
  analyticsAvailable: boolean
  consecutiveFailures: number
  nextRetryMs: number
  lastErrorKind: 'none' | 'timeout' | 'connection_refused' | 'server_error' | 'invalid_payload'
  lastCheckedAt: number
}

const BASE_BACKOFF_MS = 5_000
const MAX_BACKOFF_MS = 60_000

export function computeBackoffDelayMs(consecutiveFailures: number): number {
  if (consecutiveFailures <= 0) return 30_000 // normal healthy poll interval
  const exp = BASE_BACKOFF_MS * Math.pow(2, Math.min(consecutiveFailures - 1, 4))
  return Math.min(MAX_BACKOFF_MS, exp)
}

export function detectRuntimeMode(env?: { PROD?: boolean; VITE_SOFTLAB_MODE?: string }): RuntimeMode {
  const explicit = env?.VITE_SOFTLAB_MODE?.toLowerCase()
  if (explicit === 'lite') return 'lite'
  if (explicit === 'full_local' || explicit === 'local') return 'full_local'
  if (explicit === 'production' || explicit === 'prod') return 'production'
  if (env?.PROD) return 'production'
  return 'full_local'
}

export function classifyFetchFailure(err: unknown): ServiceHealthReport['lastErrorKind'] {
  if (err && typeof err === 'object') {
    const name = (err as { name?: string }).name
    if (name === 'TimeoutError' || name === 'AbortError') return 'timeout'
  }
  return 'connection_refused'
}
