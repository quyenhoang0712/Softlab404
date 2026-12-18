import postgres from 'postgres'
import { readFileSync } from 'node:fs'
import { TOOL_REGISTRY } from '../shared/tools.mjs'
import { requireValue } from './validation.mjs'
let pool
const PEM_BLOCK = /-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g
/**
 * Normalise a CA bundle pasted into a hosting dashboard: literal "\n" escapes,
 * CRLF, surrounding quotes or whitespace. Returns only the PEM certificate
 * blocks, or undefined when none are present.
 */
export function normalizeCaPem(raw) {
  if (!raw) return undefined
  const text = String(raw).replaceAll('\\r', '').replaceAll('\\n', '\n').replaceAll('\r', '')
  const blocks = text.match(PEM_BLOCK)
  if (!blocks) return undefined
  return blocks
    .map(block => {
      const body = block
        .replace('-----BEGIN CERTIFICATE-----', '')
        .replace('-----END CERTIFICATE-----', '')
        .replace(/[^A-Za-z0-9+/=]/g, '')
      return `-----BEGIN CERTIFICATE-----\n${body.match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----`
    })
    .join('\n')
}
// Public Supabase root CA (not a secret), bundled so TLS verification works
// even when DATABASE_CA_PEM is missing or was pasted incorrectly.
let bundledSupabaseCa
function supabaseCa() {
  bundledSupabaseCa ??= normalizeCaPem(
    readFileSync(new URL('./certs/supabase-prod-ca-2021.crt', import.meta.url), 'utf8'),
  )
  return bundledSupabaseCa
}
export function isSupabaseHost(hostname) {
  return /(^|\.)supabase\.(com|co)$/i.test(hostname)
}
/** CA to trust for a connection: DATABASE_CA_PEM if valid, else the bundled Supabase CA for Supabase hosts. */
export function resolveCa(env, hostname) {
  return normalizeCaPem(env.DATABASE_CA_PEM) ?? (isSupabaseHost(hostname) ? supabaseCa() : undefined)
}
export function database(env) {
  requireValue(env.DATABASE_URL, 503, 'Database is not configured')
  if (!pool) {
    const { hostname } = new URL(env.DATABASE_URL)
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
    const ca = local ? undefined : resolveCa(env, hostname)
    pool = postgres(env.DATABASE_URL, {
      max: 2,
      prepare: false,
      // Supabase's transaction pooler (Supavisor) does not reliably handle several
      // pipelined statements on one client connection: send one query at a time.
      max_pipeline: local ? 100 : 0,
      connect_timeout: 5,
      idle_timeout: 20,
      ssl: local
        ? false
        : {
            rejectUnauthorized: true,
            ...(ca ? { ca } : {}),
          },
      onnotice: () => {},
    })
  }
  return pool
}
/** Drop the shared pool (e.g. after a timeout) so the next request opens fresh connections. */
export function resetDatabase() {
  const stale = pool
  pool = undefined
  stale?.end({ timeout: 0 }).catch(() => {})
}
export async function takeLimit(sql, key, limit, seconds) {
  const [row] = await sql`insert into softlab.request_limits as r(bucket,hits,expires_at)
    values(${key},1,now()+${seconds}*interval '1 second') on conflict(bucket) do update
    set hits=case when r.expires_at<=now() then 1 else r.hits+1 end,
    expires_at=case when r.expires_at<=now() then excluded.expires_at else r.expires_at end
    where r.hits<${limit} or r.expires_at<=now() returning hits`
  requireValue(row, 429, 'Too many requests. Try again later.', seconds)
}
export async function ingest(db, { session, events }, mode) {
  return db.begin(async (sql) => {
    const [settings] = await sql`select dataset from softlab.system_settings`
    requireValue(settings?.dataset === mode, 503, 'Analytics environment is not configured')
    const created =
      await sql`insert into softlab.analytics_sessions ${sql(session)} on conflict(id) do nothing returning id`
    const [current] =
      await sql`select visitor_id,last_active,section from softlab.analytics_sessions where id=${session.id} for update`
    requireValue(current.visitor_id === session.visitor_id, 400)
    const rows =
      await sql`insert into softlab.analytics_events ${sql(events.map((e) => ({ ...e, session_id: session.id })))} on conflict do nothing returning id,name,detail,occurred_at`
    if (!rows.length) {
      requireValue(!created.length, 409, 'Events already recorded')
      return
    }
    const errors = rows.filter((e) =>
      ['application_error', 'asset_load_failed', 'webgl_error', 'room_load_failed', 'camera_error'].includes(
        e.name,
      ),
    )
    if (errors.length)
      await sql`insert into softlab.application_errors ${sql(errors.map((e) => ({ event_id: e.id, category: e.name })))}`
    // Sort independent flushes before updating presence. A delayed retry must not reopen an ended session.
    const [latest] =
      await sql`select name,occurred_at from softlab.analytics_events where session_id=${session.id} order by occurred_at desc,received_at desc,id desc limit 1`
    const [place] = await sql`select name,detail from softlab.analytics_events where session_id=${session.id}
      and name in ('room_entered','room_exited','tool_opened','tool_closed') order by occurred_at desc,received_at desc,id desc limit 1`
    const toolRoom = place?.name === 'tool_closed' ? TOOL_REGISTRY.find((t) => t.id === place.detail)?.roomId : undefined
    const section =
      place?.name === 'tool_opened' || place?.name === 'room_entered'
        ? place.detail
        : place?.name === 'tool_closed'
          ? toolRoom || 'node_01'
          : 'terminal'
    await sql`update softlab.analytics_sessions set last_active=greatest(started_at,${latest.occurred_at}),last_event=${latest.name},
      ended=${latest.name === 'session_end'},section=${section} where id=${session.id}`
  })
}
