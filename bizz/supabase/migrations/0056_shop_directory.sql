-- 0056 — Shops found by what they sell (audit of 2026-12-24, step 1).
--
-- Bizz is meant as the directory of the shops that sell on Snapchat, Instagram and TikTok: a client types a
-- need (« location robe de mariée ») and finds the shops. Until now the search only read the posts of the
-- feed, which expire after 7 days, and a shop was found by its name alone. From here:
--   * showcase articles are part of the search, of the category counts and of the suggestions;
--   * the words of a search can also be the category, the sub-category, the kind of offer, the shop or the city;
--   * a shop is found by its bio, its tagline and what it has online, around the chosen place;
--   * wedding, outfit rental and perfume get their sub-categories;
--   * searches are counted, without the account that made them, so the missing trades show up.

-- ---------------------------------------------------------------------------
-- Sub-categories
-- ---------------------------------------------------------------------------
insert into public.categories (slug, label, icon, parent_id, sort_order)
select v.slug, v.label, c.icon, c.id, v.sort_order
  from (values
  ('events', 'events-dresses', 'Robes de mariée et tenues', 5),
  ('events', 'events-negafa', 'Négafa', 6),
  ('events', 'events-catering', 'Traiteur de mariage', 7),
  ('events', 'events-photo', 'Photo et vidéo de mariage', 8),
  ('events', 'events-beauty', 'Maquillage et coiffure de mariée', 9),
  ('events', 'events-cakes', 'Gâteaux de mariage', 10),
  ('rental', 'rental-outfits', 'Robes et tenues', 6),
  ('rental', 'rental-decor', 'Décoration d''événement', 7),
  ('rental', 'rental-wedding-cars', 'Voitures de mariage', 8),
  ('beauty', 'beauty-perfume', 'Parfums', 7),
  ('beauty', 'beauty-skincare', 'Soins de la peau', 8)
  ) v (parent, slug, label, sort_order)
  join public.categories c on c.slug = v.parent and c.parent_id is null
on conflict (slug) do nothing;

-- ---------------------------------------------------------------------------
-- What a search reads of a post: its own words, plus where it is filed and who sells it
-- ---------------------------------------------------------------------------
create or replace function private.post_search_doc(
  p_vector tsvector, p_category_id smallint, p_subcategory_id smallint, p_type public.post_type, p_shop_name text, p_city_id integer
) returns tsvector
language sql stable set search_path = '' as $$
  select p_vector || to_tsvector('french'::regconfig, private.immutable_unaccent(lower(
           coalesce((select c.label from public.categories c where c.id = p_category_id), '') || ' '
        || coalesce((select c.label from public.categories c where c.id = p_subcategory_id), '') || ' '
        || case p_type when 'rental' then 'location louer' when 'service' then 'service prestation' when 'creation' then 'creation fait main' else '' end || ' '
        || coalesce(p_shop_name, '') || ' '
        || coalesce((select ci.name from public.cities ci where ci.id = p_city_id), ''))))
