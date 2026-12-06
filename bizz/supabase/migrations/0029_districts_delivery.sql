-- 0029. Finer places (arrondissements of Paris, Lyon and Marseille) and shop delivery.
--
-- Places. A shop is placed on a commune, never on an address: many sellers work from home.
-- Paris, Lyon and Marseille are too large for that to mean anything, so their arrondissements
-- become places of their own. They live in `cities` (ids = INSEE codes, like every commune)
-- and point to their commune through `parent_id`; nothing else in the schema changes, and
-- distances are computed from the centre of the arrondissement.
--
-- Delivery. A shop says how its goods reach the customer: collected on the spot, brought
-- within a radius, sent by parcel anywhere in France. The feed and the search tell each
-- customer whether a shop delivers to them.

-- ---------------------------------------------------------------------------
-- 1. Arrondissements
-- ---------------------------------------------------------------------------
alter table public.cities
  add column parent_id integer references public.cities(id),
  add column district smallint,
  add constraint cities_district_parent check ((parent_id is null) = (district is null));
create index cities_parent on public.cities (parent_id) where parent_id is not null;

-- The three communes are loaded with the others (scripts/load-cities.ts). On a database that
-- has no communes yet they are created here so the link holds; the loader completes them later.
insert into public.cities (id, insee_code, name, slug, department, region, postal_codes, population, location) values
  (13055, '13055', 'Marseille', 'marseille', '13', '93', '{13001,13002,13003,13004,13005,13006,13007,13008,13009,13010,13011,13012,13013,13014,13015,13016}', 873076, extensions.ST_SetSRID(extensions.ST_MakePoint(5.3698, 43.2965), 4326)::extensions.geography),
  (69123, '69123', 'Lyon', 'lyon', '69', '84', '{69001,69002,69003,69004,69005,69006,69007,69008,69009}', 522250, extensions.ST_SetSRID(extensions.ST_MakePoint(4.8357, 45.764), 4326)::extensions.geography),
  (75056, '75056', 'Paris', 'paris', '75', '11', '{75001,75002,75003,75004,75005,75006,75007,75008,75009,75010,75011,75012,75013,75014,75015,75016,75017,75018,75019,75020,75116}', 2133111, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3488, 48.8534), 4326)::extensions.geography)
on conflict (id) do nothing;

