-- Run after supabase-web-admin.sql.
begin;

create table if not exists public.scalewise_menu_settings (
  id integer primary key check (id = 1),
  hidden_pages jsonb not null default '["adoption.html"]'::jsonb
    check (jsonb_typeof(hidden_pages) = 'array')
);

insert into public.scalewise_menu_settings (id, hidden_pages) values (1, '["adoption.html"]'::jsonb)
on conflict (id) do nothing;

alter table public.scalewise_menu_settings enable row level security;
revoke all on public.scalewise_menu_settings from anon, authenticated;
grant select on public.scalewise_menu_settings to anon, authenticated;
grant update on public.scalewise_menu_settings to authenticated;

drop policy if exists "Anyone can read menu settings" on public.scalewise_menu_settings;
create policy "Anyone can read menu settings" on public.scalewise_menu_settings
  for select to anon, authenticated using (true);

drop policy if exists "Menu updates restricted to admins" on public.scalewise_menu_settings;
create policy "Menu updates restricted to admins" on public.scalewise_menu_settings
  as restrictive for update to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));

drop policy if exists "Admins can update menu settings" on public.scalewise_menu_settings;
create policy "Admins can update menu settings" on public.scalewise_menu_settings
  for update to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));

commit;
