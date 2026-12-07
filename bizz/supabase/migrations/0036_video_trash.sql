-- Bizz: videos nobody can watch any more are deleted at Mux, so that they stop costing storage.
--
-- A video goes to the bin (`video_trash`) when:
--   - its publication was deleted by its author (deleting a publication cannot be undone; a publication
--     refused or hidden by moderation is kept, since that decision can be reverted on appeal);
--   - it was uploaded more than 24 hours ago and no publication uses it (publication abandoned);
--   - its owner's account is erased for good (the upload rows go away with the profile).
-- Every 15 minutes pg_cron fills the bin, then wakes the edge function `mux-cleanup`, which deletes
-- the files at Mux and reports back. Its address and shared secret live in Supabase Vault
-- (`bizz_mux_cleanup_url`, `bizz_mux_cleanup_secret`); without them nothing is sent.
-- A video in the bin can no longer be attached to a publication.

create table public.video_trash (
  asset_id    text primary key,
  reason      text not null check (reason in ('post_deleted', 'unused', 'account_erased')),
  created_at  timestamptz not null default now(),
  attempts    smallint not null default 0,
  next_try_at timestamptz not null default now(),
  done_at     timestamptz,
  last_error  text
);
create index video_trash_due_idx on public.video_trash (next_try_at) where done_at is null;
alter table public.video_trash enable row level security;
revoke all on public.video_trash from anon, authenticated;
grant select on public.video_trash to service_role;

-- account erased: the upload rows disappear with the profile, their files must go too
create function private.video_upload_gone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.asset_id is not null then
    insert into public.video_trash (asset_id, reason) values (old.asset_id, 'account_erased') on conflict (asset_id) do nothing;
  end if;
  return old;
end $$;
create trigger video_uploads_gone after delete on public.video_uploads
  for each row execute function private.video_upload_gone();

/** Puts in the bin every video that no live publication uses. Returns how many were added. */
create function private.sweep_video_trash() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  insert into public.video_trash (asset_id, reason)
  select u.asset_id,
         case when exists (select 1 from public.post_media pm where pm.mux_upload_id = u.upload_id) then 'post_deleted' else 'unused' end
    from public.video_uploads u
   where u.asset_id is not null
     and not exists (select 1 from public.post_media pm join public.posts p on p.id = pm.post_id
                      where pm.mux_upload_id = u.upload_id and p.deleted_at is null)
     and (u.created_at < now() - interval '24 hours'
          or exists (select 1 from public.post_media pm where pm.mux_upload_id = u.upload_id))
  on conflict (asset_id) do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

/** For `mux-cleanup`: the next files to delete. Each one is tried again later if it fails, 10 times at most. */
create function public.video_trash_claim(p_limit integer default 20) returns setof text
language sql security definer set search_path = '' as $$
  update public.video_trash t
     set attempts = t.attempts + 1, next_try_at = now() + make_interval(mins => 15 * (t.attempts + 1))
   where t.asset_id in (select x.asset_id from public.video_trash x
                         where x.done_at is null and x.next_try_at <= now() and x.attempts < 10
                         order by x.created_at limit least(greatest(coalesce(p_limit, 20), 1), 100)
                         for update skip locked)
  returning t.asset_id
$$;

/** For `mux-cleanup`: what Mux answered. A file Mux no longer knows counts as deleted. */
create function public.video_trash_done(p_asset_id text, p_ok boolean, p_error text default null) returns void
language sql security definer set search_path = '' as $$
  update public.video_trash
     set done_at = case when p_ok then now() end, last_error = case when p_ok then null else left(p_error, 300) end
   where asset_id = p_asset_id
$$;