-- Source: geo.api.gouv.fr (arrondissements municipaux), centre of each arrondissement.
insert into public.cities (id, insee_code, name, slug, department, region, postal_codes, population, location, parent_id, district) values
  (13201, '13201', 'Marseille 1er', 'marseille-1er', '13', '93', '{13001}', 37599, extensions.ST_SetSRID(extensions.ST_MakePoint(5.3828, 43.3002), 4326)::extensions.geography, 13055, 1),
  (13202, '13202', 'Marseille 2e', 'marseille-2e', '13', '93', '{13002}', 24378, extensions.ST_SetSRID(extensions.ST_MakePoint(5.3497, 43.3225), 4326)::extensions.geography, 13055, 2),
  (13203, '13203', 'Marseille 3e', 'marseille-3e', '13', '93', '{13003}', 58029, extensions.ST_SetSRID(extensions.ST_MakePoint(5.3806, 43.3113), 4326)::extensions.geography, 13055, 3),
  (13204, '13204', 'Marseille 4e', 'marseille-4e', '13', '93', '{13004}', 49363, extensions.ST_SetSRID(extensions.ST_MakePoint(5.4002, 43.3063), 4326)::extensions.geography, 13055, 4),
  (13205, '13205', 'Marseille 5e', 'marseille-5e', '13', '93', '{13005}', 45702, extensions.ST_SetSRID(extensions.ST_MakePoint(5.4006, 43.2925), 4326)::extensions.geography, 13055, 5),
  (13206, '13206', 'Marseille 6e', 'marseille-6e', '13', '93', '{13006}', 38476, extensions.ST_SetSRID(extensions.ST_MakePoint(5.3814, 43.2876), 4326)::extensions.geography, 13055, 6),
  (13207, '13207', 'Marseille 7e', 'marseille-7e', '13', '93', '{13007}', 35173, extensions.ST_SetSRID(extensions.ST_MakePoint(5.3274, 43.2796), 4326)::extensions.geography, 13055, 7),
  (13208, '13208', 'Marseille 8e', 'marseille-8e', '13', '93', '{13008}', 84683, extensions.ST_SetSRID(extensions.ST_MakePoint(5.3256, 43.215), 4326)::extensions.geography, 13055, 8),
  (13209, '13209', 'Marseille 9e', 'marseille-9e', '13', '93', '{13009}', 77406, extensions.ST_SetSRID(extensions.ST_MakePoint(5.4523, 43.2366), 4326)::extensions.geography, 13055, 9),
  (13210, '13210', 'Marseille 10e', 'marseille-10e', '13', '93', '{13010}', 60317, extensions.ST_SetSRID(extensions.ST_MakePoint(5.4243, 43.2743), 4326)::extensions.geography, 13055, 10),
  (13211, '13211', 'Marseille 11e', 'marseille-11e', '13', '93', '{13011}', 59883, extensions.ST_SetSRID(extensions.ST_MakePoint(5.4787, 43.2877), 4326)::extensions.geography, 13055, 11),
  (13212, '13212', 'Marseille 12e', 'marseille-12e', '13', '93', '{13012}', 64399, extensions.ST_SetSRID(extensions.ST_MakePoint(5.4418, 43.3071), 4326)::extensions.geography, 13055, 12),
  (13213, '13213', 'Marseille 13e', 'marseille-13e', '13', '93', '{13013}', 95112, extensions.ST_SetSRID(extensions.ST_MakePoint(5.4301, 43.3528), 4326)::extensions.geography, 13055, 13),
  (13214, '13214', 'Marseille 14e', 'marseille-14e', '13', '93', '{13014}', 60505, extensions.ST_SetSRID(extensions.ST_MakePoint(5.3915, 43.3468), 4326)::extensions.geography, 13055, 14),
  (13215, '13215', 'Marseille 15e', 'marseille-15e', '13', '93', '{13015}', 79161, extensions.ST_SetSRID(extensions.ST_MakePoint(5.3653, 43.3531), 4326)::extensions.geography, 13055, 15),
  (13216, '13216', 'Marseille 16e', 'marseille-16e', '13', '93', '{13016}', 15854, extensions.ST_SetSRID(extensions.ST_MakePoint(5.3161, 43.3642), 4326)::extensions.geography, 13055, 16),
  (69381, '69381', 'Lyon 1er', 'lyon-1er', '69', '84', '{69001}', 28717, extensions.ST_SetSRID(extensions.ST_MakePoint(4.8264, 45.7701), 4326)::extensions.geography, 69123, 1),
  (69382, '69382', 'Lyon 2e', 'lyon-2e', '69', '84', '{69002}', 29981, extensions.ST_SetSRID(extensions.ST_MakePoint(4.8265, 45.7464), 4326)::extensions.geography, 69123, 2),
  (69383, '69383', 'Lyon 3e', 'lyon-3e', '69', '84', '{69003}', 100679, extensions.ST_SetSRID(extensions.ST_MakePoint(4.8685, 45.7514), 4326)::extensions.geography, 69123, 3),
  (69384, '69384', 'Lyon 4e', 'lyon-4e', '69', '84', '{69004}', 34752, extensions.ST_SetSRID(extensions.ST_MakePoint(4.826, 45.7805), 4326)::extensions.geography, 69123, 4),
  (69385, '69385', 'Lyon 5e', 'lyon-5e', '69', '84', '{69005}', 47777, extensions.ST_SetSRID(extensions.ST_MakePoint(4.8012, 45.756), 4326)::extensions.geography, 69123, 5),
  (69386, '69386', 'Lyon 6e', 'lyon-6e', '69', '84', '{69006}', 49385, extensions.ST_SetSRID(extensions.ST_MakePoint(4.8548, 45.7753), 4326)::extensions.geography, 69123, 6),
  (69387, '69387', 'Lyon 7e', 'lyon-7e', '69', '84', '{69007}', 88326, extensions.ST_SetSRID(extensions.ST_MakePoint(4.8393, 45.7321), 4326)::extensions.geography, 69123, 7),
  (69388, '69388', 'Lyon 8e', 'lyon-8e', '69', '84', '{69008}', 85943, extensions.ST_SetSRID(extensions.ST_MakePoint(4.8695, 45.7342), 4326)::extensions.geography, 69123, 8),
  (69389, '69389', 'Lyon 9e', 'lyon-9e', '69', '84', '{69009}', 53567, extensions.ST_SetSRID(extensions.ST_MakePoint(4.8128, 45.7836), 4326)::extensions.geography, 69123, 9),
  (75101, '75101', 'Paris 1er', 'paris-1er', '75', '11', '{75001}', 15114, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3359, 48.862), 4326)::extensions.geography, 75056, 1),
  (75102, '75102', 'Paris 2e', 'paris-2e', '75', '11', '{75002}', 19847, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3411, 48.8677), 4326)::extensions.geography, 75056, 2),
  (75103, '75103', 'Paris 3e', 'paris-3e', '75', '11', '{75003}', 32179, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3593, 48.8626), 4326)::extensions.geography, 75056, 3),
  (75104, '75104', 'Paris 4e', 'paris-4e', '75', '11', '{75004}', 27332, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3569, 48.8541), 4326)::extensions.geography, 75056, 4),
  (75105, '75105', 'Paris 5e', 'paris-5e', '75', '11', '{75005}', 55252, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3514, 48.8454), 4326)::extensions.geography, 75056, 5),
  (75106, '75106', 'Paris 6e', 'paris-6e', '75', '11', '{75006}', 40389, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3307, 48.8495), 4326)::extensions.geography, 75056, 6),
  (75107, '75107', 'Paris 7e', 'paris-7e', '75', '11', '{75007}', 48015, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3115, 48.8548), 4326)::extensions.geography, 75056, 7),
  (75108, '75108', 'Paris 8e', 'paris-8e', '75', '11', '{75008}', 35317, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3111, 48.8732), 4326)::extensions.geography, 75056, 8),
  (75109, '75109', 'Paris 9e', 'paris-9e', '75', '11', '{75009}', 57271, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3379, 48.8771), 4326)::extensions.geography, 75056, 9),
  (75110, '75110', 'Paris 10e', 'paris-10e', '75', '11', '{75010}', 83873, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3624, 48.876), 4326)::extensions.geography, 75056, 10),
  (75111, '75111', 'Paris 11e', 'paris-11e', '75', '11', '{75011}', 138170, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3816, 48.8601), 4326)::extensions.geography, 75056, 11),
  (75112, '75112', 'Paris 12e', 'paris-12e', '75', '11', '{75012}', 138024, extensions.ST_SetSRID(extensions.ST_MakePoint(2.4173, 48.8342), 4326)::extensions.geography, 75056, 12),
  (75113, '75113', 'Paris 13e', 'paris-13e', '75', '11', '{75013}', 181271, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3656, 48.8303), 4326)::extensions.geography, 75056, 13),
  (75114, '75114', 'Paris 14e', 'paris-14e', '75', '11', '{75014}', 136455, extensions.ST_SetSRID(extensions.ST_MakePoint(2.323, 48.8297), 4326)::extensions.geography, 75056, 14),
  (75115, '75115', 'Paris 15e', 'paris-15e', '75', '11', '{75015}', 229713, extensions.ST_SetSRID(extensions.ST_MakePoint(2.2937, 48.8417), 4326)::extensions.geography, 75056, 15),
  (75116, '75116', 'Paris 16e', 'paris-16e', '75', '11', '{75016,75116}', 159386, extensions.ST_SetSRID(extensions.ST_MakePoint(2.263, 48.8572), 4326)::extensions.geography, 75056, 16),
  (75117, '75117', 'Paris 17e', 'paris-17e', '75', '11', '{75017}', 159212, extensions.ST_SetSRID(extensions.ST_MakePoint(2.305, 48.8874), 4326)::extensions.geography, 75056, 17),
  (75118, '75118', 'Paris 18e', 'paris-18e', '75', '11', '{75018}', 183127, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3487, 48.8919), 4326)::extensions.geography, 75056, 18),
  (75119, '75119', 'Paris 19e', 'paris-19e', '75', '11', '{75019}', 178691, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3878, 48.8871), 4326)::extensions.geography, 75056, 19),
  (75120, '75120', 'Paris 20e', 'paris-20e', '75', '11', '{75020}', 185140, extensions.ST_SetSRID(extensions.ST_MakePoint(2.3966, 48.8625), 4326)::extensions.geography, 75056, 20)
