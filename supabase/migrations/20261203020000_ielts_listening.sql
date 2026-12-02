-- IELTS Listening (module 4 of the IELTS track): one row per graded listening set.
-- answers = [{qid, type, answer, correct}], explains = {qid: {explanation, signalWord, tip}} from "Explain trap".
create table if not exists public.ielts_listening_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_date date not null,
  section smallint not null check (section between 1 and 4),
  set_id text not null check (char_length(set_id) between 1 and 60),
  set_title text not null default '' check (char_length(set_title) <= 200),
  mode text not null check (mode in ('exam', 'practice')),
  duration_sec integer not null default 0 check (duration_sec between 0 and 36000),
  correct_count integer not null check (correct_count between 0 and 100),
  total_count integer not null check (total_count between 1 and 100),
  estimated_band numeric(2,1) check (estimated_band between 0 and 9),
  answers jsonb not null default '[]'::jsonb,
  explains jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint ielts_listening_correct_le_total check (correct_count <= total_count),
  constraint ielts_listening_answers_array check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) <= 60),
  constraint ielts_listening_explains_object check (jsonb_typeof(explains) = 'object')
);
create index if not exists ielts_listening_sessions_user_idx on public.ielts_listening_sessions (user_id, created_at desc);

alter table public.ielts_listening_sessions enable row level security;
drop policy if exists "ielts_listening select own" on public.ielts_listening_sessions;
drop policy if exists "ielts_listening insert own" on public.ielts_listening_sessions;
drop policy if exists "ielts_listening update own" on public.ielts_listening_sessions;
drop policy if exists "ielts_listening delete own" on public.ielts_listening_sessions;
create policy "ielts_listening select own" on public.ielts_listening_sessions for select to authenticated using ((select auth.uid()) = user_id);
create policy "ielts_listening insert own" on public.ielts_listening_sessions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "ielts_listening update own" on public.ielts_listening_sessions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "ielts_listening delete own" on public.ielts_listening_sessions for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.ielts_listening_sessions from anon;
grant select, insert, update, delete on public.ielts_listening_sessions to authenticated;
