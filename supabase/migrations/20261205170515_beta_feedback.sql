-- A beta tester's answers to the feedback form (/masukan, Dec 2026). One row per account, its latest
-- answers. Server only, like rate_attempts: RLS on with no policy and no grant to the browser roles;
-- staff read it through the server (Admin, Beta tab). Deleted with the account, and with the rest of
-- the beta's test data before real money (tasks 13.8). No payout details are asked for here.
create table public.beta_feedback (
  account_id uuid primary key references auth.users (id) on delete cascade,
  answers jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.beta_feedback enable row level security;
revoke all on public.beta_feedback from public, anon, authenticated;
grant select, insert, update, delete on public.beta_feedback to service_role;
