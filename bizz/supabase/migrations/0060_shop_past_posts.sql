-- 0060: a shop page keeps a trace of what was published (2026-12-24).
--
-- A publication stays 7 days in the feed, then only its author can read it. A seller who publishes without
-- filling the showcase therefore had an empty page a week later: the shop looked closed. The page now lists, under
-- its publications, what the shop published lately and is no longer online: a photo, a title, a price.
--
-- Nothing else opens up: an expired publication still cannot be opened, searched or seen in the feed (the table
-- policy is unchanged). This function hands out the few fields of the list, for an active shop, the 12 most
-- recent of the last 90 days, never to someone the seller blocked (or who blocked the seller).

create or replace function public.shop_past_posts(p_shop_id uuid)
returns table (id uuid, title text, type public.post_type, price_cents integer, price_mode public.price_mode, published_at timestamptz, cover_path text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.title, p.type, p.price_cents, p.price_mode, p.published_at,
         (select m.storage_path from public.post_media m where m.post_id = p.id and m.kind = 'image' and m.storage_path is not null order by m.position limit 1)
    from public.posts p
    join public.shops s on s.id = p.shop_id
   where p.shop_id = p_shop_id
     and (select auth.uid()) is not null
     and s.status = 'active' and s.deleted_at is null
     and p.deleted_at is null and p.visibility = 'visible' and not p.is_showcase
     and (p.status = 'expired' or p.expires_at <= now())
     and p.expires_at > now() - interval '90 days'
     and not private.is_blocked_between((select auth.uid()), p.author_id)
   order by p.published_at desc
   limit 12;
$$;
revoke all on function public.shop_past_posts(uuid) from public, anon;
grant execute on function public.shop_past_posts(uuid) to authenticated;
