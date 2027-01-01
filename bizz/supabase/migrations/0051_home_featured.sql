-- 0051_home_featured.sql — « À la une » on the home: the most active shops of the last 7 days around
-- the place, each with what its card shows: its main category and the pictures of its latest posts.
--
-- Same activity as top_shops (views + 3 x messages + 5 x new followers, read from shop_stats_daily),
-- same tie-breaks, so « À la une » and the Top never contradict each other. `rank` is the position in
-- that order around the place. Left out: the caller's own shop, blocked sellers, and shops with no post
-- that can be seen right now (a card needs at least one picture).
-- covers: up to 3 posts, newest first: [{post_id, kind, storage_path, playback_id}] (first media of each).

create function public.home_featured(
  p_lat double precision default null,
  p_lng double precision default null,
  p_city_id integer default null,
  p_radius_km integer default null,
  p_limit integer default 6
) returns table (
  rank integer, id uuid, slug text, name text, avatar_url text, is_founder boolean,
  city_name text, distance_km numeric, followers_count integer, rating_avg numeric, rating_count integer,
  following boolean, category_slug text, category_label text, covers jsonb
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
  live as (
    select p.id, p.shop_id, p.category_id, coalesce(p.bumped_at, p.published_at) as shown_at
      from public.posts p
     where p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
       and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
       and exists (select 1 from public.post_media m where m.post_id = p.id)
  ),
  ranked as (
    select s.id, s.slug::text as slug, s.name, s.avatar_url, s.is_founder, c.name as city_name,
           round((extensions.ST_Distance(s.location, params.origin) / 1000.0)::numeric, 1) as distance_km,
           s.followers_count, s.rating_avg, s.rating_count,
           exists (select 1 from public.follows f where f.follower_id = params.uid and f.shop_id = s.id) as following,
           row_number() over (order by coalesce(a.views, 0) + 3 * coalesce(a.messages, 0) + 5 * coalesce(a.new_followers, 0) desc,
                                       s.followers_count desc, s.posts_count desc, s.created_at) as position
      from public.shops s
      join public.cities c on c.id = s.city_id
      cross join params
      left join activity a on a.shop_id = s.id
     where s.status = 'active' and s.deleted_at is null
       and params.uid is not null
       and s.owner_id <> params.uid
       and not private.is_blocked_between(params.uid, s.owner_id)
       and exists (select 1 from live l where l.shop_id = s.id)
       and (p_radius_km is null or params.origin is null
            or extensions.ST_DWithin(s.location, params.origin, least(greatest(p_radius_km, 1), 500) * 1000))
  )
  select r.position::integer, r.id, r.slug, r.name, r.avatar_url, r.is_founder, r.city_name, r.distance_km,
         r.followers_count, r.rating_avg, r.rating_count, r.following, main.slug, main.label,
         (select jsonb_agg(jsonb_build_object('post_id', x.id, 'kind', x.kind, 'storage_path', x.storage_path, 'playback_id', x.mux_playback_id) order by x.shown_at desc, x.id)
            from (select l.id, l.shown_at, m.kind, m.storage_path, m.mux_playback_id
                    from live l
                    join lateral (select pm.kind, pm.storage_path, pm.mux_playback_id from public.post_media pm where pm.post_id = l.id order by pm.position limit 1) m on true
                   where l.shop_id = r.id
                   order by l.shown_at desc, l.id
                   limit 3) x)
    from ranked r
    left join lateral (
      select cat.slug, cat.label
        from live l
        join public.categories cat on cat.id = l.category_id
       where l.shop_id = r.id
       group by cat.id, cat.slug, cat.label, cat.sort_order
       order by count(*) desc, cat.sort_order
       limit 1
    ) main on true
   order by r.position
   limit least(greatest(coalesce(p_limit, 6), 1), 10)
$$;

revoke execute on function public.home_featured(double precision, double precision, integer, integer, integer) from public, anon;
grant execute on function public.home_featured(double precision, double precision, integer, integer, integer) to authenticated;
