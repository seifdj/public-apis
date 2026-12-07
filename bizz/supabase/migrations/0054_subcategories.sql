-- 0054. Sub-categories (owner's request, 2026-12-07): « Baskets », « Survêtements », « Tresses »…
--
-- The categories stay the first choice everywhere (home, search tiles, feed). A sub-category is an optional
-- detail of a post: the seller picks one under the category, and the search results of a category can be
-- narrowed to it. Only the most searched ones, 3 to 10 per category; « Autre » has none.
-- Clothes and jewellery also say who they are for (« Femme », « Homme », « Mixte »), optional too.
--
-- Sub-categories are rows of `categories` with a `parent_id` (the column exists since 0004). The post keeps
-- its top-level `category_id`, so nothing that counts or filters by category changes; the sub-category is a
-- new column beside it.

alter table public.categories add column audience boolean not null default false;
comment on column public.categories.audience is 'The posts of this category can say who they are for (Femme, Homme, Mixte).';
update public.categories set audience = true where slug in ('fashion', 'jewelry') and parent_id is null;

create type public.audience as enum ('women', 'men', 'unisex');

alter table public.posts
  add column subcategory_id smallint references public.categories(id),
  add column audience public.audience;
create index posts_subcategory on public.posts (subcategory_id) where subcategory_id is not null;

-- Sub-categories, in the order they are offered (most searched first). They take the icon of their category.
insert into public.categories (slug, label, icon, parent_id, sort_order)
select v.slug, v.label, c.icon, c.id, v.sort_order
  from (values
  ('food', 'food-cakes', 'Gâteaux d''anniversaire', 1),
  ('food', 'food-cookies', 'Cookies et cupcakes', 2),
  ('food', 'food-oriental', 'Pâtisseries orientales', 3),
  ('food', 'food-viennoiserie', 'Viennoiseries et brioches', 4),
  ('food', 'food-sweet-table', 'Sweet table et plateaux', 5),
  ('food', 'food-chocolate', 'Chocolats et confiseries', 6),
  ('traiteur', 'traiteur-everyday', 'Plats du quotidien', 1),
  ('traiteur', 'traiteur-oriental', 'Cuisine orientale', 2),
  ('traiteur', 'traiteur-african', 'Cuisine africaine', 3),
  ('traiteur', 'traiteur-antillean', 'Cuisine antillaise', 4),
  ('traiteur', 'traiteur-asian', 'Cuisine asiatique', 5),
  ('traiteur', 'traiteur-buffet', 'Buffets et événements', 6),
  ('snack', 'snack-burgers', 'Burgers', 1),
  ('snack', 'snack-tacos', 'Tacos et wraps', 2),
  ('snack', 'snack-pizza', 'Pizzas', 3),
  ('snack', 'snack-kebab', 'Kebab', 4),
  ('snack', 'snack-chicken', 'Poulet frit', 5),
  ('snack', 'snack-sandwich', 'Sandwichs et paninis', 6),
  ('restaurant', 'restaurant-french', 'Cuisine française', 1),
  ('restaurant', 'restaurant-oriental', 'Cuisine orientale', 2),
  ('restaurant', 'restaurant-italian', 'Pizzeria et italien', 3),
  ('restaurant', 'restaurant-asian', 'Cuisine asiatique', 4),
  ('restaurant', 'restaurant-african', 'Cuisine africaine', 5),
  ('restaurant', 'restaurant-brunch', 'Brunch', 6),
  ('restaurant', 'restaurant-groups', 'Groupes et privatisation', 7),
  ('hair', 'hair-braids', 'Tresses et braids', 1),
  ('hair', 'hair-locks', 'Locks', 2),
  ('hair', 'hair-men', 'Coupe homme et barbier', 3),
  ('hair', 'hair-women', 'Coupe et brushing femme', 4),
  ('hair', 'hair-color', 'Coloration et mèches', 5),
  ('hair', 'hair-wigs', 'Perruques et lace', 6),
  ('hair', 'hair-wedding', 'Coiffure de mariage', 7),
  ('beauty', 'beauty-nails', 'Ongles', 1),
  ('beauty', 'beauty-lashes', 'Cils et sourcils', 2),
  ('beauty', 'beauty-makeup', 'Maquillage', 3),
  ('beauty', 'beauty-facial', 'Soins du visage', 4),
  ('beauty', 'beauty-waxing', 'Épilation', 5),
  ('beauty', 'beauty-products', 'Produits de beauté', 6),
  ('wellness', 'wellness-massage', 'Massage', 1),
  ('wellness', 'wellness-body', 'Soins du corps', 2),
  ('wellness', 'wellness-relax', 'Relaxation et sophrologie', 3),
  ('fashion', 'fashion-sneakers', 'Baskets', 1),
  ('fashion', 'fashion-shoes', 'Chaussures', 2),
  ('fashion', 'fashion-tracksuits', 'Survêtements et joggings', 3),
  ('fashion', 'fashion-tops', 'Hauts et t-shirts', 4),
  ('fashion', 'fashion-sweats', 'Pulls et sweats', 5),
  ('fashion', 'fashion-pants', 'Pantalons et jeans', 6),
  ('fashion', 'fashion-dresses', 'Robes et jupes', 7),
  ('fashion', 'fashion-coats', 'Vestes et manteaux', 8),
  ('fashion', 'fashion-traditional', 'Tenues traditionnelles', 9),
  ('fashion', 'fashion-bags', 'Sacs', 10),
  ('jewelry', 'jewelry-necklaces', 'Colliers', 1),
  ('jewelry', 'jewelry-rings', 'Bagues', 2),
  ('jewelry', 'jewelry-bracelets', 'Bracelets', 3),
  ('jewelry', 'jewelry-earrings', 'Boucles d''oreilles', 4),
  ('jewelry', 'jewelry-watches', 'Montres', 5),
  ('jewelry', 'jewelry-accessories', 'Lunettes, casquettes et ceintures', 6),
  ('handmade', 'handmade-candles', 'Bougies et senteurs', 1),
  ('handmade', 'handmade-sewing', 'Couture et tricot', 2),
  ('handmade', 'handmade-ceramics', 'Céramique et poterie', 3),
  ('handmade', 'handmade-custom', 'Personnalisation', 4),
  ('handmade', 'handmade-stationery', 'Papeterie et faire-part', 5),
  ('home', 'home-furniture', 'Meubles', 1),
  ('home', 'home-decor', 'Décoration', 2),
  ('home', 'home-appliances', 'Électroménager', 3),
  ('home', 'home-kitchen', 'Vaisselle et cuisine', 4),
  ('home', 'home-garden', 'Jardin et plantes', 5),
  ('tech', 'tech-phones', 'Téléphones', 1),
  ('tech', 'tech-computers', 'Ordinateurs et tablettes', 2),
  ('tech', 'tech-gaming', 'Consoles et jeux vidéo', 3),
  ('tech', 'tech-audio', 'Audio et casques', 4),
  ('tech', 'tech-tv', 'TV et image', 5),
  ('tech', 'tech-repair', 'Réparation', 6),
  ('culture', 'culture-books', 'Livres', 1),
  ('culture', 'culture-manga', 'Mangas et BD', 2),
  ('culture', 'culture-boardgames', 'Jeux de société', 3),
  ('culture', 'culture-cards', 'Cartes à collectionner', 4),
  ('culture', 'culture-music', 'Vinyles et CD', 5),
  ('kids', 'kids-clothes', 'Vêtements enfant', 1),
  ('kids', 'kids-toys', 'Jouets', 2),
  ('kids', 'kids-gear', 'Poussettes et puériculture', 3),
  ('kids', 'kids-childcare', 'Garde d''enfants', 4),
  ('pets', 'pets-supplies', 'Accessoires et nourriture', 1),
  ('pets', 'pets-grooming', 'Toilettage', 2),
  ('pets', 'pets-sitting', 'Garde et promenade', 3),
  ('pets', 'pets-training', 'Éducation', 4),
  ('cleaning', 'cleaning-housework', 'Ménage', 1),
  ('cleaning', 'cleaning-ironing', 'Repassage', 2),
  ('cleaning', 'cleaning-windows', 'Vitres', 3),
  ('cleaning', 'cleaning-seniors', 'Aide aux seniors', 4),
  ('services', 'services-plumbing', 'Plomberie', 1),
  ('services', 'services-electrical', 'Électricité', 2),
  ('services', 'services-painting', 'Peinture', 3),
  ('services', 'services-assembly', 'Montage de meubles', 4),
  ('services', 'services-odd-jobs', 'Petits travaux', 5),
  ('services', 'services-gardening', 'Jardinage', 6),
  ('moving', 'moving-moving', 'Déménagement', 1),
  ('moving', 'moving-transport', 'Transport et livraison', 2),
  ('moving', 'moving-clearance', 'Débarras', 3),
  ('lessons', 'lessons-tutoring', 'Soutien scolaire', 1),
  ('lessons', 'lessons-languages', 'Langues', 2),
  ('lessons', 'lessons-music', 'Musique', 3),
  ('lessons', 'lessons-sport', 'Coach sportif', 4),
  ('lessons', 'lessons-computing', 'Informatique', 5),
  ('creative', 'creative-photo', 'Photographe', 1),
  ('creative', 'creative-video', 'Vidéaste', 2),
  ('creative', 'creative-design', 'Graphisme et logo', 3),
  ('creative', 'creative-web', 'Site internet', 4),
  ('creative', 'creative-social', 'Réseaux sociaux', 5),
  ('events', 'events-decor', 'Décoration', 1),
  ('events', 'events-dj', 'DJ et animation', 2),
  ('events', 'events-planner', 'Organisation', 3),
  ('events', 'events-henna', 'Henné', 4),
  ('vehicles', 'vehicles-cars', 'Voitures', 1),
  ('vehicles', 'vehicles-motorbikes', 'Motos et scooters', 2),
  ('vehicles', 'vehicles-bikes', 'Vélos et trottinettes', 3),
  ('vehicles', 'vehicles-parts', 'Pièces et accessoires', 4),
  ('vehicles', 'vehicles-cleaning', 'Lavage', 5),
  ('vehicles', 'vehicles-repair', 'Mécanique', 6),
  ('sport', 'sport-fitness', 'Fitness et musculation', 1),
  ('sport', 'sport-team', 'Football et sports collectifs', 2),
  ('sport', 'sport-combat', 'Sports de combat', 3),
  ('sport', 'sport-outdoor', 'Plein air et glisse', 4),
  ('rental', 'rental-party', 'Matériel de fête', 1),
  ('rental', 'rental-vehicles', 'Voitures et utilitaires', 2),
  ('rental', 'rental-tools', 'Outillage', 3),
  ('rental', 'rental-venues', 'Salles', 4),
  ('rental', 'rental-sound', 'Son et lumière', 5)
  ) v (parent, slug, label, sort_order)
  join public.categories c on c.slug = v.parent and c.parent_id is null
on conflict (slug) do nothing;

-- Checks of a post: the category must be a top-level one; sub-category and « pour qui » are checked when given.
create or replace function private.check_post_fields(p jsonb) returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_title text := btrim(coalesce(p->>'title', ''));
  v_description text := btrim(coalesce(p->>'description', ''));
  v_bad text;
begin
  if char_length(v_title) not between 3 and 80 then raise exception 'INVALID_TITLE'; end if;
  if char_length(v_description) > 1000 then raise exception 'INVALID_DESCRIPTION'; end if;
  if coalesce(p->>'type', '') not in ('object', 'service', 'creation', 'rental') then raise exception 'INVALID_TYPE'; end if;
  if coalesce(p->>'price_mode', 'fixed') not in ('fixed', 'on_quote') then raise exception 'INVALID_PRICE'; end if;
  if coalesce(p->>'price_mode', 'fixed') = 'fixed' then
    if coalesce(p->>'price_cents', '') !~ '^[0-9]{1,9}$' or (p->>'price_cents')::bigint > 100000000 then raise exception 'INVALID_PRICE'; end if;
  end if;
  if coalesce(p->>'category_id', '') !~ '^[0-9]{1,4}$'
     or not exists (select 1 from public.categories c where c.id = (p->>'category_id')::smallint and c.is_active and c.parent_id is null) then
    raise exception 'INVALID_CATEGORY';
  end if;
  -- 0054: optional sub-category (a child of the category) and « pour qui » (only where the category asks for it)
  if coalesce(p->>'subcategory_id', '') <> '' then
    if p->>'subcategory_id' !~ '^[0-9]{1,4}$'
       or not exists (select 1 from public.categories c
                       where c.id = (p->>'subcategory_id')::smallint and c.is_active and c.parent_id = (p->>'category_id')::smallint) then
      raise exception 'INVALID_SUBCATEGORY';
    end if;
  end if;
  if coalesce(p->>'audience', '') <> '' then
    if p->>'audience' not in ('women', 'men', 'unisex')
       or not exists (select 1 from public.categories c where c.id = (p->>'category_id')::smallint and c.audience) then
      raise exception 'INVALID_POST_AUDIENCE';
    end if;
  end if;
  if coalesce(p->>'city_id', '') !~ '^[0-9]{1,9}$'
     or not exists (select 1 from public.cities c where c.id = (p->>'city_id')::integer) then
    raise exception 'INVALID_CITY';
  end if;
  if jsonb_typeof(coalesce(p->'hashtags', '[]'::jsonb)) <> 'array' then raise exception 'INVALID_HASHTAGS'; end if;

  v_bad := private.find_banned_keyword(v_title || ' ' || v_description || ' ' ||
             coalesce((select string_agg(x, ' ') from jsonb_array_elements_text(coalesce(p->'hashtags', '[]'::jsonb)) x), ''), 'block');
  if v_bad is not null then raise exception 'FORBIDDEN_CONTENT' using detail = v_bad; end if;
end $$;

-- create_post (as in 0052) also writes the sub-category and « pour qui ».
create or replace function public.create_post(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_shop public.shops%rowtype;
  v_post_id uuid;
  v_flag text;
  v_showcase boolean := coalesce((p->>'showcase')::boolean, false);
  v_max integer;
  v_review boolean;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;

  -- 1. Account prerequisites
  select * into v_profile from public.profiles where id = v_uid and deleted_at is null;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;
  if v_profile.suspended_until is not null and v_profile.suspended_until > now() then raise exception 'ACCOUNT_SUSPENDED'; end if;
  select * into v_shop from public.shops where owner_id = v_uid and deleted_at is null;
  if not found then raise exception 'NO_SHOP'; end if;
  if v_shop.status <> 'active' then raise exception 'SHOP_SUSPENDED'; end if;
  -- A verified phone is only asked for while SMS are switched on (features.sms).
  if not v_profile.phone_verified and private.sms_enabled() then raise exception 'PHONE_NOT_VERIFIED'; end if;

  -- 2. Content
  perform private.check_post_fields(p);

  -- 3. A publication consumes the quota (locks, consumes, or raises QUOTA_EXCEEDED; rolled back with the
  --    rest on any later error). A showcase article does not: it is limited by the size of the showcase.
  if v_showcase then
    perform 1 from public.shops s where s.id = v_shop.id for update;   -- one addition at a time per shop
    v_max := coalesce((private.setting('showcase.max_items'))::int, 12);
    if (select count(*) from public.posts x where x.shop_id = v_shop.id and x.is_showcase and x.deleted_at is null) >= v_max then raise exception 'SHOWCASE_FULL'; end if;
  else
    perform private.consume_post_quota(v_uid);
  end if;

  -- 4. Insert (location is filled from the city by trigger)
  v_review := private.review_required(v_uid);
  insert into public.posts (shop_id, author_id, type, title, description, hashtags, price_mode, price_cents, category_id, subcategory_id, audience, city_id, location, is_showcase, visibility, approved_at, expires_at)
  values (v_shop.id, v_uid, (p->>'type')::public.post_type, btrim(p->>'title'), nullif(btrim(coalesce(p->>'description', '')), ''),
          private.sanitize_hashtags(array(select jsonb_array_elements_text(coalesce(p->'hashtags', '[]'::jsonb)))),
          coalesce(p->>'price_mode', 'fixed')::public.price_mode,
          case when coalesce(p->>'price_mode', 'fixed') = 'fixed' then (p->>'price_cents')::integer end,
          (p->>'category_id')::smallint, nullif(p->>'subcategory_id', '')::smallint, nullif(p->>'audience', '')::public.audience,
          (p->>'city_id')::integer, v_shop.location, v_showcase,
          case when v_review then 'pending_review' else 'visible' end::public.visibility, case when v_review then null else now() end,
          case when v_showcase then now() + interval '100 years'   -- a showcase article stays until its seller removes it
               else now() + make_interval(days => coalesce((private.setting('quota.post_expiry_days'))::int, 60)) end)
  returning id into v_post_id;

  perform private.set_post_media(v_post_id, v_uid, p->'media');

  -- 5. Waiting for validation: the moderators of the zone are told. Otherwise a "flag" keyword still queues the post for them.
  if v_review then
    perform private.notify_reviewers(v_post_id);
  else
    v_flag := private.find_banned_keyword(coalesce(p->>'title', '') || ' ' || coalesce(p->>'description', ''), 'flag');
    if v_flag is not null then
      insert into private.job_queue (kind, payload) values ('keyword_flag', jsonb_build_object('post_id', v_post_id, 'term', v_flag));
    end if;
  end if;

  return v_post_id;
end $$;

-- update_post (as in 0025) also writes them.
create or replace function public.update_post(p_post_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  o public.posts;
  n public.posts;
  v_before text[];
  v_changed boolean;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into o from public.posts where id = p_post_id and author_id = v_uid and deleted_at is null for update;
  if not found then raise exception 'POST_NOT_FOUND'; end if;
  perform private.check_post_fields(p);

  update public.posts
     set type = (p->>'type')::public.post_type,
         title = btrim(p->>'title'),
         description = nullif(btrim(coalesce(p->>'description', '')), ''),
         hashtags = private.sanitize_hashtags(array(select jsonb_array_elements_text(coalesce(p->'hashtags', '[]'::jsonb)))),
         price_mode = coalesce(p->>'price_mode', 'fixed')::public.price_mode,
         price_cents = case when coalesce(p->>'price_mode', 'fixed') = 'fixed' then (p->>'price_cents')::integer end,
         category_id = (p->>'category_id')::smallint,
         -- an app that does not send them yet keeps them, as long as the category is unchanged
         subcategory_id = case when p ? 'subcategory_id' then nullif(p->>'subcategory_id', '')::smallint
                               when (p->>'category_id')::smallint = o.category_id then o.subcategory_id end,
         audience = case when p ? 'audience' then nullif(p->>'audience', '')::public.audience
                         when (p->>'category_id')::smallint = o.category_id then o.audience end,
         city_id = (p->>'city_id')::integer
   where id = p_post_id
  returning * into n;
  v_changed := (n.type, n.title, n.description, n.hashtags, n.category_id) is distinct from (o.type, o.title, o.description, o.hashtags, o.category_id);

  if p ? 'media' then
    v_before := array(select m.storage_path from public.post_media m where m.post_id = p_post_id order by m.position);
    perform private.set_post_media(p_post_id, v_uid, p->'media');
    v_changed := v_changed or v_before is distinct from array(select m.storage_path from public.post_media m where m.post_id = p_post_id order by m.position);
  end if;

  -- What people read changed: a moderator looks again. A refused post that is corrected is submitted again.
  if v_changed and (o.visibility = 'rejected' or (o.visibility = 'visible' and private.review_required(v_uid))) then
    update public.posts set visibility = 'pending_review', submitted_at = now() where id = p_post_id;
    perform private.notify_reviewers(p_post_id);
  end if;
end $$;

-- search_posts (as in 0048) with two more filters, and the sub-category name found by the text search.
drop function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean, integer, public.post_type[]);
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
       and not p.is_showcase
       and not exists (select 1 from public.post_media v where v.post_id = p.id and v.kind = 'video' and v.video_state is distinct from 'ready')
       and (params.q is null
            or p.search_vector @@ websearch_to_tsquery('french'::regconfig, params.q)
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

revoke execute on function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean, integer, public.post_type[], smallint, public.audience) from public, anon;
grant execute on function public.search_posts(text, smallint, public.post_type, integer, double precision, double precision, integer, integer, integer, numeric, text, integer, integer, boolean, integer, public.post_type[], smallint, public.audience) to authenticated;
