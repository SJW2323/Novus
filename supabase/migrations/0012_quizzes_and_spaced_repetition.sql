-- Spaced repetition for flashcards: each card sits in a "box" (0-5). Saying
-- "got it" moves it up a box and pushes its next review further away
-- (1, 3, 7, 14, 30 days); "still learning" sends it back to box 0. Students
-- review whatever is due, so they spend their time on what they don't know yet.
alter table flashcards
  add column if not exists box smallint not null default 0 check (box between 0 and 5),
  add column if not exists due_at timestamptz not null default now(),
  add column if not exists last_reviewed_at timestamptz,
  add column if not exists times_reviewed integer not null default 0,
  add column if not exists times_correct integer not null default 0;

create index if not exists flashcards_student_due_idx on flashcards (student_id, due_at);

-- Quick multiple-choice quizzes, either made from a tutor call or on a topic
-- the student picks. Each question is stored as
-- { question, options[4], correctIndex, explanation, topicName }.
create table if not exists quizzes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles (id) on delete cascade,
  session_id uuid references sessions (id) on delete cascade,
  source text not null check (source in ('session', 'topic')),
  topic_name text,
  questions jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references quizzes (id) on delete cascade,
  student_id uuid not null references profiles (id) on delete cascade,
  answers jsonb not null,
  score integer not null,
  total integer not null,
  created_at timestamptz not null default now()
);

alter table quizzes enable row level security;
alter table quiz_attempts enable row level security;

create policy "quizzes_select_own" on quizzes
  for select using (auth.uid() = student_id);
create policy "quiz_attempts_select_own" on quiz_attempts
  for select using (auth.uid() = student_id);

-- Writes happen server-side (service role), like flashcards and sessions.

create index if not exists quizzes_student_created_idx on quizzes (student_id, created_at desc);
create index if not exists quizzes_session_idx on quizzes (session_id);
create index if not exists quiz_attempts_quiz_idx on quiz_attempts (quiz_id);
create index if not exists quiz_attempts_student_created_idx on quiz_attempts (student_id, created_at desc);
