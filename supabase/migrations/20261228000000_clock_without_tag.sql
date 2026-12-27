-- Clocking with buttons in the app, for companies that do not require the tag.

alter type public.event_source add value 'app';

alter table public.companies add column tag_required boolean not null default false;
grant update (tag_required) on public.companies to authenticated;
create policy company_admin on public.companies for update to authenticated
  using (id = (select private.my_admin_company_id()))
  with check (id = (select private.my_admin_company_id()));

-- Only entries made by an admin need a reason.
alter table public.events drop constraint events_check;
alter table public.events add constraint events_reason_check
  check (source <> 'admin' or length(trim(coalesce(reason, ''))) > 0);

-- Shared by both ways of clocking. The caller holds the lock on the employee row.
create function private.record_clock(
  p_employee public.employees, p_store uuid, p_type public.event_type, p_source public.event_source
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_state text := private.clock_state(p_employee.id);
  v_event uuid;
begin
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
revoke execute on function private.record_clock(public.employees, uuid, public.event_type, public.event_source) from public;

create or replace function public.clock(p_tap uuid, p_type public.event_type) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_employee public.employees;
  v_store uuid;
begin
  -- The row lock makes double taps on the button run one after the other.
  select * into v_employee from public.employees
    where user_id = (select auth.uid()) and active for update;
  if not found then raise exception 'not_an_employee'; end if;
  update public.taps set used_at = now()
    where id = p_tap and employee_id = v_employee.id and used_at is null and expires_at > now()
    returning store_id into v_store;
  if not found then raise exception 'tap_expired'; end if;
  return private.record_clock(v_employee, v_store, p_type, 'tag');
end $$;

-- p_store is only used for a start; the rest of the shift stays in the same store.
create function public.clock_in_app(p_type public.event_type, p_store uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_employee public.employees;
  v_store uuid;
begin
  select * into v_employee from public.employees
    where user_id = (select auth.uid()) and active for update;
  if not found then raise exception 'not_an_employee'; end if;
  if (select tag_required from public.companies where id = v_employee.company_id) then
    raise exception 'tag_required';
  end if;
  if p_type = 'start' then
    select id into v_store from public.stores where id = p_store and company_id = v_employee.company_id;
  else
    select store_id into v_store from public.events e
      where e.employee_id = v_employee.id and e.type = 'start' and not e.voided
        and not exists (select 1 from public.events r where r.replaces_id = e.id)
      order by e.occurred_at desc, e.recorded_at desc limit 1;
    if not found then raise exception 'invalid_action'; end if;
  end if;
  if v_store is null then raise exception 'unknown_store'; end if;
  return private.record_clock(v_employee, v_store, p_type, 'app');
end $$;
revoke execute on function public.clock_in_app(public.event_type, uuid) from public, anon;
grant execute on function public.clock_in_app(public.event_type, uuid) to authenticated, service_role;
