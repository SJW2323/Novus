-- The revision library's pages ship with the app (content/resources). This
-- table holds anything changed from the admin area: an edit to a built-in
-- page (same slug), a page hidden from students, or a brand-new page. The
-- app shows the row here in place of the built-in version when one exists.
create table if not exists resource_edits (
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  board text check (board in ('AQA', 'WJEC', 'ALL')),
  category text check (category in ('topic', 'exam-technique', 'practical', 'maths')),
  unit text,
  title text,
  topic text,
  summary text,
  body text,
  free boolean,
  published boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references profiles (id) on delete set null
);

-- Only the server (service role) reads or writes this table; students get
-- pages through the app, which checks their plan first.
alter table resource_edits enable row level security;
