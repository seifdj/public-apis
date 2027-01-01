-- 0057 — The shop first (audit of 2026-12-24, step 2).
--
-- A shop now says what it is, not only what it posts:
--   * up to three specialties, picked among the categories: it is listed under them even before its first article;
--   * its kind: a physical shop (with its address), online, or at the client's home;
--   * the networks it already sells on are read from its links.
-- The directory returns these with three photos of what the shop has online, so the results can show shops
-- first. Both searches can be narrowed to a network (« vend sur Snapchat ») or a kind of shop.

alter table public.shops
  add column specialties smallint[] not null default '{}',
  add column kinds text[] not null default '{}',
  add column address text,
  add constraint shops_specialties_max check (cardinality(specialties) <= 3),
  add constraint shops_kinds_known check (kinds <@ array['store', 'online', 'home']),
  add constraint shops_address_len check (address is null or char_length(address) between 3 and 120);
create index shops_specialties on public.shops using gin (specialties);
grant update (specialties, kinds, address) on public.shops to authenticated;

-- A specialty is an active top-level category, named once.
create or replace function private.check_shop_specialties() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(distinct x) from unnest(new.specialties) x) <> cardinality(new.specialties)
     or exists (select 1 from unnest(new.specialties) x
                 where not exists (select 1 from public.categories c where c.id = x and c.parent_id is null and c.is_active)) then
    raise exception 'INVALID_SPECIALTIES';
  end if;
  return new;
end $$;
revoke execute on function private.check_shop_specialties() from public, anon, authenticated;
create trigger shops_check_specialties before insert or update of specialties on public.shops
  for each row execute function private.check_shop_specialties();

