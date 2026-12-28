-- Together notifications (M25): telling friends what you added to a shared binder.
-- Run AFTER supabase/together.sql, in the Supabase dashboard: SQL Editor → New query →
-- paste → Run (the whole file; it's safe to run again).
--
-- What it adds:
--   • together_news: "Diana added 2 cards" (and an optional message), one row each time
--     someone taps Send. Only the binder's members can see it. Kept for 30 days.
--   • together_push: where each phone wants its lock-screen notifications sent (a "push
--     subscription"). Only that phone can see or change its own rows.
--   • together_push_keys: the server's own key for signing notifications. Nobody using the
--     app can read it: only the together-push Edge Function
--     (supabase/functions/together-push), which makes it the first time it runs.
--   • together_members.muted: "don't notify me about this binder".

-- ---------- What's new ----------

create table if not exists public.together_news (
  id bigint generated always as identity primary key,
  binder_id uuid not null references public.together_binders on delete cascade,
  from_user uuid not null default auth.uid() references auth.users on delete cascade,
  message text check (message is null or char_length(message) between 1 and 100),
  counts jsonb not null default '{}'::jsonb check (pg_column_size(counts) < 500),
  created_at timestamptz not null default now(),
  pushed_at timestamptz
);

create index if not exists together_news_binder on public.together_news (binder_id, id);

-- Not too often: one every 20 seconds, 60 a day (per person, per binder)
create or replace function public.together_news_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.from_user := auth.uid();
  new.created_at := now();
  new.pushed_at := null;
  if exists (select 1 from public.together_news
             where binder_id = new.binder_id and from_user = new.from_user and created_at > now() - interval '20 seconds') then
    raise exception 'Wait a moment before telling your friends again.';
  end if;
  if (select count(*) from public.together_news
      where binder_id = new.binder_id and from_user = new.from_user and created_at > now() - interval '1 day') >= 60 then
    raise exception 'You''ve told your friends a lot today. Try again tomorrow.';
  end if;
  return new;
end;
$$;

drop trigger if exists together_news_limit on public.together_news;
create trigger together_news_limit before insert on public.together_news
  for each row execute function public.together_news_limit();

alter table public.together_news enable row level security;
revoke all on public.together_news from anon, authenticated;
grant select on public.together_news to authenticated;
grant insert (binder_id, message, counts) on public.together_news to authenticated;

drop policy if exists "Members see the news" on public.together_news;
create policy "Members see the news" on public.together_news
  for select to authenticated using (public.together_is_member(binder_id));
drop policy if exists "Members tell their friends" on public.together_news;
create policy "Members tell their friends" on public.together_news
  for insert to authenticated with check (public.together_is_member(binder_id) and from_user = auth.uid());

-- ---------- Where each phone's notifications go ----------
-- Only the push services of Apple, Google, Mozilla and Microsoft (the Edge Function sends
-- nothing anywhere else).

create table if not exists public.together_push (
  endpoint text primary key check (
    char_length(endpoint) < 1000
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
  ),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,30}$'),
  created_at timestamptz not null default now()
);

create index if not exists together_push_user on public.together_push (user_id);

alter table public.together_push enable row level security;
revoke all on public.together_push from anon, authenticated;
grant select, insert, update, delete on public.together_push to authenticated;

drop policy if exists "Phones see their own" on public.together_push;
create policy "Phones see their own" on public.together_push
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "Phones add their own" on public.together_push;
create policy "Phones add their own" on public.together_push
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "Phones change their own" on public.together_push;
create policy "Phones change their own" on public.together_push
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "Phones remove their own" on public.together_push;
create policy "Phones remove their own" on public.together_push
  for delete to authenticated using (user_id = auth.uid());

-- At most 10 phones per sign-in (each phone has its own sign-in, so this is plenty)
create or replace function public.together_push_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.together_push where user_id = auth.uid() and endpoint <> new.endpoint) >= 10 then
    raise exception 'Too many phones.';
  end if;
  return new;
end;
$$;

drop trigger if exists together_push_limit on public.together_push;
create trigger together_push_limit before insert on public.together_push
  for each row execute function public.together_push_limit();

-- ---------- The server's signing key (only the Edge Function uses it) ----------

create table if not exists public.together_push_keys (
  id integer primary key check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.together_push_keys enable row level security;
revoke all on public.together_push_keys from anon, authenticated;
-- (no policies: only the Edge Function, with the server's own key, can read or write it)

-- ---------- Don't notify me about this binder ----------

alter table public.together_members add column if not exists muted boolean not null default false;
grant update (muted) on public.together_members to authenticated;

-- ---------- What the Edge Function (the server's own role) may do ----------
-- (newer projects don't give service_role new tables by default, so say it here)

grant select, insert on public.together_push_keys to service_role;
grant select, update on public.together_news to service_role;
grant select, delete on public.together_push to service_role;
grant select on public.together_members, public.together_binders to service_role;

-- ---------- Live: the open binder hears about news at once ----------

do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'together_news') then
    alter publication supabase_realtime add table public.together_news;
  end if;
end;
$$;

-- ---------- Tidying up: news older than 30 days, every night ----------

create or replace function public.together_news_cleanup()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  done integer;
begin
  delete from public.together_news where created_at < now() - interval '30 days';
  get diagnostics done = row_count;
  return done;
end;
$$;

revoke execute on function public.together_news_cleanup() from public, anon, authenticated;

select cron.unschedule('together-news-cleanup') where exists (select 1 from cron.job where jobname = 'together-news-cleanup');
select cron.schedule('together-news-cleanup', '30 3 * * *', 'select public.together_news_cleanup()');
