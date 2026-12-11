-- Look up a record this session already has, so a repeat submission returns it
-- without calling the AI again. Rows whose AI step failed (result null) are skipped,
-- so the visitor can try again; a successful retry then fills that row in.

create function public.find_lead(p_session uuid, p_key text)
returns table (id bigint, result jsonb, route text)
language sql security definer set search_path = public as $$
  select l.id, l.result, l.route from public.leads l
  where l.session_id is not distinct from p_session and l.dedupe_key = p_key and l.result is not null;
$$;

create function public.find_document(p_session uuid, p_key text)
returns table (id bigint, result jsonb, route text, math_ok boolean)
language sql security definer set search_path = public as $$
  select d.id, d.result, d.route, d.math_ok from public.documents d
  where d.session_id is not distinct from p_session and d.dedupe_key = p_key and d.result is not null;
$$;

create or replace function public.save_lead(p_session uuid, p_key text, p_input jsonb, p_result jsonb, p_route text)
returns table (id bigint, duplicate boolean)
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  insert into public.leads (session_id, dedupe_key, input, result, route)
  values (p_session, p_key, p_input, p_result, p_route)
  on conflict ((coalesce(session_id, '00000000-0000-0000-0000-000000000000'::uuid)), dedupe_key) do update
    set input = excluded.input, result = excluded.result, route = excluded.route
    where leads.result is null and excluded.result is not null
  returning leads.id into v_id;
  if v_id is not null then
    return query select v_id, false;
  else
    return query select l.id, true from public.leads l
      where l.session_id is not distinct from p_session and l.dedupe_key = p_key;
  end if;
end $$;

create or replace function public.save_document(p_session uuid, p_key text, p_input jsonb, p_result jsonb, p_math_ok boolean, p_route text, p_file_path text)
returns table (id bigint, duplicate boolean)
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  insert into public.documents (session_id, dedupe_key, input, result, math_ok, route, file_path)
  values (p_session, p_key, p_input, p_result, p_math_ok, p_route, p_file_path)
  on conflict ((coalesce(session_id, '00000000-0000-0000-0000-000000000000'::uuid)), dedupe_key) do update
    set input = excluded.input, result = excluded.result, math_ok = excluded.math_ok, route = excluded.route
    where documents.result is null and excluded.result is not null
  returning documents.id into v_id;
  if v_id is not null then
    return query select v_id, false;
  else
    return query select d.id, true from public.documents d
      where d.session_id is not distinct from p_session and d.dedupe_key = p_key;
  end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array['find_lead(uuid,text)', 'find_document(uuid,text)'] loop
    execute format('revoke all on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function public.%s from anon, authenticated', f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
end $$;