on conflict (id) do update set name = excluded.name, slug = excluded.slug, department = excluded.department, region = excluded.region,
  postal_codes = excluded.postal_codes, population = excluded.population, location = excluded.location,
  parent_id = excluded.parent_id, district = excluded.district;

-- City picker: a commune comes first, directly followed by its arrondissements in order.
-- « lyon 3 » finds « Lyon 3e »; a postal code finds the commune and the arrondissement.
create or replace function public.search_cities(q text, max_results int default 10)
returns setof public.cities
language sql stable set search_path = '' as $$
  with term as (
    select btrim(coalesce(q, '')) as raw,
           btrim(regexp_replace(private.immutable_unaccent(lower(btrim(coalesce(q, '')))), '[^a-z0-9]+', '-', 'g'), '-') as slug
  )
  select c.*
    from public.cities c
    cross join term t
    left join public.cities par on par.id = c.parent_id
   where (t.slug <> '' and c.slug ilike '%' || t.slug || '%')
      or c.postal_codes @> array[t.raw]
   order by (t.slug <> '' and coalesce(par.slug, c.slug) ilike t.slug || '%') desc,
            coalesce(par.population, c.population) desc nulls last,
            coalesce(c.parent_id, c.id),
            c.district nulls first
   limit least(greatest(coalesce(max_results, 10), 1), 50)
