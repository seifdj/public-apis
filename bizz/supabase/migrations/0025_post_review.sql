-- 0025_post_review.sql — Every publication is validated by a moderator before it goes online.
--
-- * moderation.review_required (on by default, switch in the admin settings): a new post, or a showcase
--   article, is created as 'pending_review'. Nobody but its author and the moderators can see it.
-- * review_post(): a moderator of the zone validates it, or refuses it with a reason sent to the seller.
--   A refusal is written in the moderation journal and can be contested like any other decision.
-- * The 60 days of a publication, its place in the feed and the search alerts start at the validation.
-- * Editing the content of an online post (title, description, hashtags, type, category, photos) sends it
--   back to validation; changing the price, the city or the status does not. A refused post that is
--   edited is submitted again. Nothing here costs a publication.
-- * An admin's own posts go online directly (a single admin could not validate their own).

insert into public.app_settings (key, value, description) values
  ('moderation.review_required', 'true', 'Validation de chaque publication par un modérateur avant la mise en ligne')
on conflict (key) do nothing;

alter table public.posts
  add column approved_at   timestamptz,                                              -- first validation
  add column submitted_at  timestamptz not null default now(),                       -- entry in the validation queue
  add column reviewed_by   uuid references public.profiles(id) on delete set null,
  add column reviewed_at   timestamptz,
  add column review_reason text;                                                     -- reason of the last refusal, shown to the seller
update public.posts set approved_at = published_at where visibility = 'visible';
create index posts_pending_review on public.posts (submitted_at) where visibility = 'pending_review' and deleted_at is null;
create index posts_reviewed_by on public.posts (reviewed_by) where reviewed_by is not null;

