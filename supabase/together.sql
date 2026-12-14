-- Together (M15): binders shared with friends, kept in step through our Supabase project.
-- Run in the Supabase dashboard: SQL Editor → New query → paste → Run (the whole file; it's
-- safe to run again). Before that, once: Authentication → Sign In / Providers → turn on
-- "Allow anonymous sign-ins" (each phone gets its own sign-in, no email or password).
--
-- Who can do what:
--   • anyone using the app can share one of their binders (they become its owner)
--   • the owner and the friends they invite (at most 6 people) can see and change it
--   • its photos are in a PRIVATE storage bucket: only its members can see them
--   • the owner can stop sharing: the binder and its photos are deleted from the server
--   • a friend can leave
-- Nobody else can see a shared binder, its photos or who is in it.

-- ---------- Tables ----------

create table if not exists public.together_binders (
  id uuid primary key,
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 1000000),
  version integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);

create table if not exists public.together_members (
  binder_id uuid not null references public.together_binders on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  joined_at timestamptz not null default now(),
  primary key (binder_id, user_id)
);

-- The cards, badges, polaroids and sleeves in a shared binder (pictures are paths in storage)
create table if not exists public.together_items (
  binder_id uuid not null references public.together_binders on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  kind text not null check (kind in ('card', 'merch')),
  data jsonb not null check (pg_column_size(data) < 200000),
  hash text not null check (char_length(hash) <= 80),
  added_by uuid default auth.uid(),
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (binder_id, id)
);

create table if not exists public.together_invites (
  code text primary key check (code ~ '^[A-Za-z0-9_-]{22}$'),
  binder_id uuid not null references public.together_binders on delete cascade,
  created_by uuid not null default auth.uid(),
  expires_at timestamptz not null default now() + interval '7 days'
);

create index if not exists together_members_user on public.together_members (user_id);
create index if not exists together_invites_binder on public.together_invites (binder_id);

-- Who changed things last, and when (set by the server, whatever the app sends)
create or replace function public.together_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

drop trigger if exists together_binders_touch on public.together_binders;
create trigger together_binders_touch before update on public.together_binders
  for each row execute function public.together_touch();
drop trigger if exists together_items_touch on public.together_items;
create trigger together_items_touch before insert or update on public.together_items
  for each row execute function public.together_touch();

-- ---------- Who is in a binder ----------

create or replace function public.together_is_member(b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.together_members where binder_id = b and user_id = auth.uid());
$$;

