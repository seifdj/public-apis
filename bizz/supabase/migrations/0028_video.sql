-- Step 13: video. One publication is 1 to 10 photos OR one video of 60 seconds at most.
--
-- The file never goes through Supabase. The edge function `mux-upload` asks Mux for a direct upload
-- link and records it in `video_uploads` for the caller; the app sends the file straight to Mux; the
-- edge function `mux-webhook` then reports what Mux did with it through `video_event()`.
-- `post_media` already has the Mux columns since 0009. What this migration adds:
--   - `video_uploads`: who asked for which upload, and what became of it (so that a publication can
--     only use a video its own author uploaded, and so that a video ready before the publication is
--     written is not lost);
--   - `set_post_media` checks that ownership and copies the state of the upload;
--   - `video_event()`, for the webhook only;
--   - `video_settings()`, so the app knows whether video is on;
--   - the feed and the search return videos too, and leave out a publication whose video is not ready;
--   - a publication cannot go online while its video is not ready.

-- ---------------------------------------------------------------------------
-- Uploads
-- ---------------------------------------------------------------------------
create table public.video_uploads (
  upload_id   text primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  asset_id    text,
  playback_id text,
  state       public.video_state not null default 'uploading',
  duration_s  numeric(6,2),
  error       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index video_uploads_user_idx on public.video_uploads (user_id, created_at desc);
create index video_uploads_asset_idx on public.video_uploads (asset_id) where asset_id is not null;
create index post_media_upload_idx on public.post_media (mux_upload_id) where mux_upload_id is not null;

alter table public.video_uploads enable row level security;
revoke all on public.video_uploads from anon, authenticated;
grant select on public.video_uploads to authenticated;
create policy video_uploads_select_own on public.video_uploads for select to authenticated
  using (user_id = (select auth.uid()));
-- written by the edge functions only (service role)
grant select, insert, update on public.video_uploads to service_role;

-- ---------------------------------------------------------------------------
-- Media of a post: photos must be in the author's folder, a video must be the author's own upload.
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
-- What Mux reports (called by the edge function `mux-webhook` with the service role).
-- States only move forward: uploading -> processing -> ready; errored is final.
-- ---------------------------------------------------------------------------
create or replace function public.video_event(
  p_upload_id text, p_asset_id text, p_playback_id text, p_state public.video_state,
  p_duration numeric default null, p_error text default null
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_upload public.video_uploads;
  v_state public.video_state;
  v_post record;
begin
  select * into v_upload from public.video_uploads u
   where u.upload_id = p_upload_id or (p_asset_id is not null and u.asset_id = p_asset_id)
   order by (u.upload_id = p_upload_id) desc limit 1 for update;
  if not found then return false; end if;   -- not an upload of this app

  v_state := case
    when v_upload.state = 'errored' then 'errored'
    when p_state = 'errored' then 'errored'
    when v_upload.state = 'ready' then 'ready'
    when p_state = 'ready' then 'ready'
    when p_state = 'processing' or v_upload.state = 'processing' then 'processing'
    else 'uploading' end::public.video_state;

  update public.video_uploads
     set asset_id = coalesce(p_asset_id, asset_id), playback_id = coalesce(p_playback_id, playback_id), state = v_state,
         duration_s = coalesce(case when p_duration is not null then least(p_duration, 9999) end, duration_s), error = coalesce(left(p_error, 300), error), updated_at = now()
   where upload_id = v_upload.upload_id;
  update public.post_media
     set mux_asset_id = coalesce(p_asset_id, mux_asset_id), mux_playback_id = coalesce(p_playback_id, mux_playback_id), video_state = v_state,
         duration_s = coalesce(case when p_duration is not null then least(p_duration, 9999) end, duration_s)
   where mux_upload_id = v_upload.upload_id;

  -- the author learns that the video failed, once
  if v_state = 'errored' and v_upload.state <> 'errored' then
    for v_post in select p.id, p.author_id, p.title from public.post_media pm join public.posts p on p.id = pm.post_id
                   where pm.mux_upload_id = v_upload.upload_id and p.deleted_at is null loop
      insert into public.notifications (user_id, kind, title, body, data)
      values (v_post.author_id, 'system', 'Vidéo refusée', 'La vidéo de « ' || left(v_post.title, 60) || ' » n''a pas pu être traitée. Remplace-la depuis la publication.',
              jsonb_build_object('post_id', v_post.id));
    end loop;
  end if;
  return true;
end $$;

-- ---------------------------------------------------------------------------
-- What the app needs to know before offering to publish a video.
-- ---------------------------------------------------------------------------
create or replace function public.video_settings() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('enabled', coalesce((private.setting('features.video'))::boolean, false), 'max_seconds', 60)
$$;

-- ---------------------------------------------------------------------------
-- A publication does not go online while its video is not ready (a moderator who validates too
-- early gets VIDEO_NOT_READY). A publication created online directly (validation off, or an admin)
-- stays out of the feed and the search until then, see below.
-- ---------------------------------------------------------------------------
create or replace function private.posts_video_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.visibility = 'visible' and old.visibility is distinct from 'visible'
     and exists (select 1 from public.post_media m where m.post_id = new.id and m.kind = 'video' and m.video_state is distinct from 'ready') then
    raise exception 'VIDEO_NOT_READY';
  end if;
  return new;
end $$;
create trigger posts_video_guard before update of visibility on public.posts
  for each row execute function private.posts_video_guard();

-- ---------------------------------------------------------------------------
-- Feed and search: media now say what they are (photo or video, with the Mux playback id), and a
-- publication whose video is not ready is left out. Same signatures, so the grants are kept.
-- ---------------------------------------------------------------------------
create or replace function public.feed(
  p_tab text default 'for_you',
  p_limit integer default 10,
  p_cursor_ts timestamptz default null,
  p_cursor_id uuid default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km integer default 30,
  p_city_id integer default null
) returns table (
  id uuid, shop_id uuid, author_id uuid, type public.post_type, title text, description text, hashtags text[],
  price_mode public.price_mode, price_cents integer, status public.post_status, category_id smallint,
  city_id integer, city_name text, department text, published_at timestamptz, likes_count integer, saves_count integer,
  media jsonb, shop_slug text, shop_name text, shop_avatar_url text, shop_is_founder boolean,
  liked boolean, saved boolean, following boolean, distance_km numeric, rank_ts timestamptz
)
language sql stable set search_path = '' as $$
  with me as (
    select (select auth.uid()) as uid,
           private.search_origin(p_lat, p_lng, p_city_id) as origin
  ),
  interests as (   -- categories of what I follow, liked or saved
    select distinct p2.category_id
      from public.posts p2, me
     where p2.shop_id in (select f.shop_id from public.follows f where f.follower_id = me.uid)
        or p2.id in (select l.post_id from public.likes l where l.user_id = me.uid)
        or p2.id in (select s.post_id from public.saves s where s.user_id = me.uid)
  ),
  cand as (
    select p.id, p.shop_id, p.author_id, p.type, p.title, p.description, p.hashtags, p.price_mode, p.price_cents, p.status,
           p.category_id, p.city_id, p.published_at, p.bumped_at, p.likes_count, p.saves_count,
           extensions.ST_Distance(p.location, me.origin) as dist_m,
           exists (select 1 from public.follows f where f.follower_id = me.uid and f.shop_id = p.shop_id) as following,
           me.uid as uid
      from public.posts p, me
     where p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
       and not p.is_showcase
       and p.author_id <> me.uid
       and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
       and (p_tab <> 'following' or exists (select 1 from public.follows f where f.follower_id = me.uid and f.shop_id = p.shop_id))
       and (p_tab <> 'nearby' or (me.origin is not null and extensions.ST_DWithin(p.location, me.origin, least(greatest(p_radius_km, 1), 200) * 1000)))
  ),
  ranked as (
    select c.*,
           c.bumped_at
           + case when p_tab = 'for_you' and c.category_id in (select i.category_id from interests i) then interval '12 hours' else interval '0' end
           + case when p_tab = 'for_you' and c.following then interval '6 hours' else interval '0' end
           + case when p_tab = 'for_you' and c.dist_m is not null
                  then make_interval(secs => 86400 * greatest(0::double precision, 1 - c.dist_m / 50000.0)) else interval '0' end
           as rank_ts
      from cand c
  )
  select r.id, r.shop_id, r.author_id, r.type, r.title, r.description, r.hashtags, r.price_mode, r.price_cents, r.status, r.category_id,
         r.city_id, ci.name, ci.department, r.published_at, r.likes_count, r.saves_count,
         coalesce((select jsonb_agg(jsonb_build_object('kind', m.kind, 'storage_path', m.storage_path, 'width', m.width, 'height', m.height,
                                                 'playback_id', m.mux_playback_id, 'duration_s', m.duration_s) order by m.position)
                     from public.post_media m where m.post_id = r.id), '[]'::jsonb),
         s.slug::text, s.name, s.avatar_url, s.is_founder,
         exists (select 1 from public.likes l where l.user_id = r.uid and l.post_id = r.id),
         exists (select 1 from public.saves sv where sv.user_id = r.uid and sv.post_id = r.id),
         r.following,
         round((r.dist_m / 1000.0)::numeric, 1),
         r.rank_ts
    from ranked r
    join public.shops s on s.id = r.shop_id
    join public.cities ci on ci.id = r.city_id
   where p_cursor_ts is null or (r.rank_ts, r.id) < (p_cursor_ts, p_cursor_id)
   order by r.rank_ts desc, r.id desc
   limit least(greatest(coalesce(p_limit, 10), 1), 30)
$$;

create or replace function public.search_posts(
  p_query text default null,
  p_category_id smallint default null,
  p_type public.post_type default null,
  p_city_id integer default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km integer default null,
  p_price_min integer default null,
  p_price_max integer default null,
  p_min_rating numeric default null,
  p_sort text default 'relevance',
  p_limit integer default 24,
  p_offset integer default 0
) returns table (
  id uuid, shop_id uuid, author_id uuid, type public.post_type, title text, description text, hashtags text[],
  price_mode public.price_mode, price_cents integer, status public.post_status, category_id smallint,
  city_id integer, city_name text, department text, published_at timestamptz, likes_count integer, saves_count integer,
  media jsonb, shop_slug text, shop_name text, shop_avatar_url text, shop_is_founder boolean,
  liked boolean, saved boolean, following boolean, distance_km numeric, rank_ts timestamptz
)
language sql stable set search_path = '' as $$
  with params as (
    select (select auth.uid()) as uid,
           private.search_origin(p_lat, p_lng, p_city_id) as origin,
           private.immutable_unaccent(lower(nullif(btrim(coalesce(p_query, '')), ''))) as q
  ),
  matched as (
    select p.id, p.shop_id, p.author_id, p.type, p.title, p.description, p.hashtags, p.price_mode, p.price_cents, p.status,
           p.category_id, p.city_id, p.published_at, p.bumped_at, p.likes_count, p.saves_count,
           extensions.ST_Distance(p.location, params.origin) as dist_m,
           params.uid as uid,
           case when params.q is null then 0::real
                else ts_rank(p.search_vector, websearch_to_tsquery('french'::regconfig, params.q)) * 2
                     + extensions.word_similarity(params.q, private.immutable_unaccent(lower(p.title || ' ' || array_to_string(p.hashtags, ' '))))
           end as relevance
      from public.posts p
      join public.shops s on s.id = p.shop_id
      cross join params
     where p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
       and not p.is_showcase
       and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
       and (params.q is null
            or p.search_vector @@ websearch_to_tsquery('french'::regconfig, params.q)
            or extensions.word_similarity(params.q, private.immutable_unaccent(lower(p.title || ' ' || array_to_string(p.hashtags, ' ')))) >= 0.45
            or private.immutable_unaccent(lower(s.name)) like '%' || params.q || '%')
       and (p_category_id is null or p.category_id = p_category_id)
       and (p_type is null or p.type = p_type)
       and (p_price_min is null or p.price_cents >= p_price_min)
       and (p_price_max is null or p.price_cents <= p_price_max)
       and (p_min_rating is null or s.rating_avg >= p_min_rating)
       and (p_radius_km is null or (params.origin is not null
            and extensions.ST_DWithin(p.location, params.origin, least(greatest(p_radius_km, 1), 500) * 1000)))
  )
  select m.id, m.shop_id, m.author_id, m.type, m.title, m.description, m.hashtags, m.price_mode, m.price_cents, m.status, m.category_id,
         m.city_id, ci.name, ci.department, m.published_at, m.likes_count, m.saves_count,
         coalesce((select jsonb_agg(jsonb_build_object('kind', pm.kind, 'storage_path', pm.storage_path, 'width', pm.width, 'height', pm.height,
                                                 'playback_id', pm.mux_playback_id, 'duration_s', pm.duration_s) order by pm.position)
                     from public.post_media pm where pm.post_id = m.id), '[]'::jsonb),
         s.slug::text, s.name, s.avatar_url, s.is_founder,
         exists (select 1 from public.likes l where l.user_id = m.uid and l.post_id = m.id),
         exists (select 1 from public.saves sv where sv.user_id = m.uid and sv.post_id = m.id),
         exists (select 1 from public.follows f where f.follower_id = m.uid and f.shop_id = m.shop_id),
         round((m.dist_m / 1000.0)::numeric, 1),
         m.bumped_at
    from matched m
    join public.shops s on s.id = m.shop_id
    join public.cities ci on ci.id = m.city_id
   order by
     case when p_sort = 'price_asc' then m.price_cents end asc nulls last,
     case when p_sort = 'price_desc' then m.price_cents end desc nulls last,
     case when p_sort = 'distance' then m.dist_m end asc nulls last,
     case when p_sort = 'recent' then m.bumped_at end desc nulls last,
     round(m.relevance::numeric, 1) desc,
     (m.dist_m is not null and m.dist_m <= 50000) desc,
     m.bumped_at desc, m.id
   limit least(greatest(coalesce(p_limit, 24), 1), 48)
  offset greatest(coalesce(p_offset, 0), 0)
$$;

-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
revoke execute on function public.video_event(text, text, text, public.video_state, numeric, text) from authenticated;
grant execute on function public.video_event(text, text, text, public.video_state, numeric, text) to service_role;
grant execute on function public.video_settings() to authenticated;
