import { useSyncExternalStore } from 'react'
import type { PublicControls, ToolSwitch } from './controlTypes'
import {
  classifyFetchFailure,
  computeBackoffDelayMs,
  detectRuntimeMode,
  type RuntimeMode,
  type ServiceHealthReport,
} from './serviceHealth'

export type PublicControlsSnapshot = {
  controls: PublicControls
  revision: number
  state: 'loading' | 'ready' | 'local' | 'lite' | 'error'
  health: ServiceHealthReport
}

const RUNTIME_MODE: RuntimeMode = detectRuntimeMode(
  typeof import.meta !== 'undefined' ? (import.meta as { env?: Record<string, unknown> }).env as { PROD?: boolean; VITE_SOFTLAB_MODE?: string } : undefined,
)

function initialHealth(): ServiceHealthReport {
  const isLite = RUNTIME_MODE === 'lite'
  return {
    mode: RUNTIME_MODE,
    frontend: 'online',
    pipMl: 'online',
    api: isLite ? 'disabled' : 'checking',
    database: isLite ? 'disabled' : 'unknown',
    supabase: isLite ? 'disabled' : 'unknown',
    analytics: isLite ? 'disabled' : 'offline',
    adminAvailable: false,
    analyticsAvailable: false,
    consecutiveFailures: 0,
    nextRetryMs: isLite ? 0 : 30_000,
    lastErrorKind: 'none',
    lastCheckedAt: 0,
  }
}

let snapshot: PublicControlsSnapshot = {
  controls: {},
  revision: -1,
  state: RUNTIME_MODE === 'lite' ? 'lite' : 'loading',
  health: initialHealth(),
}

const listeners = new Set<() => void>()
let retryTimer = 0
let sequence = 0
let inFlight = false

function emit() {
  listeners.forEach(listener => listener())
}

function scheduleNextCheck() {
  if (typeof window === 'undefined') return
  window.clearTimeout(retryTimer)
  retryTimer = 0
  if (!listeners.size || document.hidden || snapshot.health.mode === 'lite' || snapshot.state === 'local') return

  const delay = computeBackoffDelayMs(snapshot.health.consecutiveFailures)
  retryTimer = window.setTimeout(() => {
    retryTimer = 0
    if (!document.hidden && listeners.size) {
      void refreshPublicControls()
    }
  }, delay)
}

