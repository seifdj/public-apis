-- Bizz: the video of a publication expired for more than 30 days is deleted at Mux too.
-- Nothing in the app puts an expired publication back online, so after 30 days its video only
-- costs storage. Its author still sees the publication, with "Vidéo supprimée" in place of the video:
-- once a file is deleted at Mux, its media rows lose their playback id and are marked errored.

alter table public.video_trash drop constraint video_trash_reason_check;
alter table public.video_trash add constraint video_trash_reason_check
  check (reason in ('post_deleted', 'post_expired', 'unused', 'account_erased'));

/** Puts in the bin every video that no live publication uses. Returns how many were added. */
create or replace function private.sweep_video_trash() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  insert into public.video_trash (asset_id, reason)
  select u.asset_id,
         case when exists (select 1 from public.post_media pm join public.posts p on p.id = pm.post_id
                            where pm.mux_upload_id = u.upload_id and p.deleted_at is not null) then 'post_deleted'
              when exists (select 1 from public.post_media pm where pm.mux_upload_id = u.upload_id) then 'post_expired'
              else 'unused' end
    from public.video_uploads u
   where u.asset_id is not null
     -- live: not deleted, and not expired for more than 30 days
     and not exists (select 1 from public.post_media pm join public.posts p on p.id = pm.post_id
                      where pm.mux_upload_id = u.upload_id and p.deleted_at is null
                        and not (p.status = 'expired' and p.expires_at < now() - interval '30 days'))
     and (u.created_at < now() - interval '24 hours'
          or exists (select 1 from public.post_media pm where pm.mux_upload_id = u.upload_id))
  on conflict (asset_id) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

/** For `mux-cleanup`: what Mux answered. Once the file is gone, the publication stops pointing to it. */
create or replace function public.video_trash_done(p_asset_id text, p_ok boolean, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.video_trash
     set done_at = case when p_ok then now() end, last_error = case when p_ok then null else left(p_error, 300) end
   where asset_id = p_asset_id;
  if p_ok then
    update public.post_media set video_state = 'errored', mux_playback_id = null where mux_asset_id = p_asset_id;
    update public.video_uploads set state = 'errored', playback_id = null, error = coalesce(error, 'deleted') where asset_id = p_asset_id;
  end if;
end $$;

-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function public.video_trash_done(text, boolean, text) from authenticated;
grant execute on function public.video_trash_done(text, boolean, text) to service_role;
