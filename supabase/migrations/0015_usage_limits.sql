-- Usage limits: how long each call may run, and settings the admin area can
-- change (minutes per plan, the monthly safety budget, simultaneous calls).
alter table sessions add column if not exists allowed_seconds integer;

create table if not exists app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Only the server reads or writes settings.
alter table app_settings enable row level security;
