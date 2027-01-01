-- Bizz: « Exporter mes données » (RGPD, droits d'accès et à la portabilité; step 14).
-- One call returns everything the person gave the app or the app keeps about them, as JSON, which the app
-- saves to a file. Messages: only those the person sent (the other side's words belong to the other side).
-- Not included: internal admin notes and the identity of moderators, as for the decisions screen.

create function public.export_my_data() returns jsonb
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
        'rating_count', s.rating_count, 'created_at', s.created_at, 'deleted_at', s.deleted_at) order by s.created_at), '[]'::jsonb)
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

revoke execute on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;