$$;

-- A moderator of a commune also covers its arrondissements.
create or replace function private.mod_covers(dept text, city integer) returns boolean
language sql stable set search_path = '' as $$
  select private.is_admin()
      or (private.is_moderator() and (
            (auth.jwt()->'app_metadata'->>'mod_scope') = 'all'
         or ((auth.jwt()->'app_metadata'->>'mod_scope') = 'department' and (auth.jwt()->'app_metadata'->>'mod_zone') = dept)
         or ((auth.jwt()->'app_metadata'->>'mod_scope') = 'city'
             and (auth.jwt()->'app_metadata'->>'mod_zone') in (city::text, (select c.parent_id::text from public.cities c where c.id = city)))))
$$;

create or replace function private.mod_scope_ok(p_uid uuid, p_department text, p_city_id integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.is_admin
        or (p.is_moderator and (
              not coalesce((private.setting('features.moderation_zones'))::boolean, true)
           or p.moderation_scope = 'all'
           or (p.moderation_scope = 'department' and p.moderation_zone = p_department)
           or (p.moderation_scope = 'city'
               and p.moderation_zone in (p_city_id::text, (select c.parent_id::text from public.cities c where c.id = p_city_id)))))
      from public.profiles p where p.id = p_uid and p.deleted_at is null), false)
$$;

-- ---------------------------------------------------------------------------
-- 2. Delivery, declared by the shop
-- ---------------------------------------------------------------------------
alter table public.shops
  add column pickup boolean not null default true,        -- collected on the spot / handed over in person
  add column delivery_km smallint,                        -- delivers (or travels) up to that distance; null = does not
  add column ships boolean not null default false,        -- parcels anywhere in France
  add column delivery_note text,                          -- fee, days, minimum order...
  add constraint shops_delivery_km_range check (delivery_km is null or delivery_km between 1 and 200),
  add constraint shops_delivery_note_len check (delivery_note is null or char_length(delivery_note) between 1 and 80),
  add constraint shops_handover check (pickup or delivery_km is not null or ships);
grant update (pickup, delivery_km, ships, delivery_note) on public.shops to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Feed and search: `delivery` = 'local' (delivers where I am), 'ships' (parcel) or null.
--    « Près de moi » also shows what can be delivered to me from further away.
--    The search takes `p_delivery`: only what can reach me, whatever the distance.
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
  liked boolean, saved boolean, following boolean, distance_km numeric, rank_ts timestamptz, delivery text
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
           s.ships,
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
         case when r.delivers_here then 'local' when r.ships then 'ships' end
    from ranked r
    join public.shops s on s.id = r.shop_id
    join public.cities ci on ci.id = r.city_id
   where p_cursor_ts is null or (r.rank_ts, r.id) < (p_cursor_ts, p_cursor_id)
   order by r.rank_ts desc, r.id desc
   limit least(greatest(coalesce(p_limit, 10), 1), 30)
$$;

drop function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer);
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
  liked boolean, saved boolean, following boolean, distance_km numeric, rank_ts timestamptz, delivery text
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
           s.ships,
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
         case when m.delivers_here then 'local' when m.ships then 'ships' end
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
grant execute on function public.feed(text, integer, timestamptz, uuid, double precision, double precision, integer, integer) to authenticated;
grant execute on function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean) to authenticated;
