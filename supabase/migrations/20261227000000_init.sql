-- Time registration: schema, row-level security and append-only events.
--
-- Rules the database itself enforces:
--   * events are never updated or deleted, by anyone, including service_role
--   * clocking goes through clock(), corrections through admin_record_event()
--   * everything readable is filtered by company

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create type public.event_type as enum ('start', 'break_start', 'break_end', 'stop');
create type public.event_source as enum ('tag', 'admin');
create type public.employee_role as enum ('employee', 'admin');

-- Tables ---------------------------------------------------------------------

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now(),
  unique (id, company_id)
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores,
  uid text not null unique check (uid ~ '^[0-9a-f]{14}$'),
  last_counter integer not null default -1,
  created_at timestamptz not null default now()
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  user_id uuid unique references auth.users on delete set null,
  name text not null check (length(trim(name)) > 0),
  email text,
  role public.employee_role not null default 'employee',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, company_id)
);

-- A roster row is a version: the latest valid_from on or before a date applies.
-- No planned times means a day off.
create table public.rosters (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees,
  weekday smallint not null check (weekday between 1 and 7), -- ISO, Monday = 1
  valid_from date not null,
  planned_start time,
  planned_end time,
  unique (employee_id, weekday, valid_from),
  check ((planned_start is null) = (planned_end is null)),
  check (planned_end > planned_start)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies,
  employee_id uuid not null,
  store_id uuid not null,
  type public.event_type not null,
  occurred_at timestamptz not null,
  recorded_at timestamptz not null default now(),
  source public.event_source not null,
  created_by uuid not null references public.employees,
  replaces_id uuid unique references public.events, -- unique: replaced at most once
  voided boolean not null default false,
  reason text,
  foreign key (employee_id, company_id) references public.employees (id, company_id),
  foreign key (store_id, company_id) references public.stores (id, company_id),
  check (source = 'tag' or length(trim(coalesce(reason, ''))) > 0),
  check (not voided or replaces_id is not null)
);
create index events_employee_time on public.events (employee_id, occurred_at);
create index events_company_time on public.events (company_id, occurred_at);

