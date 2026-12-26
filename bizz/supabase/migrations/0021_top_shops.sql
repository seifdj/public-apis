-- 0021_top_shops.sql — "Boutiques du moment": the shops ranked by their activity of the last 7 days.
--
-- Activity = views of the shop's articles + 3 x messages received from clients + 5 x new followers,
-- read from shop_stats_daily (refreshed every ten minutes). Shops with the same activity are ordered
-- by followers, then by number of articles. The score itself is not returned: only the rank is public.
-- p_radius_km limits the ranking to the shops around the place (GPS, chosen city, else profile city).

create or replace function public.top_shops(
  p_lat double precision default null,
  p_lng double precision default null,
  p_city_id integer default null,
  p_radius_km integer default null,
  p_limit integer default 20
) returns table (
  rank integer, id uuid, slug text, name text, avatar_url text, cover_url text, theme text, tagline text, is_founder boolean, owner_id uuid,
  city_name text, department text, distance_km numeric, posts_count integer, followers_count integer, new_followers integer,
  rating_avg numeric, rating_count integer, following boolean
)
language sql stable security definer set search_path = '' as $$
  with params as (
    select (select auth.uid()) as uid,
           private.search_origin(p_lat, p_lng, p_city_id) as origin,
           private.paris_today() - 6 as since
  ),
  activity as (
    select d.shop_id, sum(d.views) as views, sum(d.messages) as messages, sum(d.new_followers) as new_followers
      from public.shop_stats_daily d, params
     where d.day >= params.since
     group by d.shop_id
  ),
  ranked as (
    select s.id, s.slug::text as slug, s.name, s.avatar_url, s.cover_url, s.theme, s.tagline, s.is_founder, s.owner_id,
           c.name as city_name, c.department,
           round((extensions.ST_Distance(s.location, params.origin) / 1000.0)::numeric, 1) as distance_km,
           s.posts_count, s.followers_count, coalesce(a.new_followers, 0)::integer as new_followers,
           s.rating_avg, s.rating_count,
           exists (select 1 from public.follows f where f.follower_id = params.uid and f.shop_id = s.id) as following,
           row_number() over (order by coalesce(a.views, 0) + 3 * coalesce(a.messages, 0) + 5 * coalesce(a.new_followers, 0) desc,
                                       s.followers_count desc, s.posts_count desc, s.created_at) as position
      from public.shops s
      join public.cities c on c.id = s.city_id
      cross join params
      left join activity a on a.shop_id = s.id
     where s.status = 'active' and s.deleted_at is null and s.posts_count > 0
       and params.uid is not null
       and not private.is_blocked_between(params.uid, s.owner_id)
       and (p_radius_km is null or params.origin is null
            or extensions.ST_DWithin(s.location, params.origin, least(greatest(p_radius_km, 1), 500) * 1000))
  )
  select r.position::integer, r.id, r.slug, r.name, r.avatar_url, r.cover_url, r.theme, r.tagline, r.is_founder, r.owner_id,
         r.city_name, r.department, r.distance_km, r.posts_count, r.followers_count, r.new_followers,
         r.rating_avg, r.rating_count, r.following
    from ranked r
   order by r.position
   limit least(greatest(coalesce(p_limit, 20), 1), 50)
$$;

revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.top_shops(double precision, double precision, integer, integer, integer) to authenticated;
