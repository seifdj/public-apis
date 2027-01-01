-- 0017_alert_price_format.sql
-- The alert notification wrote prices with a dot ("16.50 €"). French format: "16,50 €".
-- Same function as in 0016, only the price expression changes.

create or replace function private.match_search_alerts(p_post_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  with post as (
    select p.*, s.slug as shop_slug, s.name as shop_name,
           private.immutable_unaccent(lower(p.title || ' ' || array_to_string(p.hashtags, ' '))) as haystack
      from public.posts p join public.shops s on s.id = p.shop_id
     where p.id = p_post_id and p.deleted_at is null and p.visibility = 'visible' and p.status = 'available' and p.expires_at > now()
  ),
  hit as (
    select a.id as alert_id, a.user_id, post.id as post_id, post.title, post.shop_name, post.shop_slug, post.price_cents, post.price_mode
      from post
      join public.search_alerts a on a.is_active and a.user_id <> post.author_id
      left join public.cities ac on ac.id = a.city_id
     where not private.is_blocked_between(a.user_id, post.author_id)
       and (a.last_notified_at is null or a.last_notified_at < now() - interval '30 minutes')
       and (a.category_id is null or a.category_id = post.category_id)
       and (a.type is null or a.type = post.type)
       and (a.price_min_cents is null or post.price_cents >= a.price_min_cents)
       and (a.price_max_cents is null or post.price_cents <= a.price_max_cents)
       and (nullif(btrim(coalesce(a.query, '')), '') is null
            or post.search_vector @@ websearch_to_tsquery('french'::regconfig, private.immutable_unaccent(lower(btrim(a.query))))
            or extensions.word_similarity(private.immutable_unaccent(lower(btrim(a.query))), post.haystack) >= 0.45)
       and (a.city_id is null or a.radius_km is null
            or extensions.ST_DWithin(post.location, ac.location, a.radius_km * 1000))
  ),
  sent as (
    insert into public.notifications (user_id, kind, title, body, data)
    select h.user_id, 'search_alert', 'Nouveau pour ton alerte',
           h.title || ' · ' || case when h.price_mode = 'on_quote' or h.price_cents is null then 'sur devis'
                                    else replace(replace(trim(to_char(h.price_cents / 100.0, 'FM999999990.00')), '.00', ''), '.', ',') || ' €' end
             || ' · ' || h.shop_name,
           jsonb_build_object('post_id', h.post_id, 'alert_id', h.alert_id, 'shop_slug', h.shop_slug)
      from hit h
    returning (data->>'alert_id')::uuid as alert_id
  )
  update public.search_alerts a set last_notified_at = now() from sent where a.id = sent.alert_id;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