/** Must this person's posts be validated before going online? */
create or replace function private.review_required(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((private.setting('moderation.review_required'))::boolean, true) and not private.is_admin_db(p_uid)
$$;

/** Tells the staff covering the zone of a post that something waits for validation. One unread notification at most per person. */
create or replace function private.notify_reviewers(p_post_id uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, title, body, data)
  select s.id, 'moderation', 'Publication à valider', 'De nouvelles publications attendent ta validation.', jsonb_build_object('review', true)
    from public.posts p
    join public.cities c on c.id = p.city_id
    join public.profiles s on (s.is_admin or s.is_moderator) and s.deleted_at is null and s.id <> p.author_id
   where p.id = p_post_id
     and private.mod_scope_ok(s.id, c.department, p.city_id)
     and not exists (select 1 from public.notifications n where n.user_id = s.id and n.read_at is null and n.data->>'review' = 'true')
$$;

/** Puts a post online. The first time, its publication date, its place in the feed and its expiry start now. */
create or replace function private.approve_post(p_post_id uuid, p_by uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_first boolean; v_showcase boolean;
begin
  select p.approved_at is null, p.is_showcase into v_first, v_showcase from public.posts p where p.id = p_post_id for update;
  update public.posts p
     set visibility = 'visible', reviewed_by = p_by, reviewed_at = now(), review_reason = null,
         approved_at = coalesce(p.approved_at, now()),
         published_at = case when v_first then now() else p.published_at end,
         bumped_at = case when v_first then now() else p.bumped_at end,
         expires_at = case when v_first and not v_showcase then now() + make_interval(days => coalesce((private.setting('quota.post_expiry_days'))::int, 60)) else p.expires_at end
   where p.id = p_post_id;
  if v_first and not v_showcase then
    insert into private.job_queue (kind, payload) values ('search_alert_match', jsonb_build_object('post_id', p_post_id));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Publishing and editing
-- ---------------------------------------------------------------------------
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
  if not v_profile.phone_verified then raise exception 'PHONE_NOT_VERIFIED'; end if;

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
  insert into public.posts (shop_id, author_id, type, title, description, hashtags, price_mode, price_cents, category_id, city_id, location, is_showcase, visibility, approved_at, expires_at)
  values (v_shop.id, v_uid, (p->>'type')::public.post_type, btrim(p->>'title'), nullif(btrim(coalesce(p->>'description', '')), ''),
          private.sanitize_hashtags(array(select jsonb_array_elements_text(coalesce(p->'hashtags', '[]'::jsonb)))),
          coalesce(p->>'price_mode', 'fixed')::public.price_mode,
          case when coalesce(p->>'price_mode', 'fixed') = 'fixed' then (p->>'price_cents')::integer end,
          (p->>'category_id')::smallint, (p->>'city_id')::integer, v_shop.location, v_showcase,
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

-- Editing never consumes quota. Same payload as create_post; `media` is optional (kept when absent).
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

-- ---------------------------------------------------------------------------
-- Validation by a moderator
-- ---------------------------------------------------------------------------
/** Validates (p_approve) or refuses a post waiting for validation. A refusal needs a reason, sent to the seller. */
create or replace function public.review_post(p_post_id uuid, p_approve boolean, p_reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  p public.posts;
  v_department text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into p from public.posts x where x.id = p_post_id and x.deleted_at is null for update;
  if not found then raise exception 'POST_NOT_FOUND'; end if;
  select c.department into v_department from public.cities c where c.id = p.city_id;
  if not private.mod_scope_ok(v_uid, v_department, p.city_id) then raise exception 'NOT_ALLOWED'; end if;
  if p.author_id = v_uid then raise exception 'CANNOT_MODERATE_SELF'; end if;
  if p.visibility <> 'pending_review' then raise exception 'REVIEW_NOT_PENDING'; end if;

  if p_approve then
    perform private.approve_post(p.id, v_uid);
    insert into public.notifications (user_id, kind, title, body, data)
    values (p.author_id, 'moderation', case when p.is_showcase then 'Article validé' else 'Publication validée' end,
            '« ' || p.title || ' » est en ligne.', jsonb_build_object('post_id', p.id));
  else
    if v_reason is null or char_length(v_reason) < 5 then raise exception 'REASON_REQUIRED'; end if;
    v_reason := left(v_reason, 500);
    update public.posts set visibility = 'rejected', reviewed_by = v_uid, reviewed_at = now(), review_reason = v_reason where id = p.id;
    -- journal + notification with the reason; the seller can contest, or correct the post and submit it again
    insert into public.moderation_actions (moderator_id, action, target_type, target_user_id, shop_id, post_id, reason, department, city_id)
    values (v_uid, 'remove_post', 'post', p.author_id, p.shop_id, p.id, v_reason, v_department, p.city_id);
  end if;
end $$;

/** Posts of my zone waiting for validation, oldest first, with what is needed to decide. */
create or replace function public.moderation_review_queue() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_staff_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.submitted_at), '[]'::jsonb)
      from (
        select p.id, p.title, p.description, p.type, p.price_cents, p.price_mode, p.hashtags, p.is_showcase, p.submitted_at,
               p.approved_at is not null as was_online,          -- edited after a first validation
               p.review_reason as last_refusal,                  -- corrected after a refusal
               (select cat.label from public.categories cat where cat.id = p.category_id) as category,
               coalesce((select jsonb_agg(m.storage_path order by m.position) from public.post_media m where m.post_id = p.id and m.kind = 'image'), '[]'::jsonb) as media,
               private.find_banned_keyword(p.title || ' ' || coalesce(p.description, ''), 'flag') as flagged_keyword,
               c.name as city, c.department,
               jsonb_build_object('id', s.id, 'name', s.name, 'slug', s.slug::text, 'avatar_url', s.avatar_url, 'is_founder', s.is_founder) as shop,
               (select count(*) from public.posts o where o.author_id = p.author_id and o.approved_at is not null and o.deleted_at is null)::integer as author_validated,
               (select count(*) from public.moderation_actions a where a.target_user_id = p.author_id and a.action not in ('ignore', 'unhide_post', 'unsuspend_shop'))::integer as author_sanctions
          from public.posts p
          join public.cities c on c.id = p.city_id
          join public.shops s on s.id = p.shop_id
         where p.visibility = 'pending_review' and p.deleted_at is null and p.author_id <> v_uid
           and private.mod_scope_ok(v_uid, c.department, p.city_id)
         order by p.submitted_at
         limit 100
      ) x
  );
end $$;

-- ---------------------------------------------------------------------------
-- A refusal behaves like the other decisions: notified, listed, contestable, liftable.
-- ---------------------------------------------------------------------------
create or replace function private.moderation_actions_notify() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_title text;
begin
  if new.target_user_id is null or new.action = 'ignore' then return null; end if;
  v_title := case
    when new.action = 'hide_post' then 'Publication masquée'
    when new.action = 'remove_post' then 'Publication refusée'
    when new.action = 'delete_message' then 'Message masqué'
    when new.action = 'suspend_shop' then 'Compte suspendu jusqu’au ' || to_char(new.suspended_until at time zone 'Europe/Paris', 'DD/MM')
    when new.action = 'warn' then 'Avertissement de la modération'
    when new.action = 'unsuspend_shop' then 'Suspension levée'
    when new.action = 'unhide_post' and new.target_type = 'message' then 'Message rétabli'
    else 'Publication rétablie' end;
  insert into public.notifications (user_id, kind, title, body, data)
  values (new.target_user_id, 'moderation', v_title, new.reason, jsonb_build_object('action_id', new.id));
  return null;
end $$;

create or replace function private.revert_action(p_action_id uuid, p_by uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a public.moderation_actions;
  v_kind public.moderation_action_kind;
  v_id uuid;
begin
  select * into a from public.moderation_actions where id = p_action_id for update;
  if not found then raise exception 'ACTION_NOT_FOUND'; end if;
  if a.reverted_at is not null or a.action not in ('hide_post', 'remove_post', 'delete_message', 'suspend_shop') then raise exception 'NOTHING_TO_REVERT'; end if;

  if a.action = 'hide_post' then
    update public.posts set visibility = 'visible' where id = a.post_id and visibility = 'hidden_by_moderation';
    v_kind := 'unhide_post';
  elsif a.action = 'remove_post' then
    -- a refusal is lifted: the post goes online as if it had been validated (unless its seller already changed it)
    if exists (select 1 from public.posts p where p.id = a.post_id and p.visibility = 'rejected' and p.deleted_at is null) then
      perform private.approve_post(a.post_id, p_by);
    end if;
    v_kind := 'unhide_post';
  elsif a.action = 'delete_message' then
    update public.messages set visibility = 'visible' where id = a.message_id and visibility = 'hidden_by_moderation';
    v_kind := 'unhide_post';
  else
    update public.profiles set suspended_until = null where id = a.target_user_id;
    update public.shops set status = 'active' where owner_id = a.target_user_id and status = 'suspended';
    v_kind := 'unsuspend_shop';
  end if;

  update public.moderation_actions set reverted_at = now() where id = a.id;
  insert into public.moderation_actions (moderator_id, action, target_type, target_user_id, shop_id, post_id, message_id, reason, department, city_id, reverts_action_id)
  values (p_by, v_kind, a.target_type, a.target_user_id, a.shop_id, a.post_id, a.message_id, p_reason, a.department, a.city_id, a.id)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.decide_appeal(p_action_id uuid, p_verdict public.appeal_status, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  a public.moderation_actions;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_admin_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  if p_verdict not in ('upheld', 'overturned') then raise exception 'INVALID_ACTION'; end if;
  select * into a from public.moderation_actions where id = p_action_id for update;
  if not found then raise exception 'ACTION_NOT_FOUND'; end if;
  if a.appeal_status <> 'appealed' then raise exception 'NOTHING_TO_APPEAL'; end if;

  update public.moderation_actions set appeal_status = p_verdict, appeal_decided_by = v_uid, appeal_decided_at = now(), appeal_note = v_note where id = a.id;
  if p_verdict = 'overturned' and a.reverted_at is null and a.action in ('hide_post', 'remove_post', 'delete_message', 'suspend_shop') then
    perform private.revert_action(a.id, v_uid, coalesce(v_note, 'Ta contestation a été acceptée.'));   -- tells the person
  elsif a.target_user_id is not null then
    insert into public.notifications (user_id, kind, title, body, data)
    values (a.target_user_id, 'moderation', case when p_verdict = 'overturned' then 'Contestation acceptée' else 'Contestation refusée' end,
            coalesce(v_note, case when p_verdict = 'overturned' then 'La décision est annulée.' else 'Après un nouvel examen, la décision est maintenue.' end),
            jsonb_build_object('action_id', a.id));
  end if;
end $$;

create or replace function public.moderation_history() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not private.is_staff_db(v_uid) then raise exception 'NOT_ALLOWED'; end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
      from (
        select a.id, a.action, a.target_type, a.reason, a.created_at, a.suspended_until, a.reverted_at, a.reports_closed, a.department,
               a.appeal_status, a.appeal_text, a.appealed_at, a.appeal_note, a.appeal_decided_at,
               a.post_id, a.message_id, a.target_user_id,
               a.moderator_id = v_uid as mine,
               coalesce((select p.display_name from public.profiles p where p.id = a.moderator_id), 'Automatique') as moderator,
               (select p.display_name from public.profiles p where p.id = a.target_user_id) as user_name,
               (select jsonb_build_object('name', s.name, 'slug', s.slug::text, 'avatar_url', s.avatar_url) from public.shops s where s.id = a.shop_id) as shop,
               (select p.title from public.posts p where p.id = a.post_id) as post_title,
               (select c.name from public.cities c where c.id = a.city_id) as city,
               -- still in force: a hide not lifted, or a suspension not lifted and not over
               (a.reverted_at is null and (
                    (a.action = 'suspend_shop' and a.suspended_until > now())
                 or (a.action = 'hide_post' and exists (select 1 from public.posts p where p.id = a.post_id and p.visibility = 'hidden_by_moderation' and p.deleted_at is null))
                 or (a.action = 'remove_post' and exists (select 1 from public.posts p where p.id = a.post_id and p.visibility = 'rejected' and p.deleted_at is null))
                 or (a.action = 'delete_message' and exists (select 1 from public.messages m where m.id = a.message_id and m.visibility = 'hidden_by_moderation')))) as active
          from public.moderation_actions a
         where private.mod_scope_ok(v_uid, a.department, a.city_id)
         order by a.created_at desc
         limit 200
      ) x
  );
end $$;

create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := private.paris_today();
begin
  if not private.is_admin_db(auth.uid()) then raise exception 'NOT_ALLOWED'; end if;
  return jsonb_build_object(
    'users', (select count(*) from public.profiles p where p.deleted_at is null),
    'users_7d', (select count(*) from public.profiles p where p.deleted_at is null and p.created_at >= now() - interval '7 days'),
    'shops', (select count(*) from public.shops s where s.deleted_at is null and s.status = 'active'),
    -- active seller: an active shop with at least one article still listed
    'sellers_active', (select count(*) from public.shops s where s.deleted_at is null and s.status = 'active'
                         and exists (select 1 from public.posts p where p.shop_id = s.id and p.deleted_at is null and p.visibility = 'visible'
                                        and p.status in ('available', 'reserved') and p.expires_at > now())),
    'posts_today', (select count(*) from public.posts p where p.deleted_at is null and not p.is_showcase and private.paris_day(p.published_at) = v_today),
    'posts_7d', (select count(*) from public.posts p where p.deleted_at is null and not p.is_showcase and private.paris_day(p.published_at) >= v_today - 6),
    'showcase_items', (select count(*) from public.posts p where p.deleted_at is null and p.is_showcase),
    'messages_today', (select count(*) from public.messages m where private.paris_day(m.created_at) = v_today),
    'revenue_month_cents', null,   -- purchases arrive with step 9
    'open_reports', (select count(*) from public.reports r where r.status = 'open'),
    'pending_reviews', (select count(*) from public.posts p where p.deleted_at is null and p.visibility = 'pending_review'),
    'pending_appeals', (select count(*) from public.moderation_actions a where a.appeal_status = 'appealed'),
    'moderators', (select count(*) from public.profiles p where p.is_moderator and p.deleted_at is null),
    'suspended', (select count(*) from public.profiles p where p.suspended_until is not null and p.suspended_until > now()),
    'hidden_posts', (select count(*) from public.posts p where p.deleted_at is null and p.visibility = 'hidden_by_moderation')
  );
end $$;

revoke execute on all functions in schema public  from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.review_post(uuid, boolean, text) to authenticated;
grant execute on function public.moderation_review_queue() to authenticated;
