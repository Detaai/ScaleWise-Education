-- Run after supabase-web-admin.sql. Existing website PDFs remain public static files.
begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('scalewise-pamphlet-drafts', 'scalewise-pamphlet-drafts', false, 52428800, array['application/pdf']),
       ('scalewise-pamphlet-public', 'scalewise-pamphlet-public', true, 52428800, array['application/pdf'])
on conflict (id) do nothing;

do $$
begin
  if exists (select 1 from storage.buckets where id in ('scalewise-pamphlet-drafts', 'scalewise-pamphlet-public')
             and (public <> (id = 'scalewise-pamphlet-public') or file_size_limit <> 52428800
                  or allowed_mime_types is distinct from array['application/pdf'])) then
    raise exception 'Pamphlet bucket settings differ from the expected settings.';
  end if;
end $$;

create table if not exists public.scalewise_pamphlets (
  id text primary key,
  title text not null,
  draft_key text,
  original_path text,
  position integer not null default 100
);
create table if not exists public.scalewise_pamphlets_published (
  id text primary key,
  title text not null,
  url text not null,
  visible boolean not null default false,
  position integer not null default 100
);

alter table public.scalewise_pamphlets enable row level security;
alter table public.scalewise_pamphlets_published enable row level security;
revoke all on public.scalewise_pamphlets from anon, authenticated;
revoke all on public.scalewise_pamphlets_published from anon, authenticated;
grant select, insert, update, delete on public.scalewise_pamphlets to authenticated;
grant select on public.scalewise_pamphlets_published to anon, authenticated;
grant insert, update, delete on public.scalewise_pamphlets_published to authenticated;

drop policy if exists "Admins manage pamphlets" on public.scalewise_pamphlets;
create policy "Admins manage pamphlets" on public.scalewise_pamphlets for all to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "Pamphlets restricted to admins" on public.scalewise_pamphlets;
create policy "Pamphlets restricted to admins" on public.scalewise_pamphlets as restrictive for all to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "Public can read published pamphlets" on public.scalewise_pamphlets_published;
create policy "Public can read published pamphlets" on public.scalewise_pamphlets_published for select to anon, authenticated using (true);
drop policy if exists "Admins publish pamphlets" on public.scalewise_pamphlets_published;
create policy "Admins publish pamphlets" on public.scalewise_pamphlets_published for all to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "Pamphlet insert restricted to admins" on public.scalewise_pamphlets_published;
create policy "Pamphlet insert restricted to admins" on public.scalewise_pamphlets_published as restrictive for insert to authenticated
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "Pamphlet update restricted to admins" on public.scalewise_pamphlets_published;
create policy "Pamphlet update restricted to admins" on public.scalewise_pamphlets_published as restrictive for update to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "Pamphlet deletion restricted to admins" on public.scalewise_pamphlets_published;
create policy "Pamphlet deletion restricted to admins" on public.scalewise_pamphlets_published as restrictive for delete to authenticated
  using (exists (select 1 from public.scalewise_admins where user_id = auth.uid()));

drop policy if exists "Pamphlet storage restricted" on storage.objects;
create policy "Pamphlet storage restricted" on storage.objects as restrictive for all to anon, authenticated
  using (bucket_id not in ('scalewise-pamphlet-drafts', 'scalewise-pamphlet-public') or
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (bucket_id not in ('scalewise-pamphlet-drafts', 'scalewise-pamphlet-public') or
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()));
drop policy if exists "Admins manage pamphlet storage" on storage.objects;
create policy "Admins manage pamphlet storage" on storage.objects for all to authenticated
  using (bucket_id in ('scalewise-pamphlet-drafts', 'scalewise-pamphlet-public') and
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()))
  with check (bucket_id in ('scalewise-pamphlet-drafts', 'scalewise-pamphlet-public') and
    exists (select 1 from public.scalewise_admins where user_id = auth.uid()));

-- Seed once only; deleting a guide will not recreate it when this script is rerun.
create table if not exists public.scalewise_pamphlet_setup (id integer primary key check (id = 1));
alter table public.scalewise_pamphlet_setup enable row level security;
revoke all on public.scalewise_pamphlet_setup from anon, authenticated;
do $$
begin
  if not exists (select 1 from public.scalewise_pamphlet_setup where id = 1) then
    insert into public.scalewise_pamphlets (id, title, original_path, position) values
      ('ball-python', 'Ball Python Care Guide', 'documents/ball-python-care-guide.pdf', 1),
      ('kingsnake', 'Kingsnake Care Guide', 'documents/King%20snake%20Care%20guide%20(1).pdf', 2),
      ('gopher-snake', 'Gopher Snake Care Guide', 'documents/gopher-snake-care-guide.pdf', 3),
      ('chuckwalla', 'Chuckwalla Care Guide', 'documents/Chuckwalla%20Care%20guide.pdf', 4),
      ('kingsnake-extra', 'Kingsnake Care Guide (extra copy)', 'documents/kingsnake-care-guide.pdf', 5);
    insert into public.scalewise_pamphlets_published (id, title, url, visible, position)
      select id, title, original_path, position <= 3, position from public.scalewise_pamphlets;
    insert into public.scalewise_pamphlet_setup values (1);
  end if;
end $$;

commit;
