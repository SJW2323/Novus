-- Back office: a log of things that went wrong (failed payments, calls that
-- couldn't start, AI errors) so they show up in Admin > Error log instead of
-- only in the hosting logs. Only the server writes or reads it.
create table if not exists error_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  area text not null,
  message text not null,
  detail jsonb,
  student_id uuid references profiles (id) on delete set null,
  resolved boolean not null default false
);

create index if not exists error_events_created_idx on error_events (created_at desc);

alter table error_events enable row level security;

-- Speeds up the dashboard's "this month" counts.
create index if not exists profiles_created_idx on profiles (created_at desc);
create index if not exists sessions_started_idx on sessions (started_at desc);
