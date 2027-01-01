-- 0031. What a shop offers: objects, services, creations, rentals (the post types).
--
-- Chosen when the shop is opened (at least one), changed from "Modifier la boutique".
-- It is shown on the shop, it lets customers look for "a service near me" in the
-- directory, and the publish form starts on the right type. A seller can still
-- publish any type: the choice describes the shop, it does not lock the form.

-- Known types, once each, in the enum order. Shared by open_shop and the table check.
create function private.clean_offer_types(p public.post_type[]) returns public.post_type[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(t order by t), '{}') from (select distinct unnest(p) as t) x where t is not null
$$;

alter table public.shops add column offer_types public.post_type[] not null default '{}';

-- Shops opened before: what they already publish, or objects when they have published nothing.
update public.shops s
   set offer_types = coalesce(
         (select private.clean_offer_types(array_agg(p.type)) from public.posts p where p.shop_id = s.id and p.deleted_at is null having count(*) > 0),
         array['object']::public.post_type[]);

-- Rows written outside open_shop (scripts, admin) default to objects; open_shop always sets them.
alter table public.shops
  alter column offer_types set default array['object']::public.post_type[],
  add constraint shops_offer_types_valid check (cardinality(offer_types) between 1 and 4 and offer_types = private.clean_offer_types(offer_types));
create index shops_offer_types on public.shops using gin (offer_types);
grant update (offer_types) on public.shops to authenticated;

-- open_shop takes the types (required).
drop function public.open_shop(text, text, integer, text, text, text, text);
create function public.open_shop(
  p_name text,
  p_bio text default null,
  p_city_id integer default null,
  p_instagram text default null,
  p_snapchat text default null,
  p_tiktok text default null,
  p_whatsapp text default null,
  p_offer_types public.post_type[] default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_city integer;
  v_name text := btrim(coalesce(p_name, ''));
  v_bio text := nullif(btrim(coalesce(p_bio, '')), '');
  v_whatsapp text := nullif(regexp_replace(coalesce(p_whatsapp, ''), '[^0-9+]', '', 'g'), '');
  v_rank integer;
  v_shop_id uuid;
  v_types public.post_type[] := private.clean_offer_types(p_offer_types);
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_profile from public.profiles where id = v_uid;
  if not found or v_profile.deleted_at is not null then raise exception 'PROFILE_NOT_FOUND'; end if;
  if v_profile.terms_accepted_at is null then raise exception 'PROFILE_INCOMPLETE'; end if;
  if v_profile.suspended_until is not null and v_profile.suspended_until > now() then raise exception 'ACCOUNT_SUSPENDED'; end if;
  if exists (select 1 from public.shops s where s.owner_id = v_uid) then raise exception 'SHOP_EXISTS'; end if;
  if char_length(v_name) not between 2 and 40 then raise exception 'INVALID_SHOP_NAME'; end if;
  if v_bio is not null and char_length(v_bio) > 300 then raise exception 'INVALID_SHOP_BIO'; end if;
  if cardinality(v_types) = 0 then raise exception 'INVALID_OFFER_TYPES'; end if;

  v_city := coalesce(p_city_id, v_profile.city_id);
  if v_city is null or not exists (select 1 from public.cities c where c.id = v_city) then raise exception 'INVALID_CITY'; end if;

  -- Founder badge for the first N shops; serialized so two sign-ups cannot take the same rank.
  perform pg_advisory_xact_lock(hashtext('bizz.founder_rank'));
  select coalesce(max(s.founder_rank), 0) + 1 into v_rank from public.shops s;
  if v_rank > (private.setting('quota.founder_limit'))::int then v_rank := null; end if;

  insert into public.shops (owner_id, slug, name, bio, city_id, location, instagram, snapchat, tiktok, whatsapp, is_founder, founder_rank, avatar_url, offer_types)
  values (v_uid, v_profile.username, v_name, v_bio, v_city,
          (select c.location from public.cities c where c.id = v_city),
          left(private.clean_handle(p_instagram), 30), left(private.clean_handle(p_snapchat), 30),
          left(private.clean_handle(p_tiktok), 30), left(v_whatsapp, 20),
          v_rank is not null, v_rank, v_profile.avatar_url, v_types)
  returning id into v_shop_id;

  update public.profiles set role = 'seller', active_mode = 'seller' where id = v_uid;
  return v_shop_id;
end $$;

-- Directory: filter on a type, and say what each shop offers.
drop function public.find_shops(text, integer, double precision, double precision, integer, smallint, integer);
create function public.find_shops(
  p_query text default null,
  p_city_id integer default null,
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_km integer default 30,
  p_category_id smallint default null,
  p_limit integer default 20,
  p_type public.post_type default null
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
     and (p_category_id is null or exists (
            select 1 from public.posts p
             where p.shop_id = s.id and p.category_id = p_category_id and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available'))
   order by
     case when s.q is not null then extensions.word_similarity(s.q, private.immutable_unaccent(lower(s.name))) end desc nulls last,
     extensions.ST_Distance(s.location, s.origin) asc nulls last,
     s.posts_count desc, s.id
   limit least(greatest(coalesce(p_limit, 20), 1), 50)
$$;

-- ---------------------------------------------------------------------------
-- Grants + footer
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function private.clean_offer_types(public.post_type[]) to authenticated;
grant execute on function public.open_shop(text, text, integer, text, text, text, text, public.post_type[]) to authenticated;
grant execute on function public.find_shops(text, integer, double precision, double precision, integer, smallint, integer, public.post_type) to authenticated;
