-- 0064: the search can keep what is open now (2026-12-24).
--
-- Shops say when they are open since 0061. « Ouvert maintenant » becomes a filter of the search and of the
-- directory of shops: a group in a car looking for somewhere to eat only wants what is open. A shop that did not
-- give its hours is left out of that filter (nobody knows), and so is a shop that is paused.
--
-- `search_posts` and `find_shops` are the functions of 0057 with one more parameter, `p_open_now`, and one more
-- condition. Their arguments change, so they are dropped and made again; nothing else in them moved.

/** Is a shop open at this instant, in the time of Paris? Hours are one range a day; a closing time before the
    opening time is after midnight. Not said, or paused: no. */
create or replace function private.shop_open_now(p_hours jsonb, p_paused_at timestamptz, p_back_on date) returns boolean
language sql stable set search_path = '' as $$
  with t as (
    select (now() at time zone 'Europe/Paris') as n
  ), d as (
    select n::date as today, n::time as clock,
           p_hours -> lower(to_char(n, 'Dy')) as h,
           p_hours -> lower(to_char(n - interval '1 day', 'Dy')) as y
      from t
  )
  select p_hours is not null
     and not (p_paused_at is not null and (p_back_on is null or p_back_on > today))
     and coalesce(
       -- still open from last night
       ((y ->> 1)::time < (y ->> 0)::time and clock < (y ->> 1)::time)
       -- or inside today's range (which may run past midnight)
       or (clock >= (h ->> 0)::time and ((h ->> 1)::time < (h ->> 0)::time or clock < (h ->> 1)::time)),
       false)
    from d
$$;
revoke all on function private.shop_open_now(jsonb, timestamptz, date) from public, anon;
grant execute on function private.shop_open_now(jsonb, timestamptz, date) to authenticated, service_role;

