import { readControls, updateControls } from './controls.mjs'
import { listGuestbook, moderate, readGuestbook, sign, signature } from './guestbook.mjs'
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { database, ingest, resetDatabase, takeLimit } from './store.mjs'
import { batch, dateRange, fields, HttpError, requireValue } from './validation.mjs'
import { report, csv } from './reports.mjs'

const exportsByPage = {
  overview: ['daily', ['day', 'sessions', 'visitors', 'views', 'errors']],
  visitors: ['visitors', ['visitor', 'sessions', 'entries', 'source', 'device', 'country', 'first_in_period', 'last_active']],
  sources: ['sources', ['category', 'sessions', 'visitors']],
  geography: ['countries', ['category', 'sessions', 'visitors']],
  devices: ['device', ['category', 'sessions', 'visitors']],
  rooms: [
    'rooms',
    [
      'room',
      'status',
      'requests',
      'entries',
      'failures',
      'failure_pct',
      'skip_pct',
      'avg_load_s',
      'avg_stay_s',
    ],
  ],
  tools: ['tools', ['tool', 'opens', 'uses', 'avg_duration_s']],
  terminal: ['commands', ['event', 'category', 'events', 'sessions']],
  journey: ['funnel', ['device', 'stage', 'sessions', 'conversion_pct', 'drop_off_pct']],
  errors: ['errors', ['category', 'events', 'sessions', 'last_seen']],
  security: ['audit', ['actor', 'action', 'created_at']],
}
const digest = (text) => createHash('sha256').update(text).digest('hex')
async function body(req, max) {
  requireValue(req.headers['content-type']?.split(';')[0] === 'application/json', 415)
  requireValue(!(Number(req.headers['content-length']) > max), 413)
  let value = req.body
  if (value === undefined) {
    const chunks = []
    let bytes = 0
    for await (const chunk of req) {
      bytes += Buffer.byteLength(chunk)
      requireValue(bytes <= max, 413)
      chunks.push(Buffer.from(chunk))
    }
    value = Buffer.concat(chunks).toString()
  }
  requireValue(Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value)) <= max, 413)
  try {
    return typeof value === 'string' ? JSON.parse(value) : value
  } catch {
    throw new HttpError(400, 'Invalid JSON')
  }
}
async function cloudPassword(env, local, email, password) {
  requireValue(
    env.SUPABASE_PUBLISHABLE_KEY &&
      env.SUPABASE_URL &&
      (env.SUPABASE_URL.startsWith('https://') || local),
    503,
    'Authentication is not configured',
  )
  const auth = await fetch(env.SUPABASE_URL + '/auth/v1/token?grant_type=password', {
    method: 'POST',
    redirect: 'error',
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    signal: AbortSignal.timeout(8000),
  })
  if (!auth.ok && auth.status >= 500) throw new HttpError(503, 'Authentication unavailable')
  if (auth.status === 429) throw new HttpError(429, 'Too many requests. Try again later.')
  return auth.ok ? (await auth.json()).user : null
}

