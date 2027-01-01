-- The guestbook on the lab bench. What a visitor signs waits here as 'pending' until an admin approves it.
-- Safe to run again: nothing that is already there is changed.
begin;
create table if not exists softlab.guestbook (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  message text not null check (char_length(message) between 1 and 200),
  status text not null default 'pending' check (status in ('pending', 'approved')),
  created_at timestamptz not null default now(),
  approved_at timestamptz
);
create index if not exists guestbook_by_status on softlab.guestbook(status, created_at desc);
-- As every other table: only the backend's own role gets in, never the public Supabase keys.
alter table softlab.guestbook enable row level security;
drop policy if exists backend on softlab.guestbook;
create policy backend on softlab.guestbook to softlab_backend using (true) with check (true);
grant select, insert, delete on softlab.guestbook to softlab_backend;
grant update(status, approved_at) on softlab.guestbook to softlab_backend;
commit;
