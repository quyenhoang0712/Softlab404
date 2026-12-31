begin;
create schema softlab;
revoke all on schema softlab from public;
create role softlab_backend nologin;
grant usage on schema softlab to softlab_backend;

create table softlab.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table softlab.admin_sessions (
  digest text primary key, user_id uuid not null references softlab.admin_users on delete cascade,
  expires_at timestamptz not null
);
create index on softlab.admin_sessions(user_id);
create table softlab.admin_audit_logs (
  id bigint generated always as identity primary key, user_id uuid,
  action text not null, created_at timestamptz not null default now()
);
create index on softlab.admin_audit_logs(created_at desc);
create table softlab.system_settings (
  singleton boolean primary key default true check(singleton),
  dataset text not null default 'off' check(dataset in ('off','test','production')),
  retention_days int not null default 90 check(retention_days between 7 and 365)
);
insert into softlab.system_settings default values;
create table softlab.request_limits (
  bucket text primary key, hits int not null, expires_at timestamptz not null
);
create index on softlab.request_limits(expires_at);
create table softlab.analytics_sessions (
  id uuid primary key, visitor_id uuid not null, started_at timestamptz not null default now(),
  last_active timestamptz not null default now(), last_event text not null default 'session_start',
  section text not null default 'terminal', ended boolean not null default false,
  source text not null, referrer text not null, landing text not null,
  utm_source text not null, utm_medium text not null, utm_campaign text not null,
  device text not null, browser text not null, os text not null, in_app text not null,
  viewport text not null, language text not null, country text not null
);
create index on softlab.analytics_sessions(started_at);
create index on softlab.analytics_sessions(visitor_id,started_at);
create index on softlab.analytics_sessions(last_active desc) where not ended;
create table softlab.analytics_events (
  id uuid primary key, session_id uuid not null references softlab.analytics_sessions on delete cascade,
  name text not null, detail text not null default '', duration_ms int,
  occurred_at timestamptz not null, received_at timestamptz not null default now()
);
create index on softlab.analytics_events(session_id, occurred_at);
create index on softlab.analytics_events(occurred_at,name);
create unique index on softlab.analytics_events(session_id) where name='session_start';
create table softlab.application_errors (
  event_id uuid primary key references softlab.analytics_events on delete cascade,
  category text not null, received_at timestamptz not null default now()
);
create index on softlab.application_errors(received_at,category);
create table softlab.analytics_daily_rollups (
  day date primary key, sessions bigint not null, visitors bigint not null, views bigint not null, errors bigint not null
);
do $$
declare t text;
begin
  foreach t in array array['admin_users','admin_sessions','admin_audit_logs','system_settings','request_limits',
    'analytics_sessions','analytics_events','application_errors','analytics_daily_rollups'] loop
    execute format('alter table softlab.%I enable row level security',t);
    execute format('create policy backend on softlab.%I to softlab_backend using (true) with check (true)',t);
  end loop;
end $$;
grant select on all tables in schema softlab to softlab_backend;
grant insert,update on softlab.analytics_sessions,softlab.request_limits to softlab_backend;
grant insert on softlab.analytics_events,softlab.application_errors,softlab.admin_sessions,softlab.admin_audit_logs to softlab_backend;
grant delete on softlab.admin_sessions to softlab_backend;
grant update(retention_days) on softlab.system_settings to softlab_backend;
grant usage on all sequences in schema softlab to softlab_backend;

-- Schedule as database owner. Finish daily totals before expiring any raw records.
create function softlab.maintain() returns void language plpgsql security invoker
set search_path = pg_catalog, softlab as $$
declare cutoff date := (now() at time zone 'Asia/Ho_Chi_Minh')::date - (select retention_days from system_settings);
begin
  perform pg_advisory_xact_lock(28311991);
  insert into analytics_daily_rollups
  with days as (
    select (started_at at time zone 'Asia/Ho_Chi_Minh')::date as day, count(*) sessions,
      count(distinct visitor_id) visitors from analytics_sessions group by 1
  ), events as (
    select (occurred_at at time zone 'Asia/Ho_Chi_Minh')::date as day,
      count(*) filter(where name='page_view') views,
      count(*) filter(where name in ('application_error','asset_load_failed','room_load_failed','webgl_error','camera_error')) errors
    from analytics_events group by 1
  )
  select day,coalesce(sessions,0),coalesce(visitors,0),coalesce(views,0),coalesce(errors,0)
  from days full join events using(day)
  where day < (now() at time zone 'Asia/Ho_Chi_Minh')::date
  on conflict(day) do update set sessions=excluded.sessions,visitors=excluded.visitors,views=excluded.views,errors=excluded.errors
    where excluded.day>=cutoff;
  delete from analytics_events where occurred_at < cutoff::timestamp at time zone 'Asia/Ho_Chi_Minh';
  delete from analytics_sessions where last_active < cutoff::timestamp at time zone 'Asia/Ho_Chi_Minh';
  delete from request_limits where expires_at < now();
  delete from admin_sessions where expires_at <= now();
  delete from admin_audit_logs where created_at < now()-interval '1 year';
  delete from analytics_daily_rollups where day < current_date - 730;
end $$;
revoke all on function softlab.maintain() from public;
do $$
begin
  if exists (select 1 from pg_extension where extname='pg_cron') then
    perform cron.schedule('softlab-retention','15 18 * * *','select softlab.maintain()');
  end if;
end $$;
commit;
