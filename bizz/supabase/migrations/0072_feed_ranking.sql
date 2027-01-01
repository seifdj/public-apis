-- 0072: the home feed is ranked for each person (owner's request, 2027-01-01: « ajouter un algorithme »).
--
-- Before: the most recent first, with three fixed head starts (a category I touched 12 h, a shop I follow 6 h,
-- the distance up to 24 h). Nothing told a publication that pleases from one that does not, a publication
-- already seen came back at the same place, and one shop that publishes a lot could fill the feed.
--
-- The ranking follows the six stages of a candidate pipeline (Source, Hydrator, Filter, Scorer, Selector,
-- SideEffect), a pattern popularized by xAI's open-sourced For You algorithm (github.com/xai-org/x-algorithm,
-- Apache 2.0). Nothing is copied from it; there is no learned model here, only signals the app already records.
--
--   1. Sources    the shops I follow, the most recent publications of the zone, the most recent ones of the
--                 categories I like: at most 1 100 candidates, whatever the number of publications online,
--                 chosen before the row security is paid (`private.feed_candidates`)
--   2. Hydrator   distance, delivery, follow, the counters of the publication, the rating of the shop
--   3. Filter     online, not mine, video ready; blocked accounts are hidden by the row security of `posts`
--   4. Scorer     a head start in hours added to the date of the publication, one weight per signal
--   5. Selector   one more publication of the same shop steps back; then the order, page after page
--   6. SideEffect `record_views`, already called by the app as the reels go by, unchanged
--
-- Every weight is a setting (`feed.*`) the team changes from its site: no update of the app to tune the feed.
-- « Abonnements » and « nearby » stay in the order of the dates.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. What was seen, to the second

-- a view was kept by the hour: enough to count, too coarse to tell « seen before this visit » from « seen now »
alter table public.post_views add column viewed_at timestamptz;
update public.post_views set viewed_at = viewed_hour;
alter table public.post_views alter column viewed_at set default now(), alter column viewed_at set not null;
create index post_views_viewer on public.post_views (viewer_id, post_id);

-- ---------------------------------------------------------------------------------------------------------------
-- 2. The weights, in hours of head start

insert into public.app_settings (key, value, description) values
  ('feed.taste_hours',     '18', 'Accueil : avance d''une catégorie que la personne aime (heures)'),
  ('feed.follow_hours',    '8',  'Accueil : avance d''une boutique suivie (heures)'),
  ('feed.shop_hours',      '8',  'Accueil : avance d''une boutique déjà aimée, enregistrée ou contactée (heures)'),
  ('feed.near_hours',      '24', 'Accueil : avance d''une publication toute proche, nulle à 50 km (heures)'),
  ('feed.delivers_hours',  '4',  'Accueil : avance d''une boutique qui livre chez la personne (heures)'),
  ('feed.quality_hours',   '12', 'Accueil : avance d''une publication qui plaît beaucoup (heures)'),
  ('feed.trust_hours',     '4',  'Accueil : avance d''une boutique très bien notée (heures)'),
  ('feed.explore_hours',   '6',  'Accueil : coup de pouce d''une publication encore peu vue (heures)'),
  ('feed.seen_hours',      '72', 'Accueil : recul d''une publication déjà vue (heures)'),
  ('feed.same_shop_hours', '10', 'Accueil : recul de chaque publication de plus d''une même boutique (heures)');

