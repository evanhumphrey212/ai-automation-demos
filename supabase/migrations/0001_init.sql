-- Demo data store. Every table is locked by row-level security with no policies,
-- so the public (anon) role can read or write nothing. The app's server calls the
-- functions below with the secret key; each function enforces session ownership.
-- Rows with session_id null are shared, read-only seed examples.

create table public.runs (
  id bigint generated always as identity primary key,
  session_id uuid,
  demo text not null check (demo in ('lead', 'triage')),
  status text not null check (status in ('ok', 'failed')),
  route text not null,
  ms integer not null,
  cost_usd numeric(12, 8) not null default 0,
  error text,
  created_at timestamptz not null default now()
);
create index runs_session_created on public.runs (session_id, created_at desc);

create table public.leads (
  id bigint generated always as identity primary key,
  session_id uuid,
  dedupe_key text not null,
  input jsonb not null,
  result jsonb,
  route text not null,
  created_at timestamptz not null default now()
);
create unique index leads_session_key on public.leads (coalesce(session_id, '00000000-0000-0000-0000-000000000000'::uuid), dedupe_key);

create table public.documents (
  id bigint generated always as identity primary key,
  session_id uuid,
  dedupe_key text not null,
  input jsonb not null,
  result jsonb,
  math_ok boolean,
  route text not null,
  file_path text,
  created_at timestamptz not null default now()
);
create unique index documents_session_key on public.documents (coalesce(session_id, '00000000-0000-0000-0000-000000000000'::uuid), dedupe_key);

create table public.review_items (
  id bigint generated always as identity primary key,
  session_id uuid,
  demo text not null check (demo in ('lead', 'triage')),
  ref_id bigint not null,
  reasons text[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'approved', 'corrected')),
  correction jsonb,
  created_at timestamptz not null default now()
);
create index review_items_session on public.review_items (session_id, created_at desc);

create table public.usage_daily (
  day date primary key,
  calls integer not null default 0
);

create table public.rate_hits (
  id bigint generated always as identity primary key,
  session_id uuid not null,
  at timestamptz not null default now()
);
create index rate_hits_session_at on public.rate_hits (session_id, at desc);

alter table public.runs enable row level security;
alter table public.leads enable row level security;
alter table public.documents enable row level security;
alter table public.review_items enable row level security;
alter table public.usage_daily enable row level security;
alter table public.rate_hits enable row level security;

-- ---------- functions ----------

create function public.save_lead(p_session uuid, p_key text, p_input jsonb, p_result jsonb, p_route text)
returns table (id bigint, duplicate boolean)
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  insert into public.leads (session_id, dedupe_key, input, result, route)
  values (p_session, p_key, p_input, p_result, p_route)
  on conflict do nothing
  returning leads.id into v_id;
  if v_id is not null then
    return query select v_id, false;
  else
    return query select l.id, true from public.leads l
      where l.session_id is not distinct from p_session and l.dedupe_key = p_key;
  end if;
end $$;

create function public.save_document(p_session uuid, p_key text, p_input jsonb, p_result jsonb, p_math_ok boolean, p_route text, p_file_path text)
returns table (id bigint, duplicate boolean)
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  insert into public.documents (session_id, dedupe_key, input, result, math_ok, route, file_path)
  values (p_session, p_key, p_input, p_result, p_math_ok, p_route, p_file_path)
  on conflict do nothing
  returning documents.id into v_id;
  if v_id is not null then
    return query select v_id, false;
  else
    return query select d.id, true from public.documents d
      where d.session_id is not distinct from p_session and d.dedupe_key = p_key;
  end if;
end $$;

create function public.add_review(p_session uuid, p_demo text, p_ref bigint, p_reasons text[])
returns bigint
language sql security definer set search_path = public as $$
  insert into public.review_items (session_id, demo, ref_id, reasons)
  values (p_session, p_demo, p_ref, p_reasons)
  returning id;
