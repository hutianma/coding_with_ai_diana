-- Reactions and comments in shared binders (M26).
-- Run AFTER supabase/together.sql and supabase/together-notify.sql, in the Supabase
-- dashboard: SQL Editor → New query → paste → Run (the whole file; it's safe to run again).
--
-- What it adds:
--   • together_reactions: "Mina ❤️ this card". One row per person, thing and emoji (tap again
--     to take it back). Only the binder's members can see them; each person adds and removes
--     only their own.
--   • together_comments: "Mina: so cute!" (up to 200 characters). Only the binder's members
--     can see them; each person deletes only their own.
-- A "target" says what they're on: 'item:<id>' (a card or other thing in together_items) or
-- 'page:<id>' (a journal page or letter in the binder's design).
-- When a thing is taken out of the binder, its reactions and comments go too.

-- ---------- Reactions ----------

create table if not exists public.together_reactions (
  id bigint generated always as identity primary key,
  binder_id uuid not null references public.together_binders on delete cascade,
  target text not null check (target ~ '^(item|page):[A-Za-z0-9_-]{1,80}$'),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  emoji text not null check (emoji in ('❤️', '😍', '😂', '🥺', '👏', '🔥')),
  created_at timestamptz not null default now(),
  unique (binder_id, target, user_id, emoji)
);

create index if not exists together_reactions_binder on public.together_reactions (binder_id, id);

-- ---------- Comments ----------

create table if not exists public.together_comments (
  id bigint generated always as identity primary key,
  binder_id uuid not null references public.together_binders on delete cascade,
  target text not null check (target ~ '^(item|page):[A-Za-z0-9_-]{1,80}$'),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  text text not null check (char_length(text) between 1 and 200),
  created_at timestamptz not null default now(),
  pushed_at timestamptz -- (when friends' phones were told: only once)
);

create index if not exists together_comments_binder on public.together_comments (binder_id, id);

-- ---------- Not too much ----------
-- Comments: one every 3 seconds, 300 a day. Reactions: 1000 a day. (Per person, per binder.)

create or replace function public.together_talk_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.user_id := auth.uid();
  new.created_at := now();
  if tg_table_name = 'together_comments' then
    new.pushed_at := null;
    if exists (select 1 from public.together_comments
               where binder_id = new.binder_id and user_id = new.user_id and created_at > now() - interval '3 seconds') then
      raise exception 'Wait a moment before commenting again.';
    end if;
    if (select count(*) from public.together_comments
        where binder_id = new.binder_id and user_id = new.user_id and created_at > now() - interval '1 day') >= 300 then
      raise exception 'You''ve commented a lot today. Try again tomorrow.';
    end if;
  else
    if (select count(*) from public.together_reactions
        where binder_id = new.binder_id and user_id = new.user_id and created_at > now() - interval '1 day') >= 1000 then
      raise exception 'You''ve reacted a lot today. Try again tomorrow.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists together_comments_limit on public.together_comments;
create trigger together_comments_limit before insert on public.together_comments
  for each row execute function public.together_talk_limit();
drop trigger if exists together_reactions_limit on public.together_reactions;
create trigger together_reactions_limit before insert on public.together_reactions
  for each row execute function public.together_talk_limit();

-- ---------- Who may do what ----------

alter table public.together_reactions enable row level security;
alter table public.together_comments enable row level security;
revoke all on public.together_reactions, public.together_comments from anon, authenticated;
grant select, delete on public.together_reactions, public.together_comments to authenticated;
grant insert (binder_id, target, emoji) on public.together_reactions to authenticated;
grant insert (binder_id, target, text) on public.together_comments to authenticated;

drop policy if exists "Members see reactions" on public.together_reactions;
create policy "Members see reactions" on public.together_reactions
  for select to authenticated using (public.together_is_member(binder_id));
drop policy if exists "Members react" on public.together_reactions;
create policy "Members react" on public.together_reactions
  for insert to authenticated with check (public.together_is_member(binder_id) and user_id = auth.uid());
drop policy if exists "Take back your own reactions" on public.together_reactions;
create policy "Take back your own reactions" on public.together_reactions
  for delete to authenticated using (user_id = auth.uid());

drop policy if exists "Members see comments" on public.together_comments;
create policy "Members see comments" on public.together_comments
  for select to authenticated using (public.together_is_member(binder_id));
drop policy if exists "Members comment" on public.together_comments;
create policy "Members comment" on public.together_comments
  for insert to authenticated with check (public.together_is_member(binder_id) and user_id = auth.uid());
drop policy if exists "Delete your own comments" on public.together_comments;
create policy "Delete your own comments" on public.together_comments
  for delete to authenticated using (user_id = auth.uid());

-- What the together-push Edge Function (the server's own role) may do: tell the people a
-- comment is for (newer projects don't give service_role new tables by default)
grant select, update on public.together_comments to service_role;
grant select on public.together_items to service_role;

-- ---------- A thing taken out: its reactions and comments go too ----------

create or replace function public.together_talk_tidy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.together_reactions where binder_id = old.binder_id and target = 'item:' || old.id;
  delete from public.together_comments where binder_id = old.binder_id and target = 'item:' || old.id;
  return old;
end;
$$;

revoke execute on function public.together_talk_tidy() from public, anon, authenticated;

drop trigger if exists together_talk_tidy on public.together_items;
create trigger together_talk_tidy after delete on public.together_items
  for each row execute function public.together_talk_tidy();

-- ---------- Live: the open binder hears about them at once ----------

do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'together_reactions') then
    alter publication supabase_realtime add table public.together_reactions;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'together_comments') then
    alter publication supabase_realtime add table public.together_comments;
  end if;
end;
$$;
