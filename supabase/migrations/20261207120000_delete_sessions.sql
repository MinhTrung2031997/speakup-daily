-- Permanent delete for every user-visible practice session.
--
-- 1. daily_questions.hidden: "Delete this whole day" keeps the (today's) question row so Today's page and
--    the plan keep working and nothing regenerates, but hides it from History / Replay.
-- 2. delete_my_sessions(p_targets): one atomic delete across several session kinds. SECURITY INVOKER, so
--    every statement runs under the caller's RLS (own rows only) and also filters user_id = auth.uid().
--    Child rows go via ON DELETE CASCADE (fluency_stats, answer_upgrades, answer_reviews, chat_messages,
--    suggested_answers); recordings rows have no FK, so they are deleted here and their storage paths
--    are returned for the client to remove from the private bucket with the Storage API.
alter table public.daily_questions add column if not exists hidden boolean not null default false;

create or replace function public.delete_my_sessions(p_targets jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  t jsonb;
  k text;
  ids uuid[];
  n int;
  total int := 0;
  paths text[] := '{}';
  more text[];
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if p_targets is null or jsonb_typeof(p_targets) <> 'array' or jsonb_array_length(p_targets) > 20 then
    raise exception 'Bad delete request' using errcode = '22023';
  end if;

  for t in select * from jsonb_array_elements(p_targets) loop
    k := t->>'kind';
    if jsonb_typeof(t->'ids') <> 'array' or jsonb_array_length(t->'ids') > 500 then
      raise exception 'Bad ids for %', k using errcode = '22023';
    end if;
    select coalesce(array_agg(x::uuid), '{}') into ids from jsonb_array_elements_text(t->'ids') as x;
    continue when cardinality(ids) = 0;

    -- Recordings tied to the sessions (rows + storage paths).
    more := '{}';
    if k in ('answer', 'quickfire', 'ielts_speaking') then
      with d as (delete from public.recordings r where r.user_id = me and r.answer_id = any(ids) returning r.path)
      select coalesce(array_agg(path), '{}') into more from d;
    elsif k = 'listen' then
      with d as (delete from public.recordings r where r.user_id = me and r.listening_id = any(ids) returning r.path)
      select coalesce(array_agg(path), '{}') into more from d;
    elsif k = 'question' then
      with d as (delete from public.recordings r where r.user_id = me and r.question_id = any(ids) returning r.path)
      select coalesce(array_agg(path), '{}') into more from d;
    end if;
    paths := paths || more;

    case k
      when 'answer' then
        delete from public.word_hunt_uses w where w.user_id = me and w.answer_ref in (
          select p || ':' || i::text from unnest(ids) as i, unnest(array['answer', 'retry', 'builder', 'replay']) as p);
        delete from public.answers a where a.user_id = me and a.id = any(ids);
      when 'question' then
        -- Whole day: suggested versions go; the question row stays but is hidden from History / Replay.
        delete from public.suggested_answers s where s.user_id = me and s.question_id = any(ids);
        update public.daily_questions q set hidden = true, suggested = null where q.user_id = me and q.id = any(ids);
      when 'chat' then
        delete from public.chat_sessions c where c.user_id = me and c.id = any(ids);
      when 'partner' then
        delete from public.partner_sessions p where p.user_id = me and p.id = any(ids);
      when 'listen' then
        delete from public.listening_sessions l where l.user_id = me and l.id = any(ids);
      when 'quickfire' then
        delete from public.quickfire_rounds q where q.user_id = me and q.id = any(ids);
      when 'say' then
        delete from public.word_hunt_uses w where w.user_id = me and w.answer_ref in (select 'say:' || i::text from unnest(ids) as i);
        delete from public.say_sessions s where s.user_id = me and s.id = any(ids);
      when 'ielts_speaking' then
        select coalesce(array_agg(x.part2_audio_path), '{}') into more from public.ielts_speaking_sessions x
          where x.user_id = me and x.id = any(ids) and x.part2_audio_path is not null and not (x.part2_audio_path = any(paths));
        paths := paths || more;
        delete from public.ielts_speaking_sessions x where x.user_id = me and x.id = any(ids);
      when 'ielts_writing' then
        update public.ielts_writing_sessions x set revision_of = null where x.user_id = me and x.revision_of = any(ids);
        delete from public.ielts_writing_sessions x where x.user_id = me and x.id = any(ids);
      when 'ielts_reading' then
        delete from public.ielts_reading_sessions x where x.user_id = me and x.id = any(ids);
      when 'ielts_listening' then
        delete from public.ielts_listening_sessions x where x.user_id = me and x.id = any(ids);
      else
        raise exception 'Unknown session kind %', k using errcode = '22023';
    end case;
    get diagnostics n = row_count;
    total := total + n;
  end loop;

  -- Only paths inside the caller's own folder are handed back for Storage removal.
  return jsonb_build_object(
    'deleted', total,
    'paths', coalesce((select jsonb_agg(distinct p) from unnest(paths) as p where p like me::text || '/%'), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.delete_my_sessions(jsonb) from public, anon;
grant execute on function public.delete_my_sessions(jsonb) to authenticated;
