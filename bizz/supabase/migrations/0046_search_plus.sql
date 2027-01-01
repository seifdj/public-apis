-- Bizz: a more complete search, closer to the classifieds sites people know (2026-12-06).
-- 1. search_posts: optional `p_since_hours` (published or bumped in the last N hours) and `total_count`,
--    the number of matching posts before paging, so the results screen shows « 128 annonces ».
--    The new parameter comes last: existing positional calls keep working.
-- 2. search_suggest: while typing, the categories where the words are found, with how many posts
--    (« iphone dans High-tech (12) »). Same matching rules and visibility as search_posts; runs as the caller.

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
  p_delivery boolean default null,
  p_since_hours integer default null
) returns table (
  id uuid, shop_id uuid, author_id uuid, type public.post_type, title text, description text, hashtags text[],
  price_mode public.price_mode, price_cents integer, status public.post_status, category_id smallint,
  city_id integer, city_name text, department text, published_at timestamptz, likes_count integer, saves_count integer,
  media jsonb, shop_slug text, shop_name text, shop_avatar_url text, shop_is_founder boolean,
  liked boolean, saved boolean, following boolean, distance_km numeric, rank_ts timestamptz, delivery text, delivery_free boolean,
  total_count bigint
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

revoke execute on function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean, integer) from public, anon;
grant execute on function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean, integer) to authenticated;

create function public.search_suggest(p_query text) returns table (category_id smallint, label text, n integer)
language sql stable set search_path = '' as $$
  with params as (select private.immutable_unaccent(lower(nullif(btrim(coalesce(p_query, '')), ''))) as q)
  select c.id, c.label, count(*)::integer
    from public.posts p
    join public.categories c on c.id = p.category_id and c.is_active
    cross join params
   where params.q is not null and length(params.q) >= 2
     and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
     and not p.is_showcase
     and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
     and (p.search_vector @@ websearch_to_tsquery('french'::regconfig, params.q)
          or extensions.word_similarity(params.q, private.immutable_unaccent(lower(p.title || ' ' || array_to_string(p.hashtags, ' ')))) >= 0.45)
   group by c.id, c.label
   order by count(*) desc, c.label
   limit 3
$$;

revoke execute on function public.search_suggest(text) from public, anon;
grant execute on function public.search_suggest(text) to authenticated;
