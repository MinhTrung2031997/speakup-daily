-- IELTS Reading (module 3 of the IELTS track): one row per graded passage.
-- answers = [{qid, type, answer, correct}], explains = {qid: {explanation, trapType, tip}} from "Ask why".
create table if not exists public.ielts_reading_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_date date not null,
  track text not null check (track in ('academic', 'general')),
  passage_id text not null check (char_length(passage_id) between 1 and 60),
  passage_title text not null default '' check (char_length(passage_title) <= 200),
  timed boolean not null default true,
  duration_sec integer not null default 0 check (duration_sec between 0 and 36000),
  correct_count integer not null check (correct_count between 0 and 100),
  total_count integer not null check (total_count between 1 and 100),
  estimated_band numeric(2,1) check (estimated_band between 0 and 9),
  answers jsonb not null default '[]'::jsonb,
  explains jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint ielts_reading_correct_le_total check (correct_count <= total_count),
  constraint ielts_reading_answers_array check (jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) <= 60),
  constraint ielts_reading_explains_object check (jsonb_typeof(explains) = 'object')
);
create index if not exists ielts_reading_sessions_user_idx on public.ielts_reading_sessions (user_id, created_at desc);

alter table public.ielts_reading_sessions enable row level security;
drop policy if exists "ielts_reading select own" on public.ielts_reading_sessions;
drop policy if exists "ielts_reading insert own" on public.ielts_reading_sessions;
drop policy if exists "ielts_reading update own" on public.ielts_reading_sessions;
drop policy if exists "ielts_reading delete own" on public.ielts_reading_sessions;
create policy "ielts_reading select own" on public.ielts_reading_sessions for select to authenticated using ((select auth.uid()) = user_id);
create policy "ielts_reading insert own" on public.ielts_reading_sessions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "ielts_reading update own" on public.ielts_reading_sessions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "ielts_reading delete own" on public.ielts_reading_sessions for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.ielts_reading_sessions from anon;
grant select, insert, update, delete on public.ielts_reading_sessions to authenticated;
