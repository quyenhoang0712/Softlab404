import { TOOL_REGISTRY } from '../shared/tools.mjs'
import { TOP_LEVEL_COMMANDS } from '../shared/commandNames.mjs'
import { ROOM_REGISTRY } from '../shared/rooms.mjs'
import { eventGroups } from '../shared/analyticsSpec.mjs'

export class HttpError extends Error {
  constructor(status, message, retryAfter) {
    super(message)
    this.status = status
    this.retryAfter = retryAfter
  }
}
export function requireValue(condition, status = 400, message = 'Invalid request', retryAfter) {
  if (!condition) throw new HttpError(status, message, retryAfter)
}
export function fields(object, keys) {
  requireValue(
    object &&
      typeof object === 'object' &&
      !Array.isArray(object) &&
      Object.keys(object).every((key) => keys.includes(key)),
  )
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const tools = TOOL_REGISTRY.map((x) => x.id)
const rooms = ROOM_REGISTRY.map((x) => x.id)
const allowed = Object.values(eventGroups).flat()
const details = {
  ...Object.fromEntries(eventGroups.room.map((name) => [name, rooms])),
  tool_opened: tools,
  tool_closed: tools,
  tool_used: tools,
  vehicle_viewer_opened: ['vehicle_vision'],
  terminal_command: TOP_LEVEL_COMMANDS,
  library_chapter_opened: [
    'pixels',
    'conv',
    'edges',
    'bbox',
    'iou',
    'nms',
    'yolo',
    'landmarks',
    'optical',
    'calibration',
    'neural',
  ],
  mobile_dock_used: [...tools, 'focus'],
  language_changed: ['vi', 'en'],
  lighting_changed: ['auto', 'day', 'night', 'morning', 'sunset', 'lamp', 'bar', 'brightness', 'warmth'],
  effect_selected: ['skeleton', 'heart', 'portal', 'cube', 'tracking'],
}
const list = (value) =>
  (value || '')
    .toLowerCase()
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)
const isUuid = (value) => typeof value === 'string' && uuid.test(value)
export function batch(body, headers, env, now = Date.now()) {
  fields(body, ['session', 'visitor', 'consent', 'events', 'context'])
  requireValue(body.consent === true && isUuid(body.session) && isUuid(body.visitor))
  requireValue(Array.isArray(body.events) && body.events.length > 0 && body.events.length <= 24)
  const events = body.events.map((e) => {
    fields(e, ['id', 'name', 'at', 'detail', 'duration'])
    requireValue(
      isUuid(e.id) &&
        allowed.includes(e.name) &&
        Number.isSafeInteger(e.at) &&
        Math.abs(now - e.at) <= 30 * 60000,
    )
    requireValue(details[e.name] ? details[e.name].includes(e.detail) : e.detail === undefined)
    requireValue(
      e.duration === undefined ||
        (['tool_closed', 'room_exited', 'transition_completed'].includes(e.name) &&
          Number.isInteger(e.duration) &&
          e.duration >= 0 &&
          e.duration <= 86400000),
    )
    return {
      id: e.id,
      name: e.name,
      occurred_at: new Date(Math.min(e.at, now)).toISOString(),
      detail: e.detail || '',
      duration_ms: e.duration ?? null,
    }
  })
  const c = body.context
  fields(c, ['referrer', 'landing', 'source', 'medium', 'campaign', 'viewport', 'language'])
  requireValue(Object.values(c).every((x) => typeof x === 'string' && x.length <= 100))
  requireValue(
    ['small', 'medium', 'large'].includes(c.viewport) &&
      ['en', 'vi', 'other'].includes(c.language) &&
      ['/', 'other'].includes(c.landing),
  )
  const known = {
    Instagram: ['instagram.com'],
    Facebook: ['facebook.com', 'fb.com'],
    TikTok: ['tiktok.com'],
    Google: ['google.com', 'google.com.vn'],
    GitHub: ['github.com'],
  }
  const ref = c.referrer || ''
  requireValue(!ref || ref === 'other' || /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(ref))
  const matched = Object.entries(known).find(([, domains]) =>
    domains.some((d) => ref === d || ref.endsWith('.' + d)),
  )
  const cleanTag = (x, extra = []) =>
    [...list(env.ANALYTICS_CAMPAIGNS), ...extra].includes(x) && /^[a-z0-9_-]{1,40}$/.test(x) ? x : ''
  const source = cleanTag(
    c.source,
    Object.keys(known).map((v) => v.toLowerCase()),
  )
  const ua = headers['user-agent'] || ''
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox|FxiOS/.test(ua)
      ? 'Firefox'
      : /Chrome|CriOS/.test(ua)
        ? 'Chrome'
        : /Safari/.test(ua)
          ? 'Safari'
          : 'Unknown'
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Unknown'
  const country =
    env.VERCEL === '1' && /^[A-Z]{2}$/.test(headers['x-vercel-ip-country'])
      ? headers['x-vercel-ip-country']
      : 'Unknown'
  return {
    events,
    session: {
      id: body.session,
      visitor_id: body.visitor,
      source:
        Object.keys(known).find((v) => v.toLowerCase() === source) ||
        matched?.[0] ||
        (ref ? 'Other websites' : 'Direct or unknown'),
      referrer:
        matched?.[1].find((d) => ref === d || ref.endsWith('.' + d)) ||
        (list(env.ANALYTICS_REFERRERS).includes(ref) ? ref : ref ? 'Other websites' : 'Unknown'),
      landing: c.landing,
      utm_source: source,
      utm_medium: cleanTag(c.medium, ['social', 'referral', 'email', 'organic', 'cpc']),
      utm_campaign: cleanTag(c.campaign),
      device: /iPad|Tablet|Android(?!.*Mobile)/i.test(ua)
        ? 'Tablet'
        : /Mobi|iPhone/i.test(ua)
          ? 'Mobile'
          : ua
            ? 'Desktop'
            : 'Unknown',
      browser,
      os,
      in_app: /Instagram/i.test(ua)
        ? 'Instagram'
        : /FBAN|FBAV/.test(ua)
          ? 'Facebook'
          : /TikTok|BytedanceWebview/i.test(ua)
            ? 'TikTok'
            : 'Unknown',
      country,
      viewport: c.viewport,
      language: c.language,
    },
  }
}
export function dateRange(search, now = Date.now()) {
  const day = 86400000,
    offset = 7 * 3600000
  const midnight = Math.floor((now + offset) / day) * day - offset
  const p = search.get('period') || '7'
  let end = midnight + day,
    start
  if (p === 'custom') {
    const parse = (name) => {
      const v = search.get(name)
      requireValue(/^\d{4}-\d{2}-\d{2}$/.test(v))
      const time = Date.parse(v + 'T00:00:00+07:00')
      requireValue(Number.isFinite(time) && new Date(time + offset).toISOString().startsWith(v))
      return time
    }
    start = parse('from')
    end = parse('to') + day
    requireValue(end > start && end <= midnight + day && end - start <= 366 * day)
  } else {
    requireValue(['today', 'yesterday', '7', '30', '90'].includes(p))
    if (p === 'yesterday') end -= day
    start = end - (Number(p) || 1) * day
  }
  return { start: new Date(start), end: new Date(end), previous: new Date(start - (end - start)) }
}
