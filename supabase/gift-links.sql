-- Gift links (M14): where locked gifts are kept, and who may do what.
-- Run in the Supabase dashboard: SQL Editor → New query → paste → Run.
--
-- What it allows (anyone using the app, without an account):
--   • upload a NEW gift (at most 50 MB, the free plan's limit; a random 22-letter name, no folders)
--   • download a gift if they know its exact name (it's in the gift link)
-- What nobody can do through the app's key: list the gifts, replace one or delete one.
-- Gifts are locked on the phone before they're uploaded (the key is only in the link),
-- so the server can't see what's in them.

-- ---------- Step 1: the "gifts" storage bucket ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gifts', 'gifts', true, 52428800, array['application/octet-stream'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can upload a new gift" on storage.objects;
create policy "Anyone can upload a new gift"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'gifts' and name ~ '^[A-Za-z0-9_-]{22}$');

-- (No select, update or delete policies for 'gifts': downloads go through the public URL
-- by exact name, which needs none, and listing, replacing and deleting stay impossible.)


-- ---------- Step 2: delete gifts after 30 days ----------
-- Files must be deleted through the Storage API (deleting rows here would leave the files
-- behind), so an hourly job asks the API to delete old gifts (up to 1000 an hour), using the project's secret key
-- kept in the Vault. Before running this part, put the key in the Vault once (replace the
-- text in quotes with your Secret key from Project Settings → API Keys; never share it):
--
--   select vault.create_secret('sb_secret_…your secret key…', 'gift_cleanup_key');

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.delete_old_gifts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  secret text;
  gift record;
  done integer := 0;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'gift_cleanup_key';
  if secret is null then
    raise exception 'Put the secret key in the Vault first (see Step 2).';
  end if;
  for gift in
    select name from storage.objects
    where bucket_id = 'gifts' and created_at < now() - interval '30 days'
    limit 1000
  loop
    perform net.http_delete(
      url := 'https://zthdqoqixrmdzfigqlei.supabase.co/storage/v1/object/gifts/' || gift.name,
      headers := jsonb_build_object('apikey', secret, 'Authorization', 'Bearer ' || secret)
    );
    done := done + 1;
  end loop;
  return done;
end;
$$;

-- Only the hourly job may run it (not the app, not anyone online)
revoke execute on function public.delete_old_gifts() from public, anon, authenticated;

select cron.unschedule('delete-old-gifts') where exists (select 1 from cron.job where jobname = 'delete-old-gifts');
select cron.schedule('delete-old-gifts', '15 * * * *', 'select public.delete_old_gifts()');

-- To check it works: select public.delete_old_gifts();  (the number of gifts it asked to delete)
-- Known limit: anyone with the app's public key can upload gifts (up to 50 MB each) until the
-- 1 GB free storage is full. Fine while it's friends; later, uploads could go through an Edge
-- Function that limits how many gifts one person can send.
