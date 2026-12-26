-- 0063: the people who follow a shop are told when it publishes (2026-12-24).
--
-- Following a shop only filled a tab of the feed: the seller was told about a new follower, the follower was told
-- nothing. A follower now gets a notification (and a push) when the shop puts a publication online.
--
--   * Publications of the feed only, the first time they go online: not the showcase, not an edit, not a renewal.
--   * At most one per shop and per follower every 6 hours: a shop that publishes five things in a row rings once.
--   * Never between two people who blocked each other.
--
-- The moment is the one the search alerts already use: a `search_alert_match` job is queued exactly when a
-- publication goes online for the first time, whichever way it got there (straight away or after its review).

create or replace function private.notify_followers(p_post_id uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  insert into public.notifications (user_id, kind, title, body, data)
  select f.follower_id, 'system', s.name || ' a publié',
         p.title || ' · ' || case when p.price_mode = 'on_quote' or p.price_cents is null then 'sur devis'
                                  else replace(replace(trim(to_char(p.price_cents / 100.0, 'FM999999990.00')), '.00', ''), '.', ',') || ' €' end,
         jsonb_build_object('post_id', p.id, 'shop_slug', s.slug::text, 'followed', true)
    from public.posts p
    join public.shops s on s.id = p.shop_id and s.status = 'active' and s.deleted_at is null
    join public.follows f on f.shop_id = s.id
   where p.id = p_post_id and p.deleted_at is null and p.visibility = 'visible' and not p.is_showcase
     and f.follower_id <> p.author_id
     and not private.is_blocked_between(f.follower_id, p.author_id)
     and not exists (
       select 1 from public.notifications n
        where n.user_id = f.follower_id and n.data ->> 'followed' = 'true' and n.data ->> 'shop_slug' = s.slug::text
          and n.created_at > now() - interval '6 hours');
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function private.notify_followers(uuid) from public, anon, authenticated;

create or replace function private.job_notify_followers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify_followers((new.payload ->> 'post_id')::uuid);
  return null;
end $$;
revoke all on function private.job_notify_followers() from public, anon, authenticated;

create trigger job_queue_notify_followers after insert on private.job_queue
  for each row when (new.kind = 'search_alert_match') execute function private.job_notify_followers();
