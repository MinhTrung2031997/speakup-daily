-- Deep (IELTS) answer upgrades: many versions per daily answer (band / style / length), each deleted on its own.
create table if not exists public.answer_upgrades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  answer_id uuid not null references public.answers (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists answer_upgrades_user_answer_idx on public.answer_upgrades (user_id, answer_id, created_at);
create index if not exists answer_upgrades_answer_idx on public.answer_upgrades (answer_id);

alter table public.answer_upgrades enable row level security;
drop policy if exists "answer_upgrades select own" on public.answer_upgrades;
drop policy if exists "answer_upgrades insert own" on public.answer_upgrades;
drop policy if exists "answer_upgrades update own" on public.answer_upgrades;
drop policy if exists "answer_upgrades delete own" on public.answer_upgrades;
create policy "answer_upgrades select own" on public.answer_upgrades for select to authenticated using ((select auth.uid()) = user_id);
-- Insert / update only for your own row AND your own answer.
create policy "answer_upgrades insert own" on public.answer_upgrades for insert to authenticated
  with check ((select auth.uid()) = user_id and exists (select 1 from public.answers a where a.id = answer_id and a.user_id = (select auth.uid())));
create policy "answer_upgrades update own" on public.answer_upgrades for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and exists (select 1 from public.answers a where a.id = answer_id and a.user_id = (select auth.uid())));
create policy "answer_upgrades delete own" on public.answer_upgrades for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.answer_upgrades from anon;
grant select, insert, update, delete on public.answer_upgrades to authenticated;
