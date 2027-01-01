-- 0068_feed_zone.sql — The home shows one publication at a time, from one zone (owner's request, 2026-12-25).
--
-- `feed` takes one more tab, `zone`: the publications of « Pour toi » (same ranking: what I like, the shops
-- I follow, what is closest first) but only those of the zone, the way `nearby` cuts it: within the radius
-- around where I look, or from a shop that delivers there. `for_you` is unchanged and is what the home asks
-- when the person chooses « Partout en France ». Same signature, same columns: only the body changes.

CREATE OR REPLACE FUNCTION public.feed(p_tab text DEFAULT 'for_you'::text, p_limit integer DEFAULT 10, p_cursor_ts timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_radius_km integer DEFAULT 30, p_city_id integer DEFAULT NULL::integer)
 RETURNS TABLE(id uuid, shop_id uuid, author_id uuid, type post_type, title text, description text, hashtags text[], price_mode price_mode, price_cents integer, status post_status, category_id smallint, city_id integer, city_name text, department text, published_at timestamp with time zone, likes_count integer, saves_count integer, media jsonb, shop_slug text, shop_name text, shop_avatar_url text, shop_is_founder boolean, liked boolean, saved boolean, following boolean, distance_km numeric, rank_ts timestamp with time zone, delivery text, delivery_free boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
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
       and (p_tab not in ('nearby', 'zone') or (me.origin is not null and (
              extensions.ST_DWithin(p.location, me.origin, least(greatest(p_radius_km, 1), 200) * 1000)
           or (s.delivery_km is not null and extensions.ST_DWithin(s.location, me.origin, s.delivery_km * 1000)))))
  ),
  ranked as (
    select c.*,
           c.bumped_at
           + case when p_tab in ('for_you', 'zone') and c.category_id in (select i.category_id from interests i) then interval '12 hours' else interval '0' end
           + case when p_tab in ('for_you', 'zone') and c.following then interval '6 hours' else interval '0' end
           + case when p_tab in ('for_you', 'zone') and c.dist_m is not null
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
$function$;
