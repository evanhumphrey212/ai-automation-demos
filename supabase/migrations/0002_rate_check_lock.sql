-- rate_check counted and inserted in two steps, so simultaneous requests from one
-- session could all see "under the limit". A per-session transaction lock makes
-- those requests take turns. (create or replace keeps the existing grants.)
create or replace function public.rate_check(p_session uuid, p_limit integer, p_window_min integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_session::text));
  select count(*) into v_count from public.rate_hits
   where session_id = p_session and at > now() - make_interval(mins => p_window_min);
  if v_count >= p_limit then
    return false;
  end if;
  insert into public.rate_hits (session_id) values (p_session);
  return true;
end $$;