-- the team's settings page refuses a weight that is not a whole number of hours between 0 and 720
CREATE OR REPLACE FUNCTION private.app_settings_validate()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_min integer; v_max integer; v_num numeric;
begin
  if new.key is distinct from old.key then raise exception 'INVALID_SETTING'; end if;
  if jsonb_typeof(new.value) is distinct from jsonb_typeof(old.value) then raise exception 'INVALID_SETTING'; end if;

  if jsonb_typeof(new.value) = 'number' then
    v_num := (new.value #>> '{}')::numeric;
    select b.lo, b.hi into v_min, v_max from (values
      ('quota.free_daily', 0, 20), ('quota.bizzplus_daily', 1, 50), ('quota.credit_validity_days', 1, 365),
      ('quota.post_expiry_days', 1, 7), ('quota.founder_limit', 0, 100000), ('quota.referral_bonus', 0, 50),
      ('moderation.auto_hide_threshold', 2, 100), ('showcase.max_items', 1, 100)
    ) as b(key, lo, hi) where b.key = new.key;
    -- 0072: a weight of the feed is a number of hours, a month at most
    if new.key like 'feed.%' then v_min := 0; v_max := 720; end if;
    if v_num <> trunc(v_num) or v_num < coalesce(v_min, 0) or v_num > coalesce(v_max, 100000) then raise exception 'INVALID_SETTING_VALUE'; end if;
  elsif jsonb_typeof(new.value) = 'object' then
    -- a price: only the text shown in the app can change here; the amount charged is set in the stores
    if (new.value - 'display') is distinct from (old.value - 'display') then raise exception 'INVALID_SETTING'; end if;
    if jsonb_typeof(new.value->'display') is distinct from 'string' or char_length(btrim(new.value->>'display')) not between 1 and 24 then raise exception 'INVALID_SETTING_VALUE'; end if;
  end if;
  new.updated_at := now();
  return new;
end $function$;

/** One weight of the feed, between 0 and 720 hours; the default when the setting is missing or not a number. */
create function private.feed_weight(p_key text, p_default double precision) returns double precision
language sql stable security definer set search_path = '' as $$
  select coalesce((select least(greatest((s.value #>> '{}')::double precision, 0), 720)
                     from public.app_settings s
                    where s.key = p_key and p_key like 'feed.%' and jsonb_typeof(s.value) = 'number'), p_default)
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 3. What the person likes. These read the caller's own rows only (`auth.uid()`), as the owner: a publication
--    liked last month has left the feed and the caller can no longer read it, its category still counts.

/** The categories I like, each with a share from 0 to 1 (full at 6 points: a like 2, a save 3, a message 4, a followed shop 1). */
create function private.my_feed_taste() returns table (category_id smallint, share double precision)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid),
  pts as (
    select p.category_id, 2 as n
      from (select l.post_id from public.likes l, me where l.user_id = me.uid order by l.created_at desc limit 200) x
      join public.posts p on p.id = x.post_id
    union all
    select p.category_id, 3
      from (select s.post_id from public.saves s, me where s.user_id = me.uid order by s.created_at desc limit 200) x
      join public.posts p on p.id = x.post_id
    union all
    select p.category_id, 4
      from (select c.last_post_id from public.conversations c, me
             where c.client_id = me.uid and c.last_post_id is not null order by c.last_message_at desc nulls last limit 50) x
      join public.posts p on p.id = x.last_post_id
    union all
    -- a followed shop: what it says it sells, and what it has published
    select y.category_id, 1
      from (select f.shop_id from public.follows f, me where f.follower_id = me.uid order by f.created_at desc limit 200) x
      cross join lateral (
        select u.category_id from public.shops s cross join lateral unnest(s.specialties) as u(category_id) where s.id = x.shop_id
        union
        select p.category_id from public.posts p where p.shop_id = x.shop_id and p.deleted_at is null
      ) y
  )
  select pts.category_id, least(1.0, sum(pts.n) / 6.0)::double precision
    from pts where pts.category_id is not null group by pts.category_id
$$;

/** The shops I already liked, saved or wrote to, each with a share from 0 to 1 (same points, full at 6). */
create function private.my_feed_shops() returns table (shop_id uuid, share double precision)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid),
  pts as (
    select p.shop_id, 2 as n
      from (select l.post_id from public.likes l, me where l.user_id = me.uid order by l.created_at desc limit 200) x
      join public.posts p on p.id = x.post_id
    union all
    select p.shop_id, 3
      from (select s.post_id from public.saves s, me where s.user_id = me.uid order by s.created_at desc limit 200) x
      join public.posts p on p.id = x.post_id
    union all
    select x.shop_id, 4
      from (select c.shop_id from public.conversations c, me
             where c.client_id = me.uid order by c.last_message_at desc nulls last limit 50) x
  )
  select pts.shop_id, least(1.0, sum(pts.n) / 6.0)::double precision from pts group by pts.shop_id
$$;

/** The publications I saw before a moment (views are kept three days). */
create function private.my_seen_posts(p_before timestamptz) returns table (post_id uuid)
language sql stable security definer set search_path = '' as $$
  select distinct v.post_id from public.post_views v where v.viewer_id = auth.uid() and v.viewed_at < p_before
$$;

/**
 * 1. Sources: the publications that may enter the ranking, 1 100 at most: the most recent of the shops I follow,
 * of the zone, and of the categories I like. Identifiers only.
 *
 * It reads `posts` as the owner. Measured on 34 000 publications online: the row security of `posts` costs about
 * 40 microseconds a row (is the author blocked, is the shop active), and paying it for every publication online
 * made the feed take 2.8 s. Here the candidates are chosen without it, and the feed then reads those through the
 * row security as before: what the caller may not see still never comes out.
 */
create function private.feed_candidates(p_tab text, p_origin extensions.geography, p_radius_km integer, p_cutoff timestamptz)
returns table (id uuid)
language sql stable security definer set search_path = '' as $$
  with me as materialized (select auth.uid() as uid),
  followed as materialized (select f.shop_id from public.follows f, me where f.follower_id = me.uid),
  taste as materialized (select t.category_id from private.my_feed_taste() t where p_tab in ('for_you', 'zone')),
  -- what may be shown at all
  live as materialized (
    select p.id, p.shop_id, p.category_id, p.bumped_at
      from public.posts p
      join public.shops s on s.id = p.shop_id
      cross join me
     where p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
       and not p.is_showcase
       and p.author_id <> me.uid
       and p.bumped_at <= p_cutoff
       and s.status = 'active' and s.deleted_at is null
       and (p_tab not in ('nearby', 'zone') or (p_origin is not null and (
              extensions.ST_DWithin(p.location, p_origin, least(greatest(p_radius_km, 1), 200) * 1000)
           or (s.delivery_km is not null and extensions.ST_DWithin(s.location, p_origin, s.delivery_km * 1000)))))
  )
  (select l.id from live l where l.shop_id in (select f.shop_id from followed f) order by l.bumped_at desc, l.id desc limit 300)
  union
  (select l.id from live l where p_tab <> 'following' order by l.bumped_at desc, l.id desc limit 500)
  union
  (select l.id from live l where p_tab <> 'following' and l.category_id in (select t.category_id from taste t) order by l.bumped_at desc, l.id desc limit 300)
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. The feed

drop function public.feed(text, integer, timestamptz, uuid, double precision, double precision, integer, integer);
create function public.feed(
  p_tab text default 'for_you',
  p_limit integer default 10,
  p_cursor_ts timestamptz default null,
  p_cursor_id uuid default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km integer default 30,
  p_city_id integer default null,
  -- the moment this visit of the feed began, sent again with every page: the ranking of a visit does not move
  -- under the reader (nothing published since enters it, nothing seen during it steps back)
  p_anchor timestamptz default null
)
returns table (id uuid, shop_id uuid, author_id uuid, type post_type, title text, description text, hashtags text[], price_mode price_mode, price_cents integer, status post_status, category_id smallint, city_id integer, city_name text, department text, published_at timestamp with time zone, likes_count integer, saves_count integer, media jsonb, shop_slug text, shop_name text, shop_avatar_url text, shop_is_founder boolean, liked boolean, saved boolean, following boolean, distance_km numeric, rank_ts timestamp with time zone, delivery text, delivery_free boolean)
language sql stable set search_path = '' as $$
  with me as materialized (
    select (select auth.uid()) as uid,
           private.search_origin(p_lat, p_lng, p_city_id) as origin,
           p_tab in ('for_you', 'zone') as scored,
           greatest(least(coalesce(p_anchor, now()), now()), now() - interval '6 hours') as cutoff,
           -- an app that sends no anchor: « seen » moves once an hour, not between two pages
           case when p_anchor is null then date_trunc('hour', now())
                else greatest(least(p_anchor, now()), now() - interval '6 hours') end as seen_before
  ),
  w as materialized (
    select private.feed_weight('feed.taste_hours', 18) as taste,
           private.feed_weight('feed.follow_hours', 8) as follow,
           private.feed_weight('feed.shop_hours', 8) as shop,
           private.feed_weight('feed.near_hours', 24) as near,
           private.feed_weight('feed.delivers_hours', 4) as delivers,
           private.feed_weight('feed.quality_hours', 12) as quality,
           private.feed_weight('feed.trust_hours', 4) as trust,
           private.feed_weight('feed.explore_hours', 6) as explore,
           private.feed_weight('feed.seen_hours', 72) as seen,
           private.feed_weight('feed.same_shop_hours', 10) as same_shop
  ),
  taste as materialized (select t.category_id, t.share from private.my_feed_taste() t where (select me.scored from me)),
  liked_shops as materialized (select t.shop_id, t.share from private.my_feed_shops() t where (select me.scored from me)),
  seen as materialized (select t.post_id from private.my_seen_posts((select me.seen_before from me)) t where (select me.scored from me)),
  followed as materialized (select f.shop_id from public.follows f where f.follower_id = (select me.uid from me)),

  -- 1. Sources: the identifiers only, chosen without the row security (see `feed_candidates`)
  src as materialized (
    select c.id from private.feed_candidates(p_tab, (select me.origin from me), p_radius_km, (select me.cutoff from me)) c
  ),
  -- 2. Hydrator, 3. Filter
  cand as (
    select p.id, p.shop_id, p.author_id, p.type, p.title, p.description, p.hashtags, p.price_mode, p.price_cents, p.status,
           p.category_id, p.city_id, p.published_at, p.bumped_at, p.likes_count, p.saves_count,
           extensions.ST_Distance(p.location, me.origin) as dist_m,
           p.shop_id in (select f.shop_id from followed f) as following,
           me.uid as uid,
           s.ships, s.delivery_fee_cents,
           (s.delivery_km is not null and me.origin is not null
            and extensions.ST_DWithin(s.location, me.origin, s.delivery_km * 1000)) as delivers_here,
           s.rating_avg, s.rating_count,
           p.likes_count + 2 * p.saves_count + 3 * p.conversations_count as engagement,
           -- views counted by steps: a score that moved at every view would move under the reader
           (select max(t.step) from unnest(array[0, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536]) as t(step)
             where t.step <= p.views_count) as views_step
      from src
      join public.posts p on p.id = src.id
      join public.shops s on s.id = p.shop_id
      cross join me
     where p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
       and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
  ),
  -- 4. Scorer: hours of head start. Each line is one signal between 0 and 1, times its weight.
  scored as (
    select c.*,
           -- the date counts over the seven days a publication lives: older ones (kept online by the demo renewal)
           -- are all « seven days old », and rank among themselves by the signals alone
           case when me.scored then greatest(c.bumped_at, me.cutoff - interval '7 days') else c.bumped_at end
           + make_interval(secs => 3600 * case when not me.scored then 0 else
               w.taste    * coalesce(t.share, 0)
             + w.follow   * c.following::int
             + w.shop     * coalesce(ls.share, 0)
             + w.near     * case when c.dist_m is null then 0 else greatest(0::double precision, 1 - c.dist_m / 50000.0) end
             + w.delivers * c.delivers_here::int
               -- what pleases: likes, saves (twice) and messages (three times) for the views it had; 20 views of
               -- caution so that two likes on three views do not pass for a success; full at one in four
             + w.quality  * least(1.0, (c.engagement + 1)::double precision / (c.views_step + 20) * 4)
               -- the rating of the shop from three reviews on: 3 stars nothing, 5 stars everything; half before
             + w.trust    * case when c.rating_count >= 3 then least(1.0, greatest(0.0, (c.rating_avg - 3) / 2.0)) else 0.5 end
               -- a publication nobody has seen yet gets its chance, until 32 views
             + w.explore  * greatest(0.0, 1 - c.views_step / 32.0)
             - w.seen     * (sn.post_id is not null)::int
             end) as base_ts,
           me.scored
      from cand c
      cross join me
      cross join w
      left join taste t on t.category_id = c.category_id
      left join liked_shops ls on ls.shop_id = c.shop_id
      left join seen sn on sn.post_id = c.id
  ),
  -- 5. Selector: the second publication of a shop steps back once, the third twice, six times at most
  ranked as (
    select s.*,
           s.base_ts - case when not s.scored then interval '0' else make_interval(secs => 3600 * (select w.same_shop from w)
                 * least(row_number() over (partition by s.shop_id order by s.base_ts desc, s.id desc) - 1, 6)) end as rank_ts
      from scored s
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

revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.feed(text, integer, timestamptz, uuid, double precision, double precision, integer, integer, timestamptz) to authenticated;
-- the feed runs with the caller's rights: the caller must be allowed to call what it calls
grant execute on function private.feed_weight(text, double precision), private.my_feed_taste(), private.my_feed_shops(), private.my_seen_posts(timestamptz),
  private.feed_candidates(text, extensions.geography, integer, timestamptz) to authenticated;

notify pgrst, 'reload schema';