drop function public.search_posts(p_query text, p_category_id smallint, p_type post_type, p_city_id integer, p_lat double precision, p_lng double precision, p_radius_km integer, p_price_min integer, p_price_max integer, p_min_rating numeric, p_sort text, p_limit integer, p_offset integer, p_delivery boolean, p_since_hours integer, p_types post_type[], p_subcategory_id smallint, p_audience audience, p_network text, p_kind text);
create function public.search_posts(p_query text DEFAULT NULL::text, p_category_id smallint DEFAULT NULL::smallint, p_type post_type DEFAULT NULL::post_type, p_city_id integer DEFAULT NULL::integer, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_radius_km integer DEFAULT NULL::integer, p_price_min integer DEFAULT NULL::integer, p_price_max integer DEFAULT NULL::integer, p_min_rating numeric DEFAULT NULL::numeric, p_sort text DEFAULT 'relevance'::text, p_limit integer DEFAULT 24, p_offset integer DEFAULT 0, p_delivery boolean DEFAULT NULL::boolean, p_since_hours integer DEFAULT NULL::integer, p_types post_type[] DEFAULT NULL::post_type[], p_subcategory_id smallint DEFAULT NULL::smallint, p_audience audience DEFAULT NULL::audience, p_network text DEFAULT NULL::text, p_kind text DEFAULT NULL::text, p_open_now boolean DEFAULT NULL::boolean)
 RETURNS TABLE(id uuid, shop_id uuid, author_id uuid, type post_type, title text, description text, hashtags text[], price_mode price_mode, price_cents integer, status post_status, category_id smallint, city_id integer, city_name text, department text, published_at timestamp with time zone, likes_count integer, saves_count integer, media jsonb, shop_slug text, shop_name text, shop_avatar_url text, shop_is_founder boolean, liked boolean, saved boolean, following boolean, distance_km numeric, rank_ts timestamp with time zone, delivery text, delivery_free boolean, total_count bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $$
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
       and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
       and (params.q is null
            -- 0056: the words can also be the category, the kind of offer (« location »), the shop or the city
            or private.post_search_doc(p.search_vector, p.category_id, p.subcategory_id, p.type, s.name, p.city_id) @@ websearch_to_tsquery('french'::regconfig, params.q)
            or extensions.word_similarity(params.q, private.immutable_unaccent(lower(p.title || ' ' || array_to_string(p.hashtags, ' ')))) >= 0.45
            or private.immutable_unaccent(lower(s.name)) like '%' || params.q || '%'
            -- 0054: « basket » finds the posts filed under « Baskets », whatever their title
            or exists (select 1 from public.categories sc
                         where sc.id = p.subcategory_id and private.immutable_unaccent(lower(sc.label)) like '%' || params.q || '%'))
       and (p_category_id is null or p.category_id = p_category_id)
       and (p_subcategory_id is null or p.subcategory_id = p_subcategory_id)
       -- « Femme » also shows what is for everyone (unisex), same for « Homme »
       and (p_audience is null or p.audience = p_audience or (p_audience <> 'unisex' and p.audience = 'unisex'))
       and (p_type is null or p.type = p_type)
       and (p_types is null or p.type = any (p_types))
       and (p_price_min is null or p.price_cents >= p_price_min)
       and (p_price_max is null or p.price_cents <= p_price_max)
       and (p_min_rating is null or s.rating_avg >= p_min_rating)
       -- 0057: only what is sold by shops present on a network, or of a kind (physical shop, online, at home)
       and (p_network is null or nullif(case p_network when 'snapchat' then s.snapchat when 'instagram' then s.instagram when 'tiktok' then s.tiktok when 'whatsapp' then s.whatsapp end, '') is not null)
       and (p_kind is null or p_kind = any (s.kinds))
       and (p_open_now is not true or private.shop_open_now(s.hours, s.paused_at, s.back_on))
       and (p_delivery is not true or s.ships
            or (s.delivery_km is not null and params.origin is not null
                and extensions.ST_DWithin(s.location, params.origin, s.delivery_km * 1000)))
       and (p_since_hours is null or p.bumped_at >= now() - make_interval(hours => least(greatest(p_since_hours, 1), 720)))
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
         coalesce((m.delivers_here or m.ships) and m.delivery_fee_cents = 0, false),
         count(*) over ()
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
revoke all on function public.search_posts(p_query text, p_category_id smallint, p_type post_type, p_city_id integer, p_lat double precision, p_lng double precision, p_radius_km integer, p_price_min integer, p_price_max integer, p_min_rating numeric, p_sort text, p_limit integer, p_offset integer, p_delivery boolean, p_since_hours integer, p_types post_type[], p_subcategory_id smallint, p_audience audience, p_network text, p_kind text, p_open_now boolean) from public, anon;
grant execute on function public.search_posts(p_query text, p_category_id smallint, p_type post_type, p_city_id integer, p_lat double precision, p_lng double precision, p_radius_km integer, p_price_min integer, p_price_max integer, p_min_rating numeric, p_sort text, p_limit integer, p_offset integer, p_delivery boolean, p_since_hours integer, p_types post_type[], p_subcategory_id smallint, p_audience audience, p_network text, p_kind text, p_open_now boolean) to authenticated, service_role;

drop function public.find_shops(p_query text, p_city_id integer, p_lat double precision, p_lng double precision, p_radius_km integer, p_category_id smallint, p_limit integer, p_type post_type, p_types post_type[], p_network text, p_kind text);
create function public.find_shops(p_query text DEFAULT NULL::text, p_city_id integer DEFAULT NULL::integer, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_radius_km integer DEFAULT 30, p_category_id smallint DEFAULT NULL::smallint, p_limit integer DEFAULT 20, p_type post_type DEFAULT NULL::post_type, p_types post_type[] DEFAULT NULL::post_type[], p_network text DEFAULT NULL::text, p_kind text DEFAULT NULL::text, p_open_now boolean DEFAULT NULL::boolean)
 RETURNS TABLE(id uuid, slug text, name text, avatar_url text, bio text, is_founder boolean, owner_id uuid, city_name text, department text, distance_km numeric, posts_count integer, followers_count integer, rating_avg numeric, rating_count integer, following boolean, delivery text, delivery_free boolean, offer_types post_type[], specialties smallint[], kinds text[], networks text[], previews text[])
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $$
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
         coalesce((s.delivers_here or s.ships) and s.delivery_fee_cents = 0, false),
         s.offer_types, s.specialties, s.kinds,
         -- where the seller already sells: shown on the row, and what the network filter reads
         array_remove(array[case when nullif(s.snapchat, '') is not null then 'snapchat' end,
                            case when nullif(s.instagram, '') is not null then 'instagram' end,
                            case when nullif(s.tiktok, '') is not null then 'tiktok' end,
                            case when nullif(s.whatsapp, '') is not null then 'whatsapp' end], null),
         -- up to three photos of what the shop has online, its showcase first
         coalesce((select (array_agg(x.path))[1:3] from (
                     select (select pm.storage_path from public.post_media pm
                              where pm.post_id = p.id and pm.kind = 'image' and pm.storage_path is not null order by pm.position limit 1) as path
                       from public.posts p
                      where p.shop_id = s.id and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available'
                        and (p.is_showcase or p.expires_at > now())
                      order by p.is_showcase desc, p.bumped_at desc
                      limit 6) x where x.path is not null), '{}'::text[])
    from found s
    join public.cities c on c.id = s.city_id
   where case when s.q is not null
              -- by its name: wherever it is
              then private.immutable_unaccent(lower(s.name)) like '%' || s.q || '%'
                   or s.slug::text like '%' || replace(s.q, ' ', '_') || '%'
                   or extensions.word_similarity(s.q, private.immutable_unaccent(lower(s.name))) >= 0.5
                   -- 0056: by what it says and sells (bio, tagline, showcase, posts in progress), around the place
                   or ((private.immutable_unaccent(lower(coalesce(s.bio, '') || ' ' || coalesce(s.tagline, ''))) like '%' || s.q || '%'
                        or exists (select 1 from public.categories c
                                    where c.id = any (s.specialties) and private.immutable_unaccent(lower(c.label)) like '%' || s.q || '%')
                        or exists (select 1 from public.posts p
                                    where p.shop_id = s.id and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available'
                                      and (p.is_showcase or p.expires_at > now())
                                      and private.post_search_doc(p.search_vector, p.category_id, p.subcategory_id, p.type, s.name, p.city_id) @@ websearch_to_tsquery('french'::regconfig, s.q)))
                       and (p_radius_km is null or s.origin is null or s.delivers_here or s.ships
                            or extensions.ST_DWithin(s.location, s.origin, least(greatest(p_radius_km, 1), 500) * 1000)))
              -- without words: the shops around that have something to show, a showcase article counts
              else (s.posts_count > 0 or cardinality(s.specialties) > 0
                    or exists (select 1 from public.posts p
                                where p.shop_id = s.id and p.is_showcase and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available'))
                   and (p_radius_km is null or s.origin is null or s.delivers_here
                        or extensions.ST_DWithin(s.location, s.origin, least(greatest(p_radius_km, 1), 500) * 1000))
         end
     and (p_type is null or p_type = any (s.offer_types))
     and (p_types is null or s.offer_types && p_types)
     and (p_network is null or nullif(case p_network when 'snapchat' then s.snapchat when 'instagram' then s.instagram when 'tiktok' then s.tiktok when 'whatsapp' then s.whatsapp end, '') is not null)
     and (p_kind is null or p_kind = any (s.kinds))
     and (p_open_now is not true or private.shop_open_now(s.hours, s.paused_at, s.back_on))
     and (p_category_id is null or p_category_id = any (s.specialties) or exists (
            select 1 from public.posts p
             where p.shop_id = s.id and p.category_id = p_category_id and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available'
               and (p.is_showcase or p.expires_at > now())))
   order by
     case when s.q is not null then extensions.word_similarity(s.q, private.immutable_unaccent(lower(s.name))) end desc nulls last,
     extensions.ST_Distance(s.location, s.origin) asc nulls last,
     s.posts_count desc, s.id
   limit least(greatest(coalesce(p_limit, 20), 1), 50)
$$;
revoke all on function public.find_shops(p_query text, p_city_id integer, p_lat double precision, p_lng double precision, p_radius_km integer, p_category_id smallint, p_limit integer, p_type post_type, p_types post_type[], p_network text, p_kind text, p_open_now boolean) from public, anon;
grant execute on function public.find_shops(p_query text, p_city_id integer, p_lat double precision, p_lng double precision, p_radius_km integer, p_category_id smallint, p_limit integer, p_type post_type, p_types post_type[], p_network text, p_kind text, p_open_now boolean) to authenticated, service_role;
