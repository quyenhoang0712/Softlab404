begin;
-- The settings row already has backend-only RLS and a singleton constraint.
alter table softlab.system_settings
  add column if not exists controls jsonb not null default '{}'::jsonb,
  add column if not exists controls_revision integer not null default 0;
grant update(controls, controls_revision) on softlab.system_settings to softlab_backend;
commit;
