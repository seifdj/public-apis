-- Bizz: « Objets » and « Prestations » kept apart in the search (2026-12-06, maquette D).
-- The search home gets a switch « Tout / Objets / Prestations ». Objets = object + creation (what you buy),
-- Prestations = service + rental (what you book). Every search function takes an optional last
-- parameter `p_types` (the post types to keep; null = all), so existing calls keep working:
-- search_posts, search_suggest, find_shops (shops offering at least one of the types),
-- search_category_counts and search_trends. Bodies are otherwise unchanged (0031, 0046, 0047).

drop function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean, integer);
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
  p_since_hours integer default null,
  p_types public.post_type[] default null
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
       and (p_types is null or p.type = any (p_types))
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

revoke execute on function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean, integer, public.post_type[]) from public, anon;
grant execute on function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean, integer, public.post_type[]) to authenticated;

drop function public.search_suggest(text);
create function public.search_suggest(p_query text, p_types public.post_type[] default null) returns table (category_id smallint, label text, n integer)
language sql stable set search_path = '' as $$
  with params as (select private.immutable_unaccent(lower(nullif(btrim(coalesce(p_query, '')), ''))) as q)
  select c.id, c.label, count(*)::integer
    from public.posts p
    join public.categories c on c.id = p.category_id and c.is_active
    cross join params
   where params.q is not null and length(params.q) >= 2
     and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
     and not p.is_showcase
     and (p_types is null or p.type = any (p_types))
     and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
     and (p.search_vector @@ websearch_to_tsquery('french'::regconfig, params.q)
          or extensions.word_similarity(params.q, private.immutable_unaccent(lower(p.title || ' ' || array_to_string(p.hashtags, ' ')))) >= 0.45)
   group by c.id, c.label
   order by count(*) desc, c.label
   limit 3
$$;

revoke execute on function public.search_suggest(text, public.post_type[]) from public, anon;
grant execute on function public.search_suggest(text, public.post_type[]) to authenticated;

drop function public.find_shops(text, integer, double precision, double precision, integer, smallint, integer, public.post_type);
create function public.find_shops(
  p_query text default null,
  p_city_id integer default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km integer default 30,
  p_category_id smallint default null,
  p_limit integer default 20,
  p_type public.post_type default null,
  p_types public.post_type[] default null
) returns table (
  id uuid, slug text, name text, avatar_url text, bio text, is_founder boolean, owner_id uuid,
  city_name text, department text, distance_km numeric, posts_count integer, followers_count integer,
  rating_avg numeric, rating_count integer, following boolean, delivery text, delivery_free boolean, offer_types public.post_type[]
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
         coalesce((s.delivers_here or s.ships) and s.delivery_fee_cents = 0, false),
         s.offer_types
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
     and (p_type is null or p_type = any (s.offer_types))
     and (p_types is null or s.offer_types && p_types)
     and (p_category_id is null or exists (
            select 1 from public.posts p
             where p.shop_id = s.id and p.category_id = p_category_id and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available'))
   order by
     case when s.q is not null then extensions.word_similarity(s.q, private.immutable_unaccent(lower(s.name))) end desc nulls last,
     extensions.ST_Distance(s.location, s.origin) asc nulls last,
     s.posts_count desc, s.id
   limit least(greatest(coalesce(p_limit, 20), 1), 50)
$$;

revoke execute on function public.find_shops(text, integer, double precision, double precision, integer, smallint, integer, public.post_type, public.post_type[]) from public, anon;
grant execute on function public.find_shops(text, integer, double precision, double precision, integer, smallint, integer, public.post_type, public.post_type[]) to authenticated;

drop function public.search_category_counts(double precision, double precision, integer, integer);
create function public.search_category_counts(
  p_lat double precision default null,
  p_lng double precision default null,
  p_city_id integer default null,
  p_radius_km integer default null,
  p_types public.post_type[] default null
) returns table (category_id smallint, n integer)
language sql stable set search_path = '' as $$
  with params as (select private.search_origin(p_lat, p_lng, p_city_id) as origin)
  select p.category_id, count(*)::integer
    from public.posts p
    join public.categories c on c.id = p.category_id and c.is_active
    cross join params
   where p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
     and not p.is_showcase
     and (p_types is null or p.type = any (p_types))
     and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
     and (p_radius_km is null or params.origin is null
          or extensions.ST_DWithin(p.location, params.origin, least(greatest(p_radius_km, 1), 500) * 1000))
   group by p.category_id
$$;

revoke execute on function public.search_category_counts(double precision, double precision, integer, integer, public.post_type[]) from public, anon;
grant execute on function public.search_category_counts(double precision, double precision, integer, integer, public.post_type[]) to authenticated;

drop function public.search_trends(double precision, double precision, integer, integer, integer);
create function public.search_trends(
  p_lat double precision default null,
  p_lng double precision default null,
  p_city_id integer default null,
  p_radius_km integer default null,
  p_limit integer default 5,
  p_types public.post_type[] default null
) returns table (tag text, n integer)
language sql stable set search_path = '' as $$
  with params as (select private.search_origin(p_lat, p_lng, p_city_id) as origin),
  tagged as (
    select t.tag, p.shop_id,
           (1 + p.likes_count + 2 * p.saves_count + 2 * p.conversations_count + p.views_count / 25.0)
             * exp(-extract(epoch from (now() - coalesce(p.bumped_at, p.published_at))) / 864000.0) as score
      from public.posts p
      cross join params
      cross join lateral unnest(p.hashtags) as t(tag)
     where p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
       and not p.is_showcase
       and (p_types is null or p.type = any (p_types))
       and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
       and length(t.tag) >= 2
       and (p_radius_km is null or params.origin is null
            or extensions.ST_DWithin(p.location, params.origin, least(greatest(p_radius_km, 1), 500) * 1000))
  )
  select tag, count(*)::integer
    from tagged
   group by tag
  having count(distinct shop_id) >= 2
   order by sum(score) desc, count(*) desc, tag
   limit least(greatest(coalesce(p_limit, 5), 1), 10)
$$;

revoke execute on function public.search_trends(double precision, double precision, integer, integer, integer, public.post_type[]) from public, anon;
grant execute on function public.search_trends(double precision, double precision, integer, integer, integer, public.post_type[]) to authenticated;
