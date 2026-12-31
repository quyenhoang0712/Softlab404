import { subscribe } from '../../shared/analyticsEvents'
import { consent } from './privacy'
import type { EventName } from '../../shared/analyticsSpec'

type Packet = { id: string; name: EventName; at: number; detail?: string; duration?: number }
type Options = { enabled: boolean; campaigns: string[]; referrers: string[] }
export async function startAnalytics() {
  if (!consent() || location.pathname.startsWith('/admin')) return
  let response: Response
  try {
    response = await fetch('/api/analytics/config', {
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(3000),
    })
  } catch {
    // Backend offline / connection refused: gracefully disable remote analytics
    return
  }
  if (!response.ok) return
  const config: Options | null = await response.json().catch(() => null)
  if (!config || !config.enabled || !consent()) return
  const visitorKey = 'softlab.analytics.visitor',
    sessionKey = 'softlab.analytics.session'
  // The lock serializes first consented visits opened simultaneously in separate tabs.
  const getVisitor = () => {
    const existing = localStorage.getItem(visitorKey)
    if (existing) return existing
    const id = crypto.randomUUID()
    localStorage.setItem(visitorKey, id)
    return id
  }
  const visitor = navigator.locks ? await navigator.locks.request(visitorKey, getVisitor) : getVisitor()
  if (!consent()) return
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  const saved = sessionStorage.getItem(sessionKey)?.split('|')
  let session =
    navigation?.type === 'reload' && saved?.[0] && Date.now() - Number(saved[1]) < 1800000
      ? saved[0]
      : crypto.randomUUID()
  let domain = ''
  try {
    domain = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : ''
  } catch {
    domain = ''
  }
  const known = [
    'instagram.com',
    'facebook.com',
    'fb.com',
    'tiktok.com',
    'google.com',
    'google.com.vn',
    'github.com',
    ...config.referrers,
  ]
  const params = new URLSearchParams(location.search)
  const tag = (name: string, more: string[] = []) => {
    const value = (params.get('utm_' + name) || '').toLowerCase()
    return [...config.campaigns, ...more].includes(value) ? value : ''
  }
  const context = {
    referrer:
      domain === location.hostname
        ? ''
        : known.find((d) => domain === d || domain.endsWith('.' + d)) || (domain ? 'other' : ''),
    landing: location.pathname === '/' ? '/' : 'other',
    source: tag('source', ['instagram', 'facebook', 'tiktok', 'google', 'github']),
    medium: tag('medium', ['organic', 'social', 'cpc', 'email', 'referral']),
    campaign: tag('campaign'),
    viewport: innerWidth < 700 ? 'small' : innerWidth < 1200 ? 'medium' : 'large',
    language: ['en', 'vi'].includes(navigator.language.slice(0, 2))
      ? navigator.language.slice(0, 2)
      : 'other',
  }
  let queue: Packet[] = [],
    inFlight = false,
    consecutiveFlushFailures = 0,
    nextFlushAllowedAt = 0,
    timer = 0,
    flushTimer = 0,
    stopped = false,
    last = Date.now(),
    lastAt = 0,
    tool = '',
    room = '',
    ready = false
  let roomAt = 0,
    toolAt = 0
  const listeners = new AbortController()
  const on = { signal: listeners.signal }
  const network = new AbortController()
  function stop(enteringAdmin = false) {
    if (stopped) return
    if (enteringAdmin && consent()) {
      add('session_end')
      while (queue.length && !stopped) void flush(true)
    } else {
      network.abort()
    }
    stopped = true
    queue = []
    subscribe()
    window.clearInterval(timer)
    window.clearTimeout(flushTimer)
    listeners.abort()
    sessionStorage.removeItem(sessionKey)
    if (!consent()) localStorage.removeItem(visitorKey)
  }
  async function flush(leaving = false) {
    if (stopped || !consent()) {
      stop()
      return
    }
    if (!queue.length || (inFlight && !leaving)) return
    if (!leaving && Date.now() < nextFlushAllowedAt) return
    const items = queue.splice(0, 24),
      id = session
    if (!leaving) inFlight = true
    try {
      const result = await fetch('/api/analytics/ingest', {
        method: 'POST',
        referrerPolicy: 'no-referrer',
        credentials: 'same-origin',
        keepalive: true,
        signal: leaving ? network.signal : AbortSignal.any([network.signal, AbortSignal.timeout(4000)]),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consent: true, visitor, session: id, context, events: items }),
      })
      if (!result.ok && (result.status >= 500 || result.status === 429)) throw Error()
      consecutiveFlushFailures = 0
      nextFlushAllowedAt = 0
    } catch {
      consecutiveFlushFailures += 1
      nextFlushAllowedAt = Date.now() + Math.min(120_000, 10_000 * Math.pow(2, Math.min(consecutiveFlushFailures - 1, 3)))
      if (!stopped && id === session)
        queue = [...items.filter((e) => Date.now() - e.at < 1200000), ...queue].slice(-96)
    } finally {
      if (!leaving) inFlight = false
    }
  }
  function add(name: EventName, detail?: string, duration?: number) {
    if (stopped || !consent()) {
      stop()
      return
    }
    const now = Date.now()
    if (now - last >= 1800000) {
      queue = []
      session = crypto.randomUUID()
      last = now
      ready = false
      add('session_start')
      add('page_view')
      if (room) add('room_entered', room)
    }
    if (name === 'terminal_ready') {
      if (ready) return
      ready = true
    }
    if (name === 'tool_opened') {
      tool = detail || ''
      toolAt = now
    }
    if (name === 'tool_closed') tool = ''
    if (name === 'room_entered') {
      room = detail || ''
      roomAt = now
    }
    if (name === 'room_exited') {
      room = ''
      tool = ''
    }
    last = now
    sessionStorage.setItem(sessionKey, session + '|' + now)
    // Monotonic activity order even when multiple milestones share one browser tick.
    lastAt = Math.max(now, lastAt + 1)
    queue.push({
      id: crypto.randomUUID(),
      at: lastAt,
      name,
      ...(detail ? { detail } : {}),
      ...(duration === undefined ? {} : { duration: Math.min(86400000, Math.max(0, Math.round(duration))) }),
    })
    if (queue.length > 96) queue.shift()
    if (queue.length >= 12) {
      window.clearTimeout(flushTimer)
      flushTimer = 0
      void flush()
    } else if (!flushTimer && name !== 'session_end') {
      flushTimer = window.setTimeout(() => {
        flushTimer = 0
        void flush()
      }, 1200)
    }
  }
  function watch() {
    window.clearInterval(timer)
    if (document.hidden) {
      void flush(true)
      return
    }
    timer = window.setInterval(() => {
      add('heartbeat')
      void flush()
    }, 45000)
  }
  add('session_start')
  add('page_view')
  subscribe(add)
  void flush()
  watch()
  document.addEventListener('visibilitychange', watch, on)
  window.addEventListener(
    'pagehide',
    (e) => {
      if (!e.persisted) {
        if (tool) add('tool_closed', tool, Date.now() - toolAt)
        if (room) add('room_exited', room, Date.now() - roomAt)
      }
      add('session_end')
      window.clearTimeout(flushTimer)
      flushTimer = 0
      while (queue.length && !stopped) void flush(true)
      window.clearInterval(timer)
    },
    on,
  )
  window.addEventListener(
    'pageshow',
    (e) => {
      if (e.persisted) {
        add('page_view')
        watch()
      }
    },
    on,
  )
  window.addEventListener(
    'error',
    (e) => {
      if (
        e.target instanceof HTMLImageElement ||
        e.target instanceof HTMLScriptElement ||
        e.target instanceof HTMLLinkElement
      )
        add('asset_load_failed')
      else if (e instanceof ErrorEvent) add('application_error')
    },
    { ...on, capture: true },
  )
  window.addEventListener('unhandledrejection', () => add('application_error'), on)
  document.addEventListener('webglcontextlost', () => add('webgl_error'), { ...on, capture: true })
  document.addEventListener(
    'click',
    (e) => {
      const target = e.target
      if (
        tool &&
        target instanceof Element &&
        target.closest(
          '.ws-body button,.ws-body select,.ws-body input,.studio-tab-body button,.studio-tab-body select,.studio-tab-body input,.studio-tablist button',
        )
      )
        add('tool_used', tool)
    },
    on,
  )
  document.addEventListener(
    'submit',
    (e) => {
      const target = e.target
      if (tool && target instanceof Element && target.closest('.ws-body form,.studio-tab-body form'))
        add('tool_used', tool)
    },
    on,
  )
  return stop
}
