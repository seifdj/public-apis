-- 0019_showcase.sql — Shop showcase ("vitrine").
--
-- A seller can add articles straight to the showcase of the shop, without publishing them in the feed.
-- A showcase article is a post with is_showcase = true: same photos, page, likes, saves, messages,
-- reports and statistics as a publication. What differs:
--   * it does not consume the publication quota; the showcase is capped instead (showcase.max_items);
--   * it never expires (the seller removes it);
--   * it only appears on the shop page: not in the feed, the drops of the day, search or search alerts.

alter table public.posts add column is_showcase boolean not null default false;
create index posts_shop_showcase on public.posts (shop_id) where is_showcase and deleted_at is null;

insert into public.app_settings (key, value, description) values
  ('showcase.max_items', '12', 'Nombre maximum d''articles dans la vitrine d''une boutique')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Publishing: `"showcase": true` in the payload adds to the showcase instead of the feed.
-- ---------------------------------------------------------------------------
create or replace function public.create_post(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_shop public.shops%rowtype;
  v_post_id uuid;
  v_flag text;
  v_showcase boolean := coalesce((p->>'showcase')::boolean, false);
  v_max integer;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;

  -- 1. Account prerequisites
  select * into v_profile from public.profiles where id = v_uid and deleted_at is null;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;
  if v_profile.suspended_until is not null and v_profile.suspended_until > now() then raise exception 'ACCOUNT_SUSPENDED'; end if;
  select * into v_shop from public.shops where owner_id = v_uid and deleted_at is null;
  if not found then raise exception 'NO_SHOP'; end if;
  if v_shop.status <> 'active' then raise exception 'SHOP_SUSPENDED'; end if;
  if not v_profile.phone_verified then raise exception 'PHONE_NOT_VERIFIED'; end if;

  -- 2. Content
  perform private.check_post_fields(p);

  -- 3. A publication consumes the quota (locks, consumes, or raises QUOTA_EXCEEDED; rolled back with the
  --    rest on any later error). A showcase article does not: it is limited by the size of the showcase.
  if v_showcase then
    perform 1 from public.shops s where s.id = v_shop.id for update;   -- one addition at a time per shop
    v_max := coalesce((private.setting('showcase.max_items'))::int, 12);
    if (select count(*) from public.posts x where x.shop_id = v_shop.id and x.is_showcase and x.deleted_at is null) >= v_max then raise exception 'SHOWCASE_FULL'; end if;
  else
    perform private.consume_post_quota(v_uid);
  end if;

  -- 4. Insert (location is filled from the city by trigger)
  insert into public.posts (shop_id, author_id, type, title, description, hashtags, price_mode, price_cents, category_id, city_id, location, is_showcase, expires_at)
  values (v_shop.id, v_uid, (p->>'type')::public.post_type, btrim(p->>'title'), nullif(btrim(coalesce(p->>'description', '')), ''),
          private.sanitize_hashtags(array(select jsonb_array_elements_text(coalesce(p->'hashtags', '[]'::jsonb)))),
          coalesce(p->>'price_mode', 'fixed')::public.price_mode,
          case when coalesce(p->>'price_mode', 'fixed') = 'fixed' then (p->>'price_cents')::integer end,
          (p->>'category_id')::smallint, (p->>'city_id')::integer, v_shop.location, v_showcase,
          case when v_showcase then now() + interval '100 years'   -- a showcase article stays until its seller removes it
               else now() + make_interval(days => coalesce((private.setting('quota.post_expiry_days'))::int, 60)) end)
  returning id into v_post_id;

  perform private.set_post_media(v_post_id, v_uid, p->'media');

  -- 5. "flag" keywords publish the post but queue it for the moderation team (step 10).
  v_flag := private.find_banned_keyword(coalesce(p->>'title', '') || ' ' || coalesce(p->>'description', ''), 'flag');
  if v_flag is not null then
    insert into private.job_queue (kind, payload) values ('keyword_flag', jsonb_build_object('post_id', v_post_id, 'term', v_flag));
  end if;

  return v_post_id;
end $$;

/** How full my showcase is. */
create or replace function public.showcase_allowance()
returns table (used integer, max_items integer)
language sql stable security definer set search_path = '' as $$
  select (select count(*)::integer from public.posts p join public.shops s on s.id = p.shop_id
           where s.owner_id = (select auth.uid()) and s.deleted_at is null and p.is_showcase and p.deleted_at is null),
         coalesce((private.setting('showcase.max_items'))::integer, 12)
$$;

-- No search alert for a showcase article.
create or replace function private.posts_queue_alerts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_showcase then
    insert into private.job_queue (kind, payload) values ('search_alert_match', jsonb_build_object('post_id', new.id));
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------------
-- Feed, drops and search leave showcase articles out (same signatures, so the grants are kept).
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
         coalesce((select jsonb_agg(jsonb_build_object('storage_path', m.storage_path, 'width', m.width, 'height', m.height) order by m.position)
                     from public.post_media m where m.post_id = r.id and m.kind = 'image'), '[]'::jsonb),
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

create or replace function public.drops_today()
returns table (shop_id uuid, slug text, name text, avatar_url text, posts_today integer, latest_post_id uuid)
language sql stable set search_path = '' as $$
  select s.id, s.slug::text, s.name, s.avatar_url, count(*)::int, (array_agg(p.id order by p.published_at desc))[1]
    from public.follows f
    join public.shops s on s.id = f.shop_id
    join public.posts p on p.shop_id = s.id
   where f.follower_id = (select auth.uid())
     and p.deleted_at is null and p.visibility = 'visible' and p.status <> 'expired' and p.expires_at > now()
     and not p.is_showcase
     and (p.published_at at time zone 'Europe/Paris')::date = private.paris_today()
   group by s.id
   order by max(p.published_at) desc
   limit 30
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
         coalesce((select jsonb_agg(jsonb_build_object('storage_path', pm.storage_path, 'width', pm.width, 'height', pm.height) order by pm.position)
                     from public.post_media pm where pm.post_id = m.id and pm.kind = 'image'), '[]'::jsonb),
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

revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.showcase_allowance() to authenticated;
