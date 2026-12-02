-- IELTS Writing (module 2 of the IELTS track): one row per graded Task 1 / Task 2 response.
-- eval = the full band report (criteria, blocker, wordCountNote, inlineFixes, upgradedEssay, phrases, encouragement).
create table if not exists public.ielts_writing_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_date date not null,
  task_type text not null check (task_type in ('task1_academic', 'task1_general', 'task2')),
  prompt_id text not null check (char_length(prompt_id) between 1 and 40),
  prompt_title text not null default '' check (char_length(prompt_title) <= 200),
  target_band text not null check (target_band in ('5.5', '6.0', '6.5', '7.0', '7.5', '8.0')),
  essay_text text not null default '' check (char_length(essay_text) <= 12000),
  word_count integer not null default 0 check (word_count between 0 and 3000),
  duration_sec integer not null default 0 check (duration_sec between 0 and 36000),
  timed boolean not null default true,
  overall_band numeric(2,1) check (overall_band between 0 and 9),
  criteria jsonb not null default '{}'::jsonb,
  eval jsonb not null default '{}'::jsonb,
  outline jsonb,
  revision_of uuid,
  created_at timestamptz not null default now(),
  constraint ielts_writing_criteria_object check (jsonb_typeof(criteria) = 'object'),
  constraint ielts_writing_eval_object check (jsonb_typeof(eval) = 'object'),
  constraint ielts_writing_outline_object check (outline is null or jsonb_typeof(outline) = 'object')
);
create index if not exists ielts_writing_sessions_user_idx on public.ielts_writing_sessions (user_id, created_at desc);

alter table public.ielts_writing_sessions enable row level security;
drop policy if exists "ielts_writing select own" on public.ielts_writing_sessions;
drop policy if exists "ielts_writing insert own" on public.ielts_writing_sessions;
drop policy if exists "ielts_writing update own" on public.ielts_writing_sessions;
drop policy if exists "ielts_writing delete own" on public.ielts_writing_sessions;
create policy "ielts_writing select own" on public.ielts_writing_sessions for select to authenticated using ((select auth.uid()) = user_id);
create policy "ielts_writing insert own" on public.ielts_writing_sessions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "ielts_writing update own" on public.ielts_writing_sessions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "ielts_writing delete own" on public.ielts_writing_sessions for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.ielts_writing_sessions from anon;
grant select, insert, update, delete on public.ielts_writing_sessions to authenticated;