-- For storage: is the first folder of this path a binder I'm in?
create or replace function public.together_can_use(path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{64}$'
      then public.together_is_member(split_part(path, '/', 1)::uuid)
    else false
  end;
$$;

-- ---------- The rules (row level security) ----------

alter table public.together_binders enable row level security;
alter table public.together_members enable row level security;
alter table public.together_items enable row level security;
alter table public.together_invites enable row level security;

-- Only signed-in phones, and only these columns can be changed
revoke all on public.together_binders, public.together_members, public.together_items, public.together_invites from anon;
revoke insert, update on public.together_binders from authenticated;
grant select, delete on public.together_binders to authenticated;
grant update (data, version) on public.together_binders to authenticated;
revoke insert, update on public.together_members from authenticated;
grant select, delete on public.together_members to authenticated;
grant update (name, color) on public.together_members to authenticated;
grant select, insert, update, delete on public.together_items to authenticated;
revoke all on public.together_invites from authenticated;
grant insert on public.together_invites to authenticated;

drop policy if exists "Members see their binders" on public.together_binders;
create policy "Members see their binders" on public.together_binders
  for select to authenticated using (public.together_is_member(id));
drop policy if exists "Members change their binders" on public.together_binders;
create policy "Members change their binders" on public.together_binders
  for update to authenticated using (public.together_is_member(id)) with check (public.together_is_member(id));
drop policy if exists "The owner stops sharing" on public.together_binders;
create policy "The owner stops sharing" on public.together_binders
  for delete to authenticated using (owner = auth.uid());

drop policy if exists "Members see who is in" on public.together_members;
create policy "Members see who is in" on public.together_members
  for select to authenticated using (public.together_is_member(binder_id));
drop policy if exists "Members change their own name" on public.together_members;
create policy "Members change their own name" on public.together_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Members leave" on public.together_members;
create policy "Members leave" on public.together_members
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "Members see the things" on public.together_items;
create policy "Members see the things" on public.together_items
  for select to authenticated using (public.together_is_member(binder_id));
drop policy if exists "Members add things" on public.together_items;
create policy "Members add things" on public.together_items
  for insert to authenticated with check (public.together_is_member(binder_id));
drop policy if exists "Members change things" on public.together_items;
create policy "Members change things" on public.together_items
  for update to authenticated using (public.together_is_member(binder_id)) with check (public.together_is_member(binder_id));
drop policy if exists "Members take things out" on public.together_items;
create policy "Members take things out" on public.together_items
  for delete to authenticated using (public.together_is_member(binder_id));

drop policy if exists "Members invite friends" on public.together_invites;
create policy "Members invite friends" on public.together_invites
  for insert to authenticated with check (public.together_is_member(binder_id) and created_by = auth.uid());

-- ---------- Sharing, invites and joining ----------

-- Share a binder: make it, with me as its owner and first member (at most 20 per person)
create or replace function public.together_share(p_id uuid, p_name text, p_color text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if (select count(*) from public.together_binders where owner = auth.uid()) >= 20 then
    raise exception 'You can share at most 20 binders.';
  end if;
  insert into public.together_binders (id, owner) values (p_id, auth.uid());
  insert into public.together_members (binder_id, user_id, name, color) values (p_id, auth.uid(), p_name, p_color);
  return p_id;
end;
$$;

-- What an invite is for, so the friend can see it before joining
create or replace function public.together_invite_info(p_code text)
returns table (binder_name text, from_name text, members integer, full_up boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select left(coalesce(b.data ->> 'name', 'A binder'), 40),
         coalesce((select m.name from public.together_members m where m.binder_id = b.id and m.user_id = i.created_by), 'A friend'),
         (select count(*)::integer from public.together_members m where m.binder_id = b.id),
         (select count(*) from public.together_members m where m.binder_id = b.id) >= 6
  from public.together_invites i join public.together_binders b on b.id = i.binder_id
  where i.code = p_code and i.expires_at > now();
$$;

-- Join with an invite (at most 6 people in a binder). Returns the binder's id.
create or replace function public.together_join(p_code text, p_name text, p_color text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  b uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select binder_id into b from public.together_invites where code = p_code and expires_at > now();
  if b is null then raise exception 'This invite has expired.'; end if;
  if exists (select 1 from public.together_members where binder_id = b and user_id = auth.uid()) then return b; end if;
  perform 1 from public.together_binders where id = b for update; -- one join at a time
  if (select count(*) from public.together_members where binder_id = b) >= 6 then
    raise exception 'This binder is full (6 people).';
  end if;
  insert into public.together_members (binder_id, user_id, name, color) values (b, auth.uid(), p_name, p_color);
  return b;
end;
$$;

revoke execute on function public.together_share(uuid, text, text) from public, anon;
revoke execute on function public.together_invite_info(text) from public, anon;
revoke execute on function public.together_join(text, text, text) from public, anon;
grant execute on function public.together_share(uuid, text, text) to authenticated;
grant execute on function public.together_invite_info(text) to authenticated;
grant execute on function public.together_join(text, text, text) to authenticated;

-- ---------- Photos: a private bucket, one folder per shared binder ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('together', 'together', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Members see their photos" on storage.objects;
create policy "Members see their photos" on storage.objects
  for select to authenticated using (bucket_id = 'together' and public.together_can_use(name));
drop policy if exists "Members add photos" on storage.objects;
create policy "Members add photos" on storage.objects
  for insert to authenticated with check (bucket_id = 'together' and public.together_can_use(name));
drop policy if exists "Members delete photos" on storage.objects;
create policy "Members delete photos" on storage.objects
  for delete to authenticated using (bucket_id = 'together' and public.together_can_use(name));

-- ---------- Tidying up, every hour ----------
-- Deletes photos of binders that aren't shared any more, and photos nothing uses (a day
-- after they were added), plus old invites. Uses the same Vault key as the gift cleanup
-- (supabase/gift-links.sql, Step 2), so run that first.

create or replace function public.together_cleanup()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  secret text;
  photo record;
  done integer := 0;
begin
  delete from public.together_invites where expires_at < now();
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'gift_cleanup_key';
  if secret is null then
    raise exception 'Put the secret key in the Vault first (see supabase/gift-links.sql, Step 2).';
  end if;
  for photo in
    select o.name from storage.objects o
    where o.bucket_id = 'together'
      and (
        not exists (select 1 from public.together_binders b where b.id::text = split_part(o.name, '/', 1))
        or (
          o.created_at < now() - interval '1 day'
          and not exists (select 1 from public.together_binders b
                          where b.id::text = split_part(o.name, '/', 1) and b.data::text like '%' || o.name || '%')
          and not exists (select 1 from public.together_items i
                          where i.binder_id::text = split_part(o.name, '/', 1) and i.data::text like '%' || o.name || '%')
        )
      )
    limit 1000
  loop
    perform net.http_delete(
      url := 'https://zthdqoqixrmdzfigqlei.supabase.co/storage/v1/object/together/' || photo.name,
      headers := jsonb_build_object('apikey', secret, 'Authorization', 'Bearer ' || secret)
    );
    done := done + 1;
  end loop;
  return done;
end;
$$;

revoke execute on function public.together_cleanup() from public, anon, authenticated;

select cron.unschedule('together-cleanup') where exists (select 1 from cron.job where jobname = 'together-cleanup');
select cron.schedule('together-cleanup', '45 * * * *', 'select public.together_cleanup()');

-- To check it works: select public.together_cleanup();  (the number of photos it asked to delete)
-- Known limit (as with gift links): anyone using the app can make shared binders and upload
-- photos (10 MB each, 20 binders each) until the 1 GB of free storage is full.

-- ---------- Live changes (M15 part 2) ----------
-- The server tells the members' phones the moment a shared binder changes (Supabase Realtime).
-- It follows the same rules: only a binder's members hear about it.

do $$
declare
  t text;
begin
  foreach t in array array['together_binders', 'together_items', 'together_members'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
