-- 0041_mux_orphans.sql — Daily clean-up of the videos Mux keeps that the app does not know (owner's request, 2026-12-05).
--
-- Some files stay at Mux without any trace in the app (for instance test videos sent before 0036, whose
-- rows went away with their account). Once a day pg_cron wakes `mux-cleanup` with {"sweep": true}: the
-- function lists the assets at Mux and hands them to `video_orphans_mark`, which puts in the bin
-- (reason 'orphan') each asset that:
--   - was created at Mux more than 48 hours ago (an upload in progress is never touched);
--   - is not used by any publication (post_media.mux_asset_id / mux_upload_id);
--   - is not a known upload (video_uploads.asset_id / upload_id), whatever its state;
--   - is not already in the bin.
-- The bin is then emptied by the usual path (retries, 404 counts as deleted).

alter table public.video_trash drop constraint video_trash_reason_check;
alter table public.video_trash add constraint video_trash_reason_check
  check (reason in ('post_deleted', 'post_expired', 'unused', 'account_erased', 'orphan'));

/**
 * For `mux-cleanup`: p_assets is the list read at Mux, [{id, upload_id, created_at}] (created_at in
 * seconds since 1970, as Mux gives it). Puts the unknown ones in the bin; returns how many.
 */
create function public.video_orphans_mark(p_assets jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if p_assets is null or jsonb_typeof(p_assets) <> 'array' or jsonb_array_length(p_assets) > 5000 then
    raise exception 'INVALID_ASSETS';
  end if;
  insert into public.video_trash (asset_id, reason)
  select a.id, 'orphan'
    from (select nullif(e->>'id', '') as id, nullif(e->>'upload_id', '') as upload_id,
                 to_timestamp(nullif(e->>'created_at', '')::double precision) as created_at
            from jsonb_array_elements(p_assets) e) a
   where a.id is not null
     and a.created_at is not null
     and a.created_at < now() - interval '48 hours'
     and not exists (select 1 from public.post_media pm where pm.mux_asset_id = a.id)
     and not exists (select 1 from public.video_uploads u where u.asset_id = a.id)
     and (a.upload_id is null or (
              not exists (select 1 from public.video_uploads u where u.upload_id = a.upload_id)
          and not exists (select 1 from public.post_media pm where pm.mux_upload_id = a.upload_id)))
  on conflict (asset_id) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke execute on function public.video_orphans_mark(jsonb) from public, anon, authenticated;
grant execute on function public.video_orphans_mark(jsonb) to service_role;

/** Once a day: wake `mux-cleanup` with {"sweep": true}. Same address and secret as kick_video_trash. */
create function private.kick_mux_orphans() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if to_regproc('net.http_post') is null or to_regclass('vault.decrypted_secrets') is null then return false; end if;
  execute $q$select max(decrypted_secret) filter (where name = 'bizz_mux_cleanup_url'),
                    max(decrypted_secret) filter (where name = 'bizz_mux_cleanup_secret')
               from vault.decrypted_secrets
              where name in ('bizz_mux_cleanup_url', 'bizz_mux_cleanup_secret')$q$
    into v_url, v_secret;
  if v_url is null or v_secret is null then return false; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 120000)'
    using v_url, '{"sweep": true}'::jsonb, jsonb_build_object('Content-Type', 'application/json', 'x-bizz-secret', v_secret);
  return true;
exception when others then
  return false;
end $$;
revoke execute on function private.kick_mux_orphans() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('bizz-mux-orphans', '43 2 * * *', 'select private.kick_mux_orphans()');
  end if;
end $$;