export async function refreshPublicControls(manual = false, cancel?: AbortSignal) {
  if (snapshot.health.mode === 'lite' && !manual) return
  if (inFlight && !manual) return

  const request = ++sequence
  inFlight = true
  const now = Date.now()

  const controller = new AbortController()
  const abort = () => controller.abort()
  cancel?.addEventListener('abort', abort, { once: true })
  if (cancel?.aborted) abort()
  const timeout = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), 3500)
  try {
    const response = await fetch('/api/site/config', {
      cache: 'no-store',
      credentials: 'omit',
      signal: controller.signal,
    })

    if (!response.ok) {
      // Vite proxy returns plain-text/empty 500/502/503/504 when API server is unreachable;
      // Node API returns JSON with code 'CLOUD_NOT_CONFIGURED' when Supabase Cloud is not configured yet,
      // or a JSON 503 when Cloud DB is temporarily unreachable.
      const contentType = response.headers.get('content-type') ?? ''
      const errBody = contentType.includes('application/json') ? await response.json().catch(() => null) : null
      if (errBody?.code === 'CLOUD_NOT_CONFIGURED') {
        if (request !== sequence) return
        snapshot = {
          ...snapshot,
          state: 'local',
          health: {
            ...snapshot.health,
            api: 'online',
            database: 'unconfigured',
            supabase: 'unconfigured',
            analytics: 'disabled',
            adminAvailable: false,
            analyticsAvailable: false,
            consecutiveFailures: 0,
            nextRetryMs: 0,
            lastErrorKind: 'none',
            lastCheckedAt: now,
          },
        }
        emit()
        return
      }
      const isDegraded = Boolean(errBody) && response.status >= 500 && response.status !== 502 && response.status !== 504
      const failures = snapshot.health.consecutiveFailures + 1
      if (request !== sequence) return
      snapshot = {
        ...snapshot,
        state: 'error',
        health: {
          ...snapshot.health,
          api: isDegraded ? 'degraded' : 'offline',
          database: 'offline',
          supabase: 'offline',
          analytics: 'offline',
          adminAvailable: false,
          analyticsAvailable: false,
          consecutiveFailures: failures,
          nextRetryMs: computeBackoffDelayMs(failures),
          lastErrorKind: isDegraded ? 'server_error' : 'connection_refused',
          lastCheckedAt: now,
        },
      }
      emit()
      return
    }

    const body = await response.json().catch(() => null)
    const controls = body?.controls
    const revision = body?.revision
    if (!controls || typeof controls !== 'object' || Array.isArray(controls) || !Number.isInteger(revision)) {
      const failures = snapshot.health.consecutiveFailures + 1
      if (request !== sequence) return
      snapshot = {
        ...snapshot,
        state: 'error',
        health: {
          ...snapshot.health,
          api: 'degraded',
          database: 'unknown',
          supabase: 'unknown',
          analytics: 'offline',
          adminAvailable: false,
          analyticsAvailable: false,
          consecutiveFailures: failures,
          nextRetryMs: computeBackoffDelayMs(failures),
          lastErrorKind: 'invalid_payload',
          lastCheckedAt: now,
        },
      }
      emit()
      return
    }

    if (request !== sequence) return
    const native = response.headers.get('X-Softlab-Backend') === 'native'
    const analyticsEnabled = !native || response.headers.get('X-Softlab-Analytics') !== 'off'
    snapshot = {
      state: 'ready',
      controls,
      revision,
      health: {
        ...snapshot.health,
        api: 'online',
        database: 'online',
        supabase: native ? 'disabled' : 'online',
        analytics: analyticsEnabled ? 'online' : 'disabled',
        adminAvailable: true,
        analyticsAvailable: analyticsEnabled,
        consecutiveFailures: 0,
        nextRetryMs: 30_000,
        lastErrorKind: 'none',
        lastCheckedAt: now,
      },
    }
    emit()
  } catch (err) {
    if (cancel?.aborted) return
    if (request !== sequence) return
    const errKind = classifyFetchFailure(err)
    const failures = snapshot.health.consecutiveFailures + 1
    snapshot = {
      ...snapshot,
      state: 'error',
      health: {
        ...snapshot.health,
        api: errKind === 'timeout' ? 'timeout' : 'offline',
        database: 'offline',
        supabase: 'offline',
        analytics: 'offline',
        adminAvailable: false,
        analyticsAvailable: false,
        consecutiveFailures: failures,
        nextRetryMs: computeBackoffDelayMs(failures),
        lastErrorKind: errKind,
        lastCheckedAt: now,
      },
    }
    emit()
  } finally {
    clearTimeout(timeout)
    cancel?.removeEventListener('abort', abort)
    if (request === sequence) {
      inFlight = false
      scheduleNextCheck()
    }
  }
}

function onVisibilityOrOnline() {
  if (document.hidden) {
    window.clearTimeout(retryTimer)
    retryTimer = 0
    return
  }
  // Avoid hammering when already backed off unless browser just came back online
  if (snapshot.health.consecutiveFailures === 0 || Date.now() - snapshot.health.lastCheckedAt >= snapshot.health.nextRetryMs) {
    void refreshPublicControls()
  } else {
    scheduleNextCheck()
  }
}

function onBrowserOnline() {
  if (!document.hidden && snapshot.health.mode !== 'lite') {
    void refreshPublicControls(true)
  }
}

function subscribe(listener: () => void) {
  if (!listeners.size && typeof window !== 'undefined') {
    if (snapshot.health.mode !== 'lite') {
      void refreshPublicControls()
    }
    window.addEventListener('online', onBrowserOnline)
    document.addEventListener('visibilitychange', onVisibilityOrOnline)
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (!listeners.size && typeof window !== 'undefined') {
      window.clearTimeout(retryTimer)
      retryTimer = 0
      window.removeEventListener('online', onBrowserOnline)
      document.removeEventListener('visibilitychange', onVisibilityOrOnline)
    }
  }
}

export const usePublicControls = () => useSyncExternalStore(subscribe, () => snapshot)

export function getServiceHealth(): ServiceHealthReport {
  return snapshot.health
}

export function workspaceAvailable(config: PublicControlsSnapshot) {
  // Room 01 (3D Studio, Hand Tracking & AR) runs 100% client-side with zero backend calls.
  // Only lock Room 01 if the backend explicitly sets maintenance=true or node_01=false.
  if (config.state === 'ready') {
    return !config.controls.maintenance && config.controls.node_01 !== false
  }
  return true
}

export function toolAvailable(controls: PublicControls, id: string) {
  return controls[id as ToolSwitch] !== false
}