-- ---------------------------------------------------------------------------
-- search_posts (as in 0056) with the network and kind of the shop
-- ---------------------------------------------------------------------------
drop function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean, integer, public.post_type[], smallint, public.audience);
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
  p_types public.post_type[] default null,
  p_subcategory_id smallint default null,
  p_audience public.audience default null,
  p_network text default null,
  p_kind text default null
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
revoke execute on function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean, integer, public.post_type[], smallint, public.audience, text, text) from public, anon;
grant execute on function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean, integer, public.post_type[], smallint, public.audience, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- find_shops (as in 0056): specialties, kinds, networks and photos returned; network and kind filters
-- ---------------------------------------------------------------------------
drop function public.find_shops(text, integer, double precision, double precision, integer, smallint, integer, public.post_type, public.post_type[]);
create function public.find_shops(
  p_query text default null,
  p_city_id integer default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km integer default 30,
  p_category_id smallint default null,
  p_limit integer default 20,
  p_type public.post_type default null,
  p_types public.post_type[] default null,
  p_network text default null,
  p_kind text default null
) returns table (
  id uuid, slug text, name text, avatar_url text, bio text, is_founder boolean, owner_id uuid,
  city_name text, department text, distance_km numeric, posts_count integer, followers_count integer,
  rating_avg numeric, rating_count integer, following boolean, delivery text, delivery_free boolean, offer_types public.post_type[],
  specialties smallint[], kinds text[], networks text[], previews text[]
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
revoke execute on function public.find_shops(text, integer, double precision, double precision, integer, smallint, integer, public.post_type, public.post_type[], text, text) from public, anon;
grant execute on function public.find_shops(text, integer, double precision, double precision, integer, smallint, integer, public.post_type, public.post_type[], text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- export_my_data (as in 0045): the new shop fields are part of the export
-- ---------------------------------------------------------------------------
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;

  return jsonb_build_object(
    'exported_at', now(),
    'account', (
      select jsonb_build_object(
        'phone', u.phone, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
        'sign_in_methods', (select coalesce(jsonb_agg(distinct i.provider), '[]'::jsonb) from auth.identities i where i.user_id = u.id))
      from auth.users u where u.id = v_uid),
    'profile', (
      select jsonb_build_object(
        'username', p.username, 'display_name', p.display_name, 'avatar_url', p.avatar_url, 'role', p.role,
        'active_mode', p.active_mode, 'phone_verified', p.phone_verified, 'city', c.name,
        'position', case when p.location is not null then jsonb_build_object(
          'lat', round(extensions.st_y(p.location::extensions.geometry)::numeric, 5),
          'lon', round(extensions.st_x(p.location::extensions.geometry)::numeric, 5)) end,
        'referral_code', p.referral_code, 'terms_accepted_at', p.terms_accepted_at, 'is_moderator', p.is_moderator,
        'is_admin', p.is_admin, 'suspended_until', p.suspended_until, 'deletion_requested_at', p.deleted_at,
        'created_at', p.created_at)
      from public.profiles p left join public.cities c on c.id = p.city_id where p.id = v_uid),
    'shops', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'name', s.name, 'slug', s.slug, 'tagline', s.tagline, 'bio', s.bio, 'avatar_url', s.avatar_url, 'cover_url', s.cover_url,
        'city', c.name, 'instagram', s.instagram, 'snapchat', s.snapchat, 'tiktok', s.tiktok, 'whatsapp', s.whatsapp,
        'website', (select l.url from public.shop_links l where l.shop_id = s.id),
        'offer_types', s.offer_types, 'pickup', s.pickup, 'delivery_km', s.delivery_km, 'ships', s.ships,
        'delivery_note', s.delivery_note, 'delivery_fee_cents', s.delivery_fee_cents, 'delivery_free_from_cents', s.delivery_free_from_cents,
        'delivery_delay', s.delivery_delay, 'payment_methods', s.payment_methods, 'theme', s.theme, 'style', s.style,
        'status', s.status, 'plus_until', s.plus_until, 'followers', s.followers_count, 'rating_avg', s.rating_avg,
        'rating_count', s.rating_count,
        -- 0057
        'specialties', (select coalesce(jsonb_agg(sc.label order by sc.sort_order), '[]'::jsonb) from public.categories sc where sc.id = any (s.specialties)),
        'kinds', s.kinds, 'address', s.address,
        'created_at', s.created_at, 'deleted_at', s.deleted_at) order by s.created_at), '[]'::jsonb)
      from public.shops s left join public.cities c on c.id = s.city_id where s.owner_id = v_uid),
    'posts', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'type', x.type, 'title', x.title, 'description', x.description, 'hashtags', x.hashtags,
        'price_mode', x.price_mode, 'price_cents', x.price_cents, 'currency', x.currency, 'category', cat.label, 'city', c.name,
        'status', x.status, 'visibility', x.visibility, 'is_showcase', x.is_showcase, 'review_reason', x.review_reason,
        'published_at', x.published_at, 'expires_at', x.expires_at, 'created_at', x.created_at, 'deleted_at', x.deleted_at,
        'likes', x.likes_count, 'saves', x.saves_count, 'views', x.views_count,
        'media', (select coalesce(jsonb_agg(jsonb_build_object('kind', m.kind, 'file', m.storage_path, 'duration_s', m.duration_s) order by m.position), '[]'::jsonb)
                    from public.post_media m where m.post_id = x.id)) order by x.created_at), '[]'::jsonb)
      from public.posts x left join public.cities c on c.id = x.city_id left join public.categories cat on cat.id = x.category_id
      where x.author_id = v_uid),
    'conversations', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', cv.id, 'as', case when cv.client_id = v_uid then 'client' else 'seller' end, 'shop', s.name,
        'with', (select o.username from public.profiles o where o.id = case when cv.client_id = v_uid then cv.seller_id else cv.client_id end),
        'created_at', cv.created_at) order by cv.created_at), '[]'::jsonb)
      from public.conversations cv join public.shops s on s.id = cv.shop_id where v_uid in (cv.client_id, cv.seller_id)),
    'messages_sent', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'conversation_id', m.conversation_id, 'kind', m.kind, 'text', m.body, 'photo', m.media_path, 'post_id', m.post_id,
        'created_at', m.created_at) order by m.created_at), '[]'::jsonb)
      from public.messages m where m.sender_id = v_uid),
    'reviews_written', (
      select coalesce(jsonb_agg(jsonb_build_object('shop', s.name, 'rating', r.rating, 'text', r.body, 'visibility', r.visibility,
        'created_at', r.created_at) order by r.created_at), '[]'::jsonb)
      from public.reviews r join public.shops s on s.id = r.shop_id where r.author_id = v_uid),
    'likes', (select coalesce(jsonb_agg(jsonb_build_object('post_id', l.post_id, 'created_at', l.created_at) order by l.created_at), '[]'::jsonb)
                from public.likes l where l.user_id = v_uid),
    'saved', (select coalesce(jsonb_agg(jsonb_build_object('post_id', v.post_id, 'created_at', v.created_at) order by v.created_at), '[]'::jsonb)
                from public.saves v where v.user_id = v_uid),
    'following', (select coalesce(jsonb_agg(jsonb_build_object('shop', s.name, 'created_at', f.created_at) order by f.created_at), '[]'::jsonb)
                    from public.follows f join public.shops s on s.id = f.shop_id where f.follower_id = v_uid),
    'blocked', (select coalesce(jsonb_agg(jsonb_build_object('username', p.username, 'created_at', b.created_at) order by b.created_at), '[]'::jsonb)
                  from public.blocks b join public.profiles p on p.id = b.blocked_id where b.blocker_id = v_uid),
    'search_alerts', (select coalesce(jsonb_agg(jsonb_build_object('query', a.query, 'type', a.type, 'city', c.name, 'radius_km', a.radius_km,
                        'price_min_cents', a.price_min_cents, 'price_max_cents', a.price_max_cents, 'is_active', a.is_active,
                        'created_at', a.created_at) order by a.created_at), '[]'::jsonb)
                        from public.search_alerts a left join public.cities c on c.id = a.city_id where a.user_id = v_uid),
    'reports_made', (select coalesce(jsonb_agg(jsonb_build_object('target', r.target_type, 'reason', r.reason, 'details', r.details,
                       'status', r.status, 'created_at', r.created_at) order by r.created_at), '[]'::jsonb)
                       from public.reports r where r.reporter_id = v_uid),
    'moderation_decisions', (select coalesce(jsonb_agg(jsonb_build_object('action', a.action, 'target', a.target_type, 'reason', a.reason,
                               'suspended_until', a.suspended_until, 'reverted_at', a.reverted_at, 'appeal_status', a.appeal_status,
                               'appeal_text', a.appeal_text, 'appeal_note', a.appeal_note, 'created_at', a.created_at) order by a.created_at), '[]'::jsonb)
                               from public.moderation_actions a where a.target_user_id = v_uid),
    'referrals', (select coalesce(jsonb_agg(jsonb_build_object('as', case when r.referrer_id = v_uid then 'referrer' else 'referee' end,
                    'code_used', r.code_used, 'rewarded_at', r.rewarded_at, 'created_at', r.created_at) order by r.created_at), '[]'::jsonb)
                    from public.referrals r where v_uid in (r.referrer_id, r.referee_id)),
    'bizz_plus', (select coalesce(jsonb_agg(jsonb_build_object('source', x.source, 'product', x.product, 'expires_at', x.expires_at,
                    'created_at', x.created_at)), '[]'::jsonb) from public.subscriptions x where x.user_id = v_uid),
    'post_credits', (select coalesce(jsonb_agg(jsonb_build_object('source', x.source, 'amount', x.amount, 'remaining', x.remaining,
                       'expires_at', x.expires_at, 'created_at', x.created_at) order by x.created_at), '[]'::jsonb)
                       from public.post_credits x where x.user_id = v_uid),
    'notifications', (select coalesce(jsonb_agg(jsonb_build_object('kind', n.kind, 'title', n.title, 'body', n.body, 'read_at', n.read_at,
                        'created_at', n.created_at) order by n.created_at), '[]'::jsonb)
                        from public.notifications n where n.user_id = v_uid)
  );
end $$;
