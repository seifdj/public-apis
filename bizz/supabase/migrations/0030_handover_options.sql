-- 0030. Options that save people a question.
--
-- * The shop can say what delivery costs, how fast it is, and how it is paid.
--   Everything is optional: what the seller leaves empty is simply not shown.
-- * "Use my position": the nearest place, so nobody has to type a city name.
-- * The shop directory says, like the feed, whether a shop delivers to the customer.

-- ---------------------------------------------------------------------------
-- 1. Shop options
-- ---------------------------------------------------------------------------
alter table public.shops
  add column delivery_fee_cents integer,                   -- 0 = free, null = not said
  add column delivery_free_from_cents integer,             -- free above that basket
  add column delivery_delay text,                          -- same_day | 24h | 48h | week | appointment
  add column payment_methods text[] not null default '{}', -- how the customer pays the seller (outside the app)
  add constraint shops_delivery_fee_range check (delivery_fee_cents is null or delivery_fee_cents between 0 and 100000),
  add constraint shops_delivery_free_from_range check (delivery_free_from_cents is null or delivery_free_from_cents between 100 and 1000000),
  add constraint shops_delivery_delay_known check (delivery_delay is null or delivery_delay in ('same_day', '24h', '48h', 'week', 'appointment')),
  add constraint shops_payment_methods_known check (
    payment_methods <@ array['cash', 'card', 'transfer', 'paypal', 'wero', 'lydia']::text[] and cardinality(payment_methods) <= 6);
grant update (delivery_fee_cents, delivery_free_from_cents, delivery_delay, payment_methods) on public.shops to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Nearest place to a position. In Paris, Lyon and Marseille it answers with the
--    arrondissement, never with the whole commune. Nothing beyond 50 km (abroad, at sea).
-- ---------------------------------------------------------------------------
create function public.nearest_city(p_lat double precision, p_lng double precision) returns setof public.cities
language sql stable set search_path = '' as $$
  with here as (
    select extensions.ST_SetSRID(extensions.ST_MakePoint(p_lng, p_lat), 4326)::extensions.geography as g
     where p_lat between -90 and 90 and p_lng between -180 and 180
  )
  select n.* from here, lateral (
    select c.* from public.cities c
     where not exists (select 1 from public.cities d where d.parent_id = c.id)
     order by c.location operator(extensions.<->) here.g
     limit 1
  ) n
  where extensions.ST_DWithin(n.location, here.g, 50000)
$$;

