-- Bizz: an account deleted from the app is erased for good 30 days later (step 14, stores and RGPD).
--
-- « Supprimer mon compte » (migration 0007) hides the profile and the shop at once and can be undone by
-- signing in again. Once a day, every account deleted more than 30 days ago is erased:
--   - its files are put in the bin (`storage_trash`): avatar and shop photos, publication photos, and the
--     photos of its conversations (the conversations go with the account, for both people);
--   - its auth user is deleted, which removes the profile and, by cascade, the shop, publications,
--     messages, conversations, likes, follows, reviews written, alerts, credits, subscriptions,
--     notifications and device tokens. Videos go to the Mux bin (migration 0036).
--   - moderation and admin logs keep the decision but lose the link to the person (set null).
-- Files cannot be deleted from SQL (Supabase protects storage.objects): every 15 minutes pg_cron wakes the
-- edge function `storage-cleanup`, which deletes them through the Storage API and reports back. Its
-- address and shared secret live in Supabase Vault (`bizz_storage_cleanup_url`,
-- `bizz_storage_cleanup_secret`); without them the files wait in the bin.

create table public.storage_trash (
  bucket      text not null,
  name        text not null,
  created_at  timestamptz not null default now(),
  attempts    smallint not null default 0,
  next_try_at timestamptz not null default now(),
  done_at     timestamptz,
  last_error  text,
  primary key (bucket, name)
);
create index storage_trash_due_idx on public.storage_trash (next_try_at) where done_at is null;
alter table public.storage_trash enable row level security;
revoke all on public.storage_trash from anon, authenticated;
grant select on public.storage_trash to service_role;

/** Days between « Supprimer mon compte » and the erasure. The app texts say 30 days: change both together. */
create function private.erase_after_days() returns integer language sql immutable set search_path = '' as $$ select 30 $$;

/** Erases one account deleted from the app (see the header). Returns false when it is not due. */
create function private.erase_account(p_uid uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles
                  where id = p_uid and deleted_at is not null
                    and deleted_at < now() - make_interval(days => private.erase_after_days())) then
    return false;
  end if;

  insert into public.storage_trash (bucket, name)
  select o.bucket_id, o.name
    from storage.objects o
   where (o.bucket_id in ('avatars', 'post-media') and (storage.foldername(o.name))[1] = p_uid::text)
      or (o.bucket_id = 'message-media' and (storage.foldername(o.name))[1] in (
            select c.id::text from public.conversations c where c.client_id = p_uid or c.seller_id = p_uid))
  on conflict (bucket, name) do nothing;

  -- links without a cascade rule would block the deletion
  update public.profiles set referred_by = null where referred_by = p_uid;
  update public.reports set handled_by = null where handled_by = p_uid;

  delete from auth.users where id = p_uid;
  return true;
end $$;

/** Once a day: erases the accounts that are due, 200 at most per run. Returns how many. */
create function private.erase_deleted_accounts() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid;
  v_count integer := 0;
begin
  for v_uid in
    select id from public.profiles
     where deleted_at is not null and deleted_at < now() - make_interval(days => private.erase_after_days())
     order by deleted_at limit 200
  loop
    begin
      if private.erase_account(v_uid) then v_count := v_count + 1; end if;
    exception when others then
      raise warning 'erase_account %: %', v_uid, sqlerrm;
    end;
  end loop;
  return v_count;
end $$;

/** For `storage-cleanup`: the next files to delete. Each one is tried again later if it fails, 10 times at most. */
create function public.storage_trash_claim(p_limit integer default 100)
returns table (bucket text, name text)
language sql security definer set search_path = '' as $$
  update public.storage_trash t
     set attempts = t.attempts + 1, next_try_at = now() + make_interval(mins => 15 * (t.attempts + 1))
   where (t.bucket, t.name) in (select x.bucket, x.name from public.storage_trash x
                                 where x.done_at is null and x.next_try_at <= now() and x.attempts < 10
                                 order by x.created_at limit least(greatest(coalesce(p_limit, 100), 1), 500)
                                 for update skip locked)
  returning t.bucket, t.name
$$;

/** For `storage-cleanup`: what Storage answered. A file Storage no longer has counts as deleted. */
create function public.storage_trash_done(p_bucket text, p_name text, p_ok boolean, p_error text default null) returns void
language sql security definer set search_path = '' as $$
  update public.storage_trash
     set done_at = case when p_ok then now() end, last_error = case when p_ok then null else left(p_error, 300) end
   where bucket = p_bucket and name = p_name
$$;

/** Every 15 minutes: wakes `storage-cleanup` if a file is due. */
create function private.kick_storage_trash() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (select 1 from public.storage_trash where done_at is null and next_try_at <= now() and attempts < 10) then return false; end if;
  if to_regproc('net.http_post') is null or to_regclass('vault.decrypted_secrets') is null then return false; end if;
  execute $q$select max(decrypted_secret) filter (where name = 'bizz_storage_cleanup_url'),
                    max(decrypted_secret) filter (where name = 'bizz_storage_cleanup_secret')
               from vault.decrypted_secrets
              where name in ('bizz_storage_cleanup_url', 'bizz_storage_cleanup_secret')$q$
    into v_url, v_secret;
  if v_url is null or v_secret is null then return false; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 60000)'
    using v_url, '{}'::jsonb, jsonb_build_object('Content-Type', 'application/json', 'x-bizz-secret', v_secret);
  return true;
exception when others then
  return false;
end $$;

-- the done rows are history only: forget them after 90 days
create or replace function private.purge_storage_trash() returns void
language sql security definer set search_path = '' as $$
  delete from public.storage_trash where done_at < now() - interval '90 days'
$$;

revoke execute on function private.erase_account(uuid), private.erase_deleted_accounts(), private.kick_storage_trash(),
  private.purge_storage_trash(), private.erase_after_days() from public, anon, authenticated;
revoke execute on function public.storage_trash_claim(integer), public.storage_trash_done(text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.storage_trash_claim(integer), public.storage_trash_done(text, text, boolean, text) to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('bizz-erase-accounts', '41 4 * * *', 'select private.erase_deleted_accounts(); select private.purge_storage_trash()');
    perform cron.schedule('bizz-storage-trash', '*/15 * * * *', 'select private.kick_storage_trash()');
  end if;
end $$;
