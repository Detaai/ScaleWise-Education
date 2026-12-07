-- Run in the Supabase SQL Editor after homepage_supabase.sql.
-- Grant access to individual users separately as described in the README.
begin;

create table if not exists public.scalewise_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.scalewise_admins enable row level security;
revoke all on public.scalewise_admins from anon, authenticated;
grant select on public.scalewise_admins to anon, authenticated;
drop policy if exists "Admins can see their own membership" on public.scalewise_admins;
create policy "Admins can see their own membership" on public.scalewise_admins
  for select to authenticated using (user_id = auth.uid());

grant select, insert, update on public.scalewise_homepage_draft to authenticated;
grant insert, update on public.scalewise_homepage_published to authenticated;

drop policy if exists "Homepage draft access is restricted to admins" on public.scalewise_homepage_draft;
create policy "Homepage draft access is restricted to admins"
  on public.scalewise_homepage_draft as restrictive for all to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "Admins can manage homepage drafts" on public.scalewise_homepage_draft;
create policy "Admins can manage homepage drafts"
  on public.scalewise_homepage_draft for all to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));

drop policy if exists "Homepage publishing is restricted to admins" on public.scalewise_homepage_published;
create policy "Homepage publishing is restricted to admins"
  on public.scalewise_homepage_published as restrictive for insert to authenticated
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "Admins can publish the homepage" on public.scalewise_homepage_published;
create policy "Admins can publish the homepage"
  on public.scalewise_homepage_published for insert to authenticated
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "Homepage updates are restricted to admins" on public.scalewise_homepage_published;
create policy "Homepage updates are restricted to admins"
  on public.scalewise_homepage_published as restrictive for update to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "Admins can update the published homepage" on public.scalewise_homepage_published;
create policy "Admins can update the published homepage"
  on public.scalewise_homepage_published for update to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));

drop policy if exists "ScaleWise homepage draft photos stay private" on storage.objects;
create policy "ScaleWise homepage draft photos stay private"
  on storage.objects as restrictive for select to anon, authenticated
  using (bucket_id <> 'scalewise-homepage-drafts' or
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "ScaleWise homepage photo inserts are server-only" on storage.objects;
create policy "ScaleWise homepage photo inserts are server-only"
  on storage.objects as restrictive for insert to anon, authenticated
  with check (bucket_id not in ('scalewise-homepage-drafts', 'scalewise-homepage-public') or
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "ScaleWise homepage photo updates are server-only" on storage.objects;
create policy "ScaleWise homepage photo updates are server-only"
  on storage.objects as restrictive for update to anon, authenticated
  using (bucket_id not in ('scalewise-homepage-drafts', 'scalewise-homepage-public') or
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (bucket_id not in ('scalewise-homepage-drafts', 'scalewise-homepage-public') or
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "ScaleWise homepage photo deletes are server-only" on storage.objects;
create policy "ScaleWise homepage photo deletes are server-only"
  on storage.objects as restrictive for delete to anon, authenticated
  using (bucket_id not in ('scalewise-homepage-drafts', 'scalewise-homepage-public'));

drop policy if exists "Admins can read homepage photos" on storage.objects;
create policy "Admins can read homepage photos" on storage.objects for select to authenticated
  using (bucket_id in ('scalewise-homepage-drafts', 'scalewise-homepage-public') and
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "Admins can upload homepage photos" on storage.objects;
create policy "Admins can upload homepage photos" on storage.objects for insert to authenticated
  with check (bucket_id in ('scalewise-homepage-drafts', 'scalewise-homepage-public') and
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "Admins can update homepage photos" on storage.objects;
create policy "Admins can update homepage photos" on storage.objects for update to authenticated
  using (bucket_id in ('scalewise-homepage-drafts', 'scalewise-homepage-public') and
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (bucket_id in ('scalewise-homepage-drafts', 'scalewise-homepage-public') and
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()));

commit;