$$;

-- Seed items (session null) plus this session's own, newest first, with the record they point at.
create function public.list_review(p_session uuid)
returns table (id bigint, session_id uuid, demo text, reasons text[], status text, correction jsonb, created_at timestamptz, input jsonb, result jsonb, seed boolean)
language sql security definer set search_path = public as $$
  select r.id, r.session_id, r.demo, r.reasons, r.status, r.correction, r.created_at,
         coalesce(l.input, d.input), coalesce(l.result, d.result), r.session_id is null
  from public.review_items r
  left join public.leads l on r.demo = 'lead' and l.id = r.ref_id
  left join public.documents d on r.demo = 'triage' and d.id = r.ref_id
  where r.session_id is null or r.session_id = p_session
  order by (r.session_id is null), r.created_at desc
  limit 50;
$$;

create function public.resolve_review(p_session uuid, p_id bigint, p_action text, p_correction jsonb)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_action not in ('approved', 'corrected') then
    raise exception 'bad action';
  end if;
  update public.review_items
     set status = p_action, correction = case when p_action = 'corrected' then p_correction else null end
   where id = p_id and session_id = p_session;
  if not found then
    raise exception 'not your review item';
  end if;
end $$;

create function public.log_run(p_session uuid, p_demo text, p_status text, p_route text, p_ms integer, p_cost numeric, p_error text)
returns void
language sql security definer set search_path = public as $$
  insert into public.runs (session_id, demo, status, route, ms, cost_usd, error)
  values (p_session, p_demo, p_status, p_route, p_ms, p_cost, p_error);
$$;

create function public.list_recent_runs(p_session uuid, p_limit integer default 10)
returns setof public.runs
language sql security definer set search_path = public as $$
  select * from public.runs
  where session_id is null or session_id = p_session
  order by created_at desc
  limit least(p_limit, 50);
$$;

create function public.bump_usage()
returns integer
language sql security definer set search_path = public as $$
  insert into public.usage_daily (day, calls) values ((now() at time zone 'utc')::date, 1)
  on conflict (day) do update set calls = usage_daily.calls + 1
  returning calls;
$$;

-- Records a hit and returns true if the session is under the limit; returns false (no hit) when over.
create function public.rate_check(p_session uuid, p_limit integer, p_window_min integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  select count(*) into v_count from public.rate_hits
   where session_id = p_session and at > now() - make_interval(mins => p_window_min);
  if v_count >= p_limit then
    return false;
  end if;
  insert into public.rate_hits (session_id) values (p_session);
  return true;
end $$;

create function public.purge_visitor_data()
returns integer
language plpgsql security definer set search_path = public as $$
declare n integer := 0; c integer;
begin
  delete from public.review_items where session_id is not null; get diagnostics c = row_count; n := n + c;
  delete from public.leads where session_id is not null; get diagnostics c = row_count; n := n + c;
  delete from public.documents where session_id is not null; get diagnostics c = row_count; n := n + c;
  delete from public.runs where session_id is not null; get diagnostics c = row_count; n := n + c;
  delete from public.rate_hits where at < now() - interval '1 day';
  delete from public.usage_daily where day < (now() at time zone 'utc')::date - 30;
  return n;
end $$;

-- Only the server (service_role) may call these.
do $$
declare f text;
begin
  foreach f in array array[
    'save_lead(uuid,text,jsonb,jsonb,text)',
    'save_document(uuid,text,jsonb,jsonb,boolean,text,text)',
    'add_review(uuid,text,bigint,text[])',
    'list_review(uuid)',
    'resolve_review(uuid,bigint,text,jsonb)',
    'log_run(uuid,text,text,text,integer,numeric,text)',
    'list_recent_runs(uuid,integer)',
    'bump_usage()',
    'rate_check(uuid,integer,integer)',
    'purge_visitor_data()'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on function public.%s from anon, authenticated', f);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
end $$;