/** Every 15 minutes: fill the bin, then wake `mux-cleanup` if something is due. */
create function private.kick_video_trash() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  perform private.sweep_video_trash();
  if not exists (select 1 from public.video_trash where done_at is null and next_try_at <= now() and attempts < 10) then return false; end if;
  if to_regproc('net.http_post') is null or to_regclass('vault.decrypted_secrets') is null then return false; end if;
  execute $q$select max(decrypted_secret) filter (where name = 'bizz_mux_cleanup_url'),
                    max(decrypted_secret) filter (where name = 'bizz_mux_cleanup_secret')
               from vault.decrypted_secrets
              where name in ('bizz_mux_cleanup_url', 'bizz_mux_cleanup_secret')$q$
    into v_url, v_secret;
  if v_url is null or v_secret is null then return false; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 60000)'
    using v_url, '{}'::jsonb, jsonb_build_object('Content-Type', 'application/json', 'x-bizz-secret', v_secret);
  return true;
exception when others then
  return false;
end $$;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('bizz-video-trash', '*/15 * * * *', 'select private.kick_video_trash()');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Same as 0028, plus: a video in the bin cannot be attached any more.
-- ---------------------------------------------------------------------------
create or replace function private.set_post_media(p_post_id uuid, p_uid uuid, p_media jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_images int; v_videos int; v_total int;
  v_upload public.video_uploads;
begin
  if p_media is null or jsonb_typeof(p_media) <> 'array' then raise exception 'INVALID_MEDIA'; end if;
  select count(*), count(*) filter (where m->>'kind' = 'image'), count(*) filter (where m->>'kind' = 'video')
    into v_total, v_images, v_videos from jsonb_array_elements(p_media) m;
  if v_videos > 0 and not coalesce((private.setting('features.video'))::boolean, false) then raise exception 'VIDEO_DISABLED'; end if;
  if v_total <> v_images + v_videos or not ((v_images between 1 and 10 and v_videos = 0) or (v_videos = 1 and v_images = 0)) then
    raise exception 'INVALID_MEDIA';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_media) m
     where m->>'kind' = 'image'
       and (coalesce(m->>'storage_path', '') not like p_uid::text || '/%'
            or m->>'storage_path' like '%..%'
            or not exists (select 1 from storage.objects o where o.bucket_id = 'post-media' and o.name = m->>'storage_path'))
  ) then
    raise exception 'INVALID_MEDIA' using detail = 'file missing or outside the author folder';
  end if;
  if v_videos = 1 then
    select * into v_upload from public.video_uploads u where u.upload_id = p_media->0->>'mux_upload_id' and u.user_id = p_uid;
    if not found then raise exception 'INVALID_MEDIA' using detail = 'unknown video upload'; end if;
    if v_upload.state = 'errored' then raise exception 'VIDEO_FAILED'; end if;
    -- its file has been (or is about to be) deleted at Mux
    if exists (select 1 from public.video_trash t where t.asset_id = v_upload.asset_id) then raise exception 'VIDEO_FAILED'; end if;
    if exists (select 1 from public.post_media pm where pm.mux_upload_id = v_upload.upload_id and pm.post_id <> p_post_id) then
      raise exception 'INVALID_MEDIA' using detail = 'video already used by another publication';
    end if;
  end if;

  delete from public.post_media where post_id = p_post_id;
  insert into public.post_media (post_id, kind, position, storage_path, width, height, blurhash, mux_upload_id, mux_asset_id, mux_playback_id, video_state, duration_s)
  select p_post_id, (m->>'kind')::public.media_kind, (ord - 1)::smallint, m->>'storage_path',
         nullif(m->>'width', '')::integer, nullif(m->>'height', '')::integer, m->>'blurhash',
         case when m->>'kind' = 'video' then v_upload.upload_id end,
         case when m->>'kind' = 'video' then v_upload.asset_id end,
         case when m->>'kind' = 'video' then v_upload.playback_id end,
         case when m->>'kind' = 'video' then v_upload.state end,
         case when m->>'kind' = 'video' then v_upload.duration_s end
    from jsonb_array_elements(p_media) with ordinality as t(m, ord);
end $$;

-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function public.video_trash_claim(integer), public.video_trash_done(text, boolean, text) from authenticated;
grant execute on function public.video_trash_claim(integer), public.video_trash_done(text, boolean, text) to service_role;
