-- Lets the boss rename a store. The id stays, so all registrations keep pointing to it.
grant update (name) on public.stores to authenticated;
create policy stores_rename on public.stores for update to authenticated
  using (company_id = (select private.my_admin_company_id()))
  with check (company_id = (select private.my_admin_company_id()));