$$;
revoke execute on function private.post_search_doc(tsvector, smallint, smallint, public.post_type, text, integer) from public, anon;
grant execute on function private.post_search_doc(tsvector, smallint, smallint, public.post_type, text, integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- search_posts (as in 0054): showcase articles included, wider text match
-- ---------------------------------------------------------------------------
create or replace function public.search_posts(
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
  p_audience public.audience default null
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

-- search_category_counts and search_suggest (as in 0048): showcase articles counted
create or replace function public.search_category_counts(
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
     and (p_types is null or p.type = any (p_types))
     and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
     and (p_radius_km is null or params.origin is null
          or extensions.ST_DWithin(p.location, params.origin, least(greatest(p_radius_km, 1), 500) * 1000))
   group by p.category_id
$$;

create or replace function public.search_suggest(p_query text, p_types public.post_type[] default null) returns table (category_id smallint, label text, n integer)
language sql stable set search_path = '' as $$
  with params as (select private.immutable_unaccent(lower(nullif(btrim(coalesce(p_query, '')), ''))) as q)
  select c.id, c.label, count(*)::integer
    from public.posts p
    join public.categories c on c.id = p.category_id and c.is_active
    cross join params
   where params.q is not null and length(params.q) >= 2
     and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
     and (p_types is null or p.type = any (p_types))
     and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
     and (p.search_vector @@ websearch_to_tsquery('french'::regconfig, params.q)
          or extensions.word_similarity(params.q, private.immutable_unaccent(lower(p.title || ' ' || array_to_string(p.hashtags, ' ')))) >= 0.45)
   group by c.id, c.label
   order by count(*) desc, c.label
   limit 3
$$;

-- ---------------------------------------------------------------------------
-- find_shops (as in 0048): by what the shop says and sells
-- ---------------------------------------------------------------------------
create or replace function public.find_shops(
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
              -- by its name: wherever it is
              then private.immutable_unaccent(lower(s.name)) like '%' || s.q || '%'
                   or s.slug::text like '%' || replace(s.q, ' ', '_') || '%'
                   or extensions.word_similarity(s.q, private.immutable_unaccent(lower(s.name))) >= 0.5
                   -- 0056: by what it says and sells (bio, tagline, showcase, posts in progress), around the place
                   or ((private.immutable_unaccent(lower(coalesce(s.bio, '') || ' ' || coalesce(s.tagline, ''))) like '%' || s.q || '%'
                        or exists (select 1 from public.posts p
                                    where p.shop_id = s.id and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available'
                                      and (p.is_showcase or p.expires_at > now())
                                      and private.post_search_doc(p.search_vector, p.category_id, p.subcategory_id, p.type, s.name, p.city_id) @@ websearch_to_tsquery('french'::regconfig, s.q)))
                       and (p_radius_km is null or s.origin is null or s.delivers_here or s.ships
                            or extensions.ST_DWithin(s.location, s.origin, least(greatest(p_radius_km, 1), 500) * 1000)))
              -- without words: the shops around that have something to show, a showcase article counts
              else (s.posts_count > 0
                    or exists (select 1 from public.posts p
                                where p.shop_id = s.id and p.is_showcase and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available'))
                   and (p_radius_km is null or s.origin is null or s.delivers_here
                        or extensions.ST_DWithin(s.location, s.origin, least(greatest(p_radius_km, 1), 500) * 1000))
         end
     and (p_type is null or p_type = any (s.offer_types))
     and (p_types is null or s.offer_types && p_types)
     and (p_category_id is null or exists (
            select 1 from public.posts p
             where p.shop_id = s.id and p.category_id = p_category_id and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available'
               and (p.is_showcase or p.expires_at > now())))
   order by
     case when s.q is not null then extensions.word_similarity(s.q, private.immutable_unaccent(lower(s.name))) end desc nulls last,
     extensions.ST_Distance(s.location, s.origin) asc nulls last,
     s.posts_count desc, s.id
   limit least(greatest(coalesce(p_limit, 20), 1), 50)
$$;

-- ---------------------------------------------------------------------------
-- Counting the searches
-- ---------------------------------------------------------------------------
-- One row per search sent, with what was typed and how much came back. No account, no device: the aim is to
-- know which trades are asked for and missing, not who asked.
create table public.search_log (
  id          bigint generated always as identity primary key,
  query       text not null check (char_length(query) between 2 and 80),
  category_id smallint references public.categories(id) on delete set null,
  department  text,
  results     integer not null check (results >= 0),
  created_at  timestamptz not null default now()
);
create index search_log_recent on public.search_log (created_at desc);
alter table public.search_log enable row level security;
revoke all on public.search_log from anon, authenticated;

create or replace function public.log_search(p_query text, p_category_id smallint default null, p_city_id integer default null, p_results integer default 0)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_q text := left(private.immutable_unaccent(lower(btrim(regexp_replace(coalesce(p_query, ''), '\s+', ' ', 'g')))), 80);
begin
  if auth.uid() is null then return; end if;
  -- nothing that looks like a contact detail (an e-mail address, a phone number)
  if char_length(v_q) < 2 or v_q ~ '@' or v_q ~ '\d{6,}' then return; end if;
  -- a flood of searches is not worth counting
  if (select count(*) from public.search_log l where l.created_at > now() - interval '1 minute') >= 300 then return; end if;
  insert into public.search_log (query, category_id, department, results)
  values (v_q,
          (select c.id from public.categories c where c.id = p_category_id and c.parent_id is null),
          (select ci.department from public.cities ci where ci.id = p_city_id),
          greatest(coalesce(p_results, 0), 0));
end $$;
revoke execute on function public.log_search(text, smallint, integer, integer) from public, anon;
grant execute on function public.log_search(text, smallint, integer, integer) to authenticated;

-- Admin: the most frequent searches and the ones that found nothing, over the last days.
create or replace function public.admin_search_stats(p_days integer default 30)
returns table (query text, searches integer, no_result integer, last_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  return query
  with agg as (
    select l.query as q, count(*)::integer as n, (count(*) filter (where l.results = 0))::integer as z, max(l.created_at) as t
      from public.search_log l
     where l.created_at >= now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 90))
     group by l.query
  )
  select a.q, a.n, a.z, a.t
    from agg a
   where a.q in (select b.q from agg b order by b.n desc, b.q limit 30)
      or a.q in (select b.q from agg b where b.z > 0 order by b.z desc, b.q limit 30)
   order by a.n desc, a.q;
end $$;
revoke execute on function public.admin_search_stats(integer) from public, anon;
grant execute on function public.admin_search_stats(integer) to authenticated;

-- Kept 90 days.
create or replace function private.purge_search_log() returns void
language sql security definer set search_path = '' as $$
  delete from public.search_log where created_at < now() - interval '90 days'
$$;
revoke execute on function private.purge_search_log() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('bizz-purge-search-log', '23 4 * * *', 'select private.purge_search_log()');
  end if;
end $$;