/** Log a server-side failure: path, reason/code and a redacted message only (never env, headers or URLs). */
export function logServerError(req, e) {
  console.error('[softlab] API error', {
    path: String(req?.url || '').split('?')[0],
    code: e?.code ?? (e instanceof HttpError ? `HTTP_${e.status}` : null),
    message: String(e?.message ?? e)
      .replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted-url]')
      .replace(/https?:\/\/\S+/gi, '[redacted-url]')
      .slice(0, 300),
  })
}
export const REQUEST_DEADLINE_MS = 9000
export function createHandler(env = process.env, { sql: localDb, verifyPassword, deadlineMs = REQUEST_DEADLINE_MS } = {}) {
  const run = createRun(env, localDb, verifyPassword)
  // Never leave a request pending: answer 504 if the work outlives the deadline.
  return async function handle(req, res) {
    let timer
    const deadline = new Promise((resolve) => {
      timer = setTimeout(() => resolve('timeout'), deadlineMs)
    })
    try {
      const outcome = await Promise.race([run(req, res), deadline])
      if (outcome === 'timeout' && !res.writableEnded) {
        logServerError(req, { code: 'REQUEST_TIMEOUT', message: `No response within ${deadlineMs} ms` })
        if (!localDb) resetDatabase()
        res.statusCode = 504
        res.end(JSON.stringify({ error: 'Service timed out. Please retry.' }))
      }
    } finally {
      clearTimeout(timer)
    }
  }
}
function createRun(env, localDb, verifyPassword) {
  return async function run(req, res) {
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    const send = (status, data) => {
      if (res.writableEnded) return
      res.statusCode = status
      res.end(data === undefined ? undefined : JSON.stringify(data))
    }
    try {
      const url = new URL(req.url, 'http://localhost'),
        path = url.pathname
      const local = !env.VERCEL && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(env.APP_ORIGIN || '')
      const cookieName = local ? 'softlab_admin' : '__Host-softlab_admin'
      const token = (req.headers.cookie || '')
        .split(';')
        .map((s) => s.trim())
        .find((s) => s.startsWith(cookieName + '='))
        ?.slice(cookieName.length + 1)
      const setCookie = (value, age) =>
        res.setHeader(
          'Set-Cookie',
          cookieName +
            '=' +
            value +
            '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
            age +
            (local ? '' : '; Secure'),
        )
      const method = (m) => requireValue(req.method === m, 405, 'Method not allowed')
      const origin = () =>
        requireValue(!!env.APP_ORIGIN && req.headers.origin === env.APP_ORIGIN, 403, 'Origin rejected')
      const limiter = async (sql, group, value, max, secs) => {
        requireValue(env.RATE_LIMIT_SECRET?.length >= 32, 503, 'Rate limiting is not configured')
        const key = createHmac('sha256', env.RATE_LIMIT_SECRET)
          .update(group + '|' + value)
          .digest('hex')
        await takeLimit(sql, key, max, secs)
      }
      const ip =
        env.VERCEL === '1'
          ? (
              req.headers['x-vercel-forwarded-for'] ||
              req.headers['x-real-ip'] ||
              req.headers['x-forwarded-for'] ||
              'unknown'
            )
              .split(',')[0]
              .trim()
          : req.socket.remoteAddress || 'local'
      const mode =
        env.VERCEL_ENV === 'production'
          ? env.ANALYTICS_MODE === 'production'
            ? 'production'
            : 'off'
          : env.ANALYTICS_MODE === 'test'
            ? 'test'
            : 'off'
      if (path === '/api/site/config') {
        method('GET')
        if (!localDb && !env.DATABASE_URL) {
          logServerError(req, { code: 'CLOUD_NOT_CONFIGURED', message: 'DATABASE_URL is not set' })
          return send(503, { error: 'Database is not configured', code: 'CLOUD_NOT_CONFIGURED' })
        }
        return send(200, await readControls(localDb ?? database(env), true))
      }
      if (path === '/api/analytics/config') {
        method('GET')
        const codes = (k) =>
          (env[k] || '')
            .toLowerCase()
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        return send(200, {
          enabled: mode !== 'off' && !token && req.headers['sec-gpc'] !== '1' && req.headers.dnt !== '1',
          campaigns: codes('ANALYTICS_CAMPAIGNS'),
          referrers: codes('ANALYTICS_REFERRERS'),
        })
      }
      if (path === '/api/analytics/ingest') {
        method('POST')
        origin()
        if (mode === 'off' || token || req.headers['sec-gpc'] === '1' || req.headers.dnt === '1')
          return send(204)
        const input = batch(await body(req, 16384), req.headers, env)
        const sql = localDb ?? database(env)
        await limiter(sql, 'ingest', ip, 90, 60)
        await ingest(sql, input, mode)
        return send(204)
      }
      if (path === '/api/guestbook') {
        if (req.method === 'GET') return send(200, await readGuestbook(localDb ?? database(env)))
        method('POST')
        origin()
        const entry = signature(await body(req, 2048))
        const sql = localDb ?? database(env)
        await limiter(sql, 'guestbook', ip, 3, 600)
        await limiter(sql, 'guestbook-day', ip, 10, 86400)
        return send(201, await sign(sql, entry))
      }
      requireValue(path.startsWith('/api/admin/'), 404, 'Unknown endpoint')
      if (path === '/api/admin/login') {
        method('POST')
        origin()
        const input = await body(req, 2048)
        fields(input, ['email', 'password'])
        requireValue(
          typeof input.email === 'string' &&
            input.email.length <= 254 &&
            typeof input.password === 'string' &&
            input.password.length <= 512,
        )
        const sql = localDb ?? database(env),
          email = input.email.trim().toLowerCase()
        await limiter(sql, 'login-ip', ip, 8, 600)
        await limiter(sql, 'login-account', email, 12, 600)
        const user = verifyPassword ? await verifyPassword(sql, email, input.password) : await cloudPassword(env, local, email, input.password)
        const [admin] = user?.id
          ? await sql`select user_id from softlab.admin_users where user_id=${user.id}`
          : []
        if (!admin) {
          await sql`insert into softlab.admin_audit_logs(action) values('login_denied')`
          throw new HttpError(401, 'Sign-in unsuccessful')
        }
        const session = randomBytes(32).toString('hex')
        await sql.begin(async (tx) => {
          await tx`insert into softlab.admin_sessions(digest,user_id,expires_at) values(${digest(session)},${admin.user_id},now()+interval '1 hour')`
          await tx`insert into softlab.admin_audit_logs(user_id,action) values(${admin.user_id},'login')`
        })
        setCookie(session, 3600)
        return send(200, { authenticated: true })
      }
      requireValue(token && /^[a-f0-9]{64}$/.test(token), 401, 'Sign in required')
      const sql = localDb ?? database(env),
        key = digest(token)
      const [admin] =
        await sql`select user_id,expires_at from softlab.admin_sessions join softlab.admin_users using(user_id)
        where digest=${key} and expires_at>now()`
      requireValue(admin, 401, 'Session expired')
      if (path === '/api/admin/session') {
        method('GET')
        return send(200, { expires: admin.expires_at, mode })
      }
      if (path === '/api/admin/logout') {
        method('POST')
        origin()
        let scope = 'current'
        if (req.headers['content-type']?.split(';')[0] === 'application/json') {
          const input = await body(req, 128)
          fields(input, ['scope'])
          requireValue(input.scope === undefined || ['current', 'others'].includes(input.scope))
          if (input.scope) scope = input.scope
        }
        if (scope === 'others') {
          await sql.begin(async (tx) => {
            await tx`delete from softlab.admin_sessions where user_id=${admin.user_id} and digest<>${key}`
            await tx`insert into softlab.admin_audit_logs(user_id,action) values(${admin.user_id},'sessions_revoked')`
          })
          return send(204)
        }
        await sql.begin(async (tx) => {
          await tx`delete from softlab.admin_sessions where digest=${key}`
          await tx`insert into softlab.admin_audit_logs(user_id,action) values(${admin.user_id},'logout')`
        })
        setCookie('', 0)
        return send(204)
      }
      if (path === '/api/admin/control') {
        if (req.method === 'GET') return send(200, await readControls(sql))
        method('POST')
        origin()
        return send(200, await updateControls(sql, admin.user_id, await body(req, 32768)))
      }
      if (path === '/api/admin/guestbook') {
        if (req.method === 'GET') return send(200, await listGuestbook(sql))
        method('POST')
        origin()
        await moderate(sql, admin.user_id, await body(req, 256))
        return send(204)
      }
      if (path === '/api/admin/settings') {
        method('POST')
        origin()
        const settings = await body(req, 128)
        fields(settings, ['retention'])
        requireValue(
          Number.isInteger(settings.retention) && settings.retention >= 7 && settings.retention <= 365,
        )
        await sql.begin(async (tx) => {
          await tx`update softlab.system_settings set retention_days=${settings.retention} where singleton`
          await tx`insert into softlab.admin_audit_logs(user_id,action) values(${admin.user_id},'retention_updated')`
        })
        return send(204)
      }
      requireValue(['/api/admin/report', '/api/admin/export'].includes(path), 404, 'Unknown endpoint')
      method('GET')
      const page = url.searchParams.get('page') || 'overview',
        range = dateRange(url.searchParams)
      if (path.endsWith('/export')) requireValue(Object.hasOwn(exportsByPage, page))
      const data = await report(sql, page, range)
      if (path.endsWith('/export')) {
        const [table, cols] = exportsByPage[page]
        await sql`insert into softlab.admin_audit_logs(user_id,action) values(${admin.user_id},${'export_' + page})`
        if (res.writableEnded) return
        res.setHeader('Content-Type', 'text/csv; charset=utf-8')
        res.setHeader('Content-Disposition', 'attachment; filename="softlab-' + page + '.csv"')
        return res.end(csv(data.tables[table], cols))
      }
      const [settings] = await sql`select retention_days from softlab.system_settings`
      const cutoff = new Date()
      cutoff.setTime(
        Math.floor((+cutoff + 7 * 3600000) / 86400000) * 86400000 -
          7 * 3600000 -
          settings.retention_days * 86400000,
      )
      return send(200, {
        ...data,
        range,
        retention: settings.retention_days,
        comparisonAvailable: range.previous >= cutoff,
      })
    } catch (e) {
      if (!(e instanceof HttpError) || e.status >= 500) logServerError(req, e)
      if (e.status === 429) res.setHeader('Retry-After', String(e.retryAfter || 600))
      send(e instanceof HttpError ? e.status : 503, {
        error: e instanceof HttpError ? e.message : 'Service temporarily unavailable',
      })
    }
  }
}
