-- IELTS track, module 1: the learner's IELTS goal (target band + track) and IELTS Speaking mock sessions.
-- Part 1-3 answer audio goes to the private `recordings` bucket as kind 'ielts' (recordings.answer_id = session id).

create table if not exists public.ielts_goals (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  target_band text not null default '6.5' check (target_band in ('5.5', '6.0', '6.5', '7.0', '7.5', '8.0')),
  track text not null default 'Academic' check (track in ('Academic', 'General Training')),
  updated_at timestamptz not null default now()
);
alter table public.ielts_goals enable row level security;
drop policy if exists "ielts_goals select own" on public.ielts_goals;
drop policy if exists "ielts_goals insert own" on public.ielts_goals;
drop policy if exists "ielts_goals update own" on public.ielts_goals;
drop policy if exists "ielts_goals delete own" on public.ielts_goals;
create policy "ielts_goals select own" on public.ielts_goals for select to authenticated using ((select auth.uid()) = user_id);
create policy "ielts_goals insert own" on public.ielts_goals for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "ielts_goals update own" on public.ielts_goals for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "ielts_goals delete own" on public.ielts_goals for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.ielts_goals from anon;
grant select, insert, update, delete on public.ielts_goals to authenticated;

create table if not exists public.ielts_speaking_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_date date not null,
  set_id text not null check (char_length(set_id) between 1 and 40),
  mode text not null check (mode in ('full', 'part1', 'part2', 'part3')),
  target_band text not null check (target_band in ('5.5', '6.0', '6.5', '7.0', '7.5', '8.0')),
  turns jsonb not null default '[]'::jsonb,
  prep_notes text not null default '' check (char_length(prep_notes) <= 2000),
  prep_hint jsonb,
  eval jsonb not null default '{}'::jsonb,
  overall numeric(2,1) check (overall between 0 and 9),
  fluency numeric(2,1) check (fluency between 0 and 9),
  vocabulary numeric(2,1) check (vocabulary between 0 and 9),
  grammar numeric(2,1) check (grammar between 0 and 9),
  pronunciation numeric(2,1) check (pronunciation between 0 and 9),
  part2_audio_path text check (part2_audio_path is null or split_part(part2_audio_path, '/', 1) = user_id::text),
  created_at timestamptz not null default now(),
  constraint ielts_speaking_turns_array check (jsonb_typeof(turns) = 'array' and jsonb_array_length(turns) <= 16),
  constraint ielts_speaking_eval_object check (jsonb_typeof(eval) = 'object')
);
create index if not exists ielts_speaking_sessions_user_idx on public.ielts_speaking_sessions (user_id, created_at desc);

alter table public.ielts_speaking_sessions enable row level security;
drop policy if exists "ielts_speaking select own" on public.ielts_speaking_sessions;
drop policy if exists "ielts_speaking insert own" on public.ielts_speaking_sessions;
drop policy if exists "ielts_speaking update own" on public.ielts_speaking_sessions;
drop policy if exists "ielts_speaking delete own" on public.ielts_speaking_sessions;
create policy "ielts_speaking select own" on public.ielts_speaking_sessions for select to authenticated using ((select auth.uid()) = user_id);
create policy "ielts_speaking insert own" on public.ielts_speaking_sessions for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "ielts_speaking update own" on public.ielts_speaking_sessions for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "ielts_speaking delete own" on public.ielts_speaking_sessions for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.ielts_speaking_sessions from anon;
grant select, insert, update, delete on public.ielts_speaking_sessions to authenticated;

-- Allow the new recording kind.
alter table public.recordings drop constraint if exists recordings_kind_check;
alter table public.recordings add constraint recordings_kind_check check (kind in ('answer', 'retry', 'builder', 'retell', 'shadowing', 'quickfire', 'ielts'));
