-- 0071: a search that corrects, widens and scales.
--
-- Measured before (2027-01-01, 179 publications online): a search read every publication one by one, looking up
-- its category, its shop and its city each time: 73 ms and 5 500 pages read for « gateau anniversaire ». That
-- grows with the number of publications. And on forty real searches: a misspelling lost two thirds of the
-- results (« gato » 4, « gateau » 13), some everyday words found nothing (« manucure » 0 while « ongles » 13),
-- and a shop's name typed in one word found nothing (« sweetcakes » 0).
--
-- What changes:
--   * the searchable document of a publication is stored (`search_doc`) and indexed, with the text the
--     misspelling arm compares (`search_text`): the search no longer rebuilds them for every row;
--   * a vocabulary of the words really used (`private.search_words`) puts a misspelled word right before searching;
--   * a small table of synonyms (`private.search_synonyms`) widens a word to its everyday equivalents;
--   * the last word typed also matches as a beginning (« cak » finds « cake »);
--   * the shop's name in one word and its identifier are part of the document.

-- ---------------------------------------------------------------------------------------------------------------
-- 1. The stored document

alter table public.posts add column search_doc tsvector, add column search_text text;

-- the vocabulary: every word really used by the publications, the shops and the categories (filled in part 3)
create table private.search_words (
  word text primary key,
  n    integer not null
);
create index search_words_trgm on private.search_words using gin (word extensions.gin_trgm_ops);


/** Everything a publication can be found by. The shop's name also in one word, and its identifier as words. */
create function private.post_full_doc(p_title text, p_hashtags text[], p_description text, p_category_id smallint,
                                      p_subcategory_id smallint, p_type public.post_type, p_shop_id uuid, p_city_id integer)
returns tsvector language sql stable security definer set search_path = '' as $$
  select private.post_search_vector(p_title, p_hashtags, p_description)
      || to_tsvector('french'::regconfig, private.immutable_unaccent(lower(
           coalesce((select c.label from public.categories c where c.id = p_category_id), '') || ' '
        || coalesce((select c.label from public.categories c where c.id = p_subcategory_id), '') || ' '
        || case p_type when 'rental' then 'location louer' when 'service' then 'service prestation' when 'creation' then 'creation fait main' else '' end || ' '
        || coalesce((select s.name || ' ' || replace(s.name, ' ', '') || ' ' || replace(s.slug::text, '_', ' ')
                       from public.shops s where s.id = p_shop_id), '') || ' '
        || coalesce((select ci.name from public.cities ci where ci.id = p_city_id), ''))))
$$;

create function private.posts_search_fill() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.search_doc := private.post_full_doc(new.title, new.hashtags, new.description, new.category_id, new.subcategory_id, new.type, new.shop_id, new.city_id);
  new.search_text := private.immutable_unaccent(lower(coalesce(new.title, '') || ' ' || coalesce(array_to_string(new.hashtags, ' '), '')));
  -- the vocabulary learns these words at once: a word just published must never be taken for a misspelling
  insert into private.search_words (word, n)
  select distinct x.word, 1
    from regexp_split_to_table(new.search_text || ' ' || private.immutable_unaccent(lower(coalesce(new.description, '')
           || ' ' || coalesce((select ci.name from public.cities ci where ci.id = new.city_id), ''))), '[^a-z0-9]+') as x(word)
   where length(x.word) >= 3 and x.word !~ '^[0-9]+$'
  on conflict (word) do nothing;
  return new;
end $$;

-- « zz »: after the trigger that may still change the city of the row
create trigger posts_zz_search_fill before insert or update of title, hashtags, description, category_id, subcategory_id, type, city_id, shop_id
  on public.posts for each row execute function private.posts_search_fill();

-- a shop renamed, a category relabelled: their publications are found by the new words. These updates touch the
-- two search columns only, which no other trigger of `posts` listens to.
create function private.shops_search_refresh() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.posts p
     set search_doc = private.post_full_doc(p.title, p.hashtags, p.description, p.category_id, p.subcategory_id, p.type, p.shop_id, p.city_id)
   where p.shop_id = new.id;
  return null;
end $$;
create trigger shops_search_refresh after update of name, slug on public.shops
  for each row when (old.name is distinct from new.name or old.slug is distinct from new.slug)
  execute function private.shops_search_refresh();

create function private.categories_search_refresh() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.posts p
     set search_doc = private.post_full_doc(p.title, p.hashtags, p.description, p.category_id, p.subcategory_id, p.type, p.shop_id, p.city_id)
   where p.category_id = new.id or p.subcategory_id = new.id;
  return null;
end $$;
create trigger categories_search_refresh after update of label on public.categories
  for each row when (old.label is distinct from new.label)
  execute function private.categories_search_refresh();

