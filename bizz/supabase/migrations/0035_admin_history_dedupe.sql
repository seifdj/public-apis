-- Bizz: one line per decision in an account's history.
-- Warnings and suspensions are written both to the admin journal and to moderation_actions,
-- so the history showed them twice. They now come from moderation_actions only (which also
-- carries the reverted state); the admin journal keeps them for the record.

create or replace function public.admin_user_detail(p_user_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  p public.profiles;
  sh public.shops;
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  select * into p from public.profiles where id = p_user_id and deleted_at is null;
  if not found then raise exception 'USER_NOT_FOUND'; end if;
  select * into sh from public.shops where owner_id = p_user_id and deleted_at is null;
  return jsonb_build_object(
    'id', p.id, 'username', p.username::text, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
    'created_at', p.created_at, 'phone_verified', p.phone_verified, 'is_admin', p.is_admin, 'is_moderator', p.is_moderator,
    'suspended_until', case when p.suspended_until > now() then p.suspended_until end,
    'last_sign_in_at', (select to_jsonb(u)->>'last_sign_in_at' from auth.users u where u.id = p.id),   -- read as json: the local test stub of auth.users has no such column
    'city', (select c.name || ' (' || c.department || ')' from public.cities c where c.id = p.city_id),
    'shop', case when sh.id is null then null else jsonb_build_object(
      'id', sh.id, 'name', sh.name, 'slug', sh.slug::text, 'status', sh.status, 'is_founder', sh.is_founder,
      'followers', sh.followers_count, 'rating_avg', sh.rating_avg, 'rating_count', sh.rating_count, 'created_at', sh.created_at) end,
    'stats', jsonb_build_object(
      'posts_live', (select count(*) from public.posts x where x.author_id = p.id and x.deleted_at is null and x.visibility = 'visible' and x.status in ('available', 'reserved') and x.expires_at > now()),
      'posts_total', (select count(*) from public.posts x where x.author_id = p.id and x.deleted_at is null),
      'posts_hidden', (select count(*) from public.posts x where x.author_id = p.id and x.deleted_at is null and x.visibility = 'hidden_by_moderation'),
      'reports_open', (select count(*) from public.reports r where r.status = 'open' and (r.shop_id = sh.id or r.message_id in (select m.id from public.messages m where m.sender_id = p.id))),
      'reports_total', (select count(*) from public.reports r where r.shop_id = sh.id or r.message_id in (select m.id from public.messages m where m.sender_id = p.id)),
      'sanctions', (select count(*) from public.moderation_actions a where a.target_user_id = p.id and a.action in ('hide_post', 'remove_post', 'delete_message', 'suspend_shop', 'warn', 'hide_review')),
      'messages_30d', (select count(*) from public.messages m where m.sender_id = p.id and m.created_at >= now() - interval '30 days'),
      'credits', coalesce((select sum(c.remaining) from public.post_credits c where c.user_id = p.id and c.remaining > 0 and c.expires_at > now()), 0)),
    'plus', (select jsonb_build_object('until', x.expires_at, 'source', x.source, 'active', x.expires_at > now()) from public.subscriptions x where x.user_id = p.id),
    -- the admin journal and the moderation decisions about this person, newest first
    'history', coalesce((
      select jsonb_agg(h order by h.at desc) from (
        select 'admin' as origin, a.action as kind, a.details, a.created_at as at,
               (select q.display_name from public.profiles q where q.id = a.admin_id) as by_name
          from public.admin_audit a where a.user_id = p.id and a.action not in ('warn', 'suspend', 'unsuspend')
        union all
        select 'moderation', m.action::text, jsonb_build_object('reason', m.reason, 'until', m.suspended_until, 'reverted', m.reverted_at is not null, 'appeal', m.appeal_status), m.created_at,
               (select q.display_name from public.profiles q where q.id = m.moderator_id)
          from public.moderation_actions m where m.target_user_id = p.id and m.action <> 'ignore'
        order by 4 desc limit 40) h), '[]'::jsonb)
  );
end $$;
