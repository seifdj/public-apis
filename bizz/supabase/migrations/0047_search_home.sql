-- Bizz: the search home, before anything is typed (2026-12-06).
-- 1. search_category_counts: per active category, how many posts can be found around the place
--    (« Food et pâtisserie · 23 annonces »). Same visibility rules as search_posts; no place = everywhere.
-- 2. search_trends: « Tendances près de toi », the hashtags with the most life around the place: each
--    post counts for 1 plus its likes, saves (x2), conversations (x2) and views (/25), fading over
--    about ten days since it was published or bumped. A tag must be used by at least two shops, so
--    one seller cannot make a trend alone. Both run as the caller.

create function public.search_category_counts(
  p_lat double precision default null,
  p_lng double precision default null,
  p_city_id integer default null,
  p_radius_km integer default null
) returns table (category_id smallint, n integer)
language sql stable set search_path = '' as $$
  with params as (select private.search_origin(p_lat, p_lng, p_city_id) as origin)
  select p.category_id, count(*)::integer
    from public.posts p
    join public.categories c on c.id = p.category_id and c.is_active
    cross join params
   where p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
     and not p.is_showcase
     and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
     and (p_radius_km is null or params.origin is null
          or extensions.ST_DWithin(p.location, params.origin, least(greatest(p_radius_km, 1), 500) * 1000))
   group by p.category_id
$$;

create function public.search_trends(
  p_lat double precision default null,
  p_lng double precision default null,
  p_city_id integer default null,
  p_radius_km integer default null,
  p_limit integer default 5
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

revoke execute on function public.search_category_counts(double precision, double precision, integer, integer) from public, anon;
grant execute on function public.search_category_counts(double precision, double precision, integer, integer) to authenticated;
revoke execute on function public.search_trends(double precision, double precision, integer, integer, integer) from public, anon;
grant execute on function public.search_trends(double precision, double precision, integer, integer, integer) to authenticated;