update public.posts p
   set search_doc = private.post_full_doc(p.title, p.hashtags, p.description, p.category_id, p.subcategory_id, p.type, p.shop_id, p.city_id),
       search_text = private.immutable_unaccent(lower(coalesce(p.title, '') || ' ' || coalesce(array_to_string(p.hashtags, ' '), '')));

create index posts_search_doc on public.posts using gin (search_doc);
create index posts_search_text_trgm on public.posts using gin (search_text extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------------------------------------------------
-- 2. Synonyms: words of the same group find each other. Unaccented, lower case, singular.

create table private.search_synonyms (
  word text primary key,
  grp  smallint not null
);
create index search_synonyms_grp on private.search_synonyms (grp);
insert into private.search_synonyms (grp, word) values
  (1, 'gateau'), (1, 'cake'),
  (2, 'ongle'), (2, 'manucure'), (2, 'nail'),
  (3, 'coiffure'), (3, 'coiffeur'), (3, 'coiffeuse'),
  (4, 'barbe'), (4, 'barbier'),
  (5, 'basket'), (5, 'sneaker'),
  (6, 'burger'), (6, 'hamburger'),
  (7, 'tresse'), (7, 'braid'),
  (8, 'maquillage'), (8, 'makeup'),
  (9, 'voiture'), (9, 'auto'),
  (10, 'nettoyage'), (10, 'lavage'),
  (11, 'telephone'), (11, 'smartphone'), (11, 'portable'),
  (12, 'vetement'), (12, 'habit'), (12, 'fringue'),
  (13, 'anniversaire'), (13, 'anniv'),
  (14, 'traiteur'), (14, 'buffet'),
  (15, 'velo'), (15, 'bicyclette'),
  (16, 'demenagement'), (16, 'demenageur'),
  (17, 'bijou'), (17, 'bijoux'),
  (18, 'sono'), (18, 'enceinte'),
  (19, 'cours'), (19, 'lecon'), (19, 'soutien');

-- ---------------------------------------------------------------------------------------------------------------
-- 3. The vocabulary is rebuilt every hour: the counts are set right, the words no longer used go

create function private.refresh_search_words() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  delete from private.search_words;
  insert into private.search_words (word, n)
  select x.word, count(*)::integer
    from (
      select private.immutable_unaccent(lower(p.title || ' ' || coalesce(array_to_string(p.hashtags, ' '), '') || ' ' || coalesce(p.description, ''))) as txt
        from public.posts p where p.deleted_at is null and p.visibility = 'visible'
      union all
      select private.immutable_unaccent(lower(s.name || ' ' || replace(s.name, ' ', '') || ' ' || replace(s.slug::text, '_', ' '))) from public.shops s where s.deleted_at is null
      union all
      select private.immutable_unaccent(lower(c.label)) from public.categories c
      union all
      -- the cities where something is sold: « venissieux » is a place, not a misspelling
      select private.immutable_unaccent(lower(ci.name)) from public.cities ci
       where ci.id in (select p.city_id from public.posts p union select s.city_id from public.shops s)
      union all
      select y.word from private.search_synonyms y
    ) src
    cross join lateral regexp_split_to_table(src.txt, '[^a-z0-9]+') as x(word)
   where length(x.word) >= 3 and x.word !~ '^[0-9]+$'
   group by x.word;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
select private.refresh_search_words();

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('bizz-search-words', '19 * * * *', 'select private.refresh_search_words()');
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- 4. From what is typed to what is searched

/**
 * A word as it should have been typed. Left alone when it is short, when it is known, or when it is the beginning
 * of a known word (someone still typing); otherwise the closest known word, the most used one on a tie.
 * 0.33 is where « gato » meets « gateau » and « sac » does not yet meet « sauce ».
 */
create function private.search_fix_word(p_word text) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when length(p_word) < 4 then p_word
    when exists (select 1 from private.search_words w where w.word = p_word or w.word like p_word || '%') then p_word
    else coalesce((select w.word from private.search_words w
                    where w.word operator(extensions.%) p_word and extensions.similarity(w.word, p_word) >= 0.33
                    order by extensions.similarity(w.word, p_word) desc, w.n desc, w.word
                    limit 1), p_word)
  end
$$;

/**
 * The query run against the stored document. Every word must be found (« gateau anniversaire »), each one as
 * typed, as put right, or as a synonym of either; the last word also as a beginning (of a word, or of a synonym
 * from five letters). Putting a word right widens
 * the search and never replaces what was typed: a wrong guess adds results, it cannot hide the right ones.
 * `p_q` is lower case and unaccented.
 * Null when nothing can be searched (no word, or only words like « de » and « la »).
 */
create function private.search_tsquery(p_q text) returns tsquery
language sql stable security definer set search_path = '' as $$
  with tok as (
    select t.word, t.ord
      from regexp_split_to_table(coalesce(p_q, ''), '[^a-z0-9]+') with ordinality as t(word, ord)
     where length(t.word) >= 2
  ),
  fixed as (
    select tok.word as typed, private.search_fix_word(tok.word) as word, tok.ord, tok.ord = max(tok.ord) over () as is_last from tok
  ),
  alt as (
    select f.ord,
           (select string_agg(a.w || case when f.is_last and a.w = f.typed and length(a.w) >= 3 then ':*' else '' end, ' | ')
              from (select f.typed as w
                    union
                    select f.word
                    union
                    select s2.word from private.search_synonyms s1
                      join private.search_synonyms s2 on s2.grp = s1.grp
                     where s1.word in (f.typed, f.word, regexp_replace(f.typed, '[sx]$', ''), regexp_replace(f.word, '[sx]$', ''))
                        -- someone still typing « manucur » already gets what « manucure » finds
                        or (f.is_last and length(f.typed) >= 5 and s1.word like f.typed || '%')) a) as words
      from fixed f
  )
  select nullif(to_tsquery('french'::regconfig, string_agg('(' || alt.words || ')', ' & ' order by alt.ord))::text, '')::tsquery
    from alt
$$;

/** What the search also looked for, when it put a word right: « gato anniv » gives « gateau anniv ». Null when nothing changed. */
create function public.search_corrected(p_query text) returns text
language sql stable security definer set search_path = '' as $$
  with tok as (
    select t.word, t.ord
      from regexp_split_to_table(private.immutable_unaccent(lower(btrim(coalesce(p_query, '')))), '[^a-z0-9]+') with ordinality as t(word, ord)
     where length(t.word) >= 2
  ),
  fixed as (select tok.word, private.search_fix_word(tok.word) as right_word, tok.ord from tok)
  select case when bool_or(fixed.word <> fixed.right_word) then string_agg(fixed.right_word, ' ' order by fixed.ord) end from fixed
$$;

-- ---------------------------------------------------------------------------------------------------------------
-- 5. The two searches, on the stored columns

-- the two functions carry a pg_trgm setting (0.45, the tolerance the search always had; the default is 0.6).
-- The setting only exists once pg_trgm is loaded in the session: this call loads it.
select extensions.word_similarity('a', 'a');

CREATE OR REPLACE FUNCTION public.search_posts(p_query text DEFAULT NULL::text, p_category_id smallint DEFAULT NULL::smallint, p_type post_type DEFAULT NULL::post_type, p_city_id integer DEFAULT NULL::integer, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_radius_km integer DEFAULT NULL::integer, p_price_min integer DEFAULT NULL::integer, p_price_max integer DEFAULT NULL::integer, p_min_rating numeric DEFAULT NULL::numeric, p_sort text DEFAULT 'relevance'::text, p_limit integer DEFAULT 24, p_offset integer DEFAULT 0, p_delivery boolean DEFAULT NULL::boolean, p_since_hours integer DEFAULT NULL::integer, p_types post_type[] DEFAULT NULL::post_type[], p_subcategory_id smallint DEFAULT NULL::smallint, p_audience audience DEFAULT NULL::audience, p_network text DEFAULT NULL::text, p_kind text DEFAULT NULL::text, p_open_now boolean DEFAULT NULL::boolean)
 RETURNS TABLE(id uuid, shop_id uuid, author_id uuid, type post_type, title text, description text, hashtags text[], price_mode price_mode, price_cents integer, status post_status, category_id smallint, city_id integer, city_name text, department text, published_at timestamp with time zone, likes_count integer, saves_count integer, media jsonb, shop_slug text, shop_name text, shop_avatar_url text, shop_is_founder boolean, liked boolean, saved boolean, following boolean, distance_km numeric, rank_ts timestamp with time zone, delivery text, delivery_free boolean, total_count bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET "pg_trgm.word_similarity_threshold" TO '0.45'
AS $function$
  with typed as materialized (
    select private.immutable_unaccent(lower(nullif(btrim(coalesce(p_query, '')), ''))) as q
  ),
  -- materialized: the query is built once. Left to the planner it is folded into the scan and rebuilt for every row.
  params as materialized (
    select (select auth.uid()) as uid,
           private.search_origin(p_lat, p_lng, p_city_id) as origin,
           typed.q,
           -- 0071: the words as searched, once for the whole query: misspellings put right, synonyms added
           private.search_tsquery(typed.q) as tsq
      from typed
  ),
  -- 0071: with words, the publications come from two indexes read in one pass: the stored document (title,
  -- hashtags, description, category, kind of offer, shop, city) and the text a misspelling is compared with. The
  -- words are handed to the scan as values already worked out, `(select ... from params)`: that is what lets the
  -- planner use the indexes. Without words, the second branch alone runs and reads the publications as before.
  base as (
    select p.* from public.posts p
     where p.search_doc @@ (select params.tsq from params)
        or (select params.q from params) operator(extensions.<%) p.search_text
    union all
    select p.* from public.posts p
     where (select params.q from params) is null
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
                else coalesce(ts_rank(p.search_vector, params.tsq), 0) * 2
                     + extensions.word_similarity(params.q, p.search_text)
           end as relevance
      from base p
      join public.shops s on s.id = p.shop_id
      cross join params
     where p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
       and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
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
       and (p_open_now is not true or private.shop_open_now(s.hours, s.paused_at, s.back_on))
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
$function$;

CREATE OR REPLACE FUNCTION public.search_suggest(p_query text, p_types post_type[] DEFAULT NULL::post_type[])
 RETURNS TABLE(category_id smallint, label text, n integer)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
 SET "pg_trgm.word_similarity_threshold" TO '0.45'
AS $function$
  with typed as materialized (select private.immutable_unaccent(lower(nullif(btrim(coalesce(p_query, '')), ''))) as q),
  params as materialized (select typed.q, private.search_tsquery(typed.q) as tsq from typed)
  select c.id, c.label, count(*)::integer
    from public.posts p
    join public.categories c on c.id = p.category_id and c.is_active
    cross join params
   where params.q is not null and length(params.q) >= 2
     -- the words as values already worked out: one pass over the two indexes
     and (p.search_doc @@ (select params.tsq from params) or (select params.q from params) operator(extensions.<%) p.search_text)
     and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
     and (p_types is null or p.type = any (p_types))
     and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
   group by c.id, c.label
   order by count(*) desc, c.label
   limit 3
$function$;

-- the shop directory: a shop is also found by what it sells, with the same corrections and synonyms
CREATE OR REPLACE FUNCTION public.find_shops(p_query text DEFAULT NULL::text, p_city_id integer DEFAULT NULL::integer, p_lat double precision DEFAULT NULL::double precision, p_lng double precision DEFAULT NULL::double precision, p_radius_km integer DEFAULT 30, p_category_id smallint DEFAULT NULL::smallint, p_limit integer DEFAULT 20, p_type post_type DEFAULT NULL::post_type, p_types post_type[] DEFAULT NULL::post_type[], p_network text DEFAULT NULL::text, p_kind text DEFAULT NULL::text, p_open_now boolean DEFAULT NULL::boolean)
 RETURNS TABLE(id uuid, slug text, name text, avatar_url text, bio text, is_founder boolean, owner_id uuid, city_name text, department text, distance_km numeric, posts_count integer, followers_count integer, rating_avg numeric, rating_count integer, following boolean, delivery text, delivery_free boolean, offer_types post_type[], specialties smallint[], kinds text[], networks text[], previews text[])
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with typed as materialized (
    select private.immutable_unaccent(lower(nullif(btrim(coalesce(p_query, '')), ''))) as q
  ),
  -- materialized: the query is built once (0071), not once per shop
  params as materialized (
    select (select auth.uid()) as uid,
           private.search_origin(p_lat, p_lng, p_city_id) as origin,
           typed.q,
           private.search_tsquery(typed.q) as tsq
      from typed
  ),
  found as (
    select s.*, params.q, params.tsq, params.origin, params.uid,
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
                                      -- 0071: the stored document, and the words put right and widened
                                      and p.search_doc @@ s.tsq))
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
     and (p_open_now is not true or private.shop_open_now(s.hours, s.paused_at, s.back_on))
     and (p_category_id is null or p_category_id = any (s.specialties) or exists (
            select 1 from public.posts p
             where p.shop_id = s.id and p.category_id = p_category_id and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available'
               and (p.is_showcase or p.expires_at > now())))
   order by
     case when s.q is not null then extensions.word_similarity(s.q, private.immutable_unaccent(lower(s.name))) end desc nulls last,
     extensions.ST_Distance(s.location, s.origin) asc nulls last,
     s.posts_count desc, s.id
   limit least(greatest(coalesce(p_limit, 20), 1), 50)
$function$;

-- no policy: nobody reads these two tables directly, only the functions above do (they run as their owner)
alter table private.search_synonyms enable row level security;
alter table private.search_words enable row level security;
revoke all on private.search_synonyms, private.search_words from public, anon, authenticated;
revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.search_corrected(text) to authenticated;
-- the two searches run with the caller's rights: the caller must be allowed to build the query
grant execute on function private.search_tsquery(text) to authenticated;
