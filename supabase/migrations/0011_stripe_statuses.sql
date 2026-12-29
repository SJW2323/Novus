-- Stripe can send subscription statuses that the original check constraint
-- didn't allow ("trialing", "incomplete_expired", "paused"). An upsert with
-- one of those failed the constraint and was silently dropped by the
-- webhook, leaving the student's plan out of date. Accept every status
-- Stripe documents.
alter table subscriptions drop constraint if exists subscriptions_status_check;
alter table subscriptions add constraint subscriptions_status_check
  check (status in (
    'incomplete', 'incomplete_expired', 'trialing', 'active',
    'past_due', 'canceled', 'unpaid', 'paused'
  ));

-- Speeds up the "sessions in the last 7 days" allowance check and the
-- clean-up of calls that were never hung up.
create index if not exists sessions_student_started_idx
  on sessions (student_id, started_at desc);
create index if not exists sessions_student_status_idx
  on sessions (student_id, status);