-- ---------------------------------------------------------------------------
-- 3. Shop directory: also the shops that deliver to me, and the same `delivery` flag as the feed.
-- ---------------------------------------------------------------------------
drop function public.find_shops(text, integer, double precision, double precision, integer, smallint, integer);
create function public.find_shops(
  p_query text default null,
  p_city_id integer default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km integer default 30,
  p_category_id smallint default null,
  p_limit integer default 20
) returns table (
  id uuid, slug text, name text, avatar_url text, bio text, is_founder boolean, owner_id uuid,
  city_name text, department text, distance_km numeric, posts_count integer, followers_count integer,
  rating_avg numeric, rating_count integer, following boolean, delivery text, delivery_free boolean
)
language sql stable set search_path = '' as $$
  with params as (
    select (select auth.uid()) as uid,
           private.search_origin(p_lat, p_lng, p_city_id) as origin,
           private.immutable_unaccent(lower(nullif(btrim(coalesce(p_query, '')), ''))) as q
  ),
  found as (
    select s.*, params.q, params.origin, params.uid,
           (s.delivery_km is not null and params.origin is not null
            and extensions.ST_DWithin(s.location, params.origin, s.delivery_km * 1000)) as delivers_here
      from public.shops s
      cross join params
     where s.status = 'active' and s.deleted_at is null and s.owner_id <> params.uid
  )
  select s.id, s.slug::text, s.name, s.avatar_url, s.bio, s.is_founder, s.owner_id,
         c.name, c.department,
         round((extensions.ST_Distance(s.location, s.origin) / 1000.0)::numeric, 1),
         s.posts_count, s.followers_count, s.rating_avg, s.rating_count,
         exists (select 1 from public.follows f where f.follower_id = s.uid and f.shop_id = s.id),
         case when s.delivers_here then 'local' when s.ships then 'ships' end,
         coalesce((s.delivers_here or s.ships) and s.delivery_fee_cents = 0, false)
    from found s
    join public.cities c on c.id = s.city_id
   where case when s.q is not null
              then private.immutable_unaccent(lower(s.name)) like '%' || s.q || '%'
                   or s.slug::text like '%' || replace(s.q, ' ', '_') || '%'
                   or extensions.word_similarity(s.q, private.immutable_unaccent(lower(s.name))) >= 0.5
              else s.posts_count > 0
                   and (p_radius_km is null or s.origin is null or s.delivers_here
                        or extensions.ST_DWithin(s.location, s.origin, least(greatest(p_radius_km, 1), 500) * 1000))
         end
     and (p_category_id is null or exists (
            select 1 from public.posts p
             where p.shop_id = s.id and p.category_id = p_category_id and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available'))
   order by
     case when s.q is not null then extensions.word_similarity(s.q, private.immutable_unaccent(lower(s.name))) end desc nulls last,
     extensions.ST_Distance(s.location, s.origin) asc nulls last,
     s.posts_count desc, s.id
   limit least(greatest(coalesce(p_limit, 20), 1), 50)
$$;

-- ---------------------------------------------------------------------------
-- 4. Feed and search: `delivery_free` = it can reach me and the shop says delivery is free.
-- ---------------------------------------------------------------------------
drop function public.feed(text, integer, timestamptz, uuid, double precision, double precision, integer, integer);
create function public.feed(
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
  liked boolean, saved boolean, following boolean, distance_km numeric, rank_ts timestamptz, delivery text, delivery_free boolean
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
           me.uid as uid,
           s.ships, s.delivery_fee_cents,
           (s.delivery_km is not null and me.origin is not null
            and extensions.ST_DWithin(s.location, me.origin, s.delivery_km * 1000)) as delivers_here
      from public.posts p
      join public.shops s on s.id = p.shop_id
      cross join me
     where p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
       and not p.is_showcase
       and p.author_id <> me.uid
       and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
       and (p_tab <> 'following' or exists (select 1 from public.follows f where f.follower_id = me.uid and f.shop_id = p.shop_id))
       and (p_tab <> 'nearby' or (me.origin is not null and (
              extensions.ST_DWithin(p.location, me.origin, least(greatest(p_radius_km, 1), 200) * 1000)
           or (s.delivery_km is not null and extensions.ST_DWithin(s.location, me.origin, s.delivery_km * 1000)))))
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
         r.rank_ts,
         case when r.delivers_here then 'local' when r.ships then 'ships' end,
         coalesce((r.delivers_here or r.ships) and r.delivery_fee_cents = 0, false)
    from ranked r
    join public.shops s on s.id = r.shop_id
    join public.cities ci on ci.id = r.city_id
   where p_cursor_ts is null or (r.rank_ts, r.id) < (p_cursor_ts, p_cursor_id)
   order by r.rank_ts desc, r.id desc
   limit least(greatest(coalesce(p_limit, 10), 1), 30)
$$;

drop function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean);
create function public.search_posts(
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
  p_offset integer default 0,
  p_delivery boolean default null
) returns table (
  id uuid, shop_id uuid, author_id uuid, type public.post_type, title text, description text, hashtags text[],
  price_mode public.price_mode, price_cents integer, status public.post_status, category_id smallint,
  city_id integer, city_name text, department text, published_at timestamptz, likes_count integer, saves_count integer,
  media jsonb, shop_slug text, shop_name text, shop_avatar_url text, shop_is_founder boolean,
  liked boolean, saved boolean, following boolean, distance_km numeric, rank_ts timestamptz, delivery text, delivery_free boolean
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
           s.ships, s.delivery_fee_cents,
           (s.delivery_km is not null and params.origin is not null
            and extensions.ST_DWithin(s.location, params.origin, s.delivery_km * 1000)) as delivers_here,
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
       and (p_delivery is not true or s.ships
            or (s.delivery_km is not null and params.origin is not null
                and extensions.ST_DWithin(s.location, params.origin, s.delivery_km * 1000)))
       and (p_radius_km is null or p_delivery is true or (params.origin is not null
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
         m.bumped_at,
         case when m.delivers_here then 'local' when m.ships then 'ships' end,
         coalesce((m.delivers_here or m.ships) and m.delivery_fee_cents = 0, false)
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
-- Grants + footer
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.nearest_city(double precision, double precision) to authenticated;
grant execute on function public.find_shops(text, integer, double precision, double precision, integer, smallint, integer) to authenticated;
grant execute on function public.feed(text, integer, timestamptz, uuid, double precision, double precision, integer, integer) to authenticated;
grant execute on function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean) to authenticated;
