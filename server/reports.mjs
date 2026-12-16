import { ROOM_REGISTRY } from '../shared/rooms.mjs'
import { TOOL_REGISTRY } from '../shared/tools.mjs'
import { requireValue } from './validation.mjs'

const number = (n) => Number(n || 0)
const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : 0)
async function metrics(sql, start, end) {
  const [row] = await sql`with cohort as (
    select * from softlab.analytics_sessions where started_at>=${start} and started_at<${end}
  ), first_visit as (
    select visitor_id,min(started_at) first_seen from softlab.analytics_sessions
    where visitor_id in (select visitor_id from cohort) group by visitor_id
  ), activity as (
    select count(*) filter(where name='page_view') views,
      count(distinct e.session_id) filter(where name='room_entered' and c.id is not null) entries,
      count(distinct e.session_id) filter(where name in ('application_error','asset_load_failed','webgl_error','room_load_failed','camera_error') and c.id is not null) errors
    from softlab.analytics_events e left join cohort c on c.id=e.session_id where occurred_at>=${start} and occurred_at<${end}
  )
  select count(*)::int sessions,count(distinct visitor_id)::int visitors,
    count(distinct visitor_id) filter(where first_seen<${start})::int as "returning",
    coalesce(round(avg(extract(epoch from least(last_active,${end})-started_at))),0)::int seconds,
    (select views from activity)::int views,(select entries from activity)::int entries,(select errors from activity)::int errors
  from cohort join first_visit using(visitor_id)`
  return {
    visitors: row.visitors,
    sessions: row.sessions,
    views: row.views,
    seconds: row.seconds,
    newVisitors: row.visitors - row.returning,
    returning: row.returning,
    entryRate: pct(row.entries, row.sessions),
    errorRate: pct(row.errors, row.sessions),
  }
}
async function traffic(sql, start, end) {
  return sql`with days as (select generate_series((${start}::timestamptz at time zone 'Asia/Ho_Chi_Minh')::date,
      ((${end}::timestamptz at time zone 'Asia/Ho_Chi_Minh')::date-1),interval '1 day')::date as day),
    s as (select (started_at at time zone 'Asia/Ho_Chi_Minh')::date as day,count(*) sessions,count(distinct visitor_id) visitors
      from softlab.analytics_sessions where started_at>=${start} and started_at<${end} group by 1),
    e as (select (occurred_at at time zone 'Asia/Ho_Chi_Minh')::date as day,count(*) filter(where name='page_view') views,
      count(*) filter(where name in ('application_error','asset_load_failed','webgl_error','room_load_failed','camera_error')) errors
      from softlab.analytics_events where occurred_at>=${start} and occurred_at<${end} group by 1)
    select to_char(d.day,'YYYY-MM-DD') as day,coalesce(s.sessions,r.sessions,0)::int sessions,coalesce(s.visitors,r.visitors,0)::int visitors,
      coalesce(e.views,r.views,0)::int views,coalesce(e.errors,r.errors,0)::int errors from days d
    left join s using(day) left join e using(day) left join softlab.analytics_daily_rollups r using(day) order by d.day`
}
function distribution(sql, range, key) {
  return sql`select ${sql(key)} as category,count(*)::int sessions,count(distinct visitor_id)::int visitors
    from softlab.analytics_sessions where started_at>=${range.start} and started_at<${range.end}
    group by 1 order by 2 desc,1 limit 100`
}
async function funnel(sql, { start, end }) {
  // Each successive event must follow the previous stage in the same session.
  const stages = [
    'page_view',
    'terminal_ready',
    'room_enter_requested',
    'room_entered',
    'tool_opened',
    'tool_used',
  ]
  const rows = await sql`with recursive steps as (
    select s.id,s.device,0 stage,s.started_at-interval '30 minutes' stamp from softlab.analytics_sessions s
    where started_at>=${start} and started_at<${end}
    union all
    select p.id,p.device,p.stage+1,n.stamp from steps p cross join lateral (
      select min(occurred_at) stamp from softlab.analytics_events where session_id=p.id and occurred_at>=p.stamp
      and occurred_at<${end} and name=(${sql.array(stages)}::text[])[p.stage+1]
    ) n where p.stage<6 and n.stamp is not null)
    select stage,device,count(*)::int n from steps where stage>0 group by 1,2`
  return ['All', 'Desktop', 'Mobile'].flatMap((device) => {
    let previous = 0,
      first = 0
    return stages.map((stage, i) => {
      const n = rows
        .filter((r) => r.stage === i + 1 && (device === 'All' || r.device === device))
        .reduce((v, r) => v + r.n, 0)
      if (!i) first = n
      const row = {
        device,
        stage,
        sessions: n,
        conversion_pct: pct(n, first),
        drop_off_pct: i && previous ? pct(previous - n, previous) : 0,
      }
      previous = n
      return row
    })
  })
}
export async function report(sql, page, range) {
  const { start, end, previous } = range
  const events = sql`occurred_at>=${start} and occurred_at<${end}`
  const grouped = async (
    names,
  ) => sql`select name as event,detail as category,count(*)::int events,count(distinct session_id)::int sessions
    from softlab.analytics_events where ${events} and name in ${sql(names)} group by 1,2 order by 3 desc,1,2`
  const counts = async (
    names,
  ) => sql`select detail,name,count(*)::int n,round(avg(duration_ms)/1000,1) seconds
    from softlab.analytics_events where ${events} and name in ${sql(names)} group by 1,2`
  const active = sql`not ended and last_active>=now()-interval '120 seconds'`
  switch (page) {
    case 'overview': {
      const [current, prior, daily, sources, devices, countries, tools, [live]] = await Promise.all([
        metrics(sql, start, end),
        metrics(sql, previous, start),
        traffic(sql, start, end),
        ...['source', 'device', 'country'].map((k) => distribution(sql, range, k)),
        grouped(['tool_opened']),
        sql`select count(distinct visitor_id)::int n from softlab.analytics_sessions where ${active}`,
      ])
      return {
        current,
        previous: prior,
        active: live.n,
        tables: { daily, sources, devices, countries, tools },
      }
    }
    case 'live':
      return {
        tables: {
          activity: await sql`select left(id::text,8) session,country,device,browser,section,last_event,
      started_at,last_active from softlab.analytics_sessions where ${active} order by last_active desc limit 100`,
          recent_events: await sql`select occurred_at,left(session_id::text,8) as session,name as event,detail as category
            from softlab.analytics_events where occurred_at >= now()-interval '10 minutes' and name <> 'heartbeat'
            order by occurred_at desc,id desc limit 50`,
        },
      }
    case 'visitors':
      return {
        tables: {
          visitors: await sql`select left(s.visitor_id::text,8) visitor,
      count(*)::int sessions,
      count(*) filter(where exists (select 1 from softlab.analytics_events e where e.session_id=s.id and e.name='room_entered'))::int entries,
      (array_agg(s.source order by s.started_at desc))[1] source,
      (array_agg(s.device order by s.started_at desc))[1] device,
      (array_agg(s.country order by s.started_at desc))[1] country,
      min(s.started_at) first_in_period,
      max(s.last_active) last_active
      from softlab.analytics_sessions s where s.started_at>=${start} and s.started_at<${end}
      group by s.visitor_id order by last_active desc limit 200`,
        },
      }
    case 'sources':
      return {
        tables: {
          sources: await distribution(sql, range, 'source'),
          referrers: await distribution(sql, range, 'referrer'),
          landing: await distribution(sql, range, 'landing'),
          campaigns: await sql`select utm_source,utm_medium,utm_campaign,count(*)::int sessions
      from softlab.analytics_sessions where started_at>=${start} and started_at<${end} and (utm_source<>'' or utm_medium<>'' or utm_campaign<>'') group by 1,2,3 order by 4 desc limit 100`,
        },
      }
    case 'geography':
      return { tables: { countries: await distribution(sql, range, 'country') } }
    case 'devices':
      return {
        tables: Object.fromEntries(
          await Promise.all(
            ['device', 'os', 'browser', 'in_app', 'viewport', 'language'].map(async (k) => [
              k,
              await distribution(sql, range, k),
            ]),
          ),
        ),
      }
    case 'rooms': {
      const [{ controls }] = await sql`select controls from softlab.system_settings where singleton`
      const rows = await counts([
        'room_enter_requested',
        'room_entered',
        'transition_failed',
        'transition_skipped',
        'transition_completed',
        'room_exited',
      ])
      return {
        tables: {
          rooms: ROOM_REGISTRY.map((room) => {
            const item = (name) => rows.find((r) => r.detail === room.id && r.name === name)
            const requests = number(item('room_enter_requested')?.n)
            return {
              room: room.slug,
              status: controls.maintenance || controls[room.id] === false ? 'offline' : room.status,
              requests,
              entries: number(item('room_entered')?.n),
              failures: number(item('transition_failed')?.n),
              failure_pct: pct(number(item('transition_failed')?.n), requests),
              skip_pct: pct(number(item('transition_skipped')?.n), requests),
              avg_load_s: item('transition_completed')?.seconds ?? null,
              avg_stay_s: item('room_exited')?.seconds ?? null,
            }
          }),
        },
      }
    }
    case 'tools': {
      const rows = await counts(['tool_opened', 'tool_used', 'tool_closed'])
      const camera = await grouped([
        'camera_permission_denied',
        'camera_permission_granted',
        'camera_error',
        'camera_started',
        'camera_stopped',
      ])
      const granted = camera.find((e) => e.event === 'camera_permission_granted')?.events || 0,
        denied = camera.find((e) => e.event === 'camera_permission_denied')?.events || 0
      return {
        tables: {
          tools: TOOL_REGISTRY.map((tool) => {
            const item = (name) => rows.find((r) => r.detail === tool.id && r.name === name)
            return {
              tool: tool.title.en,
              opens: number(item('tool_opened')?.n),
              uses: number(item('tool_used')?.n),
              avg_duration_s: item('tool_closed')?.seconds ?? null,
            }
          }),
          chapters: await grouped(['library_chapter_opened']),
          camera,
          permission: [
            {
              granted,
              denied,
              grant_pct: pct(granted, granted + denied),
              denied_pct: pct(denied, granted + denied),
            },
          ],
          dock: await grouped(['mobile_dock_used']),
        },
      }
    }
    case 'terminal':
      return {
        tables: {
          commands: await grouped([
            'terminal_ready',
            'terminal_command',
            'command_not_found',
            'room_selector_open',
          ]),
        },
      }
    case 'journey':
      return {
        tables: {
          funnel: await funnel(sql, range),
          transitions: await grouped(['transition_started', 'transition_failed', 'transition_skipped']),
        },
      }
    case 'errors':
      return {
        tables: {
          errors:
            await sql`select a.category,count(*)::int events,count(distinct e.session_id)::int sessions,max(a.received_at) last_seen
      from softlab.application_errors a join softlab.analytics_events e on e.id=a.event_id where ${events} group by 1 order by 2 desc`,
        },
      }
    case 'settings':
      return { tables: { settings: await sql`select dataset,retention_days from softlab.system_settings` } }
    case 'security': {
      const [audit, [sessions]] = await Promise.all([
        sql`select coalesce(left(user_id::text,8),'—') actor,action,created_at from softlab.admin_audit_logs
      where created_at>=${start} and created_at<${end} order by created_at desc limit 100`,
        sql`select count(*)::int active_sessions from softlab.admin_sessions where expires_at>now()`,
      ])
      return {
        active: sessions?.active_sessions ?? 0,
        tables: { audit },
      }
    }
    default:
      requireValue(false, 404, 'Unknown report')
  }
}
export function csv(rows, columns) {
  const escape = (value) => {
    let s = value instanceof Date ? value.toISOString() : String(value ?? '')
    if (/^[=+@\-\t\r]/.test(s)) s = "'" + s
    return '"' + s.replaceAll('"', '""') + '"'
  }
  return [columns, ...rows.map((row) => columns.map((k) => row[k]))]
    .map((row) => row.map(escape).join(','))
    .join('\r\n')
}