-- Server-only tables.
create table public.invites (
  token_hash text primary key,
  employee_id uuid not null references public.employees,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.taps (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees,
  store_id uuid not null references public.stores,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '2 minutes',
  used_at timestamptz
);

-- The boss's own Google Drive. The scope only reaches files this app made.
create table public.google_connections (
  company_id uuid primary key references public.companies,
  refresh_token text not null,
  account text,
  folder_id text not null,
  sheet_id text not null,
  last_backup_at timestamptz,
  last_error text,
  connected_at timestamptz not null default now()
);

create table public.sheet_outbox (
  event_id uuid primary key references public.events,
  company_id uuid not null references public.companies,
  claimed_at timestamptz,
  synced_at timestamptz,
  attempts integer not null default 0,
  last_error text
);
create index sheet_outbox_pending on public.sheet_outbox (company_id) where synced_at is null;

create table public.reminders (
  start_event_id uuid primary key references public.events,
  sent_at timestamptz not null default now()
);

-- Append-only events ---------------------------------------------------------

create function private.reject_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'events are append-only' using errcode = '42501';
end $$;

create trigger events_append_only before update or delete on public.events
  for each row execute function private.reject_change();
create trigger events_no_truncate before truncate on public.events
  for each statement execute function private.reject_change();

create function private.queue_sheet_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.sheet_outbox (event_id, company_id) values (new.id, new.company_id);
  return null;
end $$;
create trigger events_queue_sheet after insert on public.events
  for each row execute function private.queue_sheet_row();

-- Who is asking ---------------------------------------------------------------

create function private.my_employee_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.employees where user_id = (select auth.uid()) and active
$$;

create function private.my_company_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select company_id from public.employees where user_id = (select auth.uid()) and active
$$;

create function private.my_admin_company_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select company_id from public.employees
  where user_id = (select auth.uid()) and active and role = 'admin'
$$;

create function private.in_my_admin_company(p_employee uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.employees
    where id = p_employee and company_id = private.my_admin_company_id())
$$;

-- Clocking --------------------------------------------------------------------

-- 'off', 'working' or 'break'. A shift older than 16 hours counts as forgotten,
-- so the next tap starts a new one. Keep in step with MAX_SHIFT_MS in shifts.ts.
create function private.clock_state(p_employee uuid) returns text
language sql stable security definer set search_path = '' as $$
  with effective as (
    select e.type, e.occurred_at, e.recorded_at from public.events e
    where e.employee_id = p_employee and not e.voided
      and e.occurred_at > now() - interval '16 hours'
      and not exists (select 1 from public.events r where r.replaces_id = e.id)
  ), shift as (
    select occurred_at, recorded_at from effective where type = 'start'
    order by occurred_at desc, recorded_at desc limit 1
  ), since as (
    select e.type, e.occurred_at, e.recorded_at from effective e, shift s
    where (e.occurred_at, e.recorded_at) > (s.occurred_at, s.recorded_at)
  )
  -- The first stop ends the shift, even when a correction left later break entries.
  select case
    when not exists (select 1 from shift) or exists (select 1 from since where type = 'stop') then 'off'
    when (select type from since order by occurred_at desc, recorded_at desc limit 1) = 'break_start' then 'break'
    else 'working'
  end
$$;

create function public.my_clock_state() returns text
language sql stable security definer set search_path = '' as $$
  select private.clock_state(private.my_employee_id())
$$;

-- Called by the server after it has verified the tag's signature.
-- p_counter null is the plain test link, which the server only allows when enabled.
create function public.register_tap(p_user uuid, p_tag_uid text, p_counter integer, p_test_store uuid default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_employee public.employees;
  v_tag public.tags;
  v_store uuid;
  v_tap uuid;
begin
  select * into v_employee from public.employees where user_id = p_user and active;
  if not found then raise exception 'not_an_employee'; end if;

  if p_test_store is not null then
    select id into v_store from public.stores
      where id = p_test_store and company_id = v_employee.company_id;
    if not found then raise exception 'unknown_tag'; end if;
  else
    select t.* into v_tag from public.tags t join public.stores s on s.id = t.store_id
      where t.uid = p_tag_uid and s.company_id = v_employee.company_id;
    if not found then raise exception 'unknown_tag'; end if;
    -- The conditional update is what rejects a saved or reused link.
    update public.tags set last_counter = p_counter
      where id = v_tag.id and last_counter < p_counter;
    if not found then raise exception 'reused_link'; end if;
    v_store := v_tag.store_id;
  end if;

  insert into public.taps (employee_id, store_id) values (v_employee.id, v_store) returning id into v_tap;
  return v_tap;
end $$;

create function public.clock(p_tap uuid, p_type public.event_type) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_employee public.employees;
  v_store uuid;
  v_state text;
  v_event uuid;
begin
  -- The row lock makes double taps on the button run one after the other.
  select * into v_employee from public.employees
    where user_id = (select auth.uid()) and active for update;
  if not found then raise exception 'not_an_employee'; end if;

  update public.taps set used_at = now()
    where id = p_tap and employee_id = v_employee.id and used_at is null and expires_at > now()
    returning store_id into v_store;
  if not found then raise exception 'tap_expired'; end if;

  v_state := private.clock_state(v_employee.id);
  if not (v_state = 'off' and p_type = 'start'
       or v_state = 'working' and p_type in ('break_start', 'stop')
       or v_state = 'break' and p_type = 'break_end') then
    raise exception 'invalid_action';
  end if;

  insert into public.events (company_id, employee_id, store_id, type, occurred_at, source, created_by)
    values (v_employee.company_id, v_employee.id, v_store, p_type, now(), 'tag', v_employee.id)
    returning id into v_event;
  return v_event;
end $$;

-- Add an entry, or replace/void an existing one through p_replaces.
create function public.admin_record_event(
  p_employee uuid, p_store uuid, p_type public.event_type, p_occurred_at timestamptz,
  p_reason text, p_replaces uuid default null, p_voided boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_company uuid := private.my_admin_company_id();
  v_event uuid;
begin
  if v_company is null then raise exception 'not_an_admin' using errcode = '42501'; end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'reason_required'; end if;
  if p_occurred_at > now() then raise exception 'in_the_future'; end if;
  perform 1 from public.employees where id = p_employee and company_id = v_company for update;
  if not found then raise exception 'unknown_employee'; end if;
  if p_replaces is not null then
    perform 1 from public.events
      where id = p_replaces and employee_id = p_employee and not voided;
    if not found then raise exception 'unknown_event'; end if;
    if exists (select 1 from public.events where replaces_id = p_replaces) then
      raise exception 'already_replaced';
    end if;
  end if;

  insert into public.events
    (company_id, employee_id, store_id, type, occurred_at, source, created_by, replaces_id, voided, reason)
    values (v_company, p_employee, p_store, p_type, p_occurred_at, 'admin',
            private.my_employee_id(), p_replaces, p_voided, trim(p_reason))
    returning id into v_event;
  return v_event;
end $$;

-- Hands out unsynced rows once; an abandoned claim is retried after 5 minutes.
create function public.claim_sheet_rows(p_company uuid, p_limit integer default 200)
returns setof uuid
language sql security definer set search_path = '' as $$
  update public.sheet_outbox set claimed_at = now(), attempts = attempts + 1
  where event_id in (
    select event_id from public.sheet_outbox
    where company_id = p_company and synced_at is null
      and (claimed_at is null or claimed_at < now() - interval '5 minutes')
    order by event_id limit p_limit for update skip locked)
  returning event_id
$$;

-- Privileges and row-level security -------------------------------------------

alter table public.companies enable row level security;
alter table public.stores enable row level security;
alter table public.tags enable row level security;
alter table public.employees enable row level security;
alter table public.rosters enable row level security;
alter table public.events enable row level security;
alter table public.invites enable row level security;
alter table public.taps enable row level security;
alter table public.google_connections enable row level security;
alter table public.sheet_outbox enable row level security;
alter table public.reminders enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public;

grant all on all tables in schema public to service_role;
revoke update, delete, truncate on public.events from service_role;
grant execute on all functions in schema public to service_role;

grant select on public.companies, public.stores, public.tags, public.employees,
  public.rosters, public.events to authenticated;
grant insert (company_id, name) on public.stores to authenticated;
grant insert (store_id, uid) on public.tags to authenticated;
grant insert (company_id, name, email, role) on public.employees to authenticated;
grant update (name, email, role, active) on public.employees to authenticated;
grant insert, update on public.rosters to authenticated;

grant execute on function private.my_employee_id(), private.my_company_id(),
  private.my_admin_company_id(), private.in_my_admin_company(uuid) to authenticated;
grant execute on function public.my_clock_state(), public.clock(uuid, public.event_type),
  public.admin_record_event(uuid, uuid, public.event_type, timestamptz, text, uuid, boolean)
  to authenticated;

create policy company_read on public.companies for select to authenticated
  using (id = (select private.my_company_id()));

create policy stores_read on public.stores for select to authenticated
  using (company_id = (select private.my_company_id()));
create policy stores_admin on public.stores for insert to authenticated
  with check (company_id = (select private.my_admin_company_id()));

create policy tags_read on public.tags for select to authenticated
  using (exists (select 1 from public.stores s
    where s.id = store_id and s.company_id = (select private.my_admin_company_id())));
create policy tags_admin on public.tags for insert to authenticated
  with check (exists (select 1 from public.stores s
    where s.id = store_id and s.company_id = (select private.my_admin_company_id())));

create policy employees_read on public.employees for select to authenticated
  using (id = (select private.my_employee_id())
    or company_id = (select private.my_admin_company_id()));
create policy employees_insert on public.employees for insert to authenticated
  with check (company_id = (select private.my_admin_company_id()));
create policy employees_update on public.employees for update to authenticated
  using (company_id = (select private.my_admin_company_id()))
  with check (company_id = (select private.my_admin_company_id()));

create policy rosters_read on public.rosters for select to authenticated
  using (employee_id = (select private.my_employee_id())
    or private.in_my_admin_company(employee_id));
create policy rosters_insert on public.rosters for insert to authenticated
  with check (private.in_my_admin_company(employee_id));
create policy rosters_update on public.rosters for update to authenticated
  using (private.in_my_admin_company(employee_id))
  with check (private.in_my_admin_company(employee_id));

create policy events_read on public.events for select to authenticated
  using (employee_id = (select private.my_employee_id())
    or company_id = (select private.my_admin_company_id()));

-- Every event plus whether a later correction replaced it. An event counts
-- towards hours when it is neither voided nor superseded.
create view public.event_log with (security_invoker = true) as
  select e.*, exists (select 1 from public.events r where r.replaces_id = e.id) as superseded
  from public.events e;
revoke all on public.event_log from anon, authenticated;
grant select on public.event_log to authenticated, service_role;
