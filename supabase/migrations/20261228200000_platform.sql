-- The owner of the platform manages companies, but never reads anyone's hours.

create table public.platform_admins (
  user_id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;
grant all on public.platform_admins to service_role;

-- A stopped company keeps its records, but nobody of it can sign in or clock.
alter table public.companies add column active boolean not null default true;

create or replace function private.my_employee_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select e.id from public.employees e join public.companies c on c.id = e.company_id
  where e.user_id = (select auth.uid()) and e.active and c.active
$$;
create or replace function private.my_company_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select e.company_id from public.employees e join public.companies c on c.id = e.company_id
  where e.user_id = (select auth.uid()) and e.active and c.active
$$;
create or replace function private.my_admin_company_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select e.company_id from public.employees e join public.companies c on c.id = e.company_id
  where e.user_id = (select auth.uid()) and e.active and c.active and e.role = 'admin'
$$;

-- Every way of clocking goes through record_clock(), so this check covers them all.
create or replace function private.record_clock(
  p_employee public.employees, p_store uuid, p_type public.event_type, p_source public.event_source
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_state text := private.clock_state(p_employee.id);
  v_event uuid;
begin
  if not (select active from public.companies where id = p_employee.company_id) then
    raise exception 'not_an_employee';
  end if;
  if not (v_state = 'off' and p_type = 'start'
       or v_state = 'working' and p_type in ('break_start', 'stop')
       or v_state = 'break' and p_type = 'break_end') then
    raise exception 'invalid_action';
  end if;
  insert into public.events (company_id, employee_id, store_id, type, occurred_at, source, created_by)
    values (p_employee.company_id, p_employee.id, p_store, p_type, now(), p_source, p_employee.id)
    returning id into v_event;
  return v_event;
end $$;

-- All or nothing. Returns the boss, who still needs an invite.
create function public.create_company(p_name text, p_store text, p_boss text) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_company uuid;
  v_boss uuid;
begin
  insert into public.companies (name) values (trim(p_name)) returning id into v_company;
  insert into public.stores (company_id, name) values (v_company, trim(p_store));
  insert into public.employees (company_id, name, role) values (v_company, trim(p_boss), 'admin') returning id into v_boss;
  return v_boss;
end $$;

-- Counts only, plus the bosses as contact persons.
create function public.platform_overview() returns table (
  id uuid, name text, active boolean, created_at timestamptz, employees bigint, stores bigint,
  last_clock timestamptz, google_connected boolean, google_failing boolean, bosses jsonb
)
language sql stable set search_path = '' as $$
  select c.id, c.name, c.active, c.created_at,
    (select count(*) from public.employees e where e.company_id = c.id and e.active),
    (select count(*) from public.stores s where s.company_id = c.id),
    (select max(v.occurred_at) from public.events v where v.company_id = c.id and v.source <> 'admin'),
    g.company_id is not null, g.last_error is not null,
    (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'email', e.email, 'joined', e.user_id is not null) order by e.created_at), '[]')
       from public.employees e where e.company_id = c.id and e.active and e.role = 'admin')
  from public.companies c left join public.google_connections g on g.company_id = c.id
  order by c.active desc, c.created_at desc
$$;

revoke execute on function public.create_company(text, text, text), public.platform_overview() from public, anon, authenticated;
grant execute on function public.create_company(text, text, text), public.platform_overview() to service_role;
